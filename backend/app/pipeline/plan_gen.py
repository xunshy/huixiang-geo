import json
import re
from dataclasses import asdict, dataclass
from typing import Annotated, Literal

from pydantic import BaseModel, ConfigDict, Field, PositiveInt, ValidationError

from .answer_analysis import site_is_cited
from .brand_profile import NonEmptyText
from .llm import LLM, JsonObject, render_prompt
from .plan_evidence import AccuracyIssue, GapQuestion, display_evidence, gap_priority
from .question_gen import _normalize
from .report import RunReport
from .site_audit import SiteAudit

_REFERENCE = re.compile(r"\[([a-z]+:[^\s\[\]]+)\]")
_MAX_GAPS = 6
_MAX_ATTEMPTS = 3
Rate = Annotated[float, Field(ge=0, le=1)]
ShortText = Annotated[NonEmptyText, Field(max_length=40)]


class _Output(BaseModel):
    model_config = ConfigDict(strict=True, extra="forbid")


class PlanGap(_Output):
    priority: Literal[1, 2, 3]
    title: ShortText
    question_ids: list[NonEmptyText] = Field(min_length=1)
    evidence: NonEmptyText


class OnsiteAction(_Output):
    action: ShortText
    reason: NonEmptyText
    answers_questions: list[NonEmptyText]
    effort: Literal["低", "中", "高"]


class OffsiteAction(_Output):
    channel: NonEmptyText
    action: ShortText
    reason: NonEmptyText


class Correction(_Output):
    fact: NonEmptyText
    correct: NonEmptyText
    wrong_in: list[NonEmptyText] = Field(min_length=1)
    where_to_publish: NonEmptyText
    reason: NonEmptyText


class PlanTargets(_Output):
    mention_rate: Rate
    citation_rate: Rate | None
    sov: Rate


class OptimizationPlan(_Output):
    headline: ShortText
    gaps: list[PlanGap] = Field(max_length=_MAX_GAPS)
    onsite: list[OnsiteAction]
    offsite: list[OffsiteAction]
    corrections: list[Correction]
    targets: PlanTargets
    targets_note: NonEmptyText
    retest_after_days: PositiveInt


@dataclass(frozen=True)
class PlanInput:
    profile: JsonObject
    report: RunReport
    gaps: dict[str, GapQuestion]
    audit: SiteAudit
    accuracy_issues: list[AccuracyIssue]
    own_domain: str

    def sources(self) -> dict[str, str]:
        return {
            source.domain: f"{source.domain} 占有效结构化引用的 {source.share:.1%}"
            for source in self.report.citation_sources[:5]
            if not site_is_cited({source.domain}, self.own_domain)
        }

    def accuracy_questions(self) -> set[str]:
        return {qid for issue in self.accuracy_issues for qid in issue.question_ids()}


def _json(value) -> str:
    return json.dumps(value, ensure_ascii=False)


def _topic_key(title: str) -> str:
    return "".join(char for char in _normalize(title) if char.isalnum())


def _ordered_gaps(plan: OptimizationPlan, data: PlanInput, errors: list[str]) -> list[PlanGap]:
    seen_topics: set[str] = set()
    covered_questions: set[str] = set()
    priorities = []
    accuracy_questions = data.accuracy_questions()
    for index, gap in enumerate(plan.gaps):
        topic = _topic_key(gap.title)
        ids = set(gap.question_ids)
        if not topic or topic in seen_topics:
            errors.append(f"gaps[{index}] 的主题重复或无效，合并同一主题")
        seen_topics.add(topic)
        if len(ids) != len(gap.question_ids) or covered_questions & ids:
            errors.append(f"gaps[{index}] 重复使用问题 ID")
        covered_questions.update(ids)
        unknown = ids - data.gaps.keys()
        if unknown:
            errors.append(f"gaps[{index}] 含非差距问题 {sorted(unknown)}")
            continue
        questions = [data.gaps[qid] for qid in gap.question_ids]
        expected = gap_priority(questions, accuracy_questions)
        if gap.priority != expected:
            errors.append(f"gaps[{index}].priority 应为 {expected}（影响 {len(ids)} 个问题）")
        priorities.append((expected, -len(ids), index))
        gap.evidence = f"影响 {len(ids)} 个问题。" + "。".join(question.reason() for question in questions)

    omitted = data.gaps.keys() - covered_questions
    if omitted and len(plan.gaps) < _MAX_GAPS:
        errors.append(f"仍有未归组的差距问题 {sorted(omitted)}")
    elif omitted and priorities:
        weakest = max(priorities)[0]
        if any(gap_priority([data.gaps[qid]], accuracy_questions) < weakest for qid in omitted):
            errors.append("前六组遗漏了优先级更高的差距问题")
    return [plan.gaps[index] for _, _, index in sorted(priorities)]


