import { drawTimeline } from './draw-timeline';

// Visual simulation only. These values never select lottery results.
export type Point = { x: number; y: number };
export type Body = Point & { number: number; vx: number; vy: number; angle: number; spin: number; turnRate: number };
export type Obstacle = Point & { radius: number };

export const BALL_RADIUS = 16.5;
export const DELIVERY_RADIUS = 19.5;
// Leave a short settle before each independently scheduled phase changes.
// Deriving these values keeps the picture in step with the draw controller.
const [captureEvent, liftEvent, rollEvent, landEvent] = drawTimeline();
const SETTLE_SECONDS = .05;
export const CAPTURE_DURATION = (liftEvent.at - captureEvent.at) / 1000 - SETTLE_SECONDS;
export const LIFT_DURATION = (rollEvent.at - liftEvent.at) / 1000 - SETTLE_SECONDS;
export const ROLL_DURATION = (landEvent.at - rollEvent.at) / 1000 - SETTLE_SECONDS;
// Include the visible stroke plus a little separation tolerance.
export const COLLISION_RADIUS = 17.5;
// Keep the whole enlarged ball inside the inner glass (clip radius 199).
export const DRUM_RADIUS = 199 - COLLISION_RADIUS - 1;
export const CAPTURE_END: Point = { x: 430, y: 428 };
export const LIFT_TOP: Point = { x: 430, y: 74 };
export const MAIN_SLOTS: Point[] = [
  { x: 212, y: 195 }, { x: 203, y: 240 }, { x: 200, y: 285 },
  { x: 203, y: 330 }, { x: 212, y: 375 }, { x: 227, y: 420 },
];
export const BONUS_SLOT: Point = { x: 647, y: 286 };
type Curve = { from: Point; control: Point; control2?: Point; to: Point };
export const LEFT_CURVES: Curve[] = [
  { from: LIFT_TOP, control: { x: 350, y: 67 }, control2: { x: 280, y: 115 }, to: { x: 254, y: 195 } },
  { from: { x: 254, y: 195 }, control: { x: 248, y: 217 }, to: { x: 245, y: 240 } },
  { from: { x: 245, y: 240 }, control: { x: 242, y: 262 }, to: { x: 242, y: 285 } },
  { from: { x: 242, y: 285 }, control: { x: 242, y: 307 }, to: { x: 245, y: 330 } },
  { from: { x: 245, y: 330 }, control: { x: 248, y: 352 }, to: { x: 254, y: 375 } },
  { from: { x: 254, y: 375 }, control: { x: 260, y: 398 }, to: { x: 269, y: 420 } },
];
export const RIGHT_CURVES: Curve[] = [
  { from: LIFT_TOP, control: { x: 510, y: 67 }, control2: { x: 580, y: 130 }, to: { x: 605, y: 212 } },
  { from: { x: 605, y: 212 }, control: { x: 610, y: 229 }, to: { x: 613, y: 246 } },
  { from: { x: 613, y: 246 }, control: { x: 616, y: 263 }, to: { x: 616, y: 280 } },
];

export function lanePath(curves: Curve[]) {
  return `M ${curves[0].from.x} ${curves[0].from.y} ` + curves.map(curve => curve.control2
    ? `C ${curve.control.x} ${curve.control.y} ${curve.control2.x} ${curve.control2.y} ${curve.to.x} ${curve.to.y}`
    : `Q ${curve.control.x} ${curve.control.y} ${curve.to.x} ${curve.to.y}`).join(' ');
}

type PathPoint = Point & { length: number };
function makeTrajectory(curves: Curve[]): PathPoint[] {
  const points: PathPoint[] = [{ ...curves[0].from, length: 0 }];
  const add = (point: Point) => {
    const previous = points[points.length - 1];
    points.push({ ...point, length: previous.length + Math.hypot(point.x - previous.x, point.y - previous.y) });
  };
  for (const curve of curves) for (let i = 1; i <= 48; i++) {
    const t = i / 48, u = 1 - t;
    if (curve.control2) add({
      x: u ** 3 * curve.from.x + 3 * u ** 2 * t * curve.control.x + 3 * u * t ** 2 * curve.control2.x + t ** 3 * curve.to.x,
      y: u ** 3 * curve.from.y + 3 * u ** 2 * t * curve.control.y + 3 * u * t ** 2 * curve.control2.y + t ** 3 * curve.to.y,
    });
    else add({
      x: u ** 2 * curve.from.x + 2 * u * t * curve.control.x + t ** 2 * curve.to.x,
      y: u ** 2 * curve.from.y + 2 * u * t * curve.control.y + t ** 2 * curve.to.y,
    });
  }
  return points;
}
const TRAJECTORIES = [
  ...MAIN_SLOTS.map((_, index) => makeTrajectory(LEFT_CURVES.slice(0, index + 1))),
  makeTrajectory(RIGHT_CURVES),
];
function trajectoryPoint(points: PathPoint[], progress: number): Point {
  const length = points[points.length - 1].length * clamp01(progress);
  let low = 1, high = points.length - 1;
  while (low < high) {
    const mid = Math.floor((low + high) / 2);
    if (points[mid].length < length) low = mid + 1;
    else high = mid;
  }
  const a = points[low - 1], b = points[low];
  const t = b.length === a.length ? 0 : (length - a.length) / (b.length - a.length);
  return { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t };
}
function clamp01(value: number) { return Math.max(0, Math.min(1, value)); }
function smooth(value: number) { const t = clamp01(value); return t * t * (3 - 2 * t); }

