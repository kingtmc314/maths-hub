import { useState, useCallback, useMemo } from "react";
import { useLanguage } from "@/contexts/LanguageContext";
import MathCellInput from "@/components/MathCellInput";
import StepDisplay from "@/components/StepDisplay";
import KatexRenderer from "@/components/KatexRenderer";
import PracticePanel from "@/components/PracticePanel";
import { solveLinearSystem, type SystemResult } from "@/lib/linearSystem";
import { matInverse, type MatrixResult } from "@/lib/matrixMath";
import { ratToLatex, ratAugLatex } from "@/lib/rational";
import {
  Phase20systemsDecimal,
  Phase20systemsInverseSteps,
  type Phase20systemsStep,
} from "@/lib/Phase20systems";
import {
  buildSystemTeaching,
  customizeSystemSteps,
  defaultSystemVariables,
  validateSystemVariables,
  SYSTEM_PRESETS,
} from "@/lib/systemTeaching";
import {
  analyzeParametricSystem,
  hasSymbolicK,
  PARAMETRIC_SYSTEM_PRESETS,
  type ParametricSystemAnalysis,
} from "@/lib/parametricSystem";
import { generateLinearSystemQuestion } from "@/lib/practiceGenerator";
import { Button } from "@/components/ui/button";
import {
  AlertCircle,
  CheckCircle2,
  Infinity,
  Lightbulb,
  Sparkles,
  XCircle,
} from "lucide-react";

type PlaybackPosition = { index: number; mode: "all" | "playback" };
type SolvedInput = {
  coefficients: number[][];
  constants: number[];
  names: string[];
  result: SystemResult;
  inverse: MatrixResult | null;
};

const initialPosition: PlaybackPosition = { index: -1, mode: "all" };

function resizeNumGrid(prev: number[][], rows: number, cols: number): number[][] {
  return Array.from({ length: rows }, (_, r) =>
    Array.from({ length: cols }, (_, c) => prev[r]?.[c] ?? 0)
  );
}

function resizeRawGrid(prev: string[][], rows: number, cols: number): string[][] {
  return Array.from({ length: rows }, (_, r) =>
    Array.from({ length: cols }, (_, c) => prev[r]?.[c] ?? "0")
  );
}

function resizeNumVec(prev: number[], len: number): number[] {
  return Array.from({ length: len }, (_, i) => prev[i] ?? 0);
}

function resizeRawVec(prev: string[], len: number): string[] {
  return Array.from({ length: len }, (_, i) => prev[i] ?? "0");
}

