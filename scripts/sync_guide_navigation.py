#!/usr/bin/env python3
"""Sync the guide's static overview with its sidebar; preserve all detail content.

Run after adding a guide sidebar link. The browser also rebuilds this overview,
so card numbers never depend on hand-written IDs. No deck assets are modified.
"""
from html import escape
import hashlib
from pathlib import Path
import re
from bs4 import BeautifulSoup

ROOT = Path(__file__).resolve().parents[1]
GUIDE = ROOT / 'guide.html'
EXCLUDED = {'overview', 'tool-deck', 'faq'}


def navigation(soup):
    seen = set()
    old = {a['href']: a.select_one('[data-zh][data-en]')
           for a in soup.select('#overview .toc-card')}
    items = []
    for link in soup.select('.sidebar-nav a[href^="#"]'):
        sid = link['href'][1:]
        if sid in EXCLUDED or sid in seen:
            continue
        target = soup.find(id=sid)
        if target is None:
            raise ValueError(f'Missing guide target: {sid}')
        seen.add(sid)
        if sid == 'resources':
            label = target.select_one('h3[data-zh][data-en]')
            kind = 'resources'
        else:
            label = old.get(link['href'])
            if label is None:
                label = target.select_one('h2[data-zh][data-en]') or link
            if target.get('data-category') == 'resources':
                kind = 'resources'
            elif target.find_parent(id='other') or sid == 'other':
                kind = 'other'
            elif target.select_one('.badge-m2'):
                kind = 'm2'
            else:
                kind = 'core'
        items.append((sid, kind, label['data-zh'], label['data-en']))
    return items


def main():
    text = GUIDE.read_text(encoding='utf-8')
    soup = BeautifulSoup(text, 'html.parser')
    items = navigation(soup)
    rows = ['        <div class="toc-grid">']
    for number, (sid, kind, zh, en) in enumerate(items, 1):
        rows.extend([
            f'          <a href="#{sid}" class="toc-card">',
            f'            <span class="toc-card-num {kind}">{number}</span>',
            f'            <span data-zh="{escape(zh, quote=True)}" data-en="{escape(en, quote=True)}">{escape(zh)}</span>',
            '          </a>',
        ])
    rows.append('        </div>')
    text, count = re.subn(r'        <div class="toc-grid">.*?        </div>',
                         lambda _: '\n'.join(rows), text, count=1, flags=re.S)
    if count != 1:
        raise ValueError('Expected exactly one overview grid')
    text = re.sub(r'全部\s*\d+\s*個工具', f'全部 {len(items)} 個工具', text)
    text = re.sub(r'\d+ 個工具的中英對照導覽', f'{len(items)} 個工具的中英對照導覽', text)
    text = re.sub(r'all\s+\d+\s+tools', f'all {len(items)} tools', text)
    text = re.sub(r'src="(assets/screenshots/[^"?]+\.(?:png|jpg|webp))(?:\?[^" ]*)?"',
                  lambda match: f'src="{match.group(1)}?v={hashlib.sha256((ROOT / match.group(1)).read_bytes()).hexdigest()[:12]}"',
                  text)
    GUIDE.write_text(text, encoding='utf-8')
    index = ROOT / 'index.html'
    hub = index.read_text(encoding='utf-8')
    hub = re.sub(r'全部\s*\d+\s*個工具', f'全部 {len(items)} 個工具', hub)
    hub = re.sub(r'all\s+\d+\s+tools', f'all {len(items)} tools', hub)
    hub = re.sub(r'(<div class="hero-stats">\s*<div class="stat-item">\s*<span class="stat-n">)\d+(</span>)',
                 lambda match: match.group(1) + str(len(items)) + match.group(2), hub, count=1)
    index.write_text(hub, encoding='utf-8')
    script_version = hashlib.sha256((ROOT / 'script.js').read_bytes()).hexdigest()[:12]
    for name in ('index.html', 'guide.html', 'deck.html'):
        page = ROOT / name
        content = re.sub(r'src="script\.js(?:\?[^"]*)?"',
                         f'src="script.js?v={script_version}"', page.read_text(encoding='utf-8'))
        page.write_text(content, encoding='utf-8')
    print(f'Synchronised {len(items)} overview cards: 1–{len(items)}')


if __name__ == '__main__':
    main()
