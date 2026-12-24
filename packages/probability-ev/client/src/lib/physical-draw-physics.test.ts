import { describe, expect, it, vi } from "vitest";
import RAPIER from "@dimforge/rapier3d-compat";
import { createPhysicalDrawMachine } from "./physical-draw-physics";
import {
  INITIAL_MIX_STEPS,
  PhysicalDrawController,
} from "./physical-draw-controller";
import { drawFromPhysicalIds } from "./physical-draw-random";
import {
  PHYSICAL_BALL_RADIUS,
  PHYSICAL_DRUM_RADIUS,
  PHYSICAL_INTAKE,
  PHYSICAL_STEP_SECONDS,
  type PhysicalBallPose,
} from "./physical-draw-types";

const INTAKE_RADIUS = 0.4;
const intakeDistance = (p: PhysicalBallPose) =>
  Math.hypot(
    p.x - PHYSICAL_INTAKE.x,
    p.y - PHYSICAL_INTAKE.y,
    p.z - PHYSICAL_INTAKE.z
  );
const centreDistance = (a: PhysicalBallPose, b: PhysicalBallPose) =>
  Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);

/** Observe the actual Rapier world rather than only the public pose adapter. */
async function inspectMachine(seed: number) {
  const createBody = vi.spyOn(RAPIER.World.prototype, "createRigidBody");
  try {
    const machine = await createPhysicalDrawMachine(seed);
    const world = createBody.mock.contexts[0] as RAPIER.World;
    const rigidBodies = createBody.mock.results.map(
      result => result.value as RAPIER.RigidBody
    );
    return { machine, world, rigidBodies };
  } finally {
    createBody.mockRestore();
  }
}

