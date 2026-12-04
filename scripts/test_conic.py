#!/usr/bin/env python3
"""Offline regression checks for the M2 Conic Sections Studio integration."""
import hashlib
import json
from pathlib import Path

from bs4 import BeautifulSoup


ROOT = Path(__file__).resolve().parents[1]
URL = "https://kingtmc314.github.io/conic-sections-visualizer/"
ZH = "圓錐曲線視覺化工作室"
EN = "Conic Sections Studio"
SLUG = "conic-sections-studio"
SHOT = "assets/screenshots/conic-sections-studio.png"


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

    # Homepage: exactly one M2 Algebra card, in source order after Vectors and before Calculus.
    m2 = home.find("section", id="m2")
    assert m2 is not None, "homepage M2 section missing"
    algebra_headers = m2.select('h3[data-zh="代數"]')
    assert len(algebra_headers) == 1, "M2 Algebra subcategory must occur once"
    algebra = algebra_headers[0].find_parent(class_="sub-category")
    assert algebra is not None
    cards = algebra.select(".tool-card")
    matches = [card for card in cards if exact_links(card, URL)]
    assert len(matches) == 1, "Conic tool must have exactly one M2 Algebra homepage card"
    card = matches[0]
    title = card.select_one("h3.card-title")
    assert title and title.get("data-zh") == ZH and title.get("data-en") == EN
    assert len(card.select('h3.card-title[data-zh="%s"][data-en="%s"]' % (ZH, EN))) == 1
    tags = {(tag.get("data-zh"), tag.get("data-en")) for tag in card.select(".card-tags .tag")}
    assert ("延伸探索", "Enrichment") in tags, "homepage enrichment tag missing"
    assert len(exact_links(card, URL)) == 1

    all_m2_cards = m2.select(".tool-card")
    vector_pos = next((i for i, c in enumerate(all_m2_cards) if exact_links(c, "https://kingtmc314.github.io/linear-algebra-lab/apps/vector/")), None)
    conic_pos = all_m2_cards.index(card)
    calc_pos = next((i for i, c in enumerate(all_m2_cards) if exact_links(c, "https://calcquest.kingaihome.org")), None)
    assert vector_pos is not None and calc_pos is not None and vector_pos < conic_pos < calc_pos

    # Guide: one section, one sidebar entry, and one overview entry, all linked to the exact URL.
    sections = guide.find_all("section", id="conic-sections")
    assert len(sections) == 1
    section = sections[0]
    guide_title = section.select_one("h2")
    assert guide_title and guide_title.get("data-zh") == ZH and guide_title.get("data-en") == EN
    badge = section.select_one(".badge-m2")
    assert badge is not None
    assert len(exact_links(section, URL)) == 1
    sidebar = guide.select('.sidebar-nav a[href="#conic-sections"]')
    overview = guide.select('#overview a.toc-card[href="#conic-sections"]')
    assert len(sidebar) == 1 and len(overview) == 1
    assert sidebar[0].get("data-zh") == ZH and sidebar[0].get("data-en") == EN
    overview_label = overview[0].select_one("[data-zh][data-en]")
    assert overview_label.get("data-zh") == ZH and overview_label.get("data-en") == EN
    assert URL in guide_md and ZH in guide_md and EN in guide_md and "#conic-sections" in guide_md

    # Screenshot and capture record are offline artifacts; the capture SHA must match the PNG.
    shot_path = ROOT / SHOT
    assert shot_path.is_file() and shot_path.stat().st_size > 0
    records = [record for record in capture.get("captures", []) if record.get("slug") == SLUG]
    assert len(records) == 1
    record = records[0]
    assert record.get("source_url") == URL and record.get("status") == "ok"
    assert record.get("sha256") == hashlib.sha256(shot_path.read_bytes()).hexdigest()

    # Deck source: exactly one M2 Algebra tool with three bilingual points, QR and screenshot.
    sections_data = data["sections"]
    m2_data = [section for section in sections_data if section.get("id") == "m2"]
    assert len(m2_data) == 1
    m2_tools = m2_data[0]["tools"]
    tool_hits = [tool for tool in m2_tools if tool.get("url") == URL]
    assert len(tool_hits) == 1
    tool = tool_hits[0]
    assert tool.get("zh") == ZH and tool.get("en") == EN
    assert tool.get("subcategory_zh") == "代數" and tool.get("subcategory_en") == "Algebra"
    assert len(tool.get("points_zh", [])) == 3 and len(tool.get("points_en", [])) == 3
    assert tool.get("qr") and tool.get("shot") == SHOT
    assert (ROOT / tool["qr"]).is_file()

    matching_slides = [
        slide for slide in data["slides"]
        if slide.get("kind") == "category"
        and slide.get("section_id") == "m2"
        and URL in slide.get("tools", [])
    ]
    assert len(matching_slides) == 1
    slide = matching_slides[0]
    assert slide.get("subcategory_zh") == "代數"
    assert slide.get("tools", []).count(URL) == 1
    assert len(slide.get("zh", [])) == 1 and len(slide.get("en", [])) == 1
    assert slide["zh"][0].startswith(f"{ZH}：{tool['points_zh'][0]}")
    assert slide["en"][0].startswith(f"{EN}: {tool['points_en'][0]}")

    # Derived consistency checks protect all generated counts without hard-coding totals.
    tools = [tool for section in sections_data for tool in section["tools"]]
    manifest = data["manifest"]
    assert manifest["tool_count"] == len(tools)
    assert manifest["qr_count"] == sum(bool(tool.get("qr")) for tool in tools)
    assert manifest.get("shot_count") == sum(bool(tool.get("shot")) for tool in tools)
    assert manifest["slides"] == len(data["slides"])
    assert len([slide for slide in data["slides"] if slide.get("kind") == "category" and URL in slide.get("tools", [])]) == 1
    print(f"Conic regression OK: {ZH} / {EN}; {len(tools)} tools, {manifest['qr_count']} QR records, {manifest.get('shot_count')} screenshots, {manifest['slides']} slides")


if __name__ == "__main__":
    main()
