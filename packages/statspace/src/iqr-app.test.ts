import { afterEach, describe, expect, it, vi } from 'vitest';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import App from './App';
import type { DatasetKind } from './math';

function renderApp(kind: DatasetKind, text: string, lang: 'zh' | 'en' = 'zh', hash = '#iqr') {
  const values: Record<string, string> = {
    'statspace-lang': JSON.stringify(lang),
    'statspace-kind': JSON.stringify(kind),
    'statspace-inputs': JSON.stringify({ [kind]: text }),
  };
  vi.stubGlobal('localStorage', { getItem: (key: string) => values[key] ?? null, setItem: () => {} });
  vi.stubGlobal('window', {
    location: { hash },
    matchMedia: () => ({ matches: false, addEventListener: () => {}, removeEventListener: () => {} }),
  });
  return renderToStaticMarkup(React.createElement(App));
}

afterEach(() => vi.unstubAllGlobals());

describe('IQR page integration', () => {
  it('renders the visual IQR walkthrough and the detailed player for raw data', () => {
    const html = renderApp('raw', '5 1 3 2 4');
    expect(html).toContain('四分位距位置動畫');
    expect(html).toContain('先 Q2，再 Q1、Q3，最後相減');
    expect(html).toContain('原輸入次序（不是排序位置）');
    expect(html).toContain('逐步推導播放器');
    expect(html).toContain('v2.0');
  });

  it('renders frequency and interval data with the appropriate table and estimate wording', () => {
    const frequency = renderApp('frequency', '1,2;2,0;3,1', 'en');
    expect(frequency).toContain('Interquartile range position animation');
    expect(frequency).toContain('Values ordered with frequency and cumulative frequency');
    expect(frequency).not.toContain('All grouped results are estimates');
    const grouped = renderApp('interval', '0,10,2;10,20,3', 'en');
    expect(grouped).toContain('Classes ordered by boundary and cumulative frequency');
    expect(grouped).toContain('All grouped results are estimates');
    expect(grouped).toContain('intervals use p × n interpolation');
  });

  it('does not show a stale IQR walkthrough for invalid data or on another topic', () => {
    const invalid = renderApp('raw', '1 bad 3', 'en');
    expect(invalid).not.toContain('Interquartile range position animation');
    expect(invalid).toContain('Enter valid data in the workspace to begin.');
    const median = renderApp('raw', '1 2 3', 'en', '#median');
    expect(median).not.toContain('Interquartile range position animation');
    expect(median).toContain('See the position, step by step');
  });

  it('opens the unknown-frequency explorer even when the separate workspace data is invalid', () => {
    const html = renderApp('raw', 'not valid', 'zh', '#unknownFrequency');
    expect(html).toContain('未知頻數極值');
    expect(html).toContain('type="range"');
    expect(html).toContain('value="s"');
    expect(html).not.toContain('請先在數據工作區輸入有效資料。');
    expect(html).not.toContain('id="data-input"');
  });

  it('renders the Combined-Group Mean & SD lab and clean linear transform without hiding answers behind ?', () => {
    const combined = renderApp('raw', '1 2 3', 'zh', '#combined');
    expect(combined).toContain('合併組平均數與標準差');
    expect(combined).toContain('71');
    expect(combined).toContain('8.764');
    expect(combined).toContain('katex-display');

    const transform = renderApp('raw', '1 2 3 4 5', 'zh', '#spreadTransform');
    expect(transform).toContain('y=2x-5');
    expect(transform).not.toContain('(2)x+(-5)');
    expect(transform).toContain('直覺提示');

    const iqrHtml = renderApp('raw', '1 2 3 4 5', 'zh', '#iqr');
    expect(iqrHtml).not.toContain('<strong>?</strong>');
    const medHtml = renderApp('raw', '1 2 3 4 5', 'zh', '#median');
    expect(medHtml).not.toContain('<div class="result-value">?</div>');
  });
});
