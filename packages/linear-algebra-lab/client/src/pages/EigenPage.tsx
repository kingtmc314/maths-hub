// EigenPage — 1-Page Textbook Studio for Eigenvalues & Eigenvectors (Real, Repeated Basis & Complex ℂ)
import { useState, useCallback, useMemo } from "react";
import { useLanguage } from "@/contexts/LanguageContext";
import MatrixInput from "@/components/MatrixInput";
import KatexRenderer from "@/components/KatexRenderer";
import StepDisplay from "@/components/StepDisplay";
import PracticePanel from "@/components/PracticePanel";
import { computeEigen, type EigenResult } from "@/lib/eigenMath";
import { fmt as fmtShared } from "@/lib/matrixMath";
import { eigenvectorDiagnostics } from "@/lib/Phase20eigen";
import { generateEigenQuestion } from "@/lib/practiceGenerator";
import { Button } from "@/components/ui/button";
import { AlertCircle, CheckCircle2, Lightbulb, RotateCcw, Sparkles } from "lucide-react";

type Matrix = number[][];

function resizePreserving(prev: Matrix, size: number): Matrix {
  return Array.from({ length: size }, (_, r) =>
    Array.from({ length: size }, (_, c) => prev[r]?.[c] ?? (r === c ? 1 : 0))
  );
}

function resizeRawPreserving(prev: string[][], size: number): string[][] {
  return Array.from({ length: size }, (_, r) =>
    Array.from({ length: size }, (_, c) => prev[r]?.[c] ?? (r === c ? "1" : "0"))
  );
}

const EIGEN_PRESETS = [
  {
    id: "sym-2x2",
    zh: "對稱矩陣（正交特徵向）",
    en: "Symmetric 2×2",
    size: 2 as const,
    m: [[4, 1], [1, 4]],
    tipZh: "實對稱矩陣的特徵值必為實數，且不同特徵值對應的特徵向量互相垂直。",
    tipEn: "Real symmetric matrices always have real eigenvalues and orthogonal eigenvectors.",
  },
  {
    id: "tri-2x2",
    zh: "上三角（含 [0,1]）",
    en: "Triangular 2×2",
    size: 2 as const,
    m: [[2, 0], [0, 5]],
    tipZh: "對角／三角矩陣的特徵值就是主對角線元素，標準基底 e₁=[1,0]ᵀ、e₂=[0,1]ᵀ 即為特徵向量。",
    tipEn: "Eigenvalues of diagonal/triangular matrices are the diagonal entries; e₁, e₂ are eigenvectors.",
  },
  {
    id: "repeat-2I",
    zh: "重根 2I₂（2D 完整基底）",
    en: "Repeated 2I₂ (Full Basis)",
    size: 2 as const,
    m: [[2, 0], [0, 2]],
    tipZh: "λ = 2 為二重根，零空間為整個 ℝ²，因此有 2 個線性獨立特徵向量構成完整基底。",
    tipEn: "λ = 2 has multiplicity 2 and geometric multiplicity 2: every nonzero vector is an eigenvector.",
  },
  {
    id: "rot-90",
    zh: "旋轉 90°（複共軛 ±i）",
    en: "90° Rotation (±i ∈ ℂ)",
    size: 2 as const,
    m: [[0, -1], [1, 0]],
    tipZh: "平面旋轉 90° 沒有實數不變方向，因此特徵值是一對複共軛 λ = ±i ∈ ℂ。",
    tipEn: "A 90° rotation keeps no real line invariant, yielding complex conjugate eigenvalues λ = ±i.",
  },
  {
    id: "diag-3x3",
    zh: "3×3 重根 diag(1,1,4)",
    en: "3×3 diag(1,1,4)",
    size: 3 as const,
    m: [[1, 0, 0], [0, 1, 0], [0, 0, 4]],
    tipZh: "λ = 1 對應二維特徵平面 span{e₁, e₂}，λ = 4 對應 z 軸 e₃，共 3 個獨立特徵向量。",
    tipEn: "λ = 1 spans the 2D xy-plane and λ = 4 spans the z-axis, giving 3 independent eigenvectors.",
  },
  {
    id: "id-3x3",
    zh: "3×3 單位矩陣 I₃",
    en: "3×3 Identity I₃",
    size: 3 as const,
    m: [[1, 0, 0], [0, 1, 0], [0, 0, 1]],
    tipZh: "p = 0 三重根 λ = 1：零空間為整個 ℝ³，回傳標準三維基底 {e₁, e₂, e₃}。",
    tipEn: "Triple root λ = 1 (depressed cubic p = 0): full 3D eigenspace basis {e₁, e₂, e₃}.",
  },
];

