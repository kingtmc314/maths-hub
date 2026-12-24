import { afterEach, describe, expect, it, vi } from "vitest";
import { createBallLabels, drawFromPhysicalIds } from "./physical-draw-random";

const UINT32_RANGE = 2 ** 32;
const sortedLabels = Array.from({ length: 49 }, (_, i) => i + 1);
const validIds = [0, 1, 2, 3, 4, 5, 6];

function seededSource(seed: number): () => number {
  let state = seed;
  return () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return state;
  };
}

function permutations(values: number[]): number[][] {
  if (values.length === 0) return [[]];
  return values.flatMap((value, index) =>
    permutations([...values.slice(0, index), ...values.slice(index + 1)])
      .map(rest => [value, ...rest]),
  );
}

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("createBallLabels", () => {
  it("returns reproducible permutations of 1..49 with an injected source", () => {
    for (const seed of [0, 1, 42, 0xffffffff]) {
      const labels = createBallLabels(seededSource(seed));
      expect(labels).toHaveLength(49);
      expect([...labels].sort((a, b) => a - b)).toEqual(sortedLabels);
      expect(createBallLabels(seededSource(seed))).toEqual(labels);
    }
    expect(createBallLabels(seededSource(1))).not.toEqual(sortedLabels);
  });

  it("rejects the incomplete upper interval and accepts the last value below it", () => {
    const limit = Math.floor(UINT32_RANGE / 49) * 49;
    const values = [limit, UINT32_RANGE - 1, limit - 1];
    const source = vi.fn(() => values.shift() ?? 0);
    const labels = createBallLabels(source);
    expect(source).toHaveBeenCalledTimes(50); // 48 choices plus two rejections
    expect(labels[48]).toBe(49); // (limit - 1) % 49 = 48
    expect(labels[47]).toBe(1); // next choice is zero
    expect([...labels].sort((a, b) => a - b)).toEqual(sortedLabels);
  });

  it("accepts 0xffffffff when the bound divides the uint32 range", () => {
    let calls = 0;
    const labels = createBallLabels(() => {
      const i = 48 - calls++;
      return i === 31 ? UINT32_RANGE - 1 : i;
    });
    expect(calls).toBe(48);
    expect(labels).toEqual(sortedLabels); // max uint32 % 32 = 31
  });

  it.each([NaN, Infinity, -1, 1.5, UINT32_RANGE])("rejects invalid uint32 %s", value => {
    expect(() => createBallLabels(() => value)).toThrow(/uint32 source/);
  });

  it("rejects non-numeric values and non-function sources", () => {
    expect(() => createBallLabels(() => "1" as unknown as number)).toThrow(/uint32 source/);
    expect(() => createBallLabels(null as unknown as () => number)).toThrow(/function/);
  });

  it("uses crypto.getRandomValues by default", () => {
    const getRandomValues = vi.fn((values: Uint32Array) => {
      values[0] = 0;
      return values;
    });
    vi.stubGlobal("crypto", { getRandomValues });
    expect([...createBallLabels()].sort((a, b) => a - b)).toEqual(sortedLabels);
    expect(getRandomValues).toHaveBeenCalledTimes(48);
    expect(getRandomValues.mock.calls[0][0]).toBeInstanceOf(Uint32Array);
  });

  it("fails explicitly without secure randomness and never calls Math.random", () => {
    vi.stubGlobal("crypto", undefined);
    const insecure = vi.spyOn(Math, "random");
    expect(() => createBallLabels()).toThrow(/Secure randomness unavailable/);
    expect(insecure).not.toHaveBeenCalled();
  });

  it("fails explicitly when crypto.getRandomValues throws", () => {
    vi.stubGlobal("crypto", { getRandomValues: () => { throw new Error("denied"); } });
    const insecure = vi.spyOn(Math, "random");
    expect(() => createBallLabels()).toThrow(/Secure randomness unavailable/);
    expect(insecure).not.toHaveBeenCalled();
  });
});