function Lines2DPreview({
  A,
  b,
  result,
  varLabels,
  zh,
}: {
  A: number[][];
  b: number[];
  result: SystemResult;
  varLabels: string[];
  zh: boolean;
}) {
  if (A.length !== 2 || A[0].length !== 2) return null;
  const sol = result.type === "unique" && result.solution ? result.solution : null;
  const cx = sol ? sol[0] : 0;
  const cy = sol ? sol[1] : 0;
  const span = Math.max(5, Math.ceil(Math.max(Math.abs(cx), Math.abs(cy)) * 1.6) + 2);
  const minX = cx - span;
  const maxX = cx + span;
  const minY = cy - span;
  const maxY = cy + span;
  const W = 380;
  const H = 260;
  const pad = 28;
  const sx = (x: number) => pad + ((x - minX) / (maxX - minX)) * (W - 2 * pad);
  const sy = (y: number) => H - pad - ((y - minY) / (maxY - minY)) * (H - 2 * pad);

  function lineSegment(a: number, c: number, d: number) {
    // a*x + c*y = d
    const pts: Array<[number, number]> = [];
    if (Math.abs(c) > 1e-12) {
      pts.push([minX, (d - a * minX) / c], [maxX, (d - a * maxX) / c]);
    } else if (Math.abs(a) > 1e-12) {
      const x = d / a;
      pts.push([x, minY], [x, maxY]);
    }
    return pts;
  }

  const l1 = lineSegment(A[0][0], A[0][1], b[0]);
  const l2 = lineSegment(A[1][0], A[1][1], b[1]);

  const gridStep = span > 12 ? 5 : span > 6 ? 2 : 1;
  const gxMin = Math.ceil(minX / gridStep) * gridStep;
  const gyMin = Math.ceil(minY / gridStep) * gridStep;
  const gridXs: number[] = [];
  for (let x = gxMin; x <= maxX; x += gridStep) gridXs.push(x);
  const gridYs: number[] = [];
  for (let y = gyMin; y <= maxY; y += gridStep) gridYs.push(y);

  function fmtEq(a: number, c: number, d: number) {
    const f = (n: number) => Number(n.toFixed(2)).toString();
    const xPart = Math.abs(a) < 1e-9 ? "" : `${a === 1 ? "" : a === -1 ? "−" : f(a)}${varLabels[0]}`;
    const ySign = c >= 0 ? (xPart ? " + " : "") : (xPart ? " − " : "−");
    const yAbs = Math.abs(c);
    const yPart = yAbs < 1e-9 ? "" : `${ySign}${yAbs === 1 ? "" : f(yAbs)}${varLabels[1]}`;
    return `${xPart}${yPart || "0"} = ${f(d)}`;
  }

  const eq1 = fmtEq(A[0][0], A[0][1], b[0]);
  const eq2 = fmtEq(A[1][0], A[1][1], b[1]);
  const solLabel = sol ? `(${Number(sol[0].toFixed(2))}, ${Number(sol[1].toFixed(2))})` : "";
  const solX = sol ? sx(sol[0]) : 0;
  const solY = sol ? sy(sol[1]) : 0;
  const pillW = Math.max(58, solLabel.length * 7.2 + 16);
  const pillX = solX + pillW + 18 > W ? solX - pillW - 12 : solX + 12;
  const pillY = Math.max(22, Math.min(H - 36, solY - 26));

  return (
    <div className="rounded-xl border border-slate-200/90 bg-gradient-to-br from-[#f8fafc] to-[#ffffff] p-3 space-y-2 shadow-[0_2px_8px_rgba(15,23,42,0.04)]">
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
        <div className="flex items-center gap-2">
          <span className="font-bold text-slate-800">
            {zh ? "2D 直線幾何解讀" : "2D Line Geometry"}
          </span>
          <span className="inline-flex items-center gap-1 rounded-full bg-teal-50 px-2 py-0.5 font-mono text-[11px] font-semibold text-teal-800 border border-teal-200">
            <i className="h-2 w-2 rounded-full bg-teal-600" />
            L₁: {eq1}
          </span>
          <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 px-2 py-0.5 font-mono text-[11px] font-semibold text-amber-800 border border-amber-200">
            <i className="h-2 w-2 rounded-full bg-amber-600" />
            L₂: {eq2}
          </span>
        </div>
        <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-semibold text-slate-600">
          {result.type === "unique"
            ? zh ? "兩線相交於唯一解" : "Unique intersection"
            : result.type === "infinite"
              ? zh ? "兩線重合（無限多解）" : "Coincident (infinite)"
              : zh ? "兩線平行（無解）" : "Parallel (no solution)"}
        </span>
      </div>
      <svg viewBox={`0 0 ${W} ${H}`} className="w-full max-h-[250px] rounded-lg border border-slate-200 bg-[#fbfdff]">
        <defs>
          <clipPath id="sys2d-clip">
            <rect x={pad} y={pad} width={W - 2 * pad} height={H - 2 * pad} />
          </clipPath>
        </defs>
        {/* Crisp coordinate grid */}
        {gridXs.map((x) => (
          <g key={`gx-${x}`}>
            <line
              x1={sx(x)}
              y1={pad}
              x2={sx(x)}
              y2={H - pad}
              stroke={x === 0 ? "#64748b" : "#e2e8f0"}
              strokeWidth={x === 0 ? 1.6 : 0.9}
            />
            {x !== 0 && sx(x) > pad + 10 && sx(x) < W - pad - 10 && (
              <text
                x={sx(x)}
                y={minY <= 0 && maxY >= 0 ? Math.min(H - pad + 14, Math.max(pad + 12, sy(0) + 14)) : H - pad + 14}
                textAnchor="middle"
                fontSize="9.5"
                fill="#64748b"
                fontFamily="IBM Plex Mono, monospace"
              >
                {x}
              </text>
            )}
          </g>
        ))}
        {gridYs.map((y) => (
          <g key={`gy-${y}`}>
            <line
              x1={pad}
              y1={sy(y)}
              x2={W - pad}
              y2={sy(y)}
              stroke={y === 0 ? "#64748b" : "#e2e8f0"}
              strokeWidth={y === 0 ? 1.6 : 0.9}
            />
            {y !== 0 && sy(y) > pad + 10 && sy(y) < H - pad - 10 && (
              <text
                x={minX <= 0 && maxX >= 0 ? Math.max(pad - 6, Math.min(W - pad - 12, sx(0) - 7)) : pad - 6}
                y={sy(y) + 3.5}
                textAnchor="end"
                fontSize="9.5"
                fill="#64748b"
                fontFamily="IBM Plex Mono, monospace"
              >
                {y}
              </text>
            )}
          </g>
        ))}
        <rect x={pad} y={pad} width={W - 2 * pad} height={H - 2 * pad} fill="none" stroke="#cbd5e1" strokeWidth="1" />
        {/* Clipped equation lines */}
        <g clipPath="url(#sys2d-clip)">
          {l1.length === 2 && (
            <line
              x1={sx(l1[0][0])}
              y1={sy(l1[0][1])}
              x2={sx(l1[1][0])}
              y2={sy(l1[1][1])}
              stroke="#0d9488"
              strokeWidth="3"
              strokeLinecap="round"
            />
          )}
          {l2.length === 2 && (
            <line
              x1={sx(l2[0][0])}
              y1={sy(l2[0][1])}
              x2={sx(l2[1][0])}
              y2={sy(l2[1][1])}
              stroke="#ea580c"
              strokeWidth="3"
              strokeLinecap="round"
              strokeDasharray={result.type === "infinite" ? "8 5" : undefined}
            />
          )}
        </g>
        {sol && (
          <g>
            <circle cx={solX} cy={solY} r="10" fill="rgba(225, 29, 72, 0.18)" />
            <circle cx={solX} cy={solY} r="5.2" fill="#e11d48" stroke="#ffffff" strokeWidth="2" />
            <rect
              x={pillX}
              y={pillY}
              width={pillW}
              height={22}
              rx={7}
              fill="#ffffff"
              fillOpacity="0.96"
              stroke="#e11d48"
              strokeWidth="1.4"
            />
            <text
              x={pillX + pillW / 2}
              y={pillY + 14.5}
              textAnchor="middle"
              fontSize="11.5"
              fontWeight="700"
              fill="#be123c"
              fontFamily="IBM Plex Mono, monospace"
            >
              {solLabel}
            </text>
          </g>
        )}
        <text x={W - pad + 6} y={minY <= 0 && maxY >= 0 ? sy(0) + 4 : H - pad} fontSize="11.5" fontWeight="700" fill="#334155" fontFamily="IBM Plex Mono, monospace">
          {varLabels[0]}
        </text>
        <text x={minX <= 0 && maxX >= 0 ? sx(0) + 6 : pad} y={pad - 8} fontSize="11.5" fontWeight="700" fill="#334155" fontFamily="IBM Plex Mono, monospace">
          {varLabels[1]}
        </text>
      </svg>
    </div>
  );
}

