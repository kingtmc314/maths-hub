#!/usr/bin/env python3
"""Finite local browser regression test; no external tool browsing or submissions."""
from functools import partial
from http.server import ThreadingHTTPServer, SimpleHTTPRequestHandler
from pathlib import Path
import argparse
import json
import re
import threading
from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[1]
ARTIFACTS = Path('/home/ubuntu/maths-hub-validation')
ARTIFACTS.mkdir(exist_ok=True)


class QuietHandler(SimpleHTTPRequestHandler):
    def log_message(self, *args):
        pass


def assert_no_deep_dive(value):
    """Check generated data, not just whether the renderer hides old slides."""
    assert not re.search(r'deep[\s_-]*dive|深入導覽', value, re.IGNORECASE), value


def load_deck_data():
    manifest = json.loads((ROOT / 'assets/deck/deck-manifest.json').read_text())
    data = json.loads((ROOT / 'assets/deck/slides-data.json').read_text())
    assert data['manifest'] == manifest, 'manifest and web data are out of sync'
    assert 'deep' not in data, 'obsolete deep data must be removed at build time'
    assert_no_deep_dive(json.dumps(data, ensure_ascii=False))
    assert all('deep' not in slide.get('kind', '').lower() for slide in data['slides'])
    assert manifest['slides'] == len(data['slides'])
    tools = [tool for section in data['sections'] for tool in section['tools']]
    tool_count = manifest['tool_count']
    shot_count = sum(bool(tool.get('shot')) for tool in tools)
    assert len(tools) == tool_count
    assert len({tool['url'] for tool in tools}) == tool_count, 'duplicate source tools'
    assert sum(bool(tool.get('qr')) for tool in tools) == tool_count
    assert manifest['qr_count'] == tool_count
    if 'shot_count' in manifest:
        assert manifest['shot_count'] == shot_count
    assert [section['id'] for section in data['sections']] == [category['id'] for category in manifest['categories']]
    for section, category in zip(data['sections'], manifest['categories']):
        assert len(section['tools']) == category['count']
        for tool in section['tools']:
            assert isinstance(tool.get('subcategory_zh'), str), tool['url']
            assert isinstance(tool.get('subcategory_en'), str), tool['url']
            if section['id'] in ('resources', 'other'):
                assert tool['subcategory_zh'] == tool['subcategory_en'] == ''
            else:
                assert tool['subcategory_zh'] and tool['subcategory_en'], tool['url']
        if section['id'] in ('core', 'm2'):
            expected = [(sub['zh'], sub['en']) for sub in category['subs']]
            actual = list(dict.fromkeys((tool['subcategory_zh'], tool['subcategory_en']) for tool in section['tools']))
            assert actual == expected, f"{section['id']}: subcategory source order {actual} != {expected}"
    return manifest, data, tool_count, shot_count


def wait_for_tool_images(page):
    page.locator('.tool-panel img').evaluate_all('(els) => els.forEach(e => e.loading = "eager")')
    page.wait_for_function('Array.from(document.querySelectorAll(".tool-panel img")).every(e => e.complete && e.naturalWidth > 0 && e.naturalHeight > 0)')


