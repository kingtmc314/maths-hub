import { useEffect, useId, useLayoutEffect, useRef, useState, type Ref } from 'react';
import { ballColor, type BallColor } from '../lib/mark-six-balls';
import { remainingBalls } from '../lib/draw-timeline';
import {
  BALL_RADIUS, BONUS_SLOT, CAPTURE_DURATION, CAPTURE_END, DELIVERY_RADIUS, LEFT_CURVES,
  LIFT_DURATION, LIFT_TOP, MAIN_SLOTS, POOL, RIGHT_CURVES, ROLL_DURATION,
  captureFacePose, capturePosition, facePose, lanePath, liftPosition, makeBodies,
  phaseEntryProgress, phaseProgress, rollingFacePose, rollingPosition, stepBodies,
  type Body, type FacePose, type Obstacle, type Point,
} from '../lib/draw-mixing';
import './DrawMachine.css';

export type MachinePhase = 'ready' | 'mixing' | 'capturing' | 'lifting' | 'rolling';

type Props = {
  phase: MachinePhase;
  // performance.now() captured by the controller when this phase began.
  phaseStartedAt?: number | null;
  drawn: readonly number[];
  activeBall: number | null;
  activeIndex: number | null;
  captureDuration?: number;
  liftDuration?: number;
  rollDuration?: number;
  lang: 'zh' | 'en';
  reducedMotion: boolean;
  active?: boolean;
};

const LEFT_LANE = lanePath(LEFT_CURVES);
const RIGHT_LANE = lanePath(RIGHT_CURVES);
// Cropping only the decorative sides magnifies the entire mechanism. The
// narrower phone view still contains the rack labels and the bonus legend.
const DESKTOP_VIEWBOX = '80 0 700 610';
const PHONE_VIEWBOX = '148 0 580 610';

function validBall(n: number | null): n is number {
  return n !== null && Number.isInteger(n) && n >= 1 && n <= 49;
}

function formatBall(number: number) {
  return String(number).padStart(2, '0');
}

type BallNodes = { ball: SVGGElement; face: SVGGElement | null };
type Capture = Point & { started: number; entryProgress: number; vx: number; vy: number; angle: number; spin: number; turnRate: number };

function faceTransform(pose: FacePose) {
  return `translate(${pose.x.toFixed(2)} ${pose.y.toFixed(2)}) rotate(${pose.degrees.toFixed(1)})`;
}

function paintFace(node: SVGGElement | null, pose: FacePose) {
  if (!node) return;
  node.setAttribute('transform', faceTransform(pose));
  node.setAttribute('opacity', '1');
}

function paintPoolBall(nodes: BallNodes, body: Body) {
  nodes.ball.setAttribute('transform', `translate(${body.x.toFixed(2)} ${body.y.toFixed(2)})`);
  paintFace(nodes.face, facePose(BALL_RADIUS, body.angle, body.spin));
}

function usePhoneView() {
  const [phone, setPhone] = useState(() =>
    typeof window !== 'undefined' && !!window.matchMedia?.('(max-width: 520px)').matches,
  );
  useEffect(() => {
    if (!window.matchMedia) return;
    const query = window.matchMedia('(max-width: 520px)');
    const onChange = () => setPhone(query.matches);
    onChange();
    if (query.addEventListener) query.addEventListener('change', onChange);
    else query.addListener(onChange);
    return () => {
      if (query.removeEventListener) query.removeEventListener('change', onChange);
      else query.removeListener(onChange);
    };
  }, []);
  return phone;
}

function useSystemReducedMotion() {
  const [reduce, setReduce] = useState(() =>
    typeof window !== 'undefined' && !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches,
  );
  useEffect(() => {
    if (!window.matchMedia) return;
    const query = window.matchMedia('(prefers-reduced-motion: reduce)');
    const onChange = () => setReduce(query.matches);
    onChange();
    if (query.addEventListener) query.addEventListener('change', onChange);
    else query.addListener(onChange);
    return () => {
      if (query.removeEventListener) query.removeEventListener('change', onChange);
      else query.removeListener(onChange);
    };
  }, []);
  return reduce;
}

