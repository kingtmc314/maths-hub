import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { PhysicalBallPose, PhysicalDrawMachine } from './physical-draw-types';

// Exercise LiveDraw's real controller, event handlers and sound integration without
// a DOM. The machine controls *contacts*, not winning numbers or event timings.
const h = vi.hoisted(() => ({
  slots: [] as Array<{ value: any }>, cursor: 0,
  effects: [] as Array<{ deps?: readonly unknown[]; cleanup?: () => void }>, effectCursor: 0,
  layouts: [] as Array<() => void>, passive: [] as Array<() => void>, writes: 0,
  sounds: [] as any[], unlocks: [] as Array<boolean | Promise<boolean>>, realSound: false,
  machines: [] as any[], ids: [] as number[], misses: [] as number[],
  failStep: 0, failInit: false, initPromise: null as Promise<PhysicalDrawMachine> | null,
  listeners: new Map<string, () => void>(), mediaListener: undefined as ((e: { matches: boolean }) => void) | undefined,
  frames: new Map<number, (now: number) => void>(), nextFrame: 1,
  now: 0, reduce: false, hidden: false,
}));

vi.mock('react', async importOriginal => {
  const original = await importOriginal<typeof import('react')>();
  function effect(fn: () => void | (() => void), deps: readonly unknown[] | undefined, layout: boolean) {
    const index = h.effectCursor++;
    const old = h.effects[index];
    if (!old || !deps || !old.deps || deps.length !== old.deps.length || deps.some((value, i) => !Object.is(value, old.deps![i]))) {
      (layout ? h.layouts : h.passive).push(() => {
        old?.cleanup?.();
        h.effects[index] = { deps, cleanup: fn() || undefined };
      });
    }
  }
  return {
    ...original,
    useState(initial: any) {
      const i = h.cursor++;
      if (!h.slots[i]) h.slots[i] = { value: typeof initial === 'function' ? initial() : initial };
      return [h.slots[i].value, (next: any) => {
        h.writes++;
        h.slots[i].value = typeof next === 'function' ? next(h.slots[i].value) : next;
      }];
    },
    useRef(initial: any) {
      const i = h.cursor++;
      if (!h.slots[i]) h.slots[i] = { value: { current: initial } };
      return h.slots[i].value;
    },
    useEffect: (fn: () => void | (() => void), deps?: readonly unknown[]) => effect(fn, deps, false),
    useLayoutEffect: (fn: () => void | (() => void), deps?: readonly unknown[]) => effect(fn, deps, true),
  };
});

vi.mock('./draw-sound', async importOriginal => {
  const { DrawSound: RealDrawSound } = await importOriginal<typeof import('./draw-sound')>();
  return { DrawSound: class {
    private actual = h.realSound ? new RealDrawSound() : null;
    unlockFromGesture = vi.fn(() => this.actual ? this.actual.unlockFromGesture() : h.unlocks.shift() ?? true);
    play = vi.fn((kind: 'mixing' | 'capture' | 'lift' | 'roll' | 'land' | 'win', elapsed?: number) => this.actual?.play(kind, elapsed));
    stop = vi.fn(() => this.actual?.stop());
    dispose = vi.fn(() => this.actual?.dispose());
    constructor() { h.sounds.push(this); }
  } };
});
vi.mock('./physical-draw-loader', () => ({
  loadPhysicalDrawMachine: vi.fn(() => {
    if (h.initPromise) return h.initPromise;
    if (h.failInit) return Promise.reject(new Error('physics initialization failed'));
    return Promise.resolve(makeMachine());
  }),
}));
// Keep the real physical-ID-to-draw validation, while making label mapping explicit.
vi.mock('./physical-draw-random', async importOriginal => {
  const actual = await importOriginal<typeof import('./physical-draw-random')>();
  return { ...actual, createBallLabels: () => Array.from({ length: 49 }, (_, i) => i + 1) };
});
vi.mock('../components/DrawMachine3D', () => ({ default: () => null }));
vi.mock('../components/DrawMachine', () => ({ default: () => null }));
vi.mock('../components/WinCelebration', () => ({ default: () => null }));

import * as React from 'react';
import LiveDraw from '../components/LiveDraw';
import { CAPTURE_STEPS, INITIAL_MIX_STEPS, INLET_TIMEOUT_STEPS, LIFT_STEPS, ROLL_STEPS } from './physical-draw-controller';
import { PHYSICAL_STEP_SECONDS } from './physical-draw-types';
import { loadPhysicalDrawMachine } from './physical-draw-loader';
import type { Bet, PrizeTable } from './lottery';

type Element = { type?: unknown; props?: Record<string, any> };
type FakeMachine = PhysicalDrawMachine & { steps: number; attempts: number; captured: number[]; capturedAt: number[] };
const DEFAULT_IDS = [8, 2, 19, 4, 38, 0, 27];
const DEFAULT_MISSES = [3, 2, 0, 4, 1, 0, 5];
const winner: Bet = { kind: 'single', numbers: [9, 3, 20, 5, 39, 1], stake: 10 };
const loser: Bet = { kind: 'single', numbers: [10, 11, 12, 13, 14, 15], stake: 10 };
const defaultPrizes: PrizeTable = { 1: 1000000, 2: 0, 3: 0, 4: 0, 5: 0, 6: 0, 7: 0 };
const pose = (id: number): PhysicalBallPose => ({ id, x: 0, y: -1.48, z: 0, qx: 0, qy: 0, qz: 0, qw: 1 });
const expectedCaptureSteps = DEFAULT_MISSES.reduce<number[]>((all, misses, i) => {
  all.push(i === 0 ? INITIAL_MIX_STEPS + misses : all[i - 1] + CAPTURE_STEPS + LIFT_STEPS + ROLL_STEPS + 1 + misses);
  return all;
}, []);

