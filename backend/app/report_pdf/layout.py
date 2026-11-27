from collections.abc import Iterable
from io import BytesIO
from math import isfinite
from threading import Lock
from urllib.parse import urlsplit
from xml.sax.saxutils import escape

from reportlab.lib.colors import HexColor, white
from reportlab.lib.enums import TA_CENTER, TA_RIGHT
from reportlab.lib.pagesizes import A4
from reportlab.lib.styles import ParagraphStyle
from reportlab.pdfbase.pdfmetrics import stringWidth
from reportlab.platypus import (
    Flowable,
    PageBreak,
    Paragraph,
    SimpleDocTemplate,
    Spacer,
    Table,
    TableStyle,
)

from .fonts import report_fonts
from .labels import LABELS, PLATFORMS

PAPER = HexColor("#F6F7F4")
INK = HexColor("#16213A")
SLATE = HexColor("#5A6377")
RULE = HexColor("#D7DBE2")
MARKER = HexColor("#FFE45C")
CITE = HexColor("#0E7A6B")
ABSENT = HexColor("#C2410C")
MATRIX_TINTS = (HexColor("#FFF8D4"), HexColor("#FFF0A4"), MARKER)

_MARGIN = 48
_WIDTH = A4[0] - 2 * _MARGIN
_COVER_PADDING = 30
_STAGES = ("discover", "solution", "compare", "choose_brand")
_PDF_LOCK = Lock()


def render_report_pdf(report: dict, project: dict, locale: str = "zh-CN") -> bytes:
    """Render the report API payload as a PDF with embedded Chinese TrueType fonts."""
    language = "en" if locale.lower().replace("_", "-").split("-")[0] == "en" else "zh"
    output = BytesIO()
    # ReportLab shares its font registry and subset state across documents.
    with _PDF_LOCK:
        layout = _ReportLayout(report, project, language, report_fonts())
        document = SimpleDocTemplate(
            output,
            pagesize=A4,
            title=f"{layout.brand} | {layout.labels['title']}",
            author=layout.labels["service"],
            lang="en" if language == "en" else "zh-CN",
            leftMargin=_MARGIN - 6,
            rightMargin=_MARGIN - 6,
            topMargin=57,
            bottomMargin=53,
            initialFontName=layout.regular,
        )
        document.build(
            layout.story(),
            onFirstPage=layout.page_frame,
            onLaterPages=layout.page_frame,
        )
    return output.getvalue()


def _brand_name(project: dict, fallback: str) -> tuple[str, bool]:
    profile = project.get("profile")
    for candidate in (
        profile.get("brand") if isinstance(profile, dict) else None,
        project.get("brand_name"),
        project.get("name"),
        *(project.get("aliases") or []),
    ):
        if isinstance(candidate, str) and candidate.strip():
            return candidate.strip(), False
    site_url = project.get("site_url") or ""
    hostname = urlsplit(site_url).hostname
    return (hostname, True) if hostname else (fallback, False)


def _number(value: object) -> float | None:
    if isinstance(value, (int, float)) and not isinstance(value, bool) and isfinite(value):
        return float(value)
    return None


def _display(value: object, *, percentage: bool = False) -> str:
    number = _number(value)
    if number is None:
        return "-"
    if percentage:
        return f"{number * 100:.1f}".removesuffix(".0") + "%"
    return f"{number:.1f}".removesuffix(".0")


def _heat(value: object):
    number = _number(value)
    if number is None or number <= 0:
        return PAPER
    if number >= 0.35:
        return MATRIX_TINTS[2]
    if number >= 0.15:
        return MATRIX_TINTS[1]
    return MATRIX_TINTS[0]


class _ShareBar(Flowable):
    def __init__(self, share: object):
        super().__init__()
        self.share = min(1.0, max(0.0, _number(share) or 0.0))
        self.height = 8

    def wrap(self, availWidth, availHeight):
        self.width = availWidth
        return self.width, self.height

    def draw(self):
        self.canv.setFillColor(PAPER)
        self.canv.roundRect(0, 1, self.width, 6, 3, stroke=0, fill=1)
        if self.share:
            fill_width = self.width * self.share
            self.canv.setFillColor(CITE)
            self.canv.roundRect(0, 1, fill_width, 6, min(3, fill_width / 2), stroke=0, fill=1)


