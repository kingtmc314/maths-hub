import { useCallback, useEffect, useRef, useState } from "react";
import {
  ArrowRight,
  BookMarked,
  BookOpen,
  Calculator,
  Check,
  Lightbulb,
  Link2,
  RefreshCw,
  Sigma,
  Sparkles,
  Unlink,
} from "lucide-react";
import { useLang } from "@/contexts/LangContext";
import { trpc } from "@/lib/trpc";
import { useCalculation } from "@/hooks/useCalculation";
import {
  validNumeric,
  validProof,
  validSeries,
  type PresentedNumeric,
  type PresentedProof,
  type PresentedSeries,
} from "@/lib/resultPresentation";
import { termToLatexPreview } from "@/lib/seriesTypes";
import {
  parseIntegerBound,
  sameSeriesTerm,
  splitAlignedLatex,
} from "@/lib/walkthrough";
import AnimatedSteps, { type AnimatedStep } from "@/components/AnimatedSteps";
import FormulaModal from "@/components/FormulaModal";
import KaTeXRenderer from "@/components/KaTeXRenderer";
import MixedMathRenderer from "@/components/MixedMathRenderer";
import SeriesVisualChart from "@/components/SeriesVisualChart";
import { ResultError, WorkingStatus } from "@/components/StudioUI";

type ActiveTab = "derive" | "prove" | "numeric";

interface PresetItem {
  id: string;
  badge: "poly" | "tele" | "geo" | "ag" | "surd" | "mix";
  zh: string;
  en: string;
  lower: string;
  upper: string;
  term: string;
  numLo?: string;
  numHi?: string;
}

const PRESETS: PresetItem[] = [
  { id: "r2", badge: "poly", zh: "平方和 r²", en: "Squares r²", lower: "1", upper: "n", term: "r^2", numLo: "1", numHi: "10" },
  { id: "tele3", badge: "tele", zh: "三項望遠鏡", en: "3-Factor Tele.", lower: "1", upper: "n", term: "1/(r*(r+1)*(r+2))", numLo: "1", numHi: "10" },
  { id: "telepow", badge: "tele", zh: "高次望遠鏡", en: "Power Tele.", lower: "1", upper: "n", term: "(2*r+1)/(r^2*(r+1)^2)", numLo: "1", numHi: "10" },
  { id: "ag", badge: "ag", zh: "等差×等比 r·2ʳ", en: "Arith-Geo r·2ʳ", lower: "1", upper: "n", term: "r*2^r", numLo: "1", numHi: "8" },
  { id: "neggeo", badge: "geo", zh: "負公比 3(-2)ʳ⁻¹", en: "Neg. Geo 3(-2)ʳ⁻¹", lower: "1", upper: "n", term: "3*(-2)^(r-1)", numLo: "1", numHi: "8" },
  { id: "surd", badge: "surd", zh: "根式有理化", en: "Surd Tele.", lower: "1", upper: "n", term: "1/(sqrt(r)+sqrt(r+1))", numLo: "1", numHi: "15" },
  { id: "npoly", badge: "poly", zh: "含 n 多項式", en: "n-Dep r(n-r)", lower: "1", upper: "n", term: "r*(n-r)", numLo: "1", numHi: "10" },
  { id: "mix", badge: "mix", zh: "線性拆分", en: "Linear Split", lower: "1", upper: "n", term: "2*r+3^r", numLo: "1", numHi: "6" },
  { id: "shift", badge: "poly", zh: "移動上限 n+1..2n", en: "Shifted n+1..2n", lower: "n+1", upper: "2n", term: "r^2", numLo: "6", numHi: "10" },
];

const QUICK_TOKENS = [
  { label: "r²", insert: "r^2" },
  { label: "r³", insert: "r^3" },
  { label: "2ʳ", insert: "2^r" },
  { label: "(-2)ʳ", insert: "(-2)^r" },
  { label: "√(r+1)", insert: "sqrt(r+1)" },
  { label: "1/(r(r+1))", insert: "1/(r*(r+1))" },
  { label: "r(n-r)", insert: "r*(n-r)" },
];