function makeMachine(): FakeMachine {
  const ids = [...h.ids], remainingMisses = [...h.misses], failStep = h.failStep;
  const machine: FakeMachine = {
    steps: 0, attempts: 0, captured: [], capturedAt: [],
    step() { machine.steps++; if (machine.steps === failStep) throw new Error('physics step failed'); },
    getPoses: vi.fn(() => Array.from({ length: 49 }, (_, id) => pose(id)).filter(p => !machine.captured.includes(p.id))),
    capture: vi.fn(() => {
      machine.attempts++;
      const i = machine.captured.length;
      if ((remainingMisses[i] ?? 0) > 0) { remainingMisses[i]--; return null; }
      const id = ids[i];
      machine.captured.push(id); machine.capturedAt.push(machine.steps);
      return pose(id);
    }),
    dispose: vi.fn(),
  };
  h.machines.push(machine);
  return machine;
}

class AudioParamDouble {
  value = 0;
  setValueAtTime = vi.fn(); linearRampToValueAtTime = vi.fn(); exponentialRampToValueAtTime = vi.fn();
}
class AudioNodeDouble { connect = vi.fn(); disconnect = vi.fn(); }
class AudioSourceDouble extends AudioNodeDouble {
  onended: (() => void) | null = null;
  frequency = new AudioParamDouble(); start = vi.fn(); stop = vi.fn(); type = ''; buffer: unknown; loop = false;
}
class AudioContextDouble {
  static instance: AudioContextDouble;
  state = 'running'; sampleRate = 80; destination = new AudioNodeDouble(); sources: AudioSourceDouble[] = [];
  get currentTime() { return 10 + h.now / 1000; }
  constructor() { AudioContextDouble.instance = this; }
  resume = vi.fn(() => Promise.resolve());
  close = vi.fn(() => { this.state = 'closed'; return Promise.resolve(); });
  createGain() { return Object.assign(new AudioNodeDouble(), { gain: new AudioParamDouble() }); }
  createOscillator() { const source = new AudioSourceDouble(); this.sources.push(source); return source; }
  createBufferSource() { const source = new AudioSourceDouble(); this.sources.push(source); return source; }
  createBiquadFilter() { return Object.assign(new AudioNodeDouble(), { type: '', frequency: new AudioParamDouble() }); }
  createBuffer(_channels: number, length: number) { return { getChannelData: () => new Float32Array(length) }; }
}
function deferred<T>() {
  let resolve!: (value: T) => void, reject!: (reason?: unknown) => void;
  const promise = new Promise<T>((yes, no) => { resolve = yes; reject = no; });
  return { promise, resolve, reject };
}
async function flush() { for (let i = 0; i < 6; i++) await Promise.resolve(); }
function render(options: { lang?: 'zh' | 'en'; bet?: Bet | null; prizes?: PrizeTable; active?: boolean } = {}): Element {
  h.cursor = 0; h.effectCursor = 0; h.layouts = []; h.passive = [];
  const tree = LiveDraw({ lang: options.lang ?? 'en', bet: options.bet ?? null, prizes: options.prizes ?? defaultPrizes, active: options.active ?? true }) as Element;
  h.layouts.forEach(fn => fn()); h.passive.forEach(fn => fn());
  return tree;
}
function find(element: any, predicate: (node: Element) => boolean): Element | undefined {
  if (!element || typeof element !== 'object') return;
  if (predicate(element)) return element;
  const children = element.props?.children;
  for (const child of Array.isArray(children) ? children : [children]) {
    const result = find(child, predicate); if (result) return result;
  }
}
function button(tree: Element, name: 'start' | 'sound' | 'skip'): Element {
  const cls = name === 'start' ? 'ld-start' : name === 'sound' ? 'ld-sound-toggle' : 'ld-skip';
  const result = find(tree, node => node.type === 'button' && node.props?.className?.includes(cls));
  if (!result) throw new Error(`Missing ${name} button`);
  return result;
}
function view(tree = render()): Element {
  const result = find(tree, node => typeof node.props?.phase === 'string' && Array.isArray(node.props?.drawn));
  if (!result) throw new Error('Missing machine view');
  return result;
}
const popup = (tree = render()) => find(tree, node => typeof node.props?.open === 'boolean' && !!node.props?.record);
const result = (tree = render()) => popup(tree)?.props?.record;
const status = (tree = render()) => find(tree, node => node.props?.className === 'ld-status')?.props?.children?.[1];
const countdown = (tree = render()) => find(tree, node => node.props?.className === 'ld-countdown');
const plays = (sound = h.sounds[0]) => sound.play.mock.calls.map((args: any[]) => args[0]);
function click(node: Element) { node.props!.onClick(); }
function unmount() {
  const effects = h.effects; h.effects = [];
  effects.forEach(effect => effect?.cleanup?.());
}
// A real rAF callback supplies a monotonic timestamp. Prime once after scheduling:
// LiveDraw deliberately uses the first frame as its anchor, not as a physics step.
function frame(delta = PHYSICAL_STEP_SECONDS * 1000) {
  h.now += delta;
  const callbacks = [...h.frames.values()]; h.frames.clear();
  expect(callbacks).toHaveLength(1);
  callbacks[0](h.now);
}
function steps(count: number) { for (let i = 0; i < count; i++) frame(); }
function prime() { frame(); }
async function start(options: Parameters<typeof render>[0] = {}) {
  click(button(render(options), 'start'));
  await flush();
  expect(h.frames.size).toBe(1);
  prime();
}
function firstCapture() { steps(INITIAL_MIX_STEPS + DEFAULT_MISSES[0]); }
function toPhase(phase: 'capture' | 'lift' | 'roll') {
  firstCapture();
  if (phase !== 'capture') steps(CAPTURE_STEPS);
  if (phase === 'roll') steps(LIFT_STEPS);
}
function finishNormal() {
  const m = h.machines.at(-1) as FakeMachine;
  // Bounded; observes actual completed captures and stops when the view is ready.
  for (let i = 0; i < 12000 && h.frames.size; i++) frame();
  expect(h.frames.size).toBe(0);
  expect(m.captured).toHaveLength(7);
}
function skipAndFinish() {
  click(button(render(), 'skip'));
  vi.runAllTimers();
}
function setHidden(hidden: boolean) { h.hidden = hidden; h.listeners.get('visibilitychange')?.(); }
function setReduce(reduce: boolean) { h.reduce = reduce; h.mediaListener?.({ matches: reduce }); }

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'Date'] });
  h.slots = []; h.cursor = 0; h.effects = []; h.effectCursor = 0; h.layouts = []; h.passive = []; h.writes = 0;
  h.sounds = []; h.unlocks = []; h.realSound = false; h.machines = []; h.ids = [...DEFAULT_IDS]; h.misses = [...DEFAULT_MISSES];
  h.failStep = 0; h.failInit = false; h.initPromise = null; h.listeners.clear(); h.mediaListener = undefined;
  h.frames.clear(); h.nextFrame = 1; h.now = 0; h.reduce = false; h.hidden = false;
  vi.spyOn(performance, 'now').mockImplementation(() => h.now);
  vi.stubGlobal('React', React);
  vi.stubGlobal('window', {
    setTimeout: globalThis.setTimeout, clearTimeout: globalThis.clearTimeout,
    matchMedia: () => ({
      matches: h.reduce,
      addEventListener: (_type: string, listener: typeof h.mediaListener) => { h.mediaListener = listener; },
      removeEventListener: (_type: string, listener: typeof h.mediaListener) => { if (h.mediaListener === listener) h.mediaListener = undefined; },
    }),
  });
  vi.stubGlobal('document', {
    get hidden() { return h.hidden; },
    addEventListener: (name: string, listener: () => void) => h.listeners.set(name, listener),
    removeEventListener: (name: string, listener: () => void) => { if (h.listeners.get(name) === listener) h.listeners.delete(name); },
  });
  vi.stubGlobal('crypto', { getRandomValues: (array: Uint32Array) => { array[0] = 0x12345678; return array; } });
  vi.stubGlobal('requestAnimationFrame', (callback: (now: number) => void) => { const id = h.nextFrame++; h.frames.set(id, callback); return id; });
  vi.stubGlobal('cancelAnimationFrame', (id: number) => { h.frames.delete(id); });
  vi.mocked(loadPhysicalDrawMachine).mockClear();
});
afterEach(() => {
  unmount(); vi.clearAllTimers(); vi.useRealTimers(); vi.unstubAllGlobals(); vi.restoreAllMocks();
});