/** Absolute phase time and rAF timestamps both use the performance clock. */
export function phaseProgress(now: number, startedAt: number, duration: number): number {
  return clamp01((now - startedAt) / (duration * 1000));
}

/**
 * Start at the last painted pose on a late React commit, then catch up by the
 * same absolute deadline. An already expired phase must be at its endpoint.
 */
export function phaseEntryProgress(now: number, startedAt: number, duration: number, entryProgress: number): number {
  const entry = clamp01(entryProgress);
  if (entry >= 1) return 1;
  return clamp01((phaseProgress(now, startedAt, duration) - entry) / (1 - entry));
}

/** The selected number is supplied by the draw, never chosen by this path. */
export function capturePosition(start: Point & { vx: number; vy: number }, progress: number) {
  const t = clamp01(progress), u = 1 - t;
  // A cubic maintains the ball's last painted velocity at the handoff. Its
  // control point is constrained to the globe, then it settles at the intake.
  let cx = start.x + start.vx * CAPTURE_DURATION / 3;
  let cy = start.y + start.vy * CAPTURE_DURATION / 3;
  const distance = Math.hypot(cx - 430, cy - 271);
  if (distance > DRUM_RADIUS) {
    cx = 430 + (cx - 430) * DRUM_RADIUS / distance;
    cy = 271 + (cy - 271) * DRUM_RADIUS / distance;
  }
  const eased = smooth(t);
  return {
    x: u ** 3 * start.x + 3 * u ** 2 * t * cx + (3 * u * t ** 2 + t ** 3) * CAPTURE_END.x,
    y: u ** 3 * start.y + 3 * u ** 2 * t * cy + (3 * u * t ** 2 + t ** 3) * CAPTURE_END.y,
    radius: BALL_RADIUS + (DELIVERY_RADIUS - BALL_RADIUS) * eased,
  };
}

export function liftPosition(progress: number): Point {
  const t = smooth(progress);
  return { x: CAPTURE_END.x, y: CAPTURE_END.y + (LIFT_TOP.y - CAPTURE_END.y) * t };
}

/** Coast down the chosen clear lane, slow at its junction, then enter the pocket. */
export function rollingPosition(index: number, progress: number): Point {
  const safeIndex = Number.isInteger(index) && index >= 0 && index <= 6 ? index : 0;
  const path = TRAJECTORIES[safeIndex];
  const end = path[path.length - 1];
  const target = safeIndex === 6 ? BONUS_SLOT : MAIN_SLOTS[safeIndex];
  const t = clamp01(progress);
  if (t <= .74) return trajectoryPoint(path, smooth(t / .74));
  const branch = smooth((t - .74) / .26);
  return { x: end.x + (target.x - end.x) * branch, y: end.y + (target.y - end.y) * branch };
}
const POOL_ROWS = [5, 7, 8, 9, 8, 7, 5];
export const POOL = Array.from({ length: 49 }, (_, i) => {
  // Stable, generously spaced rows cover the whole drum without invoking the
  // draw RNG or shifting the remaining balls when a number is captured.
  const position = (i * 19) % 49;
  let row = 0;
  let column = position;
  while (column >= POOL_ROWS[row]) column -= POOL_ROWS[row++];
  return {
    number: i + 1,
    x: 430 + (column - (POOL_ROWS[row] - 1) / 2) * 38,
    y: 271 + (row - 3) * 39,
  };
});

// Visual simulation only: the parent has already selected every result.
export function makeBodies(): Body[] {
  return POOL.map(({ number, x, y }) => {
    const dx = x - 430, dy = y - 271;
    const scale = Math.min(1, DRUM_RADIUS / Math.hypot(dx, dy));
    return { number, x: 430 + dx * scale, y: 271 + dy * scale, vx: 0, vy: 0, angle: 0, spin: 0, turnRate: 0 };
  });
}

