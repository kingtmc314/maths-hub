#!/usr/bin/env python3
"""Augment the existing Maths Hub PPTX in place, without rebuilding its slides.

Integration (after build_deck.py saves the base PPTX and prepares its dictionaries)::

    from add_deck_qr import augment_deck
    report = augment_deck(pptx_path, web, manifest)
    # Then persist web and manifest as usual; both are mutated in place.

CLI::

    .venv/bin/python scripts/add_deck_qr.py

Requires python-pptx, qrcode[pil], Pillow and zxing-cpp. Category titles,
paragraphs, screenshots, and the comparison table are preserved. Only feature
and link text-box widths are reduced. Every QR picture is a hyperlink to the
exact URL, including queries and trailing slashes. Named QR pictures and our
marked directory slides are removed/replaced on a repeat run; original text-box
widths are recovered from the QR picture's alternative-text metadata.
"""
from __future__ import annotations

import argparse
import copy
import hashlib
import io
import json
import re
from pathlib import Path
from zipfile import ZipFile

import qrcode
import zxingcpp
from PIL import Image
from pptx import Presentation
from pptx.dml.color import RGBColor
from pptx.enum.shapes import MSO_SHAPE
from pptx.enum.text import MSO_ANCHOR, PP_ALIGN
from pptx.opc.packuri import PackURI
from pptx.util import Inches, Pt

OWNER = "maths-hub-qr-v1"
PICTURE_PREFIX = "MATHSHUB_QR::"
DIRECTORY_PREFIX = "MATHSHUB_QR_DIRECTORY::"
ROOT = Path(__file__).resolve().parent.parent
EMU_PER_INCH = 914400
BG = RGBColor.from_string("F7F8FC")
WHITE = RGBColor.from_string("FFFFFF")
INK = RGBColor.from_string("0E1628")
INK2 = RGBColor.from_string("3A4768")
MUTED = RGBColor.from_string("6B7A9E")
BORDER = RGBColor.from_string("E3E8F4")
VIOLET = RGBColor.from_string("7C3AED")


def qr_source_version(root: Path | str = ROOT) -> str:
    """The original source digest, extended with this helper's actual bytes.

    Recomputed, not chained from manifest.version, so repeat augmentation is
    stable and changes in either original source or this module change version.
    The parent builder must use the version after augment_deck returns.
    """
    root = Path(root)
    digest = hashlib.sha256()
    for name in ("index.html", "guide.html", "guide.md", "deck.html", "guide-navigation.js", "scripts/build_deck.py"):
        if (root / name).exists():
            digest.update((root / name).read_bytes())
    for name in ("data/catalog.js", "app.js", "style.css", "script.js", "assets/screenshots/capture-manifest.json"):
        if (root / name).exists():
            digest.update((root / name).read_bytes())
    digest.update(Path(__file__).read_bytes())
    for path in sorted((root / "assets/screenshots").glob("*.png")):
        digest.update(path.name.encode("utf-8"))
        digest.update(path.read_bytes())
    return digest.hexdigest()[:10]


def _tool_key(tool: dict) -> str:
    readable = re.sub(r"[^a-z0-9]+", "-", tool["en"].lower()).strip("-")[:48]
    return f"{readable or 'tool'}-{hashlib.sha256(tool['url'].encode('utf-8')).hexdigest()[:16]}"


def _decode_exact(image: Image.Image, expected: str, context: str) -> None:
    decoded = zxingcpp.read_barcodes(image.convert("RGB"))
    if len(decoded) != 1 or decoded[0].text != expected:
        raise ValueError(f"QR decode mismatch ({context}): {[r.text for r in decoded]!r}; expected {expected!r}")


