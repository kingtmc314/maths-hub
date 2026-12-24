import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { PhysicalDrawMachine } from './physical-draw-types';

const h = vi.hoisted(() => ({
  slots: [] as Array<{ value: any }>, cursor: 0,
  effects: [] as Array<{ deps?: readonly unknown[]; cleanup?: () => void }>, effectCursor: 0,
  machines: [] as PhysicalDrawMachine[], failure: false,
  listeners: new Map<string, () => void>(), sounds: [] as any[],
}));
vi.mock('react', async importOriginal => {
  const original = await importOriginal<typeof import('react')>();
  const effect = (fn: () => void | (() => void), deps?: readonly unknown[]) => {
    const i = h.effectCursor++;
    const old = h.effects[i];
    if (!old || !deps || !old.deps || deps.some((d, n) => !Object.is(d, old.deps![n]))) {
      old?.cleanup?.();
      h.effects[i] = { deps, cleanup: fn() || undefined };
    }
  };
  return {
    ...original,
    useState(initial: any) {
      const i = h.cursor++;
      if (!h.slots[i]) h.slots[i] = { value: typeof initial === 'function' ? initial() : initial };
      return [h.slots[i].value, (next: any) => { h.slots[i].value = typeof next === 'function' ? next(h.slots[i].value) : next; }];
    },
    useRef(initial: any) {
      const i = h.cursor++;
      if (!h.slots[i]) h.slots[i] = { value: { current: initial } };
      return h.slots[i].value;
    },
    useEffect: effect,
    useLayoutEffect: effect,
  };
});
vi.mock('./physical-draw-loader', () => ({
  loadPhysicalDrawMachine: vi.fn(async () => {
    if (h.failure) throw new Error('WASM failed');
    let steps = 0;
    const removed = new Set<number>();
    const pose = (id: number) => ({ id, x: 0, y: -1.48, z: 0, qx: 0, qy: 0, qz: 0, qw: 1 });
    const machine: PhysicalDrawMachine = {
      step: vi.fn(() => { steps++; }),
      getPoses: vi.fn(() => Array.from({ length: 49 }, (_, id) => pose(id)).filter(p => !removed.has(p.id))),
      capture: vi.fn(() => { const id = removed.size; removed.add(id); return pose(id); }),
      dispose: vi.fn(),
    };
    h.machines.push(machine);
    return machine;
  }),
}));
vi.mock('./physical-draw-random', async importOriginal => {
  const actual = await importOriginal<typeof import('./physical-draw-random')>();
  return { ...actual, createBallLabels: () => Array.from({ length: 49 }, (_, id) => id + 1) };
});
vi.mock('./draw-sound', () => ({ DrawSound: class {
  unlockFromGesture = vi.fn(() => true); play = vi.fn(); stop = vi.fn(); dispose = vi.fn();
  constructor() { h.sounds.push(this); }
}}));
vi.mock('../components/DrawMachine3D', () => ({ default: () => null }));
vi.mock('../components/DrawMachine', () => ({ default: () => null }));
vi.mock('../components/WinCelebration', () => ({ default: () => null }));

import * as React from 'react';
import LiveDraw from '../components/LiveDraw';
import type { Bet, PrizeTable } from './lottery';

type Element = { type?: unknown; props?: Record<string, any> };
const numbers = [1, 2, 3, 4, 5, 6];
let bet: Bet | null;
let prizes: PrizeTable;
let doc: { hidden: boolean; addEventListener: (key: string, fn: () => void) => void; removeEventListener: (key: string) => void };
function render(active = true): Element { h.cursor = 0; h.effectCursor = 0; return LiveDraw({ lang: 'en', bet, prizes, active }) as Element; }
function find(element: any, predicate: (node: Element) => boolean): Element | undefined {
  if (!element || typeof element !== 'object') return;
  if (predicate(element)) return element;
  const children = element.props?.children;
  for (const child of Array.isArray(children) ? children : [children]) { const found = find(child, predicate); if (found) return found; }
}
function button(tree: Element, cls: string) { const node = find(tree, n => n.type === 'button' && !!n.props?.className?.includes(cls)); if (!node) throw new Error(`missing ${cls}`); return node; }
const record = (tree: Element) => find(tree, n => n.props?.record && typeof n.props?.open === 'boolean')?.props?.record;
const machineView = (tree: Element) => find(tree, n => !!n.props && Array.isArray(n.props.drawn) && typeof n.props.phase === 'string');
const flush = async () => { await Promise.resolve(); await Promise.resolve(); };

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'Date', 'performance'] });
  h.slots = []; h.cursor = 0; h.effects = []; h.effectCursor = 0; h.machines = []; h.failure = false; h.listeners.clear(); h.sounds = [];
  numbers.splice(0, 6, 1, 2, 3, 4, 5, 6);
  bet = { kind: 'single', numbers, stake: 10 };
  prizes = { 1: 100, 2: 0, 3: 0, 4: 0, 5: 0, 6: 0, 7: 0 };
  doc = { hidden: false, addEventListener: (key, fn) => { h.listeners.set(key, fn); }, removeEventListener: key => { h.listeners.delete(key); } };
  vi.stubGlobal('React', React);
  vi.stubGlobal('document', doc);
  vi.stubGlobal('crypto', { getRandomValues: (buffer: Uint32Array) => { buffer[0] = 123; return buffer; } });
  vi.stubGlobal('window', { setTimeout, clearTimeout, matchMedia: () => ({ matches: false, addEventListener: vi.fn(), removeEventListener: vi.fn() }) });
  vi.stubGlobal('requestAnimationFrame', (fn: (now: number) => void) => setTimeout(() => fn(performance.now()), 1000 / 60));
  vi.stubGlobal('cancelAnimationFrame', clearTimeout);
});
afterEach(() => {
  h.effects.forEach(effect => effect?.cleanup?.());
  vi.clearAllTimers(); vi.useRealTimers(); vi.unstubAllGlobals(); vi.restoreAllMocks();
});

