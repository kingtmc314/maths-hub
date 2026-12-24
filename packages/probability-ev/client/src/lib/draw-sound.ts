type SoundKind = 'mixing' | 'capture' | 'lift' | 'roll' | 'land' | 'win';

type WebkitWindow = Window & typeof globalThis & { webkitAudioContext?: typeof AudioContext };
type Voice = { source: AudioScheduledSourceNode; nodes: AudioNode[] };
type Impact = { at: number; duration: number; frequency: number; level: number };

// LiveDraw normally stops the sound at the next stage. The timeout is only a
// safety limit in case that transition never arrives; it is not a draw timer.
const MIXING_DURATION = 32;
const MAX_VOICES = 24;
const VOICES_PER_PLAY: Record<SoundKind, number> = {
  mixing: 3, capture: 2, lift: 3, roll: 3, land: 2, win: 4,
};

/** A small, per-component synthesizer. Construction itself never touches audio. */
export class DrawSound {
  private context: AudioContext | null = null;
  private output: GainNode | null = null;
  private noiseBuffer: AudioBuffer | null = null;
  private voices = new Set<Voice>();
  private mixingVoices = new Set<Voice>();
  private disposed = false;

  /** Call inside the gesture: construction and resume happen before returning. */
  unlockFromGesture(): boolean | Promise<boolean> {
    if (this.disposed || typeof window === 'undefined') return false;
    try {
      if (!this.context) {
        const browser = window as WebkitWindow;
        const AudioContextConstructor = browser.AudioContext || browser.webkitAudioContext;
        if (!AudioContextConstructor) return false;
        this.context = new AudioContextConstructor();
      }
      const context = this.context!;
      if (context.state === 'closed') return false;
      if (!this.output) {
        const output = context.createGain();
        output.gain.value = 0.4;
        output.connect(context.destination);
        this.output = output;
      }
      if (context.state !== 'running') {
        // Invoke resume synchronously in the original gesture, but report only
        // its eventual result; even a resolved resume may still be suspended.
        const resumed = context.resume();
        return Promise.resolve(resumed).then(
          () => !this.disposed && this.context === context && context.state === 'running',
          () => false,
        );
      }
      return true;
    } catch {
      return false;
    }
  }

  /** Resume the current phase at elapsed milliseconds; never replay past attacks. */
  play(kind: SoundKind, elapsedMs = 0): void {
    if (!this.context || !this.output || this.disposed || this.context.state !== 'running') return;
    const elapsed = Number.isFinite(elapsedMs) ? Math.max(0, elapsedMs) / 1000 : 0;
    // A repeated phase notification must not layer more long-running motors.
    // Reserve enough room for the whole sound instead of scheduling a partial one.
    if ((kind === 'mixing' && this.mixingVoices.size > 0)
      || this.voices.size + VOICES_PER_PLAY[kind] > MAX_VOICES) return;
    try {
      // One audio-clock anchor keeps all layers in a phase aligned even when
      // node creation takes time. The caller still owns the visual timeline.
      const start = this.context.currentTime;
      const remainingHits = (hits: readonly Impact[]) => hits
        .filter(hit => hit.at >= elapsed)
        .map(hit => ({ ...hit, at: hit.at - elapsed }));
      switch (kind) {
        case 'mixing':
          this.mixing(elapsed);
          break;
        case 'capture':
          // A few uneven contacts as the ball settles into the tube, not a beep.
          this.impacts(start, 1550, remainingHits([
            { at: 0.06, duration: 0.085, frequency: 290, level: 0.044 },
            { at: 0.235, duration: 0.07, frequency: 330, level: 0.03 },
            { at: 0.43, duration: 0.095, frequency: 245, level: 0.04 },
          ]), true, 0.61 - elapsed >= 0.1 ? { level: 0.012, duration: 0.61 - elapsed } : undefined);
          break;
        case 'lift':
          // A low, almost steady motor with muted sliding friction and a small
          // engagement click. Each layer fades before the 850 ms transition.
          if (0.78 - elapsed >= 0.1) this.noise(0, 0.78 - elapsed, 760, 0.025, false, start);
          if (0.82 - elapsed >= 0.1) this.liftMotor(start, 0.82 - elapsed);
          this.impacts(start, 1200, remainingHits([
            { at: 0.025, duration: 0.065, frequency: 260, level: 0.035 },
          ]), false);
          break;
        case 'roll':
          // A soft rolling scrape under increasingly spaced, fading contacts.
          if (0.79 - elapsed >= 0.1) this.noise(0, 0.79 - elapsed, 950, 0.021, false, start);
          this.impacts(start, 1450, remainingHits([
            { at: 0.075, duration: 0.065, frequency: 310, level: 0.038 },
            { at: 0.225, duration: 0.065, frequency: 285, level: 0.033 },
            { at: 0.43, duration: 0.06, frequency: 260, level: 0.028 },
            { at: 0.66, duration: 0.065, frequency: 240, level: 0.023 },
          ]));
          break;
        case 'land':
          // A hollow landing followed by a much smaller rebound. LiveDraw may
          // start the next mix concurrently, so leave plenty of headroom.
          this.impacts(start, 1300, remainingHits([
            { at: 0, duration: 0.12, frequency: 225, level: 0.055 },
            { at: 0.145, duration: 0.07, frequency: 265, level: 0.022 },
          ]));
          break;
        case 'win':
          // A gentle ascending major chime, distinct from the mechanical draw.
          // Its final note ends at 1.32s; all notes remain individually stoppable.
          for (const [offset, duration, frequency, volume] of [
            [0, 0.48, 261.63, 0.055], [0.14, 0.5, 329.63, 0.05],
            [0.28, 0.56, 392, 0.045], [0.42, 0.9, 523.25, 0.05],
          ]) {
            if (offset >= elapsed) this.chime(offset - elapsed, duration, frequency, volume);
          }
          break;
      }
    } catch {
      // Audio must never interrupt the draw, even with partial browser support.
      this.stop();
    }
  }