def _make_qr(tool: dict, qr_dir: Path, root: Path) -> Path:
    path = qr_dir / f"{_tool_key(tool)}.png"
    code = qrcode.QRCode(error_correction=qrcode.constants.ERROR_CORRECT_M,
                         box_size=12, border=4)
    code.add_data(tool["url"], optimize=0)  # Never normalize the source URL.
    code.make(fit=True)
    image = code.make_image(fill_color="black", back_color="white").convert("RGB")
    _decode_exact(image, tool["url"], str(path))
    buffer = io.BytesIO()
    image.save(buffer, format="PNG", optimize=False, compress_level=9)
    data = buffer.getvalue()
    if not path.exists() or path.read_bytes() != data:
        path.write_bytes(data)
    tool["qr"] = path.relative_to(root).as_posix()
    return path


def _cnvpr(shape):
    return shape._element.xpath(".//p:cNvPr")[0]


def _cleanup(prs, web: dict) -> tuple[int, int]:
    """Restore prior widths and delete only additions carrying our marker."""
    removed_pages = removed_pictures = 0
    ids = prs.slides._sldIdLst
    for index in reversed(range(len(prs.slides))):
        slide = prs.slides[index]
        if any(s.name.startswith(DIRECTORY_PREFIX) for s in slide.shapes):
            slide_id = ids[index]
            prs.part.drop_rel(slide_id.rId)
            ids.remove(slide_id)
            removed_pages += 1
            continue
        for shape in list(slide.shapes):
            if not shape.name.startswith(PICTURE_PREFIX):
                continue
            try:
                metadata = json.loads(_cnvpr(shape).get("descr", "{}"))
            except json.JSONDecodeError as exc:
                raise ValueError("Cannot restore a previous QR augmentation: invalid picture metadata") from exc
            if metadata.get("owner") != OWNER:
                raise ValueError("Found an unrecognized named QR picture; regenerate the base deck")
            for shape_id, width in metadata.get("original_widths", {}).items():
                original = next((s for s in slide.shapes if s.shape_id == int(shape_id)), None)
                if original is None:
                    raise ValueError(f"Previously modified text shape {shape_id} no longer exists")
                original.width = int(width)
            element = shape._element
            element.getparent().remove(element)
            removed_pictures += 1
    web["slides"] = [m for m in web["slides"] if m.get("qr_owner") != OWNER]
    if any(m.get("kind") == "qr" for m in web["slides"]):
        raise ValueError("Unrecognized QR slide metadata; regenerate the base deck first")
    return removed_pages, removed_pictures


def _contains(container, shape) -> bool:
    tolerance = Inches(0.005)
    return (shape.left >= container.left - tolerance
            and shape.top >= container.top - tolerance
            and shape.left + shape.width <= container.left + container.width + tolerance
            and shape.top + shape.height <= container.top + container.height + tolerance)


def _overlap(a, b) -> bool:
    return (a.left < b.left + b.width and a.left + a.width > b.left
            and a.top < b.top + b.height and a.top + a.height > b.top)


def _card_for(slide, title):
    cards = [s for s in slide.shapes if s.shape_type == 1
             and s.auto_shape_type == MSO_SHAPE.ROUNDED_RECTANGLE and _contains(s, title)]
    if len(cards) != 1:
        raise ValueError(f"Expected one tool card containing {title.text!r}; found {len(cards)}")
    return cards[0]


def _add_picture(slide, path: Path, tool: dict, x, y, size, original_widths=None):
    picture = slide.shapes.add_picture(str(path), x, y, width=size, height=size)
    picture.name = PICTURE_PREFIX + _tool_key(tool)
    picture.click_action.hyperlink.address = tool["url"]
    _cnvpr(picture).set("descr", json.dumps({"owner": OWNER, "tool_zh": tool["zh"],
        "url": tool["url"], "original_widths": original_widths or {}}, ensure_ascii=False))
    return picture


