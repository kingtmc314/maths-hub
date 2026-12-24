import Decimal from "decimal.js";
import { D, round15 } from "./numeric";
import { CalcError, type Scalar, complex, real } from "./types";

function snapTiny(x: Decimal): Decimal {
  if (!x.isFinite()) return x;
  if (x.abs().lt("1e-13")) return D(0);
  return round15(x);
}

function makeComplex(re: Decimal, im: Decimal): Scalar {
  const r = round15(re);
  const i = round15(im);
  if (i.isZero()) return real(r.isZero() ? D(0) : r);
  return complex(r.isZero() ? D(0) : r, i);
}

export function cAdd(a: Scalar, b: Scalar): Scalar {
  if (a.kind === "real" && b.kind === "real")
    return real(round15(a.value.plus(b.value)));
  const x = a.kind === "complex" ? a : { re: a.value, im: D(0) };
  const y = b.kind === "complex" ? b : { re: b.value, im: D(0) };
  return makeComplex(x.re.plus(y.re), x.im.plus(y.im));
}

export function cSub(a: Scalar, b: Scalar): Scalar {
  if (a.kind === "real" && b.kind === "real")
    return real(round15(a.value.minus(b.value)));
  const x = a.kind === "complex" ? a : { re: a.value, im: D(0) };
  const y = b.kind === "complex" ? b : { re: b.value, im: D(0) };
  return makeComplex(x.re.minus(y.re), x.im.minus(y.im));
}

export function cMul(a: Scalar, b: Scalar): Scalar {
  if (a.kind === "real" && b.kind === "real")
    return real(round15(a.value.mul(b.value)));
  const x = a.kind === "complex" ? a : { re: a.value, im: D(0) };
  const y = b.kind === "complex" ? b : { re: b.value, im: D(0) };
  return makeComplex(
    x.re.mul(y.re).minus(x.im.mul(y.im)),
    x.re.mul(y.im).plus(x.im.mul(y.re))
  );
}

export function cDiv(a: Scalar, b: Scalar): Scalar {
  if (a.kind === "real" && b.kind === "real") {
    if (b.value.isZero()) throw new CalcError("Math ERROR");
    return real(round15(a.value.div(b.value)));
  }
  const x = a.kind === "complex" ? a : { re: a.value, im: D(0) };
  const y = b.kind === "complex" ? b : { re: b.value, im: D(0) };
  const denom = y.re.mul(y.re).plus(y.im.mul(y.im));
  if (denom.isZero()) throw new CalcError("Math ERROR");
  return makeComplex(
    x.re.mul(y.re).plus(x.im.mul(y.im)).div(denom),
    x.im.mul(y.re).minus(x.re.mul(y.im)).div(denom)
  );
}

export function cAbs(a: Scalar): Decimal {
  if (a.kind === "real") return a.value.abs();
  return a.re.mul(a.re).plus(a.im.mul(a.im)).sqrt();
}

export function cArg(a: Scalar): Decimal {
  if (a.kind === "real") return a.value.isNegative() ? D(Math.PI) : D(0);
  return D(Math.atan2(a.im.toNumber(), a.re.toNumber()));
}

export function cConj(a: Scalar): Scalar {
  if (a.kind === "real") return a;
  return makeComplex(a.re, a.im.neg());
}

export function cPow(a: Scalar, b: Scalar): Scalar {
  const zero =
    a.kind === "real" ? a.value.isZero() : a.re.isZero() && a.im.isZero();
  if (zero && (b.kind !== "real" || b.value.lte(0)))
    throw new CalcError("Math ERROR");
  if (b.kind === "real" && b.value.isInteger() && b.value.abs().lte(1000)) {
    const n = b.value.toNumber();
    if (n === 0) return real(1);
    let base: Scalar = a;
    let exp = Math.abs(n);
    let result: Scalar = real(1);
    while (exp > 0) {
      if (exp & 1) result = cMul(result, base);
      exp >>= 1;
      if (exp > 0) base = cMul(base, base);
    }
    if (n < 0) return cDiv(real(1), result);
    return result;
  }
  if (a.kind === "real" && b.kind === "real") {
    const av = a.value.toNumber();
    const bv = b.value.toNumber();
    if (av < 0) {
      if (Number.isInteger(bv)) return real(round15(D(Math.pow(av, bv))));
      // Negative base with fractional exponent -> complex principal value.
      const r = Math.pow(-av, bv);
      const theta = Math.PI * bv;
      return makeComplex(
        snapTiny(D(r * Math.cos(theta))),
        snapTiny(D(r * Math.sin(theta)))
      );
    }
    return real(round15(a.value.pow(b.value)));
  }
  const x = a.kind === "complex" ? a : { re: a.value, im: D(0) };
  const r = Math.hypot(x.re.toNumber(), x.im.toNumber());
  const theta = Math.atan2(x.im.toNumber(), x.re.toNumber());
  if (b.kind === "complex") {
    const c = b.re.toNumber();
    const d = b.im.toNumber();
    const lnR = Math.log(r);
    const mag = Math.exp(c * lnR - d * theta);
    const ang = d * lnR + c * theta;
    return makeComplex(
      snapTiny(D(mag * Math.cos(ang))),
      snapTiny(D(mag * Math.sin(ang)))
    );
  }
  const p = b.value.toNumber();
  if (r === 0) return real(0);
  const mag = Math.pow(r, p);
  const ang = theta * p;
  return makeComplex(
    snapTiny(D(mag * Math.cos(ang))),
    snapTiny(D(mag * Math.sin(ang)))
  );
}

export function polar(r: Decimal, theta: Decimal): Scalar {
  const x = snapTiny(r.mul(D(Math.cos(theta.toNumber()))));
  const y = snapTiny(r.mul(D(Math.sin(theta.toNumber()))));
  return makeComplex(x, y);
}
