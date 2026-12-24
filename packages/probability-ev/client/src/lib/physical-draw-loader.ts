import { createFastPhysicalDrawMachine } from './physical-draw-fast';
import type { PhysicalDrawMachine } from './physical-draw-types';

const RAPIER_LOAD_TIMEOUT_MS = 2500;

let physicsModulePromise: Promise<typeof import('./physical-draw-physics')> | null = null;

function importPhysicsModule(): Promise<typeof import('./physical-draw-physics')> {
  if (!physicsModulePromise) {
    physicsModulePromise = import('./physical-draw-physics')
      .then(async mod => {
        await mod.preloadRapier?.();
        return mod;
      })
      .catch(error => {
        physicsModulePromise = null;
        throw error;
      });
  }
  return physicsModulePromise;
}

/** Silently preload the Rapier WASM bundle & initialize WASM when the 3D machine mounts. */
export function preloadPhysicalDrawPhysics(): void {
  void importPhysicsModule().catch(() => {
    // Background preload failures are ignored; loadPhysicalDrawMachine will fall back cleanly.
  });
}

/**
 * Load the Rapier WASM physics engine; if WASM download/init exceeds 2.5s or fails
 * (e.g. slow network or blocked WASM on Safari/iOS), seamlessly fall back to the
 * lightweight pure-TS 3D rigid-body engine so balls never freeze or fail to move.
 */
export async function loadPhysicalDrawMachine(seed: number): Promise<PhysicalDrawMachine> {
  if (!Number.isFinite(seed)) throw new RangeError('seed must be finite');

  let timedOut = false;
  let timer: ReturnType<typeof setTimeout> | undefined;

  const rapierPromise = importPhysicsModule()
    .then(({ createPhysicalDrawMachine }) => createPhysicalDrawMachine(seed))
    .then(machine => {
      if (timedOut) {
        machine.dispose();
        return null;
      }
      return machine;
    });

  // Prevent unhandled rejection if Rapier rejects after we already timed out.
  void rapierPromise.catch(() => {});

  try {
    const machine = await Promise.race([
      rapierPromise,
      new Promise<null>(resolve => {
        timer = setTimeout(() => {
          timedOut = true;
          resolve(null);
        }, RAPIER_LOAD_TIMEOUT_MS);
      }),
    ]);
    if (timer !== undefined) clearTimeout(timer);
    if (machine) return machine;
  } catch {
    if (timer !== undefined) clearTimeout(timer);
  }

  return createFastPhysicalDrawMachine(seed);
}
