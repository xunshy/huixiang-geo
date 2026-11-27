import re
from typing import Any

from .base import HTTPProvider, json_objects, output_text_parts

_CITATION_MARKER = re.compile(r"\[(?:web:)?([0-9]+)\]")


class PerplexityProvider(HTTPProvider):
    platform = "perplexity"
    endpoint = "https://api.perplexity.ai/v1/agent"
    api_key_env = "PERPLEXITY_API_KEY"

    def _payload(self, question: str) -> dict[str, Any]:
        return {
            "effort": "fast",
            "input": question,
            "tools": [{"type": "web_search"}],
        }

    def _parse(self, raw: dict[str, Any]) -> tuple[str, list[object]]:
        text = "\n".join(part["text"] for part in output_text_parts(raw))
        sources = {
            str(result.get("id")): result.get("url")
            for item in json_objects(raw.get("output"))
            if item.get("type") == "search_results"
            for result in json_objects(item.get("results"))
        }
        cited_ids = _CITATION_MARKER.findall(text)
        return text, [sources[source_id] for source_id in cited_ids if source_id in sources]
