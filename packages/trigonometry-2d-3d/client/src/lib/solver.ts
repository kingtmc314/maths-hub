/**
 * Polygon solver from partial edge/angle data.
 * Polygon sides s[i] join vertices i and (i+1)%n; angles A[i] are at vertex i.
 * Triangle formulas instead use opposite sides [a,b,c] for angles [A,B,C].
 *
 * Capabilities:
 * - Solves both valid branches (acute & obtuse) of the SSA ambiguous case.
 * - Generalizes convex polygon triangulation across all valid non-crossing diagonals
 *   (all fan triangulations + Catalan triangulations for n <= 8).
 * - Formats numbers cleanly without trailing zeros (e.g. 5.0000 -> 5, 3.5000 -> 3.5).
 * - Provides localized step headers and LaTeX in both Traditional Chinese (繁中) and English.
 */

export type ValueState = "given" | "solved" | "unknown";
export type SolverLang = "zh" | "en";

export interface PolygonValue {
  value: number | null;
  state: ValueState;
}

export type SolverLaw =
  | "cosine"
  | "sine"
  | "angle_sum"
  | "given"
  | "polygon_angle_sum"
  | "heron";

export const LAW_LABELS: Record<SolverLaw, { zh: string; en: string }> = {
  cosine: { zh: "餘弦定理", en: "Cosine Rule" },
  sine: { zh: "正弦定理", en: "Sine Rule" },
  heron: { zh: "海倫公式", en: "Heron's Formula" },
  angle_sum: { zh: "三角形內角和", en: "Angle Sum" },
  polygon_angle_sum: { zh: "多邊形內角和", en: "Polygon Angle Sum" },
  given: { zh: "已知條件", en: "Given" },
};

export interface SolverStep {
  law: SolverLaw;
  titleEn: string;
  titleZh: string;
  description: string;
  descriptionZh: string;
  latex: string;
  latexZh: string;
  result: string;
  solved: string;
  value: number;
}

export interface TriangleSolutionBranch {
  kind: "acute" | "obtuse";
  labelEn: string;
  labelZh: string;
  branchAngleLabel: string;
  branchAngleValue: number;
  sides: number[];
  angles: number[];
  steps: SolverStep[];
}

export interface PolygonSolutionBranch {
  kind: "acute" | "obtuse";
  labelEn: string;
  labelZh: string;
  branchAngleLabel: string;
  branchAngleValue: number;
  sides: PolygonValue[];
  angles: PolygonValue[];
  steps: SolverStep[];
  vertices: Array<{ x: number; y: number }>;
}

export interface SolverResult {
  sides: PolygonValue[];
  angles: PolygonValue[];
  steps: SolverStep[];
  success: boolean;
  isAmbiguous?: boolean;
  branches?: PolygonSolutionBranch[];
  ambiguousNote?: string;
  ambiguousNoteZh?: string;
  error?: string;
  vertices: Array<{ x: number; y: number }>;
}

// Success narrows to complete arrays; failures honestly retain unknown nulls.
export type TriangleSolverResult = {
  steps: SolverStep[];
  isAmbiguous?: boolean;
  branches?: TriangleSolutionBranch[];
  ambiguousNote?: string;
  ambiguousNoteZh?: string;
} & (
  | {
      success: true;
      sides: number[];
      angles: number[];
      error?: undefined;
      errorKind?: undefined;
    }
  | {
      success: false;
      sides: (number | null)[];
      angles: (number | null)[];
      error: string;
      errorKind: "invalid" | "insufficient" | "ambiguous";
    }
);

const DEG = Math.PI / 180;
const RAD = 180 / Math.PI;
const LENGTH_TOLERANCE = 1e-7;
const ANGLE_TOLERANCE = 1e-5; // Degrees, only for floating-point consistency checks.
const ROUND_OFF = 1e-12;

/**
 * Format a finite number up to `dp` decimal places while removing trailing zeros
 * and avoiding "-0" (e.g. 5.0000 -> "5", 3.5000 -> "3.5", 45.5800 -> "45.58").
 */
export function formatCleanNumber(n: number, dp = 4): string {
  if (!Number.isFinite(n)) return String(n);
  if (dp <= 0) {
    const rounded = Math.round(n);
    return Object.is(rounded, -0) ? "0" : String(rounded);
  }
  const fixed = n.toFixed(dp);
  const cleaned = fixed.replace(/(\.\d*?[1-9])0+$/, "$1").replace(/\.0+$/, "");
  return cleaned === "-0" ? "0" : cleaned;
}

function fmt(n: number, dp = 4): string {
  return formatCleanNumber(n, dp);
}

function validAngle(a: number): boolean {
  return Number.isFinite(a) && a > 0 && a < 180;
}

function sameLength(a: number, b: number): boolean {
  return (
    Math.abs(a - b) <= LENGTH_TOLERANCE * Math.max(Math.abs(a), Math.abs(b))
  );
}

function sameAngle(a: number, b: number): boolean {
  return Math.abs(a - b) <= ANGLE_TOLERANCE;
}

function validateValues(
  sides: (number | null)[],
  angles: (number | null)[]
): string | undefined {
  if (sides.some((s) => s !== null && (!Number.isFinite(s) || s <= 0))) {
    return "Invalid side length — every given side must be finite and greater than zero.";
  }
  if (angles.some((a) => a !== null && !validAngle(a))) {
    return "Invalid angle — angles must be finite and strictly between 0° and 180°. Only convex polygons are supported.";
  }
}

// Normalize before squaring, to avoid overflow with large but finite lengths.
function cosineAngle(sides: number[], i: number): number {
  const scale = Math.max(...sides);
  const c = sides[i] / scale;
  const a = sides[(i + 1) % 3] / scale;
  const b = sides[(i + 2) % 3] / scale;
  const cosine = (a * a + b * b - c * c) / (2 * a * b);
  // Only tiny round-off excursions may be corrected, never impossible geometry.
  if (
    !Number.isFinite(cosine) ||
    cosine < -1 - ROUND_OFF ||
    cosine > 1 + ROUND_OFF
  )
    return NaN;
  return Math.acos(Math.max(-1, Math.min(1, cosine))) * RAD;
}