function Eigen2DVisual({
  matrix,
  result,
  zh,
}: {
  matrix: Matrix;
  result: EigenResult;
  zh: boolean;
}) {
  if (matrix.length !== 2) return null;
  const W = 380;
  const H = 260;
  const cx = W / 2;
  const cy = H / 2;

  const circlePts = Array.from({ length: 73 }, (_, i) => {
    const t = (2 * Math.PI * i) / 72;
    return [Math.cos(t), Math.sin(t)] as const;
  });
  const ellipsePts = circlePts.map(([x, y]) => [
    matrix[0][0] * x + matrix[0][1] * y,
    matrix[1][0] * x + matrix[1][1] * y,
  ] as const);

  const maxCoord = Math.max(
    1.8,
    ...ellipsePts.flat().map(Math.abs),
    ...result.eigenvalues.map((l) => Math.abs(l) + 0.5)
  );
  const scale = Math.min(W, H) * 0.4 / maxCoord;
  const sx = (x: number) => cx + x * scale;
  const sy = (y: number) => cy - y * scale;
  const colors = ["#096b62", "#b46a0e", "#6d3b9e"];

  return (
    <div className="rounded-xl border border-border bg-[#fafaf4] p-3 space-y-2">
      <div className="flex items-center justify-between text-xs">
        <span className="font-semibold text-foreground">
          {zh ? "2D 特徵方向幾何圖（單位圓 → 橢圓）" : "2D Eigendirections (Unit Circle → Ellipse)"}
        </span>
        <span className="font-mono text-muted-foreground">Av = λv</span>
      </div>
      <svg viewBox={`0 0 ${W} ${H}`} className="w-full max-h-[245px] rounded-lg border border-border bg-white">
        <defs>
          {colors.map((c, idx) => (
            <marker
              key={c}
              id={`eig-arr-${idx}`}
              viewBox="0 0 8 8"
              refX="6"
              refY="4"
              markerWidth="6"
              markerHeight="6"
              orient="auto"
            >
              <path d="M0 0 L8 4 L0 8 Z" fill={c} />
            </marker>
          ))}
        </defs>
        <line x1="16" y1={cy} x2={W - 16} y2={cy} stroke="#ccd5d0" strokeWidth="1" />
        <line x1={cx} y1="16" x2={cx} y2={H - 16} stroke="#ccd5d0" strokeWidth="1" />

        {/* Original unit circle */}
        <polyline
          fill="none"
          stroke="#9aa8a4"
          strokeWidth="1.4"
          strokeDasharray="4 3"
          points={circlePts.map(([x, y]) => `${sx(x)},${sy(y)}`).join(" ")}
        />
        {/* Transformed image A(S¹) */}
        <polygon
          fill="rgba(9,107,98,0.09)"
          stroke="#096b62"
          strokeWidth="2"
          points={ellipsePts.map(([x, y]) => `${sx(x)},${sy(y)}`).join(" ")}
        />

        {/* Real eigenvectors & scaled Av */}
        {!result.isComplex &&
          result.eigenvectors.slice(0, 2).map((v, i) => {
            const norm = Math.hypot(v[0], v[1]) || 1;
            const ux = v[0] / norm;
            const uy = v[1] / norm;
            const lam = result.eigenvalues[i] ?? 1;
            const color = colors[i % colors.length];
            const span = maxCoord * 1.15;
            return (
              <g key={i}>
                {/* Invariant eigenline */}
                <line
                  x1={sx(-ux * span)}
                  y1={sy(-uy * span)}
                  x2={sx(ux * span)}
                  y2={sy(uy * span)}
                  stroke={color}
                  strokeWidth="1"
                  strokeDasharray="5 4"
                  opacity="0.5"
                />
                {/* Unit eigenvector v */}
                <line
                  x1={cx}
                  y1={cy}
                  x2={sx(ux)}
                  y2={sy(uy)}
                  stroke={color}
                  strokeWidth="2.8"
                  markerEnd={`url(#eig-arr-${i})`}
                />
                {/* Scaled Av = λv */}
                <circle cx={sx(ux * lam)} cy={sy(uy * lam)} r="4.2" fill={color} stroke="#fff" strokeWidth="1.5" />
                <text
                  x={sx(ux * lam) + 7}
                  y={sy(uy * lam) - 5}
                  fontSize="11"
                  fontWeight="700"
                  fill={color}
                  fontFamily="IBM Plex Mono, monospace"
                >
                  λ{i + 1}v{i + 1}
                </text>
              </g>
            );
          })}

        {result.isComplex && (
          <text
            x={cx}
            y={H - 18}
            textAnchor="middle"
            fontSize="11.5"
            fontWeight="600"
            fill="#6d3b9e"
          >
            {zh
              ? "純旋轉／螺旋：無實數不變直線（複共軛特徵值 ∈ ℂ）"
              : "Rotation / spiral: no real invariant line (complex eigenvalues ∈ ℂ)"}
          </text>
        )}
      </svg>
    </div>
  );
}

