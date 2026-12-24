#!/usr/bin/env python3
"""Generate useful, explicitly non-original topic question-index PDF fallbacks.

Read-only inputs: dseData.json, original unsaved review snapshot and current
library manifest. Writes only this task's generated-topic-index PDFs and two
metadata/evidence JSON files. No network, credentials, LLM, catalogue updates,
or original question text. Run: python3 scripts/generate_topic_index_pdfs.py
Use --plan-only to inspect mappings/matching without writing any deliverables.

Topic aliases below are intentionally explicit. Canonical keys are resolved
against actual input keys, case-insensitively after removing the numeric prefix.
Precise subpart refs never broaden to their whole parent. Only an explicitly
whole-parent ref expands to all available leaf descendants. This fixes the
existing UI helper's over-broad main-number matching without modifying it.
"""
from __future__ import annotations

import argparse
from collections import Counter, defaultdict
from datetime import date
from decimal import Decimal
import hashlib
from html import escape
import json
from pathlib import Path
import re
import subprocess
from typing import Any
from urllib.parse import quote

from weasyprint import HTML
from weasyprint.text.fonts import FontConfiguration

ROOT = Path(__file__).resolve().parents[1]
DATA = ROOT / 'client/src/data/dseData.json'
BASE = Path('/home/ubuntu/dse-past-papers')
REVIEW = BASE / 'source/unsaved-review-input.json'
MANIFEST = BASE / 'library-manifest.json'
OUTPUT = BASE / 'files/generated-topic-index'
RECORDS = BASE / 'source/generated-topic-index-records.json'
SUMMARY = BASE / 'source/topic-index-generation-summary.json'
AS_OF = '2026-11-29'
HUB = 'https://dsemathhub-dqf2ngr5.manus.space'
YEARS = tuple(str(y) for y in range(2012, 2027))

