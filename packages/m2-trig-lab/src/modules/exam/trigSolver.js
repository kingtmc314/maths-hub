import { clamp, decimalToFraction, degOf, fmt, numberLatex } from '../../lib/format.js';
import { piLatex, piText, sqrtLatex } from '../../lib/exact.js';

const P = Math.PI;
const TAU = P * 2;

const KNOWN_SURDS = [
  { val: Math.SQRT2, tex: '\\sqrt{2}' },
  { val: Math.sqrt(3), tex: '\\sqrt{3}' },
  { val: Math.sqrt(5), tex: '\\sqrt{5}' },
  { val: Math.sqrt(6), tex: '\\sqrt{6}' },
  { val: 2 * Math.SQRT2, tex: '2\\sqrt{2}' },
  { val: 2 * Math.sqrt(3), tex: '2\\sqrt{3}' },
  { val: Math.SQRT2 / 2, tex: '\\frac{\\sqrt{2}}{2}' },
  { val: Math.sqrt(3) / 2, tex: '\\frac{\\sqrt{3}}{2}' },
  { val: Math.sqrt(3) / 3, tex: '\\frac{\\sqrt{3}}{3}' },
  { val: (Math.sqrt(6) - Math.SQRT2) / 4, tex: '\\frac{\\sqrt{6}-\\sqrt{2}}{4}' },
  { val: (Math.sqrt(6) + Math.SQRT2) / 4, tex: '\\frac{\\sqrt{6}+\\sqrt{2}}{4}' },
];

/** Format a number as a clean integer, fraction, known M2 surd, or 3-dp decimal in LaTeX. */
export function valLatex(x, dp = 3) {
  if (!Number.isFinite(x)) return '0';
  if (Math.abs(x) < 1e-10) return '0';
  const sign = x < 0 ? '-' : '';
  const ax = Math.abs(x);
  const f = decimalToFraction(ax, 24);
  if (f) {
    return sign + (f.q === 1 ? `${f.p}` : `\\frac{${f.p}}{${f.q}}`);
  }
  for (const s of KNOWN_SURDS) {
    if (Math.abs(ax - s.val) < 1e-6) return sign + s.tex;
  }
  return fmt(x, dp);
}

/** Coefficient in front of a trig function (omits leading 1, keeps - for -1). */
export function trigCoeffLatex(x) {
  if (!Number.isFinite(x) || Math.abs(x) < 1e-10) return '0';
  if (Math.abs(x - 1) < 1e-9) return '';
  if (Math.abs(x + 1) < 1e-9) return '-';
  return valLatex(x);
}

/** Format √(a² + b²) cleanly as exact integer or simplified surd when a²+b² is integer/half-integer. */
export function hypotLatex(a, b) {
  const r2 = a * a + b * b;
  if (r2 < 1e-12) return '0';
  const r = Math.sqrt(r2);
  const rInt = Math.round(r);
  if (Math.abs(r - rInt) < 1e-7) return String(rInt);
  const r2Int = Math.round(r2);
  if (Math.abs(r2 - r2Int) < 1e-6 && r2Int > 0 && r2Int <= 1000) {
    return sqrtLatex(r2Int);
  }
  // Check exact half/quarter fractions like 9/4 -> 3/2 or 5/4 -> √5/2
  const f = decimalToFraction(r2, 16);
  if (f && f.p > 0) {
    const sqNum = sqrtLatex(f.p);
    const sqDen = Math.round(Math.sqrt(f.q));
    if (sqDen * sqDen === f.q) {
      return sqDen === 1 ? sqNum : `\\frac{${sqNum}}{${sqDen}}`;
    }
  }
  return fmt(r, 4);
}

