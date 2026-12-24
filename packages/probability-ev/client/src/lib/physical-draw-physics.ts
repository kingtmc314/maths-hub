import RAPIER from "@dimforge/rapier3d-compat";
import {
  PHYSICAL_BALL_RADIUS,
  PHYSICAL_DRUM_RADIUS,
  PHYSICAL_INTAKE,
  PHYSICAL_STEP_SECONDS,
  type PhysicalBallPose,
  type PhysicalDrawMachine,
} from "./physical-draw-types";

const BALL_COUNT = 49;
// A ball's *centre* must enter this spherical volume, in drum coordinates.
// This is an abstract inlet sensor, not a solid collider or a suction force.
const INTAKE_RADIUS = 0.4;
const INTAKE_RADIUS_SQUARED = INTAKE_RADIUS * INTAKE_RADIUS;
const LATITUDE_SEGMENTS = 24;
const LONGITUDE_SEGMENTS = 48;
// Allow small transient solver penetrations, but never accept an escaped ball.
const MAX_CENTRE_RADIUS = PHYSICAL_DRUM_RADIUS - PHYSICAL_BALL_RADIUS + 0.08;
const MAX_CENTRE_RADIUS_SQUARED = MAX_CENTRE_RADIUS * MAX_CENTRE_RADIUS;

let rapierInitialization: Promise<void> | undefined;

/** Fixed-algorithm uint32 generator; it never consumes labels or browser randomness. */
function seededRandom(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let value = state;
    value = Math.imul(value ^ (value >>> 15), value | 1);
    value ^= value + Math.imul(value ^ (value >>> 7), value | 61);
    return ((value ^ (value >>> 14)) >>> 0) / 0x100000000;
  };
}

/**
 * A closed, two-sided triangle shell, not a solid ball. All vertices lie on the
 * radius-2 sphere; the triangles are chords just inside the ideal sphere.
 * Shared indices at the seam and poles avoid holes and degenerate triangles.
 */
function makeDrumMesh(): { vertices: Float32Array; indices: Uint32Array } {
  const vertices: number[] = [0, PHYSICAL_DRUM_RADIUS, 0];
  const indices: number[] = [];
  for (let lat = 1; lat < LATITUDE_SEGMENTS; lat++) {
    const phi = (Math.PI * lat) / LATITUDE_SEGMENTS;
    const horizontal = PHYSICAL_DRUM_RADIUS * Math.sin(phi);
    const y = PHYSICAL_DRUM_RADIUS * Math.cos(phi);
    for (let lon = 0; lon < LONGITUDE_SEGMENTS; lon++) {
      const theta = (2 * Math.PI * lon) / LONGITUDE_SEGMENTS;
      vertices.push(
        horizontal * Math.cos(theta),
        y,
        horizontal * Math.sin(theta)
      );
    }
  }
  const bottom = vertices.length / 3;
  vertices.push(0, -PHYSICAL_DRUM_RADIUS, 0);
  const ring = (lat: number, lon: number) =>
    1 + (lat - 1) * LONGITUDE_SEGMENTS + (lon % LONGITUDE_SEGMENTS);
  for (let lon = 0; lon < LONGITUDE_SEGMENTS; lon++) {
    indices.push(0, ring(1, lon + 1), ring(1, lon));
    for (let lat = 1; lat < LATITUDE_SEGMENTS - 1; lat++) {
      const a = ring(lat, lon);
      const b = ring(lat, lon + 1);
      const c = ring(lat + 1, lon);
      const d = ring(lat + 1, lon + 1);
      indices.push(a, b, c, b, d, c);
    }
    indices.push(
      ring(LATITUDE_SEGMENTS - 1, lon),
      ring(LATITUDE_SEGMENTS - 1, lon + 1),
      bottom
    );
  }
  return {
    vertices: new Float32Array(vertices),
    indices: new Uint32Array(indices),
  };
}