function seriesFamilyMeta(type: string, zh: boolean): { label: string; tip: string } {
  switch (type) {
    case "constant":
    case "linear":
    case "quadratic":
    case "cubic":
    case "polynomial":
      return {
        label: zh ? "多項式級數" : "Polynomial",
        tip: zh
          ? "把每一項 rᵏ 套用標準冪次和公式（Faulhaber 恆等式），再相減 F(U) − F(L−1) 並提取公因式。"
          : "Apply standard power-sum identities to each rᵏ term, subtract F(U) − F(L−1), and factor completely.",
      };
    case "n_polynomial":
      return {
        label: zh ? "含參數 n 多項式" : "n-Dependent Poly",
        tip: zh
          ? "求和變數是 r，所以 n 在 Σ 內屬於常數！先按 r 的冪次拆項並把 n 抽到 Σ 外，再套用標準公式。"
          : "Since the index is r, n acts as a constant inside Σ! Pull n-factors outside Σ, then sum each rᵏ.",
      };
    case "geometric":
      return {
        label: zh ? "等比級數" : "Geometric",
        tip: zh
          ? "等比級數的核心是首項與公比 a：當 a < 1（包括負公比）時，將分母寫成 1 − a 可避免負分母並即時化簡！"
          : "Multiply by the common ratio a and subtract: when a < 1 (including negative ratios), writing 1 − a keeps the denominator positive.",
      };
    case "arithmetico_geometric":
      return {
        label: zh ? "等差×等比級數" : "Arithmetico-Geometric",
        tip: zh
          ? "經典「錯位相減法」等價於構造多項式 Q(r) 令 a·Q(r+1) − Q(r) = P(r)，整條級數隨即首尾相消！"
          : "Classic multiply-and-shift equals finding Q(r) with a·Q(r+1) − Q(r) = P(r), collapsing the whole sum at its boundaries!",
      };
    case "telescoping":
      return {
        label: zh ? "分項對消（望遠鏡式）" : "Rational Telescoping",
        tip: zh
          ? "用部分分式將通項寫成 H(r) − H(r+1) 差分形式，中間項全部兩兩抵銷，只餘起點與終點！"
          : "Split into a difference H(r) − H(r+1) via partial fractions so all middle terms cancel pairwise, leaving only the ends!",
      };
    case "surd_telescoping":
      return {
        label: zh ? "根式對消（望遠鏡式）" : "Surd Telescoping",
        tip: zh
          ? "利用共軛根式有理化分母（平方差公式），把分數化為連續根式之差，首尾相消後只剩邊界根式！"
          : "Rationalize using the conjugate surd to turn the fraction into consecutive square-root differences that telescope cleanly!",
      };
    case "linear_combination":
      return {
        label: zh ? "線性拆分組合" : "Linear Combination",
        tip: zh
          ? "利用 Σ 的線性性質 Σ(c₁f₁ + c₂f₂) = c₁Σf₁ + c₂Σf₂，分別求出各部分封閉式再合併！"
          : "Use linearity Σ(c₁f₁ + c₂f₂) = c₁Σf₁ + c₂Σf₂ to solve each component independently and combine!",
      };
    default:
      return {
        label: type.replace(/_/g, " "),
        tip: zh
          ? "已以精確有理數代數驗算所有樣本點。"
          : "Verified algebraically with exact rational arithmetic.",
      };
  }
}

