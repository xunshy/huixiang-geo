import re
from collections.abc import Iterable
from dataclasses import dataclass
from typing import TypeAlias

from pydantic import BaseModel, Field

from .brand_profile import NonEmptyText
from .question_gen import _brand_pattern, _normalize

_LINK = re.compile(r"(?:https?://|www\.)[^\s<>\])]+", re.I)


class Competitor(BaseModel):
    name: NonEmptyText
    aliases: list[NonEmptyText] = Field(default_factory=list)


CompetitorInput: TypeAlias = str | Competitor


def visible_answer_text(text: str) -> str:
    return _LINK.sub(" ", _normalize(text))


@dataclass(frozen=True)
class CompetitorMatcher:
    competitors: tuple[Competitor, ...]
    patterns: dict[str, tuple[re.Pattern[str], ...]]
    canonical_names: dict[str, str]

    @classmethod
    def build(cls, entries: Iterable[CompetitorInput | dict]) -> "CompetitorMatcher":
        by_name: dict[str, Competitor] = {}
        for entry in entries:
            if isinstance(entry, str):
                if not entry.strip():
                    continue
                entry = Competitor(name=entry)
            elif isinstance(entry, dict):
                entry = Competitor.model_validate(entry)
            key = _normalize(entry.name)
            if key in by_name:
                previous = by_name[key]
                aliases = list(dict.fromkeys([*previous.aliases, *entry.aliases]))
                by_name[key] = Competitor(name=previous.name, aliases=aliases)
            else:
                by_name[key] = entry

        competitors = tuple(by_name.values())
        canonical_names = {key: competitor.name for key, competitor in by_name.items()}
        patterns = {}
        for competitor in competitors:
            for alias in competitor.aliases:
                canonical_names.setdefault(_normalize(alias), competitor.name)
            patterns[competitor.name] = tuple(
                _brand_pattern(term) for term in (competitor.name, *competitor.aliases)
            )
        return cls(competitors, patterns, canonical_names)

    def matches(self, visible_text: str) -> set[str]:
        return {
            name for name, patterns in self.patterns.items()
            if any(pattern.search(visible_text) for pattern in patterns)
        }

    def canonical_name(self, name: str) -> str | None:
        return self.canonical_names.get(_normalize(name.strip()))