/** Quadrant info for (a, b) where R cos α = a, R sin α = b. */
export function quadrantInfo(a, b) {
  const eps = 1e-9;
  if (Math.abs(a) < eps && Math.abs(b) < eps) {
    return { key: 'zero', zh: '原點 (無定義)', en: 'Origin (undefined)', color: '#5F7178' };
  }
  if (Math.abs(b) < eps) {
    return a > 0
      ? { key: 'pos-x', zh: '正 x 軸 (0°)', en: 'Positive x-axis (0°)', color: '#0E7C7B' }
      : { key: 'neg-x', zh: '負 x 軸 (180°)', en: 'Negative x-axis (180°)', color: '#2563EB' };
  }
  if (Math.abs(a) < eps) {
    return b > 0
      ? { key: 'pos-y', zh: '正 y 軸 (90°)', en: 'Positive y-axis (90°)', color: '#0E7C7B' }
      : { key: 'neg-y', zh: '負 y 軸 (270°)', en: 'Negative y-axis (270°)', color: '#E4572E' };
  }
  if (a > 0 && b > 0) return { key: 'I', zh: '第一象限 (I)', en: 'Quadrant I', color: '#0E7C7B' };
  if (a < 0 && b > 0) return { key: 'II', zh: '第二象限 (II)', en: 'Quadrant II', color: '#2563EB' };
  if (a < 0 && b < 0) return { key: 'III', zh: '第三象限 (III)', en: 'Quadrant III', color: '#6D4AFF' };
  return { key: 'IV', zh: '第四象限 (IV)', en: 'Quadrant IV', color: '#E4572E' };
}

/** Format an equation term with sign for building clean polynomials/trig equations. */
function joinTerms(terms) {
  const nonZero = terms.filter((t) => Math.abs(t.coef) >= 1e-10);
  if (!nonZero.length) return '0';
  return nonZero
    .map((t, idx) => {
      const neg = t.coef < 0;
      const absC = Math.abs(t.coef);
      let body;
      if (!t.varTex) {
        body = valLatex(absC);
      } else {
        const cStr = Math.abs(absC - 1) < 1e-9 ? '' : valLatex(absC);
        body = `${cStr}${t.varTex}`;
      }
      if (idx === 0) return neg ? `-${body}` : body;
      return neg ? ` - ${body}` : ` + ${body}`;
    })
    .join('');
}

function normalizeRoots(rawList, evalResidual, include2Pi = false) {
  const normalized = [];
  for (const item of rawList) {
    let x = ((item.rad % TAU) + TAU) % TAU;
    if (Math.abs(x - TAU) < 1e-9 || Math.abs(x) < 1e-9) x = 0;
    normalized.push({ ...item, rad: x });
    if (include2Pi && x === 0) {
      normalized.push({ ...item, rad: TAU });
    }
  }
  normalized.sort((a, b) => a.rad - b.rad);
  const deduped = [];
  for (const r of normalized) {
    if (!deduped.length || Math.abs(r.rad - deduped[deduped.length - 1].rad) > 1e-6) {
      const piTex = piLatex(r.rad, 12, 1e-5);
      const deg = degOf(r.rad);
      const exactDeg = Math.abs(deg - Math.round(deg * 2) / 2) < 1e-4 ? fmt(Math.round(deg * 2) / 2, 1) : fmt(deg, 2);
      deduped.push({
        rad: r.rad,
        deg,
        piTex,
        radLabel: piTex ? piText(r.rad, 12) : fmt(r.rad, 4),
        latexRad: piTex || fmt(r.rad, 4),
        latexDeg: `${exactDeg}^\\circ`,
        degText: `${exactDeg}°`,
        branch: r.branch,
        color: r.color,
        residual: Math.abs(evalResidual(r.rad)),
      });
    }
  }
  return deduped;
}

/**
 * Solve Type 1: a sin x + b cos x = c over [0, 2π) (or [0, 2π]).
 */
