import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { MachinePhase } from '../components/DrawMachine';

// Exercise the component's effects and SVG refs without a browser or extra DOM dependencies.
const h = vi.hoisted(() => ({
  slots: [] as any[], cursor: 0,
  effects: [] as Array<{ deps?: readonly unknown[]; cleanup?: () => void }>,
  pending: [] as Array<{ index: number; layout: boolean; fn: () => void | (() => void); deps?: readonly unknown[] }>,
  now: 1000, frames: new Map<number, (now: number) => void>(), nextFrame: 1,
  listeners: new Set<() => void>(), hidden: false, reduce: false,
  nodes: new Map<string, { attrs: Record<string, string>; style: { animationPlayState: string }; setAttribute: (key: string, value: string) => void }>(),
  refs: [] as Array<{ ref: any; node: any }>,
}));
vi.mock('react', async importOriginal => {
  const original = await importOriginal<typeof import('react')>();
  const effect = (layout: boolean) => (fn: () => void | (() => void), deps?: readonly unknown[]) => {
    const index = h.cursor++;
    const old = h.effects[index];
    if (!old || !deps || !old.deps || deps.length !== old.deps.length || deps.some((dep, i) => !Object.is(dep, old.deps![i]))) {
      h.pending.push({ index, layout, fn, deps });
    }
  };
  return {
    ...original,
    useId: () => { h.cursor++; return 'test'; },
    useState(initial: any) {
      const index = h.cursor++;
      if (!h.slots[index]) h.slots[index] = { value: typeof initial === 'function' ? initial() : initial };
      return [h.slots[index].value, (value: any) => { h.slots[index].value = typeof value === 'function' ? value(h.slots[index].value) : value; }];
    },
    useRef(initial: any) {
      const index = h.cursor++;
      if (!h.slots[index]) h.slots[index] = { current: initial };
      return h.slots[index];
    },
    useLayoutEffect: effect(true),
    useEffect: effect(false),
  };
});
vi.mock('./draw-mixing', async importOriginal => {
  const original = await importOriginal<typeof import('./draw-mixing')>();
  return { ...original, stepBodies: vi.fn(original.stepBodies) };
});

import * as React from 'react';
import DrawMachine from '../components/DrawMachine';
import { stepBodies } from './draw-mixing';

type Props = Parameters<typeof DrawMachine>[0];
const defaults: Props = { phase: 'mixing', phaseStartedAt: 1000, drawn: [], activeBall: null, activeIndex: null, lang: 'en', reducedMotion: false };
function applyRef(ref: any, node: any) {
  if (typeof ref === 'function') ref(node);
  else if (ref) ref.current = node;
}
function mountNodes(element: any, path = 'root') {
  if (Array.isArray(element)) { element.forEach((child, index) => mountNodes(child, `${path}/${index}`)); return; }
  if (!element || typeof element !== 'object' || !element.props) return;
  if (typeof element.type === 'function') { mountNodes(element.type(element.props), `${path}/component`); return; }
  const props = element.props;
  if (props.ref) {
    let node = h.nodes.get(path);
    if (!node) {
      const attrs: Record<string, string> = {};
      node = { attrs, style: { animationPlayState: 'running' }, setAttribute: (key, value) => { attrs[key] = value; } };
      h.nodes.set(path, node);
    }
    applyRef(props.ref, node);
    h.refs.push({ ref: props.ref, node });
    if (props.className === 'dm-capture-ball' || props.className === 'dm-moving-ball' || props.className === 'dm-plate-rotor') {
      h.nodes.set(props.className, node);
    }
    if (props.transform === 'translate(430 447.5)') h.nodes.set('lift-cup', node);
  }
  const children = props.children;
  if (Array.isArray(children)) children.forEach((child, index) => mountNodes(child, `${path}/${child?.key ?? index}`));
  else mountNodes(children, `${path}/child`);
}
function render(props: Partial<Props> = {}) {
  h.refs.forEach(({ ref }) => applyRef(ref, null)); h.refs = [];
  h.cursor = 0; h.pending = [];
  const tree = DrawMachine({ ...defaults, ...props });
  mountNodes(tree);
  for (const layout of [true, false]) for (const pending of h.pending.filter(item => item.layout === layout)) {
    h.effects[pending.index]?.cleanup?.();
    h.effects[pending.index] = { deps: pending.deps, cleanup: pending.fn() || undefined };
  }
  return tree;
}
function time(now: number) { h.now = now; }
function frame(now: number) {
  time(now);
  const callbacks = [...h.frames.values()]; h.frames.clear();
  callbacks.forEach(callback => callback(now));
}
function visibility(hidden: boolean) {
  h.hidden = hidden;
  for (const listener of [...h.listeners]) listener();
}
function unmount() {
  h.effects.forEach(effect => effect?.cleanup?.());
  h.refs.forEach(({ ref }) => applyRef(ref, null));
  h.refs = []; h.effects = [];
}
function transform(phase: MachinePhase) {
  return h.nodes.get(phase === 'capturing' ? 'dm-capture-ball' : 'dm-moving-ball')?.attrs.transform;
}