def _ground_reason(
    reason: str, allowed: dict[str, str], question_texts: dict[str, str],
) -> tuple[str, set[str]]:
    refs = set(_REFERENCE.findall(reason))
    if not refs:
        raise ValueError("reason 缺少 [证据ID]")
    if refs - allowed.keys():
        raise ValueError(f"reason 使用无关或不存在的证据 {sorted(refs - allowed.keys())}")
    explanation = display_evidence(_REFERENCE.sub("", reason), question_texts).strip(" 。；，")
    if not any(char.isalnum() for char in explanation):
        raise ValueError("reason 缺少说明")
    details = "。".join(allowed[ref] for ref in sorted(refs))
    return f"{explanation}。依据：{details}。", refs


def _validate_plan(plan: OptimizationPlan, data: PlanInput) -> OptimizationPlan:
    errors: list[str] = []
    plan.gaps = _ordered_gaps(plan, data, errors)
    question_texts = {qid: gap.text for qid, gap in data.gaps.items()}
    for issue in data.accuracy_issues:
        question_texts.update(issue.question_texts)
    site_findings = data.audit.findings()
    sources = data.sources()
    for index, item in enumerate(plan.onsite):
        question_ids = set(item.answers_questions)
        valid_questions = question_ids & data.gaps.keys()
        if question_ids != valid_questions or len(question_ids) != len(item.answers_questions):
            errors.append(f"onsite[{index}].answers_questions 含未知或重复的差距问题")
        question_evidence = {f"question:{qid}": data.gaps[qid].reason() for qid in valid_questions}
        try:
            item.reason, refs = _ground_reason(
                item.reason, {**site_findings, **question_evidence}, question_texts,
            )
            if not question_evidence.keys() <= refs:
                errors.append(f"onsite[{index}].reason 未引用全部 answers_questions")
        except ValueError as exc:
            errors.append(f"onsite[{index}] {exc}")
    for index, item in enumerate(plan.offsite):
        if item.channel not in sources:
            errors.append(f"offsite[{index}].channel 必须来自排名靠前的站外引用域名")
            continue
        try:
            item.reason, _ = _ground_reason(
                item.reason, {f"source:{item.channel}": sources[item.channel]}, question_texts,
            )
        except ValueError as exc:
            errors.append(f"offsite[{index}] {exc}")

    issues = {issue.fact: (i, issue) for i, issue in enumerate(data.accuracy_issues, 1)}
    corrected = set()
    for index, item in enumerate(plan.corrections):
        match = issues.get(item.fact)
        if match is None or item.fact in corrected:
            errors.append(f"corrections[{index}].fact 未在核实错误中出现或重复")
            continue
        corrected.add(item.fact)
        issue_id, issue = match
        platforms = {platform for by_platform in issue.observations.values() for platform in by_platform}
        if item.correct != issue.correct or set(item.wrong_in) != platforms or len(item.wrong_in) != len(platforms):
            errors.append(f"corrections[{index}] 的正确值或出错平台与核实数据不符")
            continue
        try:
            item.reason, _ = _ground_reason(
                item.reason, {f"accuracy:{issue_id}": issue.reason(platforms)}, question_texts,
            )
        except ValueError as exc:
            errors.append(f"corrections[{index}] {exc}")
    if issues.keys() - corrected:
        errors.append(f"corrections 缺少已核实错误 {sorted(issues.keys() - corrected)}")

    baseline = data.report.metrics
    if (baseline.citation_rate is None) != (plan.targets.citation_rate is None):
        errors.append("targets.citation_rate 仅在基线缺少可用引用率时设为 null")
    for key in ("mention_rate", "citation_rate", "sov"):
        current, target = getattr(baseline, key), getattr(plan.targets, key)
        if current is not None and target is not None and target < current:
            errors.append(f"targets.{key} 低于基线 {current}")
    if errors:
        raise ValueError("\n".join(errors))
    return plan


