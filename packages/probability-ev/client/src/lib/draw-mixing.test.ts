import { describe, expect, it } from 'vitest';
import {
  BALL_RADIUS, BONUS_SLOT, CAPTURE_DURATION, CAPTURE_END, COLLISION_RADIUS,
  DELIVERY_RADIUS, DRUM_RADIUS, LIFT_DURATION, LIFT_TOP, MAIN_SLOTS, POOL, ROLL_DURATION,
  capturePosition, liftPosition, makeBodies, rollingPosition, stepBodies, type Body, type Obstacle,
} from './draw-mixing';
import { drawTimeline } from './draw-timeline';

const CX = 430, CY = 271;
const phases = [0, 3.1, 99.37, 12345.67];

function contacts(bodies: Body[], obstacle?: Obstacle) {
  let pairOverlap = 0, obstacleOverlap = 0, wallOverflow = 0;
  for (let i = 0; i < bodies.length; i++) {
    const a = bodies[i];
    wallOverflow = Math.max(wallOverflow, Math.hypot(a.x - CX, a.y - CY) - DRUM_RADIUS);
    if (obstacle) obstacleOverlap = Math.max(obstacleOverlap,
      COLLISION_RADIUS + obstacle.radius + .4 - Math.hypot(a.x - obstacle.x, a.y - obstacle.y));
    for (let j = i + 1; j < bodies.length; j++) {
      pairOverlap = Math.max(pairOverlap, COLLISION_RADIUS * 2 - Math.hypot(a.x - bodies[j].x, a.y - bodies[j].y));
    }
  }
  return { pairOverlap, obstacleOverlap, wallOverflow };
}

// Exercise the same substeps as the animation, including an interpolated
// obstacle when a capture or lift travels a long way during a dropped frame.
function frame(bodies: Body[], dt: number, time: number, obstacle?: Obstacle, previous?: Obstacle) {
  const travel = obstacle && previous ? Math.hypot(obstacle.x - previous.x, obstacle.y - previous.y) : 0;
  const steps = Math.min(48, Math.max(1, Math.ceil(dt / .017), Math.ceil(travel / BALL_RADIUS)));
  const worst = { pairOverlap: 0, obstacleOverlap: 0, wallOverflow: 0 };
  for (let i = 1; i <= steps; i++) {
    const current = obstacle && previous ? {
      x: previous.x + (obstacle.x - previous.x) * i / steps,
      y: previous.y + (obstacle.y - previous.y) * i / steps,
      radius: previous.radius + (obstacle.radius - previous.radius) * i / steps,
    } : obstacle;
    stepBodies(bodies, dt / steps, time, current);
    const measured = contacts(bodies, current);
    worst.pairOverlap = Math.max(worst.pairOverlap, measured.pairOverlap);
    worst.obstacleOverlap = Math.max(worst.obstacleOverlap, measured.obstacleOverlap);
    worst.wallOverflow = Math.max(worst.wallOverflow, measured.wallOverflow);
  }
  return worst;
}

