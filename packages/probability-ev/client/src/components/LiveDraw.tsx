import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { CircleHelp, Dices, History, Play, RotateCcw, Sparkles, Volume2, VolumeX, Zap } from 'lucide-react';
import { TIERS, type Bet, type PrizeTable } from '../lib/lottery';
import { createDrawRecord, type DrawRecord } from '../lib/live-draw';
import { ballColor } from '../lib/mark-six-balls';
import { remainingBalls } from '../lib/draw-timeline';
import { CAPTURE_DURATION, LIFT_DURATION, ROLL_DURATION } from '../lib/draw-mixing';
import { DrawSound } from '../lib/draw-sound';
import { loadPhysicalDrawMachine } from '../lib/physical-draw-loader';
import { createBallLabels, drawFromPhysicalIds } from '../lib/physical-draw-random';
import {
  CAPTURE_STEPS,
  CLASSROOM_CAPTURE_STEPS,
  CLASSROOM_LIFT_STEPS,
  CLASSROOM_MIX_STEPS,
  CLASSROOM_ROLL_STEPS,
  INITIAL_MIX_STEPS,
  INSTANT_MIX_STEPS,
  LIFT_STEPS,
  PhysicalDrawController,
  PhysicalInletTimeoutError,
  ROLL_STEPS,
  type PhysicalDrawEvent,
} from '../lib/physical-draw-controller';
import { PHYSICAL_STEP_SECONDS, type PhysicalBallPose } from '../lib/physical-draw-types';
import type { Language } from '../App';
import DrawMachine, { type MachinePhase } from './DrawMachine';
import DrawMachine3D from './DrawMachine3D';
import WinCelebration from './WinCelebration';
import './LiveDraw.css';
import './DrawSound.css';

export type DrawSpeed = 'classroom' | 'standard' | 'instant';

type SpeedSpec = {
  initialMixSteps: number;
  captureSteps: number;
  liftSteps: number;
  rollSteps: number;
  captureDuration: number;
  liftDuration: number;
  rollDuration: number;
  instant: boolean;
};

const SPEED_SPECS: Record<DrawSpeed, SpeedSpec> = {
  classroom: {
    initialMixSteps: CLASSROOM_MIX_STEPS,
    captureSteps: CLASSROOM_CAPTURE_STEPS,
    liftSteps: CLASSROOM_LIFT_STEPS,
    rollSteps: CLASSROOM_ROLL_STEPS,
    captureDuration: Math.max(0.14, CLASSROOM_CAPTURE_STEPS * PHYSICAL_STEP_SECONDS - 0.04),
    liftDuration: Math.max(0.18, CLASSROOM_LIFT_STEPS * PHYSICAL_STEP_SECONDS - 0.04),
    rollDuration: Math.max(0.18, CLASSROOM_ROLL_STEPS * PHYSICAL_STEP_SECONDS - 0.04),
    instant: false,
  },
  standard: {
    initialMixSteps: INITIAL_MIX_STEPS,
    captureSteps: CAPTURE_STEPS,
    liftSteps: LIFT_STEPS,
    rollSteps: ROLL_STEPS,
    captureDuration: CAPTURE_DURATION,
    liftDuration: LIFT_DURATION,
    rollDuration: ROLL_DURATION,
    instant: false,
  },
  instant: {
    initialMixSteps: INSTANT_MIX_STEPS,
    captureSteps: CLASSROOM_CAPTURE_STEPS,
    liftSteps: CLASSROOM_LIFT_STEPS,
    rollSteps: CLASSROOM_ROLL_STEPS,
    captureDuration: CAPTURE_DURATION,
    liftDuration: LIFT_DURATION,
    rollDuration: ROLL_DURATION,
    instant: true,
  },
};

