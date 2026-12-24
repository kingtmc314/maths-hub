import nerdamer from 'nerdamer/all.js';
import { evaluate, parse, compile } from 'mathjs';

function gcd(a, b) {
  a = Math.abs(Math.round(a));
  b = Math.abs(Math.round(b));
  while (b) [a, b] = [b, a % b];
  return a || 1;
}

/**
 * Safely run a Nerdamer operation without allowing internal errors or
 * block('PARSE2NUMBER') leaks to poison Nerdamer's global symbolic state.
 */
export function safeNerdamer(fn) {
  const core = typeof nerdamer.getCore === 'function' ? nerdamer.getCore() : null;
  const s = core?.Settings;
  const prevPi = s?.make_pi_conversions;
  const prevObj = s?.SOLUTIONS_AS_OBJECT;
  if (s) s.PARSE2NUMBER = false;
  try {
    return fn(nerdamer);
  } finally {
    if (s) {
      s.PARSE2NUMBER = false;
      if (prevPi !== undefined) s.make_pi_conversions = prevPi;
      if (prevObj !== undefined) s.SOLUTIONS_AS_OBJECT = prevObj;
    }
    try { nerdamer.flush?.(); } catch {}
  }
}

export function normalize(s) {
  let out = String(s || '').trim()
    .replace(/−|–|—/g, '-')
    .replace(/×|·|⋅/g, '*')
    .replace(/÷/g, '/')
    .replace(/π/g, 'pi')
    .replace(/²/g, '^2')
    .replace(/³/g, '^3')
    .replace(/⁴/g, '^4')
    .replace(/\barcsin\b/gi, 'asin')
    .replace(/\barccos\b/gi, 'acos')
    .replace(/\barctan\b/gi, 'atan')
    .replace(/\bln\s*\(/g, 'log(');
  // Safe implicit multiplication (preserving log10, log2)
  out = out
    .replace(/\blog10\b/g, '__LOG10__')
    .replace(/\blog2\b/g, '__LOG2__')
    .replace(/(\d)([a-zA-Z(])/g, '$1*$2')
    .replace(/(\))(\d|[a-zA-Z(])/g, '$1*$2')
    .replace(/__LOG10__/g, 'log10')
    .replace(/__LOG2__/g, 'log2');
  return out;
}

function realPow(base, p, q) {
  if (!Number.isFinite(base)) return NaN;
  if (base === 0) return p > 0 ? 0 : NaN;
  if (q % 2 === 1) {
    const r = Math.sign(base) * Math.pow(Math.abs(base), 1 / q);
    const v = Math.pow(r, p);
    return Number.isFinite(v) ? v : NaN;
  }
  if (base < 0) return NaN;
  const v = Math.pow(base, p / q);
  return Number.isFinite(v) ? v : NaN;
}

function stripParen(n) {
  return n && n.isParenthesisNode ? stripParen(n.content) : n;
}

function extractRationalExp(node) {
  const n = stripParen(node);
  if (!n) return null;
  if (n.isOperatorNode && n.op === '-' && n.args.length === 1) {
    const inner = extractRationalExp(n.args[0]);
    return inner ? { p: -inner.p, q: inner.q } : null;
  }
  if (n.isOperatorNode && n.op === '/') {
    const a = stripParen(n.args[0]), b = stripParen(n.args[1]);
    let p = null, q = null;
    if (a.isConstantNode && Number.isInteger(Number(a.value))) p = Number(a.value);
    else if (a.isOperatorNode && a.op === '-' && a.args.length === 1 && stripParen(a.args[0]).isConstantNode) {
      p = -Number(stripParen(a.args[0]).value);
    }
    if (b.isConstantNode && Number.isInteger(Number(b.value))) q = Number(b.value);
    if (p !== null && q !== null && q > 1) {
      const g = gcd(p, q);
      return { p: p / g, q: q / g };
    }
  }
  return null;
}

function compileReal(exprStr) {
  const ast = parse(normalize(exprStr));
  const transformed = ast.transform((nd) => {
    if (nd.isOperatorNode && nd.op === '^') {
      const frac = extractRationalExp(nd.args[1]);
      if (frac && frac.q % 2 === 1) {
        return parse(`__rpow(${nd.args[0].toString()}, ${frac.p}, ${frac.q})`);
      }
    }
    if (nd.isFunctionNode && nd.fn.name === 'cbrt') {
      return parse(`__cbrt(${nd.args[0].toString()})`);
    }
    return nd;
  });
  return transformed.compile();
}

export function cn(s) {
  try {
    const code = compileReal(String(s));
    const v = code.evaluate({
      __rpow: realPow,
      __cbrt: (x) => (typeof x === 'number' && Number.isFinite(x) ? Math.cbrt(x) : NaN),
    });
    return typeof v === 'number' && Number.isFinite(v) ? v : NaN;
  } catch {
    try {
      const v = evaluate(normalize(String(s)));
      return typeof v === 'number' && Number.isFinite(v) ? v : NaN;
    } catch {
      return NaN;
    }
  }
}

const compiled = new Map();
export function ln(s, v, variable = 'x') {
  try {
    if (!compiled.has(s)) {
      if (compiled.size > 300) compiled.clear();
      compiled.set(s, compileReal(s));
    }
    const a = compiled.get(s).evaluate({
      [variable]: v,
      __rpow: realPow,
      __cbrt: (x) => (typeof x === 'number' && Number.isFinite(x) ? Math.cbrt(x) : NaN),
    });
    return typeof a === 'number' && Number.isFinite(a) ? a : NaN;
  } catch {
    return NaN;
  }
}

export function cleanLatex(tex) {
  if (!tex) return '';
  let out = String(tex)
    .replace(/\\cdot\s*erf\b/gi, '\\operatorname{erf}')
    .replace(/\\mathrm\{erf\}/gi, '\\operatorname{erf}')
    .replace(/(^|[^a-zA-Z{])erf\b/g, '$1\\operatorname{erf}')
    .replace(/\\mathrm\{log\}/g, '\\ln')
    .replace(/\\log\b/g, '\\ln')
    .replace(/\\sqrt\{1\}/g, '1')
    .replace(/\\operatorname\{erf\}\s*\\left\(\s*0\s*\\right\)/g, '0')
    .replace(/\\operatorname\{erf\}\s*\(\s*0\s*\)/g, '0')
    .replace(/\\tan\s*\\left\(\s*0\s*\\right\)/g, '0')
    .replace(/\\ln\s*\\left\(\s*1\s*\\right\)/g, '0')
    .replace(/\\ln\s*\\left\(\s*e\s*\\right\)/g, '1')
    .replace(/\\cdot\s*(\\pi|\\sqrt|\\ln|\\operatorname|\\sin|\\cos|\\tan|\\arcsin|\\arccos|\\arctan|\\left\()/g, ' $1')
    .replace(/(\d)\s*\\cdot\s*([a-zA-Z])/g, '$1$2')
    .replace(/\\left\(\s*([0-9]+|[a-zA-Z])\s*\\right\)/g, ' $1')
    .replace(/\\ln\s+([0-9]+|[a-zA-Z])\b/g, '\\ln $1')
    .replace(/\\frac\{-([^{}+-]+)\}\{([^{}]+)\}/g, '-\\frac{$1}{$2}')
    .replace(/\+\s*-/g, '- ')
    .replace(/-\s*-/g, '+ ')
    .replace(/\s{2,}/g, ' ')
    .trim();
  return out;
}

export function toTex(s) {
  try {
    const raw = parse(normalize(s)).toTex({ parenthesis: 'auto' });
    return cleanLatex(raw);
  } catch {
    return cleanLatex(String(s));
  }
}

function rationalize(t) {
  let e = String(t);
  e = e.replace(/(-?\d+)\*sqrt\((\d+)\)\^\(-1\)/g, (_, n, i) => {
    const o = parseInt(n, 10), u = parseInt(i, 10);
    const f = gcd(Math.abs(o), u);
    const c = o / f, l = u / f;
    return l === 1 ? `${c}*sqrt(${u})` : `(${c}/${l})*sqrt(${u})`;
  });
  e = e.replace(/\bsqrt\((\d+)\)\^\(-1\)/g, (_, n) => {
    const i = parseInt(n, 10);
    return `sqrt(${i})/${i}`;
  });
  return e;
}

function expandExactLogs(expr) {
  let e = String(expr);
  // log(p/q) -> (log(p) - log(q)) so log(1/2) -> (-log(2)), log(3/2) -> (log(3)-log(2))
  e = e.replace(/\blog\(\s*(\d+)\s*\/\s*(\d+)\s*\)/g, (_, pStr, qStr) => {
    const p = parseInt(pStr, 10), q = parseInt(qStr, 10);
    const g = gcd(p, q);
    const pn = p / g, qn = q / g;
    if (pn === 1 && qn === 1) return '(0)';
    if (pn === 1) return `(-log(${qn}))`;
    if (qn === 1) return `(log(${pn}))`;
    return `(log(${pn})-log(${qn}))`;
  });
  // log(abs(p/q)) -> log(p/q)
  e = e.replace(/\blog\(\s*abs\(\s*(-?\d+)\s*\/\s*(\d+)\s*\)\s*\)/g, (_, pStr, qStr) => {
    const p = Math.abs(parseInt(pStr, 10)), q = parseInt(qStr, 10);
    const g = gcd(p, q);
    const pn = p / g, qn = q / g;
    if (pn === 1 && qn === 1) return '(0)';
    if (pn === 1) return `(-log(${qn}))`;
    if (qn === 1) return `(log(${pn}))`;
    return `(log(${pn})-log(${qn}))`;
  });
  // log(abs(n)) -> log(n) for positive integer/simple constant
  e = e.replace(/\blog\(\s*abs\(\s*(-?\d+)\s*\)\s*\)/g, (_, n) => `log(${Math.abs(parseInt(n, 10))})`);
  e = e.replace(/\babs\(\s*(-?\d+)\s*\)/g, (_, n) => `(${Math.abs(parseInt(n, 10))})`);
  // Perfect powers inside log: log(4) -> 2*log(2), log(8) -> 3*log(2), log(9) -> 2*log(3), log(16) -> 4*log(2), log(27) -> 3*log(3)
  const powLogs = { 4: '2*log(2)', 8: '3*log(2)', 9: '2*log(3)', 16: '4*log(2)', 25: '2*log(5)', 27: '3*log(3)', 32: '5*log(2)', 64: '6*log(2)', 81: '4*log(3)' };
  e = e.replace(/\blog\(\s*(\d+)\s*\)/g, (m, nStr) => {
    const n = parseInt(nStr, 10);
    if (n === 1) return '(0)';
    return powLogs[n] ? `(${powLogs[n]})` : m;
  });
  return e;
}

function simplifyExactPowers(expr) {
  let e = String(expr);
  // Simplify e^(log(u)) -> (u) and exp(log(u)) -> (u)
  e = e.replace(/\be\^\(?\s*log\(([^()]+)\)\s*\)?/g, '($1)');
  e = e.replace(/\bexp\(\s*log\(([^()]+)\)\s*\)/g, '($1)');
  // Strip redundant abs(...) when inner constant expression is strictly positive
  e = e.replace(/\babs\(([^()]+(?:\([^()]+\)[^()]*)*)\)/g, (m, inner) => {
    const val = cn(inner);
    if (Number.isFinite(val)) return val >= 0 ? `(${inner})` : `(-(${inner}))`;
    return m;
  });
  // Simplify cos(asin(u)) -> sqrt(1 - u^2), sin(acos(u)) -> sqrt(1 - u^2)
  e = e.replace(/\bcos\(\s*asin\(([^()]+)\)\s*\)/g, '(sqrt(1-($1)^2))');
  e = e.replace(/\bsin\(\s*acos\(([^()]+)\)\s*\)/g, '(sqrt(1-($1)^2))');
  e = e.replace(/\bsin\(\s*asin\(([^()]+)\)\s*\)/g, '($1)');
  e = e.replace(/\bcos\(\s*acos\(([^()]+)\)\s*\)/g, '($1)');
  // Evaluate integer perfect-root fractional powers including negative bases with odd denominator
  e = e.replace(/\((-?\d+)\)\^\(\s*(\d+)\s*\/\s*(\d+)\s*\)|\b(\d+)\^\(\s*(\d+)\s*\/\s*(\d+)\s*\)/g, (m, b1, p1, q1, b2, p2, q2) => {
    const base = parseInt(b1 ?? b2, 10), p = parseInt(p1 ?? p2, 10), q = parseInt(q1 ?? q2, 10);
    if (base === 0 && p > 0) return '(0)';
    if (base === 1) return '(1)';
    if (base < 0 && q % 2 === 1) {
      const root = Math.round(Math.pow(Math.abs(base), 1 / q));
      if (Math.pow(root, q) === Math.abs(base)) {
        const val = Math.pow(root, p) * (p % 2 === 0 ? 1 : -1);
        return `(${val})`;
      }
    } else if (base > 0) {
      const root = Math.round(Math.pow(base, 1 / q));
      if (Math.pow(root, q) === base) return `(${Math.pow(root, p)})`;
    }
    return m;
  });
  // Evaluate sqrt(perfectSquare)
  e = e.replace(/\bsqrt\(\s*(\d+)\s*\)/g, (m, nS) => {
    const n = parseInt(nS, 10);
    const r = Math.round(Math.sqrt(n));
    if (r * r === n) return `(${r})`;
    // Extract square factor e.g. sqrt(8) -> 2*sqrt(2), sqrt(12) -> 2*sqrt(3)
    let out = 1, rem = n;
    for (let d = 2; d * d <= rem; d++) {
      while (rem % (d * d) === 0) { out *= d; rem /= d * d; }
    }
    return out > 1 ? `(${out}*sqrt(${rem}))` : m;
  });
  return e;
}

function specialValues(t) {
  let e = simplifyExactPowers(expandExactLogs(String(t)));
  const repls = [
    [/\berf\(\s*0\s*\)/g, '(0)'],
    [/\btan\(\s*0\s*\)/g, '(0)'],
    [/\btan\(\s*pi\s*\/\s*4\s*\)/g, '(1)'],
    [/\btan\(\s*\(1\/4\)\*pi\s*\)/g, '(1)'],
    [/\bcos\(\s*0\s*\)/g, '(1)'],
    [/\bcos\(\(1\/6\)\*pi\)/g, '(sqrt(3)/2)'],
    [/\bcos\(pi\/6\)/g, '(sqrt(3)/2)'],
    [/\bcos\(\(1\/4\)\*pi\)/g, '(sqrt(2)/2)'],
    [/\bcos\(pi\/4\)/g, '(sqrt(2)/2)'],
    [/\bcos\(\(1\/3\)\*pi\)/g, '(1/2)'],
    [/\bcos\(pi\/3\)/g, '(1/2)'],
    [/\bcos\(\(1\/2\)\*pi\)/g, '(0)'],
    [/\bcos\(pi\/2\)/g, '(0)'],
    [/\bcos\(pi\)/g, '(-1)'],
    [/\bcos\(\(2\/3\)\*pi\)/g, '(-1/2)'],
    [/\bcos\(2\*pi\/3\)/g, '(-1/2)'],
    [/\bcos\(\(3\/4\)\*pi\)/g, '(-sqrt(2)/2)'],
    [/\bcos\(3\*pi\/4\)/g, '(-sqrt(2)/2)'],
    [/\bcos\(\(5\/6\)\*pi\)/g, '(-sqrt(3)/2)'],
    [/\bcos\(5\*pi\/6\)/g, '(-sqrt(3)/2)'],
    [/\bsin\(0\)/g, '(0)'],
    [/\bsin\(\(1\/6\)\*pi\)/g, '(1/2)'],
    [/\bsin\(pi\/6\)/g, '(1/2)'],
    [/\bsin\(\(1\/4\)\*pi\)/g, '(sqrt(2)/2)'],
    [/\bsin\(pi\/4\)/g, '(sqrt(2)/2)'],
    [/\bsin\(\(1\/3\)\*pi\)/g, '(sqrt(3)/2)'],
    [/\bsin\(pi\/3\)/g, '(sqrt(3)/2)'],
    [/\bsin\(\(1\/2\)\*pi\)/g, '(1)'],
    [/\bsin\(pi\/2\)/g, '(1)'],
    [/\bsin\(pi\)/g, '(0)'],
    [/\bsin\(\(2\/3\)\*pi\)/g, '(sqrt(3)/2)'],
    [/\bsin\(2\*pi\/3\)/g, '(sqrt(3)/2)'],
    [/\bsin\(\(3\/4\)\*pi\)/g, '(sqrt(2)/2)'],
    [/\bsin\(3\*pi\/4\)/g, '(sqrt(2)/2)'],
    [/\bsin\(\(5\/6\)\*pi\)/g, '(1/2)'],
    [/\bsin\(5\*pi\/6\)/g, '(1/2)'],
    [/\bsec\(0\)/g, '(1)'],
    [/\bsec\(\(1\/4\)\*pi\)/g, '(sqrt(2))'],
    [/\bsec\(pi\/4\)/g, '(sqrt(2))'],
    [/\bsec\(\(1\/3\)\*pi\)/g, '(2)'],
    [/\bsec\(pi\/3\)/g, '(2)'],
    [/\bsec\(\(1\/6\)\*pi\)/g, '(2*sqrt(3)/3)'],
    [/\bsec\(pi\/6\)/g, '(2*sqrt(3)/3)'],
    [/\bcsc\(\(1\/2\)\*pi\)/g, '(1)'],
    [/\bcsc\(pi\/2\)/g, '(1)'],
    [/\bcsc\(\(1\/6\)\*pi\)/g, '(2)'],
    [/\bcsc\(pi\/6\)/g, '(2)'],
    [/\basin\(0\)/g, '(0)'],
    [/\basin\(1\)/g, '(pi/2)'],
    [/\basin\(-1\)/g, '(-pi/2)'],
    [/\basin\(1\/2\)/g, '(pi/6)'],
    [/\basin\(-1\/2\)/g, '(-pi/6)'],
    [/\basin\(sqrt\(2\)\/2\)/g, '(pi/4)'],
    [/\basin\(-sqrt\(2\)\/2\)/g, '(-pi/4)'],
    [/\basin\(sqrt\(3\)\/2\)/g, '(pi/3)'],
    [/\basin\(-sqrt\(3\)\/2\)/g, '(-pi/3)'],
    [/\bacos\(0\)/g, '(pi/2)'],
    [/\bacos\(1\)/g, '(0)'],
    [/\bacos\(-1\)/g, '(pi)'],
    [/\bacos\(1\/2\)/g, '(pi/3)'],
    [/\bacos\(-1\/2\)/g, '(2*pi/3)'],
    [/\bacos\(sqrt\(2\)\/2\)/g, '(pi/4)'],
    [/\bacos\(sqrt\(3\)\/2\)/g, '(pi/6)'],
    [/\batan\(0\)/g, '(0)'],
    [/\batan\(1\)/g, '(pi/4)'],
    [/\batan\(-1\)/g, '(-pi/4)'],
    [/\batan\(sqrt\(3\)\)/g, '(pi/3)'],
    [/\batan\(-sqrt\(3\)\)/g, '(-pi/3)'],
    [/\batan\(1\/sqrt\(3\)\)/g, '(pi/6)'],
    [/\batan\(sqrt\(3\)\/3\)/g, '(pi/6)'],
    [/\blog\(1\)/g, '(0)'],
    [/\blog\(e\)/g, '(1)'],
    [/\blog\(sec\(0\)\)/g, '(0)'],
    [/\blog\(sqrt\((\d+)\)\)/g, (_, n) => `((1/2)*log(${n}))`],
  ];
  for (const [rx, rep] of repls) e = e.replace(rx, rep);
  e = expandExactLogs(e);
  e = simplifyExactPowers(e);
  return e;
}

/**
 * Guard against Nerdamer .simplify() collapsing transcendentals/radicals
 * into 9-digit decimal fractions. Return true whenever symbolic constants
 * or transcendental functions are present.
 */
function hasProtectedSymbolic(t) {
  return /\b(log|sqrt|cbrt|pi|e|asin|acos|atan|sin|cos|tan|sec|csc|cot|erf)\b/.test(t);
}

/**
 * Reduce simple rational fractions with common integer factor in numerator/denominator
 * e.g. (2*e - 2)/(4*e) -> (e - 1)/(2*e) without touching transcendental precision.
 */
function reduceCommonNumericFactor(expr) {
  try {
    // Shield transcendentals before calling nerdamer simplify/factor
    const tokens = [];
    const shielded = expr.replace(/\b(log\([^()]+\)|sqrt\([^()]+\)|asin\([^()]+\)|acos\([^()]+\)|atan\([^()]+\)|erf\([^()]+\)|pi|e)\b/g, (m) => {
      let idx = tokens.indexOf(m);
      if (idx < 0) { idx = tokens.length; tokens.push(m); }
      return `SYM${idx}X`;
    });
    const reduced = safeNerdamer((n) => n(shielded).expand().toString());
    // Restore tokens
    const restored = reduced.replace(/SYM(\d+)X/g, (_, idx) => tokens[Number(idx)]);
    // Check if expanded version has fewer ugly nested fractions or stays clean
    const origNum = cn(expr), newNum = cn(restored);
    if (Number.isFinite(origNum) && Number.isFinite(newNum) && Math.abs(origNum - newNum) < 1e-9) {
      return restored;
    }
    return expr;
  } catch {
    return expr;
  }
}

// ── ANALYTIC EXACT ANTIDERIVATIVE LAYER (RUNS BEFORE NERDAMER!) ──
// Handles Nerdamer's broken/missing cases:
//   - sqrt(A*x^2 + B*x + C), 1/sqrt(A*x^2 + B*x + C)
//   - (P*x + Q) / (A*x^2 + B*x + C) via completing the square
//   - x^m * (a*x + b)^(p/q), cbrt(a*x+b), (a*x+b)^(p/q)
//   - x * (a*x^2 + b)^(p/q)

function hasVar(node, v) {
  let yes = false;
  node.traverse((nd) => { if (nd.isSymbolNode && nd.name === v) yes = true; });
  return yes;
}

function polyCoeffs(node, v) {
  const n = stripParen(node);
  if (!hasVar(n, v)) {
    const val = cn(n.toString());
    return Number.isFinite(val) ? [val] : null;
  }
  if (n.isSymbolNode && n.name === v) return [0, 1];
  if (n.isOperatorNode) {
    if (n.args.length === 1 && n.op === '-') {
      const a = polyCoeffs(n.args[0], v);
      return a ? a.map((c) => -c) : null;
    }
    const a = polyCoeffs(n.args[0], v);
    if (!a) return null;
    if (n.op === '^') {
      const k = cn(n.args[1].toString());
      if (!Number.isInteger(k) || k < 0 || k > 6) return null;
      let res = [1];
      for (let i = 0; i < k; i++) res = mulP(res, a);
      return res;
    }
    const b = polyCoeffs(n.args[1], v);
    if (!b) return null;
    if (n.op === '+') return addP(a, b, 1);
    if (n.op === '-') return addP(a, b, -1);
    if (n.op === '*') return mulP(a, b);
    if (n.op === '/' && b.length === 1 && Math.abs(b[0]) > 1e-12) return a.map((c) => c / b[0]);
  }
  return null;
}

function addP(a, b, sgn) {
  const out = new Array(Math.max(a.length, b.length)).fill(0);
  for (let i = 0; i < out.length; i++) out[i] = (a[i] || 0) + sgn * (b[i] || 0);
  while (out.length > 1 && Math.abs(out[out.length - 1]) < 1e-12) out.pop();
  return out;
}
function mulP(a, b) {
  const out = new Array(a.length + b.length - 1).fill(0);
  for (let i = 0; i < a.length; i++) for (let j = 0; j < b.length; j++) out[i + j] += a[i] * b[j];
  while (out.length > 1 && Math.abs(out[out.length - 1]) < 1e-12) out.pop();
  return out;
}

function numToExactStr(x) {
  if (Math.abs(x) < 1e-12) return '0';
  const r = Math.round(x);
  if (Math.abs(x - r) < 1e-10) return String(r);
  for (let q = 2; q <= 48; q++) {
    const p = Math.round(x * q);
    if (Math.abs(x - p / q) < 1e-10) {
      const g = gcd(p, q);
      return `(${p / g}/${q / g})`;
    }
  }
  return String(x);
}

function sqrtExactStr(x) {
  if (x <= 0) return null;
  const r = Math.round(Math.sqrt(x));
  if (Math.abs(r * r - x) < 1e-10) return String(r);
  for (let q = 2; q <= 24; q++) {
    const p = Math.round(Math.sqrt(x) * q);
    if (Math.abs((p / q) ** 2 - x) < 1e-10) {
      const g = gcd(p, q);
      return `(${p / g}/${q / g})`;
    }
  }
  return `sqrt(${numToExactStr(x)})`;
}

function extractConstFactor(node, v) {
  const n = stripParen(node);
  if (n.isOperatorNode && n.op === '-' && n.args.length === 1) {
    const inner = extractConstFactor(n.args[0], v);
    return { c: `-(${inner.c})`, rest: inner.rest };
  }
  if (n.isOperatorNode && n.op === '*') {
    if (!hasVar(n.args[0], v)) {
      const inner = extractConstFactor(n.args[1], v);
      return { c: `(${n.args[0].toString()})*(${inner.c})`, rest: inner.rest };
    }
    if (!hasVar(n.args[1], v)) {
      const inner = extractConstFactor(n.args[0], v);
      return { c: `(${n.args[1].toString()})*(${inner.c})`, rest: inner.rest };
    }
  }
  if (n.isOperatorNode && n.op === '/' && !hasVar(n.args[1], v)) {
    const inner = extractConstFactor(n.args[0], v);
    return { c: `(${inner.c})/(${n.args[1].toString()})`, rest: inner.rest };
  }
  return { c: '1', rest: n };
}

function extractLinearPower(node, v) {
  const n = stripParen(node);
  if (n.isFunctionNode && (n.fn.name === 'sqrt' || n.fn.name === 'cbrt')) {
    const lin = polyCoeffs(n.args[0], v);
    if (lin && lin.length === 2 && Math.abs(lin[1]) > 1e-12) {
      return { a: lin[1], b: lin[0], p: 1, q: n.fn.name === 'sqrt' ? 2 : 3 };
    }
  }
  if (n.isOperatorNode && n.op === '^') {
    const lin = polyCoeffs(n.args[0], v);
    const frac = extractRationalExp(n.args[1]);
    if (lin && lin.length === 2 && Math.abs(lin[1]) > 1e-12 && frac) {
      return { a: lin[1], b: lin[0], p: frac.p, q: frac.q };
    }
  }
  return null;
}

function integrateLinearPowPoly(polyM, a, b, p, q, v) {
  // Integrate P(x) * (a*x + b)^(p/q) dx via u = a*x + b, x = (u - b)/a, dx = du/a
  // Convert P(x) to polynomial Q(u) = sum_k c_k u^k
  let qPoly = [0];
  let uMinusBPower = [1]; // ((u - b)/a)^k
  const stepPoly = [-b / a, 1 / a];
  for (let k = 0; k < polyM.length; k++) {
    if (Math.abs(polyM[k]) > 1e-12) {
      qPoly = addP(qPoly, uMinusBPower.map((c) => c * polyM[k]), 1);
    }
    uMinusBPower = mulP(uMinusBPower, stepPoly);
  }
  const uExpr = b === 0 ? `(${numToExactStr(a)}*${v})` : `(${numToExactStr(a)}*${v}+${numToExactStr(b)})`;
  const terms = [];
  for (let k = 0; k < qPoly.length; k++) {
    const ck = qPoly[k] / a; // includes dx = du/a
    if (Math.abs(ck) < 1e-12) continue;
    // Exponent is k + p/q = (k*q + p)/q; integral exponent is ((k+1)*q + p)/q
    const numExp = (k + 1) * q + p;
    if (numExp === 0) {
      terms.push(`(${numToExactStr(ck)})*log(abs(${uExpr}))`);
    } else {
      const g = gcd(Math.abs(numExp), q);
      const ne = numExp / g, de = q / g;
      const coeff = ck * (q / numExp);
      const powPart = de === 1 ? `(${uExpr})^(${ne})` : `(${uExpr})^(${ne}/${de})`;
      terms.push(`(${numToExactStr(coeff)})*${powPart}`);
    }
  }
  return terms.length ? terms.join('+') : '0';
}

function analyticTermAntiderivative(node, v) {
  const { c, rest } = extractConstFactor(node, v);
  const n = stripParen(rest);

  // Case 1: sqrt(A*x^2 + B*x + C)
  if (
    (n.isFunctionNode && n.fn.name === 'sqrt') ||
    (n.isOperatorNode && n.op === '^' && (() => { const f = extractRationalExp(n.args[1]); return f && f.p === 1 && f.q === 2; })())
  ) {
    const inner = n.isFunctionNode ? n.args[0] : n.args[0];
    const quad = polyCoeffs(inner, v);
    if (quad && quad.length === 3 && Math.abs(quad[2]) > 1e-12) {
      const [C, B, A] = quad;
      const shift = B / (2 * A);
      const uStr = Math.abs(shift) < 1e-12 ? v : `(${v}+${numToExactStr(shift)})`;
      if (A < 0) {
        const absA = -A;
        const R2 = (B * B - 4 * A * C) / (4 * A * A);
        if (R2 > 1e-12) {
          const RStr = sqrtExactStr(R2);
          const sA = sqrtExactStr(absA);
          const core = `(${sA})*((${uStr}/2)*sqrt((${numToExactStr(R2)})-(${uStr})^2)+((${numToExactStr(R2)})/2)*asin((${uStr})/(${RStr})))`;
          return `(${c})*(${core})`;
        }
      } else {
        const s = (C - (B * B) / (4 * A)) / A;
        if (Math.abs(s) > 1e-12) {
          const sA = sqrtExactStr(A);
          const rad = `sqrt((${uStr})^2+(${numToExactStr(s)}))`;
          const core = `(${sA})*((${uStr}/2)*${rad}+((${numToExactStr(s)})/2)*log(abs(${uStr}+${rad})))`;
          return `(${c})*(${core})`;
        }
      }
    }
  }

  // Case 2: 1 / sqrt(A*x^2 + B*x + C) or (A*x^2+B*x+C)^(-1/2)
  let recRadInner = null;
  if (n.isOperatorNode && n.op === '/' && !hasVar(n.args[0], v)) {
    const d = stripParen(n.args[1]);
    if (d.isFunctionNode && d.fn.name === 'sqrt') recRadInner = { scale: n.args[0].toString(), inner: d.args[0] };
  } else if (n.isOperatorNode && n.op === '^') {
    const f = extractRationalExp(n.args[1]);
    if (f && f.p === -1 && f.q === 2) recRadInner = { scale: '1', inner: n.args[0] };
  }
  if (recRadInner) {
    const quad = polyCoeffs(recRadInner.inner, v);
    if (quad && quad.length === 3 && Math.abs(quad[2]) > 1e-12) {
      const [C, B, A] = quad;
      const shift = B / (2 * A);
      const uStr = Math.abs(shift) < 1e-12 ? v : `(${v}+${numToExactStr(shift)})`;
      if (A < 0) {
        const R2 = (B * B - 4 * A * C) / (4 * A * A);
        if (R2 > 1e-12) {
          const RStr = sqrtExactStr(R2), sA = sqrtExactStr(-A);
          return `((${c})*(${recRadInner.scale})/(${sA}))*asin((${uStr})/(${RStr}))`;
        }
      } else {
        const s = (C - (B * B) / (4 * A)) / A;
        if (Math.abs(s) > 1e-12) {
          const sA = sqrtExactStr(A);
          return `((${c})*(${recRadInner.scale})/(${sA}))*log(abs(${uStr}+sqrt((${uStr})^2+(${numToExactStr(s)}))))`;
        }
      }
    }
  }

  // Case 3: (P*x + Q) / (A*x^2 + B*x + C) — completing the square!
  if (n.isOperatorNode && n.op === '/') {
    const numP = polyCoeffs(n.args[0], v);
    const denP = polyCoeffs(n.args[1], v);
    if (numP && numP.length <= 2 && denP && denP.length === 3 && Math.abs(denP[2]) > 1e-12) {
      const Q = numP[0] || 0, P = numP[1] || 0;
      const [C, B, A] = denP;
      const parts = [];
      let remQ = Q;
      if (Math.abs(P) > 1e-12) {
        parts.push(`(${numToExactStr(P / (2 * A))})*log(abs(${n.args[1].toString()}))`);
        remQ = Q - (P * B) / (2 * A);
      }
      if (Math.abs(remQ) > 1e-12) {
        const disc = B * B - 4 * A * C;
        const twoAxB = B === 0 ? `(${numToExactStr(2 * A)}*${v})` : `(${numToExactStr(2 * A)}*${v}+${numToExactStr(B)})`;
        if (disc < -1e-12) {
          const k = sqrtExactStr(-disc);
          parts.push(`(${numToExactStr(2 * remQ)}/(${k}))*atan((${twoAxB})/(${k}))`);
        } else if (Math.abs(disc) <= 1e-12) {
          parts.push(`(${numToExactStr(-2 * remQ)})/(${twoAxB})`);
        } else {
          const sD = sqrtExactStr(disc);
          parts.push(`(${numToExactStr(remQ)}/(${sD}))*log(abs((${twoAxB}-(${sD}))/(${twoAxB}+(${sD}))))`);
        }
      }
      if (parts.length) return `(${c})*(${parts.join('+')})`;
    }
  }

  // Case 4: Linear fractional power (a*x+b)^(p/q), cbrt(a*x+b), P(x)*(a*x+b)^(p/q), P(x)/(a*x+b)^(p/q)
  const lpDirect = extractLinearPower(n, v);
  if (lpDirect) {
    return `(${c})*(${integrateLinearPowPoly([1], lpDirect.a, lpDirect.b, lpDirect.p, lpDirect.q, v)})`;
  }
  if (n.isOperatorNode && (n.op === '*' || n.op === '/')) {
    const left = stripParen(n.args[0]), right = stripParen(n.args[1]);
    if (n.op === '*') {
      const lpR = extractLinearPower(right, v), pL = polyCoeffs(left, v);
      if (lpR && pL && pL.length <= 4) {
        return `(${c})*(${integrateLinearPowPoly(pL, lpR.a, lpR.b, lpR.p, lpR.q, v)})`;
      }
      const lpL = extractLinearPower(left, v), pR = polyCoeffs(right, v);
      if (lpL && pR && pR.length <= 4) {
        return `(${c})*(${integrateLinearPowPoly(pR, lpL.a, lpL.b, lpL.p, lpL.q, v)})`;
      }
      // Case 5: x * (A*x^2 + B)^(p/q)
      const tryQuadChain = (polyNode, radNode) => {
        const pp = polyCoeffs(polyNode, v);
        if (!pp || pp.length !== 2 || Math.abs(pp[0]) > 1e-12) return null;
        let inner = null, p = 1, q = 2;
        if (radNode.isFunctionNode && radNode.fn.name === 'sqrt') { inner = radNode.args[0]; p = 1; q = 2; }
        else if (radNode.isFunctionNode && radNode.fn.name === 'cbrt') { inner = radNode.args[0]; p = 1; q = 3; }
        else if (radNode.isOperatorNode && radNode.op === '^') {
          const f = extractRationalExp(radNode.args[1]);
          if (f) { inner = radNode.args[0]; p = f.p; q = f.q; }
        }
        if (!inner) return null;
        const qp = polyCoeffs(inner, v);
        if (qp && qp.length === 3 && Math.abs(qp[1]) < 1e-12 && Math.abs(qp[2]) > 1e-12) {
          const newP = p + q;
          if (newP === 0) return `(${numToExactStr(pp[1] / (2 * qp[2]))})*log(abs(${inner.toString()}))`;
          const g = gcd(Math.abs(newP), q);
          const coeff = (pp[1] / (2 * qp[2])) * (q / newP);
          return `(${numToExactStr(coeff)})*(${inner.toString()})^(${newP / g}/${q / g})`;
        }
        return null;
      };
      const qc = tryQuadChain(left, right) || tryQuadChain(right, left);
      if (qc) return `(${c})*(${qc})`;
    } else if (n.op === '/') {
      const lpR = extractLinearPower(right, v), pL = polyCoeffs(left, v);
      if (lpR && pL && pL.length <= 4) {
        return `(${c})*(${integrateLinearPowPoly(pL, lpR.a, lpR.b, -lpR.p, lpR.q, v)})`;
      }
    }
  }

  return null;
}

function splitTopLevelSum(node) {
  const n = stripParen(node);
  if (n.isOperatorNode && n.args.length === 2 && (n.op === '+' || n.op === '-')) {
    const left = splitTopLevelSum(n.args[0]);
    const right = splitTopLevelSum(n.args[1]).map((item) => ({
      sign: n.op === '-' ? -item.sign : item.sign,
      node: item.node,
    }));
    return [...left, ...right];
  }
  return [{ sign: 1, node: n }];
}

export function analyticAntiderivative(expr, v = 'x') {
  try {
    const ast = parse(normalize(expr));
    const { c, rest } = extractConstFactor(ast, v);
    const terms = splitTopLevelSum(rest);
    const built = [];
    let usedSpecial = false;
    for (const item of terms) {
      const n = stripParen(item.node);
      if (!hasVar(n, v)) {
        const val = cn(n.toString());
        if (Math.abs(val) < 1e-12) continue;
        built.push(item.sign < 0 ? `-(${n.toString()})*${v}` : `(${n.toString()})*${v}`);
        continue;
      }
      const anti = analyticTermAntiderivative(n, v);
      if (anti) {
        usedSpecial = true;
        built.push(item.sign < 0 ? `-(${anti})` : `(${anti})`);
        continue;
      }
      const poly = polyCoeffs(n, v);
      if (poly) {
        const pTerms = poly
          .map((coef, deg) => (Math.abs(coef) < 1e-12 ? null : `(${numToExactStr(coef / (deg + 1))})*${v}^${deg + 1}`))
          .filter(Boolean);
        if (pTerms.length) built.push(item.sign < 0 ? `-(${pTerms.join('+')})` : `(${pTerms.join('+')})`);
        continue;
      }
      // Fallback per-term via Nerdamer only if another term is special
      const tStr = normalize(n.toString());
      const subAnti = safeNerdamer((nd) => {
        try {
          const u = nd(`integrate(${tStr}, ${v})`).toString();
          return u && !u.includes('integrate(') ? u : null;
        } catch { return null; }
      });
      if (!subAnti) return null;
      built.push(item.sign < 0 ? `-(${subAnti})` : `(${subAnti})`);
    }
    if (!usedSpecial || built.length === 0) return null;
    const candidate = c === '1' ? built.join('+') : `(${c})*(${built.join('+')})`;
    return candidate;
  } catch {
    return null;
  }
}

export function verifyAntiderivative(expr, anti, v, lo, hi) {
  if (!anti || anti.includes('integrate(')) return false;
  let checked = 0;
  for (const frac of [0.23, 0.51, 0.77]) {
    const x = lo + (hi - lo) * frac;
    const fx = ln(expr, x, v);
    if (!Number.isFinite(fx)) continue;
    const h = Math.min(1e-6, (hi - lo) * 1e-4);
    const fPlus = ln(anti, x + h, v);
    const fMinus = ln(anti, x - h, v);
    if (!Number.isFinite(fPlus) || !Number.isFinite(fMinus)) return false;
    const deriv = (fPlus - fMinus) / (2 * h);
    if (Math.abs(deriv - fx) > 1e-3 * Math.max(1, Math.abs(fx))) return false;
    checked++;
  }
  return checked >= 2;
}

export function findAntiderivative(expr, v = 'x', lo = 0.2, hi = 0.8) {
  // 1. Try analytic exact antiderivative layer FIRST (avoids Nerdamer's broken sqrt(a^2-x^2) & 1/(ax^2+bx+c)!)
  const analytic = analyticAntiderivative(expr, v);
  if (analytic && verifyAntiderivative(expr, analytic, v, lo, hi)) {
    return analytic;
  }
  // 2. Fallback to safely isolated Nerdamer
  const norm = normalize(expr);
  const nerdAnti = safeNerdamer((n) => {
    try {
      const u = n(`integrate(${norm}, ${v})`).toString();
      if (!u || u.includes('integrate(') || u.includes('NaN') || u.includes('Infinity')) return null;
      return u;
    } catch {
      return null;
    }
  });
  if (nerdAnti && verifyAntiderivative(expr, nerdAnti, v, lo, hi)) {
    return nerdAnti;
  }
  return null;
}

function preSubstituteReal(anti, v, boundExpr) {
  try {
    const bAst = parse(normalize(boundExpr));
    const ast = parse(normalize(anti)).transform((nd) => {
      if (nd.isSymbolNode && nd.name === v) return bAst.cloneDeep();
      return nd;
    });
    // Resolve real odd-denominator fractional powers on numeric bases before Nerdamer touches them!
    const resolved = ast.transform((nd) => {
      if (nd.isOperatorNode && nd.op === '^') {
        const frac = extractRationalExp(nd.args[1]);
        if (frac) {
          const baseVal = cn(nd.args[0].toString());
          if (Number.isFinite(baseVal)) {
            if (Math.abs(baseVal) < 1e-12 && frac.p > 0) return parse('0');
            if (baseVal < 0 && frac.q % 2 === 1) {
              const absVal = Math.abs(baseVal);
              const root = Math.round(Math.pow(absVal, 1 / frac.q));
              if (Math.abs(Math.pow(root, frac.q) - absVal) < 1e-10) {
                const res = Math.pow(root, frac.p) * (frac.p % 2 === 0 ? 1 : -1);
                return parse(`(${res})`);
              }
            } else if (baseVal > 0) {
              const root = Math.round(Math.pow(baseVal, 1 / frac.q));
              if (Math.abs(Math.pow(root, frac.q) - baseVal) < 1e-10) {
                return parse(`(${Math.pow(root, frac.p)})`);
              }
            }
          }
        }
      }
      return nd;
    });
    return resolved.toString();
  } catch {
    return null;
  }
}

function evalLimitAtBound(anti, v, boundExpr) {
  const pre = preSubstituteReal(anti, v, boundExpr);
  return safeNerdamer((n) => {
    try {
      const subbed = pre ? n(specialValues(pre)).toString() : n(`(${anti})`).sub(v, normalize(boundExpr)).toString();
      if (subbed.includes('NaN') || subbed.includes('Infinity') || /\/\s*0\b/.test(subbed)) {
        // Try symbolic limit for convergent improper endpoints (e.g., x*log(x) at x=0 -> 0)
        const lim = n(`limit(${anti}, ${v}, ${normalize(boundExpr)})`).toString();
        if (lim && !lim.includes('limit(') && !lim.includes('Infinity') && !lim.includes('NaN')) {
          return lim;
        }
        return null;
      }
      return subbed;
    } catch {
      // Fallback: check if bound is 0 and expression vanishes (like x*log(x) at x -> 0+)
      const bNum = cn(boundExpr);
      if (Number.isFinite(bNum)) {
        const probe1 = ln(anti, bNum + 1e-9, v);
        const probe2 = ln(anti, bNum + 1e-12, v);
        if (Number.isFinite(probe1) && Number.isFinite(probe2) && Math.abs(probe2) < 1e-7 && Math.abs(probe2) < Math.abs(probe1)) {
          return '0';
        }
      }
      return null;
    }
  });
}

async function exactIntegral(expr, v, aExpr, bExpr, precomputedAnti = null) {
  try {
    const aNum = cn(aExpr), bNum = cn(bExpr);
    const anti = precomputedAnti || findAntiderivative(expr, v, Number.isFinite(aNum) ? aNum : 0.1, Number.isFinite(bNum) ? bNum : 0.9);
    if (!anti) return null;

    const upper = evalLimitAtBound(anti, v, bExpr);
    const lower = evalLimitAtBound(anti, v, aExpr);
    if (upper === null || lower === null) return null;

    const uClean = specialValues(upper);
    const lClean = specialValues(lower);
    const diffRaw = safeNerdamer((n) => n(`(${uClean}) - (${lClean})`).toString());
    const d = specialValues(diffRaw);

    let simplified;
    if (hasProtectedSymbolic(d)) {
      simplified = reduceCommonNumericFactor(safeNerdamer((n) => n(d).toString()));
    } else {
      simplified = safeNerdamer((n) => n(d).simplify().toString());
    }
    const finalExpr = rationalize(specialValues(simplified));
    if (!finalExpr || finalExpr.includes('integrate(') || finalExpr.includes('NaN') || finalExpr.includes('Infinity')) {
      return null;
    }
    // Guard against accidental 9-digit fake float fractions from Nerdamer
    if (/\d{8,}\/\d{8,}/.test(finalExpr)) return null;

    const latex = cleanLatex(safeNerdamer((n) => n(finalExpr).toTeX()));
    return { exact: finalExpr, latex, anti };
  } catch {
    return null;
  }
}

export { exactIntegral, specialValues, rationalize, nerdamer };
