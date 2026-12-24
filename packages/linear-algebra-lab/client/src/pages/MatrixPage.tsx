// MatrixPage — 1-Page Textbook Studio for Matrix Expressions, Operations & 2D Visuals
import { useState, useCallback, useMemo } from "react";
import { useLanguage } from "@/contexts/LanguageContext";
import MatrixInput, { DimSelector } from "@/components/MatrixInput";
import MathCellInput from "@/components/MathCellInput";
import StepDisplay from "@/components/StepDisplay";
import KatexRenderer from "@/components/KatexRenderer";
import PracticePanel from "@/components/PracticePanel";
import MatrixTransformPlot from "@/components/MatrixTransformPlot";
import { generateRandomMatrixQuestion } from "@/lib/practiceGenerator";
import {
  Matrix,
  matAdd,
  matSub,
  matMul,
  matTranspose,
  matDeterminant,
  matInverse,
  matScalar,
  matrixToLatex,
  fmt,
  type MatrixResult,
} from "@/lib/matrixMath";
import {
  parseExprFull,
  mValToLatex,
  mValDim,
  type MatrixEnv,
  type MVal,
} from "@/lib/matrixExprParser";
import { toNumber as ratToNumber } from "@/lib/rational";
import { parseMathInput } from "@/lib/mathInput";
import { Button } from "@/components/ui/button";
import {
  AlertCircle,
  ArrowUpRight,
  CheckCircle2,
  Lightbulb,
  Play,
  Plus,
  RotateCcw,
  Trash2,
} from "lucide-react";