function validateTriangle(
  sides: (number | null)[],
  angles: (number | null)[]
): string | undefined {
  const invalid = validateValues(sides, angles);
  if (invalid) return invalid;
  const knownAngles = angles.filter((a): a is number => a !== null);
  const sum = knownAngles.reduce((total, a) => total + a, 0);
  if (
    (knownAngles.length === 3 && !sameAngle(sum, 180)) ||
    (knownAngles.length < 3 && sum >= 180)
  ) {
    return "Invalid triangle angle sum — three angles must total 180°, and known partial angles must total less than 180°.";
  }
  if (sides.every((s): s is number => s !== null)) {
    const scale = Math.max(...sides);
    const normalized = sides.map((s) => s / scale).sort((a, b) => a - b);
    if (normalized[0] + normalized[1] <= normalized[2]) {
      return "Triangle inequality violated — the sum of any two sides must be greater than the third.";
    }
    for (let i = 0; i < 3; i++) {
      const expected = cosineAngle(sides, i);
      if (!validAngle(expected))
        return "Triangle is degenerate or too ill-conditioned to solve reliably.";
      if (angles[i] !== null && !sameAngle(angles[i]!, expected)) {
        return "Conflicting triangle data — given sides and angles do not describe the same triangle. Check the side opposite each angle.";
      }
    }
  }
  // Two angles fix the third, so all known side ratios can already be checked.
  if (knownAngles.length >= 2) {
    const fullAngles = [...angles];
    const missing = fullAngles.indexOf(null);
    if (missing >= 0) fullAngles[missing] = 180 - sum;
    for (let i = 0; i < 3; i++) {
      for (let j = i + 1; j < 3; j++) {
        if (sides[i] !== null && sides[j] !== null) {
          const expected =
            (sides[j]! * Math.sin(fullAngles[i]! * DEG)) /
            Math.sin(fullAngles[j]! * DEG);
          if (!sameLength(sides[i]!, expected)) {
            return "Conflicting triangle data — given side ratios disagree with the given angles (sine rule).";
          }
        }
      }
    }
  }
}

/** Build a localized Heron's formula area step for a solved triangle. */
export function buildHeronStep(
  sides: [number, number, number],
  sideLabels: [string, string, string] = ["a", "b", "c"],
  lang: SolverLang = "en"
): SolverStep {
  const [a, b, c] = sides;
  const [la, lb, lc] = sideLabels;
  const s = (a + b + c) / 2;
  const area = Math.sqrt(Math.max(0, s * (s - a) * (s - b) * (s - c)));
  const latexEn =
    `\\textbf{Heron's Formula:}\\quad s = \\dfrac{${la} + ${lb} + ${lc}}{2} = \\dfrac{${fmt(a)} + ${fmt(b)} + ${fmt(c)}}{2} = ${fmt(s)}` +
    `\\\\ \\Delta = \\sqrt{s(s-${la})(s-${lb})(s-${lc})} = \\sqrt{${fmt(s)}(${fmt(s - a)})(${fmt(s - b)})(${fmt(s - c)})} = ${fmt(area)}`;
  const latexZh =
    `\\textbf{海倫公式：}\\quad s = \\dfrac{${la} + ${lb} + ${lc}}{2} = \\dfrac{${fmt(a)} + ${fmt(b)} + ${fmt(c)}}{2} = ${fmt(s)}` +
    `\\\\ \\Delta = \\sqrt{s(s-${la})(s-${lb})(s-${lc})} = \\sqrt{${fmt(s)}(${fmt(s - a)})(${fmt(s - b)})(${fmt(s - c)})} = ${fmt(area)}`;
  const descEn = `Heron's formula: s = ${fmt(s)}, Area = ${fmt(area)}`;
  const descZh = `海倫公式：半周長 s = ${fmt(s)}，面積 = ${fmt(area)}`;
  return {
    law: "heron",
    titleEn: LAW_LABELS.heron.en,
    titleZh: LAW_LABELS.heron.zh,
    description: lang === "zh" ? descZh : descEn,
    descriptionZh: descZh,
    latex: lang === "zh" ? latexZh : latexEn,
    latexZh,
    result: `Δ = ${fmt(area)}`,
    solved: "Δ",
    value: area,
  };
}

