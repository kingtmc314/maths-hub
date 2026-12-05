#!/usr/bin/env python3
"""Offline regression checks for the HKDSE Core Topics Training resource."""
import hashlib
import json
from pathlib import Path

from bs4 import BeautifulSoup


ROOT = Path(__file__).resolve().parents[1]
URL = "https://kingtmc314.github.io/hkdse-training/"
ZH = "HKDSE 核心題型訓練"
EN = "HKDSE Core Topics Training"
SLUG = "hkdse-core-topics-training"
SHOT = "assets/screenshots/hkdse-core-topics-training.png"


def soup(path):
    return BeautifulSoup(path.read_text(encoding="utf-8"), "html.parser")


def exact_links(document, href):
    return document.find_all("a", href=href)


def main():
    home = soup(ROOT / "index.html")
    guide = soup(ROOT / "guide.html")
    guide_md = (ROOT / "guide.md").read_text(encoding="utf-8")
    data = json.loads((ROOT / "assets/deck/slides-data.json").read_text(encoding="utf-8"))
    capture = json.loads((ROOT / "assets/screenshots/capture-manifest.json").read_text(encoding="utf-8"))

    # Homepage: one external card globally, in Learning Resources after DualCalc.
    all_cards = home.select(".tool-card")
    matching_cards = [card for card in all_cards if exact_links(card, URL)]
    assert len(matching_cards) == 1, "HKDSE tool must have exactly one homepage card globally"
    card = matching_cards[0]
    resources = home.find("section", id="resources")
    assert resources is not None, "homepage Learning Resources section missing"
    assert card in resources.select(".tool-card")
    title = card.select_one("h3.card-title")
    assert title and title.get("data-zh") == ZH and title.get("data-en") == EN
    assert len(card.select('h3.card-title[data-zh="%s"][data-en="%s"]' % (ZH, EN))) == 1
    resource_cards = resources.select(".tool-card")
    resource_pos = resource_cards.index(card)
    dualcalc_pos = next(
        (i for i, item in enumerate(resource_cards)
         if exact_links(item, "https://mathcalc.kingaihome.org/")),
        None,
    )
    assert dualcalc_pos is not None and dualcalc_pos < resource_pos
    assert not any(exact_links(section, URL) for section in home.select("#core, #m2"))

    # Guide: one resource section, exact primary link, and one sidebar entry.
    sections = guide.find_all("section", id="hkdse-training")
    assert len(sections) == 1
    section = sections[0]
    assert section.get("data-category") == "resources"
    guide_title = section.select_one("h2")
    assert guide_title and guide_title.get("data-zh") == ZH and guide_title.get("data-en") == EN
    primary = section.select('.tool-header-link[href="%s"]' % URL)
    assert len(primary) == 1
    sidebar = guide.select('.sidebar-nav a[href="#hkdse-training"]')
    assert len(sidebar) == 1
    assert sidebar[0].get("data-zh") == ZH and sidebar[0].get("data-en") == EN
    overview = guide.select('#overview a.toc-card[href="#hkdse-training"]')
    assert len(overview) == 1
    overview_label = overview[0].select_one("span[data-zh][data-en]")
    assert overview_label and overview_label.get("data-zh") == ZH and overview_label.get("data-en") == EN
    assert not overview[0].has_attr("data-zh") and not overview[0].has_attr("data-en")
    assert overview[0].select_one(".toc-card-num.resources") is not None
    assert URL in guide_md and ZH in guide_md and EN in guide_md and "#hkdse-training" in guide_md
    assert any(URL in line and ZH in line for line in guide_md.splitlines() if line.startswith("| 學習資源 |"))

    # Screenshot and capture record are offline artifacts; the capture SHA must match the PNG.
    shot_path = ROOT / SHOT
    assert shot_path.is_file() and shot_path.stat().st_size > 0
    records = [record for record in capture.get("captures", []) if record.get("slug") == SLUG]
    assert len(records) == 1
    record = records[0]
    assert record.get("source_url") == URL and record.get("status") == "ok"
    assert record.get("sha256") == hashlib.sha256(shot_path.read_bytes()).hexdigest()

    # Deck source: exactly one Learning Resources tool with three bilingual points, QR and screenshot.
    sections_data = data["sections"]
    resource_data = [item for item in sections_data if item.get("id") == "resources"]
    assert len(resource_data) == 1
    resource_tools = resource_data[0]["tools"]
    tool_hits = [tool for tool in resource_tools if tool.get("url") == URL]
    assert len(tool_hits) == 1
    tool = tool_hits[0]
    assert tool.get("zh") == ZH and tool.get("en") == EN
    assert len(tool.get("points_zh", [])) == 3 and len(tool.get("points_en", [])) == 3
    assert tool.get("qr") and tool.get("shot") == SHOT
    assert (ROOT / tool["qr"]).is_file()

    matching_slides = [
        slide for slide in data["slides"]
        if slide.get("kind") == "category"
        and slide.get("section_id") == "resources"
        and URL in slide.get("tools", [])
    ]
    assert len(matching_slides) == 1
    slide = matching_slides[0]
    assert slide.get("tools", []).count(URL) == 1
    assert len(slide.get("zh", [])) == 1 and len(slide.get("en", [])) == 1
    assert slide["zh"][0].startswith(f"{ZH}：{tool['points_zh'][0]}")
    assert slide["en"][0].startswith(f"{EN}: {tool['points_en'][0]}")
    assert all(point not in slide["zh"][0] for point in tool["points_zh"][1:])
    assert all(point not in slide["en"][0] for point in tool["points_en"][1:])

    # Derived consistency checks protect all generated counts without hard-coding totals.
    tools = [tool for section in sections_data for tool in section["tools"]]
    manifest = data["manifest"]
    assert manifest["tool_count"] == len(tools)
    assert manifest["qr_count"] == sum(bool(tool.get("qr")) for tool in tools)
    assert manifest.get("shot_count") == sum(bool(tool.get("shot")) for tool in tools)
    assert manifest["slides"] == len(data["slides"])
    assert len([slide for slide in data["slides"] if slide.get("kind") == "category" and URL in slide.get("tools", [])]) == 1
    print(f"HKDSE regression OK: {ZH} / {EN}; {len(tools)} tools, {manifest['qr_count']} QR records, {manifest.get('shot_count')} screenshots, {manifest['slides']} slides")


if __name__ == "__main__":
    main()
