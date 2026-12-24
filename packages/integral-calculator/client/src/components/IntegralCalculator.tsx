import { useEffect, useMemo, useRef, useState } from "react";
import { ArrowRight, Loader2, RotateCcw } from "lucide-react";
import { parse } from "mathjs";
import { useLang } from "@/contexts/LangContext";
import {
  calculateDefiniteIntegral,
  calculateIntegral,
  latexOfExpression,
} from "@/lib/integralEngine";
import { isDefinite, type Calculation } from "@/lib/reasoning";
import StudioLayout from "./StudioLayout";
import KaTeXRenderer from "./KaTeXRenderer";
import CalculationResult from "./CalculationResult";
import IntegrandGraph from "./IntegrandGraph";

export function previewIntegral(
  expression: string,
  lower?: string,
  upper?: string
) {
  let variable = "x";
  try {
    const symbols = new Set<string>();
    parse(expression || "x").traverse((n: any) => {
      if (
        n.type === "SymbolNode" &&
        ![
          "pi",
          "e",
          "Infinity",
          "sin",
          "cos",
          "tan",
          "sec",
          "csc",
          "cot",
          "asin",
          "acos",
          "atan",
          "sinh",
          "cosh",
          "tanh",
          "exp",
          "ln",
          "log",
          "log10",
          "log2",
          "sqrt",
          "cbrt",
          "abs",
        ].includes(n.name)
      )
        symbols.add(n.name);
    });
    variable = Array.from(symbols)[0] ?? "x";
  } catch {}
  return `\\int${lower && upper ? `_{${latexOfExpression(lower)}}^{${latexOfExpression(upper)}}` : ""} ${expression.trim() ? latexOfExpression(expression) : "\\square"}\\,d${latexOfExpression(variable)}`;
}

type Preset = {
  e: string;
  lo: string;
  hi: string;
  zh: string;
  en: string;
  tag: string;
};

const INDEFINITE_PRESETS: Preset[] = [
  { e: "x*sin(x)", lo: "0", hi: "pi", zh: "分部積分", en: "By parts", tag: "IBP" },
  { e: "x^3*exp(x)", lo: "0", hi: "1", zh: "三次分部", en: "3× IBP", tag: "IBP" },
  { e: "1/(x*(x^2+1))", lo: "1", hi: "2", zh: "部分分式", en: "Partial frac", tag: "PF" },
  { e: "sin(x)^2*cos(x)^2", lo: "0", hi: "pi/2", zh: "三角降冪", en: "Trig powers", tag: "Trig" },
  { e: "1/(1+cos(x))", lo: "0", hi: "pi/2", zh: "萬能代換", en: "Weierstrass", tag: "t=tan" },
  { e: "exp(x)/(1+exp(2*x))", lo: "0", hi: "1", zh: "指數代換", en: "Exp sub", tag: "u=eˣ" },
  { e: "1/(1+exp(x))", lo: "0", hi: "1", zh: "Logistic", en: "Logistic", tag: "u=eˣ" },
  { e: "x*atan(x)", lo: "0", hi: "1", zh: "反三角分部", en: "Inverse trig", tag: "atan" },
  { e: "sqrt(4-x^2)", lo: "0", hi: "2", zh: "三角代換", en: "Trig sub", tag: "sinθ" },
  { e: "x^2/sqrt(4-x^2)", lo: "0", hi: "1", zh: "根式代換", en: "Radical sub", tag: "sinθ" },
  { e: "ln(x)^2", lo: "1", hi: "e", zh: "對數平方", en: "Log squared", tag: "ln²" },
  { e: "x/(x^4+4)", lo: "0", hi: "sqrt(2)", zh: "多路徑比較", en: "2 Paths", tag: "Compare" },
];

const DEFINITE_PRESETS: Preset[] = [
  { e: "x*sqrt(1-x^2)", lo: "0", hi: "1", zh: "換元精確值", en: "Exact u-sub", tag: "= 1/3" },
  { e: "x*sqrt(x+1)", lo: "0", hi: "3", zh: "線性根式", en: "Linear rad", tag: "= 116/15" },
  { e: "sin(x)/(sin(x)+cos(x))", lo: "0", hi: "pi/2", zh: "King 性質", en: "King's Prop", tag: "= π/4" },
  { e: "x*sin(x)/(1+cos(x)^2)", lo: "0", hi: "pi", zh: "King 消 x", en: "King's x·h", tag: "= π²/4" },
  { e: "abs(x-1)", lo: "0", hi: "3", zh: "絕對值分段", en: "Piecewise |x|", tag: "= 5/2" },
  { e: "x^3*cos(x)", lo: "-1", hi: "1", zh: "奇函數對稱", en: "Odd symmetry", tag: "= 0" },
  { e: "1/sqrt(x)", lo: "0", hi: "1", zh: "端點瑕積分", en: "Improper [0,1]", tag: "= 2" },
  { e: "exp(-x)", lo: "0", hi: "Infinity", zh: "無窮上限", en: "Infinite [0,∞)", tag: "= 1" },
  { e: "1/(1+x^2)", lo: "0", hi: "Infinity", zh: "反正切極限", en: "Atan [0,∞)", tag: "= π/2" },
];

