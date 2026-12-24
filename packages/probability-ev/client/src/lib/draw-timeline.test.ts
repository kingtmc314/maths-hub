import { describe, expect, it } from 'vitest';
import { drawTimeline, INITIAL_MIX_MS, remainingBalls } from './draw-timeline';
import { ballColor } from './mark-six-balls';
import { generateDraw } from './lottery';

describe('illustrative Mark Six draw machine', () => {
  it('uses stable conventional colours, with 17 red, 16 blue and 16 green balls', () => {
    const colors = Array.from({length:49}, (_, index) => ballColor(index + 1));
    expect(colors.filter(color => color === 'red')).toHaveLength(17);
    expect(colors.filter(color => color === 'blue')).toHaveLength(16);
    expect(colors.filter(color => color === 'green')).toHaveLength(16);
    expect([ballColor(1), ballColor(3), ballColor(5), ballColor(49)]).toEqual(['red','blue','green','green']);
    expect(() => ballColor(0)).toThrow();
    expect(() => ballColor(50)).toThrow();
  });
  it('captures, lifts, moves and lands six main balls and then one extra without overlap', () => {
    const events = drawTimeline();
    expect(events).toHaveLength(28);
    expect(INITIAL_MIX_MS).toBe(30_000);
    expect(events[0]).toEqual({ kind: 'capture', index: 0, at: 30_000 });
    for (let i = 0; i < 7; i++) {
      const [capture, lift, roll, land] = events.slice(i * 4, i * 4 + 4);
      expect([capture.kind, lift.kind, roll.kind, land.kind]).toEqual(['capture','lift','roll','land']);
      expect([capture.index, lift.index, roll.index, land.index]).toEqual([i,i,i,i]);
      expect(capture.at).toBe(30_000 + i * 3100);
      expect(lift.at - capture.at).toBe(650);
      expect(roll.at - lift.at).toBe(850);
      expect(land.at - roll.at).toBe(850);
      if (i < 6) expect(events[(i + 1) * 4].at - land.at).toBe(750);
    }
  });
  it('keeps each selected ball out of the drum while in transit and after landing', () => {
    for (let trial = 0; trial < 100; trial++) {
      const draw = generateDraw();
      const order = [...draw.main, draw.bonus];
      for (let i = 0; i < order.length; i++) {
        const drawn = order.slice(0, i);
        const moving = order[i];
        const leftInDrum = remainingBalls(drawn, moving);
        expect(leftInDrum).toHaveLength(48 - i);
        expect(leftInDrum).not.toContain(moving);
        for (const number of drawn) expect(leftInDrum).not.toContain(number);
        expect(new Set([...leftInDrum, ...drawn, moving]).size).toBe(49);
        expect(remainingBalls([...drawn, moving], null)).toEqual(leftInDrum);
      }
    }
  });
});