/** Open-sided central tube, truncated above the inlet's ball-clearance zone. */
function makeTubeWallMesh(): { vertices: Float32Array; indices: Uint32Array } {
  const vertices: number[] = [];
  const indices: number[] = [];
  const segments = 24;
  for (let i = 0; i < segments; i++) {
    const angle = (2 * Math.PI * i) / segments;
    const x = 0.255 * Math.cos(angle);
    const z = 0.255 * Math.sin(angle);
    vertices.push(x, -0.85, z, x, 1.855, z);
  }
  for (let i = 0; i < segments; i++) {
    const a = 2 * i;
    const b = 2 * ((i + 1) % segments);
    indices.push(a, b, a + 1, b, b + 1, a + 1);
  }
  return {
    vertices: new Float32Array(vertices),
    indices: new Uint32Array(indices),
  };
}

/**
 * Build a reproducible number-independent world. The numeric IDs here are
 * immutable body identities only; no lottery number, colour, or label enters it.
 * The imposed velocity field below is a simple common mixing approximation,
 * not a fluid simulation or a claim of physical draw fairness.
 */
/** Silently initialize the Rapier WASM module once so draw starts immediately. */
export function preloadRapier(): Promise<void> {
  rapierInitialization ??= RAPIER.init().catch(error => {
    rapierInitialization = undefined;
    throw error;
  });
  return rapierInitialization;
}

