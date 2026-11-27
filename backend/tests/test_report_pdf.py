import json
from io import BytesIO
from pathlib import Path

import pytest
from pypdf import PdfReader

from app.report_pdf import render_report_pdf

PROJECT = {
    "aliases": ["清泉净水", "Qingquan"],
    "industry": "家用净水器",
    "site_url": "https://qingquan.example",
}


@pytest.fixture
def report():
    path = Path(__file__).parent / "fixtures" / "report_visibility_sample.json"
    return json.loads(path.read_text(encoding="utf-8"))


@pytest.mark.parametrize(
    ("locale", "title", "sample", "matrix", "sources", "unsupported"),
    [
        ("zh-CN", "品牌 AI 可见度报告", "示例数据", "平台 × 决策阶段", "引用来源", "不支持"),
        (
            "en-US", "Brand AI visibility report", "Sample data",
            "Platform × decision stage", "Citation sources", "Unsupported",
        ),
    ],
)
def test_render_report_pdf_extracts_brand_and_localized_sections(
    report, locale, title, sample, matrix, sources, unsupported
):
    data = render_report_pdf(report, PROJECT, locale)

    assert data.startswith(b"%PDF-")
    reader = PdfReader(BytesIO(data), strict=True)
    assert 2 <= len(reader.pages) <= 3
    assert reader.trailer["/Root"]["/Lang"] == ("en" if locale == "en-US" else "zh-CN")
    cover = reader.pages[0].extract_text()
    body = "\n".join(page.extract_text() for page in reader.pages[1:])
    assert "清泉净水" in cover
    assert title in cover
    assert sample in cover and sample in body
    assert "38" in cover and "432" in cover
    assert matrix in body and sources in body
    assert body.count(unsupported) == 2
    assert "0%" in body and "zhihu.com" in body and "31%" in body
    assert "沁源" in body and "82%" in body

    for page in reader.pages:
        fonts = page["/Resources"]["/Font"].values()
        assert any(
            "/ToUnicode" in font.get_object()
            and "/FontFile2" in font.get_object().get("/FontDescriptor", {})
            for font in fonts
        )


def test_official_sparse_report_uses_site_hostname_and_no_sample_label():
    report = {
        "by_platform": {"chatgpt": {"mention_rate": 0}},
        "meta": {"collected_via": "official API"},
    }
    data = render_report_pdf(report, {"site_url": "https://brand.example/path"}, "zh-CN")
    reader = PdfReader(BytesIO(data), strict=True)

    assert len(reader.pages) == 2
    cover, body = (page.extract_text() for page in reader.pages)
    assert "brand.example" in cover and "官方 API" in cover
    assert "示例数据" not in cover and "示例数据" not in body
    assert "不支持" not in body and "0%" in body
    assert "暂无引用来源" in body


def test_mixed_report_discloses_sample_data():
    data = render_report_pdf({"meta": {"collected_via": "mixed"}}, PROJECT, "en")
    cover, body = (page.extract_text() for page in PdfReader(BytesIO(data)).pages)

    assert "Includes sample data" in cover and "Includes sample data" in body
    assert "Official API and mock data" in cover


def test_cover_prefers_profile_brand_and_fits_hostname_on_one_line():
    report = {}
    project = {
        **PROJECT,
        "profile": {"brand": "品牌画像名称"},
        "brand_name": "备用品牌名",
        "name": "项目名称",
    }
    cover = PdfReader(BytesIO(render_report_pdf(report, project))).pages[0].extract_text()
    assert "品牌画像名称" in cover
    assert all(name not in cover for name in ("备用品牌名", "项目名称", "清泉净水"))

    hostname = "international-home-water-treatment-products.example-manufacturing.example"
    project = {"profile": None, "site_url": f"https://{hostname}"}
    page = PdfReader(BytesIO(render_report_pdf(report, project))).pages[0]
    title_sizes = []

    def collect_title_size(text, _cm, _tm, _font, size):
        if text.strip() == hostname:
            title_sizes.append(size)

    cover = page.extract_text(visitor_text=collect_title_size)
    assert hostname in cover.splitlines()
    assert len(title_sizes) == 1
    assert 0 < title_sizes[0] < 36
