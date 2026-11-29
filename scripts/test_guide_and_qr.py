#!/usr/bin/env python3
"""Finite local browser regression test; no external tool browsing or submissions."""
from functools import partial
from http.server import ThreadingHTTPServer, SimpleHTTPRequestHandler
from pathlib import Path
import argparse
import json
import threading
from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[1]
ARTIFACTS = Path('/home/ubuntu/maths-hub-validation')
ARTIFACTS.mkdir(exist_ok=True)


class QuietHandler(SimpleHTTPRequestHandler):
    def log_message(self, *args):
        pass


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument('--guide-only', action='store_true')
    args = parser.parse_args()
    server = ThreadingHTTPServer(('127.0.0.1', 0), partial(QuietHandler, directory=str(ROOT)))
    threading.Thread(target=server.serve_forever, daemon=True).start()
    base = f'http://127.0.0.1:{server.server_port}'
    try:
        with sync_playwright() as p:
            browser = p.chromium.launch(executable_path='/usr/bin/chromium', headless=True)
            for width in (1440, 390):
                page = browser.new_page(viewport={'width': width, 'height': 950})
                errors = []
                page.on('pageerror', lambda e: errors.append(str(e)))
                page.goto(base + '/guide.html', wait_until='domcontentloaded')
                page.wait_for_function("document.querySelectorAll('#overview .toc-card').length === 33")
                nums = page.locator('#overview .toc-card-num').all_text_contents()
                assert nums == [str(i) for i in range(1, 34)], nums
                hrefs = page.locator('#overview .toc-card').evaluate_all('(els) => els.map(e => e.getAttribute("href"))')
                assert len(set(hrefs)) == 33
                assert page.evaluate('() => Array.from(document.querySelectorAll("#overview .toc-card")).every(e => document.getElementById(e.hash.slice(1)))')
                for label in ('百分法實驗室', 'MathFlow', '生活化概率', '線性代數實驗室'):
                    assert label in page.locator('#overview .toc-grid').inner_text()
                page.locator('#langToggle').click() if width == 1440 else page.evaluate("document.getElementById('langToggle').click()")
                assert page.locator('#overview .toc-card').first.inner_text().endswith('DSE Math Past Papers Analysis')
                assert page.locator('#overview .toc-card-num').all_text_contents() == nums
                page.evaluate("document.getElementById('langToggle').click()")
                assert page.evaluate('document.documentElement.scrollWidth <= window.innerWidth'), 'horizontal overflow'
                if width == 1440:
                    page.evaluate('document.fonts.ready')
                    page.evaluate("document.getElementById('navbar').style.visibility = 'hidden'")
                    page.locator('#overview .toc-grid').screenshot(path=str(ARTIFACTS / 'guide-overview-fixed.png'))
                    page.evaluate("document.getElementById('navbar').style.visibility = ''")
                    page.evaluate("document.querySelector('.toc-card-num').textContent = '999'")
                    page.add_script_tag(path=str(ROOT / 'guide-navigation.js'))
                    assert page.locator('#overview .toc-card-num').all_text_contents() == nums
                else:
                    page.locator('#overview').scroll_into_view_if_needed()
                    page.screenshot(path=str(ARTIFACTS / 'guide-mobile-fixed.png'))
                assert not errors, errors
                print(f'Guide {width}px: 1–33, unique links, bilingual, no overflow; auto-repair OK')
                page.close()
            if not args.guide_only:
                manifest = json.loads((ROOT / 'assets/deck/deck-manifest.json').read_text())
                for width in (1440, 390):
                    page = browser.new_page(viewport={'width': width, 'height': 950})
                    page.goto(base + '/deck.html', wait_until='domcontentloaded')
                    page.wait_for_selector('.tool-qr img')
                    assert page.locator('.tool-panel').count() == 33
                    assert page.locator('.tool-qr img').count() == 33
                    page.locator('.tool-panel img').evaluate_all('(els) => els.forEach(e => e.loading = "eager")')
                    page.wait_for_function('Array.from(document.querySelectorAll(".tool-panel img")).every(e => e.complete && e.naturalWidth > 0)')
                    assert str(manifest['slides']) in page.locator('#deckStructureSummary').inner_text()
                    assert page.evaluate('document.documentElement.scrollWidth <= window.innerWidth'), 'deck horizontal overflow'
                    panel = page.locator('.tool-panel').filter(has=page.locator('h3', has_text='演繹幾何實驗室'))
                    if width == 1440:
                        panel.screenshot(path=str(ARTIFACTS / 'deductive-geometry-qr.png'))
                    page.evaluate("document.getElementById('langToggle').click()")
                    page.wait_for_timeout(100)
                    assert '33 tools' in page.locator('#deckSummary').inner_text()
                    assert page.locator('.tool-qr figcaption').first.inner_text() == 'Scan to open tool'
                    print(f'Deck {width}px: all33 QR images loaded; dynamic counts and bilingual captions OK')
                    page.close()
            browser.close()
    finally:
        server.shutdown()


if __name__ == '__main__':
    main()