async def generate_plan(llm: LLM, data: PlanInput) -> OptimizationPlan:
    prompt = render_prompt(
        "plan_gen.md", profile=_json(data.profile), report=data.report.model_dump_json(),
        gaps=_json([item.prompt_data() for item in data.gaps.values()]),
        site_audit=_json({
            **asdict(data.audit),
            "robots": {name: {"status": item.status, **asdict(item)} for name, item in data.audit.robots.items()},
            "findings": data.audit.findings(),
        }),
        accuracy_issues=_json([item.prompt_data() for item in data.accuracy_issues]),
        citation_sources=_json(data.sources()),
    )
    evidence = {
        "onsite": {**data.audit.findings(), **{f"question:{qid}": gap.reason() for qid, gap in data.gaps.items()}},
        "offsite": {f"source:{name}": value for name, value in data.sources().items()},
        "corrections": {
            f"accuracy:{index}": issue.prompt_data() for index, issue in enumerate(data.accuracy_issues, 1)
        },
    }
    prompt += (
        "\n# 校验要求\n按相同主题归组差距问题，每个问题只归入一组。超过六组时取优先级最高的组，"
        "同优先级按受影响问题数排序。差距问题如也有核实错误，则优先级至少为 2。"
        "\n每条 onsite、offsite、corrections 需含 reason 说明和该栏目允许的 [证据ID]；"
        "例如 [question:q_3]。onsite 应引用所有 answers_questions，offsite 应引用自己的 channel。"
        "reason 的正文使用问题原文和平台展示名。"
        "corrections 按 fact 合并，列出该事实所有观察到的平台。没有适用证据时省略建议。"
        "\n基线没有结构化引用率时 targets.citation_rate 填 null。"
        f"\n可用证据：{_json(evidence)}"
    )
    schema = OptimizationPlan.model_json_schema()
    next_prompt = prompt
    for attempt in range(_MAX_ATTEMPTS):
        try:
            payload = await llm.complete_json(next_prompt, schema)
            return _validate_plan(OptimizationPlan.model_validate(payload), data)
        except ValueError as exc:
            if isinstance(exc, ValidationError):
                details = "\n".join(
                    f"{'.'.join(map(str, error['loc'])) or 'output'}: {error['msg']}"
                    for error in exc.errors(include_url=False, include_context=False, include_input=False)
                )
            else:
                details = str(exc)
            if attempt == _MAX_ATTEMPTS - 1:
                raise ValueError(f"Plan validation failed after {_MAX_ATTEMPTS} attempts\n{details}") from exc
            next_prompt = f"{prompt}\n\n上次响应的校验错误：\n{details}\n请修正错误并重新输出完整 JSON。"
    raise AssertionError("unreachable")


def mock_plan(data: PlanInput) -> JsonObject:
    accuracy_questions = data.accuracy_questions()
    topics: dict[str, list[GapQuestion]] = {}
    for item in data.gaps.values():
        topics.setdefault(_topic_key(item.text[:40]) or item.question_id, []).append(item)
    groups = sorted(
        topics.values(), key=lambda group: (gap_priority(group, accuracy_questions), -len(group)),
    )[:_MAX_GAPS]
    sources = data.sources()
    baseline = data.report.metrics
    return {
        "headline": "离线评估样例",
        "gaps": [
            {
                "priority": gap_priority(group, accuracy_questions),
                "title": group[0].text[:40], "question_ids": [item.question_id for item in group],
                "evidence": "差距数据",
            }
            for group in groups
        ],
        "onsite": [
            {
                "action": "补充能够回答该问题的官网内容", "reason": f"覆盖已观测到的内容差距 [question:{item.question_id}]",
                "answers_questions": [item.question_id], "effort": "中",
            }
            for item in (groups[0][:1] if groups else [])
        ],
        "offsite": [
            {"channel": name, "action": "分享有公开依据的选购问答", "reason": f"该来源在引用中占比较高 [source:{name}]"}
            for name in list(sources)[:1]
        ],
        "corrections": [
            {
                "fact": issue.fact, "correct": issue.correct, "where_to_publish": "官网相关产品或服务页",
                "wrong_in": sorted({name for group in issue.observations.values() for name in group}),
                "reason": f"用官网说明纠正已核实的错误 [accuracy:{index}]",
            }
            for index, issue in enumerate(data.accuracy_issues, 1)
        ],
        "targets": {"mention_rate": baseline.mention_rate, "citation_rate": baseline.citation_rate, "sov": baseline.sov},
        "targets_note": "离线样例使用当前基线，复测后核对变化。",
        "retest_after_days": 30,
    }
