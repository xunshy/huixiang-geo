import os
from typing import Any

from .base import HTTPProvider, ProviderError, chat_choice, json_object

_WEB_SEARCH = "$web_search"
_MAX_SEARCH_TURNS = 3


class KimiProvider(HTTPProvider):
    platform = "kimi"
    endpoint = "https://api.moonshot.cn/v1/chat/completions"
    api_key_env = "MOONSHOT_API_KEY"

    def _payload(self, question: str) -> dict[str, Any]:
        return {
            "model": os.getenv("KIMI_MODEL", "kimi-k2.5"),
            "messages": [{"role": "user", "content": question}],
            "tools": [{"type": "builtin_function", "function": {"name": _WEB_SEARCH}}],
        }

    async def _complete(self, api_key: str, payload: dict[str, Any]) -> dict[str, Any]:
        for turn in range(_MAX_SEARCH_TURNS + 1):
            raw = await self._request_json(api_key, payload)
            choice = chat_choice(raw)
            if choice.get("finish_reason") != "tool_calls":
                return raw
            if turn == _MAX_SEARCH_TURNS:
                break
            message = json_object(choice.get("message"))
            payload["messages"].append(message)
            payload["messages"].extend(_search_results(message.get("tool_calls")))
        raise ProviderError("kimi: web search continuation limit reached")

    def _parse(self, raw: dict[str, Any]) -> tuple[str, list[object]]:
        content = json_object(chat_choice(raw).get("message")).get("content")
        return content if isinstance(content, str) else "", []


def _search_results(calls: object) -> list[dict[str, str]]:
    if not isinstance(calls, list) or not calls:
        raise ProviderError("kimi: missing web search tool calls")
    results = []
    for call in calls:
        tool_call = json_object(call)
        function = json_object(tool_call.get("function"))
        call_id, arguments = tool_call.get("id"), function.get("arguments")
        if function.get("name") != _WEB_SEARCH:
            raise ProviderError("kimi: unexpected tool call")
        if not isinstance(call_id, str) or not call_id or not isinstance(arguments, str):
            raise ProviderError("kimi: malformed web search tool call")
        results.append({
            "role": "tool",
            "tool_call_id": call_id,
            "name": _WEB_SEARCH,
            "content": arguments,
        })
    return results
