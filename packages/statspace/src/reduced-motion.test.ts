import { afterEach, describe, expect, it, vi } from 'vitest';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import App, { persist } from './App';
import Charts from './Charts';
import ExamReference from './ExamReference';
import { prefersReducedMotion } from './useReducedMotion';

const explanation = 'Autoplay is disabled because reduced motion is preferred; manual steps remain available.';
const zhExplanation = '已依減少動態效果設定停用自動播放；仍可手動逐步瀏覽。';

function browser(reduced: boolean, lang: 'en' | 'zh' = 'en', hash = '#median') {
  vi.stubGlobal('localStorage', {
    getItem: (key: string) => key === 'statspace-lang' ? JSON.stringify(lang) : null,
    setItem: () => {},
  });
  vi.stubGlobal('window', { location: { hash }, matchMedia: () => ({ matches: reduced }) });
}

function app(hash: string, lang: 'en' | 'zh' = 'en') {
  browser(true, lang, hash);
  return renderToStaticMarkup(React.createElement(App));
}

const chartProps = {
  lang: 'en' as const, kind: 'raw' as const, values: [1, 2, 3], intervals: [],
  summary: { min: 1, q1: 1, median: 2, q3: 3, max: 3 },
};

afterEach(() => vi.unstubAllGlobals());

describe('unavailable persistence', () => {
  it('serializes successful writes and tolerates quota, security and missing storage', () => {
    const setItem = vi.fn();
    vi.stubGlobal('localStorage', { setItem });
    persist('example', { flag: true });
    expect(setItem).toHaveBeenCalledWith('example', '{"flag":true}');
    for (const name of ['SecurityError', 'QuotaExceededError']) {
      vi.stubGlobal('localStorage', { setItem: () => { throw new DOMException('blocked', name); } });
      expect(() => persist('example', 'value')).not.toThrow();
    }
    vi.stubGlobal('localStorage', undefined);
    expect(() => persist('example', 'value')).not.toThrow();
    const cyclic: { self?: unknown } = {};
    cyclic.self = cyclic;
    expect(() => persist('example', cyclic)).not.toThrow();
  });

  it('renders the app safely without window or localStorage during SSR', () => {
    vi.stubGlobal('window', undefined);
    vi.stubGlobal('localStorage', undefined);
    expect(prefersReducedMotion()).toBe(false);
    expect(() => renderToStaticMarkup(React.createElement(App))).not.toThrow();
  });
});

describe('initial reduced-motion preference', () => {
  it('disables the position player while retaining manual controls and translated explanation', () => {
    const english = app('#median');
    expect(english).toMatch(/class="primary-btn" disabled="" title="Reduced motion/);
    expect(english).toContain(explanation);
    expect(english).toMatch(/class="secondary-btn"><svg[^>]*>[\s\S]*?Next<\/button>/);
    expect(english).toContain('Reset animation');
    const chinese = app('#median', 'zh');
    expect(chinese).toContain(zhExplanation);
    expect(chinese).toContain('下一步');
  });

  it('disables each chart and exam autoplay button with a visible explanation', () => {
    browser(true);
    const chart = renderToStaticMarkup(React.createElement(Charts, chartProps));
    expect(chart).toMatch(/class="sc-control sc-control-primary" type="button" disabled=""/);
    expect(chart).toContain(explanation);
    expect(chart).toContain('Next');
    expect(chart).toContain('Reset');
    const exam = renderToStaticMarkup(React.createElement(ExamReference, { lang: 'en', topic: 'median', onLoadExample: () => {} }));
    expect(exam).toMatch(/class="er-play" disabled=""/);
    expect(exam).toContain(explanation);
    expect(exam).toContain('Next');
    expect(exam).toContain('Reset');
    const chineseChart = renderToStaticMarkup(React.createElement(Charts, { ...chartProps, lang: 'zh' }));
    const chineseExam = renderToStaticMarkup(React.createElement(ExamReference, { lang: 'zh', topic: 'median', onLoadExample: () => {} }));
    expect(chineseChart).toContain(zhExplanation);
    expect(chineseExam).toContain(zhExplanation);
  });

  it('also disables the IQR and derivation players on their first render', () => {
    const html = app('#iqr');
    expect(html).toMatch(/class="iqr-primary" disabled=""/);
    expect(html).toContain(explanation);
    expect(html).toMatch(/class="primary-btn" disabled="" title="Reduced motion/);
    expect(html).toContain('Autoplay is disabled to respect reduced motion');
    const chinese = app('#iqr', 'zh');
    expect(chinese).toContain(zhExplanation);
    expect(chinese).toContain('已依照減少動態效果設定關閉自動播放');
  });

  it('works without matchMedia, leaving autoplay available', () => {
    vi.stubGlobal('window', {});
    expect(prefersReducedMotion()).toBe(false);
    const html = renderToStaticMarkup(React.createElement(Charts, chartProps));
    expect(html).not.toMatch(/class="sc-control sc-control-primary" type="button" disabled/);
    expect(html).not.toContain(explanation);
  });
});