describe('gesture, audio availability and races', () => {
  it('unlocks synchronously inside the start click and reports ready, pending, then on', async () => {
    const pending = deferred<boolean>(); h.unlocks.push(pending.promise);
    let tree = render();
    expect(button(tree, 'sound').props?.['aria-pressed']).toBe('mixed');
    expect(button(tree, 'sound').props?.['aria-label']).toContain('Sound will enable');
    expect(h.sounds).toHaveLength(0);
    click(button(tree, 'start'));
    const sound = h.sounds[0];
    expect(sound.unlockFromGesture).toHaveBeenCalledOnce(); // before microtasks or physics initialization
    expect(loadPhysicalDrawMachine).toHaveBeenCalledWith(0x12345678);
    expect(sound.unlockFromGesture.mock.invocationCallOrder[0]).toBeLessThan(vi.mocked(loadPhysicalDrawMachine).mock.invocationCallOrder[0]);
    expect(button(render(), 'sound').props?.['aria-label']).toContain('Enabling');
    expect(sound.play).not.toHaveBeenCalled();
    await flush(); prime(); steps(120);
    pending.resolve(true); await flush();
    expect(button(render(), 'sound').props?.['aria-pressed']).toBe(true);
    expect(sound.play.mock.calls).toHaveLength(1);
    expect(sound.play.mock.calls[0][0]).toBe('mixing');
    // Mixing starts at initialization; the first frame is a non-stepping anchor.
    expect(sound.play.mock.calls[0][1]).toBeCloseTo(121 * PHYSICAL_STEP_SECONDS * 1000, 5);
  });

  it('synchronously unmutes on a gesture, then mutes immediately and suppresses future phases', async () => {
    click(button(render(), 'sound'));
    expect(button(render(), 'sound').props?.['aria-pressed']).toBe(false);
    expect(button(render(), 'sound').props?.children?.[1]?.props?.children).toBe('Sound off');
    await start(); expect(h.sounds).toHaveLength(0);
    toPhase('lift'); steps(6);
    click(button(render(), 'sound'));
    const sound = h.sounds[0];
    expect(sound.unlockFromGesture).toHaveBeenCalledOnce();
    expect(sound.play.mock.calls[0][0]).toBe('lift');
    expect(sound.play.mock.calls[0][1]).toBeCloseTo(100, 5);
    expect(button(render(), 'sound').props?.['aria-pressed']).toBe(true);
    const before = sound.stop.mock.calls.length;
    click(button(render(), 'sound'));
    expect(sound.stop.mock.calls.length).toBe(before + 1);
    steps(LIFT_STEPS); expect(plays(sound)).toEqual(['lift']);
  });

  it.each(['false', 'reject'] as const)('shows unavailable after %s and retries on a new gesture in the current phase', async mode => {
    const pending = deferred<boolean>(); h.unlocks.push(pending.promise, true);
    await start(); const sound = h.sounds[0];
    toPhase('capture');
    if (mode === 'false') pending.resolve(false); else pending.reject(new Error('blocked'));
    await flush();
    expect(button(render(), 'sound').props?.['aria-pressed']).toBe(false);
    expect(button(render(), 'sound').props?.['aria-label']).toContain('unavailable');
    expect(sound.play).not.toHaveBeenCalled();
    steps(CAPTURE_STEPS); click(button(render(), 'sound'));
    expect(sound.unlockFromGesture).toHaveBeenCalledTimes(2);
    expect(sound.play.mock.calls).toEqual([['lift']]);
    expect(button(render(), 'sound').props?.['aria-pressed']).toBe(true);
  });

  it('allows retry after synchronous audio unavailability without interrupting physics', async () => {
    h.unlocks.push(false, true); await start();
    const sound = h.sounds[0];
    expect(button(render(), 'sound').props?.['aria-label']).toContain('unavailable');
    toPhase('roll'); click(button(render(), 'sound'));
    expect(sound.unlockFromGesture).toHaveBeenCalledTimes(2);
    expect(sound.play.mock.calls).toEqual([['roll']]);
    expect(view().props?.phase).toBe('rolling');
  });

  it('resumes the current phase, not missed capture or lift, when unlock crosses boundaries', async () => {
    const pending = deferred<boolean>(); h.unlocks.push(pending.promise);
    await start(); const sound = h.sounds[0]; toPhase('roll'); steps(5);
    expect(sound.play).not.toHaveBeenCalled();
    pending.resolve(true); await flush();
    expect(sound.play.mock.calls).toHaveLength(1);
    expect(sound.play.mock.calls[0][0]).toBe('roll');
    expect(sound.play.mock.calls[0][1]).toBeCloseTo(5 * PHYSICAL_STEP_SECONDS * 1000, 5);
    steps(ROLL_STEPS - 5);
    expect(plays(sound)).toEqual(['roll', 'land', 'mixing']);
  });

  it('ignores stale success after mute and stale rejection after a newer successful unlock', async () => {
    const first = deferred<boolean>(), second = deferred<boolean>(), third = deferred<boolean>();
    h.unlocks.push(first.promise, second.promise, third.promise);
    await start(); const sound = h.sounds[0];
    click(button(render(), 'sound')); first.resolve(true); await flush();
    expect(button(render(), 'sound').props?.['aria-pressed']).toBe(false);
    expect(sound.play).not.toHaveBeenCalled();
    click(button(render(), 'sound')); click(button(render(), 'sound')); click(button(render(), 'sound'));
    toPhase('roll'); third.resolve(true); await flush();
    expect(plays(sound)).toEqual(['roll']);
    second.reject(new Error('stale failure')); await flush();
    expect(button(render(), 'sound').props?.['aria-pressed']).toBe(true);
    expect(plays(sound)).toEqual(['roll']);
  });

  it('does not let a previous draw unlock into a newer pending draw', async () => {
    const first = deferred<boolean>(), second = deferred<boolean>(); h.unlocks.push(first.promise, second.promise);
    await start(); const sound = h.sounds[0]; skipAndFinish();
    await start(); first.resolve(true); await flush();
    expect(sound.play).not.toHaveBeenCalled();
    expect(button(render(), 'sound').props?.['aria-label']).toContain('Enabling');
    toPhase('lift'); second.resolve(true); await flush();
    expect(plays(sound)).toEqual(['lift']);
  });

  it('does not play when an unlock settles during fast-forward or after a nonwinning finish', async () => {
    const pending = deferred<boolean>(); h.unlocks.push(pending.promise);
    await start(); const sound = h.sounds[0];
    click(button(render(), 'skip')); pending.resolve(true); await flush();
    expect(sound.play).not.toHaveBeenCalled();
    vi.runAllTimers(); expect(result().draw.main).toEqual(DEFAULT_IDS.slice(0, 6).map(id => id + 1));
    expect(sound.play).not.toHaveBeenCalled();
  });

  it('leaves a failed skipped unlock retryable without replaying audio', async () => {
    const pending = deferred<boolean>(); h.unlocks.push(pending.promise, true);
    await start(); const sound = h.sounds[0]; skipAndFinish();
    pending.resolve(false); await flush();
    expect(button(render(), 'sound').props?.['aria-label']).toContain('unavailable');
    click(button(render(), 'sound'));
    expect(sound.unlockFromGesture).toHaveBeenCalledTimes(2);
    expect(sound.play).not.toHaveBeenCalled();
  });

  it('propagates real AudioContext resume rejection, suspended resolution and a successful gesture retry', async () => {
    const rejected = deferred<void>(), suspended = deferred<void>(), success = deferred<void>();
    const resumes = [rejected.promise, suspended.promise, success.promise];
    class SuspendedContext extends AudioContextDouble {
      state = 'suspended';
      resume = vi.fn(() => resumes.shift()!);
    }
    h.realSound = true; Object.assign(window, { AudioContext: SuspendedContext });
    click(button(render(), 'start'));
    const context = AudioContextDouble.instance as SuspendedContext, sound = h.sounds[0];
    expect(context.resume).toHaveBeenCalledOnce(); // called within the original click
    await flush(); prime(); toPhase('capture');
    expect(context.sources).toHaveLength(0);
    rejected.reject(new Error('autoplay denied')); await flush();
    expect(button(render(), 'sound').props?.['aria-label']).toContain('unavailable');
    click(button(render(), 'sound')); expect(context.resume).toHaveBeenCalledTimes(2);
    suspended.resolve(); await flush();
    expect(button(render(), 'sound').props?.['aria-label']).toContain('unavailable');
    click(button(render(), 'sound')); expect(context.resume).toHaveBeenCalledTimes(3);
    steps(CAPTURE_STEPS); context.state = 'running'; success.resolve(); await flush();
    expect(button(render(), 'sound').props?.['aria-pressed']).toBe(true);
    expect(plays(sound)).toEqual(['lift']); expect(context.sources).toHaveLength(3);
    click(button(render(), 'sound'));
    expect(context.sources.every(source => source.stop.mock.calls.at(-1)?.length === 0)).toBe(true);
  });
});

