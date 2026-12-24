import { describe, expect, it } from 'vitest';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import DataRepresentation, { type DataRepresentationProps } from './DataRepresentation';
import { MAX_DATASET_SIZE, parseDataset, type DatasetKind } from './math';
import type { Language } from './topics';

function render(kind: DatasetKind, text: string, lang: Language = 'en'): string {
  let data: DataRepresentationProps['data'];
  try { data = parseDataset(kind, text); } catch { data = null; }
  return renderToStaticMarkup(React.createElement(DataRepresentation, { lang, kind, text, data }));
}
function rows(html: string): string[] {
  const body = html.match(/<tbody>([\s\S]*?)<\/tbody>/)?.[1] ?? '';
  return body.match(/<tr>[\s\S]*?<\/tr>/g) ?? [];
}
function plainIntegerRow(row: string): [string, string] {
  const cells = [...row.matchAll(/<(?:th|td)(?: [^>]*)?>([\s\S]*?)<\/(?:th|td)>/g)]
    .map(match => match[1].replace(/<[^>]*>/g, '').trim());
  return [cells[0], cells[1]];
}

describe('DataRepresentation', () => {
  it('shows every raw observation in input order, including repeats and exact decimals', () => {
    const html = render('raw', '9, -1; .5 9 0.10\n1e-3');
    const entries = rows(html);
    expect(entries).toHaveLength(6);
    expect(entries.map(row => row.match(/<th scope="row">(\d+)<\/th>/)?.[1])).toEqual(['1', '2', '3', '4', '5', '6']);
    expect(plainIntegerRow(entries[0])).toEqual(['1', '9']);
    expect(plainIntegerRow(entries[1])).toEqual(['2', '-1']);
    expect(entries[2]).toContain('>0.5</span>');
    expect(plainIntegerRow(entries[3])).toEqual(['4', '9']);
    expect(entries[4]).toContain('>0.1</span>');
    expect(entries[5]).toContain('>1e-3</span>');
    expect(html).toContain('input order');
    expect(html).toContain('not sorted ranks');
    expect(html).toContain('<th scope="row">Total observations</th><td>6</td>');
    expect(html).toContain('<caption>Ungrouped observations</caption>');
    expect(html).toContain('<th scope="col">Input position</th>');
  });

  it('uses parser-combined, value-sorted frequency rows and preserves zeros and total', () => {
    const html = render('frequency', '3,2; -1,3; 3.0,1; 0,0; 2,1; .5,2; 0.50,0');
    const entries = rows(html);
    expect(entries).toHaveLength(5);
    expect(plainIntegerRow(entries[0])).toEqual(['-1', '3']);
    expect(plainIntegerRow(entries[1])).toEqual(['0', '0']);
    expect(entries[2]).toContain('>0.5</span>');
    expect(entries[2]).toMatch(/<td>2<\/td>/);
    expect(plainIntegerRow(entries[3])).toEqual(['2', '1']);
    expect(plainIntegerRow(entries[4])).toEqual(['3', '3']);
    expect(html).toContain('Repeated values are combined and their frequencies added');
    expect(html).toContain('Rows are ordered by value');
    expect(html).toContain('zero-frequency rows are retained');
    expect(html).toContain('<th scope="row">Total frequency</th><td>9</td>');
    expect(html).not.toContain('%');
  });

  it('shows exact half-open intervals sorted by lower bound, without invented observations', () => {
    const html = render('interval', '2,3,2; -.5,0,1; 0,2,0');
    const entries = rows(html);
    expect(entries).toHaveLength(3);
    expect(entries[0]).toContain('>-0.5</span>');
    expect(entries[0]).toContain('[<span');
    expect(entries[0]).toContain('>0</span>)');
    expect(entries[0]).toMatch(/<td>1<\/td>/);
    expect(entries[1]).toContain('>0</span><span>, </span><span class="dr-integer">2</span>)');
    expect(entries[1]).toMatch(/<td>0<\/td>/);
    expect(entries[2]).toContain('>2</span><span>, </span><span class="dr-integer">3</span>)');
    expect(html).toContain('ordered by lower bound');
    expect(html).toContain('includes its lower bound and excludes its upper bound');
    expect(html).toContain('do not reveal individual observations');
    expect(html).toContain('<th scope="row">Total frequency</th><td>3</td>');
    expect(html).not.toContain('midpoint');
    expect(html).not.toContain('%');
  });

  it('withholds old content for empty, partial and invalid inputs in both languages', () => {
    for (const lang of ['en', 'zh'] as const) {
      for (const kind of ['raw', 'frequency', 'interval'] as const) {
        const empty = render(kind, '', lang);
        const invalid = render(kind, kind === 'raw' ? '4 bad' : kind === 'frequency' ? '4,' : '0,2,', lang);
        expect(empty).not.toContain('<table');
        expect(invalid).not.toContain('<table');
        expect(empty).toContain(lang === 'zh' ? '輸入有效數據後' : 'Enter valid data');
        expect(invalid).toContain(lang === 'zh' ? '請檢查上方輸入' : 'Check the input above');
        expect(invalid).not.toContain('aria-live');
        expect(invalid).not.toContain('role="alert"');
      }
    }
    const stale = parseDataset('frequency', '100,2');
    const mismatched = renderToStaticMarkup(React.createElement(DataRepresentation, { lang: 'en', kind: 'raw', text: '5', data: stale }));
    expect(mismatched).not.toContain('<table');
    const badRawText = renderToStaticMarkup(React.createElement(DataRepresentation, { lang: 'en', kind: 'raw', text: '5 nope', data: parseDataset('raw', '5 6') }));
    expect(badRawText).not.toContain('<table');
  });

  it('updates with new props after valid, invalid, cleared and valid-again input', () => {
    const first = render('frequency', '9,2;2,1');
    expect(rows(first).map(plainIntegerRow)).toEqual([['2', '1'], ['9', '2']]);
    expect(first).toContain('<th scope="row">Total frequency</th><td>3</td>');
    const invalid = render('frequency', '9,2;2,');
    const empty = render('frequency', '');
    expect(invalid).not.toContain('<table');
    expect(empty).not.toContain('<table');
    expect(invalid).not.toContain('Total frequency');
    expect(empty).not.toContain('Total frequency');
    const corrected = render('frequency', '4,2;4.0,3;1,0');
    expect(rows(corrected).map(plainIntegerRow)).toEqual([['1', '0'], ['4', '5']]);
    expect(corrected).toContain('<th scope="row">Total frequency</th><td>5</td>');
    expect(corrected).not.toContain('<td>9</td>');

    const rawFirst = render('raw', '8 3 8');
    expect(rows(rawFirst).map(plainIntegerRow)).toEqual([['1', '8'], ['2', '3'], ['3', '8']]);
    expect(render('raw', '8 3 bad')).not.toContain('<table');
    expect(render('raw', '')).not.toContain('<table');
    expect(rows(render('raw', '3 8')).map(plainIntegerRow)).toEqual([['1', '3'], ['2', '8']]);

    expect(render('interval', '0,2,4;2,3,')).not.toContain('<table');
    const groups = render('interval', '2,3,1;0,2,4');
    expect(rows(groups)).toHaveLength(2);
    expect(groups).toContain('<th scope="row">Total frequency</th><td>5</td>');
  });

  it('clearly labels all three Chinese tables and uses semantic, keyboard-scrollable tables', () => {
    const cases: [DatasetKind, string, string, string][] = [
      ['raw', '2 1 2', '不分組數列', '依原始輸入次序'],
      ['frequency', '2,1;1,0;2,2', '頻數表', '相同數值的輸入列會合併'],
      ['interval', '1,2,1;0,1,0', '組距表', '每組包含下界，不包含上界'],
    ];
    for (const [kind, text, caption, note] of cases) {
      const html = render(kind, text, 'zh');
      expect(html).toContain('原始輸入一覽');
      expect(html).toContain(`<caption>${caption}</caption>`);
      expect(html).toContain(note);
      expect(html).toContain('scope="col"');
      expect(html).toContain('scope="row"');
      expect(html).toContain('role="region"');
      expect(html).toContain('tabindex="0"');
      expect(html).toContain('可捲動查看全部項目');
      expect(html).not.toContain('aria-live');
    }
    expect(render('interval', '0,1,1', 'zh')).toContain('不能提供組內個別實際數值');
  });

  it('renders all 1,000 observations and all 1,000 zero-inclusive rows without truncation', () => {
    const raw = render('raw', Array.from({ length: MAX_DATASET_SIZE }, (_, i) => String(MAX_DATASET_SIZE - i)).join(' '));
    expect(rows(raw)).toHaveLength(MAX_DATASET_SIZE);
    expect(plainIntegerRow(rows(raw)[0])).toEqual(['1', '1000']);
    expect(plainIntegerRow(rows(raw)[999])).toEqual(['1000', '1']);
    const frequency = render('frequency', Array.from({ length: MAX_DATASET_SIZE }, (_, i) => `${i},${i === 0 ? 1 : 0}`).join(';'));
    expect(rows(frequency)).toHaveLength(MAX_DATASET_SIZE);
    expect(plainIntegerRow(rows(frequency)[999])).toEqual(['999', '0']);
    const intervals = render('interval', Array.from({ length: MAX_DATASET_SIZE }, (_, i) => `${i},${i + 1},${i === 0 ? 1 : 0}`).join(';'));
    expect(rows(intervals)).toHaveLength(MAX_DATASET_SIZE);
    expect(rows(intervals)[999]).toMatch(/<td>0<\/td>/);
  });

  it('accepts precise decimals, scientific notation, and slash-form fractions while rejecting zero denominators', () => {
    expect(render('raw', '1/3')).toContain('\\frac{1}{3}');
    expect(render('frequency', '1/2,1')).toContain('>0.5</span>');
    expect(render('interval', '0,1/2,1')).toContain('>0.5</span>');
    for (const [kind, text] of [['raw', '1/0'], ['frequency', '1/0,1'], ['interval', '0,1/0,1']] as const) {
      expect(() => parseDataset(kind, text)).toThrow();
      expect(render(kind, text)).not.toContain('<table');
      expect(render(kind, text)).toContain('Check the input above');
    }
    expect(render('raw', '0.125')).toContain('>0.125</span>');
    expect(render('frequency', '1e-1,1')).toContain('>0.1</span>');
    expect(render('interval', '-.25,.5,1')).toContain('>-0.25</span>');
    expect(render('interval', '-.25,.5,1')).toContain('>0.5</span>');
  });

  it('renders many distinct exact decimals without a heavy KaTeX tree per value', () => {
    const html = render('raw', Array.from({ length: MAX_DATASET_SIZE }, (_, i) => `${i + 1}e-5`).join(' '));
    expect(rows(html)).toHaveLength(MAX_DATASET_SIZE);
    expect(html).not.toContain('class="katex');
    expect(html.length).toBeLessThan(150000);
  });

  it('uses compact exact notation for extreme decimals without rounding significant digits', () => {
    const html = render('raw', '1e-200 -1e200 1.000000000000000001 123456789012345678901234567890');
    const entries = rows(html);
    expect(entries[0]).toContain('>1e-200</span>');
    expect(entries[1]).toContain('>-1e200</span>');
    expect(entries[2]).toContain('>1.000000000000000001</span>');
    // No significant digits may be dropped merely to shorten a number.
    expect(entries[3]).toContain('>123456789012345678901234567890</span>');
    expect(html).toContain('Values are exact');
    const freq = render('frequency', '1e-200,2;1e200,1');
    expect(freq).toContain('>1e-200</span>');
    expect(freq).toContain('>1e200</span>');
    const interval = render('interval', '-1e-200,1e-200,1');
    expect(interval).toContain('>-1e-200</span>');
    expect(interval).toContain('>1e-200</span>');
  });
});
