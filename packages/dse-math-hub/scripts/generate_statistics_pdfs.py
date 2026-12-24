#!/usr/bin/env python3
"""Generate clearly labelled, non-official hub statistics PDF fallbacks.

Reads only the hub's dseData.json as its statistics input. Uses its existing
pct for Paper 1 / M2 and row[row['ans']] for Paper 2's correct-answer rate.
No network, external assets, source-data edits, or inventory/UI changes.

Usage:
    python3 scripts/generate_statistics_pdfs.py
    python3 scripts/generate_statistics_pdfs.py --year 2026 --as-of 2026-11-29

Requires existing WeasyPrint, Noto Sans CJK TC, and Poppler utilities.
The script verifies every emitted data row via PDF text extraction before
publishing the metadata array. Rendered-page visual inspection is a separate
human/agent check, not claimed by this script.
"""
from __future__ import annotations

import argparse
from collections import Counter
from datetime import date
from decimal import Decimal
import hashlib
from html import escape
import json
from pathlib import Path
import re
import subprocess
from typing import Any

from weasyprint import HTML
from weasyprint.text.fonts import FontConfiguration

DEFAULT_INPUT = Path(__file__).resolve().parents[1] / 'client/src/data/dseData.json'
DEFAULT_OUTPUT = Path('/home/ubuntu/dse-past-papers/files/generated-statistics')
DEFAULT_RECORDS = Path('/home/ubuntu/dse-past-papers/source/generated-statistics-records.json')
HUB_URL = 'https://dsemathhub-dqf2ngr5.manus.space'
TITLES = {
    'zh': '本站年度題目統計報告',
    'en': 'Hub Annual Question Statistics Report',
}
NOTICES = {
    'zh': '由本站現有同步統計產生，不是考評局原版考試報告，也不提供官方定性評論。',
    'en': 'Generated from the hub’s existing synchronized statistics. This is not an original HKEAA examination report and does not provide official qualitative commentary.',
}
SUBJECTS = {
    'compulsory': {'zh': '數學必修部分', 'en': 'Mathematics Compulsory Part', 'sections': ('paper1', 'paper2'), 'route': 'paper1'},
    'm2': {'zh': '數學延伸部分單元二（M2）', 'en': 'Mathematics Extended Part Module 2 (M2)', 'sections': ('m2',), 'route': 'm2'},
}
SECTION_NAMES = {
    'paper1': {'zh': '卷一｜平均得分統計', 'en': 'Paper 1 | Mean-mark statistics'},
    'paper2': {'zh': '卷二｜選項分布及答對率', 'en': 'Paper 2 | Option distribution and correct-answer rate'},
    'm2': {'zh': 'M2｜平均得分統計', 'en': 'M2 | Mean-mark statistics'},
}
CSS = '''
@page {
  size: A4;
  margin: 16mm 17mm 17mm;
  @top-left { content: "DSE MATHS HUB / GENERATED STATISTICS"; font-family: "Noto Sans CJK TC"; font-size: 7pt; color: #657588; }
  @bottom-left { content: "__FOOTER__"; font-family: "Noto Sans CJK TC"; font-size: 7.5pt; color: #64748b; }
  @bottom-right { content: counter(page) " / " counter(pages); font-family: "Noto Sans CJK TC"; font-size: 8pt; color: #64748b; }
}
* { box-sizing: border-box; }
body { font-family: "Noto Sans CJK TC", sans-serif; color: #213449; font-size: 10pt; line-height: 1.5; margin: 0; }
.page { break-before: page; }
.page:first-child { break-before: auto; }
.brand { color: #237c83; font-size: 9pt; letter-spacing: 1px; margin: 1mm 0 3mm; font-weight: 700; }
h1 { font-size: 22pt; line-height: 1.25; margin: 0 0 3mm; color: #172e43; font-weight: 700; }
h1.en { font-size: 21pt; }
.subtitle { font-size: 12pt; font-weight: 700; color: #456276; margin: 0 0 5mm; }
.notice { border: 0.4mm solid #d6ae56; border-left: 1.4mm solid #b67b17; background: #fff8e9; padding: 3mm 4mm; margin: 0 0 4mm; }
.notice strong { color: #805511; display: block; font-size: 10.5pt; margin-bottom: 1mm; }
.notice p { margin: 0; font-size: 10pt; color: #584529; line-height: 1.45; }
.source { font-size: 9pt; color: #516577; line-height: 1.5; margin: 0 0 4mm; }
h2 { font-size: 14pt; color: #174d59; line-height: 1.3; border-bottom: 0.5mm solid #237c83; padding-bottom: 2mm; margin: 4mm 0 2mm; }
.count { font-size: 9pt; font-weight: 400; color: #516577; }
.metric { font-size: 9pt; color: #445b6d; margin: 0 0 3mm; line-height: 1.5; }
.continuation { font-size: 14pt; font-weight: 700; color: #172e43; margin: 2mm 0 2mm; }
.compact-notice { font-size: 8.5pt; background: #fff8e9; color: #805511; padding: 2mm 3mm; margin: 2mm 0 4mm; }
table { width: 100%; table-layout: fixed; border-collapse: collapse; font-size: 10.5pt; line-height: 1.4; margin-top: 2mm; }
thead { display: table-header-group; }
th { background: #e5eff0; color: #174d59; font-size: 9.5pt; padding: 2.2mm 3mm; text-align: right; border-bottom: 0.4mm solid #a7c5c8; }
td { padding: 1mm 3mm; text-align: right; border-bottom: 0.2mm solid #e0e7eb; font-variant-numeric: tabular-nums; }
tr { break-inside: avoid; }
tbody tr:nth-child(even) { background: #f6f8fa; }
th:first-child, td:first-child { text-align: left; }
.mc { font-size: 10pt; }
.mc th, .mc td { padding: 1.2mm 2mm; }
.mc th:nth-child(2), .mc td:nth-child(2) { text-align: center; }
.mc td:last-child { color: #174d59; font-weight: 700; background: #edf5f5; }
.endnote { margin-top: 5mm; padding-top: 3mm; border-top: 0.2mm solid #dce5e9; color: #657588; font-size: 8.5pt; line-height: 1.5; }
.url { overflow-wrap: anywhere; color: #237c83; font-size: 8pt; }
'''


