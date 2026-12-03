#!/usr/bin/env python3
"""Offline regression checks for the DualCalc / MathCalc resource integration."""
from __future__ import annotations

import hashlib
import json
from pathlib import Path

from bs4 import BeautifulSoup

ROOT = Path(__file__).resolve().parents[1]
URL = "https://mathcalc.kingaihome.org/"
ZH = "DualCalc 計算機工作室"
EN = "DualCalc Calculator Workbench"
SLUG = "dualcalc-calculator-workbench"
SHOT = f"assets/screenshots/{SLUG}.png"


def read(path: str) -> str:
    return (ROOT / path).read_text(encoding="utf-8")


def main() -> None:
    data = json.loads(read("assets/deck/slides-data.json"))
    manifest = json.loads(read("assets/deck/deck-manifest.json"))
    captures = json.loads(read("assets/screenshots/capture-manifest.json"))

    sections = data["sections"]
    tools = [tool for section in sections for tool in section["tools"]]
    resource_section = next(section for section in sections if section["id"] == "resources")
    matches = [tool for tool in resource_section["tools"] if tool.get("url") == URL]
    assert len(matches) == 1, "MathCalc must occur exactly once in the resources tools"
    assert resource_section["tools"][2] is matches[0], "MathCalc must be the third resources tool"
    tool = matches[0]
    assert tool["zh"] == ZH and tool["en"] == EN
    assert tool["shot"] == SHOT
    assert isinstance(tool.get("qr"), str) and tool["qr"]
    assert len(tool.get("points_zh", [])) == 3
    assert len(tool.get("points_en", [])) == 3

    index = BeautifulSoup(read("index.html"), "html.parser")
    index_resources = index.select_one("#resources")
    assert index_resources is not None
    index_links = index_resources.find_all("a", href=URL)
    assert len(index_links) == 1
    card = index_links[0].find_parent("article")
    assert card is not None
    title = card.select_one(".card-title")
    assert title is not None and title.get("data-zh") == ZH and title.get("data-en") == EN

    guide = BeautifulSoup(read("guide.html"), "html.parser")
    mathcalc_sections = guide.select("section#mathcalc")
    assert len(mathcalc_sections) == 1
    mathcalc = mathcalc_sections[0]
    assert len(mathcalc.find_all("a", href=URL)) >= 1
    guide_text = mathcalc.get_text(" ", strip=True)
    assert "非官方" in guide_text
    assert any("non-official" in node.get("data-en", "") for node in mathcalc.select("[data-en]"))
    overview = guide.select_one("#overview")
    sidebar = guide.select_one(".sidebar-nav")
    assert overview is not None and len(overview.select('a[href="#mathcalc"]')) == 1
    assert sidebar is not None and len(sidebar.select('a[href="#mathcalc"]')) == 1

    guide_md = read("guide.md")
    assert URL in guide_md and ZH in guide_md and EN in guide_md
    for suffix in ("/library", "/studio", "/guide", "/export"):
        assert suffix in guide_md

    matching_slides = [slide for slide in data["slides"] if URL in slide.get("tools", [])]
    assert len(matching_slides) == 1
    slide = matching_slides[0]
    assert slide["kind"] == "category" and slide["section_id"] == "resources"
    assert slide["zh"] == [f"{ZH}：{tool['points_zh'][0]}"]
    assert slide["en"] == [f"{EN}: {tool['points_en'][0]}"]
    assert any(URL in item for item in slide["tools"])

    png = ROOT / SHOT
    assert png.is_file() and png.stat().st_size > 0
    capture_matches = [entry for entry in captures["captures"] if entry.get("slug") == SLUG]
    assert len(capture_matches) == 1
    expected_sha = hashlib.sha256(png.read_bytes()).hexdigest()
    assert capture_matches[0].get("sha256") == expected_sha

    qr_tools = [tool for tool in tools if tool.get("qr")]
    shot_tools = [tool for tool in tools if tool.get("shot")]
    assert manifest["tool_count"] == len(tools)
    assert manifest["qr_count"] == len(qr_tools)
    assert manifest["shot_count"] == len(shot_tools)
    assert manifest["slides"] == len(data["slides"])
    assert data["manifest"]["tool_count"] == len(tools)
    assert data["manifest"]["qr_count"] == len(qr_tools)
    assert data["manifest"]["shot_count"] == len(shot_tools)
    assert data["manifest"]["slides"] == len(data["slides"])

    print(f"MathCalc regression OK: {len(tools)} tools, {len(qr_tools)} QR, "
          f"{len(shot_tools)} screenshots, {len(data['slides'])} slides")


if __name__ == "__main__":
    main()