/** Solve a triangle. Side a is opposite angle A, b opposite B, c opposite C. */
export function solveTriangle(
  sides: (number | null)[],
  angles: (number | null)[],
  labels: { sides: string[]; angles: string[] },
  lang: SolverLang = "en"
): TriangleSolverResult {
  const s = [...sides];
  const a = [...angles];
  const steps: SolverStep[] = [];
  let error: string | undefined;
  let errorKind: "invalid" | "insufficient" | "ambiguous" = "invalid";

  const fail = (
    message: string,
    kind: "invalid" | "insufficient" | "ambiguous" = "invalid"
  ): TriangleSolverResult => ({
    sides: s,
    angles: a,
    steps,
    success: false,
    error: message,
    errorKind: kind,
  });

  if (
    s.length !== 3 ||
    a.length !== 3 ||
    labels.sides.length !== 3 ||
    labels.angles.length !== 3
  ) {
    return fail(
      "Triangle input must contain exactly three sides, angles, and labels; use null for unknown values."
    );
  }
  const initialError = validateTriangle(s, a);
  if (initialError) return fail(initialError);

  const makeStep = (
    law: SolverLaw,
    titleEn: string,
    titleZh: string,
    descEn: string,
    descZh: string,
    latexEn: string,
    latexZh: string,
    result: string,
    solved: string,
    value: number
  ): SolverStep => ({
    law,
    titleEn,
    titleZh,
    description: lang === "zh" ? descZh : descEn,
    descriptionZh: descZh,
    latex: lang === "zh" ? latexZh : latexEn,
    latexZh,
    result,
    solved,
    value,
  });

  const known = () =>
    s.filter((v) => v !== null).length + a.filter((v) => v !== null).length;

  const tryAngleSum = () => {
    const ki = a.map((v, i) => (v !== null ? i : -1)).filter((i) => i >= 0);
    if (ki.length !== 2) return false;
    const ui = a.indexOf(null);
    const val = 180 - a[ki[0]]! - a[ki[1]]!;
    if (!validAngle(val)) {
      error = "Invalid triangle angle sum — no positive third angle remains.";
      return false;
    }
    a[ui] = val;
    const lbl = labels.angles[ui];
    const body =
      `\\angle ${lbl} = 180^\\circ - \\angle ${labels.angles[ki[0]]} - \\angle ${labels.angles[ki[1]]}` +
      ` = 180^\\circ - ${fmt(a[ki[0]]!, 2)}^\\circ - ${fmt(a[ki[1]]!, 2)}^\\circ = ${fmt(val, 2)}^\\circ`;
    steps.push(
      makeStep(
        "angle_sum",
        LAW_LABELS.angle_sum.en,
        LAW_LABELS.angle_sum.zh,
        `Angle sum: ∠${lbl} = 180° − ∠${labels.angles[ki[0]]} − ∠${labels.angles[ki[1]]}`,
        `三角形內角和：∠${lbl} = 180° − ∠${labels.angles[ki[0]]} − ∠${labels.angles[ki[1]]}`,
        `\\textbf{Angle Sum:}\\quad ${body}`,
        `\\textbf{三角形內角和：}\\quad ${body}`,
        `∠${lbl} = ${fmt(val, 2)}°`,
        lbl,
        val
      )
    );
    return true;
  };

  const tryCosine = () => {
    for (let ci = 0; ci < 3; ci++) {
      const ai = (ci + 1) % 3,
        bi = (ci + 2) % 3;
      if (
        s[ai] !== null &&
        s[bi] !== null &&
        a[ci] !== null &&
        s[ci] === null
      ) {
        const av = s[ai]!,
          bv = s[bi]!,
          Cv = a[ci]!;
        const scale = Math.max(av, bv);
        const cv =
          scale *
          Math.hypot(
            (av - bv) / scale,
            2 *
              Math.sqrt(av / scale) *
              Math.sqrt(bv / scale) *
              Math.sin((Cv * DEG) / 2)
          );
        if (!Number.isFinite(cv) || cv <= 0) {
          error =
            "Triangle side cannot be computed reliably from these values.";
          return false;
        }
        s[ci] = cv;
        const body =
          `${labels.sides[ci]}^2 = ${labels.sides[ai]}^2 + ${labels.sides[bi]}^2 - 2 \\cdot ${labels.sides[ai]} \\cdot ${labels.sides[bi]} \\cdot \\cos(\\angle ${labels.angles[ci]})` +
          `\\\\ ${labels.sides[ci]}^2 = ${fmt(av)}^2 + ${fmt(bv)}^2 - 2(${fmt(av)})(${fmt(bv)})\\cos(${fmt(Cv, 2)}^\\circ)` +
          `\\\\ ${labels.sides[ci]} = ${fmt(cv)}`;
        steps.push(
          makeStep(
            "cosine",
            LAW_LABELS.cosine.en,
            LAW_LABELS.cosine.zh,
            `Cosine rule: find ${labels.sides[ci]}`,
            `餘弦定理：求邊長 ${labels.sides[ci]}`,
            `\\textbf{Cosine Rule:}\\quad ${body}`,
            `\\textbf{餘弦定理：}\\quad ${body}`,
            `${labels.sides[ci]} = ${fmt(cv)}`,
            labels.sides[ci],
            cv
          )
        );
        return true;
      }
    }
    if (s.every((v): v is number => v !== null)) {
      for (let ci = 0; ci < 3; ci++) {
        if (a[ci] !== null) continue;
        const ai = (ci + 1) % 3,
          bi = (ci + 2) % 3;
        const Cv = cosineAngle(s, ci);
        if (!validAngle(Cv)) {
          error =
            "Triangle is degenerate or too ill-conditioned to solve reliably.";
          return false;
        }
        const cosC = Math.cos(Cv * DEG);
        a[ci] = Cv;
        const body =
          `\\cos(\\angle ${labels.angles[ci]}) = \\dfrac{${labels.sides[ai]}^2 + ${labels.sides[bi]}^2 - ${labels.sides[ci]}^2}{2 \\cdot ${labels.sides[ai]} \\cdot ${labels.sides[bi]}}` +
          `\\\\ \\cos(\\angle ${labels.angles[ci]}) = \\dfrac{${fmt(s[ai])}^2 + ${fmt(s[bi])}^2 - ${fmt(s[ci])}^2}{2(${fmt(s[ai])})(${fmt(s[bi])})} = ${fmt(cosC)}` +
          `\\\\ \\angle ${labels.angles[ci]} = \\cos^{-1}(${fmt(cosC)}) = ${fmt(Cv, 2)}^\\circ`;
        steps.push(
          makeStep(
            "cosine",
            LAW_LABELS.cosine.en,
            LAW_LABELS.cosine.zh,
            `Cosine rule: find ∠${labels.angles[ci]}`,
            `餘弦定理：求角 ∠${labels.angles[ci]}`,
            `\\textbf{Cosine Rule:}\\quad ${body}`,
            `\\textbf{餘弦定理：}\\quad ${body}`,
            `∠${labels.angles[ci]} = ${fmt(Cv, 2)}°`,
            labels.angles[ci],
            Cv
          )
        );
        return true;
      }
    }
    return false;
  };

  let ambiguousBranches: TriangleSolutionBranch[] | null = null;
  let ambiguousAngleLabel = "";

  const trySine = () => {
    for (let i = 0; i < 3; i++) {
      if (s[i] !== null || a[i] === null) continue;
      for (let j = 0; j < 3; j++) {
        if (j === i || s[j] === null || a[j] === null) continue;
        const sv = s[j]!,
          Av = a[i]!,
          Bv = a[j]!;
        const val = (sv * Math.sin(Av * DEG)) / Math.sin(Bv * DEG);
        if (!Number.isFinite(val) || val <= 0) {
          error =
            "Triangle side cannot be computed reliably from these values.";
          return false;
        }
        s[i] = val;
        const body =
          `\\dfrac{${labels.sides[i]}}{\\sin(\\angle ${labels.angles[i]})} = \\dfrac{${labels.sides[j]}}{\\sin(\\angle ${labels.angles[j]})}` +
          `\\\\ ${labels.sides[i]} = \\dfrac{${fmt(sv)} \\cdot \\sin(${fmt(Av, 2)}^\\circ)}{\\sin(${fmt(Bv, 2)}^\\circ)} = ${fmt(val)}`;
        steps.push(
          makeStep(
            "sine",
            LAW_LABELS.sine.en,
            LAW_LABELS.sine.zh,
            `Sine rule: find ${labels.sides[i]}`,
            `正弦定理：求邊長 ${labels.sides[i]}`,
            `\\textbf{Sine Rule:}\\quad ${body}`,
            `\\textbf{正弦定理：}\\quad ${body}`,
            `${labels.sides[i]} = ${fmt(val)}`,
            labels.sides[i],
            val
          )
        );
        return true;
      }
    }

    // SSA: asin yields acute and supplementary branches; solve BOTH when both are valid.
    for (let i = 0; i < 3; i++) {
      if (a[i] !== null || s[i] === null) continue;
      for (let j = 0; j < 3; j++) {
        if (j === i || s[j] === null || a[j] === null) continue;
        const si = s[i]!,
          sj = s[j]!,
          Aj = a[j]!;
        const sinI = (si / sj) * Math.sin(Aj * DEG);
        if (!Number.isFinite(sinI) || sinI <= 0 || sinI > 1 + ROUND_OFF) {
          error =
            "Impossible SSA data — the sine rule requires a sine greater than 1. Check the opposite side and angle.";
          return false;
        }
        // sin(30°) may be one ulp below 0.5; preserve exact tangency.
        const inverseInput =
          Math.abs(sinI - 1) <= Number.EPSILON * 8 ? 1 : Math.min(1, sinI);
        const acute = Math.asin(inverseInput) * RAD;
        const possible = [acute, 180 - acute].filter(
          (v, index, values) =>
            validAngle(v) &&
            Aj + v < 180 &&
            (index === 0 || Math.abs(v - values[0]) > 1e-10)
        );
        const candidates = possible.filter((Ai) => {
          const candidateAngles = [...a];
          candidateAngles[i] = Ai;
          return !validateTriangle(s, candidateAngles);
        });
        if (candidates.length === 0) {
          error =
            "Impossible SSA data — no triangle satisfies the given sides and angles.";
          return false;
        }
        if (candidates.length > 1) {
          // Solve BOTH branches completely (Branch 1 = acute, Branch 2 = obtuse)
          const sortedCands = [...candidates].sort((x, y) => x - y);
          const solvedBranches: TriangleSolutionBranch[] = [];
          for (let bIdx = 0; bIdx < sortedCands.length; bIdx++) {
            const Ai = sortedCands[bIdx];
            const kind: "acute" | "obtuse" = Ai < 90 ? "acute" : "obtuse";
            const branchNum = bIdx + 1;
            const branchAngles = [...a];
            branchAngles[i] = Ai;
            const inverseExpr =
              kind === "obtuse"
                ? `180^\\circ - \\sin^{-1}(${fmt(sinI)})`
                : `\\sin^{-1}(${fmt(sinI)})`;
            const body =
              `\\dfrac{\\sin(\\angle ${labels.angles[i]})}{${labels.sides[i]}} = \\dfrac{\\sin(\\angle ${labels.angles[j]})}{${labels.sides[j]}}` +
              `\\\\ \\sin(\\angle ${labels.angles[i]}) = \\dfrac{${fmt(si)} \\cdot \\sin(${fmt(Aj, 2)}^\\circ)}{${fmt(sj)}} = ${fmt(sinI)}` +
              `\\\\ \\angle ${labels.angles[i]}_${branchNum} = ${inverseExpr} = ${fmt(Ai, 2)}^\\circ`;
            const branchStep = makeStep(
              "sine",
              `Sine Rule (Branch ${branchNum} · ${kind === "acute" ? "Acute" : "Obtuse"})`,
              `正弦定理（解 ${branchNum}・${kind === "acute" ? "銳角" : "鈍角"}）`,
              `Sine rule (Branch ${branchNum}, ${kind}): ∠${labels.angles[i]} = ${fmt(Ai, 2)}°`,
              `正弦定理（解 ${branchNum}・${kind === "acute" ? "銳角" : "鈍角"}）：∠${labels.angles[i]} = ${fmt(Ai, 2)}°`,
              `\\textbf{Sine Rule (Case ${branchNum}, ${kind === "acute" ? "Acute" : "Obtuse"}):}\\quad ${body}`,
              `\\textbf{正弦定理（解 ${branchNum}・${kind === "acute" ? "銳角" : "鈍角"}）：}\\quad ${body}`,
              `∠${labels.angles[i]} = ${fmt(Ai, 2)}°`,
              labels.angles[i],
              Ai
            );
            const subRes = solveTriangle([...s], branchAngles, labels, lang);
            if (subRes.success) {
              solvedBranches.push({
                kind,
                labelEn: `Branch ${branchNum} (${kind === "acute" ? "Acute" : "Obtuse"}): ∠${labels.angles[i]} = ${fmt(Ai, 2)}°`,
                labelZh: `解 ${branchNum}（${kind === "acute" ? "銳角" : "鈍角"}）：∠${labels.angles[i]} = ${fmt(Ai, 2)}°`,
                branchAngleLabel: labels.angles[i],
                branchAngleValue: Ai,
                sides: subRes.sides,
                angles: subRes.angles,
                steps: [...steps, branchStep, ...subRes.steps],
              });
            }
          }
          if (solvedBranches.length === 2) {
            ambiguousBranches = solvedBranches;
            ambiguousAngleLabel = labels.angles[i];
            return true;
          }
          if (solvedBranches.length === 1) {
            s.splice(0, 3, ...solvedBranches[0].sides);
            a.splice(0, 3, ...solvedBranches[0].angles);
            steps.splice(0, steps.length, ...solvedBranches[0].steps);
            return true;
          }
          error =
            "Impossible SSA data — no triangle satisfies the given sides and angles.";
          return false;
        }

        const Ai = candidates[0];
        a[i] = Ai;
        const inverse =
          Ai > 90
            ? `180^\\circ - \\sin^{-1}(${fmt(sinI)})`
            : `\\sin^{-1}(${fmt(sinI)})`;
        const body =
          `\\dfrac{\\sin(\\angle ${labels.angles[i]})}{${labels.sides[i]}} = \\dfrac{\\sin(\\angle ${labels.angles[j]})}{${labels.sides[j]}}` +
          `\\\\ \\sin(\\angle ${labels.angles[i]}) = \\dfrac{${fmt(si)} \\cdot \\sin(${fmt(Aj, 2)}^\\circ)}{${fmt(sj)}} = ${fmt(sinI)}` +
          `\\\\ \\angle ${labels.angles[i]} = ${inverse} = ${fmt(Ai, 2)}^\\circ`;
        steps.push(
          makeStep(
            "sine",
            LAW_LABELS.sine.en,
            LAW_LABELS.sine.zh,
            `Sine rule: find ∠${labels.angles[i]} (unique SSA solution)`,
            `正弦定理：求角 ∠${labels.angles[i]}（唯一 SSA 解）`,
            `\\textbf{Sine Rule:}\\quad ${body}`,
            `\\textbf{正弦定理：}\\quad ${body}`,
            `∠${labels.angles[i]} = ${fmt(Ai, 2)}°`,
            labels.angles[i],
            Ai
          )
        );
        return true;
      }
    }
    return false;
  };

  let maxIter = 20;
  while (known() < 6 && maxIter-- > 0) {
    const prev = known();
    tryAngleSum() || tryCosine() || trySine();
    const foundBranches = ambiguousBranches as TriangleSolutionBranch[] | null;
    if (foundBranches) {
      const b1 = foundBranches[0];
      const b2 = foundBranches[1];
      return {
        success: true,
        isAmbiguous: true,
        sides: b1.sides,
        angles: b1.angles,
        steps: b1.steps,
        branches: foundBranches,
        ambiguousNote: `SSA Ambiguous Case — 2 valid triangles: ∠${ambiguousAngleLabel} = ${fmt(b1.branchAngleValue, 2)}° (acute) or ${fmt(b2.branchAngleValue, 2)}° (obtuse).`,
        ambiguousNoteZh: `SSA 兩解情況 — 共 2 個有效三角形：∠${ambiguousAngleLabel} = ${fmt(b1.branchAngleValue, 2)}°（銳角）或 ${fmt(b2.branchAngleValue, 2)}°（鈍角）。`,
      };
    }
    if (error) return fail(error, errorKind);
    const invalid = validateTriangle(s, a);
    if (invalid) return fail(invalid);
    if (known() === prev) break;
  }
  const finalError = validateTriangle(s, a);
  if (finalError) return fail(finalError);
  if (
    s.every((v): v is number => v !== null) &&
    a.every((v): v is number => v !== null)
  ) {
    return { sides: s, angles: a, steps, success: true, isAmbiguous: false };
  }
  return fail(
    "Insufficient data to solve triangle — provide SSS, SAS, ASA, AAS, or SSA including at least one side.",
    "insufficient"
  );
}