describe('physical event and sound sequencing', () => {
  it('mixes for 1800 physical steps, waits for contact, then follows every capture, lift, roll and land', async () => {
    await start(); const sound = h.sounds[0], m = h.machines[0] as FakeMachine;
    expect(plays(sound)).toEqual(['mixing']);
    expect(countdown()?.props?.['aria-hidden']).toBe('true');
    expect(countdown()?.props?.children).toContain('30 seconds');
    steps(INITIAL_MIX_STEPS - 1);
    expect(m.attempts).toBe(0); expect(view().props?.drawn).toEqual([]);
    expect(result()).toBeUndefined();
    steps(1 + DEFAULT_MISSES[0] - 1);
    expect(m.captured).toEqual([]);
    expect(status()).toContain('Waiting for a ball');
    expect(plays(sound)).toEqual(['mixing']);
    steps(1);
    const expectedPlays = ['mixing'];
    for (let i = 0; i < 7; i++) {
      expectedPlays.push('capture');
      expect(plays(sound)).toEqual(expectedPlays);
      expect(view().props?.phase).toBe('capturing');
      expect(view().props?.activeIndex).toBe(i);
      expect(view().props?.activeBall).toBe(DEFAULT_IDS[i] + 1);
      expect(view().props?.drawn).toEqual(DEFAULT_IDS.slice(0, i).map(id => id + 1));
      expect(result()).toBeUndefined();
      steps(CAPTURE_STEPS - 1); expect(plays(sound)).toEqual(expectedPlays);
      steps(1); expectedPlays.push('lift'); expect(plays(sound)).toEqual(expectedPlays);
      steps(LIFT_STEPS - 1); expect(plays(sound)).toEqual(expectedPlays);
      steps(1); expectedPlays.push('roll'); expect(plays(sound)).toEqual(expectedPlays);
      steps(ROLL_STEPS - 1); expect(plays(sound)).toEqual(expectedPlays);
      steps(1); expectedPlays.push('land');
      if (i < 6) expectedPlays.push('mixing');
      expect(plays(sound)).toEqual(expectedPlays);
      if (i < 6) {
        expect(view().props?.drawn).toEqual(DEFAULT_IDS.slice(0, i + 1).map(id => id + 1));
        expect(view().props?.phase).toBe('mixing');
        steps(DEFAULT_MISSES[i + 1] + 1);
      }
    }
    expect(m.captured).toEqual(DEFAULT_IDS);
    expect(m.capturedAt).toEqual(expectedCaptureSteps);
    expect(result().draw).toEqual({ main: DEFAULT_IDS.slice(0, 6).map(id => id + 1), bonus: DEFAULT_IDS[6] + 1 });
    expect(view().props?.phase).toBe('ready');
    expect(sound.stop).toHaveBeenCalled(); expect(m.dispose).toHaveBeenCalledOnce();
    expect(h.frames.size).toBe(0); expect(vi.getTimerCount()).toBe(0);
  });

  it.each(['mixing', 'capture', 'lift', 'roll'] as const)('unmutes %s at its actual elapsed phase time', async phase => {
    click(button(render(), 'sound')); await start();
    if (phase === 'mixing') steps(12); else toPhase(phase);
    steps(6); click(button(render(), 'sound'));
    const [kind, elapsed] = h.sounds[0].play.mock.calls[0];
    expect(kind).toBe(phase);
    expect(elapsed).toBeCloseTo((phase === 'mixing' ? 19 : 6) * PHYSICAL_STEP_SECONDS * 1000, 5);
    expect(elapsed).toBeCloseTo(h.now - view().props!.phaseStartedAt, 5);
    expect(h.sounds[0].play).toHaveBeenCalledOnce();
  });

  it('drops long frame stalls rather than inventing 30 seconds of simulation', async () => {
    await start(); const m = h.machines[0] as FakeMachine;
    frame(60000);
    expect(m.steps).toBeLessThanOrEqual(15); expect(m.capture).not.toHaveBeenCalled();
    expect(view().props?.phase).toBe('mixing'); expect(result()).toBeUndefined();
    expect(plays()).toEqual(['mixing']);
  });

  it.each(['skip', 'reduce', 'hide', 'inactive', 'unmount'] as const)('stops real rolling voices on %s without a fabricated landing', async action => {
    h.realSound = true; Object.assign(window, { AudioContext: AudioContextDouble });
    click(button(render(), 'sound')); await start(); toPhase('roll'); steps(5);
    click(button(render(), 'sound'));
    const sound = h.sounds[0], context = AudioContextDouble.instance;
    expect(sound.play.mock.calls[0][0]).toBe('roll');
    expect(sound.play.mock.calls[0][1]).toBeCloseTo(5 * PHYSICAL_STEP_SECONDS * 1000, 5);
    expect(context.sources).toHaveLength(3);
    expect(context.sources[2].frequency.setValueAtTime.mock.calls.map(([frequency]) => frequency)).toEqual([285, 260, 240]);
    const voices = [...context.sources];
    if (action === 'skip') { click(button(render(), 'skip')); vi.runAllTimers(); }
    if (action === 'reduce') setReduce(true);
    if (action === 'hide') setHidden(true);
    if (action === 'inactive') render({ active: false });
    if (action === 'unmount') unmount();
    expect(voices.every(source => source.stop.mock.calls.at(-1)?.length === 0 && source.disconnect.mock.calls.length === 1)).toBe(true);
    expect(plays(sound)).toEqual(['roll']);
    if (action === 'skip') expect(result().draw.bonus).toBe(DEFAULT_IDS[6] + 1);
    if (action === 'unmount') expect(context.close).toHaveBeenCalledOnce();
  });

  it('fast-forward uses the same contacts and plays a real win, but never invents a landing', async () => {
    await start({ bet: winner }); const sound = h.sounds[0], m = h.machines[0] as FakeMachine;
    steps(INITIAL_MIX_STEPS - 10);
    click(button(render({ bet: winner }), 'skip'));
    expect(result()).toBeUndefined(); expect(m.captured).toEqual([]);
    expect(sound.stop).toHaveBeenCalled(); vi.runAllTimers();
    expect(m.captured).toEqual(DEFAULT_IDS);
    expect(m.capturedAt).toEqual(expectedCaptureSteps);
    expect(m.attempts).toBe(7 + DEFAULT_MISSES.reduce((a, b) => a + b, 0));
    expect(result().draw).toEqual({ main: [9, 3, 20, 5, 39, 1], bonus: 28 });
    expect(popup()?.props?.open).toBe(true);
    expect(plays(sound)).toEqual(['mixing', 'win']);
    expect(m.dispose).toHaveBeenCalledOnce(); expect(vi.getTimerCount()).toBe(0);
  });

  it.each([0, 1000, 1803, 1950, 2400])('produces identical physical results when fast-forward starts at step %i', async at => {
    await start(); const m = h.machines[0] as FakeMachine;
    steps(at); const beforeSkip = plays(); skipAndFinish();
    expect(m.captured).toEqual(DEFAULT_IDS);
    expect(m.capturedAt).toEqual(expectedCaptureSteps);
    expect(result().draw).toEqual({ main: [9, 3, 20, 5, 39, 1], bonus: 28 });
    const landingCount = plays().filter((kind: string) => kind === 'land').length;
    expect(landingCount).toBeLessThanOrEqual(m.capturedAt.filter(n => n + CAPTURE_STEPS + LIFT_STEPS + ROLL_STEPS <= at).length);
    expect(plays()).toEqual(beforeSkip);
    const before = plays().length; vi.advanceTimersByTime(60000); expect(plays()).toHaveLength(before);
  });

  it('accepts fast-forward during asynchronous machine initialization without a preselected result', async () => {
    const pending = deferred<PhysicalDrawMachine>(); h.initPromise = pending.promise;
    click(button(render(), 'start')); const sound = h.sounds[0];
    click(button(render(), 'skip')); expect(result()).toBeUndefined();
    expect(h.machines).toHaveLength(0); expect(h.frames.size).toBe(0);
    const m = makeMachine(); pending.resolve(m); await flush(); vi.runAllTimers();
    expect(m.captured).toEqual(DEFAULT_IDS); expect(result().draw.bonus).toBe(28);
    // The physical world never entered audible real-time playback.
    expect(plays(sound)).toEqual([]); expect(m.dispose).toHaveBeenCalledOnce();
  });

  it('stops final real landing voices on redraw and disposes the new mixing voices on unmount', async () => {
    h.realSound = true; Object.assign(window, { AudioContext: AudioContextDouble });
    click(button(render(), 'sound')); await start();
    firstCapture();
    for (let i = 0; i < 6; i++) { steps(CAPTURE_STEPS + LIFT_STEPS + ROLL_STEPS); steps(DEFAULT_MISSES[i + 1] + 1); }
    steps(CAPTURE_STEPS + LIFT_STEPS + 5); click(button(render(), 'sound'));
    const context = AudioContextDouble.instance;
    steps(ROLL_STEPS - 5); const landing = context.sources.slice(3);
    expect(landing).toHaveLength(2); expect(plays()).toEqual(['roll', 'land']);
    await start();
    expect(landing.every(source => source.stop.mock.calls.at(-1)?.length === 0 && source.disconnect.mock.calls.length === 1)).toBe(true);
    const mixing = context.sources.slice(5); expect(mixing).toHaveLength(3);
    unmount();
    expect(mixing.every(source => source.stop.mock.calls.at(-1)?.length === 0 && source.disconnect.mock.calls.length === 1)).toBe(true);
    expect(context.close).toHaveBeenCalledOnce(); expect(h.frames.size).toBe(0);
  });
});

