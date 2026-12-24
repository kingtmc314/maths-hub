/**
 * Pure mathematical helpers for HKDSE Deductive Geometry Studio:
 * - Exact rational arithmetic (GCD, simplified fractions, scale ratios)
 * - SSA ambiguous-case triangle classifier (0 / 1 / 2 solutions on positive ray AB)
 * - Arbitrary n-gon angle metrics & Inverse Polygon Solver
 */

export function gcd(a: number, b: number): number {
  let x = Math.abs(Math.round(a));
  let y = Math.abs(Math.round(b));
  while (y !== 0) {
    const t = x % y;
    x = y;
    y = t;
  }
  return x || 1;
}

export type SimplifiedFraction = {
  num: number;
  den: number;
  isInteger: boolean;
  decimal: number;
  /** LaTeX representation (with optional degree unit). */
  latex: string;
  /** Plain text representation, e.g. "900°/7" or "120°". */
  plain: string;
};

/**
 * Reduce ratio rawNum / rawDen using GCD.
 * Supports decimal inputs cleanly up to 4 decimal places.
 */
export function simplifyFraction(
  rawNum: number,
  rawDen: number,
  asDegrees = false,
): SimplifiedFraction {
  if (!Number.isFinite(rawNum) || !Number.isFinite(rawDen) || rawDen === 0) {
    return {
      num: 0,
      den: 1,
      isInteger: true,
      decimal: NaN,
      latex: "\\text{—}",
      plain: "—",
    };
  }
  const scale = 10000;
  let n = Math.round(rawNum * scale);
  let d = Math.round(rawDen * scale);
  if (d < 0) {
    n = -n;
    d = -d;
  }
  const g = gcd(n, d);
  const num = n / g;
  const den = d / g;
  const isInteger = den === 1;
  const decimal = num / den;
  const degTex = asDegrees ? "^\\circ" : "";
  const degPlain = asDegrees ? "°" : "";

  const latex = isInteger
    ? `${num}${degTex}`
    : num < 0
      ? `-\\frac{${Math.abs(num)}${degTex}}{${den}}`
      : `\\frac{${num}${degTex}}{${den}}`;

  const plain = isInteger ? `${num}${degPlain}` : `${num}${degPlain}/${den}`;

  return { num, den, isInteger, decimal, latex, plain };
}

/* ------------------------------------------------------------------ Similar triangle exact ratios */

export type ScaleRatio = {
  k: number;
  /** Reduced numerator/denominator for k = DE / AB = p / q */
  p: number;
  q: number;
  /** LaTeX for k = DE / AB */
  kTex: string;
  /** Plain string for k = DE / AB, e.g. "7/5" or "1/2" */
  kPlain: string;
  /** LaTeX for 1/k = AB / DE */
  invKTex: string;
  /** Plain string for 1/k = AB / DE, e.g. "5/7" or "2" */
  invKPlain: string;
  /** Colon ratio AB : DE = q : p */
  ratioABtoDE: string;
  /** Colon ratio DE : AB = p : q */
  ratioDEtoAB: string;
  /** Area ratio AB² : DE² */
  areaRatioABtoDE: string;
  /** Area ratio DE² : AB² */
  areaRatioDEtoAB: string;
  relation: "reduction" | "congruent" | "enlargement";
};

/**
 * Convert a positive scale factor k (e.g. 1.4, 0.5, 0.75, 2.0) into exact reduced rational ratios.
 * Avoids ugly decimals like "1/1.4" by producing exact "5/7" and "\frac{5}{7}".
 */
export function rationalizeScale(k: number): ScaleRatio {
  const safeK = Number.isFinite(k) && k > 0 ? k : 1;
  const fracK = simplifyFraction(safeK, 1, false);
  const p = fracK.num;
  const q = fracK.den;
  const invFrac = simplifyFraction(q, p, false);

  const relation: ScaleRatio["relation"] =
    p === q ? "congruent" : p < q ? "reduction" : "enlargement";

  return {
    k: p / q,
    p,
    q,
    kTex: fracK.latex,
    kPlain: fracK.plain,
    invKTex: invFrac.latex,
    invKPlain: invFrac.plain,
    ratioABtoDE: `${q} : ${p}`,
    ratioDEtoAB: `${p} : ${q}`,
    areaRatioABtoDE: `${q * q} : ${p * p}`,
    areaRatioDEtoAB: `${p * p} : ${q * q}`,
    relation,
  };
}