/** Reconstruct coordinates in boundary order; callers validate closure separately. */
export function reconstructVertices(
  sides: number[],
  angles: number[]
): Array<{ x: number; y: number }> {
  const n = sides.length;
  if (n < 3 || angles.length !== n || validateValues(sides, angles)) return [];
  const verts = [
    { x: 0, y: 0 },
    { x: sides[0], y: 0 },
  ];
  let dir = 0;
  for (let i = 1; i < n - 1; i++) {
    dir += Math.PI - angles[i] * DEG;
    const prev = verts[verts.length - 1];
    verts.push({
      x: prev.x + sides[i] * Math.cos(dir),
      y: prev.y + sides[i] * Math.sin(dir),
    });
  }
  return verts;
}

function validatePolygonAngles(angles: (number | null)[]): string | undefined {
  const target = (angles.length - 2) * 180;
  const known = angles.filter((a): a is number => a !== null);
  const sum = known.reduce((total, a) => total + a, 0);
  const missing = angles.length - known.length;
  if (
    (missing === 0 && !sameAngle(sum, target)) ||
    (missing > 0 && (sum >= target || target - sum >= missing * 180))
  ) {
    return `Invalid polygon angle sum — a convex ${angles.length}-gon must total ${target}°, with every angle between 0° and 180°.`;
  }
}

