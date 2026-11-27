import os
from typing import Any

from .base import HTTPProvider, responses_answer


class ChatGPTProvider(HTTPProvider):
    platform = "chatgpt"
    endpoint = "https://api.openai.com/v1/responses"
    api_key_env = "OPENAI_API_KEY"

    def _payload(self, question: str) -> dict[str, Any]:
        return {
            "model": os.getenv("OPENAI_MODEL", "gpt-5.4-mini"),
            "input": question,
            "tools": [{"type": "web_search"}],
            "tool_choice": "required",
            "store": False,
        }

    def _parse(self, raw: dict[str, Any]) -> tuple[str, list[object]]:
        return responses_answer(raw)
