import { afterEach, describe, expect, it, vi } from 'vitest';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import UnknownFrequencyExplorer from './UnknownFrequencyExplorer';

const render = (lang: 'zh' | 'en' = 'en') => renderToStaticMarkup(createElement(UnknownFrequencyExplorer, { lang }));
const stored = (data: unknown) => vi.stubGlobal('window', { localStorage: { getItem: () => JSON.stringify(data) } });
const inputs = (html: string) => html.match(/<input\b[^>]*>/g) ?? [];
const labelledInput = (html: string, label: string) => {
  const input = inputs(html).find(tag => tag.includes(`aria-label="${label}"`));
  expect(input, `input ${label}`).toBeDefined();
  return input!;
};
const idInput = (html: string, suffix: string) => {
  const input = inputs(html).find(tag => new RegExp(`id="[^"]*-${suffix}"`).test(tag));
  expect(input, `input ${suffix}`).toBeDefined();
  return input!;
};
const describedIds = (input: string) => (input.match(/aria-describedby="([^"]+)"/)?.[1] ?? '').split(' ').filter(Boolean);
const description = (html: string, id: string) => {
  const escaped = id.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const matches = [...html.matchAll(new RegExp(`<[^>]+\\bid="${escaped}"[^>]*>([^<]*)<`, 'g'))];
  expect(matches, `description ${id} exists exactly once`).toHaveLength(1);
  return matches[0][1];
};
afterEach(() => vi.unstubAllGlobals());