# canonical suffixes, Chinese limitation, English limitation
COMPULSORY_ALIASES = {
    '指數與對數': (['Exp. and Logarithmic Functions'], '對應指數及對數函數；只列來源已標記的題目。', 'Exponential and logarithmic functions; only source-tagged questions.'),
    '基本解方程': ([], '無法建立可靠對應：現有題目分類沒有 Linear Equations 或 Two-variable Linear Equations；「Algebraic Expressions」過於廣泛，不能把所有代數題當成解方程題。', 'No defensible match: the question mappings contain neither Linear Equations nor Two-variable Linear Equations. Algebraic Expressions is too broad to identify equation-solving questions honestly.'),
    '百分比': (['Approx. Values & Percentages'], '來源合併估算與百分比，未逐題區分；本索引涵蓋整個合併分類，不保證每題只考百分比。', 'The source groups approximate values with percentages; the index covers that combined scope, not exclusively percentage questions.'),
    '率與比': (['Rates, Ratios and Variations'], '來源合併率、比與變分，未逐題區分；本索引涵蓋整個合併分類。', 'Rates, ratios and variations are a combined source category; its whole tagged scope is included.'),
    '多項式': (['More about Polynomials'], '只涵蓋來源的續多項式分類；沒有把全部 Algebraic Expressions 當成多項式題。', 'Only the More about Polynomials category is included; unrelated Algebraic Expressions rows are not added.'),
    '不等式': (['Inequalities & Linear Programming'], '來源合併不等式與線性規劃，未逐題區分；本索引涵蓋整個合併分類。', 'The source combines inequalities and linear programming; this is the combined tagged scope.'),
    '求積法': (['Mensuration'], '對應求積法（長度、面積、體積等量度），不是 M2 積分。', 'Mensuration (length, area and volume measurement), not M2 integration.'),
    '二次方程': (['Quad. Eq. & Complex Numbers'], '來源合併二次方程與複數，未逐題區分；本索引涵蓋整個合併分類。', 'The source combines quadratic equations and complex numbers; the whole tagged scope is included.'),
    '函數的圖像': (['Functions and Graphs', 'More about Graphs of Functions'], '涵蓋函數與圖像及續函數圖像兩個來源分類。', 'Covers Functions and Graphs and More about Graphs of Functions.'),
    '幾何': (['Rectilinear Figures', 'Symmetry and Transformations', 'Basic Properties of Circles', 'Tangents to Circles'], '限直線圖形（如三角形、四邊形／多邊形相關範圍）、對稱與變換、圓的基本性質及切線；不含坐標幾何、三角學或求積法。來源未逐題細分四邊形等子課題。', 'Limited to rectilinear figures (triangle/quadrilateral/polygon-related scope), symmetry and transformations, basic circle properties and tangents. Coordinate geometry, trigonometry and mensuration are excluded. The source does not separately tag quadrilateral subtopics.'),
    '2D 三角學': (['Trigonometric Functions', 'Applications of Trigonometry'], '來源沒有 2D／3D 分開標籤；涵蓋三角函數及三角學應用的較廣範圍，應用題可能包含 3D，不能宣稱為純 2D 題集。', 'The source has no separate 2D/3D tags. This broader trigonometric-functions/application scope can include 3D applications; it is not an exclusively 2D collection.'),
    '3D 三學角': (['Applications of Trigonometry'], '原標籤「3D 三學角」按「3D 三角學」理解；來源只有三角學應用分類，沒有 3D 專用標籤。本索引是相關的較廣應用範圍（也含 2D），不宣稱逐題已確認為 3D。', 'The source-label typo is interpreted as 3D trigonometry. Only the broader Applications of Trigonometry category is available; it also includes 2D and no row is asserted to be verified 3D-only.'),
    '變分': (['Rates, Ratios and Variations'], '來源合併率、比與變分，未逐題區分；本索引涵蓋整個合併分類。', 'Rates, ratios and variations are combined; this index covers the combined source category, not variations alone.'),
    '概率, 組合與排列': (['Perm., Comb. & More about Prob.'], '只採用排列、組合及續概率這個明確分類；沒有把合併的 Elementary Prob. and Stats 全部當成概率題。', 'Only the explicit permutations/combinations/more-probability category is included; the combined Elementary Prob. and Stats category is not mislabelled as probability-only.'),
    '座標幾何': (['Coord. Geo. (I) / Rect. Coord. Sys.', 'Coord. Geo. (II) / SL & Circles'], '涵蓋直角坐標系、直線與圓的坐標幾何來源分類。', 'Covers rectangular coordinates and the straight-line/circle coordinate-geometry categories.'),
    '線性規劃': (['Inequalities & Linear Programming'], '來源合併不等式與線性規劃，未逐題區分；本索引涵蓋整個合併分類，不保證每題都考線性規劃。', 'The source combines inequalities and linear programming; not every indexed row is necessarily a linear-programming question.'),
    '統計學': (['Elementary Prob. and Stats', 'Measures of Dispersion'], '涵蓋簡易概率與統計及離差量度；前者合併概率，未逐題區分，故亦可能包含概率題。', 'Covers Elementary Prob. and Stats and Measures of Dispersion; the first is a combined category and can contain probability questions.'),
    'ASGS': (['Sequence, Arithmetic & Geometric Sequences'], 'ASGS 按等差與等比數列理解；來源分類也涵蓋一般數列。', 'ASGS is interpreted as arithmetic/geometric sequences; the canonical source category also includes general sequences.'),
    '其他': ([], '「其他」沒有可確定的課題意義；不強行對應超綱或無關課題，不建立空白 PDF。', 'Other has no definite topic meaning. It is not forced onto out-of-syllabus or unrelated topics; no empty PDF is created.'),
}
M2_ALIASES = {
    'Mathematical Induction': (['Mathematical induction'], '對應數學歸納法。', 'Case-insensitive exact alias for Mathematical induction.'),
    'Binomial Theorem': (['Binomial Theorem'], '對應二項式定理。', 'Exact alias for Binomial Theorem.'),
    'More about Trigonometric Functions': (['More about trigonometric functions'], '對應續三角函數。', 'Case-insensitive exact alias for More about trigonometric functions.'),
    'Limits and Derivatives': (['Limits', 'Differentiation'], '涵蓋極限及微分來源分類；來源未把基礎導數另行細分，故微分部分較廣，並非只限導數定義。', 'Covers Limits and Differentiation. The source does not separately tag foundation derivatives, so Differentiation is a broader scope, not just derivative definitions.'),
    'Differentiation': (['Differentiation'], '對應微分；不擴展至微分的應用。', 'Exact alias for Differentiation; applications are not added.'),
    'Applications of differentiation': (['Applications of differentiation'], '對應微分的應用。', 'Case-insensitive exact alias for Applications of differentiation.'),
    'Indefinite Integrals': (['Indefinite integration'], 'Integrals 與 integration 按不定積分明確別名對應。', 'Explicit Integrals/integration alias for Indefinite integration.'),
    'Definite Integrals': (['Definite integration'], 'Integrals 與 integration 按定積分明確別名對應。', 'Explicit Integrals/integration alias for Definite integration.'),
    'Applications of Definite Integrals': (['Applications of definite integration'], '對應定積分的應用。', 'Explicit alias for Applications of definite integration.'),
    'Matrices and Determinants': (['Matrices', 'Determinants'], '合併矩陣及行列式兩個實際來源分類。', 'Union of the real Matrices and Determinants canonical categories.'),
    'System of Linear Equations': (['Systems of linear equations'], '單複數別名，對應線性方程組。', 'Explicit singular/plural alias for Systems of linear equations.'),
    'Vectors': (['Introduction to vectors', 'Applications of vectors'], '涵蓋向量入門及向量應用；純量積與向量積另於 Product of Vectors 索引，不把三者混作完全相同分類。', 'Covers Introduction to vectors and Applications of vectors. Scalar/vector products have a separate Product of Vectors index, though source-tagged applications may overlap.'),
    'Product of Vectors': (['Scalar product and vector product'], '對應純量積與向量積，不擴展至所有向量題。', 'Explicit alias for Scalar product and vector product; not all vector questions.'),
}
NOTICES = {
    'zh': '本 PDF 由 DSE Maths Hub 已同步的課題／題目統計產生，只含真實年度題號索引及得分率；不是原版 DSE Treasure 課題 PDF，不含該原試題集的題目文字。請按年份、卷別及題號，在受保護試卷庫閱讀相應年度原試卷。',
    'en': 'Generated from synchronized DSE Maths Hub topic/question statistics. This PDF contains existing yearly question IDs and real performance rates, NOT the original DSE Treasure topic PDF or its question text. Read the corresponding yearly original papers in the protected library using the year, paper and question ID.',
}
SHORT_NOTICES = {
    'zh': '本站產生的課題索引，非原試題集。題目文字請查閱受保護試卷庫的相應年度原卷。',
    'en': 'Hub-generated question index, not an original collection. Question text: corresponding yearly original papers in the protected library.',
}
CSS = '''
@page { size: A4; margin: 15mm 15mm 17mm;
  @top-left { content: "DSE MATHS HUB / TOPIC QUESTION INDEX"; font-family: "Noto Sans CJK TC"; font-size: 7pt; color: #617789; }
  @bottom-left { content: "HUB-GENERATED · NOT ORIGINAL / 非原試題集 · 2026-11-29"; font-family: "Noto Sans CJK TC"; font-size: 7pt; color: #617789; }
  @bottom-right { content: counter(page) " / " counter(pages); font-family: "Noto Sans CJK TC"; font-size: 8pt; color: #617789; }
}
body { margin: 0; font-family: "Noto Sans CJK TC", sans-serif; color: #21384c; font-size: 9pt; line-height: 1.4; }
.page { break-before: page; } .page:first-child { break-before: auto; }
.brand { font-size: 8pt; color: #1c7880; letter-spacing: 1px; font-weight: 700; margin-bottom: 2mm; }
h1 { font-size: 17pt; line-height: 1.25; margin: 0 0 3mm; color: #14364d; }
h2 { font-size: 11pt; margin: 3mm 0 2mm; border-bottom: 0.4mm solid #217b82; padding-bottom: 1mm; }
p { margin: 1mm 0 2mm; }
.notice { padding: 2.5mm 3mm; background: #fff7e6; border-left: 1mm solid #be891b; margin: 2mm 0 3mm; color: #655027; }
.notice strong { display: block; font-size: 10pt; margin-bottom: 1mm; }
.secondary { font-size: 7.8pt; color: #6f644d; margin-top: 1.5mm; }
.scope { padding: 2mm 3mm; background: #edf4f4; margin-bottom: 3mm; font-size: 8.5pt; }
.scope p { margin: 0 0 1mm; }
.legend { margin: 1mm 0; padding-left: 5mm; font-size: 8pt; } .legend li { margin: 0.3mm 0; }
.metric { color: #526b7b; font-size: 8pt; margin: 2mm 0; }
table { width: 100%; table-layout: fixed; border-collapse: collapse; font-size: 9.3pt; margin-top: 2mm; }
thead { display: table-header-group; } tr { break-inside: avoid; }
th { background: #e5eff0; color: #174d59; font-size: 8.2pt; text-align: right; border-bottom: 0.4mm solid #a9c6c8; padding: 2mm 2mm; }
td { border-bottom: 0.2mm solid #dce6e9; padding: 1.15mm 2mm; text-align: right; font-variant-numeric: tabular-nums; white-space: nowrap; }
th:first-child, td:first-child { text-align: left; } th:nth-child(2), td:nth-child(2) { text-align: center; }
tbody tr:nth-child(even) { background: #f6f9fa; } td:last-child { color: #14656c; font-weight: 700; }
.url { color: #1c7880; font-size: 7pt; overflow-wrap: anywhere; }
.continue { font-size: 13pt; margin-bottom: 2mm; font-weight: 700; }
.compact-notice { font-size: 8pt; background: #fff7e6; padding: 2mm; color: #715622; margin-bottom: 2mm; }
'''


