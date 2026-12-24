import { describe, expect, it, vi } from 'vitest';
import * as React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import DrawMachine from '../components/DrawMachine';
import {
  BALL_RADIUS, BONUS_SLOT, CAPTURE_DURATION, CAPTURE_END, DELIVERY_RADIUS,
  LIFT_DURATION, LIFT_TOP, MAIN_SLOTS, ROLL_DURATION, advanceFaceRotation, captureFacePose,
  capturePosition, facePose, liftPosition, makeBodies, phaseEntryProgress, phaseProgress,
  rollingFacePose, rollingPosition, stepBodies, type Body, type FacePose,
} from './draw-mixing';
import { drawTimeline, INITIAL_MIX_MS } from './draw-timeline';

function fixedSpeed(speed: number, fps = 60, seconds = 3): Body {
  const body = makeBodies()[0];
  body.vx = speed;
  for (let i = 0; i < fps * seconds; i++) advanceFaceRotation(body, 1 / fps);
  return body;
}

function expectSamePose(a: FacePose, b: FacePose, precision = 8) {
  expect(a.x).toBeCloseTo(b.x, precision);
  expect(a.y).toBeCloseTo(b.y, precision);
  expect(a.degrees).toBeCloseTo(b.degrees, precision);
}

describe('readable speed-driven ball rotation', () => {
  it('turns only in the direction of travel, remains readable, and keeps its pose on landing', () => {
    for (let index = 0; index <= 6; index++) {
      const direction = index === 6 ? 1 : -1;
      const junction = rollingPosition(index, .74);
      const slot = index === 6 ? BONUS_SLOT : MAIN_SLOTS[index];
      expect(Math.sign(slot.x - LIFT_TOP.x)).toBe(direction);
      expect(Math.sign(slot.x - junction.x)).toBe(direction);
      let previous = rollingFacePose(index, 0);
      expectSamePose(previous, { x: 0, y: 0, degrees: 0 });
      for (let frame = 1; frame <= 1000; frame++) {
        const pose = rollingFacePose(index, frame / 1000);
        expect(direction * (pose.degrees - previous.degrees)).toBeGreaterThanOrEqual(-1e-10);
        expect(Math.abs(pose.degrees - previous.degrees)).toBeLessThan(2);
        expect(Math.abs(pose.degrees)).toBeLessThanOrEqual(24);
        const radians = pose.degrees * Math.PI / 180;
        const cx = pose.x + DELIVERY_RADIUS * (-.06 * Math.cos(radians) - .03 * Math.sin(radians));
        const cy = pose.y + DELIVERY_RADIUS * (-.06 * Math.sin(radians) + .03 * Math.cos(radians));
        expect(Math.hypot(cx, cy) + DELIVERY_RADIUS * .78).toBeLessThan(DELIVERY_RADIUS);
        previous = pose;
      }
      expect(previous.degrees).toBeCloseTo(direction * 24, 10);
      // The stationary pocket uses this exact same pose, including translation.
      expectSamePose(previous, rollingFacePose(index, 1));
      expectSamePose(rollingFacePose(index, 2), previous);
      const justBeforeLand = rollingFacePose(index, .9999);
      expect(Math.abs(justBeforeLand.degrees - previous.degrees)).toBeLessThan(.0001);
      expect(direction * (rollingFacePose(index, .95).degrees - rollingFacePose(index, .74).degrees)).toBeGreaterThan(0);
    }
    expect(rollingFacePose(0, .5).degrees).toBeLessThan(0);
    expect(rollingFacePose(6, .5).degrees).toBeGreaterThan(0);
  });

  it('uses the controller clock despite a 200ms late commit and reaches each shared deadline', () => {
    const started = 50_000, commit = started + 200;
    const [captureEvent, liftEvent, rollEvent, landEvent] = drawTimeline();
    expect(INITIAL_MIX_MS).toBe(30_000);
    const phases = [
      { duration: CAPTURE_DURATION, slot: liftEvent.at - captureEvent.at },
      { duration: LIFT_DURATION, slot: rollEvent.at - liftEvent.at },
      { duration: ROLL_DURATION, slot: landEvent.at - rollEvent.at },
    ];
    for (const { duration, slot } of phases) {
      const end = started + duration * 1000;
      const entry = phaseProgress(commit, started, duration);
      expect(entry).toBeCloseTo(200 / (duration * 1000), 12);
      expect(phaseProgress(started - 1, started, duration)).toBe(0);
      expect(phaseEntryProgress(commit, started, duration, entry)).toBe(0);
      expect(phaseEntryProgress((commit + end) / 2, started, duration, entry)).toBeCloseTo(.5, 12);
      expect(phaseEntryProgress(end, started, duration, entry)).toBe(1);
      expect(phaseEntryProgress(started + slot, started, duration, entry)).toBe(1);
      expect(started + slot - end).toBeCloseTo(50, 8);
      // Omitting the controller clock would instead finish 200ms too late.
      expect(phaseProgress(end, commit, duration)).toBeLessThan(1);
      // If even the deadline was missed, motion cannot be replayed in the past.
      const missedEntry = phaseProgress(end + 10, started, duration);
      expect(phaseEntryProgress(end + 10, started, duration, missedEntry)).toBe(1);
    }

    const capture = { x: 410, y: 200, vx: 40, vy: -20, angle: .8, spin: -.4, turnRate: .7 };
    const entry = phaseProgress(commit, started, CAPTURE_DURATION);
    const remaining = 1 - entry;
    const adjusted = { ...capture, vx: capture.vx * remaining, vy: capture.vy * remaining, turnRate: capture.turnRate * remaining };
    expect(capturePosition(adjusted, phaseEntryProgress(commit, started, CAPTURE_DURATION, entry)))
      .toEqual({ x: capture.x, y: capture.y, radius: BALL_RADIUS });
    expect(capturePosition(adjusted, phaseEntryProgress(started + CAPTURE_DURATION * 1000, started, CAPTURE_DURATION, entry)))
      .toEqual({ ...CAPTURE_END, radius: DELIVERY_RADIUS });
    // Even a final frame 60ms before the controller switches (10ms before the
    // animation deadline) is already close to the handoff position.
    const captureLast = capturePosition(adjusted, phaseEntryProgress(started + phases[0].slot - 60, started, CAPTURE_DURATION, entry));
    expect(Math.hypot(captureLast.x - CAPTURE_END.x, captureLast.y - CAPTURE_END.y)).toBeLessThan(1);
    const h = .01; // milliseconds
    const smallProgress = phaseEntryProgress(commit + h, started, CAPTURE_DURATION, entry);
    const next = capturePosition(adjusted, smallProgress);
    expect((next.x - capture.x) / (h / 1000)).toBeCloseTo(capture.vx, 1);
    expect((next.y - capture.y) / (h / 1000)).toBeCloseTo(capture.vy, 1);
    const projectedFace = facePose(BALL_RADIUS, capture.angle + capture.turnRate * h / 1000, capture.spin + capture.turnRate * .7 * h / 1000);
    expectSamePose(captureFacePose(BALL_RADIUS, adjusted, smallProgress), projectedFace, 5);

    const liftEntry = phaseProgress(commit, started, LIFT_DURATION);
    const liftStart = phaseEntryProgress(commit, started, LIFT_DURATION, liftEntry);
    const liftEnd = phaseEntryProgress(started + LIFT_DURATION * 1000, started, LIFT_DURATION, liftEntry);
    expect(liftPosition(liftStart)).toEqual(CAPTURE_END);
    expect(liftPosition(liftEnd)).toEqual(LIFT_TOP);
    const lastLift = liftPosition(phaseEntryProgress(started + phases[1].slot - 60, started, LIFT_DURATION, liftEntry));
    expect(Math.hypot(lastLift.x - LIFT_TOP.x, lastLift.y - LIFT_TOP.y)).toBeLessThan(1);

    const rollEntry = phaseProgress(commit, started, ROLL_DURATION);
    const rollStart = phaseEntryProgress(commit, started, ROLL_DURATION, rollEntry);
    const rollEnd = phaseEntryProgress(started + ROLL_DURATION * 1000, started, ROLL_DURATION, rollEntry);
    for (let index = 0; index <= 6; index++) {
      expect(rollingPosition(index, rollStart)).toEqual(LIFT_TOP);
      expect(rollingPosition(index, rollEnd)).toEqual(index === 6 ? BONUS_SLOT : MAIN_SLOTS[index]);
      expectSamePose(rollingFacePose(index, rollStart), { x: 0, y: 0, degrees: 0 });
      expectSamePose(rollingFacePose(index, rollEnd), rollingFacePose(index, 1));
      const last = rollingPosition(index, phaseEntryProgress(started + phases[2].slot - 60, started, ROLL_DURATION, rollEntry));
      const target = index === 6 ? BONUS_SLOT : MAIN_SLOTS[index];
      expect(Math.hypot(last.x - target.x, last.y - target.y)).toBeLessThan(1);
    }
  });

  it('renders landed numbers with the exact final rolling face transform', () => {
    // Server rendering verifies the actual SVG wiring without a browser.
    vi.stubGlobal('React', React);
    let markup: string;
    try {
      markup = renderToStaticMarkup(React.createElement(DrawMachine, {
        phase: 'ready', drawn: [1, 2, 3, 4, 5, 6, 7], activeBall: null,
        activeIndex: null, lang: 'en', reducedMotion: false,
      }));
    } finally {
      vi.unstubAllGlobals();
    }
    for (const index of [0, 6]) {
      const pose = rollingFacePose(index, 1);
      const transform = `transform="translate(${pose.x.toFixed(2)} ${pose.y.toFixed(2)}) rotate(${pose.degrees.toFixed(1)})"`;
      expect(markup).toContain(transform);
    }
  });

  it('scales moderately with speed, has inertia, and limits sudden impulses', () => {
    const stopped = fixedSpeed(0);
    expect(stopped.turnRate).toBe(0);
    expect(stopped.angle).toBe(0);
    expect(stopped.spin).toBe(0);

    const slow = fixedSpeed(35), fast = fixedSpeed(105);
    expect(slow.turnRate).toBeGreaterThan(.5);
    expect(slow.turnRate).toBeLessThan(.75);
    expect(fast.turnRate / slow.turnRate).toBeCloseTo(3, 8);
    expect(fixedSpeed(1000).turnRate).toBeCloseTo(fixedSpeed(150).turnRate, 8);
    expect(fixedSpeed(150).turnRate).toBeLessThan(2.7);

    const body = makeBodies()[0];
    body.vx = 150;
    advanceFaceRotation(body, 1 / 60);
    expect(body.turnRate).toBeGreaterThan(0);
    expect(body.turnRate).toBeLessThan(fixedSpeed(150).turnRate * .07);
    for (let i = 0; i < 60; i++) advanceFaceRotation(body, 1 / 60);
    const beforeStop = body.turnRate;
    body.vx = 0;
    advanceFaceRotation(body, 1 / 60);
    expect(body.turnRate / beforeStop).toBeGreaterThan(.93);
    expect(body.turnRate / beforeStop).toBeLessThan(1);
    const angle = body.angle;
    advanceFaceRotation(body, 0);
    expect(body.angle).toBe(angle);

    const at30 = fixedSpeed(100, 30), at60 = fixedSpeed(100, 60);
    expect(at30.turnRate).toBeCloseTo(at60.turnRate, 8);
    expect(Math.abs(at30.angle - at60.angle)).toBeLessThan(.02);
    const other = makeBodies()[1];
    other.vx = 100;
    for (let i = 0; i < 180; i++) advanceFaceRotation(other, 1 / 60);
    expect(other.turnRate).toBeLessThan(0);
  });

  it('keeps the full white patch and number visible and avoids upside-down text', () => {
    let maximumAngle = 0;
    for (let a = 0; a < 72; a++) for (let s = 0; s < 72; s++) {
      const pose = facePose(BALL_RADIUS, a * Math.PI / 36, s * Math.PI / 36);
      maximumAngle = Math.max(maximumAngle, Math.abs(pose.degrees));
      expect(Math.abs(pose.degrees)).toBeLessThanOrEqual(34);
      // The SVG white circle is centered at (-.06r, .03r), with radius .78r.
      // Rotate its center as well as translating it to check the whole patch.
      const radians = pose.degrees * Math.PI / 180;
      const cx = pose.x + BALL_RADIUS * (-.06 * Math.cos(radians) - .03 * Math.sin(radians));
      const cy = pose.y + BALL_RADIUS * (-.06 * Math.sin(radians) + .03 * Math.cos(radians));
      expect(Math.hypot(cx, cy) + BALL_RADIUS * .78).toBeLessThan(BALL_RADIUS);
    }
    expect(maximumAngle).toBeGreaterThan(30);
  });

  it('keeps all 49 faces moving smoothly across the full mixing simulation', () => {
    const bodies = makeBodies();
    const previous = bodies.map(body => facePose(BALL_RADIUS, body.angle, body.spin));
    const travel = bodies.map(() => Array<number>(10).fill(0));
    const ranges = bodies.map(() => ({ min: Infinity, max: -Infinity }));
    for (let frame = 0; frame < 30 * 60; frame++) {
      stepBodies(bodies, 1 / 60, frame / 60);
      bodies.forEach((body, i) => {
        const pose = facePose(BALL_RADIUS, body.angle, body.spin);
        const angleChange = Math.abs(pose.degrees - previous[i].degrees);
        expect(angleChange).toBeLessThan(2);
        expect(Math.hypot(pose.x - previous[i].x, pose.y - previous[i].y)).toBeLessThan(.1);
        travel[i][Math.floor(frame / 180)] += angleChange;
        ranges[i].min = Math.min(ranges[i].min, pose.degrees);
        ranges[i].max = Math.max(ranges[i].max, pose.degrees);
        previous[i] = pose;
      });
    }
    // Every ball keeps moving in each three-second interval, not only at startup.
    expect(Math.min(...travel.flat())).toBeGreaterThan(10);
    expect(Math.min(...ranges.map(range => range.max - range.min))).toBeGreaterThan(60);
  });

  it('joins the last painted pose and velocity, then settles smoothly to the front', () => {
    const bodies = makeBodies();
    for (let frame = 0; frame < 30 * 60; frame++) stepBodies(bodies, 1 / 60, frame / 60);
    for (const body of bodies) {
      // Capture snapshots wrap phase for numerical stability, as the component does.
      const motion = { angle: body.angle % (2 * Math.PI), spin: body.spin % (2 * Math.PI), turnRate: body.turnRate };
      const poolPose = facePose(BALL_RADIUS, body.angle, body.spin);
      expectSamePose(captureFacePose(BALL_RADIUS, motion, 0), poolPose);
      expectSamePose(captureFacePose(BALL_RADIUS, motion, -1), poolPose);

      // Its first derivative matches the pool animation rather than snapping to
      // a stationary pose as the captured node replaces the pool node.
      const h = .0001;
      const projected = facePose(BALL_RADIUS, motion.angle + motion.turnRate * h, motion.spin + motion.turnRate * .7 * h);
      expectSamePose(captureFacePose(BALL_RADIUS, motion, h / CAPTURE_DURATION), projected, 5);

      let previous = poolPose;
      for (let frame = 1; frame <= 36; frame++) {
        const pose = captureFacePose(BALL_RADIUS, motion, frame / 36);
        expect(Math.abs(pose.degrees - previous.degrees)).toBeLessThan(3);
        expect(Math.hypot(pose.x - previous.x, pose.y - previous.y)).toBeLessThan(.15);
        expect(Math.abs(pose.degrees)).toBeLessThanOrEqual(34);
        previous = pose;
      }
      expectSamePose(previous, { x: 0, y: 0, degrees: 0 });
      expectSamePose(captureFacePose(BALL_RADIUS, motion, 2), previous);
      const justBeforeEnd = captureFacePose(BALL_RADIUS, motion, 1 - h / CAPTURE_DURATION);
      expect(Math.abs(justBeforeEnd.degrees)).toBeLessThan(.00001);
    }
  });
});