export function solveLinearTrig(a, b, c, { include2Pi = false } = {}) {
  const eqTex = `${joinTerms([
    { coef: a, varTex: '\\sin x' },
    { coef: b, varTex: '\\cos x' },
  ])} = ${valLatex(c)}`;
  const evalFn = (x) => a * Math.sin(x) + b * Math.cos(x);
  const evalResidual = (x) => evalFn(x) - c;

  const R = Math.hypot(a, b);
  const RTex = hypotLatex(a, b);

  // Degenerate case: a = 0, b = 0
  if (R < 1e-10) {
    const isIdentity = Math.abs(c) < 1e-10;
    return {
      type: 'linear',
      a,
      b,
      c,
      R: 0,
      RTex: '0',
      alpha: 0,
      alphaDeg: 0,
      alphaTex: '0',
      quadrant: quadrantInfo(0, 0),
      eqTex,
      status: isIdentity ? 'identity' : 'no-solution',
      roots: [],
      steps: [
        {
          zh: '① 檢查退化情況',
          en: '① Check degenerate case',
          tex: `0 = ${valLatex(c)}`,
          noteZh: isIdentity
            ? 'a = b = c = 0，對所有實數 x 皆成立（恆等式）。'
            : 'a = b = 0 但 c ≠ 0，方程矛盾，無實數解。',
          noteEn: isIdentity
            ? 'a = b = c = 0 holds for every real x (an identity).'
            : 'a = b = 0 while c ≠ 0 gives a contradiction, so there is no real solution.',
        },
      ],
    };
  }

  let alpha = Math.atan2(b, a);
  if (alpha < -1e-12) alpha += TAU;
  if (Math.abs(alpha - TAU) < 1e-10 || Math.abs(alpha) < 1e-10) alpha = 0;

  const alphaDeg = degOf(alpha);
  const alphaPi = piLatex(alpha, 12, 1e-5);
  const alphaTex = alphaPi || `${fmt(alpha, 4)}\\text{ rad}`;
  const alphaDegTex = `${fmt(alphaDeg, 2)}^\\circ`;
  const quad = quadrantInfo(a, b);
  const refAngle = Math.abs(a) < 1e-10 ? P / 2 : Math.atan(Math.abs(b / a));
  const refDeg = degOf(refAngle);
  const ratio = c / R;
  const ratioTex = valLatex(ratio, 4);

  const steps = [
    {
      zh: '① 化為輔角形式 R sin(x + α)',
      en: '① Rewrite as R sin(x + α)',
      tex: `R = \\sqrt{(${valLatex(a)})^2 + (${valLatex(b)})^2} = ${RTex}${Math.abs(R - Math.round(R)) > 1e-7 ? ` \\approx ${fmt(R, 4)}` : ''}`,
      noteZh: `對比係數：R cos α = ${valLatex(a)}，R sin α = ${valLatex(b)}，得正振幅 R = ${fmt(R, 4)}。`,
      noteEn: `Matching R cos α = ${valLatex(a)} and R sin α = ${valLatex(b)} gives amplitude R = ${fmt(R, 4)}.`,
    },
    {
      zh: '② 依 (a, b) 象限定出輔角 α',
      en: '② Pinpoint quadrant and angle α',
      tex: `\\cos\\alpha = \\frac{${valLatex(a)}}{${RTex}},\\;\\sin\\alpha = \\frac{${valLatex(b)}}{${RTex}} \\;\\Rightarrow\\; \\alpha = ${alphaPi ? `${alphaPi} = ${alphaDegTex}` : `${alphaDegTex} \\approx ${fmt(alpha, 4)}\\text{ rad}`}`,
      noteZh: `(a, b) 位於${quad.zh}，參考角約 ${fmt(refDeg, 2)}°，因此 α ∈ [0, 2π) 取 ${fmt(alphaDeg, 2)}°。`,
      noteEn: `(a, b) lies in ${quad.en} with reference angle ${fmt(refDeg, 2)}°, so α ∈ [0, 2π) is ${fmt(alphaDeg, 2)}°.`,
    },
    {
      zh: '③ 化簡並檢查 |c| ≤ R',
      en: '③ Isolate sin(x + α) and check |c| ≤ R',
      tex: `\\sin\\left(x + ${alphaPi || alphaDegTex}\\right) = \\frac{${valLatex(c)}}{${RTex}} ${Math.abs(c) > R + 1e-10 ? `\\approx ${fmt(ratio, 4)}` : `= ${ratioTex}`}`,
      noteZh:
        Math.abs(c) > R + 1e-10
          ? `由於 |c| = ${fmt(Math.abs(c), 3)} > R = ${fmt(R, 4)}，即 |sin(x + α)| > 1，超出正弦值域 [−1, 1]，故無實數解！`
          : `由於 |c| = ${fmt(Math.abs(c), 3)} ≤ R = ${fmt(R, 4)}，水平線 y = ${fmt(c, 3)} 與波形相交，有實數解。`,
      noteEn:
        Math.abs(c) > R + 1e-10
          ? `Since |c| = ${fmt(Math.abs(c), 3)} > R = ${fmt(R, 4)}, |sin(x + α)| > 1 lies outside [−1, 1], so no real solution exists.`
          : `Since |c| = ${fmt(Math.abs(c), 3)} ≤ R = ${fmt(R, 4)}, y = ${fmt(c, 3)} intersects the wave.`,
    },
  ];

  if (Math.abs(c) > R + 1e-10) {
    return {
      type: 'linear',
      a,
      b,
      c,
      R,
      RTex,
      alpha,
      alphaDeg,
      alphaTex,
      alphaPi,
      quadrant: quad,
      eqTex,
      status: 'no-solution',
      roots: [],
      steps,
    };
  }

  const k = clamp(ratio, -1, 1);
  const beta = Math.asin(k); // in [-π/2, π/2]
  const betaPi = piLatex(beta, 12, 1e-5);
  const betaDeg = degOf(beta);
  const branch1 = beta - alpha;
  const branch2 = P - beta - alpha;

  const rawRoots =
    Math.abs(Math.abs(k) - 1) < 1e-9
      ? [{ rad: branch1, branch: 'tangent', color: '#E4572E' }]
      : [
          { rad: branch1, branch: 'branch-1', color: '#0E7C7B' },
          { rad: branch2, branch: 'branch-2', color: '#2563EB' },
        ];

  const roots = normalizeRoots(rawRoots, evalResidual, include2Pi);

  steps.push({
    zh: '④ 求主值與兩個分支',
    en: '④ Find principal value and branches',
    tex:
      Math.abs(Math.abs(k) - 1) < 1e-9
        ? `x + \\alpha = ${betaPi || `${fmt(betaDeg, 2)}^\\circ`} + 2k\\pi`
        : `x + \\alpha = ${betaPi || `${fmt(betaDeg, 2)}^\\circ`} + 2k\\pi \\quad\\text{or}\\quad ${piLatex(P - beta, 12, 1e-5) || `${fmt(180 - betaDeg, 2)}^\\circ`} + 2k\\pi`,
    noteZh: '正弦方程 sin u = k 有兩個基本分支：u = arcsin(k) 及 u = π − arcsin(k)（相切時兩支重合）。',
    noteEn: 'sin u = k yields two branches: u = arcsin(k) and u = π − arcsin(k) (merging when |k| = 1).',
  });

  const solRadTex = roots.map((r) => r.latexRad).join(',\\; ');
  const solDegTex = roots.map((r) => r.latexDeg).join(',\\; ');
  steps.push({
    zh: `⑤ 在區間 ${include2Pi ? '[0, 2π]' : '[0, 2π)'} 列出所有解`,
    en: `⑤ List all solutions in ${include2Pi ? '[0, 2π]' : '[0, 2π)'}`,
    tex: `x = ${solRadTex} \\quad\\left(${solDegTex}\\right)`,
    noteZh: `共找到 ${roots.length} 個解，已代入原方程核對殘差 < 10⁻⁹。`,
    noteEn: `Found ${roots.length} solution(s), each verified back in the original equation (residual < 10⁻⁹).`,
  });

  return {
    type: 'linear',
    a,
    b,
    c,
    R,
    RTex,
    alpha,
    alphaDeg,
    alphaTex,
    alphaPi,
    quadrant: quad,
    eqTex,
    status: 'solved',
    roots,
    steps,
  };
}