def sha(raw: bytes) -> str:
    return hashlib.sha256(raw).hexdigest()


def suffix(key: str) -> str:
    return re.sub(r'^\d+\.\s*', '', key).casefold()


def canonical_catalog(data: dict) -> dict[str, dict[str, str]]:
    result = {}
    for subject, sections in [('compulsory', ['paper1_topics', 'paper2_topics']), ('m2', ['m2_topics'])]:
        keys = set()
        for section in sections:
            for entries in data[section].values():
                keys.update(entries.values() if isinstance(entries, dict) else (e['topic'] for e in entries))
        catalog = {}
        for key in sorted(keys):
            if suffix(key) in catalog and catalog[suffix(key)] != key:
                raise ValueError(f'Ambiguous canonical suffix: {key}')
            catalog[suffix(key)] = key
        result[subject] = catalog
    return result


def split_refs(raw: str) -> list[str]:
    """Commas inside parentheses belong to the same reference expression."""
    pieces, buf, depth = [], '', 0
    for c in raw:
        if c == '(':
            depth += 1
        elif c == ')':
            depth -= 1
        if depth < 0:
            raise ValueError(f'Unbalanced reference: {raw}')
        if c == ',' and depth == 0:
            pieces.append(buf.strip())
            buf = ''
        else:
            buf += c
    if depth:
        raise ValueError(f'Unbalanced reference: {raw}')
    if buf.strip():
        pieces.append(buf.strip())
    return pieces


def expand_group(group: str) -> list[tuple[str, ...]]:
    """Handle a,b / a-c / b-ii / c-i,ii, retaining nested scope."""
    out = []
    nested_parent = None
    roman = ['i', 'ii', 'iii', 'iv', 'v', 'vi', 'vii', 'viii', 'ix', 'x']
    for part in group.lower().split(','):
        part = part.strip()
        if re.fullmatch(r'[a-z]-(?:i|ii|iii|iv|v|vi|vii|viii|ix|x)', part):
            nested_parent, child = part.split('-')
            out.append((nested_parent, child))
        elif re.fullmatch(r'[a-z]-[a-z]', part):
            a, b = part.split('-')
            if ord(a) > ord(b):
                raise ValueError(f'Reversed range: {group}')
            out.extend((chr(i),) for i in range(ord(a), ord(b) + 1))
        elif re.fullmatch(r'[a-z0-9]+', part):
            out.append((nested_parent, part) if nested_parent and part in roman else (part,))
        else:
            raise ValueError(f'Unsupported group: {group}')
    return out


