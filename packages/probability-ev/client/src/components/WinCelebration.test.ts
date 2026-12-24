import { afterEach, describe, expect, it, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import * as React from 'react';
import type { DrawRecord } from '../lib/live-draw';

// Exercise the returned React tree and callbacks without a browser or DOM.
vi.mock('react', async importOriginal => {
  const original = await importOriginal<typeof import('react')>();
  return { ...original, useRef: (value: unknown) => ({ current: value }) };
});

import WinCelebration from './WinCelebration';

type Element = { type?: unknown; props?: Record<string, any> };
const snapshot: DrawRecord = {
  id: 1,
  draw: { main: [1, 3, 5, 7, 9, 11], bonus: 12 },
  bet: { kind: 'single', numbers: [1, 3, 5, 7, 9, 11], stake: 10 },
  hits: { 1: 1, 2: 0, 3: 0, 4: 0, 5: 0, 6: 2, 7: 0 },
  cost: 10,
  payout: 0,
  net: -10,
};

function render(record = snapshot, lang: 'zh' | 'en' = 'zh', reducedMotion = false) {
  vi.stubGlobal('React', React);
  const onOpenChange = vi.fn();
  const tree = WinCelebration({ open: true, onOpenChange, lang, record, reducedMotion }) as Element;
  return { tree, onOpenChange };
}
function nodes(input: any): Element[] {
  if (Array.isArray(input)) return input.flatMap(nodes);
  if (!input || typeof input !== 'object' || !input.props) return [];
  return [input, ...nodes(input.props.children)];
}
function text(input: any): string {
  if (Array.isArray(input)) return input.map(text).join('');
  if (typeof input === 'string' || typeof input === 'number') return String(input);
  return input && typeof input === 'object' ? text(input.props?.children) : '';
}
function byClass(tree: Element, className: string): Element {
  const node = nodes(tree).find(item => item.props?.className?.split(' ').includes(className));
  if (!node) throw new Error(`Missing ${className}`);
  return node;
}
afterEach(() => vi.unstubAllGlobals());

describe('win celebration', () => {
  it('shows a zero-payout win and the full tier snapshot, without changing the record', () => {
    const before = structuredClone(snapshot);
    const { tree, onOpenChange } = render();
    expect(tree.props?.open).toBe(true);
    expect(tree.props?.onOpenChange).toBe(onOpenChange);
    expect(text(byClass(tree, 'wc-count-card'))).toContain('3 注');
    expect(text(byClass(tree, 'wc-money'))).toContain('HK$0.00');
    expect(text(byClass(tree, 'wc-money'))).toContain('−HK$10.00');
    expect(nodes(byClass(tree, 'wc-tiers')).filter(node => node.type === 'dt').map(text)).toEqual(['頭獎', '二獎', '三獎', '四獎', '五獎', '六獎', '七獎']);
    expect(nodes(byClass(tree, 'wc-tiers')).filter(node => node.type === 'dd').map(text)).toEqual(['1', '0', '0', '0', '0', '2', '0']);
    expect(snapshot).toEqual(before);
  });

  it('shows all seven balls in draw order, with standard colours and a distinct bonus', () => {
    const { tree } = render();
    const items = nodes(byClass(tree, 'wc-balls')).filter(node => node.type === 'li');
    expect(items).toHaveLength(7);
    expect(items.map(item => text(byClass(item, 'wc-sr-only')))).toEqual(['正選 1: 1', '正選 2: 3', '正選 3: 5', '正選 4: 7', '正選 5: 9', '正選 6: 11', '特別號: 12']);
    const ballClasses = items.map(item => nodes(item).find(node => node.props?.className?.startsWith('wc-ball wc-ball-'))?.props?.className);
    expect(ballClasses).toEqual(['wc-ball wc-ball-red', 'wc-ball wc-ball-blue', 'wc-ball wc-ball-green', 'wc-ball wc-ball-red', 'wc-ball wc-ball-blue', 'wc-ball wc-ball-green', 'wc-ball wc-ball-red wc-ball-bonus']);
  });

  it('localizes simulation labels and retains fractional amounts without rounding to cents', () => {
    const record = { ...snapshot, payout: 1234.3333333333333, net: 0.000000000000000000001 };
    const { tree } = render(record, 'en', true);
    const allText = text(tree);
    expect(allText).toContain('Simulated winning entries');
    expect(allText).toContain('Simulated draw numbers');
    expect(allText).toContain('Simulated total payout');
    expect(allText).toContain('HK$1,234.3333333333333');
    expect(allText).toContain('+HK$0.000000000000000000001');
    expect(byClass(tree, 'wc-dialog').props?.className).toContain('wc-reduced');
  });

  it('does not invent zero counts or amounts for missing snapshot data', () => {
    const { tree } = render({ ...snapshot, hits: null, payout: null, net: null });
    expect(text(byClass(tree, 'wc-count-card'))).toContain('—');
    expect(nodes(byClass(tree, 'wc-tiers')).filter(node => node.type === 'dd').map(text)).toEqual(Array(7).fill('—'));
    expect(nodes(byClass(tree, 'wc-money')).filter(node => node.type === 'dd').map(text)).toEqual(['—', '—']);
  });

  it('remembers the prior focus for closing and provides localized close actions', () => {
    class FocusTarget {
      isConnected = true;
      matches = vi.fn(() => false);
      focus = vi.fn();
    }
    const previous = new FocusTarget();
    vi.stubGlobal('HTMLElement', FocusTarget);
    vi.stubGlobal('document', { activeElement: previous });
    const { tree } = render(snapshot, 'en');
    const dialog = byClass(tree, 'wc-dialog');
    dialog.props?.onOpenAutoFocus();
    const event = { preventDefault: vi.fn() };
    dialog.props?.onCloseAutoFocus(event);
    expect(event.preventDefault).toHaveBeenCalledOnce();
    expect(previous.focus).toHaveBeenCalledOnce();
    expect(byClass(tree, 'wc-close').props?.['aria-label']).toBe('Close celebration');
    expect(text(byClass(tree, 'wc-action'))).toContain('View detailed results');
  });

  it('returns focus to the draw button if the original focused control was removed', () => {
    class FocusTarget {
      isConnected = false;
      matches = vi.fn(() => false);
      focus = vi.fn();
    }
    const previous = new FocusTarget();
    const fallback = { focus: vi.fn() };
    vi.stubGlobal('HTMLElement', FocusTarget);
    vi.stubGlobal('document', { activeElement: previous, body: {}, querySelector: vi.fn(() => fallback) });
    const { tree } = render();
    const dialog = byClass(tree, 'wc-dialog');
    dialog.props?.onOpenAutoFocus();
    const event = { preventDefault: vi.fn() };
    dialog.props?.onCloseAutoFocus(event);
    expect(event.preventDefault).toHaveBeenCalledOnce();
    expect(fallback.focus).toHaveBeenCalledOnce();
    expect(previous.focus).not.toHaveBeenCalled();
  });

  it('disables all celebration animations for both motion preferences', () => {
    const css = readFileSync(new URL('./WinCelebration.css', import.meta.url), 'utf8');
    expect(css).toContain('.wc-dialog.wc-reduced');
    expect(css).toContain('.wc-reduced .wc-confetti i');
    expect(css).toContain('@media (prefers-reduced-motion: reduce)');
    expect(css).not.toMatch(/animation\s*:[^;]*\binfinite\b/);
  });
});