class _ReportLayout:
    def __init__(self, report: dict, project: dict, language: str, fonts: tuple[str, str]):
        self.report = report
        self.project = project
        self.language = language
        self.labels = LABELS[language]
        self.regular, self.heading = fonts
        self.brand, self.brand_from_hostname = _brand_name(project, self.labels["brand"])
        self.meta = report.get("meta") or {}
        self.collection = str(self.meta.get("collected_via") or "").strip()
        collection = self.collection.casefold()
        is_sample = bool(
            self.meta.get("is_sample")
            or report.get("is_sample")
            or collection.startswith(("mock", "sample", "demo", "fixture", "示例", "模拟"))
        )
        self.sample_label = ""
        if collection == "mixed":
            self.sample_label = self.labels["mixed_sample"]
            self.collection = self.labels["mixed_source"]
        elif is_sample:
            self.sample_label = self.labels["sample"]
            self.collection = self.labels["sample_source"]
        elif collection == "official api":
            self.collection = self.labels["official"]
        elif collection == "unavailable":
            self.collection = self.labels["unavailable"]
        self.styles = self._styles()

    def _styles(self) -> dict[str, ParagraphStyle]:
        base = ParagraphStyle(
            "body", fontName=self.regular, fontSize=10, leading=15, textColor=INK,
        )
        wrap = "CJK" if self.language == "zh" else None
        return {
            "body": base,
            "muted": ParagraphStyle("muted", parent=base, fontSize=9, textColor=SLATE),
            "cover_brand": ParagraphStyle(
                "cover_brand", parent=base, fontName=self.heading, wordWrap="CJK",
                textColor=white, fontSize=36, leading=45,
            ),
            "cover_title": ParagraphStyle(
                "cover_title", parent=base, fontName=self.heading, wordWrap=wrap,
                textColor=white, fontSize=22, leading=30,
            ),
            "cover_muted": ParagraphStyle(
                "cover_muted", parent=base, textColor=HexColor("#C4CDDF"), wordWrap="CJK",
            ),
            "score": ParagraphStyle(
                "score", parent=base, fontName=self.heading, fontSize=48, leading=55,
            ),
            "section": ParagraphStyle(
                "section", parent=base, fontName=self.heading, fontSize=17, leading=23,
                spaceAfter=8, keepWithNext=True,
            ),
            "metric": ParagraphStyle(
                "metric", parent=base, fontName=self.heading, fontSize=19, leading=24,
            ),
            "label": ParagraphStyle(
                "label", parent=base, fontName=self.heading, fontSize=9, leading=13,
                wordWrap=wrap,
            ),
            "table": ParagraphStyle("table", parent=base, fontSize=9, leading=13, wordWrap=wrap),
            "table_center": ParagraphStyle(
                "table_center", parent=base, fontSize=8.5, leading=12,
                alignment=TA_CENTER, wordWrap=wrap,
            ),
            "table_right": ParagraphStyle(
                "table_right", parent=base, fontSize=9, leading=13, alignment=TA_RIGHT,
            ),
            "unsupported": ParagraphStyle(
                "unsupported", parent=base, fontSize=8, leading=12,
                alignment=TA_CENTER, textColor=ABSENT,
            ),
            "domain": ParagraphStyle(
                "domain", parent=base, fontSize=9, leading=13, textColor=CITE, wordWrap="CJK",
            ),
        }

    def _p(self, text: object, style: str = "body") -> Paragraph:
        return Paragraph(escape(str(text)), self.styles[style])

    def _label(self, key: str, style: str = "label") -> Paragraph:
        return self._p(self.labels[key], style)

    def page_frame(self, canvas, document) -> None:
        width, height = A4
        canvas.saveState()
        canvas.setFillColor(PAPER)
        canvas.rect(0, 0, width, height, stroke=0, fill=1)
        canvas.setStrokeColor(RULE)
        canvas.line(_MARGIN, height - 47, width - _MARGIN, height - 47)
        canvas.line(_MARGIN, 42, width - _MARGIN, 42)
        canvas.setFont(self.heading, 10)
        canvas.setFillColor(INK)
        canvas.drawString(_MARGIN, height - 36, self.labels["service"])
        if self.sample_label:
            canvas.setFillColor(ABSENT)
            canvas.drawRightString(width - _MARGIN, height - 36, self.sample_label)
        canvas.setFont(self.regular, 8)
        canvas.setFillColor(SLATE)
        canvas.drawString(_MARGIN, 27, self.labels["title"])
        canvas.drawRightString(width - _MARGIN, 27, str(document.page))
        canvas.restoreState()

    def story(self) -> list[Flowable]:
        output = [*self._cover(), PageBreak(), *self._metrics(), Spacer(1, 18)]
        output.extend(self._matrix())
        output.extend([Spacer(1, 18), *self._sources()])
        if self.report.get("competitors_sov"):
            output.extend([Spacer(1, 18), *self._competitors()])
        return output

    def _cover(self) -> Iterable[Flowable]:
        project_context = [
            self._p(value, "cover_muted")
            for value in (self.project.get("site_url"), self.project.get("industry"))
            if value
        ]
        hero = Table(
            [[[
                self._cover_brand(),
                Spacer(1, 12),
                self._label("title", "cover_title"),
                Spacer(1, 20),
                *project_context,
            ]]],
            colWidths=[_WIDTH],
            minRowHeights=[278],
            style=TableStyle([
                ("BACKGROUND", (0, 0), (-1, -1), INK),
                ("VALIGN", (0, 0), (-1, -1), "MIDDLE"),
                ("LEFTPADDING", (0, 0), (-1, -1), _COVER_PADDING),
                ("RIGHTPADDING", (0, 0), (-1, -1), _COVER_PADDING),
                ("TOPPADDING", (0, 0), (-1, -1), 26),
                ("BOTTOMPADDING", (0, 0), (-1, -1), 26),
            ]),
        )
        yield Spacer(1, 44)
        yield hero
        yield Spacer(1, 15)

        scope = [self._label("scope"), Spacer(1, 5)]
        for key in ("questions", "platforms", "samples", "answers"):
            if _number(self.meta.get(key)) is not None:
                scope.append(self._p(f"{self.labels[key]}  {_display(self.meta[key])}"))
        if self.collection:
            scope.append(self._p(f"{self.labels['collection']}  {self.collection}", "muted"))
        if len(scope) == 2:
            scope.append(self._p("-"))
        score = [self._label("score"), self._p(_display(self.report.get("score")), "score")]
        yield self._table([[score, scope]], [152, _WIDTH - 152], padding=16)

    def _cover_brand(self) -> Paragraph:
        if not self.brand_from_hostname:
            return self._p(self.brand, "cover_brand")

        brand_style = self.styles["cover_brand"]
        available_width = _WIDTH - 2 * _COVER_PADDING
        text_width = stringWidth(self.brand, brand_style.fontName, brand_style.fontSize)
        scale = min(1.0, (available_width - 1) / text_width)
        fitted = ParagraphStyle(
            "cover_hostname", parent=brand_style, wordWrap=None, splitLongWords=False,
            fontSize=brand_style.fontSize * scale, leading=brand_style.leading * scale,
        )
        return Paragraph(escape(self.brand), fitted)

    def _metrics(self) -> Iterable[Flowable]:
        metrics = self.report.get("metrics") or {}
        sentiment = metrics.get("sentiment") or {}
        yield self._label("metrics", "section")
        keys = ("mention_rate", "top1_rate", "citation_rate", "sov")
        cards = [[
            self._label(key, "muted"),
            self._p(_display(metrics.get(key), percentage=True), "metric"),
        ] for key in keys]
        yield self._table([cards], [_WIDTH / 4] * 4, padding=9, extra=[
            ("BACKGROUND", (0, 0), (0, 0), _heat(metrics.get("mention_rate"))),
        ])
        details = (
            ("avg_rank", _display(metrics.get("avg_rank"))),
            ("accuracy_rate", _display(metrics.get("accuracy_rate"), percentage=True)),
            *((key, _display(sentiment.get(key), percentage=True))
              for key in ("positive", "neutral", "negative")),
        )
        cells = [[self._label(key, "muted"), self._p(value, "label")] for key, value in details]
        yield self._table([cells], [_WIDTH / 5] * 5, padding=7)

    def _matrix(self) -> Iterable[Flowable]:
        matrix = self.report.get("matrix") or {}
        by_platform = self.report.get("by_platform") or {}
        platforms = dict.fromkeys([*by_platform, *matrix])
        yield self._label("matrix", "section")
        if not platforms:
            yield self._label("empty_matrix", "muted")
            return
        yield self._label("matrix_note", "muted")
        yield Spacer(1, 5)

        stages = _STAGES
        if any("brand_check" in (rates or {}) for rates in matrix.values()):
            stages += ("brand_check",)
        headers = ("platforms", "mention_rate", *stages, "citation_rate")
        rows = [[self._label(key, "table_center") for key in headers]]
        heat_cells = []
        for row_index, platform in enumerate(platforms, start=1):
            rates = matrix.get(platform) or {}
            totals = by_platform.get(platform) or {}
            name = PLATFORMS.get(platform, (platform, platform))[int(self.language == "en")]
            values = [totals.get("mention_rate"), *(rates.get(stage) for stage in stages)]
            row = [self._p(name, "table")]
            for col_index, value in enumerate(values, start=1):
                row.append(self._p(_display(value, percentage=True), "table_center"))
                if _number(value) is not None:
                    position = (col_index, row_index)
                    heat_cells.append(("BACKGROUND", position, position, _heat(value)))
            if "citation_rate" in totals and totals["citation_rate"] is None:
                row.append(self._label("unsupported", "unsupported"))
            else:
                row.append(self._p(_display(totals.get("citation_rate"), percentage=True), "table_center"))
            rows.append(row)

        stage_width = (_WIDTH - 84 - 60 - 69) / len(stages)
        widths = [84, 60, *([stage_width] * len(stages)), 69]
        yield self._table(rows, widths, repeat_rows=1, padding=5, extra=heat_cells)

    def _sources(self) -> Iterable[Flowable]:
        yield self._label("sources", "section")
        sources = self.report.get("citation_sources") or []
        if not sources:
            yield self._label("empty_sources", "muted")
            return
        rows = [[self._label("domain"), "", self._label("share", "table_right")]]
        for source in sources:
            share = source.get("share")
            rows.append([
                self._p(source.get("domain") or "-", "domain"),
                _ShareBar(share),
                self._p(_display(share, percentage=True), "table_right"),
            ])
        yield self._table(rows, [_WIDTH * 0.44, _WIDTH * 0.39, _WIDTH * 0.17], repeat_rows=1)

    def _competitors(self) -> Iterable[Flowable]:
        yield self._label("competitors", "section")
        rows = [[self._label("competitor"), self._label("sov", "table_right")]]
        rows.extend([
            self._p(name, "table"),
            self._p(_display(share, percentage=True), "table_right"),
        ] for name, share in self.report["competitors_sov"].items())
        yield self._table(rows, [_WIDTH * 0.8, _WIDTH * 0.2], repeat_rows=1)

    def _table(
        self, rows, widths, *, repeat_rows: int = 0, padding: int = 6, extra=()
    ) -> Table:
        commands = [
            ("FONTNAME", (0, 0), (-1, -1), self.regular),
            ("BACKGROUND", (0, 0), (-1, -1), white),
            ("VALIGN", (0, 0), (-1, -1), "MIDDLE"),
            ("GRID", (0, 0), (-1, -1), 0.5, RULE),
            ("LEFTPADDING", (0, 0), (-1, -1), padding),
            ("RIGHTPADDING", (0, 0), (-1, -1), padding),
            ("TOPPADDING", (0, 0), (-1, -1), padding),
            ("BOTTOMPADDING", (0, 0), (-1, -1), padding),
        ]
        if repeat_rows:
            commands.append(("BACKGROUND", (0, 0), (-1, 0), PAPER))
        return Table(
            rows, colWidths=widths, repeatRows=repeat_rows,
            style=TableStyle([*commands, *extra]),
        )