describe("physical draw machine", () => {
  it("creates 49 distinct non-overlapping equal-mass 3D dynamic spheres inside a hollow mesh", async () => {
    const { machine, world, rigidBodies } = await inspectMachine(123);
    try {
      expect(rigidBodies).toHaveLength(50);
      const [drum, ...balls] = rigidBodies;
      expect(drum.isFixed()).toBe(true);
      expect(drum.numColliders()).toBe(3);
      expect(drum.collider(0).shapeType()).toBe(RAPIER.ShapeType.TriMesh);
      const plate = drum.collider(1);
      expect(plate.shapeType()).toBe(RAPIER.ShapeType.Cylinder);
      expect(plate.radius()).toBeCloseTo(0.96);
      expect(plate.halfHeight()).toBeCloseTo(0.04);
      expect(plate.translation().y).toBeCloseTo(-1.72);
      expect(drum.collider(2).shapeType()).toBe(RAPIER.ShapeType.TriMesh);
      expect(world.gravity.y).toBeCloseTo(-9.81);
      expect(world.timestep).toBeCloseTo(PHYSICAL_STEP_SECONDS, 7);
      for (const ball of balls) {
        expect(ball.isDynamic()).toBe(true);
        expect(ball.numColliders()).toBe(1);
        expect(ball.mass()).toBeCloseTo(1, 5);
        expect(ball.collider(0).shapeType()).toBe(RAPIER.ShapeType.Ball);
        expect(ball.collider(0).radius()).toBeCloseTo(PHYSICAL_BALL_RADIUS, 5);
      }
      const poses = machine.getPoses();
      expect(poses).toHaveLength(49);
      expect(new Set(poses.map(p => p.id)).size).toBe(49);
      expect(poses.map(p => p.id)).toEqual(
        Array.from({ length: 49 }, (_, i) => i)
      );
      for (let i = 0; i < poses.length; i++) {
        expect(
          Math.hypot(poses[i].x, poses[i].y, poses[i].z) + PHYSICAL_BALL_RADIUS
        ).toBeLessThan(PHYSICAL_DRUM_RADIUS);
        for (let j = i + 1; j < poses.length; j++) {
          expect(centreDistance(poses[i], poses[j])).toBeGreaterThanOrEqual(
            2 * PHYSICAL_BALL_RADIUS
          );
        }
      }
      // getPoses returns copies, not live rigid-body state.
      poses[0].x = 999;
      expect(machine.getPoses()[0].x).not.toBe(999);
    } finally {
      machine.dispose();
    }
  });

  it("physically stops a falling ball at the visible plate rather than letting it pass through", async () => {
    const { machine, world, rigidBodies } = await inspectMachine(20);
    try {
      const [drum, ball, ...others] = rigidBodies;
      for (const other of others) other.setEnabled(false);
      ball.setTranslation({ x: 0.55, y: -1.0, z: 0 }, true);
      ball.setLinvel({ x: 0, y: -2, z: 0 }, true);
      let contactedPlate = false;
      let lowest = Infinity;
      for (let i = 0; i < 120; i++) {
        world.step();
        lowest = Math.min(lowest, ball.translation().y);
        world.contactPair(ball.collider(0), drum.collider(1), manifold => {
          if (manifold.numContacts() > 0) contactedPlate = true;
        });
      }
      expect(contactedPlate).toBe(true);
      expect(lowest).toBeGreaterThan(
        -1.72 + 0.04 + PHYSICAL_BALL_RADIUS - 0.03
      );
    } finally {
      machine.dispose();
    }
  });

  it.each(["outside", "inside"])(
    "contacts the central tube wall from %s without crossing it",
    async side => {
      const { machine, world, rigidBodies } = await inspectMachine(21);
      try {
        const [drum, ball, ...others] = rigidBodies;
        for (const other of others) other.setEnabled(false);
        world.gravity = { x: 0, y: 0, z: 0 };
        const outside = side === "outside";
        ball.setTranslation({ x: outside ? 0.7 : 0, y: 0.2, z: 0 }, true);
        ball.setLinvel({ x: outside ? -1 : 1, y: 0, z: 0 }, true);
        let contact = false;
        let closestToOtherSide = outside ? Infinity : -Infinity;
        for (let i = 0; i < 60; i++) {
          world.step();
          const x = ball.translation().x;
          closestToOtherSide = outside
            ? Math.min(closestToOtherSide, x)
            : Math.max(closestToOtherSide, x);
          world.contactPair(ball.collider(0), drum.collider(2), manifold => {
            if (manifold.numContacts() > 0) contact = true;
          });
        }
        expect(contact).toBe(true);
        if (outside)
          expect(closestToOtherSide).toBeGreaterThan(
            0.255 + PHYSICAL_BALL_RADIUS - 0.04
          );
        else
          expect(closestToOtherSide).toBeLessThan(
            0.255 - PHYSICAL_BALL_RADIUS + 0.04
          );
      } finally {
        machine.dispose();
      }
    }
  );

  it("leaves an approach into the inlet open for every physical ball identity", async () => {
    const { machine, rigidBodies } = await inspectMachine(81);
    try {
      const balls = rigidBodies.slice(1);
      // Isolate each identity in turn. Start above and outside the sensor, then
      // let the real world carry it down into the sensor above the plate.
      for (const ball of balls) {
        ball.setEnabled(false);
        ball.setTranslation({ x: 0, y: 0.8, z: 0 }, true);
        ball.setLinvel({ x: 0, y: 0, z: 0 }, true);
      }
      for (let id = 0; id < balls.length; id++) {
        const ball = balls[id];
        ball.setTranslation({ x: 0.12, y: -1.03, z: 0.02 }, true);
        ball.setLinvel({ x: 0, y: -1.2, z: 0 }, true);
        ball.setEnabled(true);
        expect(
          intakeDistance(machine.getPoses().find(p => p.id === id)!)
        ).toBeGreaterThan(INTAKE_RADIUS);
        let captured: PhysicalBallPose | null = null;
        for (let step = 0; step < 120 && !captured; step++) {
          machine.step();
          captured = machine.capture();
        }
        expect(captured?.id).toBe(id);
        expect(intakeDistance(captured!)).toBeLessThanOrEqual(INTAKE_RADIUS);
      }
      expect(machine.getPoses()).toHaveLength(0);
    } finally {
      machine.dispose();
    }
  });

  it.each(["x", "y", "z"] as const)(
    "rejects an injected non-finite position %s before advancing",
    async axis => {
      const { machine, rigidBodies } = await inspectMachine(4);
      try {
        const ball = rigidBodies[49];
        ball.setTranslation(
          { ...ball.translation(), [axis]: Number.NaN },
          true
        );
        expect(() => machine.step()).toThrow(/ball 48.*non-finite/i);
        expect(machine.getPoses()).toHaveLength(49);
      } finally {
        machine.dispose();
      }
    }
  );

  it.each(["x", "y", "z"] as const)(
    "rejects an injected non-finite velocity %s before advancing",
    async axis => {
      const { machine, rigidBodies } = await inspectMachine(4);
      try {
        const ball = rigidBodies[35];
        ball.setLinvel({ ...ball.linvel(), [axis]: Infinity }, true);
        expect(() => machine.step()).toThrow(/ball 34.*non-finite/i);
        expect(machine.getPoses()).toHaveLength(49);
      } finally {
        machine.dispose();
      }
    }
  );

  it.each(["x", "y", "z", "w"] as const)(
    "rejects a non-finite quaternion component %s",
    async axis => {
      const { machine, rigidBodies } = await inspectMachine(4);
      try {
        const ball = rigidBodies[10];
        // Rapier normalizes invalid rotations on assignment, so fault the getter
        // instead to exercise each component without exposing a mutation API.
        vi.spyOn(ball, "rotation").mockReturnValue({
          ...ball.rotation(),
          [axis]: Number.NaN,
        });
        expect(() => machine.step()).toThrow(/ball 9.*non-finite/i);
        expect(machine.getPoses()).toHaveLength(49);
      } finally {
        machine.dispose();
      }
    }
  );

  it("rejects a ball that escapes the drum instead of silently drawing the others", async () => {
    const { machine, rigidBodies } = await inspectMachine(5);
    try {
      const ball = rigidBodies[23];
      ball.setTranslation({ x: 20, y: -1.48, z: 0 }, true);
      expect(() => machine.step()).toThrow(/ball 22.*escaped.*drum/i);
      expect(machine.getPoses()).toHaveLength(49);
    } finally {
      machine.dispose();
    }
  });

  it.each(["position", "velocity", "rotation", "escape"])(
    "propagates invalid %s generated during the world step before capture",
    async fault => {
      const { machine, world, rigidBodies } = await inspectMachine(6);
      try {
        const controller = new PhysicalDrawController(machine);
        controller.steps = INITIAL_MIX_STEPS - 1;
        const capture = vi.spyOn(machine, "capture");
        const advance = world.step.bind(world);
        vi.spyOn(world, "step").mockImplementationOnce(() => {
          advance();
          const ball = rigidBodies[49];
          if (fault === "velocity")
            ball.setLinvel({ x: 0, y: Infinity, z: 0 }, true);
          else if (fault === "rotation")
            vi.spyOn(ball, "rotation").mockReturnValue({
              x: 0,
              y: 0,
              z: 0,
              w: NaN,
            });
          else
            ball.setTranslation(
              { x: fault === "escape" ? 20 : NaN, y: 0, z: 0 },
              true
            );
        });
        expect(() => controller.step()).toThrow(
          fault === "escape" ? /escaped/i : /non-finite/i
        );
        expect(capture).not.toHaveBeenCalled();
        expect(controller.steps).toBe(INITIAL_MIX_STEPS - 1);
        expect(controller.ids).toEqual([]);
        expect(machine.getPoses()).toHaveLength(49);
      } finally {
        machine.dispose();
      }
    }
  );

  it("advances true 3D positions, velocities, quaternions, and ball-ball contacts", async () => {
    const { machine, world, rigidBodies } = await inspectMachine(9);
    try {
      const balls = rigidBodies.slice(1);
      const before = machine.getPoses();
      const velocityBefore = balls[0].linvel();
      let ballBallContact = false;
      for (let i = 0; i < 180; i++) {
        machine.step();
        if (i % 5 === 0 && !ballBallContact) {
          for (const ball of balls) {
            const collider = ball.collider(0);
            world.contactPairsWith(collider, other => {
              if (other.parent()?.isDynamic()) {
                world.contactPair(collider, other, manifold => {
                  if (manifold.numContacts() > 0) ballBallContact = true;
                });
              }
            });
          }
        }
      }
      const after = machine.getPoses();
      expect(ballBallContact).toBe(true);
      expect(balls[0].linvel()).not.toEqual(velocityBefore);
      expect(
        after.filter((p, i) => Math.abs(p.x - before[i].x) > 0.05).length
      ).toBeGreaterThan(40);
      expect(
        after.filter((p, i) => Math.abs(p.y - before[i].y) > 0.05).length
      ).toBeGreaterThan(40);
      expect(
        after.filter((p, i) => Math.abs(p.z - before[i].z) > 0.05).length
      ).toBeGreaterThan(40);
      expect(
        after.filter(
          (p, i) =>
            Math.hypot(
              p.qx - before[i].qx,
              p.qy - before[i].qy,
              p.qz - before[i].qz
            ) > 0.01
        ).length
      ).toBeGreaterThan(40);
      for (const p of after)
        expect(Math.hypot(p.qx, p.qy, p.qz, p.qw)).toBeCloseTo(1, 4);
    } finally {
      machine.dispose();
    }
  });

  it("repeats a seeded trajectory independently of other simultaneous worlds", async () => {
    const [first, second, other] = await Promise.all([
      createPhysicalDrawMachine(405),
      createPhysicalDrawMachine(405),
      createPhysicalDrawMachine(406),
    ]);
    try {
      expect(first.getPoses()).toEqual(second.getPoses());
      expect(first.getPoses()).not.toEqual(other.getPoses());
      for (let i = 0; i < 120; i++) {
        first.step();
        other.step();
        second.step();
      }
      expect(first.getPoses()).toEqual(second.getPoses());
    } finally {
      first.dispose();
      second.dispose();
      other.dispose();
    }
  });

  it.each([11, 987, 2026])(
    "keeps all 49 balls inside the drum for a bounded multi-minute run (seed %i)",
    async seed => {
      const machine = await createPhysicalDrawMachine(seed);
      try {
        // Three simulated minutes per seed. Sample all bodies every 30 steps;
        // a body escaping the closed shell cannot simply disappear from this test.
        for (let frame = 0; frame < 3 * 60 * 60; frame++) {
          machine.step();
          if (frame % 30 === 0) {
            const poses = machine.getPoses();
            expect(poses).toHaveLength(49);
            for (const p of poses) {
              expect(
                Number.isFinite(p.x + p.y + p.z + p.qx + p.qy + p.qz + p.qw)
              ).toBe(true);
              // Small tolerance for the solver's contact penetration.
              expect(Math.hypot(p.x, p.y, p.z)).toBeLessThan(
                PHYSICAL_DRUM_RADIUS - PHYSICAL_BALL_RADIUS + 0.04
              );
            }
          }
        }
      } finally {
        machine.dispose();
      }
    },
    120_000
  );

  it.each([1, 42, 7001])(
    "physically captures seven different balls at the inlet and never a distant ball (seed %i)",
    async seed => {
      const machine = await createPhysicalDrawMachine(seed);
      try {
        const seen = new Set<number>();
        let emptyChecks = 0;
        const maxFrames = 60 * 180;
        for (let frame = 0; frame < maxFrames && seen.size < 7; frame++) {
          machine.step();
          const before = machine.getPoses();
          const candidates = before
            .filter(p => intakeDistance(p) <= INTAKE_RADIUS)
            .sort(
              (a, b) => intakeDistance(a) - intakeDistance(b) || a.id - b.id
            );
          const result = machine.capture();
          if (candidates.length === 0) {
            expect(result).toBeNull();
            if (emptyChecks++ === 0) expect(machine.getPoses()).toEqual(before);
          } else {
            expect(result).toEqual(candidates[0]);
            expect(intakeDistance(result!)).toBeLessThanOrEqual(INTAKE_RADIUS);
            expect(seen.has(result!.id)).toBe(false);
            seen.add(result!.id);
            const after = machine.getPoses();
            expect(after).toHaveLength(before.length - 1);
            expect(after.map(p => p.id)).not.toContain(result!.id);
          }
        }
        expect(emptyChecks).toBeGreaterThan(0);
        expect(seen.size).toBe(7);
        expect(machine.getPoses()).toHaveLength(42);
      } finally {
        machine.dispose();
      }
    },
    120_000
  );

  it.each([1, 42, 7001])(
    "completes a real seven-ball controller run with identical normal and fast steps (seed %i)",
    async seed => {
      async function run(batchSize: number) {
        const machine = await createPhysicalDrawMachine(seed);
        const controller = new PhysicalDrawController(machine);
        const captures: PhysicalBallPose[] = [];
        const events: string[] = [];
        try {
          const maxSteps = 60 * 180;
          while (controller.landed < 7 && controller.steps < maxSteps) {
            for (
              let n = 0;
              n < batchSize &&
              controller.landed < 7 &&
              controller.steps < maxSteps;
              n++
            ) {
              const event = controller.step();
              if (event) {
                events.push(`${controller.steps}:${event.kind}:${event.index}`);
                if (event.kind === "capture") captures.push(event.pose);
              }
            }
          }
          expect(controller.phase).toBe("complete");
          expect(controller.landed).toBe(7);
          expect(controller.ids).toHaveLength(7);
          expect(new Set(controller.ids).size).toBe(7);
          expect(machine.getPoses()).toHaveLength(42);
          expect(captures).toHaveLength(7);
          for (const pose of captures)
            expect(intakeDistance(pose)).toBeLessThanOrEqual(INTAKE_RADIUS);
          return { ids: [...controller.ids], events };
        } finally {
          machine.dispose();
        }
      }
      const normal = await run(1);
      const fast = await run(120);
      expect(fast).toEqual(normal);
      // Labels are assigned after capture; changing the permutation changes
      // only the mapped numbers, not the seven physical identities or events.
      const labels = Array.from({ length: 49 }, (_, id) => id + 1);
      const first = drawFromPhysicalIds(normal.ids, labels);
      const second = drawFromPhysicalIds(normal.ids, [...labels].reverse());
      expect(new Set([...first.main, first.bonus]).size).toBe(7);
      expect(new Set([...second.main, second.bonus]).size).toBe(7);
      expect(first).not.toEqual(second);
    },
    120_000
  );

  it("uses the centre sensor boundary, closest distance, and ID only as a tie-break", async () => {
    const { machine, rigidBodies } = await inspectMachine(50);
    try {
      const balls = rigidBodies.slice(1);
      // Controlled sensor geometry without stepping; park all others away from
      // the intake. These test-only positions are not part of the public API.
      for (const ball of balls) ball.setTranslation({ x: 0, y: 0, z: 0 }, true);
      balls[0].setTranslation({ x: 0.401, y: PHYSICAL_INTAKE.y, z: 0 }, true);
      expect(machine.capture()).toBeNull();
      expect(machine.getPoses()).toHaveLength(49);

      balls[1].setTranslation({ x: 0.399, y: PHYSICAL_INTAKE.y, z: 0 }, true);
      const original = machine.getPoses()[1];
      const collider = balls[1].collider(0);
      expect(machine.capture()).toEqual(original);
      expect(balls[1].isValid()).toBe(false);
      expect(collider.isValid()).toBe(false);
      expect(machine.getPoses()).toHaveLength(48);
      expect(machine.capture()).toBeNull(); // the 0.401-away ball is not eligible

      balls[0].setTranslation({ x: 0.3, y: PHYSICAL_INTAKE.y, z: 0 }, true);
      balls[2].setTranslation({ x: -0.1, y: PHYSICAL_INTAKE.y, z: 0 }, true);
      expect(machine.capture()?.id).toBe(2); // closest, not smallest ID
      expect(machine.getPoses()).toHaveLength(47);

      balls[0].setTranslation({ x: 0.15, y: PHYSICAL_INTAKE.y, z: 0 }, true);
      balls[3].setTranslation({ x: -0.15, y: PHYSICAL_INTAKE.y, z: 0 }, true);
      expect(machine.capture()?.id).toBe(0);
      expect(machine.getPoses()).toHaveLength(46); // one, not both
      expect(machine.capture()?.id).toBe(3);
      expect(machine.getPoses()).toHaveLength(45);
    } finally {
      machine.dispose();
    }
  });

  it("frees its world exactly once and rejects use after dispose", async () => {
    const { machine, world } = await inspectMachine(3);
    const free = vi.spyOn(world, "free");
    machine.dispose();
    machine.dispose();
    expect(free).toHaveBeenCalledTimes(1);
    expect(() => machine.step()).toThrow(/disposed/i);
    expect(() => machine.getPoses()).toThrow(/disposed/i);
    expect(() => machine.capture()).toThrow(/disposed/i);
  });
});