describe('illustrative drum mixing', () => {
  it('starts with 49 distinct, separated balls inside the glass and is deterministic', () => {
    const a = makeBodies(), b = makeBodies();
    expect(POOL).toHaveLength(49);
    expect(new Set(a.map(ball => ball.number)).size).toBe(49);
    expect(a.map(ball => ball.number)).toEqual(Array.from({ length: 49 }, (_, i) => i + 1));
    expect(contacts(a).pairOverlap).toBeLessThan(.001);
    expect(contacts(a).wallOverflow).toBeLessThan(.001);
    for (let i = 0; i < 120; i++) {
      stepBodies(a, 1 / 60, 99.37 + i / 60);
      stepBodies(b, 1 / 60, 99.37 + i / 60);
    }
    expect(a).toEqual(b);
  });

  it.each(phases)('moves every ball throughout the drum, initial time %s', initialTime => {
    const bodies = makeBodies();
    const initial = bodies.map(({ x, y }) => ({ x, y }));
    const previous = initial.map(point => ({ ...point }));
    const path = bodies.map(() => 0);
    const xs = bodies.map(ball => [ball.x, ball.x]);
    const ys = bodies.map(ball => [ball.y, ball.y]);
    const quadrants = bodies.map(() => new Set<number>());
    const quadrantSamples = [0, 0, 0, 0];
    const cells = new Set<string>();
    let centerSamples = 0, outerSamples = 0, sampleFrames = 0;
    let worstPair = 0, worstWall = 0;
    for (let frameIndex = 0; frameIndex < 12 * 60; frameIndex++) {
      stepBodies(bodies, 1 / 60, initialTime + frameIndex / 60);
      const collision = contacts(bodies);
      worstPair = Math.max(worstPair, collision.pairOverlap);
      worstWall = Math.max(worstWall, collision.wallOverflow);
      if (frameIndex % 6 === 0) sampleFrames++;
      bodies.forEach((body, i) => {
        expect(Number.isFinite(body.x) && Number.isFinite(body.y)).toBe(true);
        const x = body.x - CX, y = body.y - CY;
        path[i] += Math.hypot(body.x - previous[i].x, body.y - previous[i].y);
        previous[i] = { x: body.x, y: body.y };
        xs[i][0] = Math.min(xs[i][0], body.x); xs[i][1] = Math.max(xs[i][1], body.x);
        ys[i][0] = Math.min(ys[i][0], body.y); ys[i][1] = Math.max(ys[i][1], body.y);
        const quadrant = (x >= 0 ? 1 : 0) + (y >= 0 ? 2 : 0);
        quadrants[i].add(quadrant);
        if (frameIndex % 6 === 0) {
          quadrantSamples[quadrant]++;
          cells.add(`${Math.floor((x + DRUM_RADIUS) / (DRUM_RADIUS / 3))},${Math.floor((y + DRUM_RADIUS) / (DRUM_RADIUS / 3))}`);
          const radius = Math.hypot(x, y);
          if (radius < 80) centerSamples++;
          if (radius >= 120) outerSamples++;
        }
      });
      // The first actual capture starts at 1.8 seconds, not at the end of this test.
      if (frameIndex === 107) {
        expect(Math.min(...path)).toBeGreaterThan(20);
        expect(Math.min(...bodies.map((body, i) => Math.hypot(body.x - initial[i].x, body.y - initial[i].y)))).toBeGreaterThan(5);
      }
    }
    // Track each numbered ball rather than just a few visually prominent balls.
    expect(Math.min(...path)).toBeGreaterThan(500);
    expect(Math.min(...xs.map(([min, max]) => max - min))).toBeGreaterThan(120);
    expect(Math.min(...ys.map(([min, max]) => max - min))).toBeGreaterThan(120);
    expect(quadrants.filter(visited => visited.size === 4).length).toBeGreaterThanOrEqual(45);
    expect(cells.size).toBeGreaterThanOrEqual(32);
    for (const count of quadrantSamples) {
      expect(count / (sampleFrames * bodies.length)).toBeGreaterThan(.18);
      expect(count / (sampleFrames * bodies.length)).toBeLessThan(.32);
    }
    // Compare center and outer occupancy over time; neither should accumulate
    // nearly all balls. The center circle covers about 20% of the drum area.
    expect(centerSamples / sampleFrames).toBeGreaterThan(7);
    expect(centerSamples / sampleFrames).toBeLessThan(13);
    expect(outerSamples / sampleFrames).toBeGreaterThan(21);
    expect(outerSamples / sampleFrames).toBeLessThan(32);
    expect(worstPair).toBeLessThan(.1);
    expect(worstWall).toBeLessThan(.000001);
  });

  it.each([
    [0, 1 / 60, [1, 49, 15, 31, 7, 40, 20]],
    [99.37, .033, [1, 49, 15, 31, 7, 40, 20]],
    [15 * 7.31, 1 / 60, [42, 49, 11, 34, 40, 25, 22]],
  ])(
    'keeps balls separated through seven captures and moving obstacles (time %s, dt %s)',
    (initialTime, dt, sequence) => {
      let bodies = makeBodies(), time = initialTime;
      const worst = { pairOverlap: 0, obstacleOverlap: 0, wallOverflow: 0 };
      const tracks = new Map(bodies.map(ball => [ball.number, {
        x: ball.x, y: ball.y, distance: 0, quadrants: new Set<number>(),
      }]));
      const advance = (delta: number, obstacle?: Obstacle, previous?: Obstacle) => {
        const measured = frame(bodies, delta, time, obstacle, previous);
        for (const key of Object.keys(worst) as (keyof typeof worst)[]) worst[key] = Math.max(worst[key], measured[key]);
        for (const ball of bodies) {
          const track = tracks.get(ball.number)!;
          track.distance += Math.hypot(ball.x - track.x, ball.y - track.y);
          track.x = ball.x; track.y = ball.y;
          track.quadrants.add((ball.x >= CX ? 1 : 0) + (ball.y >= CY ? 2 : 0));
        }
        time += delta;
      };
      const idle = (duration: number) => {
        for (let elapsed = 0; elapsed < duration - 1e-8;) {
          const delta = Math.min(dt, duration - elapsed);
          advance(delta); elapsed += delta;
        }
      };
      idle(1.8);
      for (const number of sequence) {
        const selected = bodies.find(ball => ball.number === number)!;
        bodies = bodies.filter(ball => ball.number !== number);
        let previous: Obstacle = { x: selected.x, y: selected.y, radius: BALL_RADIUS };
        for (let elapsed = 0; elapsed < .65 - 1e-8;) {
          const delta = Math.min(dt, .65 - elapsed); elapsed += delta;
          const current = capturePosition(selected, elapsed / CAPTURE_DURATION);
          advance(delta, current, previous); previous = current;
        }
        previous = { ...CAPTURE_END, radius: DELIVERY_RADIUS };
        for (let elapsed = 0; elapsed < .85 - 1e-8;) {
          const delta = Math.min(dt, .85 - elapsed); elapsed += delta;
          const current = { ...liftPosition(elapsed / LIFT_DURATION), radius: DELIVERY_RADIUS };
          advance(delta, current, previous); previous = current;
        }
        previous = { ...LIFT_TOP, radius: DELIVERY_RADIUS };
        for (let elapsed = 0; elapsed < .85 - 1e-8;) {
          const delta = Math.min(dt, .85 - elapsed); elapsed += delta;
          const current = { ...rollingPosition(sequence.indexOf(number), elapsed / ROLL_DURATION), radius: DELIVERY_RADIUS };
          advance(delta, current, previous); previous = current;
        }
        idle(.75);
      }
      expect(bodies).toHaveLength(42);
      expect(Math.min(...bodies.map(ball => tracks.get(ball.number)!.distance))).toBeGreaterThan(1200);
      expect(bodies.filter(ball => tracks.get(ball.number)!.quadrants.size === 4)).toHaveLength(42);
      // The solver uses a 35-unit collision diameter; visible balls including
      // their stroke are 33.8 units wide, leaving a 1.2-unit error margin.
      expect(worst.pairOverlap).toBeLessThan(1);
      expect(worst.obstacleOverlap).toBeLessThan(.05);
      expect(worst.wallOverflow).toBeLessThan(.000001);
    },
  );

  it('joins intake, lift, each lane and pocket within the actual timeline', () => {
    const [captureEvent, liftEvent, rollEvent, landEvent] = drawTimeline();
    expect(CAPTURE_DURATION * 1000).toBeLessThan(liftEvent.at - captureEvent.at);
    expect(LIFT_DURATION * 1000).toBeLessThan(rollEvent.at - liftEvent.at);
    expect(ROLL_DURATION * 1000).toBeLessThan(landEvent.at - rollEvent.at);
    const start = { x: 410, y: 200, vx: 40, vy: -20 };
    expect(capturePosition(start, 0)).toEqual({ x: start.x, y: start.y, radius: BALL_RADIUS });
    expect(capturePosition(start, 1)).toEqual({ ...CAPTURE_END, radius: DELIVERY_RADIUS });
    const tinyStep = .00001;
    const next = capturePosition(start, tinyStep);
    expect((next.x - start.x) / (tinyStep * CAPTURE_DURATION)).toBeCloseTo(start.vx, 1);
    expect((next.y - start.y) / (tinyStep * CAPTURE_DURATION)).toBeCloseTo(start.vy, 1);
    expect(liftPosition(0)).toEqual(CAPTURE_END);
    expect(liftPosition(1)).toEqual(LIFT_TOP);
    for (let index = 0; index < 7; index++) {
      expect(rollingPosition(index, 0)).toEqual(LIFT_TOP);
      expect(rollingPosition(index, 1)).toEqual(index === 6 ? BONUS_SLOT : MAIN_SLOTS[index]);
      // Already revealed balls are alongside, not on, the through lane.
      for (let frame = 0; frame <= 1000; frame++) {
        const current = rollingPosition(index, frame / 1000);
        for (let previous = 0; previous < Math.min(index, 6); previous++) {
          expect(Math.hypot(current.x - MAIN_SLOTS[previous].x, current.y - MAIN_SLOTS[previous].y)).toBeGreaterThan(2 * DELIVERY_RADIUS);
        }
      }
      // The ball slows to turn into the side pocket, rather than cutting across the drum.
      const junction = rollingPosition(index, .74);
      const before = rollingPosition(index, .73999);
      const after = rollingPosition(index, .74001);
      expect(Math.hypot(junction.x - before.x, junction.y - before.y)).toBeLessThan(.001);
      expect(Math.hypot(junction.x - after.x, junction.y - after.y)).toBeLessThan(.001);
    }
  });

  it.each([[430, 428], [430, 271], [430, 90.5], [430, 451.5], [249.5, 271], [610.5, 271], [430, 154]])(
    'resolves a stationary/reduced-motion obstacle at (%s, %s)', (x, y) => {
      const bodies = makeBodies().filter(ball => ball.number !== 1);
      const obstacle = { x, y, radius: DELIVERY_RADIUS };
      stepBodies(bodies, 0, 0, obstacle);
      const measured = contacts(bodies, obstacle);
      expect(measured.pairOverlap).toBeLessThan(.05);
      expect(measured.obstacleOverlap).toBeLessThan(.05);
      expect(measured.wallOverflow).toBeLessThan(.000001);
    },
  );
});
