// MatrixPowerPage — 1-Page Textbook Studio for Exact A^n (ALL Square Matrices + Symbolic Diagonalization)
import { useMemo, useState } from "react";
import { useLanguage } from "@/contexts/LanguageContext";
import MatrixInput from "@/components/MatrixInput";
import KatexRenderer from "@/components/KatexRenderer";
import StepDisplay from "@/components/StepDisplay";
import { type Matrix, matrixToLatex } from "@/lib/matrixMath";
import {
  computeMatrixPower,
  fmtExact,
  type MatrixPowerResult,
} from "@/lib/matrixPower";
import { buildPhase20powerSteps } from "@/lib/Phase20power";
import { Button } from "@/components/ui/button";
import { AlertCircle, CheckCircle2, Lightbulb, RotateCcw, Zap } from "lucide-react";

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

const POWER_PRESETS = [
  {
    id: "diag-m2",
    zh: "可對角化（M2 標準）",
    en: "Diagonalizable (M2)",
    size: 2 as const,
    m: [[2, 1], [1, 2]],
    n: 5,
    tipZh: "λ₁ = 3, λ₂ = 1，可寫成 A = PDP⁻¹，快速得到一般式 Aⁿ = PDⁿP⁻¹。",
    tipEn: "λ₁ = 3, λ₂ = 1: diagonalizable as A = PDP⁻¹, giving an explicit closed form in n.",
  },
  {
    id: "neg-eig",
    zh: "負特徵值 (-2)ⁿ",
    en: "Negative λ (-2)ⁿ",
    size: 2 as const,
    m: [[0, 2], [1, -1]],
    n: 4,
    tipZh: "特徵值 λ = 1, −2：符號公式嚴格加上括號 (−2)ⁿ 與乘號，避免符號歧義。",
    tipEn: "Eigenvalues λ = 1, −2: symbolic formula keeps (−2)ⁿ parentheses and clean spacing.",
  },
  {
    id: "jordan",
    zh: "若當塊（不可對角化）",
    en: "Jordan Block (Defective)",
    size: 2 as const,
    m: [[2, 1], [0, 2]],
    n: 5,
    tipZh: "雖然不可對角化，引擎自動切換「精確有理數二進制快速冪」，給出完全精確的 Aⁿ！",
    tipEn: "Not diagonalizable — engine seamlessly uses exact rational binary exponentiation for Aⁿ!",
  },
  {
    id: "rot90",
    zh: "旋轉 90°（複數特徵值）",
    en: "90° Rotation (Complex λ)",
    size: 2 as const,
    m: [[0, -1], [1, 0]],
    n: 4,
    tipZh: "旋轉 90° 四次回到單位矩陣 A⁴ = I，精確二進制快速冪完美支援複特徵值矩陣。",
    tipEn: "Rotating 90° four times gives A⁴ = I; exact binary exponentiation handles complex eigenvalues.",
  },
  {
    id: "fib",
    zh: "費氏矩陣 Fⁿ",
    en: "Fibonacci Matrix",
    size: 2 as const,
    m: [[1, 1], [1, 0]],
    n: 8,
    tipZh: "A = [[1,1],[1,0]] 的 n 次方直接產生費氏數列 Fₙ₊₁, Fₙ, Fₙ₋₁！",
    tipEn: "Powers of [[1,1],[1,0]] generate exact Fibonacci numbers Fₙ₊₁, Fₙ, Fₙ₋₁!",
  },
  {
    id: "upper-3x3",
    zh: "3×3 上三角冪",
    en: "3×3 Triangular",
    size: 3 as const,
    m: [[1, 1, 0], [0, 2, 1], [0, 0, 3]],
    n: 4,
    tipZh: "三個相異特徵值 1, 2, 3，3×3 完全可對角化並展開精確分數矩陣。",
    tipEn: "Three distinct eigenvalues 1, 2, 3 yield full 3×3 diagonalization and exact entries.",
  },
];

