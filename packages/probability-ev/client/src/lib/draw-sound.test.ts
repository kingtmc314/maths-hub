import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { DrawSound } from './draw-sound';
import { drawTimeline } from './draw-timeline';

class FakeParam {
  value = 0;
  setValueAtTime = vi.fn();
  linearRampToValueAtTime = vi.fn();
  exponentialRampToValueAtTime = vi.fn();
}
class FakeNode {
  connect = vi.fn();
  disconnect = vi.fn();
}
class FakeGain extends FakeNode { gain = new FakeParam(); }
class FakeFilter extends FakeNode { type = ''; frequency = new FakeParam(); }
class FakeSource extends FakeNode {
  onended: (() => void) | null = null;
  start = vi.fn();
  stop = vi.fn();
  frequency = new FakeParam();
  type = '';
  buffer: unknown;
  loop = false;
}
class FakeAudioContext {
  static instances: FakeAudioContext[] = [];
  static resumeImpl: ((context: FakeAudioContext) => Promise<void>) | undefined;
  state = 'suspended';
  currentTime = 10;
  sampleRate = 800;
  destination = new FakeNode();
  sources: FakeSource[] = [];
  gains: FakeGain[] = [];
  filters: FakeFilter[] = [];
  resume = vi.fn(() => {
    if (FakeAudioContext.resumeImpl) return FakeAudioContext.resumeImpl(this);
    this.state = 'running';
    return Promise.resolve();
  });
  close = vi.fn(() => { this.state = 'closed'; return Promise.resolve(); });
  constructor() { FakeAudioContext.instances.push(this); }
  createGain() { const node = new FakeGain(); this.gains.push(node); return node; }
  createOscillator() { const node = new FakeSource(); this.sources.push(node); return node; }
  createBufferSource() { const node = new FakeSource(); this.sources.push(node); return node; }
  createBiquadFilter() { const node = new FakeFilter(); this.filters.push(node); return node; }
  createBuffer(_channels: number, length: number) { return { getChannelData: () => new Float32Array(length) }; }
}
function deferred<T>() {
  let resolve!: (value: T) => void;
  let reject!: (reason?: unknown) => void;
  const promise = new Promise<T>((yes, no) => { resolve = yes; reject = no; });
  return { promise, resolve, reject };
}

// Evaluate the scheduled Web Audio automation, including interpolated ramps.
function valueAtTime(param: FakeParam, time: number): number {
  const events = [
    ...param.setValueAtTime.mock.calls.map(([value, at], i) => ({ value, at, type: 'set', order: param.setValueAtTime.mock.invocationCallOrder[i] })),
    ...param.linearRampToValueAtTime.mock.calls.map(([value, at], i) => ({ value, at, type: 'linear', order: param.linearRampToValueAtTime.mock.invocationCallOrder[i] })),
    ...param.exponentialRampToValueAtTime.mock.calls.map(([value, at], i) => ({ value, at, type: 'exponential', order: param.exponentialRampToValueAtTime.mock.invocationCallOrder[i] })),
  ].sort((a, b) => a.at - b.at || a.order - b.order);
  let value = param.value;
  let previousTime = 0;
  for (const event of events) {
    if (event.at > time) {
      if (event.type === 'set') return value;
      const fraction = (time - previousTime) / (event.at - previousTime);
      if (event.type === 'linear') return value + (event.value - value) * fraction;
      return value * (event.value / value) ** fraction;
    }
    value = event.value;
    previousTime = event.at;
  }
  return value;
}

function envelopeFor(source: FakeSource): FakeParam {
  let node: FakeNode | undefined = source;
  while (node && !(node instanceof FakeGain)) node = node.connect.mock.calls[0]?.[0] as FakeNode | undefined;
  if (!(node instanceof FakeGain)) throw new Error('Source has no gain envelope');
  return node.gain;
}

beforeEach(() => {
  FakeAudioContext.instances = [];
  FakeAudioContext.resumeImpl = undefined;
  vi.stubGlobal('window', { AudioContext: FakeAudioContext });
});
afterEach(() => { vi.unstubAllGlobals(); vi.restoreAllMocks(); });

