import { coeffLatex, decimalToFraction, fmt, gcd, numberLatex } from '../../lib/format.js';
import { angleLatex, piFractionLatex } from '../../lib/exact.js';

export const ASYMPTOTIC_BASES = new Set(['tan', 'sec', 'csc', 'cot']);
export const PI_PERIOD_BASES = new Set(['tan', 'cot']);

export function isAsymptotic(base) {
  return ASYMPTOTIC_BASES.has(base);
}

export function isBounded(base) {
  return base === 'sin' || base === 'cos';
}

export function hasTurningExtrema(base) {
  return base === 'sec' || base === 'csc';
}

/** Exact period as a multiple of π when |B| is rational. */
export function periodParts(B, base) {
  const absB = Math.abs(B);
  if (!Number.isFinite(absB) || absB < 1e-9) return null;
  const f = decimalToFraction(absB, 100);
  if (!f || f.p === 0) return null;
  const num = (PI_PERIOD_BASES.has(base) ? 1 : 2) * f.q;
  const den = f.p;
  const g = gcd(num, den);
  return { p: num / g, q: den / g };
}

export function periodLatex(B, base) {
  const absB = Math.abs(B);
  if (!Number.isFinite(absB) || absB < 1e-9) return '\\infty';
  const parts = periodParts(absB, base);
  if (parts) return piFractionLatex(parts.p, parts.q);
  const top = PI_PERIOD_BASES.has(base) ? '\\pi' : '2\\pi';
  return `\\frac{${top}}{${fmt(absB, 3)}}`;
}

export function periodValue(B, base) {
  const absB = Math.abs(B);
  if (!Number.isFinite(absB) || absB < 1e-9) return Infinity;
  return (PI_PERIOD_BASES.has(base) ? Math.PI : Math.PI * 2) / absB;
}

/** Safe LaTeX formatting for arbitrary phase shift C (never returns null/NaN). */
export function phaseLatex(C, maxDen = 24) {
  return angleLatex(C, maxDen);
}

/** Single asymptote position for index k. */
export function asymptoteValue(k, C, B, base = 'tan') {
  if (!Number.isFinite(B) || Math.abs(B) < 1e-9) return NaN;
  const offset = base === 'csc' || base === 'cot' ? k * Math.PI : Math.PI / 2 + k * Math.PI;
  return C + offset / B;
}

/** Safe LaTeX for asymptote x value (exact fraction of π when possible, else clean decimal). */
export function asymptoteLatex(k, C, B, base = 'tan') {
  const x = asymptoteValue(k, C, B, base);
  if (!Number.isFinite(x)) return '\\text{—}';
  // Try exact rational computation in multiples of π first
  const cf = decimalToFraction(C / Math.PI, 48);
  const bf = decimalToFraction(B, 100);
  if (cf && bf && bf.p !== 0) {
    const isZeroOffset = base === 'csc' || base === 'cot';
    let num;
    let den;
    if (isZeroOffset) {
      // C/π + k / (bp/bq) = cp/cq + (k * bq) / bp
      num = cf.p * bf.p + k * bf.q * cf.q;
      den = cf.q * bf.p;
    } else {
      // cp/cq + (2k + 1) * bq / (2 * bp)
      num = cf.p * 2 * bf.p + (2 * k + 1) * bf.q * cf.q;
      den = cf.q * 2 * bf.p;
    }
    if (den < 0) {
      num = -num;
      den = -den;
    }
    const g = gcd(Math.abs(num), den);
    return piFractionLatex(num / g, den / g);
  }
  return angleLatex(x, 48);
}

/**
 * Dynamically compute ALL vertical asymptotes of tan, sec, csc, cot
 * inside [xMin, xMax] for any non-zero B (positive or negative) and any C.
 */
export function getAsymptotes(base, B, C, xMin = -Math.PI * 2, xMax = Math.PI * 2) {
  if (!ASYMPTOTIC_BASES.has(base)) return [];
  if (!Number.isFinite(B) || Math.abs(B) < 1e-9) return [];

  const u1 = B * (xMin - C);
  const u2 = B * (xMax - C);
  const uLo = Math.min(u1, u2);
  const uHi = Math.max(u1, u2);

  const isZeroOffset = base === 'csc' || base === 'cot';
  const kMin = isZeroOffset
    ? Math.ceil(uLo / Math.PI - 1e-9)
    : Math.ceil(uLo / Math.PI - 0.5 - 1e-9);
  const kMax = isZeroOffset
    ? Math.floor(uHi / Math.PI + 1e-9)
    : Math.floor(uHi / Math.PI - 0.5 + 1e-9);

  // Safety cap against absurd inputs (still supports very large |B|)
  if (kMax - kMin > 400) {
    const mid = Math.round((kMin + kMax) / 2);
    return getAsymptotesRange(base, B, C, mid - 200, mid + 200, xMin, xMax);
  }
  return getAsymptotesRange(base, B, C, kMin, kMax, xMin, xMax);
}

function getAsymptotesRange(base, B, C, kMin, kMax, xMin, xMax) {
  const list = [];
  for (let k = kMin; k <= kMax; k += 1) {
    const x = asymptoteValue(k, C, B, base);
    if (Number.isFinite(x) && x >= xMin - 1e-9 && x <= xMax + 1e-9) {
      list.push({
        k,
        x,
        latex: asymptoteLatex(k, C, B, base),
      });
    }
  }
  list.sort((a, b) => a.x - b.x);
  return list;
}

export function formulaLatex(base, A, B, C, D) {
  const dVal = Number.isFinite(D) ? D : 0;
  // Handle A = 0 gracefully: flat constant line y = D
  if (!Number.isFinite(A) || Math.abs(A) < 1e-9) {
    return `y = ${numberLatex(dVal)}`;
  }

  const a = coeffLatex(A);
  const d = Math.abs(dVal) < 1e-9 ? '' : `${dVal > 0 ? '+' : '-'}${numberLatex(Math.abs(dVal))}`;

  if (!Number.isFinite(B) || Math.abs(B) < 1e-9) {
    return `y = ${a}\\${base}(0)${d}`;
  }

  let bStr;
  if (Math.abs(B - 1) < 1e-9) bStr = '';
  else if (Math.abs(B + 1) < 1e-9) bStr = '-';
  else bStr = numberLatex(B);

  const hasC = Number.isFinite(C) && Math.abs(C) >= 1e-9;
  let inner;
  if (hasC) {
    const absCTex = phaseLatex(Math.abs(C), 24);
    const shiftExpr = `x ${C > 0 ? '-' : '+'} ${absCTex}`;
    inner = bStr ? `${bStr}\\left(${shiftExpr}\\right)` : shiftExpr;
  } else {
    inner = `${bStr}x`;
  }

  return `y = ${a}\\${base}\\left(${inner}\\right)${d}`;
}

export function baseFn(base) {
  switch (base) {
    case 'cos':
      return (x) => Math.cos(x);
    case 'tan':
      return (x) => {
        const c = Math.cos(x);
        return Math.abs(c) < 1e-12 ? NaN : Math.sin(x) / c;
      };
    case 'sec':
      return (x) => {
        const c = Math.cos(x);
        return Math.abs(c) < 1e-12 ? NaN : 1 / c;
      };
    case 'csc':
      return (x) => {
        const s = Math.sin(x);
        return Math.abs(s) < 1e-12 ? NaN : 1 / s;
      };
    case 'cot':
      return (x) => {
        const s = Math.sin(x);
        return Math.abs(s) < 1e-12 ? NaN : Math.cos(x) / s;
      };
    default:
      return (x) => Math.sin(x);
  }
}
