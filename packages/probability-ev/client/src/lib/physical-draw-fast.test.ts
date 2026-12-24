import { describe, expect, it } from 'vitest';
import { createFastPhysicalDrawMachine } from './physical-draw-fast';
import { CLASSROOM_MIX_STEPS, PhysicalDrawController } from './physical-draw-controller';
import {
  PHYSICAL_BALL_RADIUS,
  PHYSICAL_DRUM_RADIUS,
  PHYSICAL_INTAKE,
  type PhysicalBallPose,
} from './physical-draw-types';

const INTAKE_RADIUS = 0.4;
const intakeDistance = (p: PhysicalBallPose) =>
  Math.hypot(p.x - PHYSICAL_INTAKE.x, p.y - PHYSICAL_INTAKE.y, p.z - PHYSICAL_INTAKE.z);

describe('fast pure-TS 3D physical draw machine', () => {
  it('creates 49 distinct non-overlapping spheres inside the drum and rejects non-finite seeds', () => {
    expect(() => createFastPhysicalDrawMachine(Number.NaN)).toThrow(RangeError);
    expect(() => createFastPhysicalDrawMachine(Infinity)).toThrow(RangeError);

    const machine = createFastPhysicalDrawMachine(123);
    try {
      const poses = machine.getPoses();
      expect(poses).toHaveLength(49);
      expect(poses.map(p => p.id)).toEqual(Array.from({ length: 49 }, (_, i) => i));
      for (let i = 0; i < poses.length; i++) {
        expect(Math.hypot(poses[i].x, poses[i].y, poses[i].z) + PHYSICAL_BALL_RADIUS).toBeLessThanOrEqual(PHYSICAL_DRUM_RADIUS + 1e-6);
        expect(Math.hypot(poses[i].qx, poses[i].qy, poses[i].qz, poses[i].qw)).toBeCloseTo(1, 5);
        for (let j = i + 1; j < poses.length; j++) {
          const d = Math.hypot(poses[i].x - poses[j].x, poses[i].y - poses[j].y, poses[i].z - poses[j].z);
          expect(d).toBeGreaterThanOrEqual(2 * PHYSICAL_BALL_RADIUS - 1e-6);
        }
      }
      // getPoses returns independent copies
      poses[0].x = 999;
      expect(machine.getPoses()[0].x).not.toBe(999);
    } finally {
      machine.dispose();
    }
  });

  it('produces reproducible seeded trajectories, lively 3D tumbling & quaternion rotation, and stays inside the drum', () => {
    const a = createFastPhysicalDrawMachine(405);
    const b = createFastPhysicalDrawMachine(405);
    const c = createFastPhysicalDrawMachine(406);
    try {
      const before = a.getPoses();
      expect(before).toEqual(b.getPoses());
      expect(before).not.toEqual(c.getPoses());

      const t0 = performance.now();
      for (let i = 0; i < 180; i++) {
        a.step();
        b.step();
        c.step();
      }
      const elapsedMs = performance.now() - t0;
      // 540 total steps should easily take well under 500ms (<1ms/step)
      expect(elapsedMs).toBeLessThan(1500);

      const after = a.getPoses();
      expect(after).toEqual(b.getPoses());
      expect(after).not.toEqual(c.getPoses());
      expect(after.filter((p, i) => Math.abs(p.x - before[i].x) > 0.08).length).toBeGreaterThan(40);
      expect(after.filter((p, i) => Math.abs(p.y - before[i].y) > 0.08).length).toBeGreaterThan(40);
      expect(after.filter((p, i) => Math.abs(p.z - before[i].z) > 0.08).length).toBeGreaterThan(40);
      expect(
        after.filter((p, i) => Math.hypot(p.qx - before[i].qx, p.qy - before[i].qy, p.qz - before[i].qz) > 0.02).length,
      ).toBeGreaterThan(40);

      for (const p of after) {
        expect(Number.isFinite(p.x + p.y + p.z + p.qx + p.qy + p.qz + p.qw)).toBe(true);
        expect(Math.hypot(p.x, p.y, p.z)).toBeLessThanOrEqual(PHYSICAL_DRUM_RADIUS - PHYSICAL_BALL_RADIUS + 1e-6);
        expect(Math.hypot(p.qx, p.qy, p.qz, p.qw)).toBeCloseTo(1, 5);
      }
    } finally {
      a.dispose();
      b.dispose();
      c.dispose();
    }
  });

  it.each([1, 7, 42, 123, 987, 2026, 7001, 99991])(
    'physically captures 7 distinct balls at the inlet through PhysicalDrawController (seed %i)',
    seed => {
      const machine = createFastPhysicalDrawMachine(seed);
      try {
        const controller = new PhysicalDrawController(machine, {
          initialMixSteps: CLASSROOM_MIX_STEPS,
          captureSteps: 25,
          liftSteps: 35,
          rollSteps: 35,
        });
        const capturedPoses: PhysicalBallPose[] = [];
        let steps = 0;
        while (controller.phase !== 'complete' && steps < 60 * 60) {
          const evt = controller.step();
          if (evt?.kind === 'capture') capturedPoses.push(evt.pose);
          steps++;
        }
        expect(controller.phase).toBe('complete');
        expect(controller.ids).toHaveLength(7);
        expect(new Set(controller.ids).size).toBe(7);
        expect(capturedPoses).toHaveLength(7);
        for (const p of capturedPoses) {
          expect(intakeDistance(p)).toBeLessThanOrEqual(INTAKE_RADIUS + 1e-9);
        }
        expect(machine.getPoses()).toHaveLength(42);
      } finally {
        machine.dispose();
      }
    },
  );

  it('rejects all operations after dispose', () => {
    const machine = createFastPhysicalDrawMachine(99);
    machine.dispose();
    machine.dispose();
    expect(() => machine.step()).toThrow(/disposed/i);
    expect(() => machine.getPoses()).toThrow(/disposed/i);
    expect(() => machine.capture()).toThrow(/disposed/i);
  });
});
