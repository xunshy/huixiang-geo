import os
from typing import Any

from .base import HTTPProvider, json_objects


class DeepSeekProvider(HTTPProvider):
    platform = "deepseek"
    endpoint = "https://api.deepseek.com/chat/completions"
    api_key_env = "DEEPSEEK_API_KEY"

    def _payload(self, question: str) -> dict[str, Any]:
        return {
            "model": os.getenv("DEEPSEEK_MODEL", "deepseek-flash"),
            "messages": [{"role": "user", "content": question}],
            "thinking": {"type": "disabled"},
        }

    def _parse(self, raw: dict[str, Any]) -> tuple[str, list[object]]:
        choice = next(json_objects(raw.get("choices")), {})
        message = choice.get("message")
        content = message.get("content") if isinstance(message, dict) else None
        return content if isinstance(content, str) else "", []