/* ------------------------------------------------------------------ SSA Ambiguous Case Classifier */

export type SSACaseKind = "none" | "tangent" | "ambiguous" | "unique-long" | "unique-obtuse";

export type SSASolution = {
  /** Positive distance from A along ray AB (strictly > 0). */
  abLength: number;
  /** Interior angle ∠ABC in degrees. */
  angleB: number;
  /** Interior angle ∠ACB in degrees. */
  angleC: number;
};

export type SSAResult = {
  angleA: number;
  ac: number;
  r: number;
  /** Altitude from C to line AB: h = AC * sin(A). */
  altitude: number;
  /** Signed projection of C onto ray AB: AC * cos(A). */
  footOffset: number;
  count: 0 | 1 | 2;
  kind: SSACaseKind;
  /** Valid triangles strictly on positive ray AB (abLength > 0). */
  solutions: SSASolution[];
  /**
   * When the circle intersects the backward line (at or behind A, offset <= 0),
   * recorded here for educational feedback — NEVER included in `solutions`.
   */
  behindRayOffset: number | null;
};

/**
 * Dynamically classify SSA triangle configurations given angle A (in degrees),
 * adjacent side AC, and opposite side r = BC.
 * Guarantees every returned solution lies strictly on the positive ray AB (abLength > 0).
 */
export function classifySSA(
  angleDeg: number,
  ac: number,
  r: number,
  eps = 1e-6,
): SSAResult {
  const radA = (angleDeg * Math.PI) / 180;
  const altitude = ac * Math.sin(radA);
  const footOffset = ac * Math.cos(radA);

  if (
    !Number.isFinite(angleDeg) ||
    !Number.isFinite(ac) ||
    !Number.isFinite(r) ||
    angleDeg <= 0 ||
    angleDeg >= 180 ||
    ac <= 0 ||
    r <= 0
  ) {
    return {
      angleA: angleDeg,
      ac,
      r,
      altitude: Math.max(0, altitude),
      footOffset,
      count: 0,
      kind: "none",
      solutions: [],
      behindRayOffset: null,
    };
  }

  // Right or obtuse ∠A: requires r > AC for a unique solution on positive ray AB.
  if (angleDeg >= 90 - 1e-9) {
    if (r > ac + eps) {
      const half = Math.sqrt(Math.max(0, r * r - altitude * altitude));
      const d2 = footOffset + half;
      const d1 = footOffset - half;
      const angleB = (Math.asin(Math.min(1, altitude / r)) * 180) / Math.PI;
      const angleC = 180 - angleDeg - angleB;
      return {
        angleA: angleDeg,
        ac,
        r,
        altitude,
        footOffset,
        count: 1,
        kind: "unique-obtuse",
        solutions: [{ abLength: d2, angleB, angleC }],
        behindRayOffset: d1,
      };
    }
    return {
      angleA: angleDeg,
      ac,
      r,
      altitude,
      footOffset,
      count: 0,
      kind: "none",
      solutions: [],
      behindRayOffset: null,
    };
  }

  // Acute ∠A (0° < A < 90°):
  if (r < altitude - eps) {
    return {
      angleA: angleDeg,
      ac,
      r,
      altitude,
      footOffset,
      count: 0,
      kind: "none",
      solutions: [],
      behindRayOffset: null,
    };
  }

  if (Math.abs(r - altitude) <= eps) {
    return {
      angleA: angleDeg,
      ac,
      r,
      altitude,
      footOffset,
      count: 1,
      kind: "tangent",
      solutions: [
        {
          abLength: footOffset,
          angleB: 90,
          angleC: 90 - angleDeg,
        },
      ],
      behindRayOffset: null,
    };
  }

  const half = Math.sqrt(Math.max(0, r * r - altitude * altitude));
  const d1 = footOffset - half;
  const d2 = footOffset + half;
  const acuteB = (Math.asin(Math.min(1, altitude / r)) * 180) / Math.PI;

  // Ambiguous 2-solution case: h < r < AC  <=>  d1 > 0 strictly on ray AB.
  if (r < ac - eps && d1 > eps) {
    const obtuseB = 180 - acuteB;
    return {
      angleA: angleDeg,
      ac,
      r,
      altitude,
      footOffset,
      count: 2,
      kind: "ambiguous",
      solutions: [
        { abLength: d1, angleB: obtuseB, angleC: 180 - angleDeg - obtuseB },
        { abLength: d2, angleB: acuteB, angleC: 180 - angleDeg - acuteB },
      ],
      behindRayOffset: null,
    };
  }

  // Long side r >= AC: closer intersection lies at A (r = AC) or behind ray AB (r > AC).
  return {
    angleA: angleDeg,
    ac,
    r,
    altitude,
    footOffset,
    count: 1,
    kind: "unique-long",
    solutions: [{ abLength: d2, angleB: acuteB, angleC: 180 - angleDeg - acuteB }],
    behindRayOffset: d1,
  };
}