// A full array is not proof of a solution: the closing edge and both endpoint
// angles are not used by reconstructVertices, so measure them independently.
function validateReconstruction(
  sides: number[],
  angles: number[],
  vertices: Array<{ x: number; y: number }>,
  givenSides: (number | null)[],
  givenAngles: (number | null)[]
): string | undefined {
  const n = sides.length;
  if (
    vertices.length !== n ||
    vertices.some((p) => !Number.isFinite(p.x) || !Number.isFinite(p.y))
  ) {
    return "Polygon reconstruction is not finite; check the supplied values.";
  }
  const invalid =
    validateValues(sides, angles) || validatePolygonAngles(angles);
  if (invalid) return invalid;
  for (let i = 0; i < n; i++) {
    const prev = vertices[(i - 1 + n) % n],
      curr = vertices[i],
      next = vertices[(i + 1) % n];
    const edge = Math.hypot(next.x - curr.x, next.y - curr.y);
    if (
      !sameLength(edge, sides[i]) ||
      (givenSides[i] !== null && !sameLength(edge, givenSides[i]!))
    ) {
      return "Conflicting polygon data — reconstructed edges do not close with the supplied lengths. Check the closing side and interior angles.";
    }
    const ux = prev.x - curr.x,
      uy = prev.y - curr.y;
    const vx = next.x - curr.x,
      vy = next.y - curr.y;
    const turn = vx * uy - vy * ux;
    const angle = Math.atan2(Math.abs(turn), ux * vx + uy * vy) * RAD;
    if (
      turn <= 0 ||
      !sameAngle(angle, angles[i]) ||
      (givenAngles[i] !== null && !sameAngle(angle, givenAngles[i]!))
    ) {
      return "Conflicting polygon data — reconstructed interior angles disagree with the supplied angles, or the polygon is not convex.";
    }
  }
  // All other vertices must lie strictly to the left of every directed edge.
  // This also excludes self-intersecting polygons with locally positive turns.
  for (let i = 0; i < n; i++) {
    const p = vertices[i],
      q = vertices[(i + 1) % n];
    for (let j = 0; j < n; j++) {
      if (j === i || j === (i + 1) % n) continue;
      const r = vertices[j];
      if ((q.x - p.x) * (r.y - p.y) - (q.y - p.y) * (r.x - p.x) <= 0) {
        return "Polygon reconstruction is not a simple convex polygon; check vertex order and supplied angles.";
      }
    }
  }
}

// ─── General convex polygon triangulation ─────────────────────────────────────

type TriTuple = [number, number, number];

function segKey(u: number, v: number): string {
  return u < v ? `${u}-${v}` : `${v}-${u}`;
}

function triangulationKey(tris: TriTuple[]): string {
  return tris
    .map((t) => [...t].sort((a, b) => a - b).join(","))
    .sort()
    .join("|");
}

function fanTriangulation(n: number, origin: number): TriTuple[] {
  const tris: TriTuple[] = [];
  for (let k = 1; k < n - 1; k++) {
    tris.push([origin, (origin + k) % n, (origin + k + 1) % n]);
  }
  return tris;
}

/** Generate all valid non-crossing triangulations of a convex n-gon (fans first). */
function generateTriangulations(n: number): TriTuple[][] {
  const result: TriTuple[][] = [];
  const seen = new Set<string>();

  const add = (tris: TriTuple[]) => {
    const key = triangulationKey(tris);
    if (!seen.has(key)) {
      seen.add(key);
      result.push(tris);
    }
  };

  // Prioritize fan triangulations starting from vertex 0, then 1..n-1
  for (let origin = 0; origin < n; origin++) {
    add(fanTriangulation(n, origin));
  }

  // For n >= 6 and n <= 8, enumerate all remaining Catalan triangulations
  if (n >= 6 && n <= 8) {
    const recurse = (verts: number[]): TriTuple[][] => {
      if (verts.length === 3) return [[[verts[0], verts[1], verts[2]]]];
      const out: TriTuple[][] = [];
      const m = verts.length;
      for (let k = 1; k < m - 1; k++) {
        const tri: TriTuple = [verts[0], verts[k], verts[m - 1]];
        const leftList =
          k >= 2 ? recurse(verts.slice(0, k + 1)) : ([[]] as TriTuple[][]);
        const rightList =
          m - 1 - k >= 2 ? recurse(verts.slice(k)) : ([[]] as TriTuple[][]);
        for (const l of leftList) {
          for (const r of rightList) {
            out.push([tri, ...l, ...r]);
          }
        }
      }
      return out;
    };
    const allVerts = Array.from({ length: n }, (_, i) => i);
    for (const tris of recurse(allVerts)) {
      add(tris);
    }
  }

  return result;
}

function toPolygonValues(
  solved: (number | null)[],
  given: (number | null)[]
): PolygonValue[] {
  return solved.map((v, i) => ({
    value: v,
    state: given[i] != null ? "given" : v !== null ? "solved" : "unknown",
  }));
}

interface TriangulationSolveState {
  solvedSides: (number | null)[];
  solvedAngles: (number | null)[];
  diags: Map<string, number>;
  triAngles: Array<[number | null, number | null, number | null]>;
  steps: SolverStep[];
}

interface TriangulationAttempt {
  validSolutions: PolygonSolutionBranch[];
  fatalError?: string;
  partialSides: (number | null)[];
  partialAngles: (number | null)[];
  partialSteps: SolverStep[];
}

function cloneState(st: TriangulationSolveState): TriangulationSolveState {
  return {
    solvedSides: [...st.solvedSides],
    solvedAngles: [...st.solvedAngles],
    diags: new Map(st.diags),
    triAngles: st.triAngles.map(
      (a) => [a[0], a[1], a[2]] as [number | null, number | null, number | null]
    ),
    steps: [...st.steps],
  };
}

function sameSolution(
  a: PolygonSolutionBranch,
  b: PolygonSolutionBranch
): boolean {
  return (
    a.sides.length === b.sides.length &&
    a.sides.every(
      (sv, i) =>
        sv.value !== null &&
        b.sides[i].value !== null &&
        sameLength(sv.value, b.sides[i].value!)
    ) &&
    a.angles.every(
      (av, i) =>
        av.value !== null &&
        b.angles[i].value !== null &&
        sameAngle(av.value, b.angles[i].value!)
    )
  );
}