describe("drawFromPhysicalIds", () => {
  it("maps physical IDs through labels without sorting or mutating inputs", () => {
    const labels = [...sortedLabels].reverse();
    const ids = [48, 0, 20, 3, 7, 34, 13];
    const idsBefore = [...ids];
    const labelsBefore = [...labels];
    expect(drawFromPhysicalIds(ids, labels)).toEqual({
      main: [1, 49, 29, 46, 42, 15],
      bonus: 36,
    });
    expect(ids).toEqual(idsBefore);
    expect(labels).toEqual(labelsBefore);
  });

  it.each([
    [0, 1, 2, 3, 4, 5],
    [0, 1, 2, 3, 4, 5, 6, 7],
    [-1, 1, 2, 3, 4, 5, 6],
    [49, 1, 2, 3, 4, 5, 6],
    [NaN, 1, 2, 3, 4, 5, 6],
    [Infinity, 1, 2, 3, 4, 5, 6],
    [0.5, 1, 2, 3, 4, 5, 6],
    [0, 1, 2, 3, 4, 5, 5],
    new Array<number>(7),
  ])("rejects invalid or duplicate physical IDs: %s", (...ids) => {
    expect(() => drawFromPhysicalIds(ids, sortedLabels)).toThrow();
  });

  it("rejects non-array IDs or labels", () => {
    expect(() => drawFromPhysicalIds(null as unknown as number[], sortedLabels)).toThrow(/array/);
    expect(() => drawFromPhysicalIds(validIds, null as unknown as number[])).toThrow(/array/);
  });

  it.each([
    sortedLabels.slice(1),
    [...sortedLabels, 50],
    [0, ...sortedLabels.slice(1)],
    [50, ...sortedLabels.slice(1)],
    [NaN, ...sortedLabels.slice(1)],
    [1.5, ...sortedLabels.slice(1)],
    [2, ...sortedLabels.slice(1)],
    new Array<number>(49),
  ])("rejects invalid, incomplete, or duplicate labels", (...labels) => {
    expect(() => drawFromPhysicalIds(validIds, labels)).toThrow();
  });

  it("exhaustively verifies a four-ball model for every fixed physical order", () => {
    // Freeze IDs 4..48 with Fisher–Yates choices j=i, then enumerate every
    // possible equally likely choice for the remaining four positions: 4*3*2.
    const modelLabels: number[][] = [];
    for (let a = 0; a < 4; a++) {
      for (let b = 0; b < 3; b++) {
        for (let c = 0; c < 2; c++) {
          const choices = [...Array.from({ length: 45 }, (_, i) => 48 - i), a, b, c];
          let index = 0;
          const labels = createBallLabels(() => choices[index++]);
          expect(index).toBe(48);
          expect(labels.slice(4)).toEqual(sortedLabels.slice(4));
          modelLabels.push(labels);
        }
      }
    }
    expect(new Set(modelLabels.map(labels => labels.slice(0, 4).join(","))).size).toBe(24);

    // For each of the 4! fixed physical orders, all 4! ordered label outcomes
    // occur once; any ordered pair occurs 2! times. IDs 4,5,6 fill the draw.
    for (const order of permutations([0, 1, 2, 3])) {
      const fullCounts = new Map<string, number>();
      const pairCounts = new Map<string, number>();
      for (const labels of modelLabels) {
        const { main } = drawFromPhysicalIds([...order, 4, 5, 6], labels);
        const full = main.slice(0, 4).join(",");
        const pair = main.slice(0, 2).join(",");
        fullCounts.set(full, (fullCounts.get(full) ?? 0) + 1);
        pairCounts.set(pair, (pairCounts.get(pair) ?? 0) + 1);
      }
      expect(fullCounts.size).toBe(24);
      expect([...fullCounts.values()].every(count => count === 1)).toBe(true);
      expect(pairCounts.size).toBe(12);
      expect([...pairCounts.values()].every(count => count === 2)).toBe(true);
    }
  });
});