function DerivationContext({
  steps,
  position,
  lang,
  columns,
}: {
  steps: Phase20systemsStep[];
  position: PlaybackPosition;
  lang: "zh" | "en";
  columns: string;
}) {
  const index =
    position.mode === "all"
      ? steps.length - 1
      : Math.max(0, Math.min(position.index, steps.length - 1));
  const current = steps[index];
  if (!current) return null;
  return (
    <div className="min-w-0 rounded-xl border border-primary/20 bg-primary/5 p-3 space-y-1.5">
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
        <span className="font-semibold text-primary">{current.phase}</span>
        <span className="font-mono text-muted-foreground">
          {position.mode === "all"
            ? lang === "zh" ? "最終狀態" : "Final state"
            : `${index + 1} / ${steps.length}`}
        </span>
      </div>
      <p className="text-xs leading-relaxed text-muted-foreground">{current.description}</p>
      {current.snapshotLatex && (
        <div className="overflow-x-auto py-0.5">
          <p className="text-[11px] text-muted-foreground mb-1">{columns}</p>
          <KatexRenderer latex={current.snapshotLatex} displayMode />
        </div>
      )}
    </div>
  );
}

export default function LinearSystemPage() {
  const { t, lang } = useLanguage();
  const zh = lang === "zh";
  const genQuestion = useCallback(() => generateLinearSystemQuestion(lang), [lang]);

  const [workspaceTab, setWorkspaceTab] = useState<"calc" | "practice">("calc");
  const [rightTab, setRightTab] = useState<"summary" | "cramer" | "gaussian" | "inverse">("summary");

  const [numEq, setNumEq] = useState(2);
  const [numVar, setNumVar] = useState(2);
  const [coeffs, setCoeffs] = useState<number[][]>([[2, 1], [1, -1]]);
  const [consts, setConsts] = useState<number[]>([5, 1]);
  const [rawCoeffs, setRawCoeffs] = useState<string[][]>([["2", "1"], ["1", "-1"]]);
  const [rawConsts, setRawConsts] = useState<string[]>(["5", "1"]);
  const [rawNames, setRawNames] = useState(["x", "y"]);

  const [solvedInput, setSolvedInput] = useState<SolvedInput | null>(() => {
    const A = [[2, 1], [1, -1]];
    const b = [5, 1];
    return {
      coefficients: A,
      constants: b,
      names: ["x", "y"],
      result: solveLinearSystem(A, b),
      inverse: matInverse(A),
    };
  });
  const [paramAnalysis, setParamAnalysis] = useState<ParametricSystemAnalysis | null>(null);
  const [runId, setRunId] = useState(1);
  const [primaryPosition, setPrimaryPosition] = useState<PlaybackPosition>(initialPosition);
  const [gaussianPosition, setGaussianPosition] = useState<PlaybackPosition>(initialPosition);
  const [inversePosition, setInversePosition] = useState<PlaybackPosition>(initialPosition);
  const [error, setError] = useState<string | null>(null);

  const onPrimaryStepChange = useCallback(
    (index: number, mode: "all" | "playback") => {
      setPrimaryPosition((previous) =>
        previous.index === index && previous.mode === mode ? previous : { index, mode }
      );
    },
    []
  );
  const onGaussianStepChange = useCallback(
    (index: number, mode: "all" | "playback") => {
      setGaussianPosition((previous) =>
        previous.index === index && previous.mode === mode ? previous : { index, mode }
      );
    },
    []
  );
  const onInverseStepChange = useCallback(
    (index: number, mode: "all" | "playback") => {
      setInversePosition((previous) =>
        previous.index === index && previous.mode === mode ? previous : { index, mode }
      );
    },
    []
  );

  const validated = useMemo(() => validateSystemVariables(rawNames, numVar), [rawNames, numVar]);
  const variables = validated.valid ? validated.variables : defaultSystemVariables(numVar);
  const isSymbolic = useMemo(() => hasSymbolicK(rawCoeffs, rawConsts), [rawCoeffs, rawConsts]);

  const teaching = useMemo(
    () =>
      solvedInput
        ? buildSystemTeaching(
            solvedInput.coefficients,
            solvedInput.constants,
            lang,
            solvedInput.names,
            solvedInput.result
          )
        : null,
    [solvedInput, lang]
  );

  const inverseSteps = useMemo(() => {
    if (!solvedInput || !teaching) return [];
    const steps = customizeSystemSteps(
      Phase20systemsInverseSteps(
        solvedInput.inverse,
        solvedInput.coefficients,
        solvedInput.constants,
        lang
      ),
      teaching.variables,
      teaching.parameters
    );
    steps[0] = { ...teaching.gaussianSteps[0], snapshotLatex: undefined };
    steps[1] = { ...teaching.gaussianSteps[1], snapshotLatex: undefined };
    return steps;
  }, [solvedInput, teaching, lang]);

  const result = teaching?.result;
  const taxonomy = teaching?.taxonomy;
  const columns =
    (zh ? "係數直欄依序對應：" : "Columns: ") +
    variables.map((v) => v.label).join(", ") +
    (zh ? "；右側為常數 b。" : "; RHS is b.");

  function invalidateResult() {
    setSolvedInput(null);
    setParamAnalysis(null);
    setError(null);
    setPrimaryPosition(initialPosition);
    setGaussianPosition(initialPosition);
    setInversePosition(initialPosition);
  }

  function resizeSystem(eq: number, vr: number) {
    setNumEq(eq);
    setNumVar(vr);
    setCoeffs((prev) => resizeNumGrid(prev, eq, vr));
    setRawCoeffs((prev) => resizeRawGrid(prev, eq, vr));
    setConsts((prev) => resizeNumVec(prev, eq));
    setRawConsts((prev) => resizeRawVec(prev, eq));
    setRawNames((prev) => {
      const defaults = vr <= 3 ? ["x", "y", "z"] : Array.from({ length: vr }, (_, i) => `x${i + 1}`);
      return Array.from({ length: vr }, (_, i) => prev[i] ?? defaults[i] ?? `x${i + 1}`);
    });
    invalidateResult();
  }

  function handleCoeffChange(r: number, c: number, val: number, raw: string) {
    setCoeffs((prev) =>
      prev.map((row, ri) => row.map((cell, ci) => (ri === r && ci === c ? val : cell)))
    );
    setRawCoeffs((prev) =>
      prev.map((row, ri) => row.map((cell, ci) => (ri === r && ci === c ? raw : cell)))
    );
    invalidateResult();
  }

  function handleConstChange(r: number, val: number, raw: string) {
    setConsts((prev) => prev.map((value, i) => (i === r ? val : value)));
    setRawConsts((prev) => prev.map((value, i) => (i === r ? raw : value)));
    invalidateResult();
  }

  function handleSolve() {
    invalidateResult();
    if (!validated.valid) {
      setError(zh ? "未知數名稱無效或重複。" : "Unknown variable names are invalid or duplicate.");
      return;
    }

    if (hasSymbolicK(rawCoeffs, rawConsts)) {
      const analysis = analyzeParametricSystem(rawCoeffs, rawConsts);
      if ("error" in analysis) {
        setError(analysis.error);
        return;
      }
      setParamAnalysis(analysis);
      setRightTab("summary");
      return;
    }

    try {
      if (![...coeffs.flat(), ...consts].every(Number.isFinite)) {
        throw new Error("Invalid input");
      }
      const coefficients = coeffs.map((row) => [...row]);
      const constants = [...consts];
      const res = solveLinearSystem(coefficients, constants);
      buildSystemTeaching(coefficients, constants, lang, rawNames, res);
      let inverse: MatrixResult | null = null;
      if (numEq === numVar) {
        try {
          inverse = matInverse(coefficients);
        } catch {
          inverse = { steps: [], error: "unavailable" };
        }
      }
      setSolvedInput({
        coefficients,
        constants,
        names: [...rawNames],
        result: res,
        inverse,
      });
      setRunId((previous) => previous + 1);
      setRightTab("summary");
    } catch {
      setError(
        zh
          ? "輸入無效，請檢查方程係數（支援分數 1/3、sqrt(2) 或符號參數 k）。"
          : "Invalid input. Check entries (supports 1/3, sqrt(2), or parameter k)."
      );
    }
  }

  function handleReset() {
    setCoeffs(Array.from({ length: numEq }, () => Array(numVar).fill(0)));
    setRawCoeffs(Array.from({ length: numEq }, () => Array(numVar).fill("0")));
    setConsts(Array(numEq).fill(0));
    setRawConsts(Array(numEq).fill("0"));
    invalidateResult();
  }

  function loadNumericPreset(preset: (typeof SYSTEM_PRESETS)[number]) {
    const m = preset.A.length;
    const n = preset.A[0].length;
    const names = n <= 3 ? ["x", "y", "z"].slice(0, n) : Array.from({ length: n }, (_, i) => `x${i + 1}`);
    const coefficients = preset.A.map((row) => [...row]);
    const constants = [...preset.b];
    setNumEq(m);
    setNumVar(n);
    setCoeffs(coefficients);
    setConsts(constants);
    setRawCoeffs(coefficients.map((row) => row.map(String)));
    setRawConsts(constants.map(String));
    setRawNames(names);
    invalidateResult();
    const res = solveLinearSystem(coefficients, constants);
    const inv = m === n ? matInverse(coefficients) : null;
    setSolvedInput({ coefficients, constants, names, result: res, inverse: inv });
    setRunId((prev) => prev + 1);
    setRightTab("summary");
  }

  function loadParamPreset(preset: (typeof PARAMETRIC_SYSTEM_PRESETS)[number]) {
    const m = preset.coeffs.length;
    const n = preset.coeffs[0].length;
    const names = n <= 3 ? ["x", "y", "z"].slice(0, n) : Array.from({ length: n }, (_, i) => `x${i + 1}`);
    setNumEq(m);
    setNumVar(n);
    setRawCoeffs(preset.coeffs.map((r) => [...r]));
    setRawConsts([...preset.consts]);
    setCoeffs(Array.from({ length: m }, () => Array(n).fill(0)));
    setConsts(Array(m).fill(0));
    setRawNames(names);
    invalidateResult();
    const analysis = analyzeParametricSystem(preset.coeffs, preset.consts);
    if (!("error" in analysis)) {
      setParamAnalysis(analysis);
    }
    setRightTab("summary");
  }

  // Live equation preview supporting both numeric & symbolic k
  const systemLatex = useMemo(() => {
    if (isSymbolic) {
      return rawCoeffs.map((row, i) => {
        const parts = row
          .map((cell, j) => {
            const s = (cell || "0").trim();
            if (s === "0" || s === "") return "";
            const wrapped = /[+-]/.test(s.slice(1)) ? `(${s})` : s;
            return `${wrapped === "1" ? "" : wrapped === "-1" ? "-" : wrapped}${variables[j].latex}`;
          })
          .filter(Boolean);
        return `${parts.join(" + ").replace(/\+\s*-/g, "- ") || "0"} &= ${rawConsts[i] || "0"}`;
      });
    }
    return coeffs.map((row, i) => {
      let terms = "";
      row.forEach((coefficient, j) => {
        if (coefficient === 0 || !Number.isFinite(coefficient)) return;
        const magnitude = ratToLatex(Phase20systemsDecimal(Math.abs(coefficient)));
        const term = `${magnitude === "1" ? "" : magnitude}${variables[j].latex}`;
        terms += terms
          ? ` ${coefficient < 0 ? "-" : "+"} ${term}`
          : `${coefficient < 0 ? "-" : ""}${term}`;
      });
      return `${terms || "0"} &= ${Number.isFinite(consts[i]) ? ratToLatex(Phase20systemsDecimal(consts[i])) : "0"}`;
    });
  }, [isSymbolic, rawCoeffs, rawConsts, coeffs, consts, variables]);

  const inputAugmentedLatex = useMemo(() => {
    if (isSymbolic && paramAnalysis) return paramAnalysis.augmentedLatex;
    if ([...coeffs.flat(), ...consts].every(Number.isFinite)) {
      return ratAugLatex(
        coeffs.map((row, i) => [...row.map(Phase20systemsDecimal), Phase20systemsDecimal(consts[i])]),
        numVar
      );
    }
    return "\\text{—}";
  }, [isSymbolic, paramAnalysis, coeffs, consts, numVar]);

  return (
    <div className="studio-page systems-workspace">
      <div className="studio-subbar">
        <div className="studio-title-inline">
          <h1>{zh ? "聯立方程與參數 k 工作室" : "Linear Systems & k-Cases Studio"}</h1>
          <p>
            {zh
              ? "Cramer · 高斯消去 · 逆矩陣 · 支援符號參數 k 分類討論（唯一／無限／無解）"
              : "Cramer · Gaussian · Inverse · Symbolic parameter k case analysis"}
          </p>
        </div>

        <div className="studio-tabs-bar" role="tablist">
          <button
            type="button"
            role="tab"
            aria-selected={workspaceTab === "calc"}
            onClick={() => setWorkspaceTab("calc")}
            className={`studio-tab-btn${workspaceTab === "calc" ? " is-active" : ""}`}
          >
            {t.calcMode}
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={workspaceTab === "practice"}
            onClick={() => setWorkspaceTab("practice")}
            className={`studio-tab-btn${workspaceTab === "practice" ? " is-active" : ""}`}
          >
            {t.practiceMode}
          </button>
        </div>
      </div>

      {workspaceTab === "practice" ? (
        <div className="studio-pane flex-1">
          <div className="studio-pane-scroll">
            <PracticePanel
              generateQuestion={genQuestion}
              moduleLabel={zh ? "方程組與詞彙練習" : "Systems & Vocabulary Practice"}
            />
          </div>
        </div>
      ) : (
        <div className="studio-split studio-split-wide">
          {/* LEFT PANE: Presets + Dimensions + Editable Coefficient Table + Preview */}
          <section className="studio-pane">
            <div className="studio-pane-header">
              <span className="text-xs font-semibold uppercase tracking-wider text-primary">
                {zh ? "方程組輸入" : "System Input"}
              </span>
              <div className="flex items-center gap-2 text-xs">
                <label className="flex items-center gap-1" htmlFor="systems-equations">
                  <span className="text-muted-foreground">{zh ? "方程" : "Eq"}</span>
                  <select
                    id="systems-equations"
                    value={numEq}
                    onChange={(e) => resizeSystem(Number(e.target.value), numVar)}
                    className="h-7 rounded border border-border bg-background px-1.5 font-mono text-xs"
                  >
                    {[2, 3, 4, 5].map((d) => (
                      <option key={d} value={d}>{d}</option>
                    ))}
                  </select>
                </label>
                <span className="text-muted-foreground">×</span>
                <label className="flex items-center gap-1" htmlFor="systems-variables">
                  <span className="text-muted-foreground">{zh ? "未知數" : "Var"}</span>
                  <select
                    id="systems-variables"
                    value={numVar}
                    onChange={(e) => resizeSystem(numEq, Number(e.target.value))}
                    className="h-7 rounded border border-border bg-background px-1.5 font-mono text-xs"
                  >
                    {[2, 3, 4, 5].map((d) => (
                      <option key={d} value={d}>{d}</option>
                    ))}
                  </select>
                </label>
              </div>
            </div>

            <div className="studio-pane-scroll space-y-3">
              {/* Curated DSE/M2 + Symbolic k Presets */}
              <div className="space-y-1.5">
                <div className="flex flex-wrap gap-1.5">
                  {PARAMETRIC_SYSTEM_PRESETS.map((p) => (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => loadParamPreset(p)}
                      className="studio-preset-pill border-amber-600/40 bg-amber-50/70 text-amber-900 hover:bg-amber-100/80"
                    >
                      <Sparkles size={12} />
                      {zh ? p.zh : p.en}
                    </button>
                  ))}
                  {SYSTEM_PRESETS.slice(0, 4).map((preset) => (
                    <button
                      key={preset.id}
                      type="button"
                      onClick={() => loadNumericPreset(preset)}
                      className="studio-preset-pill"
                    >
                      {zh ? preset.zh : preset.en}
                    </button>
                  ))}
                </div>
              </div>

              {/* Coefficient Table using MathCellInput (supports 1/3, sqrt(2), - and symbolic k!) */}
              <div className="overflow-x-auto rounded-xl border border-border bg-[#fffefa] p-2.5">
                <table className="w-full border-separate border-spacing-1">
                  <thead>
                    <tr>
                      <th className="w-7 text-xs text-muted-foreground">#</th>
                      {variables.map((v, j) => (
                        <th key={j} className="text-xs font-normal text-primary">
                          <KatexRenderer latex={v.latex} />
                        </th>
                      ))}
                      <th className="text-xs font-semibold text-amber-800">b</th>
                    </tr>
                  </thead>
                  <tbody>
                    {rawCoeffs.map((row, r) => (
                      <tr key={r}>
                        <td className="text-center font-mono text-xs text-muted-foreground">
                          R{r + 1}
                        </td>
                        {row.map((rawCell, c) => (
                          <td key={c}>
                            <MathCellInput
                              value={coeffs[r]?.[c] ?? 0}
                              rawText={rawCell}
                              allowSymbolicK
                              onValueChange={(v, raw) => handleCoeffChange(r, c, v, raw)}
                              className="matrix-cell !h-9 !w-full !min-w-[3.2rem] !text-sm"
                              aria-label={
                                zh
                                  ? `第 ${r + 1} 條方程，${variables[c].label} 的係數`
                                  : `Equation ${r + 1}, coefficient of ${variables[c].label}`
                              }
                            />
                          </td>
                        ))}
                        <td>
                          <MathCellInput
                            value={consts[r] ?? 0}
                            rawText={rawConsts[r] ?? "0"}
                            allowSymbolicK
                            onValueChange={(v, raw) => handleConstChange(r, v, raw)}
                            className="matrix-cell !h-9 !w-full !min-w-[3.2rem] !border-amber-500/40 !bg-amber-50/40 !text-sm"
                            aria-label={
                              zh ? `第 ${r + 1} 條方程常數 b${r + 1}` : `Equation ${r + 1} constant b${r + 1}`
                            }
                          />
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                <p className="mt-1.5 text-xs text-muted-foreground">
                  {zh
                    ? "支援分數（1/3）、根式（sqrt(2)）、負數，或輸入參數 k（如 2k+1）自動討論唯一／無限／無解！"
                    : "Enter fractions (1/3), surds (sqrt(2)), negatives, or parameter k (e.g. 2k+1) for automatic case analysis!"}
                </p>
              </div>

              {/* Compact Equation Preview */}
              <div className="rounded-xl border border-border bg-[#f6f7f1] px-3 py-2">
                <div className="overflow-x-auto">
                  <KatexRenderer
                    latex={`\\begin{cases}${systemLatex.join(" \\\\ ")}\\end{cases}`}
                    displayMode
                  />
                </div>
              </div>

              {/* Custom variable names & [A|b] collapsible disclosure */}
              <details className="rounded-xl border border-border bg-[#fafaf4] px-3 py-2 text-xs">
                <summary className="cursor-pointer font-medium text-foreground">
                  {zh ? "自訂未知數名稱 · 增廣矩陣 [A|b] · 秩判別法則" : "Custom Unknowns · [A|b] · Rank Rules"}
                </summary>
                <div className="mt-2.5 space-y-2.5 border-t border-border pt-2.5">
                  <div className="flex flex-wrap gap-2">
                    {rawNames.map((name, i) => (
                      <label key={i} className="flex items-center gap-1 text-muted-foreground">
                        <span>#{i + 1}</span>
                        <input
                          value={name}
                          maxLength={12}
                          onChange={(e) => {
                            setRawNames((prev) =>
                              prev.map((v, j) => (j === i ? e.target.value : v))
                            );
                            invalidateResult();
                          }}
                          className="h-7 w-16 rounded border border-border bg-card px-2 font-mono text-xs text-foreground"
                        />
                      </label>
                    ))}
                  </div>
                  <div className="overflow-x-auto">
                    <KatexRenderer latex={inputAugmentedLatex} displayMode />
                  </div>
                  <p className="text-muted-foreground">
                    {zh
                      ? "唯一解：r(A) = r([A|b]) = n；無限多解：r(A) = r([A|b]) < n；無解：r(A) < r([A|b])。"
                      : "Unique: r(A)=r([A|b])=n; Infinite: r(A)=r([A|b])<n; None: r(A)<r([A|b])."}
                  </p>
                </div>
              </details>
            </div>

            <div className="studio-pane-footer">
              <Button onClick={handleSolve} disabled={!validated.valid} className="flex-1 font-semibold">
                {isSymbolic
                  ? zh ? "分析參數 k 所有情況" : "Analyze Parameter k Cases"
                  : t.solve}
              </Button>
              <Button variant="outline" onClick={handleReset}>
                {t.reset}
              </Button>
            </div>
          </section>

          {/* RIGHT PANE: Results + Symbolic k Cases + 2D Plot + 3 Independent StepDisplay Players */}
          <section className="studio-pane">
            <div className="studio-pane-header">
              <span className="text-xs font-semibold text-foreground">
                {paramAnalysis
                  ? zh ? "符號參數 k 分類討論" : "Symbolic k Case Analysis"
                  : zh ? "分類、幾何與逐步推導" : "Classification, Geometry & Steps"}
              </span>
              {!paramAnalysis && teaching && (
                <div className="studio-tabs-bar">
                  {([
                    { id: "summary", zh: "解集合與圖", en: "Summary" },
                    { id: "cramer", zh: "首選推導", en: "Primary" },
                    { id: "gaussian", zh: "高斯消去", en: "Gaussian" },
                    { id: "inverse", zh: "逆矩陣法", en: "Inverse" },
                  ] as const).map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => setRightTab(item.id)}
                      className={`studio-tab-btn${rightTab === item.id ? " is-active" : ""}`}
                    >
                      {zh ? item.zh : item.en}
                    </button>
                  ))}
                </div>
              )}
            </div>

            <div className="studio-pane-scroll space-y-3">
              {error && (
                <div role="alert" className="studio-result-banner is-rose flex items-start gap-2 text-sm text-destructive">
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                  <span>{error}</span>
                </div>
              )}

              {/* ── Symbolic Parameter k Case Analysis Panel ── */}
              {paramAnalysis && !error && (
                <div className="space-y-3">
                  <div className="studio-result-banner is-amber space-y-2">
                    <div className="flex items-center justify-between text-xs font-semibold text-amber-900">
                      <span>{zh ? "第 1 步：計算係數行列式 det(A(k))" : "Step 1: Determinant det(A(k))"}</span>
                      <span className="font-mono">{paramAnalysis.m}×{paramAnalysis.n}</span>
                    </div>
                    <div className="overflow-x-auto">
                      <KatexRenderer
                        latex={
                          paramAnalysis.isSquare
                            ? `\\det A(k) = ${paramAnalysis.detLatex}${
                                paramAnalysis.detFactoredLatex !== paramAnalysis.detLatex
                                  ? ` = ${paramAnalysis.detFactoredLatex}`
                                  : ""
                              }`
                            : paramAnalysis.augmentedLatex
                        }
                        displayMode
                      />
                    </div>
                  </div>

                  {paramAnalysis.isSquare && (
                    <>
                      {/* Unique solution regime */}
                      <div className="rounded-xl border border-primary/25 bg-primary/5 p-3 space-y-2">
                        <div className="flex items-center gap-2 text-xs font-bold text-primary">
                          <CheckCircle2 size={15} />
                          <span>
                            {paramAnalysis.detIdenticallyZero
                              ? zh ? "det A(k) ≡ 0：對所有實數 k 皆無唯一解" : "det A(k) ≡ 0: No unique solution for any real k"
                              : paramAnalysis.alwaysUnique
                                ? zh ? "唯一解：對所有實數 k ∈ ℝ 皆成立" : "Unique solution for all real k ∈ ℝ"
                                : zh ? "情況 A — 唯一解（det A(k) ≠ 0）" : "Case A — Unique Solution (det A(k) ≠ 0)"}
                          </span>
                        </div>
                        {!paramAnalysis.detIdenticallyZero && (
                          <>
                            {paramAnalysis.criticalCases.length > 0 && (
                              <div className="overflow-x-auto">
                                <KatexRenderer
                                  latex={`k \\notin \\left\\{${paramAnalysis.criticalCases.map((c) => c.kLatex).join(",\\; ")}\\right\\}`}
                                  displayMode={false}
                                />
                              </div>
                            )}
                            <div className="overflow-x-auto rounded-lg bg-card p-2 border border-border">
                              <KatexRenderer
                                latex={paramAnalysis.cramerNumLatex
                                  .map(
                                    (num, i) =>
                                      `${variables[i]?.latex ?? `x_{${i + 1}}`} = \\frac{${num}}{${paramAnalysis.detFactoredLatex}}`
                                  )
                                  .join(",\\quad ")}
                                displayMode
                              />
                            </div>
                          </>
                        )}
                      </div>

                      {/* Critical values of k */}
                      {paramAnalysis.criticalCases.length > 0 && (
                        <div className="space-y-2">
                          <h3 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                            {zh ? "第 2 步：代入臨界值檢驗無限多解／無解" : "Step 2: Substitute Critical k Values"}
                          </h3>
                          {paramAnalysis.criticalCases.map((c, idx) => (
                            <div
                              key={idx}
                              className={`studio-result-banner ${
                                c.type === "none" ? "is-rose" : c.type === "infinite" ? "is-amber" : ""
                              } space-y-1.5`}
                            >
                              <div className="flex flex-wrap items-center justify-between gap-2">
                                <span className="flex items-center gap-1.5 text-sm font-bold">
                                  {c.type === "none" ? (
                                    <XCircle size={15} className="text-destructive" />
                                  ) : (
                                    <Infinity size={15} className="text-amber-800" />
                                  )}
                                  <KatexRenderer latex={`k = ${c.kLatex}`} displayMode={false} />
                                </span>
                                <span
                                  className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                                    c.type === "none"
                                      ? "bg-destructive/15 text-destructive"
                                      : "bg-amber-200/70 text-amber-950"
                                  }`}
                                >
                                  {c.type === "none"
                                    ? zh ? "無解（不相容）" : "No Solution (Inconsistent)"
                                    : zh ? "無限多解（相容）" : "Infinitely Many Solutions"}
                                </span>
                              </div>
                              {(c.solutionLatex || c.contradictionLatex) && (
                                <div className="overflow-x-auto">
                                  <KatexRenderer
                                    latex={c.solutionLatex ?? c.contradictionLatex ?? ""}
                                    displayMode
                                  />
                                </div>
                              )}
                            </div>
                          ))}
                        </div>
                      )}
                    </>
                  )}
                </div>
              )}

              {/* ── Numeric System Results ── */}
              {!paramAnalysis && teaching && result && taxonomy && !error && (
                <>
                  {rightTab === "summary" && (
                    <div className="space-y-3">
                      <div
                        className={`studio-result-banner ${
                          result.type === "none" ? "is-rose" : result.type === "infinite" ? "is-amber" : ""
                        } space-y-2`}
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="flex items-center gap-1.5 text-sm font-bold">
                            {result.type === "unique" ? (
                              <CheckCircle2 size={16} className="text-primary" />
                            ) : result.type === "none" ? (
                              <XCircle size={16} className="text-destructive" />
                            ) : (
                              <Infinity size={16} className="text-amber-800" />
                            )}
                            {result.type === "unique"
                              ? t.uniqueSolution
                              : result.type === "none"
                                ? t.noSolution
                                : t.infiniteSolutions}
                          </span>
                          <div className="flex items-center gap-1.5 text-xs">
                            <span className="rounded bg-card px-2 py-0.5 border border-border font-mono">
                              r(A)={taxonomy.rankA}
                            </span>
                            <span className="rounded bg-card px-2 py-0.5 border border-border font-mono">
                              r([A|b])={taxonomy.rankAugmented}
                            </span>
                            <span className="rounded bg-card px-2 py-0.5 border border-border">
                              {taxonomy.homogeneous
                                ? zh ? "齊次" : "Homog."
                                : zh ? "非齊次" : "Non-homog."}
                            </span>
                          </div>
                        </div>

                        {teaching.solutionLatex && (
                          <div className="overflow-x-auto py-1">
                            <KatexRenderer latex={teaching.solutionLatex} displayMode />
                          </div>
                        )}
                      </div>

                      {solvedInput && solvedInput.coefficients.length === 2 && solvedInput.coefficients[0].length === 2 && (
                        <Lines2DPreview
                          A={solvedInput.coefficients}
                          b={solvedInput.constants}
                          result={result}
                          varLabels={variables.map((v) => v.label)}
                          zh={zh}
                        />
                      )}

                      <div className="studio-tip flex items-start gap-2">
                        <Lightbulb size={15} className="mt-0.5 shrink-0 text-primary" />
                        <span>
                          {result.type === "unique"
                            ? zh
                              ? `因為 rank(A) = rank([A|b]) = ${taxonomy.n}，滿秩且唯一解；可切換上方頁籤比較 Cramer、高斯消去與逆矩陣三種推導。`
                              : `Full rank (${taxonomy.rankA} = ${taxonomy.n}) yields a unique solution. Switch tabs above to compare Cramer, Gaussian, and Inverse derivations.`
                            : result.type === "infinite"
                              ? zh
                                ? `rank(A) = rank([A|b]) = ${taxonomy.rankA} < ${taxonomy.n}，有 ${taxonomy.freeCount} 個自由變數，解集合構成直線或平面。`
                                : `rank(A) = rank([A|b]) = ${taxonomy.rankA} < ${taxonomy.n}, giving ${taxonomy.freeCount} free parameter(s).`
                              : zh
                                ? `rank(A) = ${taxonomy.rankA} < rank([A|b]) = ${taxonomy.rankAugmented}，消去出現 0 = 非零常數的矛盾方程，故無解。`
                                : `rank(A) = ${taxonomy.rankA} < rank([A|b]) = ${taxonomy.rankAugmented}, producing a contradiction 0 = c ≠ 0.`}
                        </span>
                      </div>
                    </div>
                  )}

                  {/* Always keep the 3 independent StepDisplay players cleanly mounted or tabbed */}
                  <div className={rightTab === "cramer" ? "space-y-3" : "hidden"}>
                    <DerivationContext
                      steps={teaching.steps}
                      position={primaryPosition}
                      lang={lang}
                      columns={columns}
                    />
                    <StepDisplay
                      key={`primary-${runId}-${lang}`}
                      steps={teaching.steps}
                      title={
                        teaching.taxonomy.method === "cramer"
                          ? zh ? "Cramer 法則逐步推導" : "Cramer's Rule Derivation"
                          : zh ? "高斯消去主推導" : "Gaussian Primary Derivation"
                      }
                      onStepChange={onPrimaryStepChange}
                    />
                  </div>

                  <div className={rightTab === "gaussian" ? "space-y-3" : "hidden"}>
                    <DerivationContext
                      steps={teaching.gaussianSteps}
                      position={gaussianPosition}
                      lang={lang}
                      columns={columns}
                    />
                    <StepDisplay
                      key={`gaussian-${runId}-${lang}`}
                      steps={teaching.gaussianSteps}
                      title={zh ? "高斯—約旦消去步驟" : "Gauss-Jordan Elimination"}
                      onStepChange={onGaussianStepChange}
                    />
                  </div>

                  <div className={rightTab === "inverse" ? "space-y-3" : "hidden"}>
                    <DerivationContext
                      steps={inverseSteps}
                      position={inversePosition}
                      lang={lang}
                      columns={columns}
                    />
                    <StepDisplay
                      key={`inverse-${runId}-${lang}`}
                      steps={inverseSteps}
                      title={zh ? "逆矩陣法 x = A⁻¹b" : "Inverse Matrix Method x = A⁻¹b"}
                      onStepChange={onInverseStepChange}
                    />
                  </div>
                </>
              )}

              {!paramAnalysis && !teaching && !error && (
                <div className="flex h-48 items-center justify-center rounded-xl border border-dashed border-border text-sm text-muted-foreground">
                  {zh ? "調整係數後按左側「求解」按鈕" : "Edit coefficients and click Solve on the left"}
                </div>
              )}
            </div>
          </section>
        </div>
      )}
    </div>
  );
}
