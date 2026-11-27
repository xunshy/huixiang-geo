import os
from typing import Any

from .base import HTTPProvider, responses_answer


class DoubaoProvider(HTTPProvider):
    platform = "doubao"
    endpoint = "https://ark.cn-beijing.volces.com/api/v3/responses"
    api_key_env = "ARK_API_KEY"

    def _payload(self, question: str) -> dict[str, Any]:
        payload = {
            "model": os.getenv("DOUBAO_MODEL", "doubao-seed-2-1-pro-260915"),
            "input": [{"role": "user", "content": [{"type": "input_text", "text": question}]}],
        }
        if os.getenv("DOUBAO_WEB_SEARCH", "1") != "0":
            payload["tools"] = [{"type": "web_search"}]
        return payload

    def _parse(self, raw: dict[str, Any]) -> tuple[str, list[object]]:
        return responses_answer(raw)