def _add_category_qr(slide, title, tool: dict, path: Path):
    card = _card_for(slide, title)
    contents = [s for s in slide.shapes if s.has_text_frame and s.text and _contains(card, s)]
    # Screenshot-integrated cards explicitly reserve a code slot, so no text
    # widths or image dimensions need to be changed during augmentation.
    slots = [s for s in slide.shapes if s.name == "MATHSHUB_QR_SLOT::" + tool["url"]]
    if slots:
        if len(slots) != 1 or not _contains(card, slots[0]):
            raise ValueError(f"Invalid reserved QR slot for {tool['zh']!r}")
        slot = slots[0]
        size = min(slot.width, slot.height)
        if size < Inches(1.10):
            raise ValueError(f"Reserved QR slot is too small for {tool['zh']!r}")
        picture = _add_picture(slide, path, tool, slot.left, slot.top, size)
        images = [s for s in slide.shapes if s.name.startswith("MATHSHUB_SCREENSHOT::")]
        if not _contains(card, picture) or any(_overlap(picture, s) for s in contents + images):
            raise ValueError(f"QR overlaps screenshot or text for {tool['zh']!r}")
        return picture
    features = [s for s in contents if all(p.text.startswith("• ") for p in s.text_frame.paragraphs)]
    links = [s for s in contents if s.text == tool["host"]]
    if len(features) != 1 or len(links) != 1:
        raise ValueError(f"Expected one feature box and host link for {tool['zh']!r}")
    # Entire code, including its four-module white quiet zone, stays below both
    # unchanged title boxes. Compact and full-width cards share a 1.20-inch QR.
    other_titles = [s for s in contents if s not in features + links]
    qr_top = max(s.top + s.height for s in other_titles) + Inches(0.08)
    size = min(Inches(1.20), card.top + card.height - Inches(0.10) - qr_top)
    if size < Inches(1.10):
        raise ValueError(f"Insufficient QR space in existing card {tool['zh']!r}")
    qr_left = card.left + card.width - Inches(0.18) - size
    widths = {}
    for shape in features + links:
        new_width = min(shape.width, qr_left - Inches(0.12) - shape.left)
        if new_width < Inches(2.8):
            raise ValueError(f"Insufficient remaining text width for {tool['zh']!r}")
        if new_width != shape.width:
            widths[str(shape.shape_id)] = int(shape.width)
            shape.width = new_width
    picture = _add_picture(slide, path, tool, qr_left, qr_top, size, widths)
    if not _contains(card, picture) or any(_overlap(picture, s) for s in contents):
        raise ValueError(f"QR overlaps existing card text for {tool['zh']!r}")
    return picture


def _box(slide, x, y, w, h, fill, line=None, rounded=False):
    shape = slide.shapes.add_shape(MSO_SHAPE.ROUNDED_RECTANGLE if rounded else MSO_SHAPE.RECTANGLE,
                                   Inches(x), Inches(y), Inches(w), Inches(h))
    shape.fill.solid()
    shape.fill.fore_color.rgb = fill
    if line is None:
        shape.line.fill.background()
    else:
        shape.line.color.rgb = line
        shape.line.width = Pt(1)
    shape.shadow.inherit = False
    if rounded:
        shape.adjustments[0] = 0.05
    return shape


def _text(slide, x, y, w, h, content, size, color=INK, bold=False,
          italic=False, align=PP_ALIGN.LEFT, url=None):
    shape = slide.shapes.add_textbox(Inches(x), Inches(y), Inches(w), Inches(h))
    frame = shape.text_frame
    frame.word_wrap = True
    frame.vertical_anchor = MSO_ANCHOR.TOP
    for edge in ("left", "right", "top", "bottom"):
        setattr(frame, f"margin_{edge}", 0)
    for i, line in enumerate(content.split("\n")):
        paragraph = frame.paragraphs[0] if i == 0 else frame.add_paragraph()
        paragraph.alignment = align
        paragraph.line_spacing = 1.15
        run = paragraph.add_run()
        run.text = line
        run.font.name = "Noto Sans TC"
        run.font.size = Pt(size)
        run.font.color.rgb = color
        run.font.bold = bold
        run.font.italic = italic
        if url:
            run.hyperlink.address = url
    return shape