function Ball({ number, radius, ids, faceRef, initialFacePose }: { number: number; radius: number; ids: Record<BallColor, string>; faceRef?: Ref<SVGGElement>; initialFacePose?: FacePose }) {
  const color = ballColor(number);
  const underlined = number === 6 || number === 9;
  return <g className="dm-ball">
    <circle r={radius} fill={`url(#${ids[color]})`} stroke="rgba(10, 20, 32, .52)" strokeWidth=".85" />
    <g ref={faceRef} className="dm-ball-face" transform={initialFacePose ? faceTransform(initialFacePose) : undefined}>
      <circle cx={-radius * 0.04} cy={radius * 0.02} r={radius * 0.74} fill="#fbfdff" opacity=".98" />
      <text x={-radius * 0.04} y={underlined ? radius * 0.02 : radius * 0.08} textAnchor="middle" dominantBaseline="central" fill="#0f172a" fontSize={radius * 1.12} fontWeight="800" fontFamily="Arial, sans-serif">{formatBall(number)}</text>
      {underlined && <rect x={-radius * 0.42} y={radius * 0.42} width={radius * 0.76} height={radius * 0.12} rx={radius * 0.04} fill="#0f172a" />}
    </g>
    <ellipse cx={-radius * 0.32} cy={-radius * 0.58} rx={radius * 0.27} ry={radius * 0.12} fill="#fff" opacity=".7" transform={`rotate(-25 ${-radius * 0.32} ${-radius * 0.58})`} />
  </g>;
}