const KEYPAD_KEYS = [
  { label: "^", insert: "^" },
  { label: "√", insert: "sqrt(" },
  { label: "∛", insert: "cbrt(" },
  { label: "sin", insert: "sin(" },
  { label: "cos", insert: "cos(" },
  { label: "tan", insert: "tan(" },
  { label: "sec", insert: "sec(" },
  { label: "ln", insert: "ln(" },
  { label: "eˣ", insert: "exp(" },
  { label: "π", insert: "pi" },
  { label: "|x|", insert: "abs(" },
  { label: "∞", insert: "Infinity" },
  { label: "/", insert: "/" },
  { label: "(", insert: "(" },
  { label: ")", insert: ")" },
  { label: "x²", insert: "x^2" },
];

export default function IntegralCalculator({
  definite = false,
}: {
  definite?: boolean;
}) {
  const { lang } = useLang();
  const [expression, setExpression] = useState(
    definite ? "x*sqrt(1-x^2)" : "x*sin(x)"
  );
  const [lower, setLower] = useState("0");
  const [upper, setUpper] = useState(definite ? "1" : "pi");
  const [result, setResult] = useState<Calculation | null>(null);
  const [busy, setBusy] = useState(false);
  const [activeField, setActiveField] = useState<"expr" | "lo" | "hi">("expr");

  const exprRef = useRef<HTMLInputElement>(null);
  const loRef = useRef<HTMLInputElement>(null);
  const hiRef = useRef<HTMLInputElement>(null);

  // Auto-compute default example when entering or switching mode
  useEffect(() => {
    const defE = definite ? "x*sqrt(1-x^2)" : "x*sin(x)";
    const defLo = "0";
    const defHi = definite ? "1" : "pi";
    setExpression(defE);
    setLower(defLo);
    setUpper(defHi);
    setResult(
      definite
        ? calculateDefiniteIntegral(defE, defLo, defHi)
        : calculateIntegral(defE)
    );
  }, [definite]);

  const preview = useMemo(
    () =>
      previewIntegral(
        expression,
        definite ? lower : undefined,
        definite ? upper : undefined
      ),
    [expression, lower, upper, definite]
  );

  function compute(e = expression, a = lower, b = upper) {
    setBusy(true);
    window.setTimeout(() => {
      setResult(
        definite ? calculateDefiniteIntegral(e, a, b) : calculateIntegral(e)
      );
      setBusy(false);
    }, 15);
  }

  function insertToken(token: string) {
    if (definite && activeField === "lo") {
      const el = loRef.current;
      const pos = el?.selectionStart ?? lower.length;
      const end = el?.selectionEnd ?? pos;
      setLower(lower.slice(0, pos) + token + lower.slice(end));
      requestAnimationFrame(() => {
        el?.focus();
        el?.setSelectionRange(pos + token.length, pos + token.length);
      });
      return;
    }
    if (definite && activeField === "hi") {
      const el = hiRef.current;
      const pos = el?.selectionStart ?? upper.length;
      const end = el?.selectionEnd ?? pos;
      setUpper(upper.slice(0, pos) + token + upper.slice(end));
      requestAnimationFrame(() => {
        el?.focus();
        el?.setSelectionRange(pos + token.length, pos + token.length);
      });
      return;
    }
    const el = exprRef.current;
    const pos = el?.selectionStart ?? expression.length;
    const end = el?.selectionEnd ?? pos;
    setExpression(expression.slice(0, pos) + token + expression.slice(end));
    requestAnimationFrame(() => {
      el?.focus();
      el?.setSelectionRange(pos + token.length, pos + token.length);
    });
  }

  const presets = definite ? DEFINITE_PRESETS : INDEFINITE_PRESETS;
  const activeVar = result?.status === "ok" && result.variable ? result.variable : "x";
  const activeAntideriv =
    result?.status === "ok" && !isDefinite(result) ? result.antiderivative : undefined;
  const activeNumeric =
    result?.status === "ok" && isDefinite(result) ? result.numericValue : undefined;

  return (
    <StudioLayout active={definite ? "definite" : "part1"}>
      <div className="cockpit-grid">
        {/* LEFT COLUMN (44%): Input + Keypad + Presets + Live Graph */}
        <section className="cockpit-left">
          <form
            className="input-panel"
            onSubmit={e => {
              e.preventDefault();
              compute();
            }}
          >
            <div className="input-row-main">
              <div className="expr-field-wrap">
                <label className="mini-label" htmlFor="integrand-input">
                  {lang === "zh" ? "被積函數 f(x)" : "Integrand f(x)"}
                </label>
                <input
                  id="integrand-input"
                  ref={exprRef}
                  className="math-input"
                  value={expression}
                  onFocus={() => setActiveField("expr")}
                  onChange={e => setExpression(e.target.value)}
                  autoComplete="off"
                  spellCheck={false}
                  placeholder="e.g. x*sqrt(1-x^2)"
                />
              </div>

              {definite && (
                <div className="bounds-inline">
                  <div>
                    <label className="mini-label" htmlFor="bound-a">a</label>
                    <input
                      id="bound-a"
                      ref={loRef}
                      className="math-input bound-input"
                      value={lower}
                      onFocus={() => setActiveField("lo")}
                      onChange={e => setLower(e.target.value)}
                      autoComplete="off"
                      spellCheck={false}
                    />
                  </div>
                  <div>
                    <label className="mini-label" htmlFor="bound-b">b</label>
                    <input
                      id="bound-b"
                      ref={hiRef}
                      className="math-input bound-input"
                      value={upper}
                      onFocus={() => setActiveField("hi")}
                      onChange={e => setUpper(e.target.value)}
                      autoComplete="off"
                      spellCheck={false}
                    />
                  </div>
                </div>
              )}

              <div className="submit-inline">
                <button type="submit" className="calc-btn" disabled={busy}>
                  {busy ? <Loader2 size={15} className="animate-spin" /> : null}
                  <span>{lang === "zh" ? "計算" : "Solve"}</span>
                  <ArrowRight size={14} />
                </button>
                <button
                  type="button"
                  className="clear-btn"
                  onClick={() => {
                    setExpression("");
                    setResult(null);
                    exprRef.current?.focus();
                  }}
                  aria-label={lang === "zh" ? "清空" : "Clear"}
                  title={lang === "zh" ? "清空" : "Clear"}
                >
                  <RotateCcw size={14} />
                </button>
              </div>
            </div>

            {/* Compact Math Keypad */}
            <div className="math-keypad" role="group" aria-label="Math keypad">
              {KEYPAD_KEYS.map(k => (
                <button
                  key={k.label}
                  type="button"
                  className="keypad-key"
                  onClick={() => insertToken(k.insert)}
                >
                  {k.label}
                </button>
              ))}
            </div>

            {/* Live KaTeX Preview Strip */}
            <div className="preview-strip">
              <span className="preview-tag">
                {lang === "zh" ? "預覽" : "PREVIEW"}
              </span>
              <div className="preview-math">
                <KaTeXRenderer latex={preview} />
              </div>
            </div>
          </form>

          {/* Horizontal Curated Preset Chips */}
          <div className="preset-bar">
            <span className="preset-label">
              {lang === "zh" ? "精選例題" : "PRESETS"}
            </span>
            <div className="preset-strip">
              {presets.map(p => (
                <button
                  key={`${p.e}-${p.lo}-${p.hi}`}
                  type="button"
                  className={`preset-chip ${
                    expression === p.e && (!definite || (lower === p.lo && upper === p.hi))
                      ? "is-active"
                      : ""
                  }`}
                  onClick={() => {
                    setExpression(p.e);
                    setLower(p.lo);
                    setUpper(p.hi);
                    compute(p.e, p.lo, p.hi);
                  }}
                >
                  <span className="preset-name">{lang === "zh" ? p.zh : p.en}</span>
                  <span className="preset-tag">{p.tag}</span>
                </button>
              ))}
            </div>
          </div>

          {/* Interactive Visual Graph (Shaded Area OR F(x)+C Family) */}
          <IntegrandGraph
            expression={expression}
            variable={activeVar}
            antiderivative={activeAntideriv}
            definite={definite}
            lower={lower}
            upper={upper}
            numericValue={activeNumeric}
          />
        </section>

        {/* RIGHT COLUMN (56%): Sticky Exact Answer + Streamlined Textbook Step Player */}
        <section className="cockpit-right">
          <CalculationResult result={result} />
        </section>
      </div>
    </StudioLayout>
  );
}