def _add_directory(prs, tools, paths: dict, page: int, page_count: int, web: dict):
    slide = prs.slides.add_slide(prs.slide_layouts[6])
    background = _box(slide, 0, 0, prs.slide_width / EMU_PER_INCH,
                      prs.slide_height / EMU_PER_INCH, BG)
    background.name = DIRECTORY_PREFIX + str(page)
    _box(slide, 0.62, 0.55, 0.09, 0.42, VIOLET)
    _text(slide, 0.85, 0.50, 11.6, 0.30, "QR DIRECTORY · 二維碼目錄", 10.5, VIOLET, bold=True)
    title_zh = f"其他數學工具 · 二維碼目錄（{page}/{page_count}）"
    title_en = f"Other Math Tools · QR Directory ({page}/{page_count})"
    _text(slide, 0.85, 0.80, 11.6, 0.55, title_zh, 25, bold=True)
    _text(slide, 0.85, 1.43, 11.6, 0.32, title_en, 12, MUTED)
    _text(slide, 0.85, 1.87, 11.6, 0.28,
          "掃描二維碼或點擊開啟工具 / Scan the QR code or click to open the tool", 10, INK2)
    pictures = []
    for index, tool in enumerate(tools):
        row, col = divmod(index, 2)
        x, y = 0.62 + col * 6.15, 2.30 + row * 2.38
        _box(slide, x, y, 5.95, 2.18, WHITE, BORDER, rounded=True)
        _box(slide, x, y, 0.07, 2.18, VIOLET)
        _text(slide, x + 0.25, y + 0.15, 3.40, 0.33, tool["zh"], 15, bold=True)
        _text(slide, x + 0.25, y + 0.50, 3.40, 0.25, tool["en"], 9, MUTED, italic=True)
        _text(slide, x + 0.25, y + 0.91, 3.40, 0.64,
              tool["points_zh"][0] + "\n" + tool["points_en"][0], 8.2, INK2)
        _text(slide, x + 0.25, y + 1.79, 3.40, 0.28,
              tool["host"], 8, VIOLET, bold=True, url=tool["url"])
        pictures.append(_add_picture(slide, paths[tool["url"]], tool,
                         Inches(x + 3.89), Inches(y + 0.17), Inches(1.90)))
    _box(slide, 0.62, 7.02, 12.1, 0.012, BORDER)
    _text(slide, 0.62, 7.10, 10.0, 0.26,
          "Maths Learning Hub · 數學學習資源中心 · 掃碼 / Scan", 8.5, MUTED)
    _text(slide, 11.4, 7.10, 1.3, 0.26, f"{len(prs.slides):02d}", 9, VIOLET,
          bold=True, align=PP_ALIGN.RIGHT)
    for picture in pictures:
        if any(_overlap(picture, s) for s in slide.shapes if s.has_text_frame and s.text):
            raise ValueError("A directory QR overlaps its text")
    web["slides"].append({"n": len(prs.slides), "kind": "qr", "qr_owner": OWNER,
        "section_id": "other", "title_zh": title_zh, "title_en": title_en,
        "zh": [f"{t['zh']}：掃碼或點擊開啟工具" for t in tools],
        "en": [f"{t['en']}: scan or click to open the tool" for t in tools],
        "tools": [t["url"] for t in tools], "qr_tools": tools})
    return pictures