def leaf_rows(rows: list[dict[str, Any]]) -> list[dict[str, Any]]:
    """Exclude a parent iff a different row has q starting with parent q + '('."""
    question_ids = [str(row['q']) for row in rows]
    return [row for i, row in enumerate(rows)
            if not any(j != i and child.startswith(question_ids[i] + '(')
                       for j, child in enumerate(question_ids))]


def value_text(value: Any, *, percentage: bool = False) -> str:
    """Preserve numeric precision; missing is a dash, never silently zero."""
    if value is None or value == '':
        return '—'
    text = str(value)
    if percentage and isinstance(value, (int, float, Decimal)) and not isinstance(value, bool):
        return text + '%'
    return text


def correct_rate(row: dict[str, Any]) -> Any:
    answer = row.get('ans')
    return row.get(answer) if answer in ('A', 'B', 'C', 'D') else None


def row_cells(row: dict[str, Any], section: str) -> list[str]:
    if section == 'paper2':
        return [value_text(row.get('q')), value_text(row.get('ans')),
                *(value_text(row.get(option), percentage=True) for option in 'ABCD'),
                value_text(correct_rate(row), percentage=True)]
    return [value_text(row.get('q')), value_text(row.get('mean')),
            value_text(row.get('full')), value_text(row.get('pct'), percentage=True)]


def table_html(rows: list[dict[str, Any]], section: str, language: str) -> str:
    if section == 'paper2':
        headers = (['題號 q', '答案 ans', 'A (%)', 'B (%)', 'C (%)', 'D (%)', '答對率 (%)'] if language == 'zh'
                   else ['Q', 'Ans', 'A (%)', 'B (%)', 'C (%)', 'D (%)', 'Correct (%)'])
        widths = [11, 10, 15, 15, 15, 15, 19]
        cls = 'mc'
    else:
        headers = (['題號 q', '平均分 mean', '滿分 full', '平均得分率 pct (%)'] if language == 'zh'
                   else ['Question q', 'Mean mark', 'Full mark', 'Mean mark rate (%)'])
        widths = [29, 21, 19, 31]
        cls = 'marks'
    cols = ''.join(f'<col style="width:{width}%">' for width in widths)
    header = ''.join(f'<th scope="col">{escape(h)}</th>' for h in headers)
    body = ''.join('<tr>' + ''.join(f'<td>{escape(cell)}</td>' for cell in row_cells(row, section)) + '</tr>' for row in rows)
    return f'<table class="{cls}"><colgroup>{cols}</colgroup><thead><tr>{header}</tr></thead><tbody>{body}</tbody></table>'