function MatrixDetMiniPreview({
  matrix,
  title,
  zh,
  onOpenFull2D,
}: {
  matrix: [[number, number], [number, number]];
  title: string;
  zh: boolean;
  onOpenFull2D: () => void;
}) {
  const [[a, b], [c, d]] = matrix;
  if (![a, b, c, d].every((v) => Number.isFinite(v))) return null;
  const det = a * d - b * c;
  const trace = a + d;
  const rank = Math.abs(det) > 1e-9 ? 2 : Math.hypot(a, b, c, d) > 1e-9 ? 1 : 0;
  const absDet = Math.abs(det);
  const isNeg = det < -1e-9;
  const isZero = Math.abs(det) <= 1e-9;

  // Frame unit square [0,1]^2 and transformed parallelogram {0, c1, c1+c2, c2}
  const c1: [number, number] = [a, c];
  const c2: [number, number] = [b, d];
  const sum: [number, number] = [a + b, c + d];
  const allX = [0, 1, c1[0], c2[0], sum[0]];
  const allY = [0, 1, c1[1], c2[1], sum[1]];
  const rawMinX = Math.min(...allX, -0.5);
  const rawMaxX = Math.max(...allX, 1.5);
  const rawMinY = Math.min(...allY, -0.5);
  const rawMaxY = Math.max(...allY, 1.5);
  const spanX = Math.max(2.6, rawMaxX - rawMinX);
  const spanY = Math.max(2.6, rawMaxY - rawMinY);
  const cx = (rawMinX + rawMaxX) / 2;
  const cy = (rawMinY + rawMaxY) / 2;

  const W = 290;
  const H = 192;
  const pad = 22;
  const scale = Math.min((W - 2 * pad) / (spanX * 1.24), (H - 2 * pad) / (spanY * 1.24));
  const sx = (x: number) => W / 2 + (x - cx) * scale;
  const sy = (y: number) => H / 2 - (y - cy) * scale;

  const gridStep = spanX > 14 ? 5 : spanX > 7 ? 2 : 1;
  const gxMin = Math.floor((cx - W / (2 * scale)) / gridStep) * gridStep;
  const gxMax = Math.ceil((cx + W / (2 * scale)) / gridStep) * gridStep;
  const gyMin = Math.floor((cy - H / (2 * scale)) / gridStep) * gridStep;
  const gyMax = Math.ceil((cy + H / (2 * scale)) / gridStep) * gridStep;
  const gridXs: number[] = [];
  for (let x = gxMin; x <= gxMax; x += gridStep) gridXs.push(x);
  const gridYs: number[] = [];
  for (let y = gyMin; y <= gyMax; y += gridStep) gridYs.push(y);

  const unitPoly = `${sx(0)},${sy(0)} ${sx(1)},${sy(0)} ${sx(1)},${sy(1)} ${sx(0)},${sy(1)}`;
  const transPoly = `${sx(0)},${sy(0)} ${sx(c1[0])},${sy(c1[1])} ${sx(sum[0])},${sy(sum[1])} ${sx(c2[0])},${sy(c2[1])}`;
  const fillCol = isZero
    ? "rgba(251, 191, 36, 0.25)"
    : isNeg
      ? "rgba(251, 113, 133, 0.26)"
      : "rgba(45, 212, 191, 0.26)";
  const strokeCol = isZero ? "#fbbf24" : isNeg ? "#fb7185" : "#2dd4bf";

  const fmtN = (n: number) => (Math.abs(n) < 1e-9 ? "0" : Number(n.toFixed(2)).toString());

  return (
    <div className="rounded-xl border border-[#1e2d4f] bg-gradient-to-br from-[#0b1224] via-[#101c38] to-[#0b172a] p-3 text-slate-100 shadow-sm">
      <div className="mb-2 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <span className="h-2 w-2 shrink-0 rounded-full bg-cyan-400 shadow-[0_0_8px_#22d3ee]" />
          <span className="truncate text-xs font-bold text-slate-100">
            {zh ? `2×2 幾何變換與面積倍率（${title}）` : `2×2 Area & Determinant Geometry (${title})`}
          </span>
        </div>
        <button
          type="button"
          onClick={onOpenFull2D}
          className="inline-flex shrink-0 items-center gap-1 rounded-md border border-cyan-400/35 bg-cyan-500/15 px-2 py-0.5 text-[11px] font-semibold text-cyan-200 transition-colors hover:bg-cyan-500/25"
        >
          {zh ? "全圖互動" : "Full 2D"}
          <ArrowUpRight size={12} />
        </button>
      </div>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-[minmax(0,1.28fr)_minmax(0,1fr)] items-center">
        <svg
          viewBox={`0 0 ${W} ${H}`}
          className="w-full max-h-[190px] rounded-lg border border-slate-700/70 bg-[#080f1f]"
          role="img"
          aria-label={zh ? "2×2 單位正方形幾何變換圖" : "2x2 unit square transformation preview"}
        >
          <defs>
            <marker id="mp-c1" viewBox="0 0 8 8" refX="6" refY="4" markerWidth="6" markerHeight="6" orient="auto">
              <path d="M0 0 L8 4 L0 8 Z" fill="#fb7185" />
            </marker>
            <marker id="mp-c2" viewBox="0 0 8 8" refX="6" refY="4" markerWidth="6" markerHeight="6" orient="auto">
              <path d="M0 0 L8 4 L0 8 Z" fill="#2dd4bf" />
            </marker>
          </defs>
          {gridXs.map((x) => (
            <line
              key={`gx-${x}`}
              x1={sx(x)}
              y1={0}
              x2={sx(x)}
              y2={H}
              stroke={x === 0 ? "rgba(226,232,240,0.42)" : "rgba(148,163,184,0.12)"}
              strokeWidth={x === 0 ? 1.3 : 0.8}
            />
          ))}
          {gridYs.map((y) => (
            <line
              key={`gy-${y}`}
              x1={0}
              y1={sy(y)}
              x2={W}
              y2={sy(y)}
              stroke={y === 0 ? "rgba(226,232,240,0.42)" : "rgba(148,163,184,0.12)"}
              strokeWidth={y === 0 ? 1.3 : 0.8}
            />
          ))}
          {/* Original Unit Square [0,1]^2 */}
          <polygon
            points={unitPoly}
            fill="rgba(148,163,184,0.12)"
            stroke="#94a3b8"
            strokeWidth="1.4"
            strokeDasharray="4 3"
          />
          {/* Transformed Parallelogram */}
          <polygon
            points={transPoly}
            fill={fillCol}
            stroke={strokeCol}
            strokeWidth="2.2"
            strokeLinejoin="round"
          />
          {/* Basis image vectors c1 = Me1 and c2 = Me2 */}
          <line
            x1={sx(0)}
            y1={sy(0)}
            x2={sx(c1[0])}
            y2={sy(c1[1])}
            stroke="#fb7185"
            strokeWidth="2.6"
            strokeLinecap="round"
            markerEnd="url(#mp-c1)"
          />
          <line
            x1={sx(0)}
            y1={sy(0)}
            x2={sx(c2[0])}
            y2={sy(c2[1])}
            stroke="#2dd4bf"
            strokeWidth="2.6"
            strokeLinecap="round"
            markerEnd="url(#mp-c2)"
          />
          <circle cx={sx(0)} cy={sy(0)} r="3.5" fill="#f8fafc" />
          {/* Legend pill top-right */}
          <rect x={W - 108} y={8} width={100} height={21} rx={6} fill="rgba(11,18,36,0.88)" stroke={strokeCol} strokeWidth="1.1" />
          <text x={W - 58} y={22} textAnchor="middle" fill={strokeCol} fontSize="10.5" fontWeight="700" fontFamily="IBM Plex Mono, monospace">
            |det| = {fmtN(absDet)}×
          </text>
          <text x={8} y={H - 8} fill="#94a3b8" fontSize="9.5" fontFamily="IBM Plex Mono, monospace">
            e₁→({fmtN(c1[0])},{fmtN(c1[1])}) · e₂→({fmtN(c2[0])},{fmtN(c2[1])})
          </text>
        </svg>

        <div className="grid grid-cols-2 gap-2">
          <div className="rounded-lg border border-slate-700/80 bg-slate-900/80 p-2">
            <div className="text-[10.5px] font-semibold text-slate-400">
              {zh ? "行列式 det" : "Determinant"}
            </div>
            <div className="mt-0.5 font-mono text-base font-bold" style={{ color: strokeCol }}>
              {fmtN(det)}
            </div>
          </div>
          <div className="rounded-lg border border-slate-700/80 bg-slate-900/80 p-2">
            <div className="text-[10.5px] font-semibold text-slate-400">
              {zh ? "跡 tr" : "Trace"}
            </div>
            <div className="mt-0.5 font-mono text-base font-bold text-sky-300">
              {fmtN(trace)}
            </div>
          </div>
          <div className="rounded-lg border border-slate-700/80 bg-slate-900/80 p-2">
            <div className="text-[10.5px] font-semibold text-slate-400">
              {zh ? "秩 rank" : "Rank"}
            </div>
            <div className="mt-0.5 font-mono text-sm font-bold text-amber-300">
              {rank} / 2
            </div>
          </div>
          <div className="rounded-lg border border-slate-700/80 bg-slate-900/80 p-2">
            <div className="text-[10.5px] font-semibold text-slate-400">
              {zh ? "定向與可逆性" : "Orientation"}
            </div>
            <div className="mt-0.5 text-[11px] font-bold" style={{ color: strokeCol }}>
              {isZero
                ? zh ? "奇異降維" : "Singular"
                : isNeg
                  ? zh ? "翻轉可逆" : "Flipped"
                  : zh ? "保向可逆" : "Preserved"}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

type WorkspaceTab = "expr" | "ops" | "transform" | "practice";
type Operation = "add" | "sub" | "mul" | "transpose" | "det" | "inv" | "scalar";

const OPERATIONS: {
  id: Operation;
  needsMulti: boolean;
  needsSquare?: boolean;
  symbol: string;
}[] = [
  { id: "add", needsMulti: true, symbol: "A + B" },
  { id: "sub", needsMulti: true, symbol: "A − B" },
  { id: "mul", needsMulti: true, symbol: "A · B" },
  { id: "transpose", needsMulti: false, symbol: "Aᵀ" },
  { id: "det", needsMulti: false, needsSquare: true, symbol: "det(A)" },
  { id: "inv", needsMulti: false, needsSquare: true, symbol: "A⁻¹" },
  { id: "scalar", needsMulti: false, symbol: "kA" },
];

const EXPR_LABELS = "ABCDEF";
const EXPR_COLORS = ["#096b62", "#995b0b", "#1d5b96", "#6d3b9e", "#b5472a", "#0e7490"];

function resizePreserving(prev: Matrix, rows: number, cols: number): Matrix {
  return Array.from({ length: rows }, (_, r) =>
    Array.from({ length: cols }, (_, c) => prev[r]?.[c] ?? 0)
  );
}

function resizeGridPreserving(prev: string[][], rows: number, cols: number): string[][] {
  return Array.from({ length: rows }, (_, r) =>
    Array.from({ length: cols }, (_, c) => prev[r]?.[c] ?? "0")
  );
}

interface ExprMatrixState {
  rows: number;
  cols: number;
  grid: string[][];
}

interface MatrixEntry {
  id: number;
  rows: number;
  cols: number;
  data: Matrix;
  rawGrid: string[][];
}

const EXPR_PRESETS = [
  {
    id: "m2-inv",
    zh: "M2 逆矩陣與驗證",
    en: "M2 Inverse Check",
    expr: "A^-1 * B",
    num: 2,
    A: [["2", "1"], ["5", "3"]],
    B: [["1", "4"], ["2", "7"]],
    tipZh: "因為 det(A) = 2×3 − 1×5 = 1，所以 A⁻¹ 元素全為整數，A⁻¹B 精確無捨入誤差。",
    tipEn: "Since det(A) = 6 − 5 = 1, A⁻¹ has integer entries and A⁻¹B is exact.",
  },
  {
    id: "frac-lin",
    zh: "分數與小數線性組合",
    en: "Fractions & Decimals",
    expr: "0.5*A + B/3 - I",
    num: 2,
    A: [["2", "-1/3"], ["4", "6"]],
    B: [["3", "1"], ["-6", "9"]],
    tipZh: "內建單位矩陣 I 會自動對齊維度；支援 0.5*A、B/3 與分數元素 1/3。",
    tipEn: "Built-in identity I auto-matches matrix size; supports 0.5*A, B/3, and fractional cells.",
  },
  {
    id: "rref-rank",
    zh: "列最簡形 rref 與秩",
    en: "RREF & Rank",
    expr: "rref(A)",
    num: 1,
    A: [["1", "2", "3"], ["2", "4", "6"], ["1", "3", "4"]],
    B: [["1", "0"], ["0", "1"]],
    tipZh: "第 2 列是第 1 列的 2 倍，故 rank(A) = 2；也可輸入 rank(A) 或 adj(A) 試試。",
    tipEn: "Row 2 is 2× Row 1 so rank(A) = 2; try typing rank(A) or adj(A) as well.",
  },
  {
    id: "implicit-prod",
    zh: "隱式乘積 AB 與伴隨矩陣",
    en: "Implicit AB & Adjugate",
    expr: "adj(A)/det(A)",
    num: 2,
    A: [["3", "1"], ["2", "4"]],
    B: [["1", "-2"], ["0", "3"]],
    tipZh: "教科書恆等式：A⁻¹ = adj(A) / det(A)。可再嘗試 AB、A(B+I) 或 (A+B)(A-B)。",
    tipEn: "Textbook identity: A⁻¹ = adj(A) / det(A). Also try AB, A(B+I), or (A+B)(A-B).",
  },
];

const QUICK_EXPR_CHIPS = [
  "AB",
  "A^-1",
  "A/2 + 0.5*B",
  "A(B + I)",
  "rank(A)",
  "rref(A)",
  "adj(A)",
  "det(A)",
  "tr(A)",
  "A^T * A",
];

let nextOpsMatrixId = 3;

export default function MatrixPage() {
  const { t, lang } = useLanguage();
  const zh = lang === "zh";
  const [tab, setTab] = useState<WorkspaceTab>("expr");
  const genQuestion = useCallback(() => generateRandomMatrixQuestion(lang), [lang]);

  // ── Expression studio state ──
  const [numExprMats, setNumExprMats] = useState(2);
  const [exprMats, setExprMats] = useState<ExprMatrixState[]>(() => [
    { rows: 2, cols: 2, grid: [["2", "1"], ["5", "3"]] },
    { rows: 2, cols: 2, grid: [["1", "4"], ["2", "7"]] },
    ...Array.from({ length: 4 }, () => ({ rows: 2, cols: 2, grid: [["1", "0"], ["0", "1"]] })),
  ]);
  const [exprInput, setExprInput] = useState("A^-1 * B");
  const [exprRightTab, setExprRightTab] = useState<"result" | "steps">("result");
  const [exprTip, setExprTip] = useState<{ zh: string; en: string }>(
    { zh: EXPR_PRESETS[0].tipZh, en: EXPR_PRESETS[0].tipEn }
  );

  const exprEval = useMemo(() => {
    const trimmed = exprInput.trim();
    if (!trimmed) return { ok: false as const, error: zh ? "請輸入矩陣運算式" : "Enter a matrix expression" };
    const env: MatrixEnv = {};
    for (let i = 0; i < numExprMats; i++) {
      const label = EXPR_LABELS[i];
      const m = exprMats[i];
      // Validate entries while passing exact raw strings to parseExprFull (no fromFloat corruption!)
      for (let r = 0; r < m.rows; r++) {
        for (let c = 0; c < m.cols; c++) {
          const cell = (m.grid[r]?.[c] ?? "").trim();
          if (cell !== "" && !parseMathInput(cell).ok) {
            return {
              ok: false as const,
              error: zh
                ? `矩陣 ${label} (${r + 1},${c + 1})「${cell}」格式未完成或無效。`
                : `Matrix ${label} (${r + 1},${c + 1}) "${cell}" is incomplete or invalid.`,
            };
          }
        }
      }
      env[label] = m.grid.slice(0, m.rows).map((row) =>
        row.slice(0, m.cols).map((cell) => (cell.trim() === "" ? "0" : cell.trim()))
      );
    }
    const res = parseExprFull(trimmed, env);
    if (!res.ok) return { ok: false as const, error: res.error };
    const extract2x2 = (v: MVal): [[number, number], [number, number]] | null => {
      if (v.kind === "matrix" && v.rows === 2 && v.cols === 2) {
        return [
          [ratToNumber(v.data[0][0]), ratToNumber(v.data[0][1])],
          [ratToNumber(v.data[1][0]), ratToNumber(v.data[1][1])],
        ];
      }
      return null;
    };
    let preview2x2 = extract2x2(res.value);
    let previewLabel = trimmed;
    if (!preview2x2 && exprMats[0].rows === 2 && exprMats[0].cols === 2) {
      const a00 = parseMathInput(exprMats[0].grid[0]?.[0] || "0");
      const a01 = parseMathInput(exprMats[0].grid[0]?.[1] || "0");
      const a10 = parseMathInput(exprMats[0].grid[1]?.[0] || "0");
      const a11 = parseMathInput(exprMats[0].grid[1]?.[1] || "0");
      if (a00.ok && a01.ok && a10.ok && a11.ok) {
        preview2x2 = [
          [a00.value, a01.value],
          [a10.value, a11.value],
        ];
        previewLabel = "A";
      }
    }
    return {
      ok: true as const,
      latex: mValToLatex(res.value),
      dim: mValDim(res.value),
      steps: res.steps,
      preview2x2,
      previewLabel,
    };
  }, [exprInput, exprMats, numExprMats, zh]);

  function updateExprMatDim(idx: number, rows: number, cols: number) {
    setExprMats((prev) =>
      prev.map((m, i) =>
        i === idx ? { rows, cols, grid: resizeGridPreserving(m.grid, rows, cols) } : m
      )
    );
  }

  function updateExprMatCell(idx: number, r: number, c: number, raw: string) {
    setExprMats((prev) =>
      prev.map((m, i) =>
        i === idx
          ? {
              ...m,
              grid: m.grid.map((row, ri) =>
                row.map((val, ci) => (ri === r && ci === c ? raw : val))
              ),
            }
          : m
      )
    );
  }

  function applyExprPreset(p: (typeof EXPR_PRESETS)[number]) {
    setNumExprMats(p.num);
    setExprInput(p.expr);
    setExprTip({ zh: p.tipZh, en: p.tipEn });
    setExprMats((prev) => {
      const next = [...prev];
      next[0] = { rows: p.A.length, cols: p.A[0].length, grid: p.A.map((r) => [...r]) };
      if (p.B) next[1] = { rows: p.B.length, cols: p.B[0].length, grid: p.B.map((r) => [...r]) };
      return next;
    });
  }

  // ── Standard Ops studio state ──
  const [op, setOp] = useState<Operation>("mul");
  const [opsMats, setOpsMats] = useState<MatrixEntry[]>([
    { id: 1, rows: 2, cols: 2, data: [[2, 1], [5, 3]], rawGrid: [["2", "1"], ["5", "3"]] },
    { id: 2, rows: 2, cols: 2, data: [[1, -2], [0, 4]], rawGrid: [["1", "-2"], ["0", "4"]] },
  ]);
  const [scalar, setScalar] = useState<number>(2);
  const [scalarRaw, setScalarRaw] = useState<string>("2");
  const [opsRightTab, setOpsRightTab] = useState<"result" | "steps">("result");

  const opInfo = OPERATIONS.find((o) => o.id === op)!;

  function handleOpChange(nextOp: Operation) {
    setOp(nextOp);
    const info = OPERATIONS.find((o) => o.id === nextOp)!;
    if (!info.needsMulti && opsMats.length > 1) {
      setOpsMats([opsMats[0]]);
    } else if (info.needsMulti && opsMats.length < 2) {
      setOpsMats([
        opsMats[0],
        {
          id: nextOpsMatrixId++,
          rows: opsMats[0].rows,
          cols: opsMats[0].cols,
          data: resizePreserving([[1, 0], [0, 1]], opsMats[0].rows, opsMats[0].cols),
          rawGrid: resizeGridPreserving([["1", "0"], ["0", "1"]], opsMats[0].rows, opsMats[0].cols),
        },
      ]);
    }
    if (info.needsSquare && opsMats[0].rows !== opsMats[0].cols) {
      const n = Math.min(5, Math.max(2, opsMats[0].rows));
      resizeOpsMat(opsMats[0].id, n, n);
    }
  }

  function resizeOpsMat(id: number, rows: number, cols: number) {
    setOpsMats((prev) =>
      prev.map((m) =>
        m.id === id
          ? {
              ...m,
              rows,
              cols,
              data: resizePreserving(m.data, rows, cols),
              rawGrid: resizeGridPreserving(m.rawGrid, rows, cols),
            }
          : m
      )
    );
  }

  function updateOpsMat(id: number, data: Matrix, rawGrid?: string[][]) {
    setOpsMats((prev) =>
      prev.map((m) =>
        m.id === id ? { ...m, data, rawGrid: rawGrid ?? m.rawGrid } : m
      )
    );
  }

  function addOpsMat() {
    if (opsMats.length >= 4) return;
    const last = opsMats[opsMats.length - 1];
    setOpsMats((prev) => [
      ...prev,
      {
        id: nextOpsMatrixId++,
        rows: last.rows,
        cols: last.cols,
        data: resizePreserving([[1, 0], [0, 1]], last.rows, last.cols),
        rawGrid: resizeGridPreserving([["1", "0"], ["0", "1"]], last.rows, last.cols),
      },
    ]);
  }

  function removeOpsMat(id: number) {
    if (opsMats.length <= 2) return;
    setOpsMats((prev) => prev.filter((m) => m.id !== id));
  }

  const opsCalc = useMemo((): { error?: string; result?: MatrixResult } => {
    const errMap: Record<string, string> = {
      dim_mismatch: t.errDimMismatch,
      square_required: t.errSquareRequired,
      singular: t.errSingular,
      invalid: t.errInvalidInput,
    };
    if (opInfo.needsMulti) {
      let acc = opsMats[0].data;
      const allSteps: MatrixResult["steps"] = [];
      for (let i = 1; i < opsMats.length; i++) {
        const res =
          op === "add"
            ? matAdd(acc, opsMats[i].data)
            : op === "sub"
              ? matSub(acc, opsMats[i].data)
              : matMul(acc, opsMats[i].data);
        if (res.error) return { error: errMap[res.error] || res.error };
        allSteps.push(...res.steps);
        acc = res.result!;
      }
      return { result: { result: acc, steps: allSteps } };
    }
    const A = opsMats[0].data;
    const res =
      op === "transpose"
        ? matTranspose(A)
        : op === "det"
          ? matDeterminant(A)
          : op === "inv"
            ? matInverse(A)
            : matScalar(A, scalar);
    if (res.error) return { error: errMap[res.error] || res.error, result: res };
    return { result: res };
  }, [op, opInfo.needsMulti, opsMats, scalar, t]);

  // ── 2D Transform visual state ──
  const [transformMat, setTransformMat] = useState<Matrix>([[2, 1], [0, 1]]);
  const [transformRaw, setTransformRaw] = useState<string[][]>([["2", "1"], ["0", "1"]]);
  const det2D = transformMat[0][0] * transformMat[1][1] - transformMat[0][1] * transformMat[1][0];

  const opLabels: Record<Operation, string> = {
    add: t.opAdd,
    sub: t.opSubtract,
    mul: t.opMultiply,
    transpose: t.opTranspose,
    det: t.opDeterminant,
    inv: t.opInverse,
    scalar: t.opScalar,
  };

  const opTip = useMemo(() => {
    const map: Record<Operation, { zh: string; en: string }> = {
      add: {
        zh: "矩陣加減要求維度完全相同，對應位置元素相加減。",
        en: "Addition requires matching dimensions and adds corresponding entries.",
      },
      sub: {
        zh: "減法不具交換律：A − B = −(B − A)。",
        en: "Subtraction is non-commutative: A − B = −(B − A).",
      },
      mul: {
        zh: "AB 的第 (i, j) 項 = A 的第 i 橫列與 B 的第 j 直行的點積；一般 AB ≠ BA。",
        en: "Entry (i, j) of AB is row i of A dotted with column j of B; in general AB ≠ BA.",
      },
      transpose: {
        zh: "轉置把橫列變直行：(Aᵀ)ᵢⱼ = Aⱼᵢ，且 (AB)ᵀ = BᵀAᵀ。",
        en: "Transpose swaps rows and columns: (Aᵀ)ᵢⱼ = Aⱼᵢ, and (AB)ᵀ = BᵀAᵀ.",
      },
      det: {
        zh: "|det(A)| 表示面積／體積縮放倍數；det(A) = 0 表示矩陣奇異（不可逆）。",
        en: "|det(A)| measures area/volume scaling; det(A) = 0 means A is singular (non-invertible).",
      },
      inv: {
        zh: "僅當方陣 det(A) ≠ 0 時存在唯一逆矩陣，滿足 AA⁻¹ = A⁻¹A = I。",
        en: "A square matrix is invertible iff det(A) ≠ 0, satisfying AA⁻¹ = A⁻¹A = I.",
      },
      scalar: {
        zh: "純量乘法把每個元素乘以 k，對 n×n 方陣有 det(kA) = kⁿ det(A)。",
        en: "Scalar multiplication scales every entry by k; for n×n matrices, det(kA) = kⁿ det(A).",
      },
    };
    return map[op];
  }, [op]);

  return (
    <div className="studio-page matrix-workspace">
      <div className="studio-subbar">
        <div className="studio-title-inline">
          <h1>{zh ? "矩陣工作室" : "Matrix Studio"}</h1>
          <p>
            {zh
              ? "精確分數與表達式引擎 · 支援 AB、A⁻¹、A/2、I、rank、rref、adj"
              : "Exact rational & expression engine · AB, A⁻¹, A/2, I, rank, rref, adj"}
          </p>
        </div>

        <div className="studio-tabs-bar" role="tablist">
          {([
            { id: "expr", zh: "運算式", en: "Expression" },
            { id: "ops", zh: "標準運算", en: "Operations" },
            { id: "transform", zh: "2D 變換圖", en: "2D Visual" },
            { id: "practice", zh: "練習題", en: "Practice" },
          ] as const).map((item) => (
            <button
              key={item.id}
              type="button"
              role="tab"
              aria-selected={tab === item.id}
              onClick={() => setTab(item.id)}
              className={`studio-tab-btn${tab === item.id ? " is-active" : ""}`}
            >
              {zh ? item.zh : item.en}
            </button>
          ))}
        </div>
      </div>

      {/* ── TAB 1: Expression Studio ── */}
      {tab === "expr" && (
        <div className="studio-split studio-split-wide">
          {/* Left: Matrix definitions + Expression bar */}
          <section className="studio-pane">
            <div className="studio-pane-header">
              <span className="text-xs font-semibold uppercase tracking-wider text-primary">
                {zh ? "定義矩陣與運算式" : "Matrices & Expression"}
              </span>
              <div className="flex items-center gap-1">
                {[1, 2, 3, 4].map((n) => (
                  <button
                    key={n}
                    type="button"
                    onClick={() => setNumExprMats(n)}
                    aria-pressed={numExprMats === n}
                    className={`h-6 w-6 rounded text-xs font-mono font-semibold transition-colors ${
                      numExprMats === n
                        ? "bg-primary text-primary-foreground"
                        : "border border-border bg-card text-foreground hover:bg-secondary"
                    }`}
                  >
                    {n}
                  </button>
                ))}
              </div>
            </div>

            <div className="studio-pane-scroll space-y-3">
              {/* Presets */}
              <div className="flex flex-wrap gap-1.5">
                {EXPR_PRESETS.map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => applyExprPreset(p)}
                    className="studio-preset-pill"
                  >
                    {zh ? p.zh : p.en}
                  </button>
                ))}
              </div>

              {/* Expression input */}
              <div className="space-y-1.5 rounded-xl border border-primary/30 bg-primary/5 p-2.5">
                <label
                  htmlFor="matrix-expression"
                  className="block text-xs font-semibold text-primary"
                >
                  {zh ? "矩陣運算式（即時精確求值）" : "Matrix Expression (Live Exact Eval)"}
                </label>
                <input
                  id="matrix-expression"
                  type="text"
                  value={exprInput}
                  onChange={(e) => setExprInput(e.target.value)}
                  placeholder={zh ? "例：A^-1 * B 或 0.5*A + I" : "e.g. A^-1 * B or 0.5*A + I"}
                  className="h-10 w-full rounded-lg border border-border bg-card px-3 font-mono text-sm text-foreground focus:border-primary focus:outline-none focus:ring-2 focus:ring-ring"
                />
                <div className="flex flex-wrap gap-1">
                  {QUICK_EXPR_CHIPS.map((chip) => (
                    <button
                      key={chip}
                      type="button"
                      onClick={() => setExprInput(chip)}
                      className="rounded border border-border bg-card px-2 py-0.5 font-mono text-xs text-foreground hover:border-primary hover:text-primary"
                    >
                      {chip}
                    </button>
                  ))}
                </div>
              </div>

              {/* Matrix cards */}
              <div className="space-y-2.5">
                {Array.from({ length: numExprMats }, (_, idx) => {
                  const m = exprMats[idx];
                  const label = EXPR_LABELS[idx];
                  const color = EXPR_COLORS[idx];
                  return (
                    <div
                      key={label}
                      className="rounded-xl border border-border bg-[#fffefa] p-2.5 space-y-2 shadow-[0_1px_4px_rgba(15,23,42,0.04)]"
                      style={{ borderLeft: `3.5px solid ${color}` }}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <span
                            className="flex h-6 w-6 items-center justify-center rounded font-mono text-xs font-bold"
                            style={{ background: color + "1a", color }}
                          >
                            {label}
                          </span>
                          <span className="text-xs font-semibold text-foreground">
                            {zh ? `矩陣 ${label}` : `Matrix ${label}`}
                          </span>
                        </div>
                        <div className="flex items-center gap-1.5 text-xs">
                          <select
                            value={m.rows}
                            aria-label={`${label} rows`}
                            onChange={(e) => updateExprMatDim(idx, Number(e.target.value), m.cols)}
                            className="h-7 rounded border border-border bg-background px-1.5 font-mono text-xs"
                          >
                            {[1, 2, 3, 4].map((d) => (
                              <option key={d} value={d}>{d}</option>
                            ))}
                          </select>
                          <span className="text-muted-foreground">×</span>
                          <select
                            value={m.cols}
                            aria-label={`${label} cols`}
                            onChange={(e) => updateExprMatDim(idx, m.rows, Number(e.target.value))}
                            className="h-7 rounded border border-border bg-background px-1.5 font-mono text-xs"
                          >
                            {[1, 2, 3, 4].map((d) => (
                              <option key={d} value={d}>{d}</option>
                            ))}
                          </select>
                        </div>
                      </div>
                      <div
                        className="grid gap-1.5"
                        style={{ gridTemplateColumns: `repeat(${m.cols}, minmax(0, 1fr))` }}
                      >
                        {Array.from({ length: m.rows }, (_, r) =>
                          Array.from({ length: m.cols }, (_, c) => (
                            <MathCellInput
                              key={`${r}-${c}`}
                              value={0}
                              rawText={m.grid[r]?.[c] ?? ""}
                              onValueChange={(_, raw) => updateExprMatCell(idx, r, c, raw)}
                              aria-label={`${label} (${r + 1},${c + 1})`}
                              className="matrix-cell !h-9 !w-full !text-sm"
                            />
                          ))
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </section>

          {/* Right: Live Result + Tabbed Steps */}
          <section className="studio-pane">
            <div className="studio-pane-header">
              <div className="flex items-center gap-2">
                <CheckCircle2 size={15} className="text-primary" />
                <span className="text-xs font-semibold text-foreground">
                  {zh ? "精確符號結果" : "Exact Symbolic Result"}
                </span>
                {exprEval.ok && (
                  <span className="rounded bg-primary/10 px-2 py-0.5 font-mono text-xs text-primary">
                    {exprEval.dim}
                  </span>
                )}
              </div>
              <div className="studio-tabs-bar">
                <button
                  type="button"
                  onClick={() => setExprRightTab("result")}
                  className={`studio-tab-btn${exprRightTab === "result" ? " is-active" : ""}`}
                >
                  {zh ? "結果與直覺" : "Result"}
                </button>
                <button
                  type="button"
                  onClick={() => setExprRightTab("steps")}
                  className={`studio-tab-btn${exprRightTab === "steps" ? " is-active" : ""}`}
                >
                  {zh ? `逐步推導 (${exprEval.ok ? exprEval.steps.length : 0})` : `Steps (${exprEval.ok ? exprEval.steps.length : 0})`}
                </button>
              </div>
            </div>

            <div className="studio-pane-scroll space-y-3">
              {!exprEval.ok ? (
                <div
                  role="alert"
                  className="studio-result-banner is-rose flex items-start gap-2.5 text-sm text-destructive"
                >
                  <AlertCircle size={16} className="mt-0.5 shrink-0" />
                  <span>{exprEval.error}</span>
                </div>
              ) : exprRightTab === "result" ? (
                <>
                  <div className="studio-result-banner space-y-2">
                    <div className="flex items-center justify-between gap-2 text-xs text-primary">
                      <code className="rounded bg-primary/10 px-2 py-0.5 font-mono font-semibold">
                        {exprInput.trim()}
                      </code>
                      <span className="font-semibold">
                        {zh ? "精確有理數" : "Exact Rational"}
                      </span>
                    </div>
                    <div className="overflow-x-auto py-1.5">
                      <KatexRenderer latex={exprEval.latex} displayMode />
                    </div>
                  </div>

                  {exprEval.preview2x2 && (
                    <MatrixDetMiniPreview
                      matrix={exprEval.preview2x2}
                      title={exprEval.previewLabel}
                      zh={zh}
                      onOpenFull2D={() => {
                        const m = exprEval.preview2x2!;
                        setTransformMat([
                          [m[0][0], m[0][1]],
                          [m[1][0], m[1][1]],
                        ]);
                        setTransformRaw([
                          [String(Number(m[0][0].toFixed(3))), String(Number(m[0][1].toFixed(3)))],
                          [String(Number(m[1][0].toFixed(3))), String(Number(m[1][1].toFixed(3)))],
                        ]);
                        setTab("transform");
                      }}
                    />
                  )}

                  <div className="studio-tip flex items-start gap-2">
                    <Lightbulb size={15} className="mt-0.5 shrink-0 text-primary" />
                    <div>
                      <strong className="font-semibold">
                        {zh ? "概念提示：" : "Intuition: "}
                      </strong>
                      {zh ? exprTip.zh : exprTip.en}
                    </div>
                  </div>

                  {/* Compact syntax cheat-sheet */}
                  <div className="mb-6 rounded-xl border border-border bg-[#fafaf4] p-3">
                    <div className="mb-2 flex items-center justify-between gap-2">
                      <p className="text-xs font-semibold text-foreground">
                        {zh ? "支援語法速查" : "Supported Syntax"}
                      </p>
                      {exprEval.steps.length > 0 && (
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => setExprRightTab("steps")}
                          className="h-7 gap-1.5 px-2.5 text-xs"
                        >
                          <Play size={12} />
                          {zh ? `查看完整 ${exprEval.steps.length} 步推導` : `View ${exprEval.steps.length} steps`}
                        </Button>
                      )}
                    </div>
                    <div className="grid grid-cols-2 gap-x-4 gap-y-1.5 font-mono text-xs text-muted-foreground sm:grid-cols-3">
                      <span><strong className="text-foreground">AB, 2A</strong> {zh ? "隱式乘積" : "implicit mul"}</span>
                      <span><strong className="text-foreground">A/2, 0.5*A</strong> {zh ? "除法與小數" : "div & decimals"}</span>
                      <span><strong className="text-foreground">A^-1, inv(A)</strong> {zh ? "逆矩陣" : "inverse"}</span>
                      <span><strong className="text-foreground">A^T, A&apos;</strong> {zh ? "轉置" : "transpose"}</span>
                      <span><strong className="text-foreground">I, I3</strong> {zh ? "單位矩陣" : "identity"}</span>
                      <span><strong className="text-foreground">rank / rref / adj</strong> {zh ? "秩／最簡／伴隨" : "rank/rref/adj"}</span>
                    </div>
                  </div>
                </>
              ) : (
                <StepDisplay
                  steps={exprEval.steps}
                  title={zh ? "表達式逐步推導" : "Expression Derivation"}
                />
              )}
            </div>
          </section>
        </div>
      )}

      {/* ── TAB 2: Standard Operations Studio ── */}
      {tab === "ops" && (
        <div className="studio-split studio-split-wide">
          <section className="studio-pane">
            <div className="studio-pane-header">
              <span className="text-xs font-semibold uppercase tracking-wider text-primary">
                {zh ? "選擇運算與矩陣" : "Operation & Matrices"}
              </span>
              <Button
                variant="ghost"
                size="sm"
                className="h-7 gap-1 px-2 text-xs"
                onClick={() =>
                  setOpsMats(
                    opsMats.map((m) => ({
                      ...m,
                      data: m.data.map((r) => r.map(() => 0)),
                      rawGrid: m.rawGrid.map((r) => r.map(() => "0")),
                    }))
                  )
                }
              >
                <RotateCcw size={12} />
                {t.reset}
              </Button>
            </div>

            <div className="studio-pane-scroll space-y-3">
              {/* Operation chips */}
              <div className="grid grid-cols-4 gap-1.5">
                {OPERATIONS.map((o) => (
                  <button
                    key={o.id}
                    type="button"
                    aria-pressed={op === o.id}
                    onClick={() => handleOpChange(o.id)}
                    className={`rounded-lg border px-2 py-1.5 text-xs font-semibold transition-colors ${
                      op === o.id
                        ? "border-primary bg-primary text-primary-foreground shadow-sm"
                        : "border-border bg-card text-foreground hover:border-primary/40 hover:bg-secondary"
                    }`}
                  >
                    <span className="block font-mono text-xs">{o.symbol}</span>
                    <span className="block truncate text-[11px] opacity-90">{opLabels[o.id]}</span>
                  </button>
                ))}
              </div>

              {op === "scalar" && (
                <div className="flex items-center gap-3 rounded-lg border border-border bg-secondary/40 px-3 py-2">
                  <label htmlFor="matrix-scalar" className="text-xs font-semibold text-foreground">
                    {t.scalarValue} k =
                  </label>
                  <MathCellInput
                    id="matrix-scalar"
                    value={scalar}
                    rawText={scalarRaw}
                    onValueChange={(v, raw) => {
                      setScalar(v);
                      setScalarRaw(raw);
                    }}
                    className="matrix-cell !h-8 !w-24 !text-sm"
                  />
                </div>
              )}

              {/* Matrix cards */}
              <div className="space-y-2.5">
                {opsMats.map((m, idx) => (
                  <div key={m.id} className="rounded-xl border border-border bg-[#fffefa] p-2.5 space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <DimSelector
                        label={`${zh ? "矩陣" : "Matrix"} ${EXPR_LABELS[idx]}`}
                        rows={m.rows}
                        cols={m.cols}
                        onRowsChange={(r) =>
                          opInfo.needsSquare ? resizeOpsMat(m.id, r, r) : resizeOpsMat(m.id, r, m.cols)
                        }
                        onColsChange={(c) =>
                          opInfo.needsSquare ? resizeOpsMat(m.id, c, c) : resizeOpsMat(m.id, m.rows, c)
                        }
                        rowsLabel={t.matrixRows}
                        colsLabel={t.matrixCols}
                        squareOnly={opInfo.needsSquare}
                      />
                      {opInfo.needsMulti && opsMats.length > 2 && (
                        <button
                          type="button"
                          onClick={() => removeOpsMat(m.id)}
                          className="rounded p-1 text-muted-foreground hover:bg-destructive/10 hover:text-destructive"
                          aria-label={zh ? "刪除矩陣" : "Remove matrix"}
                        >
                          <Trash2 size={14} />
                        </button>
                      )}
                    </div>
                    <MatrixInput
                      label=""
                      matrix={m.data}
                      rawGrid={m.rawGrid}
                      compact
                      onChange={(data, rawGrid) => updateOpsMat(m.id, data, rawGrid)}
                    />
                  </div>
                ))}

                {opInfo.needsMulti && opsMats.length < 4 && (
                  <button
                    type="button"
                    onClick={addOpsMat}
                    className="flex w-full items-center justify-center gap-1.5 rounded-lg border border-dashed border-border py-2 text-xs font-medium text-muted-foreground hover:border-primary hover:text-primary"
                  >
                    <Plus size={14} />
                    {zh ? "新增矩陣" : "Add Matrix"}
                  </button>
                )}
              </div>
            </div>
          </section>

          <section className="studio-pane">
            <div className="studio-pane-header">
              <span className="text-xs font-semibold text-primary">
                {opLabels[op]} · {opInfo.symbol}
              </span>
              <div className="studio-tabs-bar">
                <button
                  type="button"
                  onClick={() => setOpsRightTab("result")}
                  className={`studio-tab-btn${opsRightTab === "result" ? " is-active" : ""}`}
                >
                  {zh ? "精確答案" : "Result"}
                </button>
                <button
                  type="button"
                  onClick={() => setOpsRightTab("steps")}
                  className={`studio-tab-btn${opsRightTab === "steps" ? " is-active" : ""}`}
                >
                  {zh ? `逐步推導 (${opsCalc.result?.steps.length ?? 0})` : `Steps (${opsCalc.result?.steps.length ?? 0})`}
                </button>
              </div>
            </div>

            <div className="studio-pane-scroll space-y-3">
              {opsCalc.error ? (
                <div role="alert" className="studio-result-banner is-rose flex items-start gap-2 text-sm text-destructive">
                  <AlertCircle size={16} className="mt-0.5 shrink-0" />
                  <span>{opsCalc.error}</span>
                </div>
              ) : opsRightTab === "result" && opsCalc.result ? (
                <>
                  <div className="studio-result-banner space-y-2">
                    <p className="text-xs font-semibold text-primary">
                      {zh ? "即時精確結果" : "Live Exact Answer"}
                    </p>
                    <div className="overflow-x-auto py-1">
                      <KatexRenderer
                        latex={
                          opsCalc.result.scalar !== undefined
                            ? `\\det(A) = ${fmt(opsCalc.result.scalar)}`
                            : opsCalc.result.result
                              ? matrixToLatex(opsCalc.result.result)
                              : ""
                        }
                        displayMode
                      />
                    </div>
                  </div>
                  <div className="studio-tip flex items-start gap-2">
                    <Lightbulb size={15} className="mt-0.5 shrink-0 text-primary" />
                    <span>{zh ? opTip.zh : opTip.en}</span>
                  </div>
                  {opsCalc.result.steps.length > 0 && (
                    <StepDisplay
                      steps={opsCalc.result.steps}
                      title={zh ? "教科書逐步推導" : "Textbook Step-by-Step"}
                    />
                  )}
                </>
              ) : (
                opsCalc.result && (
                  <StepDisplay
                    steps={opsCalc.result.steps}
                    title={zh ? "教科書逐步推導" : "Textbook Step-by-Step"}
                  />
                )
              )}
            </div>
          </section>
        </div>
      )}

      {/* ── TAB 3: 2D Transform Visual ── */}
      {tab === "transform" && (
        <div className="studio-split studio-split-narrow">
          <section className="studio-pane">
            <div className="studio-pane-header">
              <span className="text-xs font-semibold text-primary">
                {zh ? "2×2 變換矩陣 A" : "2×2 Matrix A"}
              </span>
              <span className="rounded bg-primary/10 px-2 py-0.5 font-mono text-xs text-primary">
                det A = {fmt(det2D)}
              </span>
            </div>
            <div className="studio-pane-scroll space-y-3">
              <div className="flex flex-wrap gap-1.5">
                {[
                  { zh: "旋轉 90°", en: "Rot 90°", m: [[0, -1], [1, 0]], g: [["0", "-1"], ["1", "0"]] },
                  { zh: "水平剪切", en: "Shear H", m: [[1, 1], [0, 1]], g: [["1", "1"], ["0", "1"]] },
                  { zh: "拉伸 ×2", en: "Scale ×2", m: [[2, 0], [0, 2]], g: [["2", "0"], ["0", "2"]] },
                  { zh: "反射 y=x", en: "Reflect y=x", m: [[0, 1], [1, 0]], g: [["0", "1"], ["1", "0"]] },
                  { zh: "x 軸投影", en: "Proj x", m: [[1, 0], [0, 0]], g: [["1", "0"], ["0", "0"]] },
                ].map((p) => (
                  <button
                    key={p.en}
                    type="button"
                    onClick={() => {
                      setTransformMat(p.m);
                      setTransformRaw(p.g);
                    }}
                    className="studio-preset-pill"
                  >
                    {zh ? p.zh : p.en}
                  </button>
                ))}
              </div>
              <MatrixInput
                label={zh ? "矩陣 A（支援分數 1/2、sqrt(2)）" : "Matrix A (supports 1/2, sqrt(2))"}
                matrix={transformMat}
                rawGrid={transformRaw}
                onChange={(m, g) => {
                  setTransformMat(m);
                  if (g) setTransformRaw(g);
                }}
              />
              <div className="studio-tip">
                {zh
                  ? "紅箭頭 Ae₁ 是第 1 直行，綠箭頭 Ae₂ 是第 2 直行；著色平行四邊形面積 = |det A|。"
                  : "Red arrow Ae₁ is col 1, green arrow Ae₂ is col 2; shaded parallelogram area = |det A|."}
              </div>
            </div>
          </section>

          <section className="studio-pane">
            <div className="studio-pane-header">
              <span className="text-xs font-semibold text-foreground">
                {zh ? "互動幾何視覺化（可縮放拖曳）" : "Interactive 2D Geometry (Zoom & Pan)"}
              </span>
            </div>
            <div className="studio-pane-scroll">
              <MatrixTransformPlot matrix={transformMat} lang={lang} />
            </div>
          </section>
        </div>
      )}

      {/* ── TAB 4: Practice ── */}
      {tab === "practice" && (
        <div className="studio-pane flex-1">
          <div className="studio-pane-scroll">
            <PracticePanel
              generateQuestion={genQuestion}
              moduleLabel={zh ? "矩陣練習" : "Matrix Practice"}
            />
          </div>
        </div>
      )}
    </div>
  );
}