def normalize_refs(raw: str) -> list[str]:
    """Explicitly interpret missing-main and whitespace sibling shorthand.

    18(a), (b) -> 18(a),18(b); 19(b) (c) -> 19(b),19(c),
    not 19(b)(c). Contiguous parentheses retain nested meaning.
    """
    # A separated parenthesized group denotes a sibling, not a nested group.
    raw = re.sub(r'\)\s+\(', '), (', raw.strip())
    main = None
    out = []
    for piece in split_refs(raw):
        piece = re.sub(r'^Q\s*', '', piece, flags=re.I)
        ranged = re.fullmatch(r'(\d+)\s*-\s*(\d+)', piece)
        if ranged:
            a, b = map(int, ranged.groups())
            if a > b:
                raise ValueError(f'Reversed question range: {piece}')
            out.extend(str(n) for n in range(a, b + 1))
            main = str(b)
            continue
        found = re.match(r'^(\d+)', piece)
        if found:
            main = found.group(1)
            tail = piece[found.end():].strip()
        else:
            if main is None or not piece.startswith('('):
                raise ValueError(f'Unsupported reference: {raw!r} -> {piece!r}')
            tail = piece
        if re.fullmatch(r'[a-z](?:i|ii|iii|iv|v)?', tail, re.I):
            short = re.fullmatch(r'([a-z])((?:i|ii|iii|iv|v)?)', tail, re.I)
            tail = '(' + short.group(1) + ')' + ('(' + short.group(2) + ')' if short.group(2) else '')
        if not tail:
            out.append(main)
            continue
        groups = re.findall(r'\(([^()]+)\)', tail)
        if ''.join('(' + g + ')' for g in groups) != tail.replace(' ', ''):
            raise ValueError(f'Unsupported subpart: {piece!r}')
        paths = [()]
        for group in groups:
            paths = [a + b for a in paths for b in expand_group(group)]
        out.extend(main + ''.join('(' + s + ')' for s in path) for path in paths)
    return list(dict.fromkeys(out))


def leaf_rows(rows: list[dict]) -> list[dict]:
    ids = [str(r['q']) for r in rows]
    if len(ids) != len(set(ids)):
        raise ValueError('Duplicate source question IDs')
    return [r for r in rows if not any(q.startswith(str(r['q']) + '(') for q in ids)]


def matches(ref: str, question: str) -> bool:
    return question == ref or question.startswith(ref + '(')


def numeric_text(value: Any, percent: bool = False) -> str:
    if value is None or value == '':
        return '—'
    if not isinstance(value, (int, float, Decimal)) or isinstance(value, bool):
        raise ValueError(f'Non-numeric source statistic: {value!r}')
    if not Decimal(str(value)).is_finite():
        raise ValueError(f'Non-finite source statistic: {value!r}')
    return str(value) + ('%' if percent else '')


def code(key: str) -> str:
    found = re.match(r'^(\d+)\.', key)
    if not found:
        raise ValueError(f'No canonical code for {key}')
    return 'T' + found.group(1)


def collect_rows(data: dict, subject: str, canonical: list[str]) -> tuple[list[dict], list[dict], list[dict]]:
    selected, references, omissions = {}, [], []
    sections = ['paper1', 'paper2'] if subject == 'compulsory' else ['m2']
    for section in sections:
        for year in YEARS:
            raw_rows = data.get(section, {}).get(year, [])
            source_by_q = {str(r['q']): r for r in raw_rows}
            leaves = leaf_rows(raw_rows)
            topic_data = data.get(section + '_topics', {}).get(year, {})
            entries = ([{'topic': topic, 'questions': q} for q, topic in topic_data.items()]
                       if section == 'paper2' else topic_data)
            for entry in entries:
                if entry['topic'] not in canonical:
                    continue
                refs = normalize_refs(str(entry['questions']))
                for ref in refs:
                    found = [r for r in leaves if matches(ref, str(r['q']))]
                    item = {'section': section, 'year': year, 'canonicalTopic': entry['topic'],
                            'sourceReference': str(entry['questions']), 'normalizedReference': ref,
                            'matchedQuestionIds': [str(r['q']) for r in found]}
                    references.append(item)
                    if not found:
                        reason = ('Precise subpart has no existing leaf statistics; aggregate parent is not substituted.'
                                  if '(' in ref and ref.split('(')[0] in source_by_q
                                  else 'No existing leaf statistics match this exact reference or its descendants.')
                        omissions.append({**item, 'reason': reason})
                    for row in found:
                        q = str(row['q'])
                        identity = (year, section, q)
                        if identity not in selected:
                            selected[identity] = {'year': year, 'section': section, 'q': q,
                                'canonicalTopics': [], 'sourceRow': row,
                                'sourceLocator': f'{section}.{year}[q={q}]'}
                        if entry['topic'] not in selected[identity]['canonicalTopics']:
                            selected[identity]['canonicalTopics'].append(entry['topic'])
    order = {'paper1': 0, 'paper2': 1, 'm2': 0}
    def qkey(q):
        pieces = re.findall(r'\d+|[a-z]+', q.lower())
        roman = {'i': 1, 'ii': 2, 'iii': 3, 'iv': 4, 'v': 5}
        return tuple((0, int(p)) if p.isdigit() else (1, roman.get(p, ord(p[0]))) for p in pieces)
    rows = sorted(selected.values(), key=lambda r: (order[r['section']], -int(r['year']), qkey(r['q'])))
    for row in rows:
        row['canonicalTopics'].sort(key=lambda k: int(code(k)[1:]))
        r = row['sourceRow']
        row['metricSource'] = f"row[{r.get('ans')!r}]" if row['section'] == 'paper2' else 'row.pct'
        row['rate'] = r.get(r.get('ans')) if row['section'] == 'paper2' else r.get('pct')
        if row['section'] == 'paper2' and r.get('ans') not in 'ABCD':
            raise ValueError('Invalid source answer')
    return rows, references, omissions