const zhTiers = ['頭獎', '二獎', '三獎', '四獎', '五獎', '六獎', '七獎'];
const enTiers = ['1st', '2nd', '3rd', '4th', '5th', '6th', '7th'];
const fmt = (value: number) => value.toLocaleString('en-HK', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const money = (value: number) => `${value < 0 ? '−' : ''}HK$${fmt(Math.abs(value))}`;
const selectedNumbers = (bet: Bet | null) => bet ? bet.kind === 'banker' ? [...bet.bankers, ...bet.legs] : [...bet.numbers] : [];
type SoundStatus = 'ready' | 'pending' | 'on' | 'off' | 'unavailable';
type DrawError = 'inlet' | 'physical';
const STEP_MS = PHYSICAL_STEP_SECONDS * 1000;
// DrawSound's bounded mixing voices last 32 s; long waits need a fresh cycle.
const MIXING_SOUND_CYCLE_MS = 32_000;
const cloneBet = (bet: Bet | null): Bet | null => !bet ? null : bet.kind === 'banker'
  ? { ...bet, bankers: [...bet.bankers], legs: [...bet.legs] }
  : { ...bet, numbers: [...bet.numbers] };
type Run = {
  id: number;
  labels: number[];
  bet: Bet | null;
  prizes: PrizeTable;
  speed: DrawSpeed;
  controller: PhysicalDrawController | null;
  frame: number | null;
  timer: number | null;
  lastFrame: number | null;
  accumulator: number;
  fast: boolean;
  lastSeconds: number | null;
  lastMixSoundSecond: number;
};

export default function LiveDraw({
  lang,
  bet,
  prizes,
  active = true,
  defaultSpeed = 'standard',
}: {
  lang: Language;
  bet: Bet | null;
  prizes: PrizeTable;
  active?: boolean;
  defaultSpeed?: DrawSpeed;
}) {
  const zh = lang === 'zh';
  const tr = (z: string, e: string) => zh ? z : e;
  const [speed, setSpeed] = useState<DrawSpeed>(defaultSpeed);
  const [runSpeed, setRunSpeed] = useState<DrawSpeed>(defaultSpeed);
  const [phase, setPhase] = useState<MachinePhase>('ready');
  const [phaseStartedAt, setPhaseStartedAt] = useState(() => typeof performance === 'undefined' ? 0 : performance.now());
  const [drawOrder, setDrawOrder] = useState<number[]>([]);
  const [visible, setVisible] = useState(0);
  const [activeIndex, setActiveIndex] = useState<number | null>(null);
  const [activePose, setActivePose] = useState<PhysicalBallPose | null>(null);
  const [labels, setLabels] = useState<number[]>([]);
  const [reducedMotion, setReducedMotion] = useState(() =>
    typeof window !== 'undefined' && (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false),
  );
  const [mixingSeconds, setMixingSeconds] = useState<number | null>(null);
  const [record, setRecord] = useState<DrawRecord | null>(null);
  const [history, setHistory] = useState<DrawRecord[]>([]);
  const [soundStatus, setSoundStatus] = useState<SoundStatus>('ready');
  const [celebrationOpen, setCelebrationOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [skipping, setSkipping] = useState(false);
  const [error, setError] = useState<DrawError | null>(null);
  const [webGLFailed, setWebGLFailed] = useState(false);
  const posesRef = useRef<PhysicalBallPose[]>([]);
  const phaseRef = useRef<MachinePhase>('ready');
  const phaseStartedAtRef = useRef(phaseStartedAt);
  const activeRef = useRef(active);
  activeRef.current = active;
  const celebrationOpenRef = useRef(false);
  const serial = useRef(0);
  const runRef = useRef<Run | null>(null);
  const soundRef = useRef<DrawSound | null>(null);
  const soundEnabledRef = useRef(true);
  const soundReadyRef = useRef(false);
  const unlockVersion = useRef(0);
  const mounted = useRef(true);
  const reducedDraw = useRef(false);

  function paused() {
    return !activeRef.current || (typeof document !== 'undefined' && document.hidden);
  }
  function getSound() {
    if (!soundRef.current) soundRef.current = new DrawSound();
    return soundRef.current;
  }
  function setMachinePhase(nextPhase: MachinePhase, startedAt = performance.now()) {
    phaseStartedAtRef.current = startedAt;
    phaseRef.current = nextPhase;
    setPhaseStartedAt(startedAt);
    setPhase(nextPhase);
  }
  function playCurrentPhase(sound: DrawSound) {
    if (!soundEnabledRef.current || !soundReadyRef.current || paused() || runRef.current?.fast) return;
    if (runRef.current && !runRef.current.controller) return;
    const elapsed = Math.max(0, performance.now() - phaseStartedAtRef.current);
    const play = (kind: 'mixing' | 'capture' | 'lift' | 'roll' | 'win') => {
      if (elapsed < 1) sound.play(kind); else sound.play(kind, elapsed);
    };
    if (phaseRef.current === 'ready' && celebrationOpenRef.current) { play('win'); return; }
    if (reducedDraw.current) return;
    if (phaseRef.current === 'mixing') {
      const cycleElapsed = elapsed % MIXING_SOUND_CYCLE_MS;
      if (cycleElapsed < 1) sound.play('mixing'); else sound.play('mixing', cycleElapsed);
    }
    else if (phaseRef.current === 'capturing') play('capture');
    else if (phaseRef.current === 'lifting') play('lift');
    else if (phaseRef.current === 'rolling') play('roll');
  }
  function requestSound(playOnSynchronousSuccess: boolean) {
    const version = ++unlockVersion.current;
    soundEnabledRef.current = true;
    soundReadyRef.current = false;
    setSoundStatus('pending');
    const sound = getSound();
    // This must remain in the original user gesture, before any await.
    const result = sound.unlockFromGesture();
    const settle = (success: boolean, playPhase: boolean) => {
      if (!mounted.current || unlockVersion.current !== version || !soundEnabledRef.current) return;
      if (!success) { soundReadyRef.current = false; soundEnabledRef.current = false; setSoundStatus('unavailable'); return; }
      soundReadyRef.current = true;
      setSoundStatus('on');
      if (playPhase) playCurrentPhase(sound);
    };
    if (typeof result === 'boolean') settle(result, playOnSynchronousSuccess);
    else void result.then(success => settle(success, true), () => settle(false, true));
  }
  function toggleSound() {
    if (soundEnabledRef.current) {
      unlockVersion.current++;
      soundEnabledRef.current = false;
      soundReadyRef.current = false;
      setSoundStatus('off');
      soundRef.current?.stop();
    } else requestSound(true);
  }
  function cancelSchedule(run: Run) {
    if (run.frame !== null) cancelAnimationFrame(run.frame);
    if (run.timer !== null) window.clearTimeout(run.timer);
    run.frame = null;
    run.timer = null;
    run.lastFrame = null;
    run.accumulator = 0;
  }
  function discardRun(run: Run) {
    cancelSchedule(run);
    run.controller?.machine.dispose();
    run.controller = null;
    if (runRef.current === run) runRef.current = null;
  }
  function failRun(run: Run, cause: unknown) {
    if (runRef.current !== run || !mounted.current) return;
    discardRun(run);
    soundRef.current?.stop();
    setLoading(false); setSkipping(false); setMixingSeconds(null);
    setActiveIndex(null); setActivePose(null); setDrawOrder([]); setVisible(0);
    posesRef.current = [];
    setRecord(null);
    setError(cause instanceof PhysicalInletTimeoutError ? 'inlet' : 'physical');
    setMachinePhase('ready');
  }
  function finishDraw(run: Run, landed: boolean) {
    if (runRef.current !== run || !run.controller) return;
    const controller = run.controller;
    // There is deliberately no call to createDrawRecord without the physical draw.
    const draw = drawFromPhysicalIds([...controller.ids], run.labels);
    const next = { ...createDrawRecord(run.bet, run.prizes, draw), id: run.id };
    posesRef.current = controller.machine.getPoses();
    discardRun(run);
    soundRef.current?.stop();
    setRecord(next);
    setDrawOrder([...draw.main, draw.bonus]);
    setVisible(7); setActiveIndex(null); setActivePose(null);
    setLoading(false); setSkipping(false); setMixingSeconds(null);
    setMachinePhase('ready');
    setHistory(previous => [next, ...previous].slice(0, 5));
    if (landed && !paused() && soundEnabledRef.current && soundReadyRef.current && !reducedDraw.current) soundRef.current?.play('land');
    const hasWinningEntry = next.bet !== null && next.hits !== null && TIERS.some(tier => (next.hits?.[tier] ?? 0) > 0);
    if (hasWinningEntry) {
      celebrationOpenRef.current = true;
      setCelebrationOpen(true);
      // Skip stops the machine sounds, but an actual win still gets its chime.
      if (!paused() && soundEnabledRef.current && soundReadyRef.current) soundRef.current?.play('win');
    }
  }
  function handleEvent(run: Run, event: PhysicalDrawEvent, now: number) {
    const controller = run.controller!;
    if (event.kind === 'land' && controller.phase === 'complete') { finishDraw(run, true); return; }
    soundRef.current?.stop();
    if (event.kind === 'capture') {
      setDrawOrder(controller.ids.map(id => run.labels[id]));
      setActivePose(event.pose); setActiveIndex(event.index);
      setMachinePhase('capturing', now);
    } else if (event.kind === 'lift') setMachinePhase('lifting', now);
    else if (event.kind === 'roll') setMachinePhase('rolling', now);
    else {
      setVisible(controller.landed); setActiveIndex(null); setActivePose(null);
      run.lastMixSoundSecond = -1;
      setMachinePhase('mixing', now);
      if (!reducedDraw.current && soundEnabledRef.current && soundReadyRef.current && !paused()) soundRef.current?.play('land');
    }
    if (soundRef.current) playCurrentPhase(soundRef.current);
  }
  function syncCountdown(run: Run) {
    const controller = run.controller!;
    const steps = controller.steps;
    const mixGoal = controller.initialMixSteps;
    const seconds = steps < mixGoal ? Math.ceil((mixGoal - steps) / 60) : null;
    if (run.lastSeconds !== seconds) { run.lastSeconds = seconds; setMixingSeconds(seconds); }
    const phaseSecond = Math.floor(controller.phaseSteps / 60);
    if (controller.phase === 'mixing' && phaseSecond >= MIXING_SOUND_CYCLE_MS / 1000 && phaseSecond !== run.lastMixSoundSecond) {
      run.lastMixSoundSecond = phaseSecond;
      if (soundRef.current) playCurrentPhase(soundRef.current);
    }
  }
  function schedule(run: Run) {
    if (runRef.current !== run || !run.controller || paused() || run.frame !== null || run.timer !== null) return;
    if (run.fast) run.timer = window.setTimeout(() => fastBatch(run), 0);
    else run.frame = requestAnimationFrame(now => frame(run, now));
  }
  function frame(run: Run, now: number) {
    run.frame = null;
    if (runRef.current !== run || !run.controller || paused() || run.fast) return;
    if (run.lastFrame === null) run.lastFrame = now;
    // Drop long stalls rather than letting the simulation run ahead of real time.
    run.accumulator += Math.min(250, Math.max(0, now - run.lastFrame));
    run.lastFrame = now;
    const controller = run.controller;
    let phaseChanged = false;
    try {
      while (run.accumulator + 1e-7 >= STEP_MS && runRef.current === run) {
        run.accumulator -= STEP_MS;
        const event = controller.step();
        if (event) { phaseChanged = true; handleEvent(run, event, now); }
      }
      if (runRef.current !== run) return;
      posesRef.current = controller.machine.getPoses();
      syncCountdown(run);
      // Rebase after dropped frame time, too. Normally this stays stable, so it
      // does not cause a React update on every frame or for each ball pose.
      const started = now - controller.phaseSteps * STEP_MS - Math.max(0, run.accumulator);
      if (phaseChanged || Math.abs(started - phaseStartedAtRef.current) > 34) {
        phaseStartedAtRef.current = started;
        setPhaseStartedAt(started);
      }
      schedule(run);
    } catch (cause) { failRun(run, cause); }
  }
  function fastBatch(run: Run) {
    run.timer = null;
    if (runRef.current !== run || !run.controller || paused() || !run.fast) return;
    const controller = run.controller;
    try {
      const started = performance.now();
      // Yield regularly, even on machines with an unusually coarse clock.
      for (let i = 0; i < 120 && performance.now() - started < 8; i++) {
        controller.step();
        if (controller.phase === 'complete') { finishDraw(run, false); return; }
      }
      posesRef.current = controller.machine.getPoses();
      schedule(run);
    } catch (cause) { failRun(run, cause); }
  }
  function pauseRun() {
    const run = runRef.current;
    if (run) cancelSchedule(run);
    soundRef.current?.stop();
  }
  function resumeRun() {
    if (paused()) return;
    const run = runRef.current;
    if (run) {
      // Only simulated phase time counts, not time in a hidden tab or module.
      const started = performance.now() - (run.controller?.phaseSteps ?? 0) * STEP_MS;
      phaseStartedAtRef.current = started;
      setPhaseStartedAt(started);
      schedule(run);
    }
    if (soundRef.current) playCurrentPhase(soundRef.current);
  }
  useEffect(() => {
    mounted.current = true;
    const onVisibility = () => { if (paused()) pauseRun(); else resumeRun(); };
    if (typeof document !== 'undefined') document.addEventListener('visibilitychange', onVisibility);
    return () => {
      mounted.current = false;
      unlockVersion.current++;
      if (typeof document !== 'undefined') document.removeEventListener('visibilitychange', onVisibility);
      if (runRef.current) discardRun(runRef.current);
      celebrationOpenRef.current = false;
      phaseRef.current = 'ready';
      soundRef.current?.dispose(); soundRef.current = null;
    };
  }, []);
  useEffect(() => {
    if (!active || typeof document === 'undefined' || typeof document.createElement !== 'function') return;
    // Silently warm up the Rapier WASM chunk & runtime before the user clicks Start.
    void import('../lib/physical-draw-physics')
      .then(mod => mod.preloadRapier?.())
      .catch(() => {});
  }, [active]);
  useLayoutEffect(() => { if (paused()) pauseRun(); else resumeRun(); }, [active]);
  useEffect(() => {
    if (!window.matchMedia) return;
    const query = window.matchMedia('(prefers-reduced-motion: reduce)');
    const onChange = (event: MediaQueryListEvent) => {
      if (event.matches) {
        setReducedMotion(true);
        if (phaseRef.current !== 'ready') { reducedDraw.current = true; soundRef.current?.stop(); }
      } else if (phaseRef.current === 'ready') setReducedMotion(false);
    };
    if (query.addEventListener) query.addEventListener('change', onChange); else query.addListener(onChange);
    return () => { if (query.removeEventListener) query.removeEventListener('change', onChange); else query.removeListener(onChange); };
  }, []);
  function changeCelebration(open: boolean) {
    celebrationOpenRef.current = open; setCelebrationOpen(open);
    if (!open) soundRef.current?.stop();
  }
  function startDraw() {
    if (phaseRef.current !== 'ready' || runRef.current) return;
    celebrationOpenRef.current = false; setCelebrationOpen(false); soundRef.current?.stop();
    if (soundEnabledRef.current) requestSound(false);
    // Snapshot synchronously on the user's gesture, before asynchronous WASM init.
    const snapshot = cloneBet(bet);
    const prizeSnapshot = { ...prizes };
    const chosenSpeed = speed;
    const spec = SPEED_SPECS[chosenSpeed];
    const initialSecs = spec.instant ? null : Math.ceil(spec.initialMixSteps / 60);
    const run: Run = {
      id: ++serial.current,
      labels: [],
      bet: snapshot,
      prizes: prizeSnapshot,
      speed: chosenSpeed,
      controller: null,
      frame: null,
      timer: null,
      lastFrame: null,
      accumulator: 0,
      fast: spec.instant,
      lastSeconds: initialSecs,
      lastMixSoundSecond: -1,
    };
    runRef.current = run;
    setRunSpeed(chosenSpeed);
    setError(null); setRecord(null); setDrawOrder([]); setVisible(0); setActivePose(null); setActiveIndex(null);
    setLoading(true); setSkipping(spec.instant); setMixingSeconds(initialSecs); posesRef.current = [];
    const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
    reducedDraw.current = reduce; setReducedMotion(reduce);
    setMachinePhase('mixing');
    if (soundRef.current) playCurrentPhase(soundRef.current);
    try {
      run.labels = createBallLabels();
      setLabels(run.labels);
      // A separate cryptographic sample, never derived from labels or ball numbers.
      const seed = new Uint32Array(1);
      if (!globalThis.crypto?.getRandomValues) throw new Error('Secure randomness unavailable');
      globalThis.crypto.getRandomValues(seed);
      // Preloaded on mount; falls back to pure-TS 3D engine if WASM is slow or unavailable.
      void loadPhysicalDrawMachine(seed[0]).then(machine => {
        if (!mounted.current || runRef.current !== run) { machine.dispose(); return; }
        try {
          run.controller = new PhysicalDrawController(machine, {
            initialMixSteps: spec.initialMixSteps,
            captureSteps: spec.captureSteps,
            liftSteps: spec.liftSteps,
            rollSteps: spec.rollSteps,
          });
          posesRef.current = machine.getPoses();
          setLoading(false);
          phaseStartedAtRef.current = performance.now();
          setPhaseStartedAt(phaseStartedAtRef.current);
          if (soundRef.current) playCurrentPhase(soundRef.current);
          schedule(run);
        } catch (cause) { failRun(run, cause); }
      }, cause => failRun(run, cause));
    } catch (cause) { failRun(run, cause); }
  }
  function skipDraw() {
    const run = runRef.current;
    if (!run || run.fast) return;
    cancelSchedule(run);
    run.fast = true;
    setSkipping(true);
    soundRef.current?.stop();
    schedule(run);
  }

  const activeSpec = SPEED_SPECS[runSpeed];
  const complete = record !== null && visible === 7 && phase === 'ready';
  const displayedBalls = drawOrder.slice(0, visible);
  const activeBall = activeIndex === null ? null : drawOrder[activeIndex];
  const ticketBet = complete ? (record?.bet ?? null) : (runRef.current?.bet ?? bet);
  const chosen = selectedNumbers(ticketBet);
  const liveMainHits = displayedBalls.slice(0, 6).filter(n => chosen.includes(n));
  const liveBonusHit = visible === 7 && displayedBalls[6] !== undefined && chosen.includes(displayedBalls[6]);
  const selectedMainHits = complete && record?.bet ? record.draw.main.filter(n => chosen.includes(n)) : liveMainHits;
  const selectedBonusHit = complete && record?.bet ? chosen.includes(record.draw.bonus) : liveBonusHit;
  const winningEntries = complete && record?.hits ? TIERS.reduce((sum, tier) => sum + (record.hits?.[tier] ?? 0), 0) : 0;
  const totalMixSecs = Math.ceil(activeSpec.initialMixSteps / 60);
  const status = error ? error === 'inlet' ? tr('入口長時間未捕獲球體，抽獎已停止；請重試。', 'The inlet did not capture a ball in time. The draw stopped; please retry.') : tr('物理模擬或安全隨機來源不可用，抽獎已停止；請重試。', 'The physical simulation or secure random source failed. The draw stopped; please retry.')
    : skipping ? tr('正在加速物理模擬…', 'Fast-forwarding the physical simulation…')
    : loading ? tr('正在初始化物理模擬…', 'Initializing the physical simulation…')
    : phase === 'mixing' ? mixingSeconds !== null
      ? (runSpeed === 'standard'
        ? tr('先進行最少 30 秒物理攪拌…', 'Mixing physically for at least 30 seconds…')
        : tr(`物理攪拌中（約 ${totalMixSecs} 秒）…`, `Physical tumbling (${totalMixSecs}s)…`))
      : tr('等待球體觸碰入口…', 'Waiting for a ball to touch the inlet…')
    : phase === 'capturing' ? tr('球體到達入口感應區，正導引進管…', 'Ball reached the inlet sensor and is being guided into the tube…')
    : phase === 'lifting' ? tr('中央升降棒升起…', 'Lifting the next ball…')
    : phase === 'rolling' ? tr('號碼球送往展示槽…', 'Ball travelling to the rack…')
    : complete ? tr('攪珠完成', 'Draw complete') : tr('準備就緒', 'Ready to draw');
  const ticketDescription = record?.bet ? record.bet.kind === 'banker'
    ? `${tr('膽', 'Bankers')} ${record.bet.bankers.join(', ')} · ${tr('拖', 'Legs')} ${record.bet.legs.join(', ')}`
    : `${record.bet.kind === 'single' ? tr('單式', 'Single') : tr('複式', 'Multiple')}: ${record.bet.numbers.join(', ')}`
    : '';
  const soundLabel = soundStatus === 'unavailable' ? tr('音效不可用', 'Sound N/A')
    : soundStatus === 'pending' ? tr('啟用中…', 'Enabling…')
    : soundStatus === 'ready' ? tr('音效：待啟用', 'Sound ready')
    : soundStatus === 'on' ? tr('音效：開', 'Sound on') : tr('音效：關', 'Sound off');
  const soundActionLabel = soundStatus === 'unavailable' ? tr('攪珠音效不可用，按此重試', 'Draw sound unavailable, press to retry')
    : soundStatus === 'pending' ? tr('正在啟用攪珠音效，按此靜音', 'Enabling draw sound, press to mute')
    : soundStatus === 'ready' ? tr('攪珠時啟用音效，按此靜音', 'Sound will enable on draw, press to mute')
    : tr('攪珠音效', 'Draw sound');
  const isDrawing = phase !== 'ready';

  return <section className={`ld-root ${reducedMotion ? 'ld-motion-suppressed' : ''}`} aria-labelledby="ld-title">
    {/* Compact Studio Broadcast Header Bar */}
    <div className="ld-studio-bar">
      <div className="ld-title-cluster">
        <span className={`ld-live-dot ${isDrawing ? 'ld-live-active' : ''}`} aria-hidden="true" />
        <h2 className="ld-title" id="ld-title">{tr('HKJC 風格 3D 六合彩攪珠機', 'Mark Six 3D Draw Studio')}</h2>
      </div>
      <div className="ld-top-controls">
        <div className="ld-speed-group" role="group" aria-label={tr('攪珠速度模式', 'Draw speed mode')}>
          <button
            type="button"
            className={`ld-speed-btn ${speed === 'classroom' ? 'active' : ''}`}
            onClick={() => setSpeed('classroom')}
            disabled={isDrawing}
            title={tr('約 3.2 秒真實物理攪動＋清晰逐球入管落槽（共約 14 秒）', '3.2s physics mix + crisp 7-ball reveal (~14s)')}
          >
            {tr('教學速抽', 'Classroom')}
          </button>
          <button
            type="button"
            className={`ld-speed-btn ${speed === 'standard' ? 'active' : ''}`}
            onClick={() => setSpeed('standard')}
            disabled={isDrawing}
            title={tr('30秒標準物理攪拌直播節奏', 'Standard 30s broadcast mix')}
          >
            {tr('直播標準 30秒', 'Standard 30s')}
          </button>
          <button
            type="button"
            className={`ld-speed-btn ${speed === 'instant' ? 'active' : ''}`}
            onClick={() => setSpeed('instant')}
            disabled={isDrawing}
            title={tr('以相同物理引擎即時演算開獎', 'Instant physics fast-forward')}
          >
            <Zap size={11} aria-hidden="true" />
            {tr('即時開獎', 'Instant')}
          </button>
        </div>
        <div className="ld-sound-actions">
          <button
            className="ld-sound-toggle"
            type="button"
            onClick={toggleSound}
            aria-pressed={soundStatus === 'on' ? true : soundStatus === 'pending' || soundStatus === 'ready' ? 'mixed' : false}
            aria-label={soundActionLabel}
            title={soundActionLabel}
          >
            {soundStatus === 'off' || soundStatus === 'unavailable' ? <VolumeX size={14} aria-hidden="true" /> : <Volume2 size={14} aria-hidden="true" />}
            <span>{soundLabel}</span>
          </button>
        </div>
      </div>
    </div>

    {/* Side-by-Side Broadcast Stage (3D Machine + Control Deck) */}
    <div className="ld-stage">
      {webGLFailed
        ? <DrawMachine
            phase={phase}
            phaseStartedAt={phaseStartedAt}
            drawn={displayedBalls}
            activeBall={activeBall}
            activeIndex={activeIndex}
            captureDuration={activeSpec.captureDuration}
            liftDuration={activeSpec.liftDuration}
            rollDuration={activeSpec.rollDuration}
            lang={lang}
            reducedMotion={reducedMotion}
            active={active}
          />
        : <DrawMachine3D
            posesRef={posesRef}
            labels={labels}
            drawn={displayedBalls}
            activePose={activePose}
            activeBall={activeBall ?? null}
            activeIndex={activeIndex}
            phase={phase}
            phaseStartedAt={phaseStartedAt}
            captureDuration={activeSpec.captureDuration}
            liftDuration={activeSpec.liftDuration}
            rollDuration={activeSpec.rollDuration}
            selectedNumbers={chosen}
            lang={lang}
            reducedMotion={reducedMotion}
            active={active}
            onFailure={() => setWebGLFailed(true)}
          />}

      <div className="ld-stage-main">
        <div className="ld-stage-top">
          <div>
            <span className="ld-overline">{tr('本期開獎結果', 'LIVE DRAW RESULTS')}</span>
            <h3>{tr('六個正選 ＋ 特別號', 'Six Main + Bonus Ball')}</h3>
          </div>
          <div className="ld-progress-pills">
            <span>{tr('已出', 'Drawn')} <strong>{visible}/7</strong></span>
            <span>{tr('餘球', 'Drum')} <strong>{remainingBalls(displayedBalls, activeBall).length}</strong></span>
          </div>
        </div>

        {/* Glowing 7-Ball 3D Spherical Result Strip */}
        <div className="ld-slots" aria-label={tr('按攪出次序排列的結果', 'Results in draw order')}>
          {Array.from({ length: 7 }, (_, i) => {
            const revealed = visible > i;
            const num = drawOrder[i];
            const isBonus = i === 6;
            const isMatch = revealed && chosen.includes(num);
            const isUnderlined = revealed && (num === 6 || num === 9);
            return (
              <div key={i} className={`ld-slot ${isBonus ? 'ld-slot-bonus' : ''}`}>
                <span className="ld-slot-label">{isBonus ? tr('特別號', 'BONUS') : String(i + 1).padStart(2, '0')}</span>
                <div
                  className={`ld-result-ball ${isBonus ? 'ld-bonus' : ''} ${revealed ? `ld-revealed ld-ball-${ballColor(num)}` : ''} ${isMatch ? 'ld-match' : ''} ${isUnderlined ? 'ld-underlined' : ''}`}
                  aria-label={revealed ? `${isBonus ? tr('特別號', 'Bonus') : tr('正選號碼', 'Main number')} ${num}${isMatch ? tr('（命中）', ' (match)') : ''}` : tr('尚未攪出', 'Not drawn yet')}
                >
                  <span>{revealed ? String(num).padStart(2, '0') : '·'}</span>
                </div>
              </div>
            );
          })}
        </div>

        {/* Primary Action & Status Console */}
        <div className="ld-control-deck">
          <div className="ld-action-row">
            <div className="ld-status" role="status" aria-live="polite"><span className={`ld-status-dot ${isDrawing ? 'ld-pulsing' : ''}`} />{status}</div>
            <div className="ld-cta-group">
              {isDrawing && (
                <button className="ld-skip" type="button" onClick={skipDraw} disabled={skipping}>
                  {skipping ? tr('加速中…', 'Skipping…') : tr('立即開獎', 'Skip')}
                </button>
              )}
              <button className="primary-btn ld-start" type="button" onClick={startDraw} disabled={isDrawing}>
                {isDrawing ? <Dices size={14} /> : complete ? <RotateCcw size={14} /> : <Play size={14} />}
                {isDrawing ? tr('攪珠中…', 'Drawing…') : complete ? tr('再攪一次', 'Draw again') : tr('開始攪珠', 'Start draw')}
              </button>
            </div>
          </div>

          {mixingSeconds !== null && !skipping && (
            <div className="ld-countdown" aria-hidden="true">
              {tr(`物理攪拌倒數：約 ${mixingSeconds} 秒`, `Physical mixing remaining: about ${mixingSeconds} ${mixingSeconds === 1 ? 'second' : 'seconds'}`)}
            </div>
          )}
        </div>

        {/* Compact Ticket Match & Instant Payout Summary */}
        <div className={`ld-ticket-box ${complete && winningEntries > 0 ? 'ld-ticket-win' : ''}`} aria-live="polite">
          {complete && record ? (
            record.bet && record.hits ? (
              <>
                <div className="ld-result-header">
                  <div>
                    <div className="ld-result-headline">
                      {winningEntries > 0 && <Sparkles size={13} aria-hidden="true" />}
                      <strong>
                        {winningEntries > 0
                          ? tr(`恭喜中獎！共 ${winningEntries.toLocaleString()} 注`, `Winner! ${winningEntries.toLocaleString()} winning ${winningEntries === 1 ? 'entry' : 'entries'}`)
                          : tr('本期未中獎', 'No winning entries')}
                      </strong>
                    </div>
                    <p>
                      {tr('命中號碼', 'Matches')}: <b>{selectedMainHits.length}</b> {tr('個正選', 'main')}
                      {selectedBonusHit ? tr(' ＋ 特別號', ' + bonus') : ''}
                    </p>
                  </div>
                  <span className={`ld-outcome-pill ${winningEntries > 0 ? 'ld-outcome-win' : ''}`}>
                    {winningEntries > 0 ? tr('已派彩', 'WON') : tr('已開獎', 'DONE')}
                  </span>
                </div>
                <div className="ld-metrics">
                  <div><span>{tr('成本', 'Cost')}</span><strong>{money(record.cost ?? 0)}</strong></div>
                  <div><span>{tr('派彩', 'Payout')}</span><strong>{money(record.payout ?? 0)}</strong></div>
                  <div><span>{tr('淨盈虧', 'Net')}</span><strong className={(record.net ?? 0) < 0 ? 'ld-negative' : 'ld-positive'}>{money(record.net ?? 0)}</strong></div>
                </div>
                <div className="ld-tier-row">
                  {TIERS.map((tier, i) => (
                    <div key={tier} className={(record.hits?.[tier] ?? 0) > 0 ? 'ld-tier-hit' : ''}>
                      <span>{zh ? zhTiers[i] : enTiers[i]}</span>
                      <strong>{record.hits?.[tier]?.toLocaleString() ?? '0'}</strong>
                    </div>
                  ))}
                </div>
                <p className="ld-ticket"><strong>{tr('投注', 'Entry')}:</strong> {ticketDescription} · HK${record.bet.stake}</p>
              </>
            ) : (
              <div className="ld-no-bet">
                <strong>{tr('今期攪珠已完成', 'Draw complete')}</strong>
                <span>{tr('請在左側完成有效選號再攪珠，即可自動核對中獎與派彩。', 'Complete a valid selection on the left to check prizes automatically.')}</span>
              </div>
            )
          ) : (
            <div className="ld-picked-preview">
              <div className="ld-picked-head">
                <span>{tr('已選對獎號碼', 'Your ticket numbers')}</span>
                <span className="ld-picked-hits">
                  {visible > 0
                    ? tr(`暫中 ${liveMainHits.length} 正選${liveBonusHit ? ' + 特別號' : ''}`, `Hits: ${liveMainHits.length}${liveBonusHit ? ' + Bonus' : ''}`)
                    : chosen.length > 0
                      ? tr(`${chosen.length} 個號碼待開獎`, `${chosen.length} picked · ready`)
                      : tr('左側可選號對獎', 'Pick numbers on left')}
                </span>
              </div>
              {chosen.length > 0 && (
                <div className="ld-picked-chips">
                  {chosen.slice(0, 12).map(n => {
                    const hit = displayedBalls.includes(n);
                    return (
                      <span key={n} className={`ld-pick-chip ld-chip-${ballColor(n)} ${hit ? 'ld-chip-hit' : ''}`}>
                        {String(n).padStart(2, '0')}
                      </span>
                    );
                  })}
                  {chosen.length > 12 && <span className="ld-pick-more">+{chosen.length - 12}</span>}
                </div>
              )}
              <div className="ld-sampling-note">
                <span>{tr('無放回等概率抽樣', 'Without-replacement sampling')}</span>
                <b>
                  {visible < 7
                    ? tr(`下一球中出機率 = 1 / ${49 - visible}`, `Next ball = 1 / ${49 - visible}`)
                    : tr('共 C(49, 6) = 13,983,816 組合', 'C(49, 6) = 13,983,816 combos')}
                </b>
              </div>
              <div className="ld-color-legend">
                <span><i className="ld-dot-red" />{tr('紅波 17 個', '17 Red')}</span>
                <span><i className="ld-dot-blue" />{tr('藍波 16 個', '16 Blue')}</span>
                <span><i className="ld-dot-green" />{tr('綠波 16 個', '16 Green')}</span>
              </div>
            </div>
          )}
        </div>

        {/* Compact Footer Disclosures: Recent History & Physics Note */}
        <div className="ld-footer-links">
          {history.length > 0 && (
            <details className="ld-history">
              <summary><History size={12} />{tr('最近攪珠紀錄', 'Recent draws')} <span>{history.length}/5</span></summary>
              <div className="ld-history-list">
                {history.map(item => (
                  <div className="ld-history-row" key={item.id}>
                    <span className="ld-history-index">{tr('第', '#')}{item.id}{zh ? '期' : ''}</span>
                    <span className="ld-history-balls">
                      {item.draw.main.map(n => <b className={`ld-ball-${ballColor(n)}`} key={n}>{String(n).padStart(2, '0')}</b>)}
                      <b className={`ld-history-bonus ld-ball-${ballColor(item.draw.bonus)}`}>{String(item.draw.bonus).padStart(2, '0')}</b>
                    </span>
                    <strong>{item.net === null ? '—' : money(item.net)}</strong>
                  </div>
                ))}
              </div>
            </details>
          )}
          <details className="ld-caption-details">
            <summary><CircleHelp size={12} aria-hidden="true" /> {tr('物理隨機與均勻概率說明（非官方）', 'Physics randomness & fairness note (unofficial)')}</summary>
            <p className="ld-caption">
              {tr(
                '球號以獨立均勻隨機排列指派至相同的 3D 剛體物理球（Rapier 引擎），入口選球不依球號或顏色；這是符合均勻概率模型的前提。非官方，不等同真機認證。判獎採用開始時的投注快照。',
                'Numbers are independently and uniformly shuffled onto identical 3D rigid-body balls (Rapier physics); the inlet never selects by number or colour. Unofficial educational simulation; prizes use the entry snapshot at draw start.',
              )}
            </p>
          </details>
        </div>
      </div>
    </div>

    {webGLFailed && <p className="notice" role="status" style={{ marginTop: 8 }}>{tr('3D 顯示不可用：已改用示意圖，物理抽獎繼續。', '3D display unavailable: an illustrative diagram is shown; the physical draw continues.')}</p>}
    {error && <p className="notice" role="alert" style={{ marginTop: 8, color: '#cf5a4c' }}>{error === 'inlet' ? tr('入口未能及時捕獲球體，沒有產生結果。按開始攪珠以重試。', 'The inlet failed to capture a ball in time; no result was produced. Start again to retry.') : tr('物理模擬或安全隨機來源失敗，沒有產生結果。按開始攪珠以重試。', 'The physical simulation or secure randomness failed; no result was produced. Start again to retry.')}</p>}
    {record && <WinCelebration open={celebrationOpen} onOpenChange={changeCelebration} lang={lang} record={record} reducedMotion={reducedMotion} />}
  </section>;
}
