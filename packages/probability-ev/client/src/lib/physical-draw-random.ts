import type { Draw } from "./lottery";

const BALL_COUNT = 49;
const DRAW_COUNT = 7;
const UINT32_RANGE = 2 ** 32;

/** Obtain an unsigned 32-bit value from the platform's cryptographic RNG. */
function secureUint32(): number {
  const crypto = globalThis.crypto;
  if (!crypto || typeof crypto.getRandomValues !== "function") {
    throw new Error("Secure randomness unavailable: crypto.getRandomValues is required");
  }
  try {
    const value = new Uint32Array(1);
    crypto.getRandomValues(value);
    return value[0];
  } catch (cause) {
    throw new Error("Secure randomness unavailable: crypto.getRandomValues failed", { cause });
  }
}

/** Uniform in [0, bound) when each input is an independent uniform uint32. */
function uniformIndex(bound: number, nextUint32: () => number): number {
  // This is the largest multiple of bound not exceeding 2^32. Discard the
  // incomplete upper interval so every remainder has exactly the same count.
  const limit = Math.floor(UINT32_RANGE / bound) * bound;
  while (true) {
    const value = nextUint32();
    if (!Number.isInteger(value) || value < 0 || value >= UINT32_RANGE) {
      throw new RangeError("uint32 source must return an integer from 0 through 4294967295");
    }
    if (value < limit) return value % bound;
  }
}

/**
 * Assign a random permutation of labels 1..49 to physical IDs 0..48.
 * The optional source must return independent, uniform uint32 values to retain
 * the uniformity guarantee; it can be injected for reproducible tests. The
 * default requires crypto.getRandomValues and never falls back to Math.random.
 *
 * With a uniform label permutation independent of physical capture, and capture
 * completely independent of the labels, any fixed sequence of seven distinct
 * physical IDs maps to a uniform ordered sequence of seven distinct numbers.
 * This mathematical model is not an official draw or a fairness certification.
 */
export function createBallLabels(nextUint32?: () => number): number[] {
  const source = nextUint32 === undefined ? secureUint32 : nextUint32;
  if (typeof source !== "function") throw new TypeError("uint32 source must be a function");

  const labels = Array.from({ length: BALL_COUNT }, (_, id) => id + 1);
  // Fisher–Yates, with rejection sampling for each bounded choice.
  for (let i = labels.length - 1; i > 0; i--) {
    const j = uniformIndex(i + 1, source);
    [labels[i], labels[j]] = [labels[j], labels[i]];
  }
  return labels;
}

/** Map seven physical IDs to six main numbers and a bonus, in capture order. */
export function drawFromPhysicalIds(ids: number[], labels: number[]): Draw {
  if (!Array.isArray(ids)) throw new TypeError("ids must be an array");
  if (ids.length !== DRAW_COUNT) throw new RangeError("ids must contain exactly 7 physical IDs");
  const seenIds = new Set<number>();
  for (const id of ids) {
    if (!Number.isInteger(id) || id < 0 || id >= BALL_COUNT) {
      throw new RangeError("physical IDs must be integers from 0 through 48");
    }
    if (seenIds.has(id)) throw new RangeError("physical IDs must be distinct");
    seenIds.add(id);
  }

  if (!Array.isArray(labels)) throw new TypeError("labels must be an array");
  if (labels.length !== BALL_COUNT) throw new RangeError("labels must contain exactly 49 numbers");
  const seenLabels = new Set<number>();
  for (const label of labels) {
    if (!Number.isInteger(label) || label < 1 || label > BALL_COUNT) {
      throw new RangeError("labels must be integers from 1 through 49");
    }
    if (seenLabels.has(label)) throw new RangeError("labels must be distinct");
    seenLabels.add(label);
  }

  return { main: ids.slice(0, 6).map(id => labels[id]), bonus: labels[ids[6]] };
}