describe('physical draw integration', () => {
  it('does not capture in normal playback until 1800 physical steps have actually elapsed', async () => {
    button(render(), 'ld-start').props!.onClick(); await flush();
    await vi.advanceTimersByTimeAsync(29900);
    const engine = h.machines[0];
    expect(vi.mocked(engine.step).mock.calls.length).toBeLessThan(1800);
    expect(engine.capture).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(300);
    expect(vi.mocked(engine.step).mock.calls.length).toBeGreaterThanOrEqual(1800);
    expect(engine.capture).toHaveBeenCalledOnce();
    expect(machineView(render())?.props?.activeBall).toBe(1);
    expect(machineView(render())?.props?.drawn).toEqual([]);
  });

  it('skips by stepping the same machine, retains the synchronous bet/prize snapshot, and clears sound', async () => {
    button(render(), 'ld-start').props!.onClick();
    expect(h.sounds[0].unlockFromGesture).toHaveBeenCalledOnce();
    numbers[0] = 20;
    (prizes as Record<number, number>)[1] = 0;
    button(render(), 'ld-skip').props!.onClick();
    await flush();
    await vi.runAllTimersAsync();
    const result = record(render());
    expect(result.draw).toEqual({ main: [1, 2, 3, 4, 5, 6], bonus: 7 });
    expect(result.bet.numbers).toEqual([1, 2, 3, 4, 5, 6]);
    expect(result.payout).toBe(100);
    expect(h.machines[0].step).toHaveBeenCalledTimes(1800 + 6 * (39 + 51 + 51 + 1) + 39 + 51 + 51);
    expect(h.machines[0].capture).toHaveBeenCalledTimes(7);
    expect(h.machines[0].dispose).toHaveBeenCalledOnce();
    expect(h.sounds[0].stop).toHaveBeenCalled();
    expect(h.sounds[0].play).toHaveBeenCalledWith('win');
    expect(h.sounds[0].play).not.toHaveBeenCalledWith('land');
  });

  it('suspends a requested fast-forward while the page is hidden and resumes it afterwards', async () => {
    button(render(), 'ld-start').props!.onClick(); await flush();
    doc.hidden = true; h.listeners.get('visibilitychange')?.();
    button(render(), 'ld-skip').props!.onClick();
    await vi.advanceTimersByTimeAsync(1000);
    expect(h.machines[0].step).not.toHaveBeenCalled();
    expect(record(render())).toBeUndefined();
    doc.hidden = false; h.listeners.get('visibilitychange')?.();
    await vi.runAllTimersAsync();
    expect(record(render()).draw.main).toEqual([1, 2, 3, 4, 5, 6]);
  });

  it('pauses fixed physics and sound in a hidden document or inactive module', async () => {
    button(render(), 'ld-start').props!.onClick();
    await flush();
    await vi.advanceTimersByTimeAsync(1000);
    const engine = h.machines[0];
    let steps = vi.mocked(engine.step).mock.calls.length;
    expect(steps).toBeGreaterThan(0);
    doc.hidden = true; h.listeners.get('visibilitychange')?.();
    await vi.advanceTimersByTimeAsync(40000);
    expect(engine.step).toHaveBeenCalledTimes(steps);
    expect(engine.capture).not.toHaveBeenCalled();
    expect(h.sounds[0].stop).toHaveBeenCalled();
    doc.hidden = false; h.listeners.get('visibilitychange')?.();
    await vi.advanceTimersByTimeAsync(2000);
    expect(vi.mocked(engine.step).mock.calls.length).toBeGreaterThan(steps);
    render(false);
    steps = vi.mocked(engine.step).mock.calls.length;
    await vi.advanceTimersByTimeAsync(40000);
    expect(engine.step).toHaveBeenCalledTimes(steps);
    expect(engine.capture).not.toHaveBeenCalled();
    render(true);
    await vi.advanceTimersByTimeAsync(2000);
    expect(vi.mocked(engine.step).mock.calls.length).toBeGreaterThan(steps);
  });

  it('retains the running machine when 3D display fails', async () => {
    button(render(), 'ld-start').props!.onClick(); await flush();
    const tree = render();
    const view = machineView(tree)!;
    expect(typeof view.props?.onFailure).toBe('function');
    view.props!.onFailure();
    expect(machineView(render())?.props?.onFailure).toBeUndefined();
    button(render(), 'ld-skip').props!.onClick();
    await vi.runAllTimersAsync();
    expect(h.machines).toHaveLength(1);
    expect(record(render()).draw.main).toEqual([1, 2, 3, 4, 5, 6]);
  });

  it('fails visibly without generating a fallback draw when the physics engine fails', async () => {
    h.failure = true;
    button(render(), 'ld-start').props!.onClick(); await flush();
    const tree = render();
    expect(find(tree, n => n.props?.role === 'alert')?.props?.children).toContain('no result');
    expect(record(tree)).toBeUndefined();
    expect(button(tree, 'ld-start').props?.disabled).toBe(false);
  });

  it('fails visibly without generating a fallback draw when secure randomness fails', () => {
    vi.stubGlobal('crypto', { getRandomValues: () => { throw new Error('crypto failed'); } });
    button(render(), 'ld-start').props!.onClick();
    const tree = render();
    expect(find(tree, n => n.props?.role === 'alert')?.props?.children).toContain('no result');
    expect(record(tree)).toBeUndefined();
    expect(h.machines).toHaveLength(0);
    expect(button(tree, 'ld-start').props?.disabled).toBe(false);
  });
});