def metric_text(section: str, language: str) -> str:
    if section == 'paper2':
        return ('A–D 為各選項的選答百分比；ans 為資料所列正確選項。答對率直接取 row[row.ans]，不是 A–D 的平均值；不重新歸一化選項分布。' if language == 'zh'
                else 'A–D are the percentages choosing each option; ans is the recorded correct option. Correct-answer rate is row[row.ans], not the average of A–D. Option distributions are not renormalized.')
    return ('平均得分率表示平均分 ÷ 滿分 × 100%，並直接沿用來源 pct（含原有四捨五入）；不是取得滿分或完全答對的人數百分比，不由已四捨五入的平均分重新計算。' if language == 'zh'
            else 'Mean mark rate means mean mark ÷ full mark × 100%. The existing source pct (including its rounding) is used unchanged; it is not the percentage of fully correct responses or full-mark scorers and is not recalculated from rounded mean marks.')


def origin_text(as_of: str, language: str) -> str:
    return (f'資料來源：DSE Maths Hub 已同步的使用者提供試算表。本報告為截至 {as_of} 的靜態資料快照，並非即時或官方統計。' if language == 'zh'
            else f'Source: hub-synchronized, user-provided spreadsheets in DSE Maths Hub. This report is a static snapshot as of {as_of}, not live or official statistics.')


def scope_text(language: str) -> str:
    return ('列選取：按來源順序列出全部末級題目；僅當另一題號以「本題號 + (」開頭時，才排除該母題列。缺漏／空白值以「—」顯示，不補作 0，不推算或新增題目、數字。' if language == 'zh'
            else 'Coverage: all leaf question rows, in source order. A parent is excluded only if another question ID starts with that ID plus "(". Missing/blank values are shown as “—”, never filled with zero. No questions or statistics are invented or imputed.')


def chunks_for(rows: list[dict[str, Any]], section: str, first_report_section: bool) -> list[list[dict[str, Any]]]:
    first_count = 19 if first_report_section else (23 if section == 'paper2' else 24)
    chunks = [rows[:first_count]]
    remaining = rows[first_count:]
    for offset in range(0, len(remaining), 24):
        chunks.append(remaining[offset:offset + 24])
    return chunks


def report_html(data: dict[str, Any], subject: str, year: str, language: str, as_of: str) -> tuple[str, list[tuple[str, ...]]]:
    subject_info = SUBJECTS[subject]
    page_fragments = []
    expected_rows = []
    url = f'{HUB_URL}/{subject_info["route"]}/{year}'
    for section_index, section in enumerate(subject_info['sections']):
        rows = leaf_rows(data[section][year])
        expected_rows.extend(tuple(row_cells(row, section)) for row in rows)
        chunks = chunks_for(rows, section, section_index == 0)
        for part_index, chunk in enumerate(chunks):
            first_page = section_index == 0 and part_index == 0
            continued = part_index > 0
            if first_page:
                notice_label = '非官方・本站產生的替代統計報告' if language == 'zh' else 'NON-OFFICIAL · HUB-GENERATED FALLBACK REPORT'
                head = (f'<div class="brand">DSE MATHS HUB · {escape(year)}</div>'
                        f'<h1 class="{language}">{TITLES[language]}</h1>'
                        f'<p class="subtitle">{escape(year)} · {subject_info[language]}</p>'
                        f'<div class="notice"><strong>{notice_label}</strong><p>{NOTICES[language]}</p></div>'
                        f'<p class="source">{origin_text(as_of, language)}</p>')
            else:
                cont = '（續）' if continued and language == 'zh' else (' (continued)' if continued else '')
                head = (f'<div class="continuation">{escape(year)} · {subject_info[language]}{cont}</div>'
                        f'<div class="compact-notice">{NOTICES[language]}</div>')
            count_label = f'全部 {len(rows)} 列' if language == 'zh' else f'{len(rows)} rows in total'
            section_title = SECTION_NAMES[section][language] + ('（續）' if continued and language == 'zh' else (' (continued)' if continued else ''))
            head += f'<h2>{section_title} <span class="count">/ {count_label}</span></h2>'
            head += f'<p class="metric">{metric_text(section, language)}</p>'
            tail = ''
            if part_index == len(chunks) - 1:
                tail = (f'<div class="endnote">{scope_text(language)}<br>{origin_text(as_of, language)}'
                        f'<br><span class="url">{escape(url)}</span></div>')
            page_fragments.append('<section class="page">' + head + table_html(chunk, section, language) + tail + '</section>')
    footer = f'本站產生・非考評局原版報告 | {as_of}' if language == 'zh' else f'Hub-generated · Not an original HKEAA report | {as_of}'
    css = CSS.replace('__FOOTER__', footer)
    html = (f'<!doctype html><html lang="{"zh-Hant" if language == "zh" else "en"}"><head><meta charset="utf-8">'
            f'<title>{escape(year)} {subject_info[language]} — {TITLES[language]}</title>'
            '<meta name="author" content="DSE Maths Hub">'
            f'<meta name="description" content="{escape(NOTICES[language], quote=True)}">'
            f'<style>{css}</style></head><body>{"".join(page_fragments)}</body></html>')
    return html, expected_rows