def row_cells(row: dict) -> tuple[str, ...]:
    paper = {'paper1': 'P1', 'paper2': 'P2', 'm2': 'M2'}[row['section']]
    cells = [f"{row['year']}-{paper}-Q{row['q']}", ','.join(code(k) for k in row['canonicalTopics'])]
    r = row['sourceRow']
    if row['section'] == 'paper2':
        cells += [r['ans'], numeric_text(row['rate'], True)]
    else:
        cells += [numeric_text(r.get('mean')), numeric_text(r.get('full')), numeric_text(row['rate'], True)]
    return tuple(cells)


def title(topic: str, lang: str) -> str:
    return topic + (' — 課題題目索引及得分率（非原試題集）' if lang == 'zh'
                    else ' — Topic question index and performance (not original collection)')


def topic_url(subject: str, topic: str) -> str:
    return f'{HUB}/topics?subject={subject}&topic={quote(topic, safe="")}'


def table_html(rows: list[dict], section: str, lang: str) -> str:
    if section == 'paper2':
        headers = ['年度－卷別－題號', '課題代碼', '正確選項', '答對率'] if lang == 'zh' else ['Year–paper–question', 'Scope', 'Answer', 'Correct rate']
        widths = [45, 15, 18, 22]
    else:
        headers = ['年度－卷別－題號', '課題代碼', '平均分', '滿分', '平均得分率'] if lang == 'zh' else ['Year–paper–question', 'Scope', 'Mean mark', 'Full mark', 'Mean mark rate']
        widths = [42, 14, 14, 12, 18]
    return ('<table><colgroup>' + ''.join(f'<col style="width:{w}%">' for w in widths) + '</colgroup><thead><tr>'
            + ''.join('<th>' + escape(h) + '</th>' for h in headers) + '</tr></thead><tbody>'
            + ''.join('<tr>' + ''.join('<td>' + escape(c) + '</td>' for c in row_cells(r)) + '</tr>' for r in rows)
            + '</tbody></table>')