describe('draw sound synthesizer', () => {
  it('resumes only remaining rolling contacts, and skips obsolete short phases', async () => {
    const random = vi.spyOn(Math, 'random');
    const sound = new DrawSound();
    expect(await sound.unlockFromGesture()).toBe(true);
    const context = FakeAudioContext.instances[0];

    sound.play('roll', 85);
    const [friction, contacts, body] = context.sources;
    expect(friction.stop.mock.calls[0][0]).toBeCloseTo(10.705);
    expect(contacts.start.mock.calls[0][0]).toBeCloseTo(10.14);
    expect(body.frequency.setValueAtTime.mock.calls.map(([frequency]) => frequency)).toEqual([285, 260, 240]);
    expect(body.frequency.setValueAtTime.mock.calls.map(([, at]) => at)).toEqual([
      expect.closeTo(10.14), expect.closeTo(10.345), expect.closeTo(10.575),
    ]);
    expect(context.sources.every(source => source.stop.mock.calls[0][0] < 10.765)).toBe(true);
    sound.stop();

    const beforeCapture = context.sources.length;
    sound.play('capture', 300);
    const capture = context.sources.slice(beforeCapture);
    expect(capture).toHaveLength(2);
    expect(capture[1].frequency.setValueAtTime.mock.calls).toEqual([[245, expect.closeTo(10.13)]]);
    sound.stop();
    const beforeLift = context.sources.length;
    sound.play('lift', 300);
    const lift = context.sources.slice(beforeLift);
    expect(lift).toHaveLength(2); // motor and friction; the engagement click is past
    expect(lift.every(source => source.stop.mock.calls[0][0] <= 10.52)).toBe(true);
    sound.stop();

    const beforeLate = context.sources.length;
    sound.play('capture', 640);
    sound.play('lift', 840);
    sound.play('roll', 840);
    expect(context.sources).toHaveLength(beforeLate);
    expect(random).not.toHaveBeenCalled();
    sound.dispose();
  });

  it('resumes the mix tap schedule instead of restarting it and drops past win notes', async () => {
    const sound = new DrawSound();
    expect(await sound.unlockFromGesture()).toBe(true);
    const context = FakeAudioContext.instances[0];
    sound.play('mixing');
    const originalTaps = envelopeFor(context.sources[2]).linearRampToValueAtTime.mock.calls
      .filter(([level]) => level === 0.018).map(([, at]) => at);
    sound.stop();

    sound.play('mixing', 20000);
    const resumed = context.sources.slice(3);
    expect(resumed).toHaveLength(3);
    expect(resumed.every(source => source.stop.mock.calls[0][0] === 22)).toBe(true);
    const resumedTaps = envelopeFor(resumed[2]).linearRampToValueAtTime.mock.calls
      .filter(([level]) => level === 0.018).map(([, at]) => at);
    const remaining = originalTaps.filter(at => at - 0.008 >= 30);
    expect(resumedTaps).toHaveLength(remaining.length);
    remaining.forEach((at, i) => expect(resumedTaps[i]).toBeCloseTo(at - 20));
    sound.stop();

    const beforeWin = context.sources.length;
    sound.play('win', 200);
    const notes = context.sources.slice(beforeWin);
    expect(notes).toHaveLength(2);
    expect(notes.map(note => note.frequency.setValueAtTime.mock.calls[0][0])).toEqual([392, 523.25]);
    expect(notes.map(note => note.start.mock.calls[0][0])).toEqual([expect.closeTo(10.08), expect.closeTo(10.22)]);
    sound.stop();
    sound.play('win', 421);
    expect(context.sources).toHaveLength(beforeWin + 2);
    sound.dispose();
  });

  it('constructs and resumes synchronously in the gesture, then confirms success and reuses the context', async () => {
    const sound = new DrawSound();
    sound.play('mixing');
    expect(FakeAudioContext.instances).toHaveLength(0);
    const result = sound.unlockFromGesture();
    expect(FakeAudioContext.instances).toHaveLength(1);
    const context = FakeAudioContext.instances[0];
    expect(context.resume).toHaveBeenCalledTimes(1);
    expect(await result).toBe(true);
    expect(sound.unlockFromGesture()).toBe(true);
    expect(FakeAudioContext.instances).toHaveLength(1);
    expect(context.resume).toHaveBeenCalledTimes(1);
    sound.dispose();
    sound.dispose();
    expect(context.close).toHaveBeenCalledTimes(1);
    expect(sound.unlockFromGesture()).toBe(false);
  });

  it('supports webkitAudioContext and handles unsupported or throwing audio APIs', async () => {
    vi.stubGlobal('window', { webkitAudioContext: FakeAudioContext });
    const webkit = new DrawSound();
    expect(await webkit.unlockFromGesture()).toBe(true);
    webkit.dispose();
    vi.stubGlobal('window', {});
    const unsupported = new DrawSound();
    expect(unsupported.unlockFromGesture()).toBe(false);
    expect(() => { unsupported.play('land'); unsupported.play('win'); unsupported.stop(); unsupported.dispose(); }).not.toThrow();
    vi.stubGlobal('window', { AudioContext: class { constructor() { throw new Error('blocked'); } } });
    expect(new DrawSound().unlockFromGesture()).toBe(false);
    vi.stubGlobal('window', { AudioContext: FakeAudioContext });
    FakeAudioContext.resumeImpl = () => { throw new Error('blocked'); };
    expect(new DrawSound().unlockFromGesture()).toBe(false);
  });

  it('reports async rejection or a still-suspended/interrupted resolve as failure and allows retry', async () => {
    const attempt = deferred<void>();
    FakeAudioContext.resumeImpl = () => attempt.promise;
    const sound = new DrawSound();
    const result = sound.unlockFromGesture();
    const context = FakeAudioContext.instances[0];
    expect(context.resume).toHaveBeenCalledTimes(1);
    attempt.reject(new Error('not allowed'));
    expect(await result).toBe(false);
    expect(context.sources).toHaveLength(0);
    FakeAudioContext.resumeImpl = () => Promise.resolve();
    expect(await sound.unlockFromGesture()).toBe(false);
    context.state = 'interrupted';
    expect(await sound.unlockFromGesture()).toBe(false);
    FakeAudioContext.resumeImpl = undefined;
    expect(await sound.unlockFromGesture()).toBe(true);
    expect(context.resume).toHaveBeenCalledTimes(4);
    sound.play('capture');
    expect(context.sources).toHaveLength(2);
    sound.dispose();
  });

  it('never queues voices while suspended or interrupted, including while resume is pending', async () => {
    const attempt = deferred<void>();
    FakeAudioContext.resumeImpl = () => attempt.promise;
    const sound = new DrawSound();
    const result = sound.unlockFromGesture();
    const context = FakeAudioContext.instances[0];
    for (const kind of ['mixing', 'capture', 'lift', 'roll', 'land', 'win'] as const) sound.play(kind);
    expect(context.sources).toHaveLength(0);
    context.state = 'interrupted';
    sound.play('mixing');
    sound.play('win');
    expect(context.sources).toHaveLength(0);
    context.state = 'running';
    attempt.resolve();
    expect(await result).toBe(true);
    expect(context.sources).toHaveLength(0);
    sound.play('capture');
    expect(context.sources).toHaveLength(2);
    sound.stop();
    context.state = 'suspended';
    sound.play('land');
    sound.play('win');
    expect(context.sources).toHaveLength(2);
    sound.dispose();
  });

  it('does not report success after disposal while resume is pending', async () => {
    const attempt = deferred<void>();
    FakeAudioContext.resumeImpl = () => attempt.promise;
    const sound = new DrawSound();
    const result = sound.unlockFromGesture();
    const context = FakeAudioContext.instances[0];
    sound.dispose();
    context.state = 'running';
    attempt.resolve();
    expect(await result).toBe(false);
    sound.play('mixing');
    expect(context.sources).toHaveLength(0);
    expect(context.close).toHaveBeenCalledTimes(1);
  });

  it('synthesizes distinct finite phases without consuming the lottery RNG', async () => {
    const random = vi.spyOn(Math, 'random');
    const sound = new DrawSound();
    expect(await sound.unlockFromGesture()).toBe(true);
    const context = FakeAudioContext.instances[0];
    for (const phase of ['mixing', 'capture', 'lift', 'roll', 'land'] as const) {
      const previousCount = context.sources.length;
      sound.play(phase);
      const sources = context.sources.slice(previousCount);
      expect(sources.length).toBeGreaterThan(0);
      for (const source of sources) {
        expect(source.start).toHaveBeenCalledTimes(1);
        expect(source.stop).toHaveBeenCalledTimes(1);
        expect(source.stop.mock.calls[0][0]).toBeLessThanOrEqual(context.currentTime + (phase === 'mixing' ? 32 : 0.85));
      }
      sound.stop();
    }
    expect(random).not.toHaveBeenCalled();
    sound.dispose();
  });

  it('fits each mechanical phase within the actual timeline with a faded tail', async () => {
    const events = drawTimeline();
    const sound = new DrawSound();
    expect(await sound.unlockFromGesture()).toBe(true);
    const context = FakeAudioContext.instances[0];
    const phases = [
      { kind: 'capture' as const, interval: events[1].at - events[0].at, voices: 2 },
      { kind: 'lift' as const, interval: events[2].at - events[1].at, voices: 3 },
      { kind: 'roll' as const, interval: events[3].at - events[2].at, voices: 3 },
      { kind: 'land' as const, interval: events[4].at - events[3].at, voices: 2 },
    ];
    for (const { kind, interval, voices } of phases) {
      const before = context.sources.length;
      sound.play(kind);
      const sources = context.sources.slice(before);
      expect(sources).toHaveLength(voices);
      const boundary = context.currentTime + interval / 1000;
      for (const source of sources) {
        const end = source.stop.mock.calls[0][0];
        expect(end).toBeLessThan(boundary);
        // With normal phase transitions there is no live tail for stop() to cut.
        expect(valueAtTime(envelopeFor(source), end)).toBeCloseTo(0.0001, 6);
        expect(valueAtTime(envelopeFor(source), boundary)).toBeCloseTo(0.0001, 6);
      }
      sound.stop();
    }
    sound.dispose();
  });

  it('uses damped, varied contacts with a softer rebound and rolling friction rather than long pitch sweeps', async () => {
    const sound = new DrawSound();
    expect(await sound.unlockFromGesture()).toBe(true);
    const context = FakeAudioContext.instances[0];

    sound.play('capture');
    const [captureNoise, captureBody] = context.sources;
    expect(captureNoise.buffer).toBeTruthy();
    expect(context.filters[0].type).toBe('lowpass');
    expect(captureBody.type).toBe('sine');
    expect(captureBody.frequency.exponentialRampToValueAtTime).not.toHaveBeenCalled();
    const captureLevels = envelopeFor(captureNoise).linearRampToValueAtTime.mock.calls.map(([level]) => level);
    expect(captureLevels).toHaveLength(4); // quiet bed plus three contacts
    expect(captureLevels[0]).toBeLessThan(Math.min(...captureLevels.slice(1)));
    expect(new Set(captureLevels.slice(1)).size).toBeGreaterThan(1);
    expect(captureNoise.start).toHaveBeenCalledWith(context.currentTime);
    expect(captureNoise.stop.mock.calls[0][0] - context.currentTime).toBeCloseTo(0.61);
    expect(valueAtTime(envelopeFor(captureNoise), context.currentTime + 0.35)).toBeCloseTo(captureLevels[0]);
    sound.stop();

    const beforeRoll = context.sources.length;
    sound.play('roll');
    const [friction, contacts, body] = context.sources.slice(beforeRoll);
    expect(friction.buffer).toBeTruthy();
    expect(friction.loop).toBe(true);
    expect(friction.stop.mock.calls[0][0] - friction.start.mock.calls[0][0]).toBeCloseTo(0.79);
    const contactsGain = envelopeFor(contacts);
    const attacks = contactsGain.linearRampToValueAtTime.mock.calls;
    expect(attacks).toHaveLength(4);
    expect(attacks.map(([level]) => level)).toEqual([...attacks.map(([level]) => level)].sort((a, b) => b - a));
    const gaps = attacks.slice(1).map(([, at], i) => at - attacks[i][1]);
    expect(gaps[1]).toBeGreaterThan(gaps[0]);
    expect(gaps[2]).toBeGreaterThan(gaps[1]);
    expect(body.frequency.exponentialRampToValueAtTime).not.toHaveBeenCalled();
    expect(captureNoise.buffer).toBe(friction.buffer); // one local, reusable noise buffer
    sound.stop();

    const beforeLand = context.sources.length;
    sound.play('land');
    const landingNoise = context.sources[beforeLand];
    const landingLevels = envelopeFor(landingNoise).linearRampToValueAtTime.mock.calls.map(([level]) => level);
    expect(landingLevels).toHaveLength(2);
    expect(landingLevels[1]).toBeLessThan(landingLevels[0] / 2);
    sound.dispose();
  });

  it('does not anticipate the final landing and bounds overlapping land and mix levels', async () => {
    const sound = new DrawSound();
    expect(await sound.unlockFromGesture()).toBe(true);
    const context = FakeAudioContext.instances[0];
    const events = drawTimeline();
    const finalRoll = events[26];
    const finalLand = events[27];
    expect([finalRoll.kind, finalLand.kind, finalLand.index]).toEqual(['roll', 'land', 6]);
    sound.play('roll');
    expect(context.sources).toHaveLength(3);
    const deadline = context.currentTime + (finalLand.at - finalRoll.at) / 1000;
    for (const source of context.sources) {
      expect(source.stop.mock.calls[0][0]).toBeLessThan(deadline);
      expect(valueAtTime(envelopeFor(source), deadline)).toBeCloseTo(0.0001, 6);
    }
    sound.stop();

    const beforeLand = context.sources.length;
    sound.play('land');
    sound.play('mixing'); // As LiveDraw does between the first six balls.
    const overlapping = context.sources.slice(beforeLand);
    expect(overlapping).toHaveLength(5);
    // Conservative instantaneous gain bound, including the output gain.
    for (let offset = 0; offset <= 0.75; offset += 0.005) {
      const sum = overlapping.reduce((total, source) => total + valueAtTime(envelopeFor(source), context.currentTime + offset), 0);
      expect(sum * context.gains[0].gain.value).toBeLessThan(0.08);
    }
    sound.dispose();
  });

  it('silently cleans up when scheduling a later mechanical layer fails', async () => {
    const sound = new DrawSound();
    expect(await sound.unlockFromGesture()).toBe(true);
    const context = FakeAudioContext.instances[0];
    vi.spyOn(context, 'createOscillator').mockImplementationOnce(() => { throw new Error('resonator unavailable'); });
    expect(() => sound.play('roll')).not.toThrow();
    // Both already-scheduled and just-created sources are released; no future
    // collision remains queued even when the final resonator fails to create.
    expect(context.sources).toHaveLength(2);
    for (const source of context.sources) {
      expect(source.stop).toHaveBeenCalledTimes(2);
      expect(source.stop.mock.calls[1]).toEqual([]);
      expect(source.disconnect).toHaveBeenCalledTimes(1);
      expect(source.onended).toBeNull();
    }
    expect(() => sound.dispose()).not.toThrow();
  });

  it('keeps a quiet motor and moving-ball texture audible throughout a 30-second mix, with a finite cap', async () => {
    const random = vi.spyOn(Math, 'random');
    const sound = new DrawSound();
    expect(await sound.unlockFromGesture()).toBe(true);
    const context = FakeAudioContext.instances[0];
    sound.play('mixing');
    expect(context.sources).toHaveLength(3);
    const [noise, motor, taps] = context.sources;
    expect(noise.loop).toBe(true);
    expect(context.filters[0].type).toBe('lowpass');
    expect(context.filters[0].frequency.value).toBe(340);
    expect(motor.type).toBe('sine');
    expect(taps.type).toBe('sine');
    for (const source of context.sources) {
      expect(source.start).toHaveBeenCalledWith(10);
      expect(source.stop).toHaveBeenCalledWith(42);
    }
    const [output, noiseEnvelope, motorEnvelope, tapEnvelope] = context.gains;
    expect(output.gain.value).toBeLessThanOrEqual(0.4);
    for (const offset of [0.1, 0.5, 1, 5, 15, 25, 29.9, 30, 31.8]) {
      expect(valueAtTime(noiseEnvelope.gain, 10 + offset)).toBeGreaterThanOrEqual(0.02);
      expect(valueAtTime(noiseEnvelope.gain, 10 + offset)).toBeLessThanOrEqual(0.032);
      expect(valueAtTime(motorEnvelope.gain, 10 + offset)).toBeCloseTo(0.018);
    }
    // There are also quiet individual ball taps near both ends of the mix.
    expect(tapEnvelope.gain.linearRampToValueAtTime.mock.calls.some(([level, at]) => level === 0.018 && at < 11)).toBe(true);
    expect(tapEnvelope.gain.linearRampToValueAtTime.mock.calls.some(([level, at]) => level === 0.018 && at > 40 && at < 42)).toBe(true);
    expect(random).not.toHaveBeenCalled();
    sound.dispose();
  });

  it('deduplicates mixing, bounds all voices and permits a fresh mix after natural completion', async () => {
    const sound = new DrawSound();
    expect(await sound.unlockFromGesture()).toBe(true);
    const context = FakeAudioContext.instances[0];
    sound.play('mixing');
    for (let i = 0; i < 100; i++) sound.play('mixing');
    expect(context.sources).toHaveLength(3);
    // Other accidental repeated notifications cannot accumulate unbounded voices either.
    for (let i = 0; i < 100; i++) sound.play('capture');
    expect(context.sources.length).toBeLessThanOrEqual(24);
    expect(context.sources.length).toBeGreaterThan(3);
    const oldSources = [...context.sources];
    for (const source of oldSources) source.onended?.();
    expect(oldSources.every(source => source.disconnect.mock.calls.length === 1)).toBe(true);
    sound.play('mixing');
    expect(context.sources).toHaveLength(oldSources.length + 3);
    sound.stop();
    expect(oldSources.every(source => source.stop.mock.calls.length === 1)).toBe(true);
    sound.dispose();
  });

  it('immediately stops and releases a short mix or a 30-second mix, without affecting later sounds', async () => {
    const sound = new DrawSound();
    expect(await sound.unlockFromGesture()).toBe(true);
    const context = FakeAudioContext.instances[0];
    sound.play('land');
    sound.play('mixing'); // The short between-ball mix may overlap the landing.
    const firstSources = [...context.sources];
    const firstNodes = [...context.gains.slice(1), ...context.filters];
    context.currentTime += 0.2;
    sound.stop(); // Also models muting, skipping or starting another draw.
    for (const source of firstSources) {
      expect(source.stop).toHaveBeenCalledTimes(2);
      expect(source.stop.mock.calls[1]).toEqual([]);
      expect(source.disconnect).toHaveBeenCalledTimes(1);
      expect(source.onended).toBeNull();
    }
    for (const node of firstNodes) expect(node.disconnect).toHaveBeenCalledTimes(1);
    sound.stop();
    expect(firstSources.every(source => source.stop.mock.calls.length === 2)).toBe(true);

    const previousGainCount = context.gains.length;
    const previousFilterCount = context.filters.length;
    sound.play('mixing'); // Re-enabling sound or starting a new draw.
    const nextSources = context.sources.slice(firstSources.length);
    const nextGains = context.gains.slice(previousGainCount);
    const nextFilters = context.filters.slice(previousFilterCount);
    context.currentTime += 30;
    sound.dispose(); // Unmount while the pre-mix is still running.
    for (const source of nextSources) {
      expect(source.stop).toHaveBeenCalledTimes(2);
      expect(source.stop.mock.calls[1]).toEqual([]);
      expect(source.disconnect).toHaveBeenCalledTimes(1);
      expect(source.onended).toBeNull();
    }
    for (const node of [...nextGains, ...nextFilters]) expect(node.disconnect).toHaveBeenCalledTimes(1);
    expect(context.close).toHaveBeenCalledTimes(1);
    sound.play('mixing');
    expect(context.sources).toHaveLength(firstSources.length + 3);
  });

  it('recovers from partially scheduled mixing and can play a win after stopping a mix', async () => {
    const sound = new DrawSound();
    expect(await sound.unlockFromGesture()).toBe(true);
    const context = FakeAudioContext.instances[0];
    vi.spyOn(context, 'createOscillator').mockImplementationOnce(() => { throw new Error('not supported'); });
    expect(() => sound.play('mixing')).not.toThrow();
    expect(context.sources).toHaveLength(1);
    expect(context.sources[0].stop).toHaveBeenCalledTimes(2);
    expect(context.sources[0].stop.mock.calls[1]).toEqual([]);
    expect(context.sources[0].disconnect).toHaveBeenCalledTimes(1);
    sound.play('mixing');
    expect(context.sources).toHaveLength(4);
    sound.stop();
    sound.play('win');
    expect(context.sources).toHaveLength(8);
    expect(context.sources.slice(4).every(source => source.type === 'sine')).toBe(true);
    sound.dispose();
  });

  it('schedules a quiet, finite major chime for a win without consuming randomness', async () => {
    const random = vi.spyOn(Math, 'random');
    const sound = new DrawSound();
    sound.play('win');
    expect(FakeAudioContext.instances).toHaveLength(0);
    expect(await sound.unlockFromGesture()).toBe(true);
    const context = FakeAudioContext.instances[0];
    const createBuffer = vi.spyOn(context, 'createBuffer');
    sound.play('win');
    expect(context.sources).toHaveLength(4);
    expect(context.filters).toHaveLength(0);
    expect(createBuffer).not.toHaveBeenCalled();
    expect(random).not.toHaveBeenCalled();
    const frequencies = [261.63, 329.63, 392, 523.25];
    const offsets = [0, 0.14, 0.28, 0.42];
    const durations = [0.48, 0.5, 0.56, 0.9];
    for (const [index, source] of context.sources.entries()) {
      expect(source.type).toBe('sine');
      expect(source.frequency.setValueAtTime).toHaveBeenCalledWith(frequencies[index], 10 + offsets[index]);
      expect(source.start).toHaveBeenCalledTimes(1);
      expect(source.start).toHaveBeenCalledWith(10 + offsets[index]);
      expect(source.stop).toHaveBeenCalledTimes(1);
      expect(source.stop.mock.calls[0][0]).toBeCloseTo(10 + offsets[index] + durations[index]);
      const envelope = context.gains[index + 1]; // The first gain is the shared output.
      expect(envelope.gain.linearRampToValueAtTime.mock.calls[0][0]).toBeLessThanOrEqual(0.055);
      expect(envelope.gain.exponentialRampToValueAtTime).toHaveBeenLastCalledWith(0.0001, 10 + offsets[index] + durations[index]);
    }
    const end = context.sources[3].stop.mock.calls[0][0];
    expect(end - context.currentTime).toBeGreaterThanOrEqual(1);
    expect(end - context.currentTime).toBeLessThanOrEqual(1.5);
    sound.dispose();
  });

  it('immediately stops and disconnects all win notes, including future notes, on stop and dispose', async () => {
    const sound = new DrawSound();
    expect(await sound.unlockFromGesture()).toBe(true);
    const context = FakeAudioContext.instances[0];
    sound.play('win');
    const firstNotes = [...context.sources];
    const firstEnvelopes = context.gains.slice(1);
    expect(firstNotes.some(source => source.start.mock.calls[0][0] > context.currentTime)).toBe(true);
    sound.stop();
    for (const source of firstNotes) {
      expect(source.stop).toHaveBeenCalledTimes(2);
      expect(source.stop.mock.calls[1]).toEqual([]);
      expect(source.disconnect).toHaveBeenCalledTimes(1);
      expect(source.onended).toBeNull();
    }
    for (const envelope of firstEnvelopes) expect(envelope.disconnect).toHaveBeenCalledTimes(1);
    sound.play('win');
    const nextNotes = context.sources.slice(firstNotes.length);
    const nextEnvelopes = context.gains.slice(firstEnvelopes.length + 1);
    sound.dispose();
    for (const source of nextNotes) {
      expect(source.stop).toHaveBeenCalledTimes(2);
      expect(source.stop.mock.calls[1]).toEqual([]);
      expect(source.disconnect).toHaveBeenCalledTimes(1);
      expect(source.onended).toBeNull();
    }
    for (const envelope of nextEnvelopes) expect(envelope.disconnect).toHaveBeenCalledTimes(1);
    expect(firstNotes.every(source => source.stop.mock.calls.length === 2)).toBe(true);
    expect(context.close).toHaveBeenCalledTimes(1);
    sound.play('win');
    expect(context.sources).toHaveLength(8);
  });

  it('cleans up a partially scheduled win and handles rejected audio promises', async () => {
    const sound = new DrawSound();
    expect(await sound.unlockFromGesture()).toBe(true);
    const context = FakeAudioContext.instances[0];
    const createOscillator = context.createOscillator.bind(context);
    vi.spyOn(context, 'createOscillator')
      .mockImplementationOnce(createOscillator)
      .mockImplementationOnce(createOscillator)
      .mockImplementationOnce(() => { throw new Error('not supported'); });
    expect(() => sound.play('win')).not.toThrow();
    expect(context.sources).toHaveLength(2);
    for (const source of context.sources) {
      expect(source.stop).toHaveBeenCalledTimes(2);
      expect(source.stop.mock.calls[1]).toEqual([]);
      expect(source.disconnect).toHaveBeenCalledTimes(1);
    }
    context.close.mockImplementation(() => Promise.reject(new Error('close failed')));
    expect(() => sound.dispose()).not.toThrow();
    await Promise.resolve();

    FakeAudioContext.resumeImpl = () => Promise.reject(new Error('resume failed'));
    const rejected = new DrawSound();
    expect(await rejected.unlockFromGesture()).toBe(false);
    const rejectedContext = FakeAudioContext.instances[1];
    rejected.play('win');
    expect(rejectedContext.sources).toHaveLength(0);
    rejected.dispose();
  });

  it('stops and disconnects all current and future voices and never carries them into the next draw', async () => {
    const sound = new DrawSound();
    expect(await sound.unlockFromGesture()).toBe(true);
    const context = FakeAudioContext.instances[0];
    sound.play('roll');
    const oldSources = [...context.sources];
    const impacts = oldSources[oldSources.length - 1];
    expect(impacts.start).toHaveBeenCalledWith(10.075);
    sound.stop();
    for (const source of oldSources) {
      expect(source.stop).toHaveBeenCalledTimes(2);
      expect(source.stop.mock.calls[1]).toEqual([]);
      expect(source.disconnect).toHaveBeenCalledTimes(1);
      expect(source.onended).toBeNull();
    }
    sound.play('lift');
    sound.dispose();
    expect(context.close).toHaveBeenCalledTimes(1);
    expect(oldSources.every(source => source.stop.mock.calls.length === 2)).toBe(true);
  });

  it('cleans completed voices and tolerates partial API failures', async () => {
    const sound = new DrawSound();
    expect(await sound.unlockFromGesture()).toBe(true);
    const context = FakeAudioContext.instances[0];
    sound.play('capture');
    const first = context.sources[0];
    first.onended?.();
    expect(first.disconnect).toHaveBeenCalledTimes(1);
    sound.stop();
    expect(first.stop).toHaveBeenCalledTimes(1);
    vi.spyOn(context, 'createOscillator').mockImplementation(() => { throw new Error('not supported'); });
    expect(() => sound.play('land')).not.toThrow();
    expect(() => sound.dispose()).not.toThrow();
  });
});