type FaceMotion = Pick<Body, 'angle' | 'spin' | 'turnRate'>;
export type FacePose = { x: number; y: number; degrees: number };

// The white patch stays on the visible hemisphere and the text stays upright.
// Its two smooth, differently paced axes suggest rolling without ever hiding
// or reversing a number. The large white face itself is unchanged.
export function facePose(radius: number, angle: number, spin: number): FacePose {
  return { x: radius * .1 * Math.sin(spin), y: radius * .04 * Math.sin(angle), degrees: 34 * Math.sin(angle) };
}

// Advance with distance in the selected guide, without rewinding to upright.
// The landing ball keeps this final pose. Limit tilt and displacement so the
// entire white patch and its number remain legible at every point.
export function rollingFacePose(index: number, progress: number): FacePose {
  const safeIndex = Number.isInteger(index) && index >= 0 && index <= 6 ? index : 0;
  const path = TRAJECTORIES[safeIndex];
  const end = path[path.length - 1];
  const target = safeIndex === 6 ? BONUS_SLOT : MAIN_SLOTS[safeIndex];
  const laneLength = end.length;
  const branchLength = Math.hypot(target.x - end.x, target.y - end.y);
  const t = clamp01(progress);
  const travelled = t <= .74
    ? laneLength * smooth(t / .74)
    : laneLength + branchLength * smooth((t - .74) / .26);
  const fraction = travelled / (laneLength + branchLength);
  const direction = safeIndex === 6 ? 1 : -1;
  return {
    x: direction * DELIVERY_RADIUS * .05 * fraction,
    y: direction * DELIVERY_RADIUS * .025 * fraction,
    degrees: direction * 24 * fraction,
  };
}

// Blend the actual visible pose, rather than interpolating phase angles through
// unrelated rotations. Continue the last angular velocity at entry, then settle
// smoothly to the front before the lifting ball takes over.
export function captureFacePose(radius: number, motion: FaceMotion, progress: number): FacePose {
  const t = Math.max(0, Math.min(1, progress));
  const elapsed = t * CAPTURE_DURATION;
  const remaining = 1 - t * t * (3 - 2 * t);
  const pose = facePose(radius, motion.angle + motion.turnRate * elapsed, motion.spin + motion.turnRate * .7 * elapsed);
  return { x: pose.x * remaining, y: pose.y * remaining, degrees: pose.degrees * remaining };
}

// Inertia softens collision impulses and rapid changes in velocity. A small,
// deterministic per-ball variation and opposite directions avoid lockstep;
// angular speed is always tied to the speed of that particular moving ball.
export function advanceFaceRotation(body: Body, dt: number) {
  const speed = Math.min(150, Math.hypot(body.vx, body.vy));
  const variation = .9 + (body.number * 7 % 9) * .025;
  const target = (body.number % 2 ? 1 : -1) * speed / BALL_RADIUS * .26 * variation;
  body.turnRate += (target - body.turnRate) * (1 - Math.exp(-dt * 4));
  body.angle += body.turnRate * dt;
  body.spin += body.turnRate * .7 * dt;
}

function constrainBody(body: Body) {
  const dx = body.x - 430, dy = body.y - 271;
  const distance = Math.hypot(dx, dy);
  if (distance > DRUM_RADIUS) {
    const nx = dx / distance, ny = dy / distance;
    body.x = 430 + nx * DRUM_RADIUS;
    body.y = 271 + ny * DRUM_RADIUS;
    const outward = body.vx * nx + body.vy * ny;
    if (outward > 0) { body.vx -= 1.7 * outward * nx; body.vy -= 1.7 * outward * ny; }
  }
}

