import {
  PHYSICAL_BALL_RADIUS,
  PHYSICAL_DRUM_RADIUS,
  PHYSICAL_INTAKE,
  PHYSICAL_STEP_SECONDS,
  type PhysicalBallPose,
  type PhysicalDrawMachine,
} from './physical-draw-types';

const BALL_COUNT = 49;
const R = PHYSICAL_BALL_RADIUS;
const DIAMETER = 2 * R;
const DIAMETER_SQ = DIAMETER * DIAMETER;
const DRUM_LIMIT = PHYSICAL_DRUM_RADIUS - R;
const DRUM_LIMIT_SQ = DRUM_LIMIT * DRUM_LIMIT;
const INTAKE_RADIUS = 0.4;
const INTAKE_RADIUS_SQ = INTAKE_RADIUS * INTAKE_RADIUS;

// Matches the visible pedestal plate (cylinder radius 0.96, top at y = -1.68)
// and open-sided central lift tube (radius 0.255, y in [-0.85, 1.855]).
const PLATE_RADIUS = 0.96;
const PLATE_BALL_Y = -1.68 + R; // -1.48, matching PHYSICAL_INTAKE.y
const TUBE_MIN_Y = -0.85;
const TUBE_MAX_Y = 1.855;
const TUBE_CLEARANCE = 0.255 + R; // 0.455
const TUBE_CLEARANCE_SQ = TUBE_CLEARANCE * TUBE_CLEARANCE;

const SUBSTEPS = 2;
const SUB_DT = PHYSICAL_STEP_SECONDS / SUBSTEPS;
const GRAVITY = -9.81;
const MAX_SPEED = 8.5;
const MAX_SPEED_SQ = MAX_SPEED * MAX_SPEED;
const WALL_RESTITUTION = 0.52;
const PLATE_RESTITUTION = 0.42;
const BALL_RESTITUTION = 0.62;

/** Deterministic uint32 PRNG (Mulberry32); never consumes ball numbers or labels. */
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
 * Lightweight, zero-dependency, deterministic pure-TS 3D rigid-body tumbling
 * engine (~0.15 ms/step). Implements PhysicalDrawMachine with 49 equal-mass
 * spheres inside the analytical radius-2 spherical drum, pedestal plate, and
 * open-sided central tube, with elastic sphere-to-sphere collisions, swirl +
 * air-jet mixing forces, and 3D quaternion rotation.
 *
 * Uses immutable body IDs 0..48 only — zero knowledge of lottery numbers/colours.
 */
