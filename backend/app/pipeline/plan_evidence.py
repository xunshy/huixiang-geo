import re
from collections import defaultdict
from collections.abc import Iterable
from dataclasses import dataclass, field

from .answer_analysis import AnalysisContext, brand_is_mentioned
from .competitor_matching import visible_answer_text
from .llm import JsonObject

_PLATFORM_NAMES = {
    "chatgpt": "ChatGPT",
    "perplexity": "Perplexity",
    "deepseek": "DeepSeek",
    "gemini": "Gemini",
    "claude": "Claude",
    "doubao": "豆包",
    "kimi": "Kimi",
    "qwen": "通义千问",
    "yuanbao": "腾讯元宝",
}
_QUESTION_ID = r"q_[a-zA-Z0-9_]+"
_OLD_ANSWER_LOCATION = re.compile(rf"在 ({_QUESTION_ID}(?:/{_QUESTION_ID})*) 回答为")
_DISPLAY_TOKENS = re.compile(
    rf"https?://[^\s。、「」]+|「[^」]*」"
    rf"|(?<![a-zA-Z0-9_./-])(?:{'|'.join(_PLATFORM_NAMES)})(?![a-zA-Z0-9_./-])"
    rf"|(?<![a-zA-Z0-9_]){_QUESTION_ID}(?![a-zA-Z0-9_])"
)


def _quote_questions(ids: Iterable[str], texts: dict[str, str]) -> str:
    return "、".join(f"「{text}」" for text in dict.fromkeys(texts.get(qid, "相关问题") for qid in ids))


def display_evidence(text: str, questions: dict[str, str]) -> str:
    """Format references in model prose and in the original saved-plan wording."""
    for qid, question in questions.items():
        text = text.replace(f"问题 {qid}（{question}）", f"问题「{question}」")
    text = _OLD_ANSWER_LOCATION.sub(
        lambda match: f"在{_quote_questions(match[1].split('/'), questions)}中回答为", text,
    )

    def display_token(match: re.Match[str]) -> str:
        token = match[0]
        qid = token.removeprefix("「").removesuffix("」")
        if re.fullmatch(_QUESTION_ID, qid):
            return _quote_questions([qid], questions)
        return _PLATFORM_NAMES.get(token, token)

    return _DISPLAY_TOKENS.sub(display_token, text)


@dataclass(frozen=True)
class DetectionEvidence:
    question_id: str
    question: str
    stage: str
    platform: str
    answer: str
    mentioned: bool | None
    citation_urls: tuple[str, ...]
    accuracy: JsonObject


@dataclass
class GapQuestion:
    question_id: str
    text: str
    stage: str
    platform_competitors: dict[str, set[str]] = field(default_factory=dict)
    citation_urls: set[str] = field(default_factory=set)

    def prompt_data(self) -> JsonObject:
        return {
            "question_id": self.question_id, "text": self.text, "stage": self.stage,
            "platform_competitors": {
                name: sorted(competitors) for name, competitors in sorted(self.platform_competitors.items())
            },
            "citation_urls": sorted(self.citation_urls),
        }

    def reason(self) -> str:
        matches = "、".join(
            f"{_PLATFORM_NAMES.get(platform, platform)} 提及{'/'.join(sorted(names))}"
            for platform, names in sorted(self.platform_competitors.items())
        )
        return f"问题「{self.text}」：{matches}，对应回答未提及目标品牌"


@dataclass
class AccuracyIssue:
    fact: str
    correct: str
    observations: dict[str, dict[str, set[str]]] = field(default_factory=dict)
    question_texts: dict[str, str] = field(default_factory=dict)

    def question_ids(self) -> set[str]:
        return {qid for platforms in self.observations.values() for ids in platforms.values() for qid in ids}

    def reason(self, used_platforms: set[str]) -> str:
        details = "、".join(
            f"{_PLATFORM_NAMES.get(platform, platform)} 在"
            f"{_quote_questions(sorted(ids), self.question_texts)}中回答为 {stated}"
            for stated, platforms in sorted(self.observations.items())
            for platform, ids in sorted(platforms.items()) if platform in used_platforms
        )
        return f"{self.fact} 的核实值为 {self.correct}，{details}"

    def prompt_data(self) -> JsonObject:
        return {
            "fact": self.fact, "correct": self.correct,
            "observations": {
                stated: {name: sorted(ids) for name, ids in sorted(platforms.items())}
                for stated, platforms in sorted(self.observations.items())
            },
        }


def collect_signals(
    answers: Iterable[DetectionEvidence], context: AnalysisContext,
) -> tuple[dict[str, GapQuestion], list[AccuracyIssue]]:
    gaps: dict[str, GapQuestion] = {}
    issues: dict[str, AccuracyIssue] = {}
    for row in answers:
        visible_text = visible_answer_text(row.answer)
        competitors = context.competitor_matcher.matches(visible_text)
        mentioned = row.mentioned if row.mentioned is not None else brand_is_mentioned(visible_text, context)
        if competitors and not mentioned:
            gap = gaps.setdefault(row.question_id, GapQuestion(row.question_id, row.question, row.stage))
            gap.platform_competitors.setdefault(row.platform, set()).update(competitors)
            gap.citation_urls.update(row.citation_urls)

        if row.accuracy.get("ok") is not False or not row.accuracy.get("checked", True):
            continue
        for item in row.accuracy.get("issues", []):
            if not isinstance(item, dict):
                continue
            fact, stated = item.get("fact"), item.get("stated")
            if not isinstance(fact, str) or not isinstance(stated, str) or not stated.strip():
                continue
            correct = context.facts.get(fact)
            if correct is None or item.get("expected") != correct or stated.strip() == correct.strip():
                continue
            issue = issues.setdefault(fact, AccuracyIssue(fact, correct))
            issue.question_texts[row.question_id] = row.question
            issue.observations.setdefault(stated, defaultdict(set))[row.platform].add(row.question_id)

    return gaps, [issues[fact] for fact in sorted(issues)]


def gap_priority(questions: list[GapQuestion], accuracy_question_ids: set[str]) -> int:
    stages = {question.stage for question in questions}
    if len(questions) >= 5 or stages & {"choose_brand", "compare"}:
        return 1
    if "solution" in stages or any(question.question_id in accuracy_question_ids for question in questions):
        return 2
    return 3