describe('unknown frequency explorer', () => {
  it('renders the user-provided example with all exact candidate variances and completed reasoning', () => {
    const html = render();
    expect(html).toContain('example from your screenshot');
    expect(html).toContain('Column 1 value');
    expect(html).toContain('Column 5 frequency');
    expect(html).toContain('5 / 50 columns');
    expect(html).toContain('Inspect s equals 10');
    expect(html).toContain('Inspect s equals 11');
    expect(html).toContain('Inspect s equals 12');
    expect(html).toContain('4634'); expect(html).toContain('2025');
    expect(html).toContain('1195'); expect(html).toContain('529');
    expect(html).toContain('4926'); expect(html).toContain('2209');
    expect(html).toContain('exceeds 36');
    expect(html).toContain('Position 23');
    expect(html).not.toContain('katex-error');
  });
  it('localizes the sample and control labels in Traditional Chinese', () => {
    const html = render('zh');
    expect(html).toContain('你提供的截圖例子');
    expect(html).toContain('第 1 欄數值');
    expect(html).toContain('第 23 項');
    expect(html).toContain('完整結果');
  });
  it('marks incomplete searches as range-only and shows no stale example results', () => {
    stored({ rows: [{ value: '5', frequency: '9' }, { value: '6', frequency: '13' }, { value: '7', frequency: '2' }, { value: '8', frequency: 's' }, { value: '9', frequency: '11' }], target: '7', bound: '5' });
    const html = render();
    expect(html).toContain('No frequency in this search range matches the target');
    expect(html).toContain('search-range results only');
    expect(html).not.toContain('Inspect s equals 10');
  });
  it('renders Greek symbols safely and explains unbounded solutions', () => {
    stored({ rows: [{ value: '7', frequency: 'α' }], target: '7', bound: '5' });
    const html = render();
    expect(html).toContain('Inspect α equals 1');
    expect(html).toContain('matching frequencies are unbounded');
    expect(html).toContain('\\alpha');
    expect(html).not.toContain('katex-error');
  });
  it('keeps a zero-total trial undefined without invalidating the whole search', () => {
    stored({ rows: [{ value: '7', frequency: 's' }], target: '7', bound: '0' });
    const html = render();
    expect(html).toContain('total frequency 0');
    expect(html).toContain('No frequency in this search range matches the target');
    expect(html).toContain('unbounded');
  });
  it('reports bad input and excessive bound without displaying stale calculations', () => {
    stored({ rows: [{ value: 'not-a-number', frequency: 's' }], target: '7', bound: '60' });
    let html = render();
    expect(html).toContain('valid finite decimal value');
    expect(html).not.toContain('Follow the reasoning');
    stored({ rows: [{ value: '3', frequency: '999' }, { value: '7', frequency: 's' }], target: '7', bound: '60' });
    html = render();
    expect(html).toContain('plus known frequencies 999 exceeds 1,000');
    expect(html).toContain('largest permitted bound is currently 1');
  });
  it.each(['en', 'zh'] as const)('links an invalid value to its own visible column-specific message in %s', lang => {
    stored({ rows: [{ value: '5', frequency: '2' }, { value: '1/0', frequency: 's' }], target: '7', bound: '2' });
    const html = render(lang);
    const bad = labelledInput(html, lang === 'en' ? 'Column 2 value' : '第 2 欄數值');
    const good = labelledInput(html, lang === 'en' ? 'Column 1 value' : '第 1 欄數值');
    expect(bad).toContain('aria-invalid="true"');
    expect(good).not.toContain('aria-invalid');
    const ids = describedIds(bad);
    expect(ids).toHaveLength(1);
    const text = description(html, ids[0]);
    expect(text).toContain(lang === 'en' ? 'Column 2 value' : '第 2 欄的數值');
    expect(text).toContain('1/0');
    expect(html).not.toContain('Follow the reasoning');
    expect(html).not.toContain('一步一步看');
  });
  it.each(['en', 'zh'] as const)('identifies every multiple unknown frequency and associates distinct messages in %s', lang => {
    stored({ rows: [{ value: '1', frequency: 's' }, { value: '2', frequency: '4' }, { value: '3', frequency: 's' }, { value: '4', frequency: 'α' }], target: '2', bound: '2' });
    const html = render(lang);
    const ownIds: string[] = [];
    const groupIds: string[] = [];
    for (const n of [1, 3, 4]) {
      const input = labelledInput(html, lang === 'en' ? `Column ${n} frequency` : `第 ${n} 欄頻數`);
      expect(input).toContain('aria-invalid="true"');
      const ids = describedIds(input);
      expect(ids).toHaveLength(2);
      ownIds.push(ids[0]); groupIds.push(ids[1]);
      expect(description(html, ids[0])).toContain(lang === 'en' ? `Column ${n} frequency` : `第 ${n} 欄的頻數`);
    }
    expect(new Set(ownIds).size).toBe(3);
    expect(new Set(groupIds).size).toBe(1);
    expect(description(html, groupIds[0])).toContain('1, 3, 4');
    expect(labelledInput(html, lang === 'en' ? 'Column 2 frequency' : '第 2 欄頻數')).not.toContain('aria-invalid');
    expect(html).not.toContain('Follow the reasoning');
    expect(html).not.toContain('一步一步看');
  });
  it.each(['en', 'zh'] as const)('explains where to enter a missing unknown without marking valid numbers invalid in %s', lang => {
    stored({ rows: [{ value: '1', frequency: '3' }, { value: '2', frequency: '4' }], target: '2', bound: '0' });
    const html = render(lang);
    for (const n of [1, 2]) {
      const input = labelledInput(html, lang === 'en' ? `Column ${n} frequency` : `第 ${n} 欄頻數`);
      expect(input).not.toContain('aria-invalid');
      const [id] = describedIds(input);
      expect(description(html, id)).toContain(lang === 'en' ? 'frequency row above' : '上方頻數列');
    }
  });
  it.each(['en', 'zh'] as const)('links all invalid frequency cells, target and bound to specific messages in %s', lang => {
    stored({ rows: [{ value: '1', frequency: '-1' }, { value: '2', frequency: '1.0' }, { value: '3', frequency: 's' }], target: '1/0', bound: '-2' });
    const html = render(lang);
    for (const n of [1, 2]) {
      const input = labelledInput(html, lang === 'en' ? `Column ${n} frequency` : `第 ${n} 欄頻數`);
      expect(input).toContain('aria-invalid="true"');
      const [id] = describedIds(input);
      expect(description(html, id)).toContain(lang === 'en' ? `Column ${n} frequency` : `第 ${n} 欄的頻數`);
      expect(description(html, id)).toContain(n === 1 ? '-1' : '1.0');
    }
    for (const field of ['target', 'bound']) {
      const input = idInput(html, field);
      expect(input).toContain('aria-invalid="true"');
      const ids = describedIds(input);
      const texts = ids.map(id => description(html, id)).join(' ');
      expect(texts).toContain(field === 'target' ? '1/0' : '-2');
      expect(texts).toContain(field === 'target' ? (lang === 'en' ? 'Target median' : '目標中位數') : (lang === 'en' ? 'Search bound' : '搜尋上限'));
    }
  });
  it('associates an excessive known total with its contributors and an excessive bound with the bound field', () => {
    stored({ rows: [{ value: '1', frequency: '600' }, { value: '2', frequency: '401' }, { value: '3', frequency: '0' }, { value: '4', frequency: 's' }], target: '1', bound: '0' });
    let html = render();
    for (const n of [1, 2]) {
      const input = labelledInput(html, `Column ${n} frequency`);
      expect(input).toContain('aria-invalid="true"');
      expect(description(html, describedIds(input)[0])).toContain('columns 1, 2');
      expect(description(html, describedIds(input)[0])).toContain('total 1,001');
    }
    expect(labelledInput(html, 'Column 3 frequency')).not.toContain('aria-invalid');
    expect(idInput(html, 'bound')).not.toContain('aria-invalid');
    stored({ rows: [{ value: '1', frequency: '999' }, { value: '2', frequency: 's' }], target: '2', bound: '2' });
    html = render();
    const bound = idInput(html, 'bound');
    expect(bound).toContain('aria-invalid="true"');
    expect(describedIds(bound).map(id => description(html, id)).join(' ')).toContain('set the bound to 1 or less');
    expect(html).not.toContain('Follow the reasoning');
  });
  it('reports an individually oversized known frequency and enforces the model symbol rules', () => {
    stored({ rows: [{ value: '1', frequency: '1001' }, { value: '2', frequency: 'Γ' }, { value: '3', frequency: 'ss' }, { value: '4', frequency: 's' }], target: '1', bound: '0' });
    const html = render();
    for (const n of [1, 2, 3]) {
      const input = labelledInput(html, `Column ${n} frequency`);
      expect(input).toContain('aria-invalid="true"');
      expect(description(html, describedIds(input)[0])).toContain(`Column ${n} frequency`);
    }
    expect(description(html, describedIds(labelledInput(html, 'Column 1 frequency'))[0])).toContain('exceeds 1,000');
    expect(labelledInput(html, 'Column 4 frequency')).not.toContain('aria-invalid');
  });
  it('accepts model-valid scientific decimals, Greek letters and padded signed integer counts and bounds', () => {
    const rows = Array.from({ length: 50 }, (_, i) => ({ value: i === 0 ? ' -.5e+1 ' : '1.', frequency: i === 0 ? ' ϑ ' : ' +0000 ' }));
    stored({ rows, target: ' -5e0 ', bound: '+000000000001' });
    const html = render();
    expect(html).toContain('50 / 50 columns');
    expect(html).toContain('Inspect ϑ equals 1');
    expect(html).not.toContain('aria-invalid="true"');
    expect(html).not.toContain('uf-error-list');
  });
  it('accepts long zero padding and scientific integer bounds without accepting rounded fractions', () => {
    for (const bound of ['0'.repeat(250), '1.00e+0', '0e' + '9'.repeat(210)]) {
      stored({ rows: [{ value: ' '.repeat(250) + '1', frequency: 's' }, { value: '2', frequency: '+' + '0'.repeat(250) }], target: '1', bound });
      const html = render();
      expect(idInput(html, 'bound'), bound).not.toContain('aria-invalid');
      expect(html).not.toContain('uf-error-list');
    }
    for (const bound of ['0.5', '1e-3', '1.00000000000000000001', '1e201']) {
      stored({ rows: [{ value: '1', frequency: 's' }], target: '1', bound });
      const html = render();
      const input = idInput(html, 'bound');
      expect(input, bound).toContain('aria-invalid="true"');
      expect(describedIds(input).map(id => description(html, id)).join(' ')).toContain(bound);
    }
  });
  it('escapes untrusted attempted input in visible errors rather than interpreting it as HTML or TeX', () => {
    stored({ rows: [{ value: '<script>alert(1)</script>', frequency: 's' }], target: '<img src=x onerror=1>', bound: '0' });
    const html = render();
    const valueText = description(html, describedIds(labelledInput(html, 'Column 1 value'))[0]);
    const targetText = description(html, describedIds(idInput(html, 'target'))[0]);
    expect(valueText).toContain('&lt;script&gt;alert(1)&lt;/script&gt;');
    expect(targetText).toContain('&lt;img src=x onerror=1&gt;');
    expect(html).not.toContain('<script>');
    expect(html).not.toContain('<img src=x');
    expect(html).not.toContain('katex-error');
  });
  it('falls back to the example when storage cannot be read', () => {
    vi.stubGlobal('window', { localStorage: { getItem: () => { throw new Error('unavailable'); } } });
    expect(render()).toContain('Inspect s equals 10');
  });
});