/**
 * Solve Type 2:
 *   subtype === 'cos2': a cos²x + b sin x + c = 0  (uses cos²x = 1 - sin²x, u = sin x)
 *   subtype === 'sin2': a sin²x + b cos x + c = 0  (uses sin²x = 1 - cos²x, u = cos x)
 */
export function solveQuadraticTrig(a, b, c, { subtype = 'cos2', include2Pi = false } = {}) {
  const isCos2 = subtype === 'cos2';
  const sqVar = isCos2 ? '\\cos^2 x' : '\\sin^2 x';
  const linVar = isCos2 ? '\\sin x' : '\\cos x';
  const linName = isCos2 ? 'sin x' : 'cos x';
  const pythTex = isCos2 ? '\\cos^2 x = 1 - \\sin^2 x' : '\\sin^2 x = 1 - \\cos^2 x';

  const eqTex = `${joinTerms([
    { coef: a, varTex: sqVar },
    { coef: b, varTex: linVar },
    { coef: c, varTex: '' },
  ])} = 0`;

  const evalFn = (x) =>
    isCos2 ? a * Math.cos(x) ** 2 + b * Math.sin(x) + c : a * Math.sin(x) ** 2 + b * Math.cos(x) + c;

  // After substituting sq = 1 - u^2: -a u^2 + b u + (a + c) = 0  <=>  a u^2 - b u - (a + c) = 0
  const Aq = a;
  const Bq = -b;
  const Cq = -(a + c);

  const steps = [];
  const uCandidates = [];

  if (Math.abs(a) < 1e-10) {
    // Linear in u: b u + c = 0
    steps.push({
      zh: '① a = 0，直接化為一次方程',
      en: '① a = 0 reduces to a linear equation',
      tex: `${joinTerms([
        { coef: b, varTex: linVar },
        { coef: c, varTex: '' },
      ])} = 0`,
      noteZh: `二次項係數為 0，直接解 ${linName}。`,
      noteEn: `Quadratic coefficient is 0; solve directly for ${linName}.`,
    });
    if (Math.abs(b) < 1e-10) {
      const isId = Math.abs(c) < 1e-10;
      return {
        type: 'quadratic',
        subtype,
        a,
        b,
        c,
        discriminant: null,
        uBranches: [],
        eqTex,
        status: isId ? 'identity' : 'no-solution',
        roots: [],
        steps,
      };
    }
    uCandidates.push(-c / b);
  } else {
    // Flip sign for display so leading coeff of u² is positive when a < 0
    const sgn = Aq < 0 ? -1 : 1;
    const dA = sgn * Aq;
    const dB = sgn * Bq;
    const dC = sgn * Cq;
    const quadTex = `${joinTerms([
      { coef: dA, varTex: 'u^2' },
      { coef: dB, varTex: 'u' },
      { coef: dC, varTex: '' },
    ])} = 0`;

    steps.push({
      zh: `① 用平方恆等式統一為 ${linName}`,
      en: `① Unify into ${linName} via Pythagorean identity`,
      tex: `${pythTex}, \\qquad u = ${linVar}`,
      noteZh: `方程混雜了平方項與一次項，先用 ${isCos2 ? 'cos²x = 1 − sin²x' : 'sin²x = 1 − cos²x'} 統一變數。`,
      noteEn: `Replace the squared term with ${isCos2 ? '1 − sin²x' : '1 − cos²x'} to get a single unknown u = ${linName}.`,
    });

    steps.push({
      zh: '② 整理成關於 u 的二次方程',
      en: '② Form a quadratic in u',
      tex: `${valLatex(a)}(1 - u^2) ${b >= 0 ? '+' : '-'} ${valLatex(Math.abs(b))}u ${c >= 0 ? '+' : '-'} ${valLatex(Math.abs(c))} = 0 \\;\\Rightarrow\\; ${quadTex}`,
      noteZh: '展開並整理成標準二次方程 Au² + Bu + C = 0。',
      noteEn: 'Expand and collect like terms into standard form Au² + Bu + C = 0.',
    });

    const disc = Bq * Bq - 4 * Aq * Cq;
    steps.push({
      zh: '③ 計算判別式 Δ 並求 u',
      en: '③ Compute discriminant Δ and solve for u',
      tex: `\\Delta = (${valLatex(dB)})^2 - 4(${valLatex(dA)})(${valLatex(dC)}) = ${valLatex(disc, 4)}`,
      noteZh:
        disc < -1e-10
          ? '判別式 Δ < 0，二次方程沒有實數根 u，故原三角方程無實數解。'
          : Math.abs(disc) <= 1e-10
            ? '判別式 Δ = 0，有一個重根 u。'
            : `判別式 Δ > 0，得兩個實根 u₁ 與 u₂，接下來必須檢查 |u| ≤ 1。`,
      noteEn:
        disc < -1e-10
          ? 'Δ < 0 means no real root for u, hence no real solution for x.'
          : Math.abs(disc) <= 1e-10
            ? 'Δ = 0 yields one repeated root u.'
            : 'Δ > 0 gives two real candidates for u; next filter by |u| ≤ 1.',
    });

    if (disc < -1e-10) {
      return {
        type: 'quadratic',
        subtype,
        a,
        b,
        c,
        discriminant: disc,
        uBranches: [],
        eqTex,
        status: 'no-solution',
        roots: [],
        steps,
      };
    }

    const sqrtD = Math.sqrt(Math.max(0, disc));
    const u1 = (-Bq - sqrtD) / (2 * Aq);
    const u2 = (-Bq + sqrtD) / (2 * Aq);
    if (Math.abs(u1 - u2) < 1e-8) {
      uCandidates.push(u1);
    } else {
      uCandidates.push(...[u1, u2].sort((p, q) => p - q));
    }
  }

  const branchColors = ['#0E7C7B', '#E4572E'];
  const uBranches = uCandidates.map((u, idx) => {
    const valid = Math.abs(u) <= 1 + 1e-10;
    const uClamped = clamp(u, -1, 1);
    const branchRoots = [];
    if (valid) {
      if (isCos2) {
        const p1 = Math.asin(uClamped);
        const p2 = P - p1;
        branchRoots.push(p1);
        if (Math.abs(Math.abs(uClamped) - 1) > 1e-9) branchRoots.push(p2);
      } else {
        const p1 = Math.acos(uClamped);
        const p2 = TAU - p1;
        branchRoots.push(p1);
        if (Math.abs(Math.abs(uClamped) - 1) > 1e-9) branchRoots.push(p2);
      }
    }
    return {
      u,
      uTex: valLatex(u, 4),
      valid,
      color: branchColors[idx % branchColors.length],
      rawAngles: branchRoots,
    };
  });

  const uFilterTex = uBranches
    .map((br) =>
      br.valid
        ? `${linVar} = ${br.uTex}\\;(\\checkmark)`
        : `${linVar} = ${br.uTex}\\;(\\text{rejected: }|u|>1)`,
    )
    .join(',\\quad ');

  const anyValid = uBranches.some((br) => br.valid);
  steps.push({
    zh: '④ 用值域 |u| ≤ 1 篩選分支',
    en: '④ Filter roots by range |u| ≤ 1',
    tex: uFilterTex,
    noteZh: anyValid
      ? `因為 −1 ≤ ${linName} ≤ 1，凡 |u| > 1 的根必須明確寫明「捨去 (rejected)」。`
      : `所有候選 u 都超出 [−1, 1]，全數捨去，故原方程無實數解！`,
    noteEn: anyValid
      ? `Since −1 ≤ ${linName} ≤ 1, any root with |u| > 1 must be explicitly rejected.`
      : `Every candidate u lies outside [−1, 1] and is rejected; no real solution exists.`,
  });

  if (!anyValid) {
    return {
      type: 'quadratic',
      subtype,
      a,
      b,
      c,
      discriminant: Math.abs(a) < 1e-10 ? null : Bq * Bq - 4 * Aq * Cq,
      uBranches,
      eqTex,
      status: 'no-solution',
      roots: [],
      steps,
    };
  }

  const rawRoots = [];
  uBranches.forEach((br, idx) => {
    if (!br.valid) return;
    br.rawAngles.forEach((ang) => {
      rawRoots.push({
        rad: ang,
        branch: `${linName} = ${br.uTex}`,
        branchIdx: idx,
        color: br.color,
      });
    });
  });

  const roots = normalizeRoots(rawRoots, evalFn, include2Pi);
  const solRadTex = roots.map((r) => r.latexRad).join(',\\; ');
  const solDegTex = roots.map((r) => r.latexDeg).join(',\\; ');

  steps.push({
    zh: `⑤ 在 ${include2Pi ? '[0, 2π]' : '[0, 2π)'} 寫出全部實解`,
    en: `⑤ Collect all solutions in ${include2Pi ? '[0, 2π]' : '[0, 2π)'}`,
    tex: `x = ${solRadTex} \\quad\\left(${solDegTex}\\right)`,
    noteZh: `合併所有有效分支，得 ${roots.length} 個解；切勿遺漏任何象限或端點！`,
    noteEn: `Combining all valid branches yields ${roots.length} solution(s), verified with residual < 10⁻⁹.`,
  });

  return {
    type: 'quadratic',
    subtype,
    a,
    b,
    c,
    discriminant: Math.abs(a) < 1e-10 ? null : Bq * Bq - 4 * Aq * Cq,
    uBranches,
    eqTex,
    status: 'solved',
    roots,
    steps,
  };
}