function solveWithTriangulation(
  tris: TriTuple[],
  vertexLabels: string[],
  inputSides: (number | null)[],
  inputAngles: (number | null)[],
  lang: SolverLang,
  initialState?: TriangulationSolveState,
  branchMeta?: {
    kind: "acute" | "obtuse";
    angleLabel: string;
    angleValue: number;
  },
  branchDepth = 0
): TriangulationAttempt {
  const n = vertexLabels.length;
  const st: TriangulationSolveState = initialState
    ? cloneState(initialState)
    : {
        solvedSides: Array.from({ length: n }, (_, i) => inputSides[i] ?? null),
        solvedAngles: Array.from(
          { length: n },
          (_, i) => inputAngles[i] ?? null
        ),
        diags: new Map<string, number>(),
        triAngles: tris.map(() => [null, null, null]),
        steps: [],
      };

  // Map boundary edges (i, (i+1)%n) -> boundary side index i
  const boundaryEdgeIndex = new Map<string, number>();
  for (let i = 0; i < n; i++) {
    boundaryEdgeIndex.set(segKey(i, (i + 1) % n), i);
  }

  // Build vertex -> incident triangle corners map
  const incident: Array<Array<{ t: number; c: 0 | 1 | 2 }>> = Array.from(
    { length: n },
    () => []
  );
  tris.forEach((tri, t) => {
    for (let c = 0; c < 3; c++) {
      incident[tri[c]].push({ t, c: c as 0 | 1 | 2 });
    }
  });

  const getSegment = (u: number, v: number): number | null => {
    const key = segKey(u, v);
    const bIdx = boundaryEdgeIndex.get(key);
    if (bIdx !== undefined) return st.solvedSides[bIdx];
    return st.diags.get(key) ?? null;
  };

  const setSegment = (u: number, v: number, value: number): boolean => {
    const key = segKey(u, v);
    const bIdx = boundaryEdgeIndex.get(key);
    if (bIdx !== undefined) {
      if (st.solvedSides[bIdx] === null) {
        st.solvedSides[bIdx] = value;
        return true;
      }
      return false;
    }
    if (!st.diags.has(key)) {
      st.diags.set(key, value);
      return true;
    }
    return false;
  };

  let fatalError: string | undefined;

  const applyPolygonAngleSum = () => {
    const invalid = validatePolygonAngles(st.solvedAngles);
    if (invalid) {
      fatalError = invalid;
      return false;
    }
    if (st.solvedAngles.filter((a) => a !== null).length !== n - 1) return false;
    const sum = st.solvedAngles.reduce<number>(
      (total, a) => total + (a ?? 0),
      0
    );
    const target = (n - 2) * 180;
    const ui = st.solvedAngles.indexOf(null);
    const val = target - sum;
    if (!validAngle(val)) {
      fatalError =
        "Invalid polygon angle sum — no valid missing angle remains.";
      return false;
    }
    st.solvedAngles[ui] = val;
    const latexEn =
      `\\textbf{Polygon Angle Sum:}\\quad \\sum \\angle_i = (${n}-2) \\times 180^\\circ = ${target}^\\circ` +
      `\\\\ \\angle ${vertexLabels[ui]} = ${target}^\\circ - ${fmt(sum, 2)}^\\circ = ${fmt(val, 2)}^\\circ`;
    const latexZh =
      `\\textbf{多邊形內角和：}\\quad \\sum \\angle_i = (${n}-2) \\times 180^\\circ = ${target}^\\circ` +
      `\\\\ \\angle ${vertexLabels[ui]} = ${target}^\\circ - ${fmt(sum, 2)}^\\circ = ${fmt(val, 2)}^\\circ`;
    const descEn = `Polygon angle sum: ∠${vertexLabels[ui]} = (${n}−2)×180° − (others)`;
    const descZh = `多邊形內角和：∠${vertexLabels[ui]} = (${n}−2)×180° − 其餘內角`;
    st.steps.push({
      law: "polygon_angle_sum",
      titleEn: LAW_LABELS.polygon_angle_sum.en,
      titleZh: LAW_LABELS.polygon_angle_sum.zh,
      description: lang === "zh" ? descZh : descEn,
      descriptionZh: descZh,
      latex: lang === "zh" ? latexZh : latexEn,
      latexZh,
      result: `∠${vertexLabels[ui]} = ${fmt(val, 2)}°`,
      solved: vertexLabels[ui],
      value: val,
    });
    return true;
  };

  const propagateVertexAngles = () => {
    let progress = false;
    for (let v = 0; v < n; v++) {
      const inc = incident[v];
      if (inc.length === 0) continue;
      const polyAngle = st.solvedAngles[v];

      if (inc.length === 1) {
        const { t, c } = inc[0];
        const part = st.triAngles[t][c];
        if (polyAngle !== null && part === null) {
          st.triAngles[t][c] = polyAngle;
          progress = true;
        } else if (polyAngle === null && part !== null) {
          st.solvedAngles[v] = part;
          progress = true;
        } else if (
          polyAngle !== null &&
          part !== null &&
          !sameAngle(polyAngle, part)
        ) {
          fatalError = `Conflicting polygon data — triangle angle disagrees with ∠${vertexLabels[v]}.`;
          return false;
        }
        continue;
      }

      const parts = inc.map(({ t, c }) => st.triAngles[t][c]);
      const missingCount = parts.filter((p) => p === null).length;
      const knownSum = parts.reduce<number>((sum, p) => sum + (p ?? 0), 0);

      if (missingCount === 0) {
        if (
          !validAngle(knownSum) ||
          (polyAngle !== null && !sameAngle(knownSum, polyAngle))
        ) {
          fatalError = `Conflicting polygon data — partial triangulation angles disagree with ∠${vertexLabels[v]}.`;
          return false;
        }
        if (polyAngle === null) {
          st.solvedAngles[v] = knownSum;
          const expr = (parts as number[])
            .map((p) => `${fmt(p, 2)}^\\circ`)
            .join(" + ");
          const latexEn = `\\textbf{Angle Sum:}\\quad \\angle ${vertexLabels[v]} = ${expr} = ${fmt(knownSum, 2)}^\\circ`;
          const latexZh = `\\textbf{分角相加：}\\quad \\angle ${vertexLabels[v]} = ${expr} = ${fmt(knownSum, 2)}^\\circ`;
          const descEn = `∠${vertexLabels[v]} = sum of split triangle angles`;
          const descZh = `∠${vertexLabels[v]} = 相鄰分割三角形的分角和`;
          st.steps.push({
            law: "angle_sum",
            titleEn: LAW_LABELS.angle_sum.en,
            titleZh: LAW_LABELS.angle_sum.zh,
            description: lang === "zh" ? descZh : descEn,
            descriptionZh: descZh,
            latex: lang === "zh" ? latexZh : latexEn,
            latexZh,
            result: `∠${vertexLabels[v]} = ${fmt(knownSum, 2)}°`,
            solved: vertexLabels[v],
            value: knownSum,
          });
          progress = true;
        }
      } else if (missingCount === 1 && polyAngle !== null) {
        const val = polyAngle - knownSum;
        if (!validAngle(val)) {
          fatalError = `Conflicting polygon data — ∠${vertexLabels[v]} leaves no valid angle for the adjacent triangle.`;
          return false;
        }
        const mIdx = parts.indexOf(null);
        const { t, c } = inc[mIdx];
        st.triAngles[t][c] = val;
        progress = true;
      }
    }
    return progress;
  };

  let pendingAmbiguousTri: {
    t: number;
    res: TriangleSolverResult;
  } | null = null;

  let maxIter = (n - 2) * 10;
  let progress = true;
  while (progress && !fatalError && maxIter-- > 0) {
    progress = false;
    pendingAmbiguousTri = null;
    if (applyPolygonAngleSum()) progress = true;
    if (propagateVertexAngles()) progress = true;
    if (fatalError) break;

    for (let t = 0; t < tris.length; t++) {
      const [v0, v1, v2] = tris[t];
      // Side opposite v0 is (v1, v2); opposite v1 is (v2, v0); opposite v2 is (v0, v1)
      const triSides: (number | null)[] = [
        getSegment(v1, v2),
        getSegment(v2, v0),
        getSegment(v0, v1),
      ];
      const triAngs: (number | null)[] = [
        st.triAngles[t][0],
        st.triAngles[t][1],
        st.triAngles[t][2],
      ];
      const triLabels = {
        sides: [
          `${vertexLabels[v1]}${vertexLabels[v2]}`,
          `${vertexLabels[v2]}${vertexLabels[v0]}`,
          `${vertexLabels[v0]}${vertexLabels[v1]}`,
        ],
        angles: [vertexLabels[v0], vertexLabels[v1], vertexLabels[v2]],
      };

      const res = solveTriangle(triSides, triAngs, triLabels, lang);
      if (!res.success && res.errorKind === "invalid") {
        fatalError = `Triangle ${vertexLabels[v0]}${vertexLabels[v1]}${vertexLabels[v2]}: ${res.error}`;
        break;
      }
      if (res.success && res.isAmbiguous && res.branches && res.branches.length > 1) {
        if (!pendingAmbiguousTri) pendingAmbiguousTri = { t, res };
        continue;
      }

      let triProgress = false;
      if (res.sides[0] !== null && setSegment(v1, v2, res.sides[0]))
        triProgress = true;
      if (res.sides[1] !== null && setSegment(v2, v0, res.sides[1]))
        triProgress = true;
      if (res.sides[2] !== null && setSegment(v0, v1, res.sides[2]))
        triProgress = true;
      for (let c = 0; c < 3; c++) {
        if (res.angles[c] !== null && st.triAngles[t][c] === null) {
          st.triAngles[t][c] = res.angles[c];
          triProgress = true;
        }
      }
      if (triProgress) {
        st.steps.push(...res.steps);
        progress = true;
      }
    }

    if (!fatalError && propagateVertexAngles()) progress = true;
  }

  if (!fatalError) {
    applyPolygonAngleSum();
    propagateVertexAngles();
  }

  const complete =
    !fatalError &&
    st.solvedSides.every((v): v is number => v !== null) &&
    st.solvedAngles.every((v): v is number => v !== null);

  if (complete) {
    const sidesNum = st.solvedSides as number[];
    const anglesNum = st.solvedAngles as number[];
    const verts = reconstructVertices(sidesNum, anglesNum);
    const valErr = validateReconstruction(
      sidesNum,
      anglesNum,
      verts,
      inputSides,
      inputAngles
    );
    if (!valErr) {
      const kind = branchMeta?.kind ?? "acute";
      const angleLabel = branchMeta?.angleLabel ?? vertexLabels[0];
      const angleValue = branchMeta?.angleValue ?? anglesNum[0];
      return {
        validSolutions: [
          {
            kind,
            labelEn: branchMeta
              ? `${kind === "acute" ? "Acute" : "Obtuse"} branch: ∠${angleLabel} = ${fmt(angleValue, 2)}°`
              : "Unique solution",
            labelZh: branchMeta
              ? `${kind === "acute" ? "銳角" : "鈍角"}解：∠${angleLabel} = ${fmt(angleValue, 2)}°`
              : "唯一解",
            branchAngleLabel: angleLabel,
            branchAngleValue: angleValue,
            sides: toPolygonValues(sidesNum, inputSides),
            angles: toPolygonValues(anglesNum, inputAngles),
            steps: st.steps,
            vertices: verts,
          },
        ],
        partialSides: st.solvedSides,
        partialAngles: st.solvedAngles,
        partialSteps: st.steps,
      };
    }
    return {
      validSolutions: [],
      fatalError: valErr,
      partialSides: st.solvedSides,
      partialAngles: st.solvedAngles,
      partialSteps: st.steps,
    };
  }

  // If deterministic propagation stalled on an SSA ambiguous triangle, try BOTH branches
  if (
    !fatalError &&
    pendingAmbiguousTri &&
    pendingAmbiguousTri.res.branches &&
    branchDepth < 2
  ) {
    const { t, res } = pendingAmbiguousTri;
    const [v0, v1, v2] = tris[t];
    const collected: PolygonSolutionBranch[] = [];
    let branchErr: string | undefined;

    for (const branch of res.branches!) {
      const forked = cloneState(st);
      const setForkSeg = (u: number, v: number, val: number) => {
        const key = segKey(u, v);
        const bIdx = boundaryEdgeIndex.get(key);
        if (bIdx !== undefined) {
          if (forked.solvedSides[bIdx] === null) forked.solvedSides[bIdx] = val;
        } else if (!forked.diags.has(key)) {
          forked.diags.set(key, val);
        }
      };
      setForkSeg(v1, v2, branch.sides[0]);
      setForkSeg(v2, v0, branch.sides[1]);
      setForkSeg(v0, v1, branch.sides[2]);
      forked.triAngles[t] = [
        branch.angles[0],
        branch.angles[1],
        branch.angles[2],
      ];
      forked.steps.push(...branch.steps);

      const sub = solveWithTriangulation(
        tris,
        vertexLabels,
        inputSides,
        inputAngles,
        lang,
        forked,
        {
          kind: branch.kind,
          angleLabel: branch.branchAngleLabel,
          angleValue: branch.branchAngleValue,
        },
        branchDepth + 1
      );
      for (const sol of sub.validSolutions) {
        if (!collected.some((existing) => sameSolution(existing, sol))) {
          collected.push(sol);
        }
      }
      if (!branchErr && sub.fatalError) branchErr = sub.fatalError;
    }

    if (collected.length > 0) {
      return {
        validSolutions: collected,
        partialSides: st.solvedSides,
        partialAngles: st.solvedAngles,
        partialSteps: st.steps,
      };
    }
    if (branchErr) fatalError = branchErr;
  }

  return {
    validSolutions: [],
    fatalError,
    partialSides: st.solvedSides,
    partialAngles: st.solvedAngles,
    partialSteps: st.steps,
  };
}

