import json
import re
import unicodedata
from collections.abc import Iterator, Sequence
from datetime import date
from decimal import Decimal
from math import ceil
from typing import Annotated, Literal, TypeVar, get_args

from pydantic import StringConstraints, ValidationError, field_validator

from .brand_profile import BrandProfile, NonEmptyText, _OutputModel
from .llm import LLM, render_prompt

Stage = Literal["discover", "solution", "compare", "choose_brand", "brand_check"]
_STAGES = get_args(Stage)
_MAX_BRANDED_RATIO = 0.2
_MAX_RETRIES = 2
_INTENT_LIMIT = 20
_Row = TypeVar("_Row", bound=_OutputModel)


class Persona(_OutputModel):
    id: NonEmptyText
    name: NonEmptyText
    context: NonEmptyText


class GeneratedQuestion(_OutputModel):
    text: NonEmptyText
    stage: Stage
    persona_id: NonEmptyText
    branded: bool
    intent: Annotated[NonEmptyText, StringConstraints(max_length=_INTENT_LIMIT)]
    constraint: NonEmptyText | None

    @field_validator("intent", mode="before")
    @classmethod
    def truncate_intent(cls, value: object) -> object:
        if isinstance(value, str):
            return value.strip()[:_INTENT_LIMIT].rstrip()
        return value


class QuestionSet(_OutputModel):
    personas: list[Persona]
    questions: list[GeneratedQuestion]


def _normalize(text: str) -> str:
    return unicodedata.normalize("NFKC", text).casefold()


def _brand_pattern(name: str) -> re.Pattern[str]:
    name = _normalize(name.strip())
    # Avoid matching a short Latin brand inside a longer word, including
    # when the brand appears beside Chinese text without spaces.
    left = r"(?<![a-z0-9])" if re.match(r"[a-z0-9]", name) else ""
    right = r"(?![a-z0-9])" if re.search(r"[a-z0-9]$", name) else ""
    body = r"\s*".join(re.escape(part) for part in name.split())
    return re.compile(left + body + right)


def _validation_details(exc: ValidationError) -> str:
    return "; ".join(
        f"{'.'.join(map(str, error['loc'])) or 'output'}: {error['msg']}"
        for error in exc.errors(include_url=False, include_context=False, include_input=False)
    )


def _validated_rows(
    payload: dict[str, object],
    field: str,
    model: type[_Row],
    errors: list[str],
) -> Iterator[tuple[str, _Row]]:
    rows = payload.get(field)
    if not isinstance(rows, list):
        errors.append(f"{field}: expected an array")
        return
    for index, row in enumerate(rows):
        location = f"{field}[{index}]"
        try:
            yield location, model.model_validate(row)
        except ValidationError as exc:
            errors.append(f"{location}: {_validation_details(exc)}")


async def generate_questions(
    llm: LLM,
    *,
    profile: BrandProfile,
    industry: str,
    competitors: Sequence[str] = (),
    per_stage: int = 5,
    branded_ratio: float = _MAX_BRANDED_RATIO,
    locale: str = "zh-CN",
    year: int | None = None,
) -> QuestionSet:
    if type(per_stage) is not int or per_stage < 1:
        raise ValueError("per_stage must be a positive integer")
    if not 0 < branded_ratio <= _MAX_BRANDED_RATIO:
        raise ValueError("branded_ratio must be greater than 0 and at most 0.2")

    ratio = Decimal(str(branded_ratio))
    # The ratio applies to the full set, including brand_check.
    brand_count = min(per_stage, ceil(4 * per_stage * ratio / (1 - ratio)))
    prompt = render_prompt(
        "question_gen.md",
        profile=profile.model_dump_json(indent=2),
        brand=profile.brand,
        industry=industry,
        competitors="、".join(competitors),
        per_stage=per_stage,
        branded_ratio=branded_ratio,
        locale=locale,
        year=date.today().year if year is None else year,
    )
    prompt += f"\n输出题数：前四个阶段各 {per_stage} 题，brand_check 恰好 {brand_count} 题。"
    brand_patterns = [
        _brand_pattern(name)
        for name in (profile.brand, *profile.aliases, *competitors)
        if name.strip()
    ]
    remaining = dict.fromkeys(_STAGES, per_stage)
    remaining["brand_check"] = brand_count
    personas: dict[str, Persona] = {}
    seen: set[str] = set()
    questions: list[GeneratedQuestion] = []
    schema = QuestionSet.model_json_schema()
    next_prompt = prompt
    for attempt in range(_MAX_RETRIES + 1):
        errors: list[str] = []
        try:
            payload = await llm.complete_json(next_prompt, schema)
        except (ValidationError, json.JSONDecodeError) as exc:
            errors.append(_validation_details(exc) if isinstance(exc, ValidationError) else str(exc))
            payload = {"personas": [], "questions": []}
        if not isinstance(payload, dict):
            errors.append("output: expected a JSON object")
            payload = {"personas": [], "questions": []}

        for location, persona in _validated_rows(payload, "personas", Persona, errors):
            accepted = personas.setdefault(persona.id, persona)
            if accepted != persona:
                errors.append(f"{location}: conflicting definition for persona ID {persona.id}")

        for location, question in _validated_rows(payload, "questions", GeneratedQuestion, errors):
            normalized = _normalize(question.text)
            has_brand = any(pattern.search(normalized) for pattern in brand_patterns)
            key = "".join(char for char in normalized if char.isalnum())
            if question.persona_id not in personas:
                errors.append(f"{location}: unknown persona ID {question.persona_id}")
            elif question.branded != has_brand or (question.stage == "brand_check") != has_brand:
                errors.append(f"{location}: branding does not match its text or stage")
            elif not key:
                errors.append(f"{location}: question text has no letters or digits")
            elif key in seen:
                errors.append(f"{location}: duplicate question")
            elif not remaining[question.stage]:
                errors.append(f"{location}: {question.stage} already has enough questions")
            else:
                seen.add(key)
                questions.append(question)
                remaining[question.stage] -= 1

        missing = {stage: count for stage, count in remaining.items() if count}
        if not missing:
            return QuestionSet(personas=list(personas.values()), questions=questions)

        missing_json = json.dumps(missing, ensure_ascii=False)
        feedback = "\n".join(f"- {error}" for error in errors)
        if attempt == _MAX_RETRIES:
            raise ValueError(
                f"Question generation incomplete after {attempt + 1} attempts. "
                f"Missing questions by stage: {missing_json}\n{feedback}"
            )

        next_prompt = (
            f"{prompt}\n\n# 补题（以下题数覆盖上面的整套题数要求）\n"
            f"只返回下列阶段缺少的题，每个阶段的缺口：{missing_json}\n"
            "已保留的题不要重复，其他阶段也不要返回。复用已有人物 ID 时 "
            "personas 可以是空数组，只在需要时添加新人物。\n"
            f"已有用户画像：{json.dumps([p.model_dump() for p in personas.values()], ensure_ascii=False)}\n"
            f"已保留题目：{json.dumps([q.text for q in questions], ensure_ascii=False)}\n"
            f"上次响应的校验错误：\n{feedback or '- 无逐条错误，但题数不足。'}"
        )