def document_html(plan: dict) -> tuple[str, int]:
    subject, lang, topic = plan['subject'], plan['language'], plan['topic']
    other = 'en' if lang == 'zh' else 'zh'
    metric = ('卷一／M2 平均得分率直接沿用來源 pct（平均分／滿分的得分率，非完全答對率）；卷二答案沿用 ans，答對率直接取 row[row.ans]。數值不重算、不補零；缺漏值顯示「—」。'
              if lang == 'zh' else 'P1/M2 mean mark rate uses source pct unchanged, not the percentage of fully correct responses. P2 answer uses ans; correct rate is row[row.ans]. Values are not recalculated or filled with zero; missing values are shown as “—”.')
    selection = ('只列 2012–2026 真實末級統計列。明確母題標記才展開至全部已有子題；精確子題標記只涵蓋該子題及其末級後代，不擴展到其他子題。課題代碼見上方對照。'
                 if lang == 'zh' else 'Only existing 2012–2026 leaf statistics are indexed. Explicit parent refs expand to available leaf descendants; precise subpart refs never expand to unrelated siblings. Scope codes refer to the canonical list above.')
    snapshot = f'資料快照 / Source snapshot: {AS_OF} · 2012–2026 · {len(plan["rows"])} rows'
    legend = '<ul class="legend">' + ''.join('<li><strong>' + code(k) + '</strong> — ' + escape(k) + '</li>' for k in plan['canonicalTopics']) + '</ul>'
    primary_scope = plan['scopeZh'] if lang == 'zh' else plan['scopeEn']
    scope_head = '實際涵蓋課題及限制' if lang == 'zh' else 'Canonical coverage and scope limitations'
    provenance_label = '非原試題集 · 本站產生' if lang == 'zh' else 'NOT AN ORIGINAL COLLECTION · HUB-GENERATED'
    prefix = ('<div class="brand">DSE MATHS HUB · TOPIC INDEX / 課題索引</div>'
              + '<h1>' + escape(title(topic, lang)) + '</h1><p>' + escape(snapshot) + '</p>'
              + '<div class="notice"><strong>' + provenance_label + '</strong><p>' + NOTICES[lang] + '</p>'
              + '<p class="secondary">' + SHORT_NOTICES[other] + '</p></div>'
              + '<div class="scope"><strong>' + scope_head + '</strong>' + legend + '<p>' + escape(primary_scope) + '</p></div>'
              + '<p class="metric">' + metric + '</p><p class="metric">' + selection + '</p>')
    if plan['yearsWithoutMatchingRows']:
        missing_years = ', '.join(plan['yearsWithoutMatchingRows'])
        year_note = (f'以下年份沒有對應此來源課題分類的真實統計列，故不造列：{missing_years}。這不表示原試卷沒有相關題目。'
                     if lang == 'zh' else f'No matching source-tagged statistics rows for: {missing_years}. No rows are fabricated; this does not establish that the original papers contained no relevant questions.')
        prefix += '<p class="metric">' + escape(year_note) + '</p>'
    if plan['omissions']:
        note = (f'來源參照有 {len(plan["omissions"])} 項未能對應現有末級統計；不補作題目。以下詳列：'
                if lang == 'zh' else f'{len(plan["omissions"])} source references lack matching leaf statistics; no rows were fabricated. Details below:')
        prefix += '<p class="metric">' + note + '</p>'
    fragments = []
    first = True
    for section in ['paper1', 'paper2', 'm2']:
        rows = [r for r in plan['rows'] if r['section'] == section]
        if not rows:
            continue
        first_count = 7 if first else 30
        chunks = [rows[:first_count]] + [rows[i:i+30] for i in range(first_count, len(rows), 30)]
        for index, chunk in enumerate(chunks):
            head = prefix if first else ('<div class="continue">' + escape(topic) + ' · ' + ('索引續頁' if lang == 'zh' else 'Index continued') + '</div>'
                    + '<div class="compact-notice">' + SHORT_NOTICES[lang] + '</div>')
            section_label = {'paper1': 'Paper 1 / 卷一', 'paper2': 'Paper 2 / 卷二', 'm2': 'Module 2 / 單元二'}[section]
            head += '<h2>' + section_label + f' · {len(rows)} rows</h2>'
            if not first:
                head += '<p class="metric">' + (('平均得分率 = 來源 pct，非完全答對率。' if lang == 'zh' else 'Mean mark rate = source pct, not fully-correct rate.') if section != 'paper2' else ('答案 = ans；答對率 = row[row.ans]。' if lang == 'zh' else 'Answer = ans; correct rate = row[row.ans].')) + '</p>'
            tail = ''
            if first:
                tail = '<p class="url">' + escape(topic_url(subject, topic)) + '</p>'
            fragments.append('<section class="page">' + head + table_html(chunk, section, lang) + tail + '</section>')
            first = False
    # Non-empty matching rows are mandatory. Explain any source reference holes
    # in the PDF as well as in machine-readable evidence, on a dedicated page.
    if plan['omissions']:
        head = '<div class="continue">' + ('未匹配參照／資料限制' if lang == 'zh' else 'Unmatched source references / data limitations') + '</div><div class="compact-notice">' + SHORT_NOTICES[lang] + '</div>'
        details = ''.join('<li>' + escape(f"{o['year']} {o['section']} {code(o['canonicalTopic'])} {o['normalizedReference']}: {o['reason']}") + '</li>' for o in plan['omissions'])
        fragments.append('<section class="page">' + head + '<ul>' + details + '</ul></section>')
    html = ('<!doctype html><html lang="' + ('zh-Hant' if lang == 'zh' else 'en') + '"><head><meta charset="utf-8">'
            + '<title>' + escape(title(topic, lang)) + '</title><meta name="author" content="DSE Maths Hub">'
            + '<meta name="description" content="Hub-generated index; not original question text; source snapshot 2026-11-29">'
            + '<meta name="dcterms.created" content="2026-11-29T00:00:00+00:00">'
            + '<style>' + CSS + '</style></head><body>' + ''.join(fragments) + '</body></html>')
    return html, len(fragments)


def verify_pdf(path: Path, plan: dict, expected_pages: int) -> dict:
    if not path.read_bytes().startswith(b'%PDF-'):
        raise RuntimeError(f'Invalid PDF: {path}')
    extracted = subprocess.run(['pdftotext', '-layout', str(path), '-'], capture_output=True, text=True, check=True).stdout
    expected = Counter(row_cells(r) for r in plan['rows'])
    actual = Counter(tuple(line.split()) for line in extracted.splitlines()
                     if re.match(r'^\s*20\d{2}-(?:P1|P2|M2)-Q\d', line))
    if actual != expected:
        raise RuntimeError(f'Extracted PDF/source table mismatch in {path.name}; missing={expected-actual}; extra={actual-expected}')
    first = re.sub(r'\s+', '', extracted.split('\f')[0])
    for required in [title(plan['topic'], plan['language']), NOTICES[plan['language']], plan['scopeZh'] if plan['language'] == 'zh' else plan['scopeEn']]:
        if re.sub(r'\s+', '', required) not in first:
            raise RuntimeError(f'Missing first-page text in {path.name}: {required}')
    if AS_OF not in extracted:
        raise RuntimeError('Missing snapshot date')
    info = subprocess.run(['pdfinfo', str(path)], capture_output=True, text=True, check=True).stdout
    pages = int(re.search(r'^Pages:\s+(\d+)', info, re.M).group(1))
    if pages != expected_pages or '(A4)' not in info:
        raise RuntimeError(f'Unexpected pagination or page size in {path.name}: {pages} vs {expected_pages}')
    fonts = subprocess.run(['pdffonts', str(path)], capture_output=True, text=True, check=True).stdout
    font_lines = [line for line in fonts.splitlines() if 'NotoSansCJKtc' in line or re.search(r'Noto[- ]?Sans[- ]?CJK[- ]?TC', line, re.I)]
    if not font_lines or not all(re.search(r'\byes\s+yes\s+yes\b', line) for line in font_lines):
        raise RuntimeError(f'Noto Sans CJK TC not embedded/subset/Unicode in {path.name}: {fonts}')
    return {'pages': pages, 'allPdfTableRowsVerifiedAgainstSource': True, 'verifiedDataRows': len(plan['rows']),
            'a4': True, 'embeddedFont': 'Noto Sans CJK TC', 'firstPageNoticeAndScopeTextVerified': True,
            'visualInspection': 'Not performed by script; separately inspect representative rendered first pages.'}