/** Main polygon solver; inputs and outputs are always in boundary order. */
export function solvePolygon(
  vertexLabels: string[],
  inputSides: (number | null)[],
  inputAngles: (number | null)[],
  lang: SolverLang = "en"
): SolverResult {
  const n = vertexLabels.length;
  if (n < 3)
    return {
      sides: [],
      angles: [],
      steps: [],
      success: false,
      error: "Need at least 3 vertices",
      vertices: [],
    };
  const steps: SolverStep[] = [];
  const solvedSides = Array.from(
    { length: n },
    (_, i) => inputSides[i] ?? null
  );
  const solvedAngles = Array.from(
    { length: n },
    (_, i) => inputAngles[i] ?? null
  );

  const finish = (error?: string): SolverResult => {
    const complete =
      solvedSides.every((v): v is number => v !== null) &&
      solvedAngles.every((v): v is number => v !== null);
    let vertices =
      !error && complete
        ? reconstructVertices(solvedSides as number[], solvedAngles as number[])
        : [];
    if (!error && complete)
      error = validateReconstruction(
        solvedSides as number[],
        solvedAngles as number[],
        vertices,
        inputSides,
        inputAngles
      );
    if (error) vertices = [];
    return {
      sides: toPolygonValues(solvedSides, inputSides),
      angles: toPolygonValues(solvedAngles, inputAngles),
      steps,
      success: complete && !error,
      error:
        error ??
        (complete
          ? undefined
          : "Insufficient data — please provide more sides or angles."),
      vertices,
    };
  };

  if (inputSides.length !== n || inputAngles.length !== n) {
    return finish(
      "Polygon input must contain one side and angle per vertex; use null for unknown values."
    );
  }
  const initialError =
    validateValues(solvedSides, solvedAngles) ||
    validatePolygonAngles(solvedAngles);
  if (initialError) return finish(initialError);

  if (n === 3) {
    const sideLabels = vertexLabels.map(
      (label, i) => `${label}${vertexLabels[(i + 1) % n]}`
    );
    // Boundary [AB,BC,CA] -> opposite [BC,CA,AB], then map back.
    const res = solveTriangle(
      [inputSides[1], inputSides[2], inputSides[0]],
      inputAngles,
      {
        sides: [sideLabels[1], sideLabels[2], sideLabels[0]],
        angles: vertexLabels,
      },
      lang
    );

    if (res.success && res.isAmbiguous && res.branches && res.branches.length > 1) {
      const polyBranches: PolygonSolutionBranch[] = [];
      for (const b of res.branches) {
        const bSides = [b.sides[2], b.sides[0], b.sides[1]];
        const bAngles = [...b.angles];
        const verts = reconstructVertices(bSides, bAngles);
        const valErr = validateReconstruction(
          bSides,
          bAngles,
          verts,
          inputSides,
          inputAngles
        );
        if (!valErr) {
          polyBranches.push({
            kind: b.kind,
            labelEn: b.labelEn,
            labelZh: b.labelZh,
            branchAngleLabel: b.branchAngleLabel,
            branchAngleValue: b.branchAngleValue,
            sides: toPolygonValues(bSides, inputSides),
            angles: toPolygonValues(bAngles, inputAngles),
            steps: b.steps,
            vertices: verts,
          });
        }
      }
      if (polyBranches.length > 0) {
        const primary = polyBranches[0];
        return {
          sides: primary.sides,
          angles: primary.angles,
          steps: primary.steps,
          success: true,
          isAmbiguous: polyBranches.length > 1,
          branches: polyBranches.length > 1 ? polyBranches : undefined,
          ambiguousNote:
            polyBranches.length > 1 ? res.ambiguousNote : undefined,
          ambiguousNoteZh:
            polyBranches.length > 1 ? res.ambiguousNoteZh : undefined,
          vertices: primary.vertices,
        };
      }
    }

    solvedSides.splice(0, 3, res.sides[2], res.sides[0], res.sides[1]);
    solvedAngles.splice(0, 3, ...res.angles);
    steps.push(...res.steps);
    return finish(res.error);
  }

  if (solvedSides.every((s): s is number => s !== null)) {
    const scale = Math.max(...solvedSides);
    if (solvedSides.reduce((sum, s) => sum + s / scale, 0) <= 2) {
      return finish(
        "Polygon inequality violated — the longest side must be shorter than the sum of the other sides."
      );
    }
  }

  // Try all valid triangulations (all fan origins first, then general Catalan triangulations)
  const triangulations = generateTriangulations(n);
  let firstFatalError: string | undefined;
  let bestPartial: TriangulationAttempt | null = null;
  let bestPartialScore = -1;

  for (const tris of triangulations) {
    const attempt = solveWithTriangulation(
      tris,
      vertexLabels,
      inputSides,
      inputAngles,
      lang
    );

    if (attempt.validSolutions.length > 0) {
      const sorted = [...attempt.validSolutions].sort((a, b) =>
        a.kind === b.kind ? 0 : a.kind === "acute" ? -1 : 1
      );
      const primary = sorted[0];
      const isAmbiguous = sorted.length > 1;
      const branches = isAmbiguous
        ? sorted.map((sol, idx) => ({
            ...sol,
            labelEn: `Branch ${idx + 1} (${sol.kind === "acute" ? "Acute" : "Obtuse"}): ∠${sol.branchAngleLabel} = ${fmt(sol.branchAngleValue, 2)}°`,
            labelZh: `解 ${idx + 1}（${sol.kind === "acute" ? "銳角" : "鈍角"}）：∠${sol.branchAngleLabel} = ${fmt(sol.branchAngleValue, 2)}°`,
          }))
        : undefined;
      return {
        sides: primary.sides,
        angles: primary.angles,
        steps: primary.steps,
        success: true,
        isAmbiguous,
        branches,
        ambiguousNote: isAmbiguous
          ? `SSA Ambiguous Case — ${sorted.length} valid convex polygons found.`
          : undefined,
        ambiguousNoteZh: isAmbiguous
          ? `SSA 兩解情況 — 共找到 ${sorted.length} 個有效凸多邊形。`
          : undefined,
        vertices: primary.vertices,
      };
    }

    if (attempt.fatalError && !firstFatalError) {
      firstFatalError = attempt.fatalError;
    }

    const score =
      attempt.partialSides.filter((v) => v !== null).length +
      attempt.partialAngles.filter((v) => v !== null).length;
    if (score > bestPartialScore) {
      bestPartialScore = score;
      bestPartial = attempt;
    }
  }

  if (bestPartial) {
    solvedSides.splice(0, n, ...bestPartial.partialSides);
    solvedAngles.splice(0, n, ...bestPartial.partialAngles);
    steps.push(...bestPartial.partialSteps);
  }
  return finish(firstFatalError);
}
