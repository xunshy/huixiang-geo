import os
from typing import Any

from .base import HTTPProvider, ProviderError, json_objects


class ClaudeProvider(HTTPProvider):
    platform = "claude"
    endpoint = "https://api.anthropic.com/v1/messages"
    api_key_env = "ANTHROPIC_API_KEY"

    def _headers(self, api_key: str) -> dict[str, str]:
        return {"x-api-key": api_key, "anthropic-version": "2023-06-01"}

    def _payload(self, question: str) -> dict[str, Any]:
        return {
            "model": os.getenv("CLAUDE_MODEL", "claude-sonnet-4-6"),
            "max_tokens": 4096,
            "messages": [{"role": "user", "content": question}],
            "tools": [{"type": "web_search_20250305", "name": "web_search", "max_uses": 3}],
        }

    async def _complete(self, api_key: str, payload: dict[str, Any]) -> dict[str, Any]:
        raw = await self._request_json(api_key, payload)
        if raw.get("stop_reason") == "pause_turn":
            content = raw.get("content")
            if not isinstance(content, list) or not content:
                raise ProviderError("claude: missing content for paused web search")
            payload["messages"].append({"role": "assistant", "content": content})
            raw = await self._request_json(api_key, payload)
            if raw.get("stop_reason") == "pause_turn":
                raise ProviderError("claude: web search continuation limit reached")
        return raw

    def _parse(self, raw: dict[str, Any]) -> tuple[str, list[object]]:
        blocks = [
            block
            for block in json_objects(raw.get("content"))
            if block.get("type") == "text" and isinstance(block.get("text"), str)
        ]
        urls = [
            citation.get("url")
            for block in blocks
            for citation in json_objects(block.get("citations"))
            if citation.get("type") == "web_search_result_location"
        ]
        return "\n".join(block["text"] for block in blocks), urls
