from typing import Final

CITATION_UNSUPPORTED_PLATFORMS: Final = frozenset({"kimi", "qwen", "deepseek"})
CITATION_SOURCES_LIMIT: Final = 10

# A missing observation (e.g. no checked claims) is excluded and the
# remaining weights are renormalized. Rank uses 1 / average rank.
# Rank, positive sentiment, and accuracy are multiplied by the overall
# mention rate before scoring so rare mentions cannot earn full credit.
SCORE_WEIGHTS: Final = {
    "mention_rate": 0.25,
    "top1_rate": 0.15,
    "avg_rank": 0.10,
    "citation_rate": 0.15,
    "sov": 0.15,
    "sentiment": 0.10,
    "accuracy_rate": 0.10,
}
