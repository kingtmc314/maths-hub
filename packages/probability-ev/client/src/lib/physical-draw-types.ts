// Shared coordinate system: the transparent drum is centered at the origin.
// Number labels are deliberately absent from the physics representation.
export const PHYSICAL_DRUM_RADIUS = 2;
export const PHYSICAL_BALL_RADIUS = 0.2;
export const PHYSICAL_INTAKE = { x: 0, y: -1.48, z: 0 } as const;
export const PHYSICAL_STEP_SECONDS = 1 / 60;

export type PhysicalBallPose = {
  id: number;
  x: number;
  y: number;
  z: number;
  qx: number;
  qy: number;
  qz: number;
  qw: number;
};

export interface PhysicalDrawMachine {
  /** Advances the same number-independent world by exactly 1/60 second. */
  step(): void;
  /** A copy of all still-present body poses, keyed by immutable body ID. */
  getPoses(): PhysicalBallPose[];
  /** Removes and returns the ball physically touching the open inlet sensor, or null. */
  capture(): PhysicalBallPose | null;
  dispose(): void;
}