export default function Home() {
  const { t, lang, toggleLang } = useLang();
  const zh = lang === "zh";

  const [activeTab, setActiveTab] = useState<ActiveTab>("derive");
  const [formulaModalOpen, setFormulaModalOpen] = useState(false);

  // Part 1 builder inputs
  const [lower, setLower] = useState("1");
  const [upper, setUpper] = useState("n");
  const [term, setTerm] = useState("r^2");

  // Active derived state (synced across tabs)
  const [computedMeta, setComputedMeta] = useState<{
    lower: string;
    upper: string;
    term: string;
  } | null>(null);

  // Part 1 calculation
  const deriveCalc = useCalculation<PresentedSeries>();
  const deriveMutation = trpc.series.compute.useMutation();

  // Part 2 induction proof
  const proofCalc = useCalculation<PresentedProof>();
  const proofMutation = trpc.series.induction.useMutation();
  const [proofStepMode, setProofStepMode] = useState(false);

  // Part 3 numeric evaluator (auto-synced with Part 1!)
  const [numLower, setNumLower] = useState("1");
  const [numUpper, setNumUpper] = useState("10");
  const [numTerm, setNumTerm] = useState("r^2");
  const numericCalc = useCalculation<PresentedNumeric>();
  const numericMutation = trpc.series.evaluate.useMutation();

  const lastProvedKeyRef = useRef<string>("");

  const runDerive = useCallback(
    (loVal: string, upVal: string, termVal: string, numRange?: [string, string]) => {
      const lTrim = loVal.trim();
      const uTrim = upVal.trim();
      const tTrim = termVal.trim();
      proofCalc.clear();
      numericCalc.clear();
      lastProvedKeyRef.current = "";
      if (!lTrim || !uTrim || !tTrim) {
        deriveCalc.fail("invalid_input");
        return;
      }
      const snapshot = { lower: lTrim, upper: uTrim, term: tTrim, lang };
      void deriveCalc.run(
        () => deriveMutation.mutateAsync(snapshot),
        data => {
          const err = data.errorMsg;
          return validSeries(data) ? undefined : err || "formula_verification_failed";
        },
        () => {
          setComputedMeta({ lower: lTrim, upper: uTrim, term: tTrim });
          // Auto-sync Part 1 -> Part 3!
          setNumTerm(tTrim);
          if (numRange) {
            setNumLower(numRange[0]);
            setNumUpper(numRange[1]);
          }
        }
      );
    },
    [lang, deriveCalc, deriveMutation, proofCalc, numericCalc]
  );

  // Auto-derive default example on first mount so workspace is immediately rich & visual
  const didInitRef = useRef(false);
  useEffect(() => {
    if (didInitRef.current) return;
    didInitRef.current = true;
    runDerive("1", "n", "r^2", ["1", "10"]);
  }, [runDerive]);

  const seriesResult = deriveCalc.result && validSeries(deriveCalc.result) ? deriveCalc.result : null;

  const runProof = useCallback(() => {
    if (!seriesResult || !computedMeta) return;
    const key = `${computedMeta.lower}|${computedMeta.upper}|${computedMeta.term}|${seriesResult.simplifiedLatex}|${lang}`;
    lastProvedKeyRef.current = key;
    const snapshot = {
      lower: computedMeta.lower,
      upper: computedMeta.upper,
      term: computedMeta.term,
      closedForm: seriesResult.simplifiedLatex,
      lang,
    };
    void proofCalc.run(
      () => proofMutation.mutateAsync(snapshot),
      data => {
        const err = data.errorMsg;
        return validProof(data) ? undefined : err || "proof_verification_failed";
      }
    );
  }, [seriesResult, computedMeta, lang, proofCalc, proofMutation]);

  // Auto-trigger induction proof when switching to Tab 02 or switching lang while on Tab 02
  useEffect(() => {
    if (activeTab !== "prove" || !seriesResult || !computedMeta) return;
    const key = `${computedMeta.lower}|${computedMeta.upper}|${computedMeta.term}|${seriesResult.simplifiedLatex}|${lang}`;
    if (lastProvedKeyRef.current !== key) {
      runProof();
    }
  }, [activeTab, seriesResult, computedMeta, lang, runProof]);

  const matchingPart1 =
    !!seriesResult &&
    !!computedMeta &&
    sameSeriesTerm(computedMeta.term, numTerm);

  const runNumeric = useCallback(
    (loOverride?: string, hiOverride?: string, termOverride?: string) => {
      const loStr = loOverride ?? numLower;
      const hiStr = hiOverride ?? numUpper;
      const tStr = (termOverride ?? numTerm).trim();
      const lo = parseIntegerBound(loStr);
      const hi = parseIntegerBound(hiStr);
      if (lo === null || hi === null || lo > hi) {
        numericCalc.fail("invalid_range");
        return;
      }
      if (!tStr) {
        numericCalc.fail("invalid_input");
        return;
      }
      const canReuse =
        !!seriesResult &&
        !!computedMeta &&
        sameSeriesTerm(computedMeta.term, tStr);
      const snapshot = {
        lower: lo,
        upper: hi,
        term: tStr,
        lang,
        ...(canReuse && seriesResult && computedMeta
          ? {
              closedFormLatex: seriesResult.closedFormLatex,
              simplifiedLatex: seriesResult.simplifiedLatex,
              part1Lower: computedMeta.lower,
              part1Upper: computedMeta.upper,
              part1Term: computedMeta.term,
            }
          : {}),
      };
      void numericCalc.run(
        () => numericMutation.mutateAsync(snapshot),
        data => {
          const err = data.errorMsg;
          return validNumeric(data) ? undefined : err || "computation_failed";
        }
      );
    },
    [numLower, numUpper, numTerm, lang, seriesResult, computedMeta, numericCalc, numericMutation]
  );

  // Auto-evaluate Tab 03 when opening it if empty and valid non-n-dependent term
  useEffect(() => {
    if (
      activeTab === "numeric" &&
      !numericCalc.result &&
      !numericCalc.loading &&
      !numericCalc.error &&
      numTerm.trim() &&
      !/\bn\b/i.test(numTerm)
    ) {
      runNumeric();
    }
  }, [activeTab, numericCalc.result, numericCalc.loading, numericCalc.error, numTerm, runNumeric]);

  const handleLoadPreset = (p: PresetItem) => {
    setLower(p.lower);
    setUpper(p.upper);
    setTerm(p.term);
    runDerive(p.lower, p.upper, p.term, p.numLo && p.numHi ? [p.numLo, p.numHi] : undefined);
  };

  const handleLoadFormula = (lo: string, up: string, tm: string) => {
    setLower(lo);
    setUpper(up);
    setTerm(tm);
    setActiveTab("derive");
    runDerive(lo, up, tm);
  };

  // Prepare Part 1 steps
  const derivationLines =
    seriesResult?.derivationSteps?.filter(line => line.trim()) ?? [];
  const derivationRows = derivationLines.flatMap(splitAlignedLatex);
  const familyMeta = seriesResult
    ? seriesFamilyMeta(seriesResult.seriesType, zh)
    : null;

  // Prepare Part 2 proof steps
  const proof = proofCalc.result && validProof(proofCalc.result) ? proofCalc.result : null;
  let proofSteps: AnimatedStep[] = [];
  if (proof) {
    const workLines = proof.inductiveStepWorkingLines.filter(l => l.trim());
    const workRows = workLines.flatMap(splitAlignedLatex);
    proofSteps = [
      {
        id: "prop",
        title: t.step0,
        content: (
          <div className="sf-math-box">
            <KaTeXRenderer latex={proof.propositionLatex} displayMode />
          </div>
        ),
      },
      {
        id: "base",
        title: t.step1,
        content: (
          <div className="sf-base-grid">
            <div className="sf-base-cell">
              <span className="sf-micro">{t.lhsLabel}</span>
              <KaTeXRenderer latex={proof.baseCaseLHSLatex} displayMode />
            </div>
            <div className="sf-base-cell">
              <span className="sf-micro">{t.rhsLabel}</span>
              <KaTeXRenderer latex={proof.baseCaseRHSLatex} displayMode />
            </div>
          </div>
        ),
      },
      {
        id: "hyp",
        title: t.step2,
        content: (
          <div className="sf-math-box">
            <KaTeXRenderer latex={proof.hypothesisLatex} displayMode />
          </div>
        ),
      },
      {
        id: "goal",
        title: t.step3,
        content: (
          <div className="sf-math-box">
            <KaTeXRenderer latex={proof.inductiveStepGoalLatex} displayMode />
          </div>
        ),
      },
      ...workRows.map((line, i) => ({
        id: `eq-${i}`,
        title: `${zh ? "歸納等式" : "Inductive eq."} ${i + 1}`,
        content: (
          <div className="sf-math-box">
            <MixedMathRenderer content={line} />
          </div>
        ),
      })),
      {
        id: "conc",
        title: t.step4,
        content: (
          <div className="sf-math-box">
            <MixedMathRenderer content={proof.conclusionLatex} />
          </div>
        ),
      },
    ];
  }

  // Prepare Part 3 steps
  const numResult =
    numericCalc.result && validNumeric(numericCalc.result) ? numericCalc.result : null;
  const numLines = numResult?.stepsLatex?.filter(l => l.trim()) ?? [];
  const numRows = numLines.flatMap(splitAlignedLatex);

  const previewLatex =
    lower.trim() && upper.trim() && term.trim()
      ? `\\sum_{r=${termToLatexPreview(lower)}}^{${termToLatexPreview(upper)}} ${termToLatexPreview(term)}`
      : "";

  return (
    <div className="sf-shell">
      {/* Compact 48px Single Topbar */}
      <header className="sf-topbar">
        <div className="sf-brand">
          <div className="sf-brand-icon">
            <Sigma size={18} />
          </div>
          <span className="sf-brand-title">
            {zh ? "級數與數學歸納法工作室" : "Series & Induction Studio"}
          </span>
          <span className="sf-m2-pill">HKDSE M2</span>
        </div>

        <div className="sf-topbar-center">
          {seriesResult ? (
            <div className="sf-live-pill">
              <KaTeXRenderer
                latex={`${seriesResult.sumLatex} = ${seriesResult.simplifiedLatex}`}
              />
            </div>
          ) : previewLatex ? (
            <div className="sf-live-pill muted">
              <KaTeXRenderer latex={previewLatex} />
            </div>
          ) : null}
        </div>

        <div className="sf-topbar-actions">
          <button
            type="button"
            className="sf-top-btn"
            onClick={() => setFormulaModalOpen(true)}
          >
            <BookMarked size={15} />
            <span>{zh ? "公式速查" : "Formulas"}</span>
          </button>
          <button
            type="button"
            className="sf-lang-btn"
            onClick={toggleLang}
            aria-label="Toggle language"
          >
            {zh ? "EN" : "繁中"}
          </button>
        </div>
      </header>

      {/* Main 100dvh 2-Column Workspace */}
      <main className="sf-workspace">
        {/* LEFT PANE: Σ Builder + Presets + Visual Chart */}
        <aside className="sf-left">
          <form
            className="sf-builder-card"
            onSubmit={e => {
              e.preventDefault();
              runDerive(lower, upper, term);
            }}
          >
            <div className="sf-card-head">
              <span className="sf-micro">
                {zh ? "Σ 級數建構器" : "Σ SERIES BUILDER"}
              </span>
              <span className="sf-var-hint">
                {zh ? "支援 r², ×, ÷, √, i/k→r" : "Supports r², ×, ÷, √, i/k→r"}
              </span>
            </div>

            <div className="sf-sigma-grid">
              <div className="sf-sigma-stack">
                <input
                  type="text"
                  className="sf-bound-input"
                  value={upper}
                  onChange={e => setUpper(e.target.value)}
                  placeholder="n"
                  aria-label={t.upperLimit}
                  spellCheck={false}
                />
                <div className="sf-sigma-glyph" aria-hidden="true">
                  ∑
                </div>
                <div className="sf-lower-row">
                  <span>r=</span>
                  <input
                    type="text"
                    className="sf-bound-input"
                    value={lower}
                    onChange={e => setLower(e.target.value)}
                    placeholder="1"
                    aria-label={t.lowerLimit}
                    spellCheck={false}
                  />
                </div>
              </div>

              <div className="sf-term-col">
                <label className="sf-term-label" htmlFor="series-term-input">
                  {zh ? "通項 f(r)" : "General term f(r)"}
                </label>
                <input
                  id="series-term-input"
                  type="text"
                  className="sf-term-input"
                  value={term}
                  onChange={e => setTerm(e.target.value)}
                  placeholder="r^2, r*2^r, 1/(r*(r+1)*(r+2))"
                  spellCheck={false}
                />
                <div className="sf-quick-tokens">
                  {QUICK_TOKENS.map(tok => (
                    <button
                      key={tok.label}
                      type="button"
                      className="sf-tok-btn"
                      onClick={() => setTerm(tok.insert)}
                    >
                      {tok.label}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <button
              type="submit"
              className="sf-primary-btn"
              disabled={deriveCalc.loading}
            >
              <Calculator size={16} />
              <span>
                {deriveCalc.loading
                  ? t.calculating
                  : zh
                    ? "推導封閉式與視覺化"
                    : "Derive Closed Form"}
              </span>
              <ArrowRight size={15} />
            </button>
          </form>

          {/* Curated HKDSE M2 Presets */}
          <div className="sf-presets-card">
            <div className="sf-card-head">
              <span className="sf-micro">
                {zh ? "精選 HKDSE M2 題型" : "CURATED DSE M2 PRESETS"}
              </span>
            </div>
            <div className="sf-preset-chips">
              {PRESETS.map(p => {
                const isAct =
                  term.replace(/\s+/g, "") === p.term.replace(/\s+/g, "") &&
                  lower.trim() === p.lower &&
                  upper.trim() === p.upper;
                return (
                  <button
                    key={p.id}
                    type="button"
                    className={`sf-preset-chip ${isAct ? "active" : ""}`}
                    onClick={() => handleLoadPreset(p)}
                  >
                    <span className={`sf-cat-dot sf-cat-${p.badge}`} />
                    <span>{zh ? p.zh : p.en}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Interactive Visual Partial-Sum Chart */}
          <SeriesVisualChart
            term={computedMeta?.term ?? term}
            lower={computedMeta?.lower ?? lower}
            upper={computedMeta?.upper ?? upper}
            seriesType={seriesResult?.seriesType}
          />
        </aside>

        {/* RIGHT PANE: 3 Tabs */}
        <section className="sf-right">
          <nav className="sf-tabs" role="tablist">
            {(
              [
                ["derive", "01", zh ? "封閉式推導" : "Closed Form"],
                ["prove", "02", zh ? "數學歸納法證明" : "Induction Proof"],
                ["numeric", "03", zh ? "數值驗證" : "Numeric Check"],
              ] as const
            ).map(([id, num, label]) => (
              <button
                key={id}
                type="button"
                role="tab"
                aria-selected={activeTab === id}
                className={`sf-tab ${activeTab === id ? "active" : ""}`}
                onClick={() => setActiveTab(id)}
              >
                <span className="sf-tab-num">{num}</span>
                <span>{label}</span>
                {id === "derive" && seriesResult && (
                  <Check size={14} className="sf-tab-ok" />
                )}
                {id === "prove" && proof && (
                  <Check size={14} className="sf-tab-ok" />
                )}
                {id === "numeric" && matchingPart1 && (
                  <Link2 size={13} className="sf-tab-link" />
                )}
              </button>
            ))}
          </nav>

          <div className="sf-tab-body">
            {/* TAB 01: CLOSED FORM DERIVATION */}
            {activeTab === "derive" && (
              <div className="sf-panel">
                {deriveCalc.loading && (
                  <WorkingStatus>
                    {zh ? "正在以精確有理數推導封閉式…" : "Deriving exact closed form…"}
                  </WorkingStatus>
                )}
                {deriveCalc.error && <ResultError code={deriveCalc.error} />}
                {seriesResult && (
                  <>
                    <div className="sf-hero-result">
                      <div className="sf-result-header">
                        <div className="sf-badges">
                          <span className="sf-family-badge">
                            {familyMeta?.label}
                          </span>
                          <span className="sf-verified-badge">
                            <Check size={13} />
                            {zh ? "精確代數驗證通過" : "Exact algebraic verification"}
                          </span>
                        </div>
                        <div className="sf-quick-jumps">
                          <button
                            type="button"
                            className="sf-jump-btn emerald"
                            onClick={() => setActiveTab("prove")}
                          >
                            <BookOpen size={14} />
                            <span>{zh ? "歸納法證明" : "Prove"}</span>
                          </button>
                          <button
                            type="button"
                            className="sf-jump-btn cobalt"
                            onClick={() => setActiveTab("numeric")}
                          >
                            <Calculator size={14} />
                            <span>{zh ? "數值驗證" : "Evaluate"}</span>
                          </button>
                        </div>
                      </div>

                      <div className="sf-main-formula">
                        <KaTeXRenderer
                          latex={`\\displaystyle ${seriesResult.sumLatex} = ${seriesResult.simplifiedLatex}`}
                          displayMode
                        />
                      </div>

                      {familyMeta && (
                        <div className="sf-intuition-bar">
                          <Lightbulb size={16} className="sf-tip-icon" />
                          <p>{familyMeta.tip}</p>
                        </div>
                      )}
                    </div>

                    {/* Exact Sample Strip */}
                    {seriesResult.sampleExactLatex &&
                      seriesResult.sampleExactLatex.length > 0 && (
                        <div className="sf-samples-card">
                          <div className="sf-card-head">
                            <span className="sf-micro">
                              {zh
                                ? "精確樣本求和值 Sₙ（零捨入誤差）"
                                : "EXACT SAMPLE PARTIAL SUMS Sₙ"}
                            </span>
                          </div>
                          <div className="sf-sample-strip">
                            {seriesResult.sampleExactLatex.map((val, i) => (
                              <div className="sf-sample-cell" key={i}>
                                <span className="sf-sample-n">
                                  n = {seriesResult.verificationNs?.[i] ?? i + 1}
                                </span>
                                <div className="sf-sample-v">
                                  <KaTeXRenderer latex={val} />
                                </div>
                              </div>
                            ))}
                          </div>
                        </div>
                      )}

                    {/* Derivation Steps */}
                    {derivationRows.length > 0 && (
                      <div className="sf-steps-card">
                        <AnimatedSteps
                          title={zh ? "封閉式推導步驟" : "Closed-Form Derivation"}
                          resetKey={seriesResult.simplifiedLatex + seriesResult.sumLatex}
                          steps={derivationRows.map((line, i) => ({
                            id: `d-${i}`,
                            title: `${zh ? "步驟" : "Step"} ${i + 1}`,
                            content: (
                              <div className="sf-math-box">
                                <MixedMathRenderer content={line} />
                              </div>
                            ),
                          }))}
                          fullWorking={
                            <div className="sf-full-stack">
                              {derivationLines.map((line, i) => (
                                <div className="sf-math-box" key={i}>
                                  <MixedMathRenderer content={line} />
                                </div>
                              ))}
                            </div>
                          }
                        />
                      </div>
                    )}
                  </>
                )}
              </div>
            )}

            {/* TAB 02: MATHEMATICAL INDUCTION PROOF */}
            {activeTab === "prove" && (
              <div className="sf-panel">
                {!seriesResult ? (
                  <div className="sf-empty-card">
                    <Sparkles size={22} />
                    <div>
                      <h4>{zh ? "請先在左側推導封閉式" : "Derive a closed form first"}</h4>
                      <p>
                        {zh
                          ? "完成第一步後，本頁會自動生成符合 HKDSE M2 標準格式的數學歸納法完整證明。"
                          : "Once a closed form is derived, this tab generates a full HKDSE M2 induction proof."}
                      </p>
                    </div>
                  </div>
                ) : (
                  <>
                    <div className="sf-proof-banner">
                      <div>
                        <span className="sf-micro">
                          {zh ? "待證命題 P(n)" : "PROPOSITION P(n)"}
                        </span>
                        <div className="sf-proof-eq">
                          <KaTeXRenderer
                            latex={`\\displaystyle ${seriesResult.sumLatex} = ${seriesResult.simplifiedLatex}`}
                            displayMode
                          />
                        </div>
                      </div>
                      <div className="sf-proof-controls">
                        <button
                          type="button"
                          className="sf-outline-btn"
                          onClick={() => setProofStepMode(v => !v)}
                          disabled={!proof}
                        >
                          {proofStepMode
                            ? zh
                              ? "切換至完整證明"
                              : "Full Proof View"
                            : zh
                              ? "逐步動畫播放"
                              : "Step-by-Step Player"}
                        </button>
                        <button
                          type="button"
                          className="sf-teal-btn"
                          onClick={runProof}
                          disabled={proofCalc.loading}
                        >
                          <RefreshCw size={14} />
                          <span>{zh ? "重新驗證" : "Verify Proof"}</span>
                        </button>
                      </div>
                    </div>

                    {proofCalc.loading && (
                      <WorkingStatus>
                        {zh ? "正在以符號代數檢驗歸納法…" : "Verifying exact induction proof…"}
                      </WorkingStatus>
                    )}

                    {proofCalc.error && (
                      <div className="sf-info-note">
                        <Lightbulb size={17} />
                        <div>
                          <strong>
                            {zh
                              ? "此級數不適用單變數常規歸納法格式"
                              : "This series uses direct algebraic derivation instead of single-variable induction"}
                          </strong>
                          <p>
                            {seriesResult.seriesType === "n_polynomial"
                              ? zh
                                ? "由於通項本身含參數 n（例如 r(n−r)），當 n 增至 k+1 時每一項都會改變，HKDSE M2 會直接將 n 抽到 Σ 外推導，而非用基礎歸納法。"
                                : "Because the general term itself contains n (like r(n−r)), every term shifts when n → k+1; direct linearity derivation in Tab 01 is the standard HKDSE M2 method."
                              : seriesResult.seriesType === "surd_telescoping"
                                ? zh
                                  ? "根式有理化對消已於「01 封閉式推導」完成嚴格代數證明（利用共軛根式直接首尾相消）。"
                                  : "Surd telescoping is already rigorously proved in Tab 01 via conjugate rationalization and direct cancellation."
                                : zh
                                  ? "多底數指數和或帶未證奇異點之級數未能以單底數歸納引擎自動證明；請參閱「01 封閉式推導」之代數步驟。"
                                  : "Multi-base exponentials or uncertified poles are outside single-base symbolic induction; refer to Tab 01 for the algebraic derivation."}
                          </p>
                        </div>
                      </div>
                    )}

                    {proof && !proofStepMode && (
                      <div className="sf-proof-document">
                        <article className="sf-proof-block">
                          <div className="sf-proof-step-head">
                            <span className="sf-step-tag">00</span>
                            <h4>{t.step0}</h4>
                          </div>
                          <div className="sf-math-box">
                            <KaTeXRenderer latex={proof.propositionLatex} displayMode />
                          </div>
                        </article>

                        <article className="sf-proof-block">
                          <div className="sf-proof-step-head">
                            <span className="sf-step-tag">01</span>
                            <h4>{t.step1}</h4>
                            <span className="sf-verified-badge">
                              <Check size={12} />
                              {zh ? `n = ${proof.baseCaseN} 成立` : `n = ${proof.baseCaseN} verified`}
                            </span>
                          </div>
                          <div className="sf-base-grid">
                            <div className="sf-base-cell">
                              <span className="sf-micro">{t.lhsLabel}</span>
                              <KaTeXRenderer latex={proof.baseCaseLHSLatex} displayMode />
                            </div>
                            <div className="sf-base-cell">
                              <span className="sf-micro">{t.rhsLabel}</span>
                              <KaTeXRenderer latex={proof.baseCaseRHSLatex} displayMode />
                            </div>
                          </div>
                        </article>

                        <article className="sf-proof-block">
                          <div className="sf-proof-step-head">
                            <span className="sf-step-tag">02</span>
                            <h4>{t.step2}</h4>
                          </div>
                          <div className="sf-math-box">
                            <KaTeXRenderer latex={proof.hypothesisLatex} displayMode />
                          </div>
                        </article>

                        <article className="sf-proof-block highlight">
                          <div className="sf-proof-step-head">
                            <span className="sf-step-tag">03</span>
                            <h4>{t.step3}</h4>
                            <span className="sf-m2-pill">
                              {zh ? "純左方等式鏈（HKDSE 標準）" : "Direct LHS Chain"}
                            </span>
                          </div>
                          <p className="sf-step-sub">{t.step3Goal}</p>
                          <div className="sf-math-box subtle">
                            <KaTeXRenderer latex={proof.inductiveStepGoalLatex} displayMode />
                          </div>
                          <p className="sf-step-sub">{t.step3LHS}</p>
                          {proof.inductiveStepWorkingLines.map((line, i) => (
                            <div className="sf-math-box chain" key={i}>
                              <MixedMathRenderer content={line} />
                            </div>
                          ))}
                        </article>

                        <article className="sf-proof-block conclude">
                          <div className="sf-proof-step-head">
                            <span className="sf-step-tag">04</span>
                            <h4>{t.step4}</h4>
                          </div>
                          <div className="sf-math-box">
                            <MixedMathRenderer content={proof.conclusionLatex} />
                          </div>
                        </article>
                      </div>
                    )}

                    {proof && proofStepMode && (
                      <div className="sf-steps-card">
                        <AnimatedSteps
                          title={zh ? "數學歸納法逐步演示" : "Mathematical Induction Walkthrough"}
                          steps={proofSteps}
                          resetKey={proof.propositionLatex + lang}
                        />
                      </div>
                    )}
                  </>
                )}
              </div>
            )}

            {/* TAB 03: NUMERIC EVALUATOR & FORMULA REUSE */}
            {activeTab === "numeric" && (
              <div className="sf-panel">
                <div className="sf-num-card">
                  <div
                    className={`sf-sync-banner ${matchingPart1 ? "connected" : "direct"}`}
                  >
                    {matchingPart1 ? <Link2 size={16} /> : <Unlink size={16} />}
                    <div className="sf-sync-text">
                      <strong>
                        {matchingPart1
                          ? zh
                            ? "已自動連接 01 封閉式（AST 等價比對）"
                            : "Auto-Synced with Tab 01 Formula (AST Equivalence)"
                          : zh
                            ? "直接精確求和模式"
                            : "Direct Exact Summation Mode"}
                      </strong>
                      <span>
                        {matchingPart1
                          ? zh
                            ? "支援等價輸入（如 r² ≡ r^2、r(r+1) ≡ r²+r），自動拆解區間並驗證代入！"
                            : "Equivalent forms (e.g. r² ≡ r^2, r(r+1) ≡ r²+r) stay linked for exact interval reuse!"
                          : zh
                            ? "通項與 01 不同或含參數 n；仍可直接計算整數範圍的精確總和。"
                            : "Term differs from Tab 01; computing directly with exact rational arithmetic."}
                      </span>
                    </div>
                    {computedMeta && !matchingPart1 && (
                      <button
                        type="button"
                        className="sf-outline-btn"
                        onClick={() => {
                          setNumTerm(computedMeta.term);
                          runNumeric(numLower, numUpper, computedMeta.term);
                        }}
                      >
                        {zh ? "同步 01 通項" : "Sync Tab 01"}
                      </button>
                    )}
                  </div>

                  <form
                    className="sf-num-form"
                    onSubmit={e => {
                      e.preventDefault();
                      runNumeric();
                    }}
                  >
                    <div className="sf-num-inputs">
                      <label className="sf-num-field">
                        <span>{zh ? "下限" : "Lower"}</span>
                        <input
                          type="text"
                          inputMode="numeric"
                          value={numLower}
                          onChange={e => setNumLower(e.target.value)}
                          placeholder="1"
                        />
                      </label>
                      <label className="sf-num-field">
                        <span>{zh ? "上限" : "Upper"}</span>
                        <input
                          type="text"
                          inputMode="numeric"
                          value={numUpper}
                          onChange={e => setNumUpper(e.target.value)}
                          placeholder="10"
                        />
                      </label>
                      <label className="sf-num-field grow">
                        <span>{zh ? "通項 f(r)" : "Term f(r)"}</span>
                        <input
                          type="text"
                          value={numTerm}
                          onChange={e => setNumTerm(e.target.value)}
                          placeholder="r^2"
                          spellCheck={false}
                        />
                      </label>
                      <button
                        type="submit"
                        className="sf-primary-btn compact"
                        disabled={numericCalc.loading}
                      >
                        <Calculator size={15} />
                        <span>{zh ? "計算" : "Evaluate"}</span>
                      </button>
                    </div>

                    <div className="sf-range-chips">
                      <span className="sf-micro">{zh ? "常用範圍：" : "Ranges:"}</span>
                      {(
                        [
                          ["1", "10"],
                          ["5", "15"],
                          ["6", "10"],
                          ["1", "20"],
                          ["11", "30"],
                        ] as const
                      ).map(([lo, hi]) => (
                        <button
                          key={`${lo}-${hi}`}
                          type="button"
                          className={`sf-range-chip ${numLower === lo && numUpper === hi ? "active" : ""}`}
                          onClick={() => {
                            setNumLower(lo);
                            setNumUpper(hi);
                            runNumeric(lo, hi, numTerm);
                          }}
                        >
                          r = {lo}…{hi}
                        </button>
                      ))}
                    </div>
                  </form>
                </div>

                {numericCalc.loading && (
                  <WorkingStatus>
                    {zh ? "正在計算精確求和值…" : "Calculating exact sum…"}
                  </WorkingStatus>
                )}
                {numericCalc.error && <ResultError code={numericCalc.error} />}

                {numResult && (
                  <>
                    <div className="sf-hero-result">
                      <div className="sf-result-header">
                        <span className="sf-family-badge">
                          {numResult.method === "split_sum"
                            ? zh
                              ? "區間分拆重用"
                              : "Split-Sum Reuse"
                            : numResult.usedClosedForm
                              ? zh
                                ? "直接代入封閉式"
                                : "Direct Formula Reuse"
                              : zh
                                ? "直接精確求和"
                                : "Direct Summation"}
                        </span>
                        {numResult.decimalValue !== null &&
                          Number.isFinite(numResult.decimalValue) &&
                          !Number.isInteger(numResult.decimalValue) && (
                            <span className="sf-decimal-pill">
                              ≈ {numResult.decimalValue.toPrecision(8)}
                            </span>
                          )}
                      </div>

                      <div className="sf-main-formula">
                        <KaTeXRenderer
                          latex={`\\displaystyle ${numResult.sumLatex} = ${numResult.exactLatex}`}
                          displayMode
                        />
                      </div>

                      {/* Visual Range Decomposition Bar */}
                      {numResult.decomposition &&
                        numResult.decomposition.length > 0 && (
                          <div className="sf-decomp-visual">
                            <span className="sf-micro">
                              {zh ? "區間分拆圖解" : "INTERVAL DECOMPOSITION"}
                            </span>
                            <div className="sf-decomp-bars">
                              {numResult.decomposition.map((b, idx) => (
                                <div
                                  key={idx}
                                  className={`sf-decomp-pill ${b.coefficient < 0 ? "sub" : "add"}`}
                                >
                                  <span className="sf-decomp-sign">
                                    {b.coefficient < 0 ? "−" : "+"}
                                    {Math.abs(b.coefficient) > 1
                                      ? `${Math.abs(b.coefficient)}×`
                                      : ""}
                                  </span>
                                  <span>
                                    [{b.lower}, {b.upper}]
                                  </span>
                                  <small>n = {b.n}</small>
                                </div>
                              ))}
                            </div>
                          </div>
                        )}
                    </div>

                    {numRows.length > 0 && (
                      <div className="sf-steps-card">
                        <AnimatedSteps
                          title={zh ? "代入與化簡過程" : "Substitution Working"}
                          resetKey={numResult.exactLatex + numResult.sumLatex}
                          steps={numRows.map((line, i) => ({
                            id: `n-${i}`,
                            title: `${zh ? "計算" : "Step"} ${i + 1}`,
                            content: (
                              <div className="sf-math-box">
                                <MixedMathRenderer content={line} />
                              </div>
                            ),
                          }))}
                          fullWorking={
                            <div className="sf-full-stack">
                              {numLines.map((line, i) => (
                                <div className="sf-math-box" key={i}>
                                  <MixedMathRenderer content={line} />
                                </div>
                              ))}
                            </div>
                          }
                        />
                      </div>
                    )}
                  </>
                )}
              </div>
            )}
          </div>
        </section>
      </main>

      <FormulaModal
        open={formulaModalOpen}
        onClose={() => setFormulaModalOpen(false)}
        onLoadPreset={handleLoadFormula}
      />
    </div>
  );
}