beforeEach(() => {
  h.slots = []; h.cursor = 0; h.effects = []; h.pending = []; h.now = 1000;
  h.frames.clear(); h.nextFrame = 1; h.listeners.clear(); h.hidden = false; h.reduce = false; h.nodes.clear(); h.refs = [];
  vi.clearAllMocks();
  vi.stubGlobal('React', React);
  vi.stubGlobal('performance', { now: () => h.now });
  vi.stubGlobal('document', {
    get hidden() { return h.hidden; },
    addEventListener: (name: string, fn: () => void) => { if (name === 'visibilitychange') h.listeners.add(fn); },
    removeEventListener: (name: string, fn: () => void) => { if (name === 'visibilitychange') h.listeners.delete(fn); },
  });
  vi.stubGlobal('window', { matchMedia: (query: string) => ({ matches: query.includes('prefers-reduced-motion') && h.reduce, addEventListener: vi.fn(), removeEventListener: vi.fn() }) });
  vi.stubGlobal('requestAnimationFrame', (callback: (now: number) => void) => { const id = h.nextFrame++; h.frames.set(id, callback); return id; });
  vi.stubGlobal('cancelAnimationFrame', (id: number) => h.frames.delete(id));
});
afterEach(() => { unmount(); vi.unstubAllGlobals(); });