describe('pause, reduced motion and lifecycle', () => {
  it.each(['hidden', 'inactive'] as const)('pauses physics and audio while %s and resumes only the current phase', async reason => {
    await start(); const sound = h.sounds[0], m = h.machines[0] as FakeMachine;
    toPhase('lift'); steps(6); const count = m.steps, stops = sound.stop.mock.calls.length;
    if (reason === 'hidden') setHidden(true); else render({ active: false });
    expect(sound.stop.mock.calls.length).toBeGreaterThan(stops); expect(h.frames.size).toBe(0);
    h.now += 60000; vi.advanceTimersByTime(60000);
    expect(m.steps).toBe(count); expect(view(render({ active: reason !== 'inactive' })).props?.phase).toBe('lifting');
    const before = sound.play.mock.calls.length;
    if (reason === 'hidden') setHidden(false); else render({ active: true });
    expect(sound.play.mock.calls.length).toBe(before + 1);
    expect(sound.play.mock.calls.at(-1)[0]).toBe('lift');
    expect(sound.play.mock.calls.at(-1)[1]).toBeCloseTo(100, 5);
    prime(); steps(3); expect(m.steps).toBe(count + 3);
  });

  it('suspends a requested fast-forward while hidden and resumes it silently', async () => {
    await start(); const sound = h.sounds[0], m = h.machines[0] as FakeMachine;
    setHidden(true); click(button(render(), 'skip')); vi.advanceTimersByTime(5000);
    expect(m.steps).toBe(0); expect(result()).toBeUndefined();
    const before = plays(sound); setHidden(false); vi.runAllTimers();
    expect(m.captured).toEqual(DEFAULT_IDS); expect(plays(sound)).toEqual(before);
    expect(result().draw.bonus).toBe(28);
  });

  it('keeps reduced-motion draws physical and silent, including after the preference switches back', async () => {
    h.reduce = true; await start(); const sound = h.sounds[0], m = h.machines[0] as FakeMachine;
    expect(view().props?.reducedMotion).toBe(true); expect(sound.play).not.toHaveBeenCalled();
    steps(INITIAL_MIX_STEPS - 1); expect(m.attempts).toBe(0);
    setReduce(false); steps(1 + DEFAULT_MISSES[0]);
    expect(view().props?.phase).toBe('capturing'); expect(view().props?.reducedMotion).toBe(true);
    expect(view().props?.drawn).toEqual([]); // capture is not a landing
    finishNormal(); expect(result().draw.bonus).toBe(28); expect(sound.play).not.toHaveBeenCalled();
    await start(); expect(view().props?.reducedMotion).toBe(false);
    expect(plays(sound)).toEqual(['mixing']);
  });

  it.each(['mixing', 'capture', 'lift', 'roll'] as const)('latches reduced motion during %s without prematurely revealing a ball', async phase => {
    await start(); const sound = h.sounds[0];
    if (phase === 'mixing') steps(100); else toPhase(phase);
    const before = [...view().props!.drawn], priorPlays = plays(sound), stops = sound.stop.mock.calls.length;
    setReduce(true); expect(sound.stop.mock.calls.length).toBe(stops + 1);
    expect(view().props?.drawn).toEqual(before); expect(view().props?.reducedMotion).toBe(true);
    setReduce(false); finishNormal();
    expect(plays(sound)).toEqual(priorPlays); expect(result().draw.bonus).toBe(28);
  });

  it('disposes on unmount, cancels the frame and ignores a delayed unlock', async () => {
    const pending = deferred<boolean>(); h.unlocks.push(pending.promise);
    await start(); const sound = h.sounds[0], m = h.machines[0] as FakeMachine;
    steps(200); unmount(); const writes = h.writes, count = m.steps;
    pending.resolve(true); await flush(); h.now += 60000; vi.advanceTimersByTime(60000);
    expect(h.writes).toBe(writes); expect(m.steps).toBe(count); expect(h.frames.size).toBe(0);
    expect(sound.play).not.toHaveBeenCalled(); expect(sound.dispose).toHaveBeenCalledOnce();
    expect(m.dispose).toHaveBeenCalledOnce(); expect(h.listeners.size).toBe(0); expect(h.mediaListener).toBeUndefined();
  });

  it('disposes a machine whose asynchronous initialization completes after unmount', async () => {
    const pending = deferred<PhysicalDrawMachine>(); h.initPromise = pending.promise;
    click(button(render(), 'start')); const sound = h.sounds[0];
    expect(status()).toContain('Initializing'); expect(h.frames.size).toBe(0);
    unmount(); const writes = h.writes, m = makeMachine();
    pending.resolve(m); await flush();
    expect(m.dispose).toHaveBeenCalledOnce(); expect(h.writes).toBe(writes);
    expect(sound.dispose).toHaveBeenCalledOnce(); expect(h.frames.size).toBe(0);
  });
});

