import os
from typing import Any

from .base import HTTPProvider, chat_choice, json_object


class QwenProvider(HTTPProvider):
    platform = "qwen"
    endpoint = "https://dashscope.aliyuncs.com/compatible-mode/v1/chat/completions"
    api_key_env = "DASHSCOPE_API_KEY"

    def _payload(self, question: str) -> dict[str, Any]:
        return {
            "model": os.getenv("QWEN_MODEL", "qwen-plus"),
            "messages": [{"role": "user", "content": question}],
            "enable_search": True,
        }

    def _parse(self, raw: dict[str, Any]) -> tuple[str, list[object]]:
        # The OpenAI-compatible Chat API does not expose structured search sources.
        content = json_object(chat_choice(raw).get("message")).get("content")
        return content if isinstance(content, str) else "", []