export default function DrawMachine({
  phase,
  phaseStartedAt,
  drawn,
  activeBall,
  activeIndex,
  captureDuration = CAPTURE_DURATION,
  liftDuration = LIFT_DURATION,
  rollDuration = ROLL_DURATION,
  lang,
  reducedMotion,
  active = true,
}: Props) {
  const uniqueId = useId().replace(/[^a-zA-Z0-9_-]/g, '');
  const id = (name: string) => `dm-${uniqueId}-${name}`;
  const ids: Record<BallColor, string> = { red: id('red'), blue: id('blue'), green: id('green') };
  const systemReduced = useSystemReducedMotion();
  const phoneView = usePhoneView();
  const motionOff = reducedMotion || systemReduced;
  const remaining = new Set(remainingBalls(drawn, activeBall));
  const pool = POOL.filter(ball => remaining.has(ball.number));
  const validIndex = activeIndex !== null && Number.isInteger(activeIndex) && activeIndex >= 0 && activeIndex <= 6;
  const showActive = (phase === 'capturing' || phase === 'lifting' || phase === 'rolling') && validBall(activeBall) && validIndex && !drawn.includes(activeBall);
  const target = validIndex && activeIndex === 6 ? BONUS_SLOT : MAIN_SLOTS[validIndex ? activeIndex : 0];
  const bodies = useRef<Body[]>(makeBodies());
  const poolNodes = useRef(new Map<number, SVGGElement>());
  const faceNodes = useRef(new Map<number, SVGGElement>());
  const captureNode = useRef<SVGGElement>(null);
  const captureFace = useRef<SVGGElement>(null);
  const transportNode = useRef<SVGGElement>(null);
  const transportFace = useRef<SVGGElement>(null);
  const liftRod = useRef<SVGRectElement>(null);
  const liftCup = useRef<SVGGElement>(null);
  const capture = useRef<Capture | null>(null);
  const transportStarted = useRef(0);
  const transportEntryProgress = useRef(0);
  const retractionStarted = useRef<number | null>(null);
  const previousObstacle = useRef<Obstacle | null>(null);
  const previousPhase = useRef<MachinePhase>(phase);
  const phaseIdentity = useRef<{ phase: MachinePhase; activeBall: number | null; activeIndex: number | null; drawnLength: number } | null>(null);
  const lastPhaseStartedAt = useRef<number | null | undefined>(undefined);
  // Keep a separate visual clock: even the mixing forces must not advance
  // while the physical machine is paused. Existing callers default to active.
  const clock = useRef({ pausedAt: null as number | null, pausedFor: 0 });
  const frame = useRef<number | null>(null);
  const frameGeneration = useRef(0);
  const lastFrame = useRef<number | null>(null);
  const tickRef = useRef<((now: number) => void) | null>(null);
  const rotor = useRef<SVGGElement>(null);
  const pausedDuration = (now: number) => clock.current.pausedFor + (clock.current.pausedAt === null ? 0 : now - clock.current.pausedAt);
  const visualTime = (now: number) => now - pausedDuration(now);
  const cancelFrame = () => {
    frameGeneration.current++;
    if (frame.current !== null) cancelAnimationFrame(frame.current);
    frame.current = null;
    lastFrame.current = null;
  };
  const scheduleFrame = () => {
    if (clock.current.pausedAt === null && frame.current === null && tickRef.current) {
      const generation = ++frameGeneration.current;
      frame.current = requestAnimationFrame(now => {
        if (frameGeneration.current === generation) tickRef.current?.(now);
      });
    }
  };

  useLayoutEffect(() => {
    const syncPlayback = () => {
      const now = performance.now();
      const paused = !active || (typeof document !== 'undefined' && document.hidden);
      if (paused) {
        if (clock.current.pausedAt === null) clock.current.pausedAt = now;
        cancelFrame();
      } else {
        if (clock.current.pausedAt !== null) {
          clock.current.pausedFor += now - clock.current.pausedAt;
          clock.current.pausedAt = null;
        }
        scheduleFrame();
      }
      if (rotor.current) rotor.current.style.animationPlayState = paused ? 'paused' : 'running';
    };
    syncPlayback();
    if (typeof document !== 'undefined') document.addEventListener('visibilitychange', syncPlayback);
    return () => {
      if (typeof document !== 'undefined') document.removeEventListener('visibilitychange', syncPlayback);
      cancelFrame();
    };
  }, [active]);

  const paintLift = (ballY: number) => {
    // The cup stays exactly one ball radius below the ball. The telescoping
    // stem ends at the fixed intake, rather than expanding independently.
    const cupY = ballY + DELIVERY_RADIUS;
    liftCup.current?.setAttribute('transform', `translate(430 ${cupY.toFixed(2)})`);
    liftRod.current?.setAttribute('y', cupY.toFixed(2));
    liftRod.current?.setAttribute('height', Math.max(0, CAPTURE_END.y + DELIVERY_RADIUS - cupY).toFixed(2));
  };
  const paintCapture = (start: Capture, progress: number) => {
    const { x, y, radius } = capturePosition(start, progress);
    captureNode.current?.setAttribute('transform', `translate(${x.toFixed(2)} ${y.toFixed(2)}) scale(${(radius / BALL_RADIUS).toFixed(3)})`);
    paintFace(captureFace.current, captureFacePose(BALL_RADIUS, start, progress));
  };
  const paintTransport = (transportPhase: 'lifting' | 'rolling', progress: number): Obstacle => {
    const position = transportPhase === 'lifting'
      ? liftPosition(progress)
      : rollingPosition(validIndex ? activeIndex : 0, progress);
    transportNode.current?.setAttribute('transform', `translate(${position.x.toFixed(2)} ${position.y.toFixed(2)})`);
    if (transportPhase === 'rolling') paintFace(transportFace.current, rollingFacePose(validIndex ? activeIndex : 0, progress));
    paintLift(transportPhase === 'lifting' ? position.y : LIFT_TOP.y);
    return { ...position, radius: DELIVERY_RADIUS };
  };

  useLayoutEffect(() => {
    const wallNow = performance.now();
    const enteredAt = visualTime(wallNow);
    // Graceful fallback for callers that have not supplied a controller clock.
    const startedAt = typeof phaseStartedAt === 'number' && Number.isFinite(phaseStartedAt) ? phaseStartedAt - pausedDuration(wallNow) : enteredAt;
    const identity = phaseIdentity.current;
    const samePhase = identity && identity.phase === phase && identity.activeBall === activeBall &&
      identity.activeIndex === activeIndex && identity.drawnLength === drawn.length;
    if (samePhase) {
      // A controller rebase is not a new capture: retain the last painted
      // trajectory and its entry progress, adjusting only its clock origin.
      if (phaseStartedAt !== lastPhaseStartedAt.current && typeof phaseStartedAt === 'number' && Number.isFinite(phaseStartedAt)) {
        if (phase === 'capturing' && capture.current) capture.current.started = startedAt;
        if (phase === 'lifting' || phase === 'rolling') transportStarted.current = startedAt;
      }
      lastPhaseStartedAt.current = phaseStartedAt;
      return;
    }
    phaseIdentity.current = { phase, activeBall, activeIndex, drawnLength: drawn.length };
    lastPhaseStartedAt.current = phaseStartedAt;
    // A new draw restores all 49 bodies; an ordinary landing never resets them.
    if (phase === 'mixing' && previousPhase.current === 'ready' && drawn.length === 0) {
      bodies.current = makeBodies();
      for (const body of bodies.current) {
        const node = poolNodes.current.get(body.number);
        if (node) paintPoolBall({ ball: node, face: faceNodes.current.get(body.number) ?? null }, body);
      }
    }
    if (phase === 'capturing' && showActive && validBall(activeBall)) {
      // This is the last position actually painted by the previous rAF, not a
      // guessed pile position. The same ball replaces the removed pool node.
      const body = bodies.current[activeBall - 1];
      const entryProgress = phaseProgress(enteredAt, startedAt, captureDuration);
      // The remaining interval is shorter after a late commit. Scale the cubic
      // and face rates so their initial velocities still match the painted ball.
      const remaining = 1 - entryProgress;
      capture.current = {
        x: body.x, y: body.y, vx: body.vx * remaining, vy: body.vy * remaining, angle: body.angle % (Math.PI * 2),
        spin: body.spin % (Math.PI * 2), turnRate: body.turnRate * remaining, started: startedAt, entryProgress,
      };
      paintCapture(capture.current, phaseEntryProgress(enteredAt, startedAt, captureDuration, entryProgress));
      previousObstacle.current = { x: body.x, y: body.y, radius: BALL_RADIUS };
    } else {
      capture.current = null;
    }
    if (phase === 'lifting' || phase === 'rolling') {
      const duration = phase === 'lifting' ? liftDuration : rollDuration;
      transportStarted.current = startedAt;
      transportEntryProgress.current = phaseProgress(enteredAt, startedAt, duration);
      retractionStarted.current = null;
      previousObstacle.current = { ...(phase === 'lifting' ? CAPTURE_END : LIFT_TOP), radius: DELIVERY_RADIUS };
      paintTransport(phase, phaseEntryProgress(enteredAt, startedAt, duration, transportEntryProgress.current));
    } else if ((phase === 'mixing' || phase === 'ready') && previousPhase.current === 'rolling' && !motionOff) {
      retractionStarted.current = enteredAt;
      paintLift(LIFT_TOP.y);
    } else {
      retractionStarted.current = null;
      paintLift(CAPTURE_END.y);
    }
    previousPhase.current = phase;
  }, [phase, phaseStartedAt, activeBall, activeIndex, drawn.length, captureDuration, liftDuration, rollDuration]);

  useLayoutEffect(() => {
    if (motionOff) paintLift(phase === 'lifting' || phase === 'rolling' ? LIFT_TOP.y : CAPTURE_END.y);
    if (motionOff && phase === 'capturing' && capture.current) {
      paintCapture(capture.current, 1);
      const visibleBodies = bodies.current.filter(body => poolNodes.current.has(body.number));
      const now = visualTime(performance.now());
      stepBodies(visibleBodies, 0, now / 1000, { ...CAPTURE_END, radius: DELIVERY_RADIUS });
      for (const body of visibleBodies) {
        const node = poolNodes.current.get(body.number);
        if (node) paintPoolBall({ ball: node, face: faceNodes.current.get(body.number) ?? null }, body);
      }
      // If the preference changes again during capture, do not jump backward.
      capture.current = { ...CAPTURE_END, vx: 0, vy: 0, angle: 0, spin: 0, turnRate: 0, started: now - captureDuration * 1000, entryProgress: 1 };
    }
  }, [motionOff, phase, captureDuration]);

  useEffect(() => {
    if (motionOff || (phase === 'ready' && retractionStarted.current === null)) return;
    const tick = (wallNow: number) => {
      frame.current = null;
      // Guard even a callback that was already dispatched when visibility changed.
      if (clock.current.pausedAt !== null || (typeof document !== 'undefined' && document.hidden)) return;
      const now = visualTime(wallNow);
      const elapsed = lastFrame.current === null ? 0 : Math.min((now - lastFrame.current) / 1000, .033);
      lastFrame.current = now;
      const visibleBodies = bodies.current.filter(body => poolNodes.current.has(body.number));
      let obstacle: Obstacle | undefined;
      if (phase === 'capturing' && capture.current) {
        const progress = phaseEntryProgress(now, capture.current.started, captureDuration, capture.current.entryProgress);
        obstacle = capturePosition(capture.current, progress);
        paintCapture(capture.current, progress);
      } else if ((phase === 'lifting' || phase === 'rolling') && showActive) {
        const duration = phase === 'lifting' ? liftDuration : rollDuration;
        const progress = phaseEntryProgress(now, transportStarted.current, duration, transportEntryProgress.current);
        obstacle = paintTransport(phase, progress);
      } else if (retractionStarted.current !== null) {
        const progress = Math.min(1, (now - retractionStarted.current) / 650);
        paintLift(liftPosition(1 - progress).y);
        if (progress >= 1) retractionStarted.current = null;
      }
      const previous = previousObstacle.current;
      const travel = obstacle && previous ? Math.hypot(obstacle.x - previous.x, obstacle.y - previous.y) : 0;
      const steps = Math.min(48, Math.max(1, Math.ceil(elapsed / .017), Math.ceil(travel / BALL_RADIUS)));
      for (let i = 1; i <= steps && phase !== 'ready'; i++) {
        const intermediate = obstacle && previous ? {
          x: previous.x + (obstacle.x - previous.x) * i / steps,
          y: previous.y + (obstacle.y - previous.y) * i / steps,
          radius: previous.radius + (obstacle.radius - previous.radius) * i / steps,
        } : obstacle;
        stepBodies(visibleBodies, elapsed / steps, now / 1000, intermediate);
      }
      previousObstacle.current = obstacle ?? null;
      for (const body of visibleBodies) {
        const node = poolNodes.current.get(body.number);
        if (node) paintPoolBall({ ball: node, face: faceNodes.current.get(body.number) ?? null }, body);
      }
      if (phase !== 'ready' || retractionStarted.current !== null) scheduleFrame();
      else tickRef.current = null;
    };
    tickRef.current = tick;
    scheduleFrame();
    return () => {
      tickRef.current = null;
      cancelFrame();
    };
  }, [phase, motionOff, showActive, activeIndex, captureDuration, liftDuration, rollDuration]);

  const isZh = lang === 'zh';
  const text = {
    ready: isZh ? '準備就緒' : 'READY',
    mixing: isZh ? '高速攪珠中' : 'MIXING',
    capturing: isZh ? '球體入管' : 'CAPTURING',
    lifting: isZh ? '升降棒升起' : 'LIFTING',
    rolling: isZh ? '落槽展示' : 'ROLLING',
  }[phase];
  const visibleDrawn = drawn.slice(0, 7).filter(validBall);
  const mainText = drawn.slice(0, 6).filter(validBall).map(formatBall).join(' · ');
  const bonusText = validBall(drawn[6] ?? null) ? formatBall(drawn[6]) : '—';
  const spokenActive = showActive && validBall(activeBall)
    ? (isZh ? `，目前球號 ${formatBall(activeBall)}` : `, current ball ${formatBall(activeBall)}`)
    : '';
  const announcement = isZh
    ? `${text}。已落槽 ${visibleDrawn.length} 球。正選：${mainText || '尚未抽出'}。特別號：${bonusText}${spokenActive}。`
    : `${text}. ${visibleDrawn.length} balls in slots. Main: ${mainText || 'none yet'}. Bonus: ${bonusText}${spokenActive}.`;

  return <div className={`dm-root dm-phase-${phase} ${motionOff ? 'dm-reduced' : ''} ${phase !== 'ready' ? 'dm-running' : ''} ${activeIndex === 6 ? 'dm-target-bonus' : 'dm-target-main'}`} role="group" aria-label={isZh ? '模擬攪珠機' : 'Simulated draw machine'}>
    <svg className="dm-svg" viewBox={phoneView ? PHONE_VIEWBOX : DESKTOP_VIEWBOX} aria-hidden="true" focusable="false">
      <defs>
        <radialGradient id={id('stage')} cx="50%" cy="32%" r="72%"><stop stopColor="#12364a"/><stop offset=".55" stopColor="#091d2d"/><stop offset="1" stopColor="#05101a"/></radialGradient>
        <radialGradient id={id('glass')} cx="36%" cy="25%"><stop stopColor="#e0f7ff" stopOpacity=".24"/><stop offset=".52" stopColor="#7dd3fc" stopOpacity=".06"/><stop offset=".85" stopColor="#38bdf8" stopOpacity=".10"/><stop offset="1" stopColor="#bae6fd" stopOpacity=".30"/></radialGradient>
        <linearGradient id={id('metal')} x1="0" y1="0" x2="1" y2="0"><stop stopColor="#9a772f"/><stop offset=".24" stopColor="#f6df9d"/><stop offset=".5" stopColor="#d4af37"/><stop offset=".75" stopColor="#faebc0"/><stop offset="1" stopColor="#8c6a24"/></linearGradient>
        <linearGradient id={id('body')} x1="0" y1="0" x2="1" y2="0"><stop stopColor="#0f1f2c"/><stop offset=".28" stopColor="#243a4d"/><stop offset=".6" stopColor="#162836"/><stop offset="1" stopColor="#0c1823"/></linearGradient>
        <linearGradient id={id('tube')} x1="0" y1="0" x2="1" y2="0"><stop stopColor="#6490a8" stopOpacity=".22"/><stop offset=".22" stopColor="#ffffff" stopOpacity=".46"/><stop offset=".52" stopColor="#bae6fd" stopOpacity=".10"/><stop offset=".8" stopColor="#ffffff" stopOpacity=".38"/><stop offset="1" stopColor="#5c8499" stopOpacity=".22"/></linearGradient>
        <radialGradient id={ids.red} cx="28%" cy="20%" r="78%"><stop stopColor="#fca5a5"/><stop offset=".38" stopColor="#dc2626"/><stop offset="1" stopColor="#7f1d1d"/></radialGradient>
        <radialGradient id={ids.blue} cx="28%" cy="20%" r="78%"><stop stopColor="#bae6fd"/><stop offset=".38" stopColor="#0284c7"/><stop offset="1" stopColor="#0c4a6e"/></radialGradient>
        <radialGradient id={ids.green} cx="28%" cy="20%" r="78%"><stop stopColor="#bbf7d0"/><stop offset=".38" stopColor="#16a34a"/><stop offset="1" stopColor="#14532d"/></radialGradient>
        <clipPath id={id('globe-clip')}><circle cx="430" cy="271" r="199"/></clipPath>
      </defs>
      <rect width="860" height="610" rx="20" fill={`url(#${id('stage')})`}/>
      <path d="M 0 515 Q 430 494 860 515 V 610 H 0 Z" fill="#081622"/>
      <path d="M 0 515 Q 430 494 860 515" fill="none" stroke="#d4af37" strokeOpacity=".35" strokeWidth="2"/>
      <ellipse cx="430" cy="576" rx="225" ry="21" fill="#02080d" opacity=".68"/>
      <text x={phoneView ? 156 : 96} y="42" fill="#f3d689" fontSize="11" fontWeight="800" letterSpacing="2" fontFamily="Arial, sans-serif">{isZh ? '6/49 物理攪珠機' : '6/49 DRAW MACHINE'}</text>
      <text x={phoneView ? 720 : 764} y="42" textAnchor="end" fill="#8fb0c4" fontSize="10" fontWeight="700" letterSpacing="1.5" fontFamily="Arial, sans-serif">{isZh ? '物理模擬 · 非官方' : 'SIMULATION · UNOFFICIAL'}</text>

      {/* Brushed steel & champagne-gold structural hoops */}
      {[
        'M 388 52 C 282 50 195 132 194 267 C 193 331 211 386 240 420',
        'M 472 52 C 578 50 665 132 666 267 C 667 331 649 386 620 420',
      ].map((path, index) => <g key={index} fill="none" strokeLinecap="round">
        <path d={path} stroke="#c8a44d" strokeWidth="27" opacity=".75"/>
        <path d={path} stroke="#cbd5e1" strokeWidth="21"/>
        <path d={path} stroke="#ffffff" strokeWidth="3" opacity=".65"/>
      </g>)}

      {/* Heavy gunmetal & champagne-gold HKJC pedestal */}
      <path d="M 300 469 Q 430 453 560 469 L 550 558 Q 430 580 310 558 Z" fill={`url(#${id('body')})`} stroke="#365165" strokeWidth="2"/>
      <path d="M 315 506 Q 430 520 545 506 L 541 546 Q 430 561 319 546 Z" fill="#07121b" opacity=".45"/>
      <path d="M 332 534 Q 430 547 528 534" fill="none" stroke="#d4af37" strokeWidth="2" opacity=".6"/>
      <ellipse cx="430" cy="474" rx="181" ry="24" fill="#1b3040" stroke="#c8a44d" strokeWidth="2"/>
      <ellipse cx="430" cy="468" rx="174" ry="20" fill={`url(#${id('metal')})`}/>
      <path d="M 270 477 Q 430 504 590 477" fill="none" stroke="#10b981" strokeWidth="3.5" opacity=".88"/>
      <ellipse cx="430" cy="457" rx="135" ry="23" fill="#233849" stroke="#d4af37" strokeWidth="2.5"/>

      {/* Glass shell and rear layer of the drum. */}
      <circle cx="430" cy="271" r="205" fill={`url(#${id('glass')})`} stroke="#7ba6be" strokeWidth="3"/>
      <circle cx="430" cy="271" r="198" fill="none" stroke="#e0f2fe" strokeOpacity=".48" strokeWidth="1.8"/>
      <g clipPath={`url(#${id('globe-clip')})`}>
        <ellipse cx="430" cy="442" rx="143" ry="26" fill="#1a2f40" stroke="#d4af37" strokeWidth="2.5"/>
        <ellipse cx="430" cy="438" rx="134" ry="21" fill="#2d4658" stroke="#648399" strokeWidth="1.5"/>
        <g transform="translate(430 438) scale(1 .15)">
          <g ref={rotor} className="dm-plate-rotor">
            <circle r="112" fill="none" stroke="#e0be70" strokeWidth="4" opacity=".85"/>
            {[0, 45, 90, 135].map(angle => <line key={angle} x1="-105" y1="0" x2="105" y2="0" stroke="#f3d689" strokeWidth="4" opacity=".9" transform={`rotate(${angle})`}/>)}
            <circle r="24" fill="#d4af37" stroke="#fef08a" strokeWidth="3"/>
          </g>
        </g>
        <rect x="407" y="86" width="46" height="361" rx="20" fill={`url(#${id('tube')})`} stroke="#7ca5bc" strokeOpacity=".85" strokeWidth="2"/>
        <path d="M 412 103 V 426 M 448 103 V 426" fill="none" stroke="#e0f2fe" opacity=".55" strokeWidth="1.5"/>
        {/* A telescoping stem and cup share the lifted ball's y-coordinate. */}
        <rect ref={liftRod} x="425" y="447.5" width="10" height="0" rx="5" fill="#cbd5e1" stroke="#64748b" strokeWidth="1"/>
        <g ref={liftCup} transform="translate(430 447.5)">
          <path d="M -18 -2 Q -16 6 0 6 Q 16 6 18 -2 Z" fill="#d4af37" stroke="#926b1c" strokeWidth="1.5"/>
          <ellipse rx="18" ry="3.5" fill="#fef08a" stroke="#c8a44d" strokeWidth="1"/>
        </g>
        {pool.map(ball => <g key={ball.number} className="dm-pool-ball" data-number={ball.number}
          transform={`translate(${ball.x} ${ball.y})`}
          ref={node => {
            if (node) {
              poolNodes.current.set(ball.number, node);
              paintPoolBall({ ball: node, face: faceNodes.current.get(ball.number) ?? null }, bodies.current[ball.number - 1]);
            } else poolNodes.current.delete(ball.number);
          }}>
          <Ball number={ball.number} radius={BALL_RADIUS} ids={ids} faceRef={node => {
            if (node) {
              faceNodes.current.set(ball.number, node);
              const body = bodies.current[ball.number - 1];
              paintFace(node, facePose(BALL_RADIUS, body.angle, body.spin));
            } else faceNodes.current.delete(ball.number);
          }}/>
        </g>)}
        {showActive && validBall(activeBall) && phase === 'capturing' &&
          <g ref={captureNode} className="dm-capture-ball" data-number={activeBall}><Ball number={activeBall} radius={BALL_RADIUS} ids={ids} faceRef={captureFace}/></g>}
        <path d="M 270 217 Q 286 139 344 102" fill="none" stroke="#fff" strokeWidth="8" strokeLinecap="round" opacity=".24"/>
        <path d="M 580 167 Q 610 235 596 310" fill="none" stroke="#bae6fd" strokeWidth="4" strokeLinecap="round" opacity=".26"/>
        <ellipse cx="353" cy="150" rx="43" ry="9" transform="rotate(-37 353 150)" fill="#fff" opacity=".16"/>
      </g>
      <ellipse cx="430" cy="72" rx="32" ry="13" fill={`url(#${id('metal')})`} stroke="#9a772f" strokeWidth="2"/>
      <ellipse cx="430" cy="71" rx="21" ry="10" fill="#233849" stroke="#f6df9d"/>

      {/* Clear delivery channels; each numbered pocket branches off the lane. */}
      {[LEFT_LANE, RIGHT_LANE].map((path, index) => <g key={index} fill="none" strokeLinecap="round" strokeLinejoin="round">
        <path d={path} stroke={index === 1 ? '#c8a44d' : '#648da6'} strokeWidth="45" opacity=".46"/>
        <path d={path} stroke="#0f2536" strokeWidth="40" opacity=".68"/>
        <path d={path} stroke="#e0f2fe" strokeWidth="2" opacity=".42"/>
      </g>)}
      {MAIN_SLOTS.map((slot, index) => <g key={index}>
        <line x1={slot.x} y1={slot.y} x2={slot.x + 42} y2={slot.y} stroke="#648da6" strokeWidth="44" opacity=".45"/>
        <line x1={slot.x} y1={slot.y} x2={slot.x + 42} y2={slot.y} stroke="#0f2536" strokeWidth="40" opacity=".7"/>
        <circle cx={slot.x} cy={slot.y} r="21.5" fill="#0d1e2c" stroke="#94b8cc" strokeWidth="2"/>
        <circle cx={slot.x} cy={slot.y} r="19.5" fill="#091622" stroke="#e0f2fe" strokeOpacity=".35" strokeWidth=".8"/>
        <text x={slot.x - 31} y={slot.y + 4} textAnchor="end" fill="#94b8cc" fontSize="10" fontWeight="800" fontFamily="Arial, sans-serif">{String(index + 1).padStart(2, '0')}</text>
        {validBall(drawn[index] ?? null) && <g transform={`translate(${slot.x} ${slot.y})`}><Ball number={drawn[index]} radius={DELIVERY_RADIUS} ids={ids} initialFacePose={rollingFacePose(index, 1)}/></g>}
      </g>)}
      <line x1="616" y1="280" x2={BONUS_SLOT.x} y2={BONUS_SLOT.y} stroke="#c8a44d" strokeWidth="44" opacity=".52"/>
      <line x1="616" y1="280" x2={BONUS_SLOT.x} y2={BONUS_SLOT.y} stroke="#1d1a10" strokeWidth="40" opacity=".72"/>
      <circle cx={BONUS_SLOT.x} cy={BONUS_SLOT.y} r="23" fill="#1c190f" stroke="#eab308" strokeWidth="2.5"/>
      <circle cx={BONUS_SLOT.x} cy={BONUS_SLOT.y} r="20.5" fill="#14120a" stroke="#fde047" strokeOpacity=".5" strokeWidth=".8"/>
      <text x="680" y="283" fill="#fde047" fontSize="11" fontWeight="800" fontFamily="Arial, sans-serif">{isZh ? '特別號' : 'BONUS'}</text>
      <text x="680" y="298" fill="#94b8cc" fontSize="9" fontFamily="Arial, sans-serif">{isZh ? '第 7 球' : 'BALL 07'}</text>
      {validBall(drawn[6] ?? null) && <g transform={`translate(${BONUS_SLOT.x} ${BONUS_SLOT.y})`}><Ball number={drawn[6]} radius={DELIVERY_RADIUS} ids={ids} initialFacePose={rollingFacePose(6, 1)}/></g>}
      {showActive && validBall(activeBall) && phase !== 'capturing' && (motionOff
          ? <g transform={`translate(${phase === 'lifting' ? 430 : target.x} ${phase === 'lifting' ? 74 : target.y})`}><Ball number={activeBall} radius={DELIVERY_RADIUS} ids={ids} initialFacePose={phase === 'rolling' ? rollingFacePose(validIndex ? activeIndex : 0, 1) : undefined}/></g>
          : <g ref={transportNode} className="dm-moving-ball" transform={phase === 'lifting' ? 'translate(430 428)' : 'translate(430 74)'}><Ball number={activeBall} radius={DELIVERY_RADIUS} ids={ids} faceRef={transportFace}/></g>
      )}
      <text x="430" y="541" textAnchor="middle" fill="#e6cc86" fontSize="11" fontWeight="800" letterSpacing="3" fontFamily="Arial, sans-serif">MARK SIX · 6 / 49</text>
    </svg>
    <div className="dm-readout" aria-hidden="true">
      <span className="dm-readout-state"><span className="dm-state-dot" />{text}</span>
      <span className="dm-readout-results"><span>{isZh ? '正選' : 'MAIN'}</span> {mainText || '—'} <i/> <span>{isZh ? '特別號' : 'BONUS'}</span> {bonusText}</span>
    </div>
    <span className="dm-sr-only" role="status" aria-live="polite" aria-atomic="true">{announcement}</span>
  </div>;
}