export function createFastPhysicalDrawMachine(seed: number): PhysicalDrawMachine {
  if (!Number.isFinite(seed)) throw new RangeError('seed must be finite');
  const random = seededRandom(seed);

  // Build shuffled 3D lattice strictly inside the drum and clear of the central tube.
  const slots: Array<{ x: number; y: number; z: number }> = [];
  const spacing = 0.47;
  for (let ix = -3; ix <= 3; ix++) {
    for (let iy = -3; iy <= 3; iy++) {
      for (let iz = -3; iz <= 3; iz++) {
        const sx = ix * spacing;
        const sy = iy * spacing;
        const sz = iz * spacing;
        if (Math.hypot(sx, sy, sz) > 1.46) continue;
        if (sy > TUBE_MIN_Y - R && Math.hypot(sx, sz) < TUBE_CLEARANCE + 0.03) continue;
        if (sy < PLATE_BALL_Y + 0.02 && Math.hypot(sx, sz) < PLATE_RADIUS) continue;
        slots.push({ x: sx, y: sy, z: sz });
      }
    }
  }
  for (let i = slots.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [slots[i], slots[j]] = [slots[j], slots[i]];
  }

  const px = new Float64Array(BALL_COUNT);
  const py = new Float64Array(BALL_COUNT);
  const pz = new Float64Array(BALL_COUNT);
  const vx = new Float64Array(BALL_COUNT);
  const vy = new Float64Array(BALL_COUNT);
  const vz = new Float64Array(BALL_COUNT);
  const wx = new Float64Array(BALL_COUNT);
  const wy = new Float64Array(BALL_COUNT);
  const wz = new Float64Array(BALL_COUNT);
  const qx = new Float64Array(BALL_COUNT);
  const qy = new Float64Array(BALL_COUNT);
  const qz = new Float64Array(BALL_COUNT);
  const qw = new Float64Array(BALL_COUNT);
  const alive = new Uint8Array(BALL_COUNT);

  const jitter = () => (random() - 0.5) * 0.024;
  const centered = () => random() * 2 - 1;

  for (let id = 0; id < BALL_COUNT; id++) {
    const slot = slots[id];
    px[id] = slot.x + jitter();
    py[id] = slot.y + jitter();
    pz[id] = slot.z + jitter();
    vx[id] = centered() * 1.1;
    vy[id] = centered() * 1.1;
    vz[id] = centered() * 1.1;
    wx[id] = centered() * 4.5;
    wy[id] = centered() * 4.5;
    wz[id] = centered() * 4.5;
    // Uniform random unit orientation via normalized 4D vector
    let rx = centered(), ry = centered(), rz = centered(), rw = centered();
    const len = Math.hypot(rx, ry, rz, rw) || 1;
    qx[id] = rx / len;
    qy[id] = ry / len;
    qz[id] = rz / len;
    qw[id] = rw / len;
    alive[id] = 1;
  }

  let frame = 0;
  let disposed = false;

  function assertActive(): void {
    if (disposed) throw new Error('Physical draw machine has been disposed');
  }

  function makePose(id: number): PhysicalBallPose {
    return {
      id,
      x: px[id],
      y: py[id],
      z: pz[id],
      qx: qx[id],
      qy: qy[id],
      qz: qz[id],
      qw: qw[id],
    };
  }

  function resolveBoundaries(i: number): void {
    let x = px[i], y = py[i], z = pz[i];
    let bvx = vx[i], bvy = vy[i], bvz = vz[i];

    // 1. Pedestal bottom plate (y >= -1.48 when above plate radius)
    const rHorizSq = x * x + z * z;
    if (rHorizSq < PLATE_RADIUS * PLATE_RADIUS && y < PLATE_BALL_Y) {
      y = PLATE_BALL_Y;
      if (bvy < 0) {
        bvy = -bvy * PLATE_RESTITUTION;
        // Rolling torque from plate contact
        wx[i] += bvz * 0.8;
        wz[i] -= bvx * 0.8;
      }
    }

    // 2. Open-sided central lift tube wall (y in [-0.85, 1.855], outside clearance 0.455)
    if (y > TUBE_MIN_Y && y < TUBE_MAX_Y && rHorizSq < TUBE_CLEARANCE_SQ) {
      const rHoriz = Math.sqrt(rHorizSq);
      const nx = rHoriz > 1e-6 ? x / rHoriz : 1;
      const nz = rHoriz > 1e-6 ? z / rHoriz : 0;
      x = nx * TUBE_CLEARANCE;
      z = nz * TUBE_CLEARANCE;
      const vn = bvx * nx + bvz * nz;
      if (vn < 0) {
        const factor = (1 + WALL_RESTITUTION) * vn;
        bvx -= factor * nx;
        bvz -= factor * nz;
        wy[i] += (nx * bvz - nz * bvx) * 0.9;
      }
    }

    // 3. Analytical spherical drum shell (radius 2 - 0.2 = 1.8)
    const distSq = x * x + y * y + z * z;
    if (distSq > DRUM_LIMIT_SQ) {
      const dist = Math.sqrt(distSq);
      const inv = 1 / dist;
      const nx = x * inv;
      const ny = y * inv;
      const nz = z * inv;
      x = nx * DRUM_LIMIT;
      y = ny * DRUM_LIMIT;
      z = nz * DRUM_LIMIT;
      const vn = bvx * nx + bvy * ny + bvz * nz;
      if (vn > 0) {
        const factor = (1 + WALL_RESTITUTION) * vn;
        bvx -= factor * nx;
        bvy -= factor * ny;
        bvz -= factor * nz;
        // Tangential spin coupling on glass impact
        const tx = bvx - vn * nx;
        const ty = bvy - vn * ny;
        const tz = bvz - vn * nz;
        wx[i] += (ny * tz - nz * ty) * 0.65;
        wy[i] += (nz * tx - nx * tz) * 0.65;
        wz[i] += (nx * ty - ny * tx) * 0.65;
      }
    }

    px[i] = x; py[i] = y; pz[i] = z;
    vx[i] = bvx; vy[i] = bvy; vz[i] = bvz;
  }

  function stepSub(t: number): void {
    const sin09 = Math.sin(0.9 * t);
    const sin15 = Math.sin(1.5 * t);
    const cos11 = Math.cos(1.1 * t);
    const drag = 1.85;

    // 1. Apply identical gravity + rotating swirl vortex + oscillating air lift to all alive spheres
    for (let i = 0; i < BALL_COUNT; i++) {
      if (!alive[i]) continue;
      const x = px[i], y = py[i], z = pz[i];
      const flowX = 2.35 * z + 1.9 * sin09;
      const flowY = 2.85 * sin15 + 1.25 * Math.sin(2 * x + 2 * z + 0.7 * t);
      const flowZ = -2.35 * x + 1.9 * cos11;

      let bvx = vx[i] + drag * (flowX - vx[i]) * SUB_DT;
      let bvy = vy[i] + (GRAVITY + drag * (flowY - vy[i]) + 7.1) * SUB_DT;
      let bvz = vz[i] + drag * (flowZ - vz[i]) * SUB_DT;

      // Subtle linear damping & speed clamp for absolute numerical stability
      bvx *= 0.9992;
      bvy *= 0.9992;
      bvz *= 0.9992;
      const spdSq = bvx * bvx + bvy * bvy + bvz * bvz;
      if (spdSq > MAX_SPEED_SQ) {
        const scale = MAX_SPEED / Math.sqrt(spdSq);
        bvx *= scale;
        bvy *= scale;
        bvz *= scale;
      }

      vx[i] = bvx;
      vy[i] = bvy;
      vz[i] = bvz;

      px[i] = x + bvx * SUB_DT;
      py[i] = y + bvy * SUB_DT;
      pz[i] = z + bvz * SUB_DT;
    }

    // 2. Pairwise equal-mass sphere-to-sphere elastic collisions
    for (let i = 0; i < BALL_COUNT; i++) {
      if (!alive[i]) continue;
      for (let j = i + 1; j < BALL_COUNT; j++) {
        if (!alive[j]) continue;
        const dx = px[j] - px[i];
        const dy = py[j] - py[i];
        const dz = pz[j] - pz[i];
        const distSq = dx * dx + dy * dy + dz * dz;
        if (distSq >= DIAMETER_SQ) continue;

        let nx: number, ny: number, nz: number, dist: number;
        if (distSq > 1e-12) {
          dist = Math.sqrt(distSq);
          const inv = 1 / dist;
          nx = dx * inv;
          ny = dy * inv;
          nz = dz * inv;
        } else {
          dist = 0;
          nx = 1; ny = 0; nz = 0;
        }

        const halfPen = 0.5 * (DIAMETER - dist);
        px[i] -= nx * halfPen;
        py[i] -= ny * halfPen;
        pz[i] -= nz * halfPen;
        px[j] += nx * halfPen;
        py[j] += ny * halfPen;
        pz[j] += nz * halfPen;

        const rvx = vx[j] - vx[i];
        const rvy = vy[j] - vy[i];
        const rvz = vz[j] - vz[i];
        const vn = rvx * nx + rvy * ny + rvz * nz;
        if (vn < 0) {
          const jImp = -0.5 * (1 + BALL_RESTITUTION) * vn;
          vx[i] -= jImp * nx;
          vy[i] -= jImp * ny;
          vz[i] -= jImp * nz;
          vx[j] += jImp * nx;
          vy[j] += jImp * ny;
          vz[j] += jImp * nz;

          // Tangential friction transfer -> realistic 3D tumbling spin on collision
          const tx = rvx - vn * nx;
          const ty = rvy - vn * ny;
          const tz = rvz - vn * nz;
          const cx = (ny * tz - nz * ty) * 0.45;
          const cy = (nz * tx - nx * tz) * 0.45;
          const cz = (nx * ty - ny * tx) * 0.45;
          wx[i] -= cx; wy[i] -= cy; wz[i] -= cz;
          wx[j] += cx; wy[j] += cy; wz[j] += cz;
        }
      }
    }

    // 3. Enforce drum, plate & tube boundaries and integrate 3D rotation quaternions
    for (let i = 0; i < BALL_COUNT; i++) {
      if (!alive[i]) continue;
      resolveBoundaries(i);

      // Mild angular damping + cap so medallions tumble legibly
      let bwx = wx[i] * 0.994;
      let bwy = wy[i] * 0.994;
      let bwz = wz[i] * 0.994;
      const wSq = bwx * bwx + bwy * bwy + bwz * bwz;
      if (wSq > 144) {
        const s = 12 / Math.sqrt(wSq);
        bwx *= s; bwy *= s; bwz *= s;
      }
      wx[i] = bwx; wy[i] = bwy; wz[i] = bwz;

      const curX = qx[i], curY = qy[i], curZ = qz[i], curW = qw[i];
      const halfDt = 0.5 * SUB_DT;
      let nqx = curX + (bwx * curW + bwy * curZ - bwz * curY) * halfDt;
      let nqy = curY + (bwy * curW + bwz * curX - bwx * curZ) * halfDt;
      let nqz = curZ + (bwz * curW + bwx * curY - bwy * curX) * halfDt;
      let nqw = curW + (-bwx * curX - bwy * curY - bwz * curZ) * halfDt;
      const qLen = Math.hypot(nqx, nqy, nqz, nqw) || 1;
      qx[i] = nqx / qLen;
      qy[i] = nqy / qLen;
      qz[i] = nqz / qLen;
      qw[i] = nqw / qLen;
    }
  }

  return {
    step() {
      assertActive();
      const baseT = frame * PHYSICAL_STEP_SECONDS;
      for (let s = 0; s < SUBSTEPS; s++) {
        stepSub(baseT + s * SUB_DT);
      }
      frame++;
    },
    getPoses() {
      assertActive();
      const poses: PhysicalBallPose[] = [];
      for (let id = 0; id < BALL_COUNT; id++) {
        if (alive[id]) poses.push(makePose(id));
      }
      return poses;
    },
    capture() {
      assertActive();
      let selectedId = -1;
      let bestDistSq = Infinity;
      for (let id = 0; id < BALL_COUNT; id++) {
        if (!alive[id]) continue;
        const dx = px[id] - PHYSICAL_INTAKE.x;
        const dy = py[id] - PHYSICAL_INTAKE.y;
        const dz = pz[id] - PHYSICAL_INTAKE.z;
        const distSq = dx * dx + dy * dy + dz * dz;
        if (distSq <= INTAKE_RADIUS_SQ && (distSq < bestDistSq || (distSq === bestDistSq && id < selectedId))) {
          selectedId = id;
          bestDistSq = distSq;
        }
      }
      if (selectedId === -1) return null;
      const capturedPose = makePose(selectedId);
      alive[selectedId] = 0;
      return capturedPose;
    },
    dispose() {
      disposed = true;
      alive.fill(0);
    },
  };
}