def verify_deck_qr(pptx_path: Path | str, web: dict) -> dict:
    """Decode all assets and embedded blobs at 96/150 DPI; verify links/counts."""
    pptx_path = Path(pptx_path).resolve()
    with ZipFile(pptx_path) as package:
        names = package.namelist()
        if len(names) != len(set(names)) or package.testzip() is not None:
            raise ValueError("PPTX package contains duplicate or corrupt entries")
    root = pptx_path.parent.parent.parent
    tools = [t for section in web["sections"] for t in section["tools"]]
    expected = {t["url"]: t for t in tools}
    for tool in tools:
        with Image.open(root / tool["qr"]) as image:
            _decode_exact(image, tool["url"], tool["qr"])
    prs = Presentation(str(pptx_path))
    placements = []
    for n, slide in enumerate(prs.slides, 1):
        for shape in slide.shapes:
            if not shape.name.startswith(PICTURE_PREFIX):
                continue
            metadata = json.loads(_cnvpr(shape).get("descr"))
            url = metadata["url"]
            if url not in expected or shape.click_action.hyperlink.address != url:
                raise ValueError("Unexpected QR URL or hyperlink")
            with Image.open(io.BytesIO(shape.image.blob)) as image:
                _decode_exact(image, url, f"slide {n} embedded image")
                for dpi in (96, 150):
                    pixels = max(1, round(shape.width / EMU_PER_INCH * dpi))
                    # Bilinear downsampling models normal presentation rendering,
                    # rather than an artificially crisp nearest-neighbour resize.
                    _decode_exact(image.resize((pixels, pixels), Image.Resampling.BILINEAR),
                                  url, f"slide {n}, {dpi} DPI ({pixels}px)")
            placements.append({"slide": n, "tool_zh": metadata["tool_zh"], "url": url,
                               "size_inches": round(shape.width / EMU_PER_INCH, 3)})
    if len(placements) != len(tools) or {p["url"] for p in placements} != set(expected):
        raise ValueError("QR placement count/coverage differs from the tool list")
    return {"slide_count": len(prs.slides), "qr_count": len(placements),
            "assets_decoded": len(tools), "embedded_decoded": len(placements),
            "embedded_96dpi_decoded": len(placements),
            "embedded_150dpi_decoded": len(placements), "placements": placements}


