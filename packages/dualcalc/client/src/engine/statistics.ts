import Decimal from "decimal.js";
import { D } from "./numeric";
import { CalcError, real, type RegressionType, type Scalar, type StatsValues } from "./types";

export interface StatRow { x: Decimal; y?: Decimal; freq: number }

/** Raw sums remain available even when a fitted model is undefined. */
export function computeStatistics(data: StatRow[], regression?: RegressionType): StatsValues | null {
  if (!data.length) return null;
  const n = data.reduce((sum, p) => sum + p.freq, 0);
  if (!Number.isFinite(n) || n <= 0) return null;
  const sum = (f: (p: StatRow) => Decimal) => data.reduce((v, p) => v.plus(f(p).mul(p.freq)), D(0));
  const x0 = data[0].x;
  const meanX = x0.plus(sum(p => p.x.minus(x0)).div(n));
  const m2x = sum(p => p.x.minus(meanX).pow(2));
  const ys = data.filter(p => p.y !== undefined);
  const y0 = ys[0]?.y ?? D(0);
  const meanY = y0.plus(sum(p => (p.y ?? D(0)).minus(y0)).div(n));
  const m2y = sum(p => (p.y ?? D(0)).minus(meanY).pow(2));
  const stats: StatsValues = {
    n, sumX: sum(p => p.x), sumX2: sum(p => p.x.pow(2)),
    sumX3: sum(p => p.x.pow(3)), sumX4: sum(p => p.x.pow(4)),
    meanX, sx: n > 1 ? m2x.div(n - 1).sqrt() : D(NaN), sigmaX: m2x.div(n).sqrt(),
    minX: Decimal.min(...data.map(p => p.x)), maxX: Decimal.max(...data.map(p => p.x)),
  };
  if (!regression) return stats;
  Object.assign(stats, {
    sumY: sum(p => p.y ?? D(0)), sumY2: sum(p => (p.y ?? D(0)).pow(2)),
    sumXY: sum(p => p.x.mul(p.y ?? 0)), sumX2Y: sum(p => p.x.pow(2).mul(p.y ?? 0)),
    meanY, sy: n > 1 ? m2y.div(n - 1).sqrt() : D(NaN), sigmaY: m2y.div(n).sqrt(),
    minY: ys.length ? Decimal.min(...ys.map(p => p.y!)) : undefined,
    maxY: ys.length ? Decimal.max(...ys.map(p => p.y!)) : undefined,
  });
  if (ys.length !== data.length || n <= 1) return stats;
  try {
    if (regression === "QUAD") {
      if (new Set(data.map(p => p.x.toString())).size < 3) return stats;
      // Centre x before solving; avoid raw high-power determinant cancellation.
      const zsum = (power: number) => sum(p => p.x.minus(meanX).pow(power));
      const rhs = (power: number) => sum(p => p.x.minus(meanX).pow(power).mul(p.y!));
      const matrix = [
        [D(n), zsum(1), zsum(2), rhs(0)],
        [zsum(1), zsum(2), zsum(3), rhs(1)],
        [zsum(2), zsum(3), zsum(4), rhs(2)],
      ];
      for (let col = 0; col < 3; col++) {
        let pivot = col;
        for (let row = col + 1; row < 3; row++) if (matrix[row][col].abs().gt(matrix[pivot][col].abs())) pivot = row;
        if (matrix[pivot][col].isZero()) return stats;
        [matrix[pivot], matrix[col]] = [matrix[col], matrix[pivot]];
        const divisor = matrix[col][col];
        matrix[col] = matrix[col].map(v => v.div(divisor));
        for (let row = 0; row < 3; row++) {
          if (row === col) continue;
          const scale = matrix[row][col];
          matrix[row] = matrix[row].map((v, j) => v.minus(scale.mul(matrix[col][j])));
        }
      }
      const [a0, b0, c] = matrix.map(row => row[3]);
      stats.c = c;
      stats.b = b0.minus(c.mul(2).mul(meanX));
      stats.a = a0.minus(b0.mul(meanX)).plus(c.mul(meanX.pow(2)));
      return stats;
    }
    const pairs = data.map(p => {
      let x = p.x, y = p.y!;
      if (regression === "LOG" || regression === "PWR") { if (x.lte(0)) throw new CalcError("Math ERROR"); x = x.ln(); }
      if (regression === "INV") { if (x.isZero()) throw new CalcError("Math ERROR"); x = D(1).div(x); }
      if (["EXP", "PWR", "ABEXP"].includes(regression)) { if (y.lte(0)) throw new CalcError("Math ERROR"); y = y.ln(); }
      return { x, y, freq: p.freq };
    });
    const psum = (f: (p: typeof pairs[number]) => Decimal) => pairs.reduce((v,p) => v.plus(f(p).mul(p.freq)), D(0));
    const mx = pairs[0].x.plus(psum(p => p.x.minus(pairs[0].x)).div(n));
    const my = pairs[0].y.plus(psum(p => p.y.minus(pairs[0].y)).div(n));
    const sxx = psum(p => p.x.minus(mx).pow(2));
    const syy = psum(p => p.y.minus(my).pow(2));
    const sxy = psum(p => p.x.minus(mx).mul(p.y.minus(my)));
    if (sxx.isZero() || !sxx.isFinite()) return stats;
    const b = sxy.div(sxx), a = my.minus(b.mul(mx));
    stats.a = ["EXP", "PWR", "ABEXP"].includes(regression) ? a.exp() : a;
    stats.b = regression === "ABEXP" ? b.exp() : b;
    stats.r = syy.isZero() ? undefined : sxy.div(sxx.mul(syy).sqrt());
  } catch { /* Undefined fit must not suppress legal n, sums or raw moments. */ }
  return stats;
}