def verify_pdf(path: Path, expected_rows: list[tuple[str, ...]], language: str, as_of: str, expected_pages: int) -> dict[str, Any]:
    if not path.read_bytes().startswith(b'%PDF-'):
        raise RuntimeError(f'Invalid PDF header: {path}')
    text = subprocess.run(['pdftotext', '-layout', str(path), '-'], check=True, capture_output=True, text=True).stdout
    lines = Counter(tuple(line.split()) for line in text.splitlines())
    expected = Counter(expected_rows)
    for row, count in expected.items():
        if lines[row] != count:
            raise RuntimeError(f'PDF row mismatch in {path.name}: {row}; expected {count}, found {lines[row]}')
    # Count data-shaped rows as well, so extra invented or duplicated rows fail.
    extracted_rows = [tuple(line.split()) for line in text.splitlines()
                      if re.fullmatch(r'\d+(?:\([A-Za-z0-9]+\))*', line.split()[0] if line.split() else '')
                      and len(line.split()) in (4, 7)]
    if Counter(extracted_rows) != expected:
        raise RuntimeError(f'Unexpected data rows in {path.name}')
    collapsed = re.sub(r'\s+', '', text)
    first_page = re.sub(r'\s+', '', text.split('\f')[0])
    for required in (TITLES[language], NOTICES[language]):
        if re.sub(r'\s+', '', required) not in first_page:
            raise RuntimeError(f'Missing first-page title/notice in {path.name}: {required}')
    if as_of not in text or 'DSEMathsHub' not in collapsed:
        raise RuntimeError(f'Missing date/source in {path.name}')
    info = subprocess.run(['pdfinfo', str(path)], check=True, capture_output=True, text=True).stdout
    pages = int(re.search(r'^Pages:\s+(\d+)', info, re.M).group(1))
    if pages != expected_pages:
        raise RuntimeError(f'Unexpected page overflow in {path.name}: expected {expected_pages}, found {pages}')
    if '(A4)' not in info:
        raise RuntimeError(f'PDF is not A4: {path.name}')
    fonts = subprocess.run(['pdffonts', str(path)], check=True, capture_output=True, text=True).stdout
    if not re.search(r'Noto[- ]?Sans[- ]?CJK[- ]?TC', fonts, re.I):
        raise RuntimeError(f'Required Noto Sans CJK TC font missing in {path.name}: {fonts}')
    return {'pages': pages, 'verifiedDataRows': sum(expected.values()), 'textVerified': True, 'a4': True, 'font': 'Noto Sans CJK TC'}


