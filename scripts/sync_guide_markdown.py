#!/usr/bin/env python3
"""Align Markdown tool numbers and stable anchors with the HTML overview."""
from pathlib import Path
import re
from urllib.parse import urlsplit
from bs4 import BeautifulSoup
from sync_guide_navigation import navigation

ROOT = Path(__file__).resolve().parents[1]
PATH = ROOT / 'guide.md'


def key(url):
    parts = urlsplit(url)
    return parts.netloc.removeprefix('www.') + parts.path.rstrip('/')


def main():
    html = BeautifulSoup((ROOT / 'guide.html').read_text(encoding='utf-8'), 'html.parser')
    items = navigation(html)
    positions = {sid: i for i, (sid, *_rest) in enumerate(items, 1)}
    urls = {}
    for sid, *_rest in items:
        target = html.find(id=sid)
        link = target.select_one('.tool-header-link')
        if sid == 'resources':
            link = target.select_one('a[href^="https://"]')
        if link:
            urls[key(link['href'])] = sid

    text = PATH.read_text(encoding='utf-8')
    text = re.sub(r'^<a id="[a-z0-9-]+"></a>\n', '', text, flags=re.M)
    matches = list(re.finditer(r'^## (?:\d+\. )?(.+)$', text, flags=re.M))
    blocks = {}
    for i, match in enumerate(matches):
        end = matches[i + 1].start() if i + 1 < len(matches) else len(text)
        title = match.group(1)
        block = text[match.start():end]
        if 'Table of Contents' in title:
            continue
        if title.startswith('平台概覽'):
            sid = 'overview'
        elif title.startswith('全工具詳細簡報'):
            sid = 'tool-deck'
        elif title.startswith('常見問題'):
            sid = 'faq'
        else:
            link = re.search(r'^\*\*連結[^\n]*https?://([^\s]+)', block, flags=re.M)
            if not link:
                raise ValueError(f'Missing tool URL in {title}')
            sid = urls.get(key('https://' + link.group(1)))
            if sid is None:
                raise ValueError(f'Unmatched tool in {title}')
        heading = f'## {positions[sid]}. {title}' if sid in positions else f'## {title}'
        block = heading + block[block.index('\n'):]
        blocks[sid] = f'<a id="{sid}"></a>\n' + block.rstrip() + '\n\n'

    overview = blocks['overview']
    overview = re.sub(r'^### (?:\d+\. )?DSE 數學詳細分析 / DSE Math Past Papers Analysis$',
                      '<a id="resources"></a>\n### 1. DSE 數學詳細分析 / DSE Math Past Papers Analysis',
                      overview, flags=re.M)
    rows = re.findall(r'^\| [^\n]+\|$', overview, flags=re.M)
    tool_rows = [row for row in rows if 'https://' in row]
    def row_number(row):
        url = re.search(r'\]\((https?://[^)]+)\)', row).group(1)
        return positions[urls[key(url)]]
    if tool_rows:
        sorted_rows = sorted(tool_rows, key=row_number)
        start = overview.index(tool_rows[0])
        end = overview.index(tool_rows[-1]) + len(tool_rows[-1])
        overview = overview[:start] + '\n'.join(sorted_rows) + overview[end:]
    blocks['overview'] = overview

    prefix = text[:matches[0].start()]
    toc = ['## 目錄 / Table of Contents',
           '- [平台概覽 / Platform Overview](#overview)',
           '- [全工具詳細簡報 / Complete Tool Guide Deck](#tool-deck)', '']
    for sid, _kind, zh, en in items:
        anchor = f'#{sid}' if sid in blocks or sid == 'resources' else f'guide.html#{sid}'
        toc.append(f'{positions[sid]}. [{zh} / {en}]({anchor})')
    toc.extend(['', '- [常見問題 / FAQ](#faq)', '',
                '其他數學工具的詳細說明見網頁版使用說明。 / Detailed instructions for other mathematics tools are available in the HTML guide.',
                '', '---', ''])
    ordered = [blocks['overview'], blocks['tool-deck']]
    ordered.extend(blocks[sid] for sid, *_rest in items if sid in blocks)
    ordered.append(blocks['faq'].rstrip() + '\n')
    result = prefix + '\n'.join(toc) + '\n' + ''.join(ordered)
    result = re.sub(r'\*\*\d+ 個工具\*\*', f'**{len(items)} 個工具**', result)
    result = re.sub(r'\*\*\d+ tools\*\*', f'**{len(items)} tools**', result)
    PATH.write_text(result, encoding='utf-8')
    print(f'Markdown TOC: 1–{len(items)}; stable anchors; detailed tool sections follow the same order')


if __name__ == '__main__':
    main()
