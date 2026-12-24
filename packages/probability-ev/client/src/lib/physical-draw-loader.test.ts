import { describe, expect, it } from 'vitest';
import { loadPhysicalDrawMachine } from './physical-draw-loader';

describe('on-demand physical engine', () => {
  it('loads the real engine, steps the 49-ball world, and disposes it', async () => {
    const machine = await loadPhysicalDrawMachine(12345);
    try {
      const before = machine.getPoses();
      expect(before).toHaveLength(49);
      machine.step();
      const after = machine.getPoses();
      expect(after).toHaveLength(49);
      expect(new Set(after.map(pose => pose.id)).size).toBe(49);
      expect(after.some((pose, index) => pose.x !== before[index].x || pose.y !== before[index].y || pose.z !== before[index].z)).toBe(true);
    } finally {
      machine.dispose();
    }
  }, 10_000);
});
