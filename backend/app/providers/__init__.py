from .base import (
    BaseProvider,
    Citation,
    ProviderAnswer,
    ProviderConfigurationError,
    ProviderError,
    live_enabled,
)
from .chatgpt import ChatGPTProvider
from .claude import ClaudeProvider
from .deepseek import DeepSeekProvider
from .doubao import DoubaoProvider
from .gemini import GeminiProvider
from .kimi import KimiProvider
from .mock import MockProvider
from .perplexity import PerplexityProvider
from .qwen import QwenProvider

__all__ = [
    "BaseProvider",
    "ChatGPTProvider",
    "Citation",
    "ClaudeProvider",
    "DeepSeekProvider",
    "DoubaoProvider",
    "GeminiProvider",
    "KimiProvider",
    "MockProvider",
    "PerplexityProvider",
    "ProviderAnswer",
    "ProviderConfigurationError",
    "ProviderError",
    "QwenProvider",
    "get_provider",
]

_PROVIDERS = {
    "chatgpt": ChatGPTProvider,
    "claude": ClaudeProvider,
    "deepseek": DeepSeekProvider,
    "doubao": DoubaoProvider,
    "gemini": GeminiProvider,
    "kimi": KimiProvider,
    "perplexity": PerplexityProvider,
    "qwen": QwenProvider,
}


def get_provider(platform: str) -> BaseProvider:
    """Select a live adapter only when GEO_LIVE=1, otherwise return a mock."""
    if platform not in _PROVIDERS:
        raise ProviderConfigurationError(f"Unsupported platform: {platform}")
    if not live_enabled():
        return MockProvider(platform)
    return _PROVIDERS[platform]()
