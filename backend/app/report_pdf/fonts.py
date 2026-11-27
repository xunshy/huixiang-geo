import os
from functools import cache
from hashlib import sha256
from pathlib import Path

from reportlab.pdfbase import pdfmetrics
from reportlab.pdfbase.ttfonts import TTFont, TTFError

_CJK_SAMPLE = "回响品牌报告可见度引用不支持示例数据"


@cache
def _register(path: Path) -> str:
    name = f"GeoReport-{sha256(os.fsencode(path)).hexdigest()[:16]}"
    font = TTFont(name, str(path))
    if any(not font.face.charToGlyph.get(ord(character)) for character in _CJK_SAMPLE):
        raise TTFError("font does not cover the report's Chinese characters")
    pdfmetrics.registerFont(font)
    return name


def _find_font(setting: str, candidates: list[Path]) -> str | None:
    configured = os.getenv(setting)
    if configured:
        path = Path(configured).expanduser().resolve()
        try:
            if not path.is_file():
                raise FileNotFoundError(path)
            return _register(path)
        except (OSError, TTFError) as exc:
            raise ValueError(f"{setting} must point to a Chinese TrueType font") from exc

    for path in candidates:
        if path.is_file():
            try:
                return _register(path.resolve())
            except (OSError, TTFError):
                continue
    return None


def report_fonts() -> tuple[str, str]:
    """Find embeddable CJK faces on the host or use configured TrueType files."""
    regular_candidates: list[Path] = []
    heading_candidates: list[Path] = []
    if os.name == "nt":
        windows_fonts = Path(os.environ.get("WINDIR", "C:/Windows")) / "Fonts"
        regular_candidates = [
            windows_fonts / filename for filename in (
                "NotoSansSC-Regular.ttf", "Noto Sans SC (TrueType).otf",
                "msyh.ttc", "Deng.ttf", "simsun.ttc", "NotoSansSC-VF.ttf",
            )
        ]
        heading_candidates = [
            windows_fonts / filename for filename in (
                "NotoSerifSC-Bold.ttf", "Noto Sans SC Bold (TrueType).otf",
                "NotoSansSC-Bold.ttf", "msyhbd.ttc", "Dengb.ttf",
            )
        ]
    regular_candidates.extend([
        Path("/usr/share/fonts/truetype/noto/NotoSansSC-Regular.ttf"),
        Path("/usr/share/fonts/truetype/wqy/wqy-zenhei.ttc"),
    ])

    regular = _find_font("GEO_PDF_FONT_PATH", regular_candidates)
    if regular is None:
        raise RuntimeError(
            "No Chinese TrueType font found. Set GEO_PDF_FONT_PATH to a Chinese TTF or TTC file."
        )
    heading = _find_font("GEO_PDF_HEADING_FONT_PATH", heading_candidates)
    return regular, heading or regular