def assert_deck_view(page, data, tool_count, shot_count, language):
    tools = [tool for section in data['sections'] for tool in section['tools']]
    panels = page.locator('#deckSections .tool-panel')
    assert panels.count() == tool_count
    assert page.locator('.tool-panel').count() == tool_count, 'tools repeated outside their categories'
    urls = panels.evaluate_all('(els) => els.map(e => e.dataset.toolUrl)')
    assert urls == [tool['url'] for tool in tools], 'tool ordering changed'
    assert len(set(urls)) == tool_count, 'duplicate displayed cards'
    assert page.locator('.tool-qr img').count() == tool_count
    assert page.locator('.shot img').count() == shot_count
    assert page.locator('img[src*="screenshots/"]').count() == shot_count, 'screenshots duplicated outside tool cards'
    wait_for_tool_images(page)
    version = data['manifest']['version']
    assert page.locator('.shot img').evaluate_all('(els) => els.map(e => e.getAttribute("src"))') == [tool['shot'] + '?v=' + version for tool in tools if tool.get('shot')]
    page.wait_for_function('(version) => document.querySelector(".deck-actions a[download]").href.endsWith("?v=" + version)', arg=version)
    suffix = ' full interface screenshot' if language == 'en' else ' 完整介面截圖'
    assert page.locator('.shot img').evaluate_all('(els) => els.map(e => e.alt)') == [tool[language] + suffix for tool in tools if tool.get('shot')]
    assert page.locator('.shot img').evaluate_all('''(els) => els.every(e => {
        const image = e.getBoundingClientRect();
        const frame = e.parentElement.getBoundingClientRect();
        return getComputedStyle(e).objectFit === 'contain' && image.width > 0 && image.height > 0
            && image.left >= frame.left - 1 && image.right <= frame.right + 1
            && image.top >= frame.top - 1 && image.bottom <= frame.bottom + 1;
    })'''), 'screenshots must fit completely inside their category cards'
    assert page.locator('.tool-qr img').evaluate_all('(els) => els.map(e => e.getAttribute("src"))') == [tool['qr'] for tool in tools]
    assert page.locator('.tool-name').all_text_contents() == [tool[language] for tool in tools]
    other_language = 'zh' if language == 'en' else 'en'
    assert page.locator('.tool-panel .en').all_text_contents() == [tool[other_language] for tool in tools]
    assert page.locator('.tool-qr figcaption').all_text_contents() == [
        'Scan to open tool' if language == 'en' else '掃描開啟工具'
    ] * tool_count
    for section in data['sections']:
        category = page.locator(f'#deckSections > [data-section-id="{section["id"]}"]')
        assert category.count() == 1
        assert category.locator('.cat-head h2').inner_text() == section[language]
        assert category.locator(':scope > .lead').inner_text() == section[other_language]
        assert category.locator('.tool-panel').evaluate_all('(els) => els.map(e => e.dataset.toolUrl)') == [tool['url'] for tool in section['tools']]
        groups = {}
        for tool in section['tools']:
            key = (tool['subcategory_zh'], tool['subcategory_en'])
            groups.setdefault(key, []).append(tool)
        named_groups = [(key, grouped_tools) for key, grouped_tools in groups.items() if any(key)]
        rendered_groups = category.locator(':scope > .deck-subcategory')
        assert rendered_groups.count() == len(named_groups)
        for index, ((zh, en), grouped_tools) in enumerate(named_groups):
            group = rendered_groups.nth(index)
            assert group.get_attribute('data-subcategory-zh') == zh
            assert group.get_attribute('data-subcategory-en') == en
            assert group.locator('.subcategory-title').inner_text() == (en if language == 'en' else zh)
            assert group.locator('.subcategory-translation').inner_text() == (zh if language == 'en' else en)
            assert group.locator('.tool-panel').evaluate_all('(els) => els.map(e => e.dataset.toolUrl)') == [tool['url'] for tool in grouped_tools]
    slide_titles = [f'{slide["n"]:02d} · {slide["title_" + language]}' for slide in data['slides']]
    assert page.locator('#slideList .slide-item b').all_text_contents() == slide_titles, 'deck structure must match source without frontend filtering'
    assert_no_deep_dive(page.locator('#slideList').inner_text())
    assert str(data['manifest']['slides']) in page.locator('#deckStructureSummary').inner_text()
    summary = page.locator('#deckSummary').inner_text()
    if language == 'en':
        assert f'{tool_count} tools' in summary
        assert f'{shot_count} full interface screenshots' in summary
        assert 'inside the category tool cards' in summary
        assert 'not enabled' in page.locator('.lang-note').inner_text()
    else:
        assert f'{tool_count} 個工具' in summary
        assert f'{shot_count} 張完整介面截圖' in summary
        assert '類別內的工具卡' in summary
        assert '尚未啟用' in page.locator('.lang-note').inner_text()
    assert page.evaluate('document.documentElement.scrollWidth <= window.innerWidth'), f'deck {language} horizontal overflow'


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument('--guide-only', action='store_true')
    args = parser.parse_args()
    deck_data = None if args.guide_only else load_deck_data()
    server = ThreadingHTTPServer(('127.0.0.1', 0), partial(QuietHandler, directory=str(ROOT)))
    threading.Thread(target=server.serve_forever, daemon=True).start()
    base = f'http://127.0.0.1:{server.server_port}'
    try:
        with sync_playwright() as p:
            browser = p.chromium.launch(executable_path='/usr/bin/chromium', headless=True)
            context = browser.new_context()
            # Only the local site is allowed; fonts and external tool pages are not fetched.
            context.route('**/*', lambda route: route.continue_() if route.request.url.startswith(base + '/') else route.abort())
            context.add_init_script("localStorage.setItem('mlh-lang', 'zh')")
            source_page = context.new_page()
            source_page.goto(base + '/index.html', wait_until='domcontentloaded')
            web_urls = source_page.locator('.subject-section .tool-card .launch-btn[href]').evaluate_all(
                '(els) => els.map(e => e.getAttribute("href")).filter(href => /^https?:\\/\\//.test(href))'
            )
            web_tool_count = len(web_urls)
            assert web_tool_count > 0
            assert len(set(web_urls)) == web_tool_count, 'duplicate homepage external tools'
            assert source_page.locator('.hero-stats .stat-n').first.inner_text() == str(web_tool_count)
            source_page.close()
            if deck_data:
                manifest, data, tool_count, shot_count = deck_data
                assert tool_count == web_tool_count, 'manifest tool count does not match homepage'
                assert set(web_urls) == {tool['url'] for section in data['sections'] for tool in section['tools']}
            for width in (1440, 390):
                page = context.new_page()
                page.set_viewport_size({'width': width, 'height': 950})
                errors = []
                page.on('pageerror', lambda e: errors.append(str(e)))
                page.goto(base + '/guide.html', wait_until='domcontentloaded')
                page.wait_for_selector('#overview .toc-card')
                sidebar_hrefs = page.locator('.sidebar-nav a[href^="#"]').evaluate_all('''(els) => Array.from(new Set(els
                    .map(e => e.getAttribute('href'))
                    .filter(href => !['#overview', '#tool-deck', '#faq'].includes(href) && document.getElementById(href.slice(1)))))''')
                guide_tool_count = len(sidebar_hrefs)
                assert guide_tool_count == web_tool_count, 'guide sidebar tool count does not match homepage'
                page.wait_for_function('(count) => document.querySelectorAll("#overview .toc-card").length === count', arg=guide_tool_count)
                nums = page.locator('#overview .toc-card-num').all_text_contents()
                assert nums == [str(i) for i in range(1, guide_tool_count + 1)], nums
                hrefs = page.locator('#overview .toc-card').evaluate_all('(els) => els.map(e => e.getAttribute("href"))')
                assert len(set(hrefs)) == guide_tool_count
                assert hrefs == sidebar_hrefs, 'guide overview order differs from sidebar'
                assert page.evaluate('() => Array.from(document.querySelectorAll("#overview .toc-card")).every(e => document.getElementById(e.hash.slice(1)))')
                for label in ('百分法實驗室', 'MathFlow', '生活化概率', '線性代數實驗室'):
                    assert label in page.locator('#overview .toc-grid').inner_text()
                page.locator('#langToggle').click() if width == 1440 else page.evaluate("document.getElementById('langToggle').click()")
                assert page.locator('#overview .toc-card').first.inner_text().endswith('DSE Math Past Papers Analysis')
                assert page.locator('#overview .toc-card-num').all_text_contents() == nums
                assert page.evaluate('document.documentElement.scrollWidth <= window.innerWidth'), 'guide English horizontal overflow'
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
                print(f'Guide {width}px: 1–{guide_tool_count}, unique links, bilingual, no overflow; auto-repair OK')
                page.close()
            if deck_data:
                for width in (1440, 390):
                    page = context.new_page()
                    page.set_viewport_size({'width': width, 'height': 950})
                    errors = []
                    page.on('pageerror', lambda e: errors.append(str(e)))
                    page.goto(base + '/deck.html', wait_until='domcontentloaded')
                    page.wait_for_function('(count) => document.querySelectorAll(".tool-panel").length === count', arg=tool_count)
                    assert_deck_view(page, data, tool_count, shot_count, 'zh')
                    panel = page.locator('.tool-panel').filter(has=page.locator('.tool-name', has_text='演繹幾何實驗室'))
                    if width == 1440:
                        panel.screenshot(path=str(ARTIFACTS / 'deductive-geometry-qr.png'))
                    if width == 1440:
                        page.locator('#langToggle').click()
                    else:
                        page.locator('#hamburger').click()
                        page.locator('#langToggleMobile').click()
                    page.wait_for_function('(name) => document.querySelector(".tool-name").textContent === name', arg=data['sections'][0]['tools'][0]['en'])
                    assert_deck_view(page, data, tool_count, shot_count, 'en')
                    if width == 390:
                        page.locator('#hamburger').click()
                    page.evaluate("document.getElementById('langToggle').click()")
                    page.wait_for_function('(name) => document.querySelector(".tool-name").textContent === name', arg=data['sections'][0]['tools'][0]['zh'])
                    assert_deck_view(page, data, tool_count, shot_count, 'zh')
                    assert not errors, errors
                    print(f'Deck {width}px: {tool_count} unique tools and loaded QR images; {shot_count} full screenshots; ordered subcategories, bilingual and no Deep Dive/overflow OK')
                    page.close()
            context.close()
            browser.close()
    finally:
        server.shutdown()
        server.server_close()


if __name__ == '__main__':
    main()