describe('winning results and failures', () => {
  it('plays final land and win only for a real winning completion; dismissal stops both', async () => {
    h.realSound = true; Object.assign(window, { AudioContext: AudioContextDouble });
    click(button(render({ bet: winner }), 'sound')); await start({ bet: winner });
    // Silence until the bonus is in flight so actual audio source cleanup is observable.
    firstCapture();
    for (let i = 0; i < 6; i++) { steps(CAPTURE_STEPS + LIFT_STEPS + ROLL_STEPS); steps(DEFAULT_MISSES[i + 1] + 1); }
    steps(CAPTURE_STEPS + LIFT_STEPS + 5); click(button(render({ bet: winner }), 'sound'));
    const context = AudioContextDouble.instance, sound = h.sounds[0];
    steps(ROLL_STEPS - 5);
    expect(plays(sound)).toEqual(['roll', 'land', 'win']);
    expect(popup()?.props?.open).toBe(true); expect(result().hits[1]).toBe(1);
    const final = context.sources.slice(3); expect(final).toHaveLength(6);
    popup()?.props?.onOpenChange(false);
    expect(final.every(source => source.stop.mock.calls.at(-1)?.length === 0 && source.disconnect.mock.calls.length === 1)).toBe(true);
    expect(popup()?.props?.open).toBe(false);
  });

  it.each([null, loser])('never plays win for an unbet or losing normal draw (%s)', async bet => {
    await start({ bet }); const sound = h.sounds[0]; finishNormal();
    expect(popup()?.props?.open).toBe(false);
    expect(plays(sound).filter((kind: string) => kind === 'win')).toEqual([]);
    expect(plays(sound).filter((kind: string) => kind === 'land')).toHaveLength(7);
  });

  it.each([null, loser])('does not invent win or landing for an unbet or losing skipped draw (%s)', async bet => {
    await start({ bet }); const sound = h.sounds[0]; skipAndFinish();
    expect(popup()?.props?.open).toBe(false);
    expect(plays(sound)).toEqual(['mixing']);
    expect(result().draw.bonus).toBe(28);
  });

  it('celebrates a reduced-motion winning draw once without any mechanical sound', async () => {
    h.reduce = true;
    await start({ bet: winner }); const sound = h.sounds[0];
    finishNormal();
    expect(popup()?.props?.open).toBe(true);
    expect(plays(sound)).toEqual(['win']);
    popup()?.props?.onOpenChange(false);
    expect(sound.stop).toHaveBeenCalled();
  });

  it('keeps a skipped winning draw muted while preserving its celebration', async () => {
    click(button(render({ bet: winner }), 'sound')); await start({ bet: winner });
    skipAndFinish(); expect(popup()?.props?.open).toBe(true); expect(h.sounds).toHaveLength(0);
    click(button(render({ bet: winner }), 'sound'));
    expect(plays()).toEqual(['win']);
  });

  it('plays a zero-payout qualifying win after a skip, with no fake landing', async () => {
    const zeroPrizes = { ...defaultPrizes, 1: 0 };
    await start({ bet: winner, prizes: zeroPrizes }); const sound = h.sounds[0]; skipAndFinish();
    expect(result().hits[1]).toBe(1); expect(result().payout).toBe(0);
    expect(popup()?.props?.open).toBe(true); expect(plays(sound)).toEqual(['mixing', 'win']);
  });

  it('snapshots the entry and prizes before asynchronous initialization', async () => {
    const numbers = [...(winner as Extract<Bet, { kind: 'single' }>).numbers];
    const bet: Bet = { kind: 'single', numbers, stake: 10 }, prizes = { ...defaultPrizes };
    const pending = deferred<PhysicalDrawMachine>(); h.initPromise = pending.promise;
    click(button(render({ bet, prizes }), 'start'));
    numbers[0] = 49; prizes[1] = 1;
    const m = makeMachine(); pending.resolve(m); await flush(); prime(); finishNormal();
    expect(result().bet.numbers).toEqual([9, 3, 20, 5, 39, 1]);
    expect(result().payout).toBe(1000000); expect(result().hits[1]).toBe(1);
    expect(plays().slice(-2)).toEqual(['land', 'win']);
  });

  it('plays only the remaining win after late unlock and nothing after dismissal', async () => {
    const pending = deferred<boolean>(); h.unlocks.push(pending.promise);
    await start({ bet: winner }); const sound = h.sounds[0]; finishNormal();
    expect(popup()?.props?.open).toBe(true); expect(sound.play).not.toHaveBeenCalled();
    h.now += 200; pending.resolve(true); await flush();
    expect(sound.play.mock.calls[0][0]).toBe('win'); expect(sound.play.mock.calls[0][1]).toBeCloseTo(200, 5);
    expect(plays(sound)).toEqual(['win']); popup()?.props?.onOpenChange(false);
    expect(sound.stop).toHaveBeenCalled();
  });

  it('does not play delayed win after its celebration has been dismissed', async () => {
    const pending = deferred<boolean>(); h.unlocks.push(pending.promise);
    await start({ bet: winner }); const sound = h.sounds[0]; finishNormal();
    popup()?.props?.onOpenChange(false); pending.resolve(true); await flush();
    expect(sound.play).not.toHaveBeenCalled();
  });

  it.each(['during', 'after'] as const)('handles a winning skip when unlock resolves %s fast-forward', async when => {
    const pending = deferred<boolean>(); h.unlocks.push(pending.promise);
    await start({ bet: winner }); const sound = h.sounds[0];
    click(button(render({ bet: winner }), 'skip'));
    if (when === 'during') { pending.resolve(true); await flush(); expect(sound.play).not.toHaveBeenCalled(); }
    vi.runAllTimers(); expect(popup()?.props?.open).toBe(true);
    if (when === 'after') { h.now += 200; pending.resolve(true); await flush(); }
    expect(plays(sound)).toEqual(['win']);
    if (when === 'after') expect(sound.play.mock.calls[0][1]).toBeCloseTo(200, 5);
  });

  it('keeps a reduced-motion win silent on completion but permits an explicit unmute of the open celebration', async () => {
    h.reduce = true; click(button(render({ bet: winner }), 'sound')); await start({ bet: winner }); finishNormal();
    expect(popup()?.props?.open).toBe(true); expect(h.sounds).toHaveLength(0);
    click(button(render({ bet: winner }), 'sound'));
    expect(plays()).toEqual(['win']); click(button(render(), 'sound'));
    expect(h.sounds[0].stop).toHaveBeenCalled();
  });

  it.each(['init', 'step', 'invalid', 'duplicate', 'crypto'] as const)('stops sound and creates no result on %s failure, then redraws cleanly', async failure => {
    if (failure === 'init') h.failInit = true;
    if (failure === 'step') h.failStep = 10;
    if (failure === 'invalid') h.ids[0] = 49;
    if (failure === 'duplicate') h.ids[1] = h.ids[0];
    if (failure === 'crypto') vi.stubGlobal('crypto', { getRandomValues: () => { throw new Error('no crypto'); } });
    click(button(render(), 'start')); const sound = h.sounds[0]; await flush();
    if (h.frames.size) { prime(); for (let i = 0; i < 12000 && h.frames.size; i++) frame(); }
    expect(find(render(), node => node.props?.role === 'alert')?.props?.children).toContain('no result');
    expect(result()).toBeUndefined(); expect(view().props?.drawn).toEqual([]);
    expect(sound.stop).toHaveBeenCalled();
    const before = plays(sound).length; vi.advanceTimersByTime(60000); expect(plays(sound)).toHaveLength(before);
    h.failInit = false; h.failStep = 0; h.ids = [...DEFAULT_IDS];
    vi.stubGlobal('crypto', { getRandomValues: (array: Uint32Array) => { array[0] = 123; return array; } });
    await start(); expect(plays(sound).at(-1)).toBe('mixing');
    skipAndFinish(); expect(result().draw.bonus).toBe(28);
    expect(plays(sound).filter((kind: string) => kind === 'win')).toEqual([]);
  });

  it('times out on an empty inlet without fabricating a result or landing', async () => {
    h.misses = [INLET_TIMEOUT_STEPS + 1]; await start(); const m = h.machines[0] as FakeMachine, sound = h.sounds[0];
    steps(INITIAL_MIX_STEPS + INLET_TIMEOUT_STEPS - 1);
    expect(find(render(), node => node.props?.role === 'alert')?.props?.children).toContain('inlet failed');
    expect(m.captured).toEqual([]); expect(result()).toBeUndefined();
    expect(plays(sound).length).toBeGreaterThan(1);
    expect(plays(sound).every((kind: string) => kind === 'mixing')).toBe(true);
    const elapsedValues = sound.play.mock.calls.map((args: unknown[]) => args[1]).filter((value: unknown) => typeof value === 'number');
    expect(elapsedValues.length).toBeGreaterThan(1);
    expect(elapsedValues.every((value: number) => value >= 0 && value < 32_000)).toBe(true);
    expect(m.dispose).toHaveBeenCalledOnce(); expect(sound.stop).toHaveBeenCalled(); expect(h.frames.size).toBe(0);
  });
});