/* ------------------------------------------------------------------ Arbitrary n-gon & Inverse Solver */

export type PolygonMetrics = {
  n: number;
  /** Interior angle sum = (n - 2) * 180° (holds for ALL convex n-gons). */
  interiorSum: number;
  /** Exterior angle sum = 360° (holds for ALL convex n-gons). */
  exteriorSum: number;
  /** Each interior angle = (n - 2) * 180° / n (REGULAR polygons only). */
  eachInterior: SimplifiedFraction;
  /** Each exterior angle = 360° / n (REGULAR polygons only). */
  eachExterior: SimplifiedFraction;
  /** Diagonals from one vertex = n - 3. */
  diagonalsFromVertex: number;
  /** Triangles formed from one vertex = n - 2. */
  trianglesFromVertex: number;
  /** Total diagonals = n(n - 3) / 2. */
  totalDiagonals: number;
  /** Axes of reflectional symmetry (regular n-gon only) = n. */
  axesOfSymmetry: number;
  /** Order of rotational symmetry (regular n-gon only) = n. */
  rotationalOrder: number;
};

export function computePolygonMetrics(rawN: number): PolygonMetrics {
  const n = Math.max(3, Math.floor(Number.isFinite(rawN) ? rawN : 3));
  const interiorSum = (n - 2) * 180;
  return {
    n,
    interiorSum,
    exteriorSum: 360,
    eachInterior: simplifyFraction(interiorSum, n, true),
    eachExterior: simplifyFraction(360, n, true),
    diagonalsFromVertex: n - 3,
    trianglesFromVertex: n - 2,
    totalDiagonals: (n * (n - 3)) / 2,
    axesOfSymmetry: n,
    rotationalOrder: n,
  };
}

export type InversePolygonMode = "interior" | "exterior" | "sum";

export type InverseStep = {
  label: string;
  tex: string;
  note?: string;
};

export type InversePolygonResult = {
  mode: InversePolygonMode;
  inputValue: number;
  valid: boolean;
  n: number | null;
  rawN: number | null;
  rawNFraction: SimplifiedFraction | null;
  stepsZh: InverseStep[];
  stepsEn: InverseStep[];
  verdictZh: string;
  verdictEn: string;
};

function fmtNum(v: number): string {
  const rounded = Math.round(v * 10000) / 10000;
  return Number.isInteger(rounded) ? String(rounded) : String(rounded);
}

/**
 * Inverse Polygon Solver:
 * Given a target interior angle (regular), exterior angle (regular), or interior angle sum (convex),
 * derives n step-by-step in LaTeX and checks whether n is a valid integer >= 3.
 */
