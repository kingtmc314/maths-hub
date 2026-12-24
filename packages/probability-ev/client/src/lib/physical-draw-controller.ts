import { PHYSICAL_STEP_SECONDS, type PhysicalBallPose, type PhysicalDrawMachine } from './physical-draw-types';

export type PhysicalPhase = 'mixing' | 'capturing' | 'lifting' | 'rolling' | 'complete';
export type PhysicalDrawEvent =
  | { kind: 'capture'; index: number; pose: PhysicalBallPose }
  | { kind: 'lift' | 'roll' | 'land'; index: number };

export const INITIAL_MIX_STEPS = Math.round(30 / PHYSICAL_STEP_SECONDS);
export const CLASSROOM_MIX_STEPS = 190;
export const INSTANT_MIX_STEPS = Math.round(3 / PHYSICAL_STEP_SECONDS);
export const CAPTURE_STEPS = Math.round(0.65 / PHYSICAL_STEP_SECONDS);
export const LIFT_STEPS = Math.round(0.85 / PHYSICAL_STEP_SECONDS);
export const ROLL_STEPS = Math.round(0.85 / PHYSICAL_STEP_SECONDS);
export const CLASSROOM_CAPTURE_STEPS = Math.round(0.42 / PHYSICAL_STEP_SECONDS);
export const CLASSROOM_LIFT_STEPS = Math.round(0.58 / PHYSICAL_STEP_SECONDS);
export const CLASSROOM_ROLL_STEPS = Math.round(0.58 / PHYSICAL_STEP_SECONDS);
// An empty inlet is normal; abort only after two simulated minutes waiting for
// an individual ball, rather than manufacturing a non-physical result.
export const INLET_TIMEOUT_STEPS = Math.round(120 / PHYSICAL_STEP_SECONDS);

export interface PhysicalDrawControllerOptions {
  initialMixSteps?: number;
  captureSteps?: number;
  liftSteps?: number;
  rollSteps?: number;
}

export class PhysicalInletTimeoutError extends Error {
  constructor() { super('The physical inlet did not capture a ball in time'); this.name = 'PhysicalInletTimeoutError'; }
}

/**
 * Advances only by whole 1/60 s steps. Ball labels never enter this controller or
 * the machine. Events happen at exactly the same step in real-time and skip.
 */
export class PhysicalDrawController {
  readonly ids: number[] = [];
  readonly initialMixSteps: number;
  readonly captureSteps: number;
  readonly liftSteps: number;
  readonly rollSteps: number;
  phase: PhysicalPhase = 'mixing';
  activePose: PhysicalBallPose | null = null;
  steps = 0;
  phaseSteps = 0;
  landed = 0;
  private waitingSteps = 0;

  constructor(readonly machine: PhysicalDrawMachine, options?: PhysicalDrawControllerOptions) {
    this.initialMixSteps = Math.max(1, Math.round(options?.initialMixSteps ?? INITIAL_MIX_STEPS));
    this.captureSteps = Math.max(1, Math.round(options?.captureSteps ?? CAPTURE_STEPS));
    this.liftSteps = Math.max(1, Math.round(options?.liftSteps ?? LIFT_STEPS));
    this.rollSteps = Math.max(1, Math.round(options?.rollSteps ?? ROLL_STEPS));
  }

  step(): PhysicalDrawEvent | null {
    if (this.phase === 'complete') return null;
    this.machine.step();
    this.steps++;

    if (this.phase === 'mixing') {
      this.phaseSteps++;
      if (this.steps < this.initialMixSteps) return null;
      const pose = this.machine.capture();
      if (!pose) {
        if (++this.waitingSteps >= INLET_TIMEOUT_STEPS) throw new PhysicalInletTimeoutError();
        return null;
      }
      if (!Number.isInteger(pose.id) || pose.id < 0 || pose.id >= 49 || this.ids.includes(pose.id)) {
        throw new Error('The physical machine returned an invalid or repeated ball ID');
      }
      this.waitingSteps = 0;
      this.ids.push(pose.id);
      this.activePose = pose;
      this.phase = 'capturing';
      this.phaseSteps = 0;
      return { kind: 'capture', index: this.ids.length - 1, pose };
    }

    this.phaseSteps++;
    const index = this.ids.length - 1;
    if (this.phase === 'capturing' && this.phaseSteps >= this.captureSteps) {
      this.phase = 'lifting'; this.phaseSteps = 0;
      return { kind: 'lift', index };
    }
    if (this.phase === 'lifting' && this.phaseSteps >= this.liftSteps) {
      this.phase = 'rolling'; this.phaseSteps = 0;
      return { kind: 'roll', index };
    }
    if (this.phase === 'rolling' && this.phaseSteps >= this.rollSteps) {
      this.landed++;
      this.activePose = null;
      this.phaseSteps = 0;
      this.phase = this.landed === 7 ? 'complete' : 'mixing';
      return { kind: 'land', index };
    }
    return null;
  }
}
