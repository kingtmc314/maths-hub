#!/usr/bin/env python3
"""Check exact QR coverage plus a synthetic future-tool case outside the repo."""
import copy
import json
import shutil
import tempfile
from pathlib import Path
from PIL import Image
from add_deck_qr import augment_deck, verify_deck_qr, _decode_exact

ROOT = Path(__file__).resolve().parents[1]
PPTX = ROOT / 'assets/deck/maths-hub-tools-guide.pptx'
WEB = ROOT / 'assets/deck/slides-data.json'


def main():
    web = json.loads(WEB.read_text(encoding='utf-8'))
    tools = [t for section in web['sections'] for t in section['tools']]
    report = verify_deck_qr(PPTX, web)
    for tool in tools:
        with Image.open(ROOT / tool['qr']) as image:
            _decode_exact(image.resize((144, 144), Image.Resampling.NEAREST),
                          tool['url'], 'web QR at 144px')
    print(f"Current deck: {report['slide_count']} slides; {report['qr_count']} exact QR URLs; web144px OK")

    with tempfile.TemporaryDirectory(prefix='maths-qr-future-') as tmp:
        root = Path(tmp)
        for name in ('index.html', 'guide.html', 'guide.md', 'deck.html',
                     'guide-navigation.js', 'scripts/build_deck.py'):
            path = root / name
            path.parent.mkdir(parents=True, exist_ok=True)
            shutil.copyfile(ROOT / name, path)
        path = root / 'assets/deck/future-test.pptx'
        path.parent.mkdir(parents=True, exist_ok=True)
        shutil.copyfile(PPTX, path)
        future = copy.deepcopy(web)
        other = next(section for section in future['sections'] if section['id'] == 'other')
        extra = copy.deepcopy(other['tools'][0])
        extra.update({'zh': '測試工具', 'en': 'Synthetic Future Tool',
                      'url': 'https://example.test/future-tool?case=qr',
                      'host': 'example.test/future-tool', 'qr': None,
                      'points_zh': ['僅供本機回歸測試，並非網站工具'],
                      'points_en': ['Local regression fixture; not a published tool']})
        previous_other_count = len(other['tools'])
        other['tools'].append(extra)
        manifest = future['manifest']
        expected_tools = len(tools) + 1
        expected_slides = report['slide_count'] - (previous_other_count + 3) // 4 + (len(other['tools']) + 3) // 4
        changed = augment_deck(path, future, manifest)
        assert changed['qr_count'] == manifest['tool_count'] == expected_tools
        assert changed['slide_count'] == manifest['slides'] == expected_slides
        repeated = augment_deck(path, future, manifest)
        assert repeated['qr_count'] == expected_tools
        assert repeated['slide_count'] == expected_slides
        print(f"Synthetic future-tool case: {expected_tools} QRs; {expected_slides} slides; repeat run has no duplicates")


if __name__ == '__main__':
    main()