def make_record(path: Path, subject: str, year: str, language: str, as_of: str, source_sha: str, verification: dict[str, Any]) -> dict[str, Any]:
    lang_zh = '中文版' if language == 'zh' else '英文版'
    lang_en = 'Chinese' if language == 'zh' else 'English'
    label = (f'{year} {SUBJECTS[subject]["zh"]}｜{TITLES["zh"]}（{lang_zh}，非官方） / '
             f'{year} {SUBJECTS[subject]["en"]} — {TITLES["en"]} ({lang_en}, non-official)')
    url = f'{HUB_URL}/{SUBJECTS[subject]["route"]}/{year}'
    identity = f'{subject}|{year}|statistics|{language}|hubStatistics'
    content = path.read_bytes()
    metrics_zh = ('卷一沿用 pct 作平均分／滿分的平均得分率，非完全答對率；卷二答對率為 row[row.ans]，非 A–D 平均值。' if subject == 'compulsory'
                  else 'M2 沿用 pct 作平均分／滿分的平均得分率，非完全答對率。')
    metrics_en = ('Paper 1 uses source pct as mean/full mark rate, not fully-correct rate; Paper 2 correct-answer rate is row[row.ans], not the A–D average.' if subject == 'compulsory'
                  else 'M2 uses source pct as mean/full mark rate, not fully-correct rate.')
    return {
        'id': 'hub-statistics-' + hashlib.sha256(identity.encode()).hexdigest()[:24],
        'subject': subject, 'year': year, 'kind': 'statistics',
        'language': language, 'sourceLanguage': language, 'sourceClaimedLanguage': language,
        'label': label, 'sourceName': 'DSE Maths Hub', 'status': 'saved',
        'documentVariant': 'hubStatistics', 'generatedReport': True,
        'path': str(path.resolve()), 'bytes': len(content), 'sha256': hashlib.sha256(content).hexdigest(),
        'mime': 'application/pdf', 'metadata': {'name': path.name}, 'url': url, 'source': url,
        'provenance': f'由 DSE Maths Hub 已同步的使用者提供試算表統計產生，資料讀自 client/src/data/dseData.json；為 {as_of} 靜態快照。本站產生的替代統計報告，不是考評局原版或官方考試報告，也不提供官方定性評論。',
        'provenanceEn': f'Generated from hub-synchronized, user-provided spreadsheet statistics in DSE Maths Hub, read from client/src/data/dseData.json; a static snapshot as of {as_of}. This hub-generated fallback is not an original or official HKEAA examination report and provides no official qualitative commentary.',
        'note': f'截至／As of {as_of}. {metrics_zh} {metrics_en} 全部末級題目按來源順序列出；缺漏值保留為 —，不補零、不推算。 All leaf rows remain in source order; missing values are shown as —, not zero or imputed.',
        'asofdate': as_of, 'sourceDataSha256': source_sha, 'verification': verification,
    }


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--input', type=Path, default=DEFAULT_INPUT)
    parser.add_argument('--output-dir', type=Path, default=DEFAULT_OUTPUT)
    parser.add_argument('--records', type=Path, default=DEFAULT_RECORDS)
    parser.add_argument('--year', default='2026')
    parser.add_argument('--as-of', default='2026-11-29')
    args = parser.parse_args()
    date.fromisoformat(args.as_of)
    # Small regression checks: exact parent boundary and missing/zero handling.
    assert [r['q'] for r in leaf_rows([{'q': '1'}, {'q': '10'}, {'q': '1(a)'}, {'q': '1(a)(i)'}, {'q': '1(b)'}])] == ['10', '1(a)(i)', '1(b)']
    assert value_text(None, percentage=True) == '—' and value_text(0, percentage=True) == '0%'
    assert correct_rate({'ans': 'B', 'A': 1, 'B': Decimal('89.4'), 'C': 2, 'D': 3}) == Decimal('89.4')
    assert correct_rate({'ans': 'C', 'A': 20}) is None
    source_bytes = args.input.read_bytes()
    source_sha = hashlib.sha256(source_bytes).hexdigest()
    data = json.loads(source_bytes, parse_float=Decimal)
    for section in ('paper1', 'paper2', 'm2'):
        if args.year not in data.get(section, {}) or not data[section][args.year]:
            raise ValueError(f'No existing data for {section}/{args.year}')
        ids = [str(row['q']) for row in data[section][args.year]]
        if len(ids) != len(set(ids)):
            raise ValueError(f'Duplicate source question identifiers in {section}/{args.year}')
    args.output_dir.mkdir(parents=True, exist_ok=True)
    args.records.parent.mkdir(parents=True, exist_ok=True)
    font_config = FontConfiguration()
    records = []
    for subject in ('compulsory', 'm2'):
        for language in ('zh', 'en'):
            html, expected = report_html(data, subject, args.year, language, args.as_of)
            path = args.output_dir / f'{args.year}-{subject}-hub-statistics-{language}.pdf'
            HTML(string=html).write_pdf(path, font_config=font_config)
            verified = verify_pdf(path, expected, language, args.as_of, html.count('<section class="page">'))
            record = make_record(path, subject, args.year, language, args.as_of, source_sha, verified)
            records.append(record)
            print(json.dumps({'path': str(path), 'bytes': record['bytes'], 'sha256': record['sha256'], **verified}, ensure_ascii=False), flush=True)
    if hashlib.sha256(args.input.read_bytes()).hexdigest() != source_sha:
        raise RuntimeError('Source changed during generation; refusing to publish metadata.')
    args.records.write_text(json.dumps(records, ensure_ascii=False, indent=2) + '\n', encoding='utf-8')
    print(f'Metadata: {args.records.resolve()} ({len(records)} records)', flush=True)
    print('Source unchanged. PDF text, every data row, A4 size, and font verified.', flush=True)


if __name__ == '__main__':
    main()