def json_dump(value: Any) -> str:
    # Decimal values retain the source precision as strings in evidence only.
    return json.dumps(value, ensure_ascii=False, indent=2, default=lambda x: str(x) if isinstance(x, Decimal) else str(x)) + '\n'


def tests() -> None:
    assert normalize_refs('18(a), (b)') == ['18(a)', '18(b)']
    assert normalize_refs('18(b)(i), (b)(ii)') == ['18(b)(i)', '18(b)(ii)']
    assert normalize_refs('19(b) (c)') == ['19(b)', '19(c)']
    assert normalize_refs('Q4a, 4b') == ['4(a)', '4(b)']
    assert normalize_refs('6(a,b), 14(a-c), 19(c-i,ii)') == ['6(a)', '6(b)', '14(a)', '14(b)', '14(c)', '19(c)(i)', '19(c)(ii)']
    assert normalize_refs('1-3, 10(b-ii)') == ['1', '2', '3', '10(b)(ii)']
    assert matches('4(a)', '4(a)(ii)') and not matches('4(a)', '4(b)')
    assert matches('1', '1(a)') and not matches('1', '10(a)')
    assert [r['q'] for r in leaf_rows([{'q': '1'}, {'q': '1(a)'}, {'q': '1(a)(i)'}, {'q': '1(b)'}, {'q': '10'}])] == ['1(a)(i)', '1(b)', '10']
    assert numeric_text(Decimal('0.0'), True) == '0.0%' and numeric_text(None) == '—'


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--plan-only', action='store_true')
    args = parser.parse_args()
    date.fromisoformat(AS_OF)
    tests()
    paths = [DATA, REVIEW, MANIFEST]
    snapshots = {str(p): {'bytes': len(p.read_bytes()), 'sha256': sha(p.read_bytes())} for p in paths}
    data = json.loads(DATA.read_bytes(), parse_float=Decimal)
    review = json.loads(REVIEW.read_bytes())
    manifest = json.loads(MANIFEST.read_bytes())
    current = {r['id']: r for r in manifest['documents']}
    catalog = canonical_catalog(data)
    targets = defaultdict(dict)
    # Union safeguards against unexplained original382 omissions; current saved
    # records are no longer blocked and are explicitly reported rather than regenerated.
    for origin, rows in [('original382', review), ('currentManifest', manifest['documents'])]:
        for row in rows:
            if row.get('kind') != 'topic' or row.get('status') == 'saved':
                continue
            key = (row['subject'], row.get('language') or row.get('sourceLanguage'), row['topic'])
            targets[key][row['id']] = {'id': row['id'], 'originalTopicSourceUrl': row.get('url'),
                                      'snapshotStatus': row['status'], 'currentStatus': current.get(row['id'], {}).get('status'),
                                      'inputOrigin': origin}
    plans = []
    for (subject, lang, topic), originals in sorted(targets.items()):
        mapping = (COMPULSORY_ALIASES if subject == 'compulsory' else M2_ALIASES).get(topic)
        if not mapping:
            names, zh, en = [], '沒有明確別名對應；不產生空白 PDF。', 'No explicit alias mapping; no empty PDF is created.'
        else:
            names, zh, en = mapping
        canonical, missing = [], []
        for name in names:
            found = catalog.get(subject, {}).get(suffix(name))
            (canonical if found else missing).append(found if found else name)
        canonical.sort(key=lambda k: int(code(k)[1:]))
        rows, refs, omissions = collect_rows(data, subject, canonical)
        blocked = [o for o in originals.values() if o['currentStatus'] != 'saved']
        reason = None
        if not blocked:
            reason = 'Original topic records are now saved in current manifest.'
        elif not canonical or not rows:
            reason = en if not canonical else 'No existing statistics rows match the mapped canonical scopes.'
        plan = {'subject': subject, 'language': lang, 'topic': topic, 'canonicalTopics': canonical,
                'scopeZh': zh, 'scopeEn': en, 'unavailableCanonicalAliases': missing,
                'originalRecords': list(originals.values()), 'blockedOriginalRecordIds': [o['id'] for o in blocked],
                'matchedRows': len(rows), 'rows': rows, 'references': refs, 'omissions': omissions,
                'status': 'skipped' if reason else 'generated', 'skipReason': reason,
                'matchedRowsByYear': dict(sorted(Counter(r['year'] for r in rows).items())),
                'matchedRowsBySection': dict(Counter(r['section'] for r in rows)),
                'yearsWithoutMatchingRows': [y for y in YEARS if not any(r['year'] == y for r in rows)]}
        for r in rows:
            # Independent source lookup before rendering, all question IDs and values.
            matches_source = [x for x in data[r['section']][r['year']] if str(x['q']) == r['q']]
            assert len(matches_source) == 1 and matches_source[0] == r['sourceRow']
            assert r['rate'] == (matches_source[0].get(matches_source[0].get('ans')) if r['section'] == 'paper2' else matches_source[0].get('pct'))
        plans.append(plan)
        print(json.dumps({k: plan[k] for k in ['subject', 'language', 'topic', 'canonicalTopics', 'matchedRows', 'status', 'skipReason']}, ensure_ascii=False), flush=True)
    if args.plan_only:
        return
    OUTPUT.mkdir(parents=True, exist_ok=True)
    font_config = FontConfiguration()
    records = []
    for plan in plans:
        if plan['status'] == 'skipped':
            continue
        identity = '|'.join([plan['subject'], 'TOPIC', 'topicindex', plan['language'], plan['topic'], 'hubTopicIndex'])
        record_id = 'hub-topic-index-' + sha(identity.encode())[:24]
        path = OUTPUT / f"{plan['subject']}-{plan['language']}-{record_id}.pdf"
        html, page_count = document_html(plan)
        HTML(string=html).write_pdf(path, font_config=font_config, pdf_identifier=record_id.encode())
        verification = verify_pdf(path, plan, page_count)
        content = path.read_bytes()
        url = topic_url(plan['subject'], plan['topic'])
        scope = '; '.join(plan['canonicalTopics'])
        record = {'id': record_id, 'subject': plan['subject'], 'year': 'TOPIC', 'kind': 'topicindex',
            'language': plan['language'], 'sourceLanguage': plan['language'], 'sourceClaimedLanguage': plan['language'],
            'topic': plan['topic'], 'label': title(plan['topic'], plan['language']), 'sourceName': 'DSE Maths Hub',
            'status': 'saved', 'generatedReport': True, 'documentVariant': 'hubTopicIndex',
            'path': str(path), 'bytes': len(content), 'sha256': sha(content), 'mime': 'application/pdf',
            'metadata': {'name': path.name}, 'url': url, 'source': url,
            'provenance': f'由 DSE Maths Hub 已同步課題／題目統計產生，讀自 client/src/data/dseData.json，資料快照 {AS_OF}。不是原版 DSE Treasure 課題 PDF，不含原試題集文字，也不宣稱為官方題集。實際課題範圍：{scope}。{plan["scopeZh"]}',
            'provenanceEn': f'Generated from synchronized DSE Maths Hub topic/question statistics in client/src/data/dseData.json; snapshot {AS_OF}. NOT the original DSE Treasure topic PDF or its question text, and not an official question collection. Canonical scope: {scope}. {plan["scopeEn"]}',
            'note': plan['scopeZh'] + ' ' + plan['scopeEn'], 'canonicalTopics': plan['canonicalTopics'],
            'asofdate': AS_OF, 'sourceDataSha256': snapshots[str(DATA)]['sha256'], 'matchedRows': len(plan['rows']),
            'verification': verification}
        records.append(record)
        plan.update({'generatedId': record_id, 'path': str(path), 'sha256': record['sha256'], 'bytes': record['bytes'], 'verification': verification})
        print(f"VERIFIED {path.name}: {len(plan['rows'])} source rows, {verification['pages']} A4 pages", flush=True)
    source_checks = {}
    for p in paths:
        after = sha(p.read_bytes())
        source_checks[str(p)] = {**snapshots[str(p)], 'sha256After': after, 'unchanged': after == snapshots[str(p)]['sha256']}
        if after != snapshots[str(p)]['sha256']:
            raise RuntimeError(f'Read-only input changed during generation: {p}; refusing metadata publication.')
    summary = {'asofdate': AS_OF, 'yearRange': [2012, 2026], 'generatedPdfCount': len(records),
        'uniqueBlockedTopicLabelCount': len(plans), 'generatedBySubject': dict(Counter(r['subject'] for r in records)),
        'coveredBlockedOriginalRecords': sum(len(p['blockedOriginalRecordIds']) for p in plans if p['status'] == 'generated'),
        'skippedLabelCount': sum(p['status'] == 'skipped' for p in plans), 'readOnlyInputChecks': source_checks,
        'canonicalKeysInspected': {subject: list(c.values()) for subject, c in catalog.items()},
        'method': 'Single deterministic offline batch. Explicit aliases resolved against actual canonical keys, not fuzzy matching. Exact leaf subpart references preserved. P1/M2 source pct and P2 source row[row.ans] used unchanged. No original question text, credentials, fabricated questions, or source edits.',
        'referenceGrammar': 'Leading Q, compact Qa, main question ranges, nested parentheses, comma-separated sibling scopes/ranges, inherited-main shorthand and whitespace-separated sibling groups. Unknown syntax raises an error. Precise refs never fall back to whole-parent statistics.',
        'limitations': ['Canonical merged scopes can be broader than the original blocked label; every document and record explicitly states its actual coverage.',
            'No dedicated linear-equation canonical question mappings exist, so basic equation solving is skipped, not forced onto all algebra.',
            'No separate 2D/3D tags exist. 3D typo is normalized conceptually, but its index is transparently the broader trigonometric applications scope, including 2D.',
            'Probability-only label uses the explicit permutations/combinations/more-probability category, not unrelated statistics.',
            'Other is ambiguous and intentionally skipped.',
            'Source topic assignments and any historical overlaps are preserved; no original-paper content was examined to retag questions.',
            'Years without matching mapped rows are explicitly listed per label; no data is imputed.',
            'All PDF tables were parsed and checked. Representative first-page visual review is separate and must be completed by the operator.'],
        'originalRecordToGeneratedIndex': {o: p['generatedId'] for p in plans if p['status'] == 'generated' for o in p['blockedOriginalRecordIds']},
        'labels': plans}
    assert len({r['id'] for r in records}) == len(records)
    assert all(p['rows'] for p in plans if p['status'] == 'generated')
    RECORDS.write_text(json_dump(records), encoding='utf-8')
    SUMMARY.write_text(json_dump(summary), encoding='utf-8')
    print(f'COMPLETE: {len(records)} PDFs; records {RECORDS}; evidence {SUMMARY}', flush=True)


if __name__ == '__main__':
    main()