export function solveInversePolygon(
  mode: InversePolygonMode,
  inputValue: number,
): InversePolygonResult {
  if (!Number.isFinite(inputValue)) {
    return {
      mode,
      inputValue,
      valid: false,
      n: null,
      rawN: null,
      rawNFraction: null,
      stepsZh: [],
      stepsEn: [],
      verdictZh: "請輸入有效的正數角度。",
      verdictEn: "Please enter a valid positive angle.",
    };
  }

  const valStr = fmtNum(inputValue);

  if (mode === "interior") {
    if (inputValue <= 0 || inputValue >= 180) {
      return {
        mode,
        inputValue,
        valid: false,
        n: null,
        rawN: null,
        rawNFraction: null,
        stepsZh: [
          {
            label: "範圍檢查",
            tex: `0^\\circ < \\theta_{\\text{int}} < 180^\\circ`,
            note: `輸入值 ${valStr}° 不在凸多邊形內角範圍內。`,
          },
        ],
        stepsEn: [
          {
            label: "Domain check",
            tex: `0^\\circ < \\theta_{\\text{int}} < 180^\\circ`,
            note: `Input ${valStr}° is outside the convex interior angle range.`,
          },
        ],
        verdictZh: `無解：凸多邊形的每個內角必須嚴格介乎 0° 與 180° 之間（正多邊形至少為 60°）。`,
        verdictEn: `No solution: each interior angle of a convex polygon must lie strictly between 0° and 180° (at least 60° for a regular polygon).`,
      };
    }

    const ext = Math.round((180 - inputValue) * 10000) / 10000;
    const extStr = fmtNum(ext);
    const rawNFrac = simplifyFraction(360, ext, false);
    const rawN = rawNFrac.decimal;
    const isValid = rawNFrac.isInteger && rawN >= 3;

    const stepsZh: InverseStep[] = [
      {
        label: "1. 先求每個外角（DSE 快捷法）",
        tex: `\\theta_{\\text{ext}} = 180^\\circ - ${valStr}^\\circ = ${extStr}^\\circ`,
        note: "adj. ∠s on st. line（直線上的鄰角互補）",
      },
      {
        label: "2. 由外角和 360° 求 n",
        tex: `n = \\frac{360^\\circ}{${extStr}^\\circ} = ${rawNFrac.latex}${rawNFrac.isInteger ? "" : ` \\approx ${rawN.toFixed(2)}`}`,
        note: "ext. ∠ sum of polygon（外角和恆為 360°）",
      },
      {
        label: "3. 檢驗是否為 ≥ 3 的正整數",
        tex: isValid
          ? `n = ${rawNFrac.num} \\in \\mathbb{Z},\\; n \\ge 3 \\;\\checkmark`
          : `n = ${rawNFrac.latex} ${rawN < 3 ? "< 3" : "\\notin \\mathbb{Z}^+"} \\;\\times`,
      },
    ];

    const stepsEn: InverseStep[] = [
      {
        label: "1. Find each exterior angle (DSE shortcut)",
        tex: `\\theta_{\\text{ext}} = 180^\\circ - ${valStr}^\\circ = ${extStr}^\\circ`,
        note: "adj. ∠s on st. line",
      },
      {
        label: "2. Solve n from exterior angle sum 360°",
        tex: `n = \\frac{360^\\circ}{${extStr}^\\circ} = ${rawNFrac.latex}${rawNFrac.isInteger ? "" : ` \\approx ${rawN.toFixed(2)}`}`,
        note: "ext. ∠ sum of polygon",
      },
      {
        label: "3. Verify integer n ≥ 3",
        tex: isValid
          ? `n = ${rawNFrac.num} \\in \\mathbb{Z},\\; n \\ge 3 \\;\\checkmark`
          : `n = ${rawNFrac.latex} ${rawN < 3 ? "< 3" : "\\notin \\mathbb{Z}^+"} \\;\\times`,
      },
    ];

    return {
      mode,
      inputValue,
      valid: isValid,
      n: isValid ? rawNFrac.num : null,
      rawN,
      rawNFraction: rawNFrac,
      stepsZh,
      stepsEn,
      verdictZh: isValid
        ? `成立！每個內角為 ${valStr}° 的正多邊形是正 ${rawNFrac.num} 邊形。`
        : rawN < 3
          ? `不可能：解得 n ≈ ${rawN.toFixed(2)} < 3（正多邊形內角最小為正三角形的 60°）。`
          : `不可能：外角 ${extStr}° 不能整除 360°，解得 n = ${rawNFrac.plain} ≈ ${rawN.toFixed(2)} 不是整數，故不存在此正多邊形！`,
      verdictEn: isValid
        ? `Valid! A regular polygon with interior angle ${valStr}° has n = ${rawNFrac.num} sides.`
        : rawN < 3
          ? `Impossible: n ≈ ${rawN.toFixed(2)} < 3 (minimum interior angle of a regular polygon is 60°).`
          : `Impossible: ${extStr}° does not divide 360° evenly (n = ${rawNFrac.plain} ≈ ${rawN.toFixed(2)} is not an integer), so no such regular polygon exists!`,
    };
  }

  if (mode === "exterior") {
    if (inputValue <= 0 || inputValue >= 360) {
      return {
        mode,
        inputValue,
        valid: false,
        n: null,
        rawN: null,
        rawNFraction: null,
        stepsZh: [
          {
            label: "範圍檢查",
            tex: `0^\\circ < \\theta_{\\text{ext}} \\le 120^\\circ`,
            note: `輸入值 ${valStr}° 必須為正數且不大於 120°。`,
          },
        ],
        stepsEn: [
          {
            label: "Domain check",
            tex: `0^\\circ < \\theta_{\\text{ext}} \\le 120^\\circ`,
            note: `Input ${valStr}° must be positive and at most 120°.`,
          },
        ],
        verdictZh: "無解：正多邊形的每個外角必須介乎 0° 與 120° 之間。",
        verdictEn: "No solution: each exterior angle of a regular polygon must lie in (0°, 120°].",
      };
    }

    const rawNFrac = simplifyFraction(360, inputValue, false);
    const rawN = rawNFrac.decimal;
    const isValid = rawNFrac.isInteger && rawN >= 3;

    const stepsZh: InverseStep[] = [
      {
        label: "1. 套用正多邊形外角和公式",
        tex: `n \\times ${valStr}^\\circ = 360^\\circ`,
        note: "ext. ∠ sum of polygon（僅正多邊形每個外角相等）",
      },
      {
        label: "2. 解出邊數 n",
        tex: `n = \\frac{360^\\circ}{${valStr}^\\circ} = ${rawNFrac.latex}${rawNFrac.isInteger ? "" : ` \\approx ${rawN.toFixed(2)}`}`,
      },
      {
        label: "3. 檢驗是否為 ≥ 3 的正整數",
        tex: isValid
          ? `n = ${rawNFrac.num} \\in \\mathbb{Z},\\; n \\ge 3 \\;\\checkmark`
          : `n = ${rawNFrac.latex} ${rawN < 3 ? "< 3" : "\\notin \\mathbb{Z}^+"} \\;\\times`,
      },
    ];

    const stepsEn: InverseStep[] = [
      {
        label: "1. Apply exterior angle sum formula",
        tex: `n \\times ${valStr}^\\circ = 360^\\circ`,
        note: "ext. ∠ sum of polygon (equal exterior angles for regular polygons only)",
      },
      {
        label: "2. Solve for n",
        tex: `n = \\frac{360^\\circ}{${valStr}^\\circ} = ${rawNFrac.latex}${rawNFrac.isInteger ? "" : ` \\approx ${rawN.toFixed(2)}`}`,
      },
      {
        label: "3. Verify integer n ≥ 3",
        tex: isValid
          ? `n = ${rawNFrac.num} \\in \\mathbb{Z},\\; n \\ge 3 \\;\\checkmark`
          : `n = ${rawNFrac.latex} ${rawN < 3 ? "< 3" : "\\notin \\mathbb{Z}^+"} \\;\\times`,
      },
    ];

    return {
      mode,
      inputValue,
      valid: isValid,
      n: isValid ? rawNFrac.num : null,
      rawN,
      rawNFraction: rawNFrac,
      stepsZh,
      stepsEn,
      verdictZh: isValid
        ? `成立！每個外角為 ${valStr}° 的正多邊形是正 ${rawNFrac.num} 邊形（每個內角 ${fmtNum(180 - inputValue)}°）。`
        : rawN < 3
          ? `不可能：解得 n ≈ ${rawN.toFixed(2)} < 3（正多邊形外角最大為正三角形的 120°）。`
          : `不可能：${valStr}° 不能整除 360°，解得 n = ${rawNFrac.plain} ≈ ${rawN.toFixed(2)} 不是整數！`,
      verdictEn: isValid
        ? `Valid! A regular polygon with exterior angle ${valStr}° has n = ${rawNFrac.num} sides (interior angle ${fmtNum(180 - inputValue)}°).`
        : rawN < 3
          ? `Impossible: n ≈ ${rawN.toFixed(2)} < 3 (maximum exterior angle of a regular polygon is 120°).`
          : `Impossible: ${valStr}° does not divide 360° evenly (n = ${rawNFrac.plain} ≈ ${rawN.toFixed(2)} is not an integer)!`,
    };
  }

  // mode === "sum" (Interior angle sum of ANY convex n-gon)
  if (inputValue < 180) {
    return {
      mode,
      inputValue,
      valid: false,
      n: null,
      rawN: inputValue / 180 + 2,
      rawNFraction: simplifyFraction(inputValue + 360, 180, false),
      stepsZh: [
        {
          label: "範圍檢查",
          tex: `(n - 2) \\times 180^\\circ \\ge 180^\\circ`,
          note: "三角形內角和 180° 已是最小可能值。",
        },
      ],
      stepsEn: [
        {
          label: "Domain check",
          tex: `(n - 2) \\times 180^\\circ \\ge 180^\\circ`,
          note: "A triangle's 180° is the minimum interior angle sum.",
        },
      ],
      verdictZh: `無解：多邊形內角和必須為 180° 的正整數倍（至少 180°）。`,
      verdictEn: `No solution: the interior angle sum must be a positive multiple of 180° (at least 180°).`,
    };
  }

  const triFrac = simplifyFraction(inputValue, 180, false);
  const rawNFrac = simplifyFraction(inputValue + 360, 180, false);
  const rawN = rawNFrac.decimal;
  const isValid = rawNFrac.isInteger && rawN >= 3;

  const stepsZh: InverseStep[] = [
    {
      label: "1. 列出內角和方程（適用於任意凸多邊形）",
      tex: `(n - 2) \\times 180^\\circ = ${valStr}^\\circ`,
      note: "∠ sum of polygon（無需是正多邊形）",
    },
    {
      label: "2. 兩邊除以 180°",
      tex: `n - 2 = \\frac{${valStr}^\\circ}{180^\\circ} = ${triFrac.latex}${triFrac.isInteger ? "" : ` \\approx ${triFrac.decimal.toFixed(2)}`}`,
    },
    {
      label: "3. 移項求解並檢驗整數",
      tex: isValid
        ? `n = ${triFrac.num} + 2 = ${rawNFrac.num} \\in \\mathbb{Z} \\;\\checkmark`
        : `n = ${rawNFrac.latex} \\approx ${rawN.toFixed(2)} \\notin \\mathbb{Z}^+ \\;\\times`,
    },
  ];

  const stepsEn: InverseStep[] = [
    {
      label: "1. Set up angle sum equation (any convex polygon)",
      tex: `(n - 2) \\times 180^\\circ = ${valStr}^\\circ`,
      note: "∠ sum of polygon (does NOT need to be regular)",
    },
    {
      label: "2. Divide both sides by 180°",
      tex: `n - 2 = \\frac{${valStr}^\\circ}{180^\\circ} = ${triFrac.latex}${triFrac.isInteger ? "" : ` \\approx ${triFrac.decimal.toFixed(2)}`}`,
    },
    {
      label: "3. Solve for n and verify integer",
      tex: isValid
        ? `n = ${triFrac.num} + 2 = ${rawNFrac.num} \\in \\mathbb{Z} \\;\\checkmark`
        : `n = ${rawNFrac.latex} \\approx ${rawN.toFixed(2)} \\notin \\mathbb{Z}^+ \\;\\times`,
    },
  ];

  return {
    mode,
    inputValue,
    valid: isValid,
    n: isValid ? rawNFrac.num : null,
    rawN,
    rawNFraction: rawNFrac,
    stepsZh,
    stepsEn,
    verdictZh: isValid
      ? `成立！內角和為 ${valStr}° 的凸多邊形共有 n = ${rawNFrac.num} 條邊（可分為 ${triFrac.num} 個三角形）。`
      : `不可能：${valStr}° 不是 180° 的整數倍，解得 n = ${rawNFrac.plain} ≈ ${rawN.toFixed(2)} 不是整數！`,
    verdictEn: isValid
      ? `Valid! A convex polygon with interior angle sum ${valStr}° has n = ${rawNFrac.num} sides (${triFrac.num} triangles).`
      : `Impossible: ${valStr}° is not a multiple of 180° (n = ${rawNFrac.plain} ≈ ${rawN.toFixed(2)} is not an integer)!`,
  };
}
