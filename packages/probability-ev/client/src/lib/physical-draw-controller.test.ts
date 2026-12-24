import { describe, expect, it, vi } from 'vitest';
import { CAPTURE_STEPS, INITIAL_MIX_STEPS, INLET_TIMEOUT_STEPS, LIFT_STEPS, PhysicalDrawController, PhysicalInletTimeoutError, ROLL_STEPS } from './physical-draw-controller';
import { drawFromPhysicalIds } from './physical-draw-random';
import type { PhysicalBallPose, PhysicalDrawMachine } from './physical-draw-types';

const pose = (id: number): PhysicalBallPose => ({ id, x: 0, y: -1.48, z: 0, qx: 0, qy: 0, qz: 0, qw: 1 });

/** Captures depend on world time and remaining identities, never on labels. */
function stubMachine() {
  let steps = 0;
  const removed = new Set<number>();
  const machine: PhysicalDrawMachine = {
    step: vi.fn(() => { steps++; }),
    getPoses: vi.fn(() => Array.from({ length: 49 }, (_, id) => pose(id)).filter(p => !removed.has(p.id))),
    capture: vi.fn(() => {
      if (steps % 13 !== 0) return null;
      let id = (steps * 17 + 7) % 49;
      while (removed.has(id)) id = (id + 1) % 49;
      removed.add(id);
      return pose(id);
    }),
    dispose: vi.fn(),
  };
  return machine;
}

function runToEnd(skipAt: number) {
  const machine = stubMachine();
  const controller = new PhysicalDrawController(machine);
  const events: string[] = [];
  // Normal playback and fast playback have different scheduling only; each calls
  // the exact same single-step function, with exactly the same gate and phases.
  while (controller.phase !== 'complete') {
    const batch = controller.steps < skipAt ? 1 : 120;
    for (let i = 0; i < batch && controller.landed < 7; i++) {
      const event = controller.step();
      if (event) events.push(`${controller.steps}:${event.kind}:${event.index}`);
    }
  }
  return { controller, machine, events };
}

describe('PhysicalDrawController', () => {
  it('advances the physical world for 30 seconds before opening the inlet', () => {
    const machine = stubMachine();
    const controller = new PhysicalDrawController(machine);
    for (let i = 0; i < INITIAL_MIX_STEPS - 1; i++) controller.step();
    expect(machine.step).toHaveBeenCalledTimes(1799);
    expect(machine.capture).not.toHaveBeenCalled();
    expect(controller.ids).toEqual([]);
    controller.step();
    expect(machine.step).toHaveBeenCalledTimes(1800);
    expect(machine.capture).toHaveBeenCalledTimes(1);
    expect((machine.capture as ReturnType<typeof vi.fn>).mock.calls[0]).toEqual([]);
  });

  it('keeps stepping during exact capture/lift/roll durations and waits for a new physical contact', () => {
    const machine = stubMachine();
    const controller = new PhysicalDrawController(machine);
    let first = null;
    while (!first) first = controller.step();
    expect(first.kind).toBe('capture');
    const firstCapture = controller.steps;
    const calls = (machine.capture as ReturnType<typeof vi.fn>).mock.calls.length;
    for (let i = 0; i < CAPTURE_STEPS - 1; i++) expect(controller.step()).toBeNull();
    expect(controller.step()?.kind).toBe('lift');
    for (let i = 0; i < LIFT_STEPS - 1; i++) expect(controller.step()).toBeNull();
    expect(controller.step()?.kind).toBe('roll');
    for (let i = 0; i < ROLL_STEPS - 1; i++) expect(controller.step()).toBeNull();
    expect(controller.step()?.kind).toBe('land');
    expect(controller.steps - firstCapture).toBe(39 + 51 + 51);
    expect(machine.capture).toHaveBeenCalledTimes(calls);
    expect(controller.phase).toBe('mixing');
    expect(controller.landed).toBe(1);
    controller.step();
    expect(machine.capture).toHaveBeenCalledTimes(calls + 1);
  });

  it.each([0, 1, 500, 1799, 1800, 1811, 1900, 2200, 2600, 3000])('has identical event steps and seven identities when fast-forward begins at step %i', skipAt => {
    const normal = runToEnd(Infinity);
    const fast = runToEnd(skipAt);
    expect(fast.events).toEqual(normal.events);
    expect(fast.controller.ids).toEqual(normal.controller.ids);
    expect(fast.controller.ids).toHaveLength(7);
    expect(new Set(fast.controller.ids).size).toBe(7);
    expect(fast.controller.landed).toBe(7);
    expect(fast.controller.phase).toBe('complete');
    const steps = fast.controller.steps;
    fast.controller.step();
    expect(fast.controller.steps).toBe(steps);
    expect(fast.machine.step).toHaveBeenCalledTimes(steps);
    expect((fast.machine.capture as ReturnType<typeof vi.fn>).mock.calls.every(args => args.length === 0)).toBe(true);
  });

  it('never feeds labels to the machine; different label permutations map the same captured IDs only after selection', () => {
    const a = runToEnd(1950);
    const b = runToEnd(1950);
    const labels = Array.from({ length: 49 }, (_, i) => i + 1);
    const reversed = [...labels].reverse();
    const first = drawFromPhysicalIds(a.controller.ids, labels);
    const second = drawFromPhysicalIds(b.controller.ids, reversed);
    expect(a.controller.ids).toEqual(b.controller.ids);
    expect(first).not.toEqual(second);
    expect(new Set([...first.main, first.bonus]).size).toBe(7);
    expect(new Set([...second.main, second.bonus]).size).toBe(7);
  });

  it('fails instead of fabricating a ball if the inlet stays empty', () => {
    const machine = stubMachine();
    machine.capture = vi.fn(() => null);
    const controller = new PhysicalDrawController(machine);
    for (let i = 0; i < INITIAL_MIX_STEPS + INLET_TIMEOUT_STEPS - 2; i++) controller.step();
    expect(controller.ids).toEqual([]);
    expect(() => controller.step()).toThrow(PhysicalInletTimeoutError);
    expect(controller.ids).toEqual([]);
  });

  it('rejects a faulty engine returning a duplicate or invalid identity', () => {
    for (const id of [-1, 49, 0.5]) {
      const machine = stubMachine();
      machine.capture = vi.fn(() => pose(id));
      const controller = new PhysicalDrawController(machine);
      for (let i = 0; i < INITIAL_MIX_STEPS - 1; i++) controller.step();
      expect(() => controller.step()).toThrow(/invalid or repeated/);
    }
    const machine = stubMachine();
    machine.capture = vi.fn(() => pose(4));
    const controller = new PhysicalDrawController(machine);
    for (let i = 0; i < INITIAL_MIX_STEPS + CAPTURE_STEPS + LIFT_STEPS + ROLL_STEPS; i++) controller.step();
    expect(() => controller.step()).toThrow(/invalid or repeated/);
  });

  it('supports configurable classroom speed timings while preserving uniform seven-ball capture', () => {
    const machine = stubMachine();
    const controller = new PhysicalDrawController(machine, {
      initialMixSteps: 150,
      captureSteps: 18,
      liftSteps: 25,
      rollSteps: 26,
    });
    for (let i = 0; i < 149; i++) controller.step();
    expect(machine.capture).not.toHaveBeenCalled();
    controller.step();
    expect(machine.capture).toHaveBeenCalledTimes(1);
    while (controller.phase !== 'complete') controller.step();
    expect(controller.ids).toHaveLength(7);
    expect(new Set(controller.ids).size).toBe(7);
    expect(controller.landed).toBe(7);
  });
});
