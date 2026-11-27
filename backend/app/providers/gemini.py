import os
from typing import Any
from urllib.parse import quote

from .base import HTTPProvider, json_object, json_objects


class GeminiProvider(HTTPProvider):
    platform = "gemini"
    api_key_env = "GEMINI_API_KEY"

    @property
    def endpoint(self) -> str:
        model = quote(os.getenv("GEMINI_MODEL", "gemini-2.5-flash"), safe="")
        return f"https://generativelanguage.googleapis.com/v1beta/models/{model}:generateContent"

    def _headers(self, api_key: str) -> dict[str, str]:
        return {"x-goog-api-key": api_key}

    def _payload(self, question: str) -> dict[str, Any]:
        return {
            "contents": [{"role": "user", "parts": [{"text": question}]}],
            "tools": [{"google_search": {}}],
        }

    def _parse(self, raw: dict[str, Any]) -> tuple[str, list[object]]:
        candidate = next(json_objects(raw.get("candidates")), {})
        content = json_object(candidate.get("content"))
        text = "".join(
            part["text"]
            for part in json_objects(content.get("parts"))
            if not part.get("thought") and isinstance(part.get("text"), str)
        )
        grounding = json_object(candidate.get("groundingMetadata"))
        chunks = grounding.get("groundingChunks")
        if not isinstance(chunks, list):
            return text, []
        supports = grounding.get("groundingSupports")
        if isinstance(supports, list):
            indices = (
                index
                for support in json_objects(supports)
                for index in _chunk_indices(support.get("groundingChunkIndices"), len(chunks))
            )
            chunks = [chunks[index] for index in indices]
        urls = [
            json_object(chunk.get("web")).get("uri")
            for chunk in json_objects(chunks)
        ]
        return text, urls


def _chunk_indices(indices: object, chunk_count: int) -> list[int]:
    if not isinstance(indices, list):
        return []
    return [index for index in indices if type(index) is int and 0 <= index < chunk_count]