export async function createPhysicalDrawMachine(
  seed: number
): Promise<PhysicalDrawMachine> {
  if (!Number.isFinite(seed)) throw new RangeError("seed must be finite");
  await preloadRapier();

  const random = seededRandom(seed);
  const world = new RAPIER.World({ x: 0, y: -9.81, z: 0 });
  world.timestep = PHYSICAL_STEP_SECONDS;

  try {
    const mesh = makeDrumMesh();
    const drum = world.createRigidBody(RAPIER.RigidBodyDesc.fixed());
    world.createCollider(
      RAPIER.ColliderDesc.trimesh(mesh.vertices, mesh.indices)
        .setFriction(0.45)
        .setRestitution(0.38),
      drum
    );
    // Match the top radius, thickness, and centre of the visible pedestal plate.
    // Its top is y=-1.68, leaving the centre of a resting ball at y=-1.48:
    // exactly the open intake sensor, which is not itself a solid collider.
    world.createCollider(
      RAPIER.ColliderDesc.cylinder(0.04, 0.96)
        .setTranslation(0, -1.72, 0)
        .setFriction(0.45)
        .setRestitution(0.38),
      drum
    );
    // The visible tube extends farther down, but making its full wall solid
    // blocks the radius-0.4 intake for radius-0.2 balls. The open lower section
    // leaves even a ball at the very top of the sensor clear of the wall.
    const tube = makeTubeWallMesh();
    world.createCollider(
      RAPIER.ColliderDesc.trimesh(tube.vertices, tube.indices)
        .setFriction(0.45)
        .setRestitution(0.38),
      drum
    );

    // A shuffled 3-D lattice gives an initial separation even after jitter.
    const slots: Array<{ x: number; y: number; z: number }> = [];
    const spacing = 0.47;
    for (let x = -3; x <= 3; x++) {
      for (let y = -3; y <= 3; y++) {
        for (let z = -3; z <= 3; z++) {
          if (Math.hypot(x * spacing, y * spacing, z * spacing) <= 1.46) {
            slots.push({ x: x * spacing, y: y * spacing, z: z * spacing });
          }
        }
      }
    }
    for (let i = slots.length - 1; i > 0; i--) {
      const j = Math.floor(random() * (i + 1));
      [slots[i], slots[j]] = [slots[j], slots[i]];
    }
    const bodies = new Map<number, RAPIER.RigidBody>();
    const jitter = () => (random() - 0.5) * 0.024;
    const centered = () => random() * 2 - 1;
    for (let id = 0; id < BALL_COUNT; id++) {
      const slot = slots[id];
      const body = world.createRigidBody(
        RAPIER.RigidBodyDesc.dynamic()
          .setTranslation(
            slot.x + jitter(),
            slot.y + jitter(),
            slot.z + jitter()
          )
          .setLinvel(centered() * 0.7, centered() * 0.7, centered() * 0.7)
          .setAngvel({
            x: centered() * 3,
            y: centered() * 3,
            z: centered() * 3,
          })
          .setLinearDamping(0.03)
          .setAngularDamping(0.08)
          .setCanSleep(false)
          .setCcdEnabled(true)
      );
      world.createCollider(
        RAPIER.ColliderDesc.ball(PHYSICAL_BALL_RADIUS)
          .setMass(1)
          .setFriction(0.45)
          .setRestitution(0.38),
        body
      );
      bodies.set(id, body);
    }

    let frame = 0;
    let disposed = false;
    function assertActive(): void {
      if (disposed) throw new Error("Physical draw machine has been disposed");
    }
    function validateBody(id: number, body: RAPIER.RigidBody): void {
      const p = body.translation();
      const v = body.linvel();
      const q = body.rotation();
      if (
        !Number.isFinite(p.x) ||
        !Number.isFinite(p.y) ||
        !Number.isFinite(p.z) ||
        !Number.isFinite(v.x) ||
        !Number.isFinite(v.y) ||
        !Number.isFinite(v.z) ||
        !Number.isFinite(q.x) ||
        !Number.isFinite(q.y) ||
        !Number.isFinite(q.z) ||
        !Number.isFinite(q.w)
      ) {
        throw new Error(`Physical draw ball ${id} has non-finite state`);
      }
      if (p.x * p.x + p.y * p.y + p.z * p.z > MAX_CENTRE_RADIUS_SQUARED) {
        throw new Error(`Physical draw ball ${id} escaped the drum`);
      }
    }
    function pose(id: number, body: RAPIER.RigidBody): PhysicalBallPose {
      const position = body.translation();
      const rotation = body.rotation();
      return {
        id,
        x: position.x,
        y: position.y,
        z: position.z,
        qx: rotation.x,
        qy: rotation.y,
        qz: rotation.z,
        qw: rotation.w,
      };
    }

    return {
      step() {
        assertActive();
        // Check before applying impulses and again immediately after Rapier
        // advances. Both normal playback and fast-forward go through here;
        // invalid state must never be captured or silently repaired.
        for (const [id, body] of bodies) validateBody(id, body);
        const t = frame * PHYSICAL_STEP_SECONDS;
        // The same time/position/velocity rule and mass act on every sphere.
        // A rotating horizontal flow and oscillating lift mix in all 3 axes.
        // Equal impulses model drag towards the field and a constant air lift.
        for (const body of bodies.values()) {
          const p = body.translation();
          const v = body.linvel();
          const flowX = 2.4 * p.z + 1.8 * Math.sin(0.9 * t);
          const flowY =
            2.8 * Math.sin(1.5 * t) +
            1.2 * Math.sin(2 * p.x + 2 * p.z + 0.7 * t);
          const flowZ = -2.4 * p.x + 1.8 * Math.cos(1.1 * t);
          const drag = 1.8;
          body.applyImpulse(
            {
              x: drag * (flowX - v.x) * PHYSICAL_STEP_SECONDS,
              y: (drag * (flowY - v.y) + 7.2) * PHYSICAL_STEP_SECONDS,
              z: drag * (flowZ - v.z) * PHYSICAL_STEP_SECONDS,
            },
            true
          );
        }
        world.step();
        for (const [id, body] of bodies) validateBody(id, body);
        frame++;
      },
      getPoses() {
        assertActive();
        return Array.from(bodies, ([id, body]) => pose(id, body));
      },
      capture() {
        assertActive();
        let selectedId: number | undefined;
        let selectedBody: RAPIER.RigidBody | undefined;
        let bestDistance = Infinity;
        for (const [id, body] of bodies) {
          const p = body.translation();
          const dx = p.x - PHYSICAL_INTAKE.x;
          const dy = p.y - PHYSICAL_INTAKE.y;
          const dz = p.z - PHYSICAL_INTAKE.z;
          const distance = dx * dx + dy * dy + dz * dz;
          if (
            distance <= INTAKE_RADIUS_SQUARED &&
            (distance < bestDistance ||
              (distance === bestDistance && id < selectedId!))
          ) {
            selectedId = id;
            selectedBody = body;
            bestDistance = distance;
          }
        }
        if (selectedId === undefined || !selectedBody) return null;
        const capturedPose = pose(selectedId, selectedBody);
        world.removeRigidBody(selectedBody);
        bodies.delete(selectedId);
        return capturedPose;
      },
      dispose() {
        if (disposed) return;
        disposed = true;
        bodies.clear();
        world.free();
      },
    };
  } catch (error) {
    world.free();
    throw error;
  }
}