export default function MatrixPowerPage() {
  const { t, lang } = useLanguage();
  const zh = lang === "zh";
  const [size, setSize] = useState<2 | 3>(2);
  const [matA, setMatA] = useState<Matrix>([[2, 1], [1, 2]]);
  const [rawGrid, setRawGrid] = useState<string[][]>([["2", "1"], ["1", "2"]]);
  const [nValue, setNValue] = useState<number>(5);
  const [rightTab, setRightTab] = useState<"result" | "steps">("result");
  const [activeTip, setActiveTip] = useState({
    zh: POWER_PRESETS[0].tipZh,
    en: POWER_PRESETS[0].tipEn,
  });
  const [result, setResult] = useState<MatrixPowerResult | null>(() =>
    computeMatrixPower([[2, 1], [1, 2]], 5)
  );
  const [error, setError] = useState<string | null>(null);

  const derivationSteps = useMemo(() => {
    if (!result) return [];
    if (!result.error) return buildPhase20powerSteps(result, zh ? "zh" : "en");
    return result.steps.map((step) => ({
      description: `${zh ? step.titleZh : step.titleEn} — ${zh ? step.explanationZh : step.explanationEn}`,
      latex: step.latex,
    }));
  }, [result, zh]);

  function clearResult() {
    setResult(null);
    setError(null);
  }

  function handleSizeChange(s: 2 | 3) {
    setSize(s);
    setMatA((prev) => resizePreserving(prev, s));
    setRawGrid((prev) => resizeRawPreserving(prev, s));
    clearResult();
  }

  function applyPreset(p: (typeof POWER_PRESETS)[number]) {
    setSize(p.size);
    const copy = p.m.map((r) => [...r]);
    setMatA(copy);
    setRawGrid(copy.map((r) => r.map(String)));
    setNValue(p.n);
    setActiveTip({ zh: p.tipZh, en: p.tipEn });
    setError(null);
    setResult(computeMatrixPower(copy, p.n));
  }

  function handleCompute() {
    clearResult();
    if (!Number.isSafeInteger(nValue) || nValue < -20 || nValue > 100) {
      setError(
        zh
          ? "指數 n 必須為 −20 至 100 之間的整數（負指數需矩陣可逆）。"
          : "Exponent n must be an integer between −20 and 100 (negative n requires invertibility)."
      );
      return;
    }
    if (!matA.every((row) => row.every(Number.isFinite))) {
      setError(
        zh ? "矩陣元素必須為有限實數。" : "Matrix entries must be finite real numbers."
      );
      return;
    }
    try {
      const res = computeMatrixPower(matA, nValue);
      if (res.error) {
        setResult(res);
        setError(
          res.error === "singular_negative_power"
            ? zh ? "矩陣奇異（不可逆），無法計算負指數 Aⁿ。" : "Matrix is singular and has no negative powers."
            : res.error
        );
      } else {
        setResult(res);
      }
    } catch {
      setError(zh ? "計算錯誤，請檢查輸入。" : "Computation error; check input.");
    }
  }

  function handleReset() {
    const id = Array.from({ length: size }, (_, r) =>
      Array.from({ length: size }, (_, c) => (r === c ? 1 : 0))
    );
    setMatA(id);
    setRawGrid(id.map((r) => r.map(String)));
    setNValue(3);
    clearResult();
  }

  return (
    <div className="studio-page">
      <div className="studio-subbar">
        <div className="studio-title-inline">
          <h1>{zh ? "矩陣 n 次方工作室" : "Matrix Power Aⁿ Studio"}</h1>
          <p>
            {zh
              ? "任意方陣精確二進制快速冪 · 可對角化時同步展開符號公式 Aⁿ = PDⁿP⁻¹"
              : "Exact binary powers for ANY square matrix + symbolic Aⁿ = PDⁿP⁻¹ when diagonalizable"}
          </p>
        </div>
        <div className="flex items-center gap-1.5 font-mono text-xs text-primary">
          <KatexRenderer latex="A^{n} = PD^{n}P^{-1}" displayMode={false} />
        </div>
      </div>

      <div className="studio-split">
        {/* LEFT PANE */}
        <section className="studio-pane">
          <div className="studio-pane-header">
            <div className="flex items-center gap-2">
              <span className="text-xs font-semibold uppercase tracking-wider text-primary">
                {zh ? "方陣 A 與指數 n" : "Matrix A & Exponent n"}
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
              {POWER_PRESETS.map((p) => (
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
                label={zh ? `方陣 A（${size}×${size}，支援分數如 1/2）` : `Square Matrix A (${size}×${size})`}
                matrix={matA}
                rawGrid={rawGrid}
                onChange={(matrix, grid) => {
                  setMatA(matrix);
                  if (grid) setRawGrid(grid);
                  clearResult();
                }}
              />
            </div>

            {/* Exponent control */}
            <div className="rounded-xl border border-border bg-[#fafaf4] p-3 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <label htmlFor="matrix-power-exponent" className="text-xs font-semibold text-foreground">
                  {zh ? "指數 n（整數）" : "Exponent n (integer)"}
                </label>
                <input
                  id="matrix-power-exponent"
                  type="number"
                  min={-20}
                  max={100}
                  step={1}
                  value={nValue}
                  onChange={(e) => {
                    setNValue(e.target.value === "" ? 0 : Number(e.target.value));
                    clearResult();
                  }}
                  className="matrix-cell !h-8 !w-20 !text-sm"
                />
              </div>
              <div className="flex flex-wrap gap-1">
                {[-1, 0, 1, 2, 3, 4, 5, 8, 10].map((v) => (
                  <button
                    key={v}
                    type="button"
                    onClick={() => {
                      setNValue(v);
                      setError(null);
                      setResult(computeMatrixPower(matA, v));
                    }}
                    className={`rounded border px-2 py-0.5 font-mono text-xs ${
                      nValue === v
                        ? "border-primary bg-primary text-primary-foreground font-semibold"
                        : "border-border bg-card text-foreground hover:border-primary"
                    }`}
                  >
                    n={v}
                  </button>
                ))}
              </div>
            </div>

            <div className="studio-tip flex items-start gap-2">
              <Lightbulb size={15} className="mt-0.5 shrink-0 text-primary" />
              <span>{zh ? activeTip.zh : activeTip.en}</span>
            </div>
          </div>

          <div className="studio-pane-footer">
            <Button onClick={handleCompute} className="flex-1 gap-1.5 font-semibold">
              <Zap size={14} />
              {zh ? `計算 A^${nValue}` : `Compute A^${nValue}`}
            </Button>
          </div>
        </section>

        {/* RIGHT PANE */}
        <section className="studio-pane">
          <div className="studio-pane-header">
            <div className="flex items-center gap-2">
              <CheckCircle2 size={15} className="text-primary" />
              <span className="text-xs font-semibold text-foreground">
                {result
                  ? result.isDiagonalizable
                    ? zh ? "精確冪結果 ＋ 對角化公式" : "Exact Power + Diagonalization"
                    : zh ? "精確二進制快速冪結果" : "Exact Binary Exponentiation"
                  : zh ? "計算結果" : "Result"}
              </span>
            </div>
            <div className="studio-tabs-bar">
              <button
                type="button"
                onClick={() => setRightTab("result")}
                className={`studio-tab-btn${rightTab === "result" ? " is-active" : ""}`}
              >
                {zh ? "Aⁿ 與分解" : "Aⁿ & P, D, P⁻¹"}
              </button>
              <button
                type="button"
                onClick={() => setRightTab("steps")}
                className={`studio-tab-btn${rightTab === "steps" ? " is-active" : ""}`}
              >
                {zh ? `逐步推導 (${derivationSteps.length})` : `Steps (${derivationSteps.length})`}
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

            {result && !error && rightTab === "result" && (
              <>
                {/* Exact A^n Banner */}
                <div className="studio-result-banner space-y-1.5">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-semibold text-primary">
                      {zh ? `精確結果 A^${result.n}` : `Exact Matrix A^${result.n}`}
                    </span>
                    <span className="rounded-full bg-primary/10 px-2 py-0.5 font-mono text-xs text-primary">
                      {result.isDiagonalizable
                        ? zh ? "對角化 + 精確有理數" : "Diagonalizable · Exact ℚ"
                        : zh ? "二進制快速冪 · 精確有理數" : "Binary Power · Exact ℚ"}
                    </span>
                  </div>
                  <div className="overflow-x-auto py-1">
                    <KatexRenderer latex={`A^{${result.n}} = ${result.AnLatex}`} displayMode />
                  </div>
                </div>

                {/* Symbolic Formula when Diagonalizable */}
                {result.isDiagonalizable && result.AnSymbolicLatex && (
                  <div className="studio-result-banner is-amber space-y-1.5">
                    <span className="text-xs font-semibold text-amber-900">
                      {zh ? "一般式 Aⁿ（對任意正整數 n）" : "General Closed Form Aⁿ"}
                    </span>
                    <div className="overflow-x-auto">
                      <KatexRenderer latex={`A^{n} = ${result.AnSymbolicLatex}`} displayMode />
                    </div>
                  </div>
                )}

                {/* P, D, P^-1 cards when Diagonalizable */}
                {result.isDiagonalizable && result.P.length > 0 && (
                  <div className="space-y-2">
                    <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                      <span className="font-semibold text-foreground">
                        {zh ? "對角化分解 A = PDP⁻¹：" : "Diagonalization A = PDP⁻¹:"}
                      </span>
                      <KatexRenderer
                        latex={result.eigenvalues
                          .map((v, i) => `\\lambda_{${i + 1}} = ${fmtExact(v)}`)
                          .join(",\\; ")}
                        displayMode={false}
                      />
                    </div>
                    <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
                      {[
                        { name: "P", matrix: result.P },
                        { name: "D", matrix: result.D },
                        { name: "P^{-1}", matrix: result.Pinv },
                      ].map(({ name, matrix }) => (
                        <div
                          key={name}
                          className="rounded-xl border border-border bg-[#fffefa] p-2.5 overflow-x-auto"
                        >
                          <KatexRenderer latex={`${name} = ${matrixToLatex(matrix)}`} displayMode />
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {!result.isDiagonalizable && (
                  <div className="studio-tip is-amber">
                    {result.nonDiagonalizableReason === "complex_eigenvalues"
                      ? zh
                        ? "此矩陣具有複數特徵值（在實數域不可對角化），系統已使用精確有理數二進制快速冪（O(log n) 乘法）求出完全精確的 Aⁿ。"
                        : "This matrix has complex eigenvalues (not real-diagonalizable). Exact rational binary exponentiation computed Aⁿ in O(log n) steps."
                      : zh
                        ? "此矩陣為虧格矩陣（獨立特徵向量不足，不可對角化），系統已使用精確有理數二進制快速冪求出完全精確的 Aⁿ。"
                        : "This matrix is defective (lacks a full eigenbasis). Exact rational binary exponentiation computed the exact Aⁿ."}
                  </div>
                )}
              </>
            )}

            <div className={rightTab === "steps" ? "" : "hidden"}>
              {derivationSteps.length > 0 && (
                <StepDisplay
                  steps={derivationSteps}
                  title={zh ? "完整逐步推導" : "Step-by-Step Derivation"}
                />
              )}
            </div>

            {!result && !error && (
              <div className="flex h-44 items-center justify-center rounded-xl border border-dashed border-border text-sm text-muted-foreground">
                {zh ? "編輯矩陣或指數後，按左下角「計算」" : "Edit matrix or exponent and click Compute"}
              </div>
            )}
          </div>
        </section>
      </div>
    </div>
  );
}