  /** Stop both currently playing and future-scheduled sources immediately. */
  stop(): void {
    for (const voice of this.voices) {
      voice.source.onended = null;
      try { voice.source.stop(); } catch { /* Already stopped or not started. */ }
      try { voice.source.disconnect(); } catch { /* Browser already detached it. */ }
      for (const node of voice.nodes) {
        try { node.disconnect(); } catch { /* Browser already detached it. */ }
      }
    }
    this.voices.clear();
    this.mixingVoices.clear();
  }

  /** Reuse one context for the component's lifetime; close it only on unmount. */
  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.stop();
    try { this.output?.disconnect(); } catch { /* Safe during browser teardown. */ }
    if (this.context && this.context.state !== 'closed') {
      try { void Promise.resolve(this.context.close()).catch(() => {}); } catch { /* Best effort. */ }
    }
    this.output = null;
    this.context = null;
    this.noiseBuffer = null;
  }

  private track(source: AudioScheduledSourceNode, nodes: AudioNode[], mixing = false): void {
    const voice = { source, nodes };
    this.voices.add(voice);
    if (mixing) this.mixingVoices.add(voice);
    source.onended = () => {
      if (!this.voices.delete(voice)) return;
      this.mixingVoices.delete(voice);
      try { source.disconnect(); } catch { /* Browser already detached it. */ }
      for (const node of nodes) {
        try { node.disconnect(); } catch { /* Browser already detached it. */ }
      }
    };
  }

  private mixing(elapsed: number): void {
    const context = this.context!;
    const start = context.currentTime;
    const duration = MIXING_DURATION - elapsed;
    if (duration < 0.1) return;
    const end = start + duration;

    // Filtered, locally generated noise suggests moving balls; its amplitude
    // gently swells rather than fading away during the 30-second pre-mix.
    this.noise(0, duration, 340, 0.032, true, start);

    const motor = context.createOscillator();
    const motorEnvelope = context.createGain();
    this.track(motor, [motorEnvelope], true);
    motor.type = 'sine';
    motor.frequency.setValueAtTime(105, start);
    motor.frequency.linearRampToValueAtTime(110, end);
    motorEnvelope.gain.setValueAtTime(0.0001, start);
    const fade = Math.min(0.08, duration / 3);
    motorEnvelope.gain.linearRampToValueAtTime(0.018, start + fade);
    motorEnvelope.gain.setValueAtTime(0.018, end - fade);
    motorEnvelope.gain.exponentialRampToValueAtTime(0.0001, end);
    motor.connect(motorEnvelope);
    motorEnvelope.connect(this.output!);
    motor.start(start);
    motor.stop(end);

    // One oscillator makes soft, irregularly spaced ball taps for the entire
    // mix. Automation, rather than one source or timer per tap, keeps it bounded.
    const taps = context.createOscillator();
    const tapEnvelope = context.createGain();
    this.track(taps, [tapEnvelope], true);
    taps.type = 'sine';
    tapEnvelope.gain.setValueAtTime(0.0001, start);
    const intervals = [0.72, 0.91, 0.63, 1.02, 0.81];
    const frequencies = [470, 390, 525, 425, 490];
    let offset = 0.09;
    for (let i = 0; offset + 0.06 < MIXING_DURATION - 0.08; i++) {
      if (offset >= elapsed) {
        const at = start + offset - elapsed;
        const frequency = frequencies[i % frequencies.length];
        taps.frequency.setValueAtTime(frequency, at);
        taps.frequency.exponentialRampToValueAtTime(frequency * 0.75, at + 0.055);
        tapEnvelope.gain.setValueAtTime(0.0001, at);
        tapEnvelope.gain.linearRampToValueAtTime(0.018, at + 0.008);
        tapEnvelope.gain.exponentialRampToValueAtTime(0.0001, at + 0.055);
      }
      offset += intervals[i % intervals.length];
    }
    taps.connect(tapEnvelope);
    tapEnvelope.connect(this.output!);
    taps.start(start);
    taps.stop(end);
  }

  /** Low lift hum, with a gentle start/stop rather than a prominent pitch sweep. */
  private liftMotor(start: number, duration: number): void {
    const context = this.context!;
    const oscillator = context.createOscillator();
    const envelope = context.createGain();
    this.track(oscillator, [envelope]);
    oscillator.type = 'sine';
    oscillator.frequency.setValueAtTime(95, start);
    oscillator.frequency.linearRampToValueAtTime(101, start + Math.min(0.14, duration / 2));
    envelope.gain.setValueAtTime(0.0001, start);
    envelope.gain.linearRampToValueAtTime(0.024, start + Math.min(0.075, duration / 3));
    envelope.gain.setValueAtTime(0.024, start + duration - Math.min(0.15, duration / 3));
    envelope.gain.exponentialRampToValueAtTime(0.0001, start + duration);
    oscillator.connect(envelope);
    envelope.connect(this.output!);
    oscillator.start(start);
    oscillator.stop(start + duration);
  }

  /**
   * Short band-limited noise attacks plus a damped hollow resonance. Several
   * contacts share two finite sources instead of creating a timer per tap.
   * For the lift's engagement click only the noise component is needed.
   * An optional low noise bed carries the drum texture into capture.
   */
  private impacts(start: number, cutoff: number, hits: readonly Impact[], resonant = true, bed?: { level: number; duration: number }): void {
    if (!hits.length && !bed) return;
    const context = this.context!;
    const firstHit = start + (hits[0]?.at ?? 0);
    const lastHit = start + Math.max(0, ...hits.map(hit => hit.at + hit.duration));
    const first = bed ? start : firstHit;
    const end = bed ? start + bed.duration : lastHit;
    const source = context.createBufferSource();
    const filter = context.createBiquadFilter();
    const envelope = context.createGain();
    this.track(source, [filter, envelope]);
    source.buffer = this.getNoiseBuffer();
    source.loop = true;
    filter.type = 'lowpass';
    filter.frequency.value = cutoff;
    if (bed) {
      envelope.gain.setValueAtTime(0.0001, start);
      envelope.gain.linearRampToValueAtTime(bed.level, start + Math.min(0.04, bed.duration / 3));
    }
    for (const hit of hits) {
      const at = start + hit.at;
      envelope.gain.setValueAtTime(bed?.level ?? 0.0001, at);
      envelope.gain.linearRampToValueAtTime(hit.level, at + 0.003);
      envelope.gain.exponentialRampToValueAtTime(bed?.level ?? 0.0001, at + Math.min(hit.duration * 0.55, 0.04));
    }
    if (bed) {
      envelope.gain.setValueAtTime(bed.level, end - Math.min(0.08, bed.duration / 3));
      envelope.gain.exponentialRampToValueAtTime(0.0001, end);
    }
    source.connect(filter);
    filter.connect(envelope);
    envelope.connect(this.output!);
    source.start(first);
    source.stop(end);

    if (!resonant || !hits.length) return;
    const body = context.createOscillator();
    const bodyEnvelope = context.createGain();
    this.track(body, [bodyEnvelope]);
    body.type = 'sine';
    for (const hit of hits) {
      const at = start + hit.at;
      body.frequency.setValueAtTime(hit.frequency, at);
      bodyEnvelope.gain.setValueAtTime(0.0001, at);
      bodyEnvelope.gain.linearRampToValueAtTime(hit.level * 0.55, at + 0.003);
      bodyEnvelope.gain.exponentialRampToValueAtTime(0.0001, at + hit.duration);
    }
    body.connect(bodyEnvelope);
    bodyEnvelope.connect(this.output!);
    body.start(firstHit);
    body.stop(lastHit);
  }

  private chime(offset: number, duration: number, frequency: number, volume: number): void {
    const context = this.context!;
    const start = context.currentTime + offset;
    const oscillator = context.createOscillator();
    const envelope = context.createGain();
    this.track(oscillator, [envelope]);
    oscillator.type = 'sine';
    oscillator.frequency.setValueAtTime(frequency, start);
    envelope.gain.setValueAtTime(0.0001, start);
    envelope.gain.linearRampToValueAtTime(volume, start + 0.025);
    envelope.gain.exponentialRampToValueAtTime(volume * 0.4, start + duration * 0.55);
    envelope.gain.exponentialRampToValueAtTime(0.0001, start + duration);
    oscillator.connect(envelope);
    envelope.connect(this.output!);
    oscillator.start(start);
    oscillator.stop(start + duration);
  }

  private getNoiseBuffer(): AudioBuffer {
    const context = this.context!;
    if (!this.noiseBuffer) {
      const buffer = context.createBuffer(1, context.sampleRate, context.sampleRate);
      const samples = buffer.getChannelData(0);
      // A local deterministic noise generator never consumes the lottery RNG.
      let seed = 0x735a2d97;
      for (let i = 0; i < samples.length; i++) {
        seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
        samples[i] = seed / 0x80000000 - 1;
      }
      this.noiseBuffer = buffer;
    }
    return this.noiseBuffer;
  }

  private noise(offset: number, duration: number, cutoff: number, volume: number, mixing = false, baseTime = this.context!.currentTime): void {
    const context = this.context!;
    const start = baseTime + offset;
    const source = context.createBufferSource();
    const filter = context.createBiquadFilter();
    const envelope = context.createGain();
    this.track(source, [filter, envelope], mixing);
    source.buffer = this.getNoiseBuffer();
    source.loop = true;
    filter.type = 'lowpass';
    filter.frequency.value = cutoff;
    envelope.gain.setValueAtTime(0.0001, start);
    envelope.gain.linearRampToValueAtTime(volume, start + Math.min(0.04, duration / 3));
    const releaseAt = start + duration - Math.min(0.08, duration / 3);
    if (mixing) {
      const levels = [0.72, 0.92, 0.66, 0.86, 0.76];
      for (let offset = 0.4, i = 0; offset < duration - 0.08; offset += 0.4, i++) {
        envelope.gain.linearRampToValueAtTime(volume * levels[i % levels.length], start + offset);
      }
      envelope.gain.linearRampToValueAtTime(volume, releaseAt);
    }
    envelope.gain.setValueAtTime(volume, releaseAt);
    envelope.gain.exponentialRampToValueAtTime(0.0001, start + duration);
    source.connect(filter);
    filter.connect(envelope);
    envelope.connect(this.output!);
    source.start(start);
    source.stop(start + duration);
  }
}