export function predictStatistics(stats: StatsValues | null, type: RegressionType, name: string, input: Decimal): Scalar {
  if (!stats?.a || !stats.b) throw new CalcError("Math ERROR");
  const a = stats.a, b = stats.b;
  let result: Decimal;
  if (name === "yHat") {
    if (type === "QUAD") { if (!stats.c) throw new CalcError("Math ERROR"); result = a.plus(b.mul(input)).plus(stats.c.mul(input.pow(2))); }
    else if (type === "LOG") { if (input.lte(0)) throw new CalcError("Math ERROR"); result = a.plus(b.mul(input.ln())); }
    else if (type === "EXP") result = a.mul(b.mul(input).exp());
    else if (type === "ABEXP") result = a.mul(b.pow(input));
    else if (type === "PWR") { if (input.lte(0)) throw new CalcError("Math ERROR"); result = a.mul(input.pow(b)); }
    else if (type === "INV") { if (input.isZero()) throw new CalcError("Math ERROR"); result = a.plus(b.div(input)); }
    else result = a.plus(b.mul(input));
  } else {
    if (type === "QUAD") {
      const c = stats.c;
      if (!c || c.isZero()) throw new CalcError("Math ERROR");
      const disc = b.pow(2).minus(c.mul(4).mul(a.minus(input)));
      if (disc.lt(0)) throw new CalcError("Math ERROR");
      const radical = name === "xHat2" ? disc.sqrt().neg() : disc.sqrt();
      result = b.neg().plus(radical).div(c.mul(2));
    } else if (type === "LOG") { if (b.isZero()) throw new CalcError("Math ERROR"); result = input.minus(a).div(b).exp(); }
    else if (["EXP", "ABEXP", "PWR"].includes(type)) {
      if (a.lte(0) || input.lte(0) || b.isZero() || (type === "ABEXP" && (b.lte(0) || b.eq(1)))) throw new CalcError("Math ERROR");
      result = type === "PWR" ? input.div(a).pow(D(1).div(b)) : input.div(a).ln().div(type === "ABEXP" ? b.ln() : b);
    } else if (type === "INV") { if (input.eq(a)) throw new CalcError("Math ERROR"); result = b.div(input.minus(a)); }
    else { if (b.isZero()) throw new CalcError("Math ERROR"); result = input.minus(a).div(b); }
  }
  if (!result.isFinite() || result.abs().gte("1e100")) throw new CalcError("Math ERROR");
  return real(result);
}
