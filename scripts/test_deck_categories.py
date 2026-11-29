#!/usr/bin/env python3
"""Validate saved category screenshots and optionally freshly rendered PDF QR codes."""
import argparse
import hashlib
import io
import json
import re
import subprocess
import tempfile
from collections import Counter
from pathlib import Path
from zipfile import ZipFile

import zxingcpp
from PIL import Image
from lxml import etree
from pptx import Presentation

from add_deck_qr import PICTURE_PREFIX, _cnvpr, _overlap, _card_for, _contains

ROOT = Path(__file__).resolve().parents[1]
PPTX = ROOT / 'assets/deck/maths-hub-tools-guide.pptx'


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--pdf', type=Path)
    args = parser.parse_args()
    web = json.loads((ROOT / 'assets/deck/slides-data.json').read_text())
    with ZipFile(PPTX) as package:
        names = package.namelist()
        assert len(names) == len(set(names)), 'duplicate package entries'
        assert package.testzip() is None
        for name in names:
            if name.endswith('.xml') or name.endswith('.rels'):
                etree.fromstring(package.read(name))
    prs = Presentation(PPTX)
    assert len(prs.slides) == len(web['slides']) == web['manifest']['slides']
    tools = {t['url']: (sec['id'], t) for sec in web['sections'] for t in sec['tools']}
    expected_shots = {url for url, (_, tool) in tools.items() if tool.get('shot')}
    actual_shots = []
    for n, (slide, meta) in enumerate(zip(prs.slides, web['slides']), 1):
        text = '\n'.join(s.text for s in slide.shapes if s.has_text_frame)
        assert meta['kind'] != 'deep'
        assert not re.search(r'deep[\s_-]*dive|深入導覽', text, re.I), f'obsolete tour on page {n}'
        for shot in slide.shapes:
            if not shot.name.startswith('MATHSHUB_SCREENSHOT::'):
                continue
            metadata = json.loads(_cnvpr(shot).get('descr'))
            url = metadata['url']
            sec_id, tool = tools[url]
            assert meta['kind'] == 'category' and meta['section_id'] == sec_id
            assert url in meta['tools']
            assert metadata['source'] == tool['shot']
            assert hashlib.sha256(shot.image.blob).digest() == hashlib.sha256((ROOT / tool['shot']).read_bytes()).digest()
            assert shot.crop_left == shot.crop_right == shot.crop_top == shot.crop_bottom == 0
            with Image.open(io.BytesIO(shot.image.blob)) as image:
                assert abs(shot.width / shot.height - image.width / image.height) < 0.0001
            title = next(s for s in slide.shapes if s.has_text_frame and s.text == tool['zh'])
            card = _card_for(slide, title)
            assert _contains(card, shot)
            codes = [s for s in slide.shapes if s.name.startswith(PICTURE_PREFIX)
                     and json.loads(_cnvpr(s).get('descr'))['url'] == url]
            assert len(codes) == 1 and _contains(card, codes[0])
            assert not _overlap(shot, codes[0])
            for shape in slide.shapes:
                if shape.has_text_frame and shape.text and _contains(card, shape):
                    assert not _overlap(shot, shape), f'image/text overlap on page {n}'
            actual_shots.append(url)
    assert set(actual_shots) == expected_shots
    assert len(actual_shots) == len(expected_shots) == web['manifest']['shot_count']
    expected_sections = ['resources', 'core', 'm2']
    category_sections = list(dict.fromkeys(meta.get('section_id') for meta in web['slides']
                                         if meta['kind'] == 'category' and meta.get('section_id')))
    assert category_sections == expected_sections
    assert web['slides'][-1]['kind'] == 'closing'
    print(f'PPTX: {len(prs.slides)} pages; {len(actual_shots)} original, uncropped screenshots with the correct category and QR; unique valid XML package')
    if args.pdf:
        pdf = args.pdf.resolve()
        assert pdf.is_file() and pdf.stat().st_size > 0
        info = subprocess.check_output(['pdfinfo', str(pdf)], text=True)
        assert int(re.search(r'^Pages:\s+(\d+)', info, re.M).group(1)) == len(prs.slides)
        extracted = subprocess.check_output(['pdftotext', str(pdf), '-'], text=True)
        assert not re.search(r'deep[\s_-]*dive|深入導覽', extracted, re.I)
        seen = []
        with tempfile.TemporaryDirectory(prefix='hub-category-pdf96-') as tmp:
            subprocess.run(['pdftoppm', '-r', '96', '-png', str(pdf), str(Path(tmp) / 'page')], check=True)
            pages = sorted(Path(tmp).glob('page-*.png'))
            assert len(pages) == len(prs.slides)
            for page in pages:
                with Image.open(page) as image:
                    seen.extend(code.text for code in zxingcpp.read_barcodes(image))
        assert Counter(seen) == Counter(tools.keys()), f'PDF QR coverage mismatch: {Counter(seen)}'
        print(f'PDF: {len(prs.slides)} freshly rendered pages; all {len(tools)} exact QR URLs decoded once at 96 DPI; no separate tour text')


if __name__ == '__main__':
    main()