export default function EigenPage() {
  const { t, lang } = useLanguage();
  const zh = lang === "zh";
  const genQuestion = useCallback(() => generateEigenQuestion(lang), [lang]);

  const [workspaceTab, setWorkspaceTab] = useState<"calc" | "practice">("calc");
  const [rightTab, setRightTab] = useState<"summary" | "steps">("summary");
  const [size, setSize] = useState<2 | 3>(2);
  const [matrix, setMatrix] = useState<Matrix>([[4, 1], [1, 4]]);
  const [rawGrid, setRawGrid] = useState<string[][]>([["4", "1"], ["1", "4"]]);
  const [activeTip, setActiveTip] = useState({
    zh: EIGEN_PRESETS[0].tipZh,
    en: EIGEN_PRESETS[0].tipEn,
  });

  function handleSizeChange(newSize: 2 | 3) {
    setSize(newSize);
    setMatrix((prev) => resizePreserving(prev, newSize));
    setRawGrid((prev) => resizeRawPreserving(prev, newSize));
  }

  function applyPreset(p: (typeof EIGEN_PRESETS)[number]) {
    setSize(p.size);
    setMatrix(p.m.map((r) => [...r]));
    setRawGrid(p.m.map((r) => r.map(String)));
    setActiveTip({ zh: p.tipZh, en: p.tipEn });
  }

  function handleReset() {
    const id = Array.from({ length: size }, (_, r) =>
      Array.from({ length: size }, (_, c) => (r === c ? 1 : 0))
    );
    setMatrix(id);
    setRawGrid(id.map((r) => r.map(String)));
  }

  const computed = useMemo(() => {
    if (matrix.some((row) => row.some((c) => !Number.isFinite(c)))) {
      return { error: t.errInvalidInput };
    }
    try {
      const res = computeEigen(matrix);
      return { result: res, error: res.error };
    } catch {
      return { error: zh ? "計算失敗，請檢查矩陣元素。" : "Computation failed; check entries." };
    }
  }, [matrix, t.errInvalidInput, zh]);

  const result = computed.result;
  const error = computed.error;

  const diagnostics = useMemo(
    () =>
      result
        ? result.eigenvectors.map((v, i) =>
            eigenvectorDiagnostics(matrix, result.eigenvalues[i], v)
          )
        : [],
    [result, matrix]
  );

  const displaySteps = useMemo(
    () =>
      result
        ? result.steps.map((s) => ({
            description: `${zh ? s.titleZh : s.titleEn} — ${zh ? s.explanationZh : s.explanationEn}`,
            latex: s.latex,
          }))
        : [],
    [result, zh]
  );

  return (
    <div className="studio-page">
      <div className="studio-subbar">
        <div className="studio-title-inline">
          <h1>{zh ? "特徵值與特徵向量工作室" : "Eigenvalues & Eigenvectors Studio"}</h1>
          <p>
            {zh
              ? "完整零空間基底 · 支援重根特徵空間、複共軛特徵對 a±bi 與 2D 幾何視覺化"
              : "Full nullspace basis · Repeated eigenspaces, complex conjugate pairs a±bi & 2D plot"}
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
              moduleLabel={zh ? "特徵值練習" : "Eigenvalue Practice"}
            />
          </div>
        </div>
      ) : (
        <div className="studio-split">
          {/* LEFT PANE */}
          <section className="studio-pane">
            <div className="studio-pane-header">
              <div className="flex items-center gap-2">
                <span className="text-xs font-semibold uppercase tracking-wider text-primary">
                  {zh ? "方陣 A" : "Matrix A"}
                </span>
                <div className="inline-flex rounded-md border border-border bg-background p-0.5">
                  {([2, 3] as const).map((s) => (
                    <button
                      key={s}
                      type="button"
                      aria-pressed={size === s}
                      onClick={() => handleSizeChange(s)}
                      className={`rounded px-2.5 py-0.5 font-mono text-xs font-semibold ${
                        size === s
                          ? "bg-primary text-primary-foreground"
                          : "text-muted-foreground hover:text-foreground"
                      }`}
                    >
                      {s}×{s}
                    </button>
                  ))}
                </div>
              </div>
              <Button variant="ghost" size="sm" onClick={handleReset} className="h-7 gap-1 px-2 text-xs">
                <RotateCcw size={12} />
                {t.reset}
              </Button>
            </div>

            <div className="studio-pane-scroll space-y-3">
              {/* Presets */}
              <div className="flex flex-wrap gap-1.5">
                {EIGEN_PRESETS.map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => applyPreset(p)}
                    className="studio-preset-pill"
                  >
                    {zh ? p.zh : p.en}
                  </button>
                ))}
              </div>

              <div className="rounded-xl border border-border bg-[#fffefa] p-3">
                <MatrixInput
                  label={zh ? `輸入 ${size}×${size} 方陣 A（即時求解）` : `Enter ${size}×${size} Matrix A (Live)`}
                  matrix={matrix}
                  rawGrid={rawGrid}
                  onChange={(m, g) => {
                    setMatrix(m);
                    if (g) setRawGrid(g);
                  }}
                />
              </div>

              <div className="studio-tip flex items-start gap-2">
                <Lightbulb size={15} className="mt-0.5 shrink-0 text-primary" />
                <span>{zh ? activeTip.zh : activeTip.en}</span>
              </div>

              <div className="rounded-xl border border-border bg-[#fafaf4] p-3 text-xs space-y-1.5">
                <p className="font-semibold text-foreground">
                  {zh ? "特徵方程與驗算公式" : "Core Equations"}
                </p>
                <div className="overflow-x-auto">
                  <KatexRenderer latex="\det(A - \lambda I) = 0, \qquad (A - \lambda I)\mathbf{v} = \mathbf{0}" displayMode={false} />
                </div>
              </div>
            </div>
          </section>

          {/* RIGHT PANE */}
          <section className="studio-pane">
            <div className="studio-pane-header">
              <div className="flex items-center gap-2">
                <Sparkles size={15} className="text-primary" />
                <span className="text-xs font-semibold text-foreground">
                  {result?.isComplex
                    ? zh ? "特徵分析（含複數特徵對 ∈ ℂ）" : "Eigen Analysis (Complex Pairs ∈ ℂ)"
                    : zh ? "特徵值、基底與幾何圖" : "Eigenpairs & Geometry"}
                </span>
              </div>
              <div className="studio-tabs-bar">
                <button
                  type="button"
                  onClick={() => setRightTab("summary")}
                  className={`studio-tab-btn${rightTab === "summary" ? " is-active" : ""}`}
                >
                  {zh ? "結果與圖" : "Summary & Plot"}
                </button>
                <button
                  type="button"
                  onClick={() => setRightTab("steps")}
                  className={`studio-tab-btn${rightTab === "steps" ? " is-active" : ""}`}
                >
                  {zh ? `逐步推導 (${displaySteps.length})` : `Steps (${displaySteps.length})`}
                </button>
              </div>
            </div>

            <div className="studio-pane-scroll space-y-3">
              {error && (
                <div role="alert" className="studio-result-banner is-rose flex items-start gap-2 text-sm text-destructive">
                  <AlertCircle size={16} className="mt-0.5 shrink-0" />
                  <span>{error}</span>
                </div>
              )}

              {result && rightTab === "summary" && (
                <>
                  {/* Characteristic Polynomial */}
                  <div className="studio-result-banner space-y-1">
                    <span className="text-xs font-semibold text-primary">
                      {zh ? "特徵方程式" : "Characteristic Equation"}
                    </span>
                    <div className="overflow-x-auto">
                      <KatexRenderer latex={result.characteristicPolynomial} displayMode />
                    </div>
                  </div>

                  {/* Real Eigenpairs */}
                  {result.eigenvectors.length > 0 && (
                    <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                      {result.eigenvectors.map((v, i) => {
                        const diag = diagnostics[i];
                        return (
                          <div
                            key={i}
                            className="rounded-xl border border-border bg-[#fffefa] p-3 space-y-1.5"
                          >
                            <div className="flex items-center justify-between text-xs">
                              <span className="font-mono font-bold text-primary">
                                <KatexRenderer latex={`\\lambda_{${i + 1}} = ${fmtShared(result.eigenvalues[i])}`} displayMode={false} />
                              </span>
                              <span
                                className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-semibold ${
                                  diag?.valid
                                    ? "bg-primary/10 text-primary"
                                    : "bg-destructive/10 text-destructive"
                                }`}
                              >
                                {diag?.valid ? <CheckCircle2 size={12} /> : <AlertCircle size={12} />}
                                {diag?.valid ? "Av = λv ✓" : zh ? "殘差偏大" : "Check residual"}
                              </span>
                            </div>
                            <div className="overflow-x-auto">
                              <KatexRenderer
                                latex={`\\mathbf{v}_{${i + 1}} = \\begin{pmatrix}${v.map((c) => fmtShared(c)).join(" \\\\ ")}\\end{pmatrix}`}
                                displayMode
                              />
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}

                  {/* Complex Conjugate Eigenpairs */}
                  {result.complexPairs && result.complexPairs.length > 0 && (
                    <div className="space-y-2">
                      <h3 className="text-xs font-semibold text-purple-800">
                        {zh ? "複共軛特徵對（ℂⁿ 空間）" : "Complex Conjugate Eigenpairs (ℂⁿ)"}
                      </h3>
                      <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                        {result.complexPairs.map((pair, idx) => (
                          <div
                            key={idx}
                            className="rounded-xl border border-purple-200 bg-purple-50/40 p-3 space-y-1.5"
                          >
                            <div className="flex items-center justify-between text-xs">
                              <span className="font-semibold text-purple-900">
                                <KatexRenderer latex={`\\lambda = ${pair.eigenvalueLatex}`} displayMode={false} />
                              </span>
                              {pair.verified && (
                                <span className="rounded-full bg-purple-100 px-2 py-0.5 text-xs font-semibold text-purple-900">
                                  Av = λv ✓
                                </span>
                              )}
                            </div>
                            <div className="overflow-x-auto">
                              <KatexRenderer latex={`\\mathbf{v} = ${pair.eigenvectorLatex}`} displayMode />
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* 2D Geometric Plot */}
                  {size === 2 && <Eigen2DVisual matrix={matrix} result={result} zh={zh} />}
                </>
              )}

              {result && rightTab === "steps" && (
                <StepDisplay
                  steps={displaySteps}
                  title={zh ? "特徵值與零空間逐步推導" : "Eigenvalue & Nullspace Derivation"}
                />
              )}
            </div>
          </section>
        </div>
      )}
    </div>
  );
}