// Move an obstructed pool ball to the nearest legal point on the moving
// ball's perimeter. At the drum wall, simply pushing along the contact normal
// can trap balls between the two constraints.
function separateObstacle(body: Body, obstacle: Obstacle) {
  let dx = body.x - obstacle.x, dy = body.y - obstacle.y;
  const separation = COLLISION_RADIUS + obstacle.radius + .4;
  const distanceSquared = dx * dx + dy * dy;
  if (distanceSquared >= separation * separation) return 0;
  let distance = Math.sqrt(distanceSquared);
  const overlap = separation - distance;
  if (distance < .001) { dx = body.number % 2 ? 1 : -1; dy = 0; distance = 1; }
  const candidates: Point[] = [];
  const add = (x: number, y: number) => {
    if (Math.hypot(x - 430, y - 271) <= DRUM_RADIUS + 1e-7) candidates.push({ x, y });
  };
  add(obstacle.x + dx * separation / distance, obstacle.y + dy * separation / distance);

  // Intersections of the obstacle's perimeter with the circular wall.
  const wx = obstacle.x - 430, wy = obstacle.y - 271, wd = Math.hypot(wx, wy);
  if (wd > 0) {
    const cosine = (DRUM_RADIUS ** 2 - wd ** 2 - separation ** 2) / (2 * wd * separation);
    if (Math.abs(cosine) <= 1) {
      const sine = Math.sqrt(Math.max(0, 1 - cosine ** 2));
      for (const sign of [-1, 1]) add(
        obstacle.x + separation * (wx / wd * cosine - sign * wy / wd * sine),
        obstacle.y + separation * (wy / wd * cosine + sign * wx / wd * sine),
      );
    }
  }
  let nearest: Point | undefined;
  let nearestDistance = Infinity;
  for (const candidate of candidates) {
    const d = Math.hypot(candidate.x - body.x, candidate.y - body.y);
    if (d < nearestDistance) { nearest = candidate; nearestDistance = d; }
  }
  if (!nearest) return overlap;
  const nx = (nearest.x - obstacle.x) / separation, ny = (nearest.y - obstacle.y) / separation;
  body.x = nearest.x; body.y = nearest.y;
  const inward = body.vx * nx + body.vy * ny;
  if (inward < 0) { body.vx -= inward * nx; body.vy -= inward * ny; }
  return overlap;
}

export function stepBodies(bodies: Body[], dt: number, time: number, obstacle?: Obstacle) {
  for (const body of bodies) {
    // A slight downward bias and stronger tangential drive near the plate
    // suggest gravity and the turning base. The broader circulating current
    // prevents 49 enlarged 2D balls from jamming into an impossible pile.
    // Per-ball phases avoid a rigidly rotating grid; this is visual only.
    const x = body.x - 430, y = body.y - 271;
    const plateDrive = 6 + 8 * (y + DRUM_RADIUS) / (2 * DRUM_RADIUS);
    const targetX = -y * .85 - x * .24 + plateDrive + 53 * Math.sin(y / 58 + time * .65) + 24 * Math.sin(time * 1.3 + body.number * 2.1);
    const targetY = x * .85 - y * .24 + 3 + 53 * Math.sin(x / 58 - time * .77) + 24 * Math.cos(time * 1.5 + body.number * 1.7);
    body.vx += (targetX - body.vx) * 3 * dt;
    body.vy += (targetY - body.vy) * 3 * dt;
    const speed = Math.hypot(body.vx, body.vy);
    if (speed > 150) { body.vx *= 150 / speed; body.vy *= 150 / speed; }
    body.x += body.vx * dt;
    body.y += body.vy * dt;
    constrainBody(body);
  }

  // Relax contacts iteratively, including the captured/lifting ball so that it
  // displaces the remaining balls instead of passing straight through them.
  // Stop early once settled, with a smaller obstacle cap than the old 256 passes.
  const maxPasses = obstacle ? 80 : 24;
  for (let pass = 0; pass < maxPasses; pass++) {
    let maxOverlap = 0;
    for (let i = 0; i < bodies.length; i++) for (let j = i + 1; j < bodies.length; j++) {
      const a = bodies[i], b = bodies[j];
      let dx = b.x - a.x, dy = b.y - a.y;
      const distanceSquared = dx * dx + dy * dy;
      if (distanceSquared >= COLLISION_RADIUS * COLLISION_RADIUS * 4) continue;
      let distance = Math.sqrt(distanceSquared);
      if (distance < .001) { dx = (a.number < b.number ? 1 : -1); dy = 0; distance = 1; }
      const nx = dx / distance, ny = dy / distance;
      const overlap = COLLISION_RADIUS * 2 - distance;
      maxOverlap = Math.max(maxOverlap, overlap);
      const correction = overlap / 2;
      a.x -= nx * correction; a.y -= ny * correction;
      b.x += nx * correction; b.y += ny * correction;
      const relative = (b.vx - a.vx) * nx + (b.vy - a.vy) * ny;
      if (relative < 0) {
        const impulse = -(1 + .8) * relative / 2;
        a.vx -= impulse * nx; a.vy -= impulse * ny;
        b.vx += impulse * nx; b.vy += impulse * ny;
      }
    }
    if (obstacle) for (const body of bodies) maxOverlap = Math.max(maxOverlap, separateObstacle(body, obstacle));
    bodies.forEach(constrainBody);
    if (maxOverlap < .01) break;
  }
  for (const body of bodies) advanceFaceRotation(body, dt);
}