def augment_deck(pptx_path: Path | str, web: dict, manifest: dict) -> dict:
    """Modify the existing PPTX in place and mutate web/manifest after success.

    Matches category cards using the supplied tool data and slide metadata;
    tool counts and directory page counts are derived, never hand-written.
    Re-running on an augmented or regenerated base is safe. JSON persistence is
    the caller's responsibility; the optional CLI performs it too.
    """
    pptx_path = Path(pptx_path).resolve()
    if not pptx_path.is_file():
        raise FileNotFoundError(f"Existing PowerPoint required: {pptx_path}")
    root = pptx_path.parent.parent.parent
    work = copy.deepcopy(web)
    new_manifest = copy.deepcopy(manifest)
    prs = Presentation(str(pptx_path))
    removed_pages, removed_pictures = _cleanup(prs, work)
    # python-pptx allocates new slide part names using the active slide count.
    # Removing directory pages from the middle otherwise collides with surviving
    # later part names. Renumber the surviving parts before adding any pages.
    surviving = list(prs.slides)
    for n, existing in enumerate(surviving, 1):
        existing.part.partname = PackURI(f"/ppt/slides/slide{n}.xml")
    if len(prs.slides) != len(work["slides"]):
        raise ValueError("Slide metadata does not match the existing deck; regenerate the base deck")
    if abs(prs.slide_width / EMU_PER_INCH - 13.333) > 0.01 or abs(prs.slide_height / EMU_PER_INCH - 7.5) > 0.01:
        raise ValueError("Unexpected slide size; this helper preserves the existing 16:9 layout")
    tools = [t for section in work["sections"] for t in section["tools"]]
    card_tools = [t for section in work["sections"] if section["id"] != "other" for t in section["tools"]]
    others = [t for section in work["sections"] if section["id"] == "other" for t in section["tools"]]
    if not tools:
        raise ValueError("The tool list is empty")
    if len({t["url"] for t in tools}) != len(tools) or len({t["zh"] for t in card_tools}) != len(card_tools):
        raise ValueError("Tool URLs and category titles must be unique")
    # Preflight exact-title matching before generating assets or changing widths.
    matches = []
    for tool in card_tools:
        locations = [(slide, shape) for slide, meta in zip(prs.slides, work["slides"])
                     if meta["kind"] == "category"
                     for shape in slide.shapes if shape.has_text_frame and shape.text == tool["zh"]]
        if len(locations) != 1:
            raise ValueError(f"Expected one exact category title for {tool['zh']!r}; found {len(locations)}")
        matches.append((tool, *locations[0]))
    qr_dir = pptx_path.parent / "qr"
    qr_dir.mkdir(parents=True, exist_ok=True)
    paths = {tool["url"]: _make_qr(tool, qr_dir, root) for tool in tools}
    for tool, slide, title in matches:
        _add_category_qr(slide, title, tool, paths[tool["url"]])
    page_count = (len(others) + 3) // 4
    base_count = len(prs.slides)
    for page in range(1, page_count + 1):
        _add_directory(prs, others[(page - 1) * 4:page * 4], paths, page, page_count, work)
    # Keep external-tool QR pages with their category, not after the closing.
    if page_count:
        insert_at = max(i + 1 for i, meta in enumerate(work["slides"][:base_count])
                        if meta["kind"] == "category")
        order = (list(range(insert_at)) + list(range(base_count, base_count + page_count))
                 + list(range(insert_at, base_count)))
        slide_ids = list(prs.slides._sldIdLst)
        metadata = work["slides"][:]
        for element in slide_ids:
            prs.slides._sldIdLst.remove(element)
        for index in order:
            prs.slides._sldIdLst.append(slide_ids[index])
        work["slides"] = [metadata[index] for index in order]
    for n, meta in enumerate(work["slides"], 1):
        meta["n"] = n
        for shape in prs.slides[n - 1].shapes:
            if (shape.has_text_frame and re.fullmatch(r"\d{2,}", shape.text or "")
                    and abs(shape.top - Inches(7.10)) < Inches(0.02)
                    and abs(shape.left - Inches(11.4)) < Inches(0.02)):
                shape.text_frame.paragraphs[0].runs[0].text = f"{n:02d}"
    new_manifest.update({"version": qr_source_version(root), "slides": len(prs.slides),
                         "tool_count": len(tools), "qr_count": len(tools),
                         "shot_count": sum(bool(t.get("shot")) for t in tools)})
    work["manifest"] = new_manifest
    temporary = pptx_path.with_name(pptx_path.stem + ".qr-tmp.pptx")
    try:
        prs.save(str(temporary))
        report = verify_deck_qr(temporary, work)
        if report["slide_count"] != new_manifest["slides"]:
            raise ValueError("Unexpected final slide count")
        temporary.replace(pptx_path)
    finally:
        temporary.unlink(missing_ok=True)
    manifest.clear()
    manifest.update(new_manifest)
    web.clear()
    web.update(work)
    web["manifest"] = manifest  # Same object, not merely an equal copy.
    report.update({"version": manifest["version"], "replaced_qr_slides": removed_pages,
                   "replaced_qr_pictures": removed_pictures,
                   "pptx": str(pptx_path), "qr_directory": str(qr_dir)})
    return report


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("--pptx", type=Path, default=ROOT / "assets/deck/maths-hub-tools-guide.pptx")
    parser.add_argument("--web", type=Path, default=ROOT / "assets/deck/slides-data.json")
    parser.add_argument("--manifest", type=Path, default=ROOT / "assets/deck/deck-manifest.json")
    parser.add_argument("--report", type=Path, help="Optional exact QR decoding report JSON")
    args = parser.parse_args()
    web = json.loads(args.web.read_text(encoding="utf-8"))
    manifest = json.loads(args.manifest.read_text(encoding="utf-8"))
    report = augment_deck(args.pptx, web, manifest)
    args.web.write_text(json.dumps(web, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    args.manifest.write_text(json.dumps(manifest, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    if args.report:
        args.report.parent.mkdir(parents=True, exist_ok=True)
        args.report.write_text(json.dumps(report, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print(json.dumps({key: value for key, value in report.items() if key != "placements"}, ensure_ascii=False))


if __name__ == "__main__":
    main()