describe('2D draw playback suspension', () => {
  it('defaults to active, suspends immediately, excludes hidden time from the mixing forces, and cleans up', () => {
    render();
    expect(h.frames.size).toBe(1);
    frame(1000); frame(1016); frame(1032);
    const calls = vi.mocked(stepBodies).mock.calls.length;
    const queued = [...h.frames.values()][0];
    visibility(true);
    expect(h.frames.size).toBe(0);
    expect(h.nodes.get('dm-plate-rotor')?.style.animationPlayState).toBe('paused');
    time(101032); queued(101032); // A callback already dispatched before cancellation must do nothing.
    expect(vi.mocked(stepBodies).mock.calls.length).toBe(calls);
    visibility(false);
    expect(h.frames.size).toBe(1);
    expect(h.nodes.get('dm-plate-rotor')?.style.animationPlayState).toBe('running');
    frame(101032);
    const resumed = vi.mocked(stepBodies).mock.calls.at(-1)!;
    expect(resumed[1]).toBe(0);
    expect(resumed[2]).toBeCloseTo(1.032, 8);
    frame(101048);
    expect(vi.mocked(stepBodies).mock.calls.at(-1)![1]).toBeCloseTo(.016, 8);
    unmount();
    expect(h.frames.size).toBe(0);
    expect(h.listeners.size).toBe(0);
  });

  it('handles an inactive module, overlapping hidden state, rapid visibility changes and repeated pauses', () => {
    render(); frame(1000); frame(1020);
    time(1020); render({ active: false });
    expect(h.frames.size).toBe(0);
    const count = vi.mocked(stepBodies).mock.calls.length;
    time(2020); visibility(true); time(3020); visibility(false);
    expect(h.frames.size).toBe(0);
    time(5020); render({ active: true });
    expect(h.frames.size).toBe(1);
    frame(5020);
    expect(vi.mocked(stepBodies).mock.calls.at(-1)![2]).toBeCloseTo(1.02, 8);
    expect(vi.mocked(stepBodies).mock.calls.length).toBeGreaterThan(count);
    time(5030);
    const stale = [...h.frames.values()][0];
    visibility(true); visibility(false); visibility(true); visibility(false);
    expect(h.frames.size).toBe(1);
    const beforeStale = vi.mocked(stepBodies).mock.calls.length;
    stale(5030);
    expect(vi.mocked(stepBodies).mock.calls.length).toBe(beforeStale);
    expect(h.frames.size).toBe(1);
    frame(5030);
    expect(vi.mocked(stepBodies).mock.calls.at(-1)![1]).toBe(0);
    expect(h.listeners.size).toBe(1);
  });

  it.each(['capturing', 'lifting', 'rolling'] as const)('keeps the %s pose through pause and controller clock rebase', phase => {
    const props: Partial<Props> = { phase, activeBall: 1, activeIndex: 0, phaseStartedAt: 1000 };
    render(props); frame(1000); frame(1100);
    const before = transform(phase);
    expect(before).toBeTruthy();
    visibility(true);
    time(51100); visibility(false);
    // The physical parent sends its rebased clock; this must not start a new trajectory.
    render({ ...props, phaseStartedAt: 51000 });
    expect(transform(phase)).toBe(before);
    frame(51100);
    expect(transform(phase)).toBe(before);
    frame(51116);
    expect(transform(phase)).not.toBe(before);
  });

  it.each(['capturing', 'lifting', 'rolling'] as const)('keeps the %s pose when the module is inactive and the parent clock updates later', phase => {
    const props: Partial<Props> = { phase, activeBall: 1, activeIndex: 0, phaseStartedAt: 1000 };
    render(props); frame(1000); frame(1100);
    const before = transform(phase);
    render({ ...props, active: false });
    expect(h.frames.size).toBe(0);
    time(51100); render({ ...props, active: true });
    expect(h.frames.size).toBe(1);
    render({ ...props, active: true, phaseStartedAt: 51000 });
    frame(51100);
    expect(transform(phase)).toBe(before);
    frame(51116);
    expect(transform(phase)).not.toBe(before);
  });

  it('keeps a controller-less transport trajectory when resuming after a long inactive period', () => {
    const props: Partial<Props> = { phase: 'lifting', activeBall: 1, activeIndex: 0, phaseStartedAt: undefined };
    render(props); frame(1000); frame(1100);
    const before = transform('lifting');
    render({ ...props, active: false });
    time(100000); render({ ...props, active: true }); frame(100000);
    expect(transform('lifting')).toBe(before);
    frame(100016);
    expect(transform('lifting')).not.toBe(before);
  });

  it('pauses and completes the post-roll retraction without restarting it on later visibility changes', () => {
    render({ phase: 'rolling', activeBall: 1, activeIndex: 0 });
    frame(1000); frame(1100); time(1200);
    render({ phase: 'ready', drawn: [1] });
    frame(1350);
    const before = h.nodes.get('lift-cup')?.attrs.transform;
    visibility(true); time(21350); visibility(false); frame(21350);
    expect(h.nodes.get('lift-cup')?.attrs.transform).toBe(before);
    frame(21500);
    expect(h.nodes.get('lift-cup')?.attrs.transform).not.toBe(before);
    frame(21900);
    expect(h.frames.size).toBe(0);
    visibility(true); visibility(false);
    expect(h.frames.size).toBe(0);
  });

  it('can mount inactive or hidden, resume without a controller clock, and preserves reduced-motion behavior', () => {
    render({ active: false, phaseStartedAt: undefined });
    expect(h.frames.size).toBe(0);
    time(11000); render({ active: true, phaseStartedAt: undefined });
    expect(h.frames.size).toBe(1);
    frame(11000);
    expect(vi.mocked(stepBodies).mock.calls.at(-1)![2]).toBeCloseTo(1, 8);
    unmount();
    h.slots = []; h.nodes.clear();
    h.hidden = true; time(20000);
    render({ reducedMotion: true });
    expect(h.frames.size).toBe(0);
    visibility(false);
    expect(h.frames.size).toBe(0);
    render({ reducedMotion: false });
    expect(h.frames.size).toBe(1);
  });

  it('does not schedule frames for the system reduced-motion preference', () => {
    h.reduce = true;
    render();
    expect(h.frames.size).toBe(0);
    time(2000); visibility(true); time(10000); visibility(false);
    expect(h.frames.size).toBe(0);
  });
});
