import { useState, type ReactNode } from "react";
import {
  BookOpen,
  Check,
  CheckCircle2,
  Languages,
  ListChecks,
  Plus,
  Search,
  Trash2,
  X,
} from "lucide-react";
import { Link, useLocation } from "wouter";
import { useLang } from "@/contexts/LangContext";
import { FORMULAE } from "@/lib/formulaData";
import {
  calculateDefiniteIntegral,
  calculateIntegral,
  latexOfExpression,
  type DefiniteIntegralResult,
  type IntegralResult,
} from "@/lib/integralEngine";
import KaTeXRenderer from "./KaTeXRenderer";

const QUICK_EXTRA_FORMULAE = [
  {
    categoryEn: "Symmetry & King's Property",
    categoryZh: "對稱性質與 King's Property",
    titleEn: "King's Property",
    titleZh: "King's Property 對稱代換",
    latex: "\\int_a^b f(x)\\,dx = \\int_a^b f(a+b-x)\\,dx",
    noteEn:
      "Add I + I to simplify symmetric fractions such as sin(x)/(sin(x)+cos(x)) on [0, π/2] or eliminate a factor of x.",
    noteZh:
      "將 I 與對稱後的積分相加，可秒解 [0, π/2] 上的 sin(x)/(sin(x)+cos(x)) 或消去分子一次因子 x。",
  },
  {
    categoryEn: "Trigonometric & Weierstrass",
    categoryZh: "三角與萬能代換",
    titleEn: "Weierstrass t = tan(x/2)",
    titleZh: "萬能半角代換 t = tan(x/2)",
    latex: "\\sin x = \\frac{2t}{1+t^2},\\; \\cos x = \\frac{1-t^2}{1+t^2},\\; dx = \\frac{2\\,dt}{1+t^2}",
    noteEn:
      "Converts rational functions of sin(x) and cos(x) such as 1/(1+cos x) or 1/(sin x + cos x) into rational functions of t.",
    noteZh: "將 1/(1+cos x) 或 1/(sin x + cos x) 轉化為有理函數積分。",
  },
  {
    categoryEn: "Partial Fractions & Radicals",
    categoryZh: "部分分式與根式代換",
    titleEn: "Inverse Trig & Quadratic Radicals",
    titleZh: "反三角與二次根式標準型",
    latex: "\\int \\frac{dx}{\\sqrt{x^2\\pm a^2}}=\\ln\\left|x+\\sqrt{x^2\\pm a^2}\\right|+C",
    noteEn:
      "Also supports √(a²−x²), √(x²±a²), 1/(x²+a²)^(3/2), cubic/repeated partial fractions, and piecewise |ax+b|.",
    noteZh: "亦支援 √(a²−x²)、√(x²±a²)、1/(x²+a²)^(3/2)、三次／重根部分分式及絕對值分段積分。",
  },
];

type BatchPart = {
  id: number;
  label: string;
  expression: string;
  lower: string;
  upper: string;
  result: IntegralResult | DefiniteIntegralResult | null;
};

export default function StudioLayout({
  active,
  children,
}: {
  active: string;
  children: ReactNode;
}) {
  const { lang, toggleLang } = useLang();
  const [location, setLocation] = useLocation();
  const [formulaOpen, setFormulaOpen] = useState(false);
  const [multiOpen, setMultiOpen] = useState(false);
  const [formulaQuery, setFormulaQuery] = useState("");
  const [parts, setParts] = useState<BatchPart[]>([
    { id: 1, label: "a", expression: "x*sqrt(1-x^2)", lower: "0", upper: "1", result: null },
    { id: 2, label: "b", expression: "x^3*exp(x)", lower: "", upper: "", result: null },
    { id: 3, label: "c", expression: "sin(x)/(sin(x)+cos(x))", lower: "0", upper: "pi/2", result: null },
  ]);

  const isDefiniteRoute = active === "definite" || location === "/definite";
  const allFormulae = [...QUICK_EXTRA_FORMULAE, ...FORMULAE];
  const filteredFormulae = allFormulae.filter(f =>
    [f.titleEn, f.titleZh, f.categoryEn, f.categoryZh, f.noteEn, f.noteZh, f.latex]
      .join(" ")
      .toLowerCase()
      .includes(formulaQuery.trim().toLowerCase())
  );

  function solveBatch() {
    setParts(prev =>
      prev.map(p => {
        const hasLo = p.lower.trim().length > 0;
        const hasHi = p.upper.trim().length > 0;
        if (hasLo !== hasHi) {
          return {
            ...p,
            result: {
              input: p.expression,
              normalized: p.expression,
              status: "invalid",
              integrandLatex: latexOfExpression(p.expression),
              method: "incomplete limits",
              methodZh: "上下限未填完整",
              stepsLatex: [],
              hintZh: "定積分請同時填寫上下限，或兩格留空改為不定積分。",
              hintEn: "Enter both bounds for definite, or leave both blank for indefinite.",
            },
          };
        }
        return {
          ...p,
          result:
            hasLo && hasHi
              ? calculateDefiniteIntegral(p.expression, p.lower, p.upper)
              : calculateIntegral(p.expression),
        };
      })
    );
  }

  return (
    <div className="studio-shell">
      <header className="studio-topbar">
        <div className="topbar-left">
          <Link href="/" className="topbar-brand">
            <span className="brand-integral" aria-hidden="true">∫</span>
            <span className="brand-title">
              {lang === "zh" ? "積分實驗室" : "Integral Studio"}
            </span>
            <span className="brand-badge">M2</span>
          </Link>
        </div>

        <nav className="topbar-mode" aria-label={lang === "zh" ? "積分模式" : "Integral mode"}>
          <button
            type="button"
            className={`mode-pill ${!isDefiniteRoute ? "is-active" : ""}`}
            onClick={() => setLocation("/")}
          >
            {lang === "zh" ? "不定積分 Indefinite" : "Indefinite ∫f(x)dx"}
          </button>
          <button
            type="button"
            className={`mode-pill ${isDefiniteRoute ? "is-active" : ""}`}
            onClick={() => setLocation("/definite")}
          >
            {lang === "zh" ? "定積分 Definite" : "Definite ∫ₐᵇ f(x)dx"}
          </button>
        </nav>

        <div className="topbar-right">
          <button
            type="button"
            className="topbar-btn"
            onClick={() => {
              setFormulaOpen(false);
              setMultiOpen(true);
            }}
          >
            <ListChecks size={14} />
            <span>{lang === "zh" ? "多題練習" : "Multi"}</span>
          </button>
          <button
            type="button"
            className="topbar-btn"
            onClick={() => {
              setMultiOpen(false);
              setFormulaOpen(true);
            }}
          >
            <BookOpen size={14} />
            <span>{lang === "zh" ? "公式表" : "Formulae"}</span>
          </button>
          <button
            type="button"
            className="topbar-lang"
            onClick={toggleLang}
            aria-label="Toggle language"
          >
            <Languages size={13} />
            <span>{lang === "zh" ? "EN" : "繁中"}</span>
          </button>
        </div>
      </header>

      <main className="studio-viewport">{children}</main>

      {/* Formula Sheet Modal */}
      {formulaOpen && (
        <div className="studio-modal-backdrop" onClick={() => setFormulaOpen(false)}>
          <div className="studio-modal" onClick={e => e.stopPropagation()}>
            <div className="modal-head">
              <div className="flex items-center gap-2">
                <BookOpen size={16} className="text-emerald-700" />
                <strong>{lang === "zh" ? "HKDSE M2 積分公式與技巧速查" : "HKDSE M2 Integration Formulae & Methods"}</strong>
              </div>
              <button
                type="button"
                className="modal-close"
                onClick={() => setFormulaOpen(false)}
                aria-label="Close"
              >
                <X size={16} />
              </button>
            </div>
            <div className="modal-search">
              <Search size={14} />
              <input
                value={formulaQuery}
                onChange={e => setFormulaQuery(e.target.value)}
                placeholder={lang === "zh" ? "搜尋公式（例如：sin、部分分式、King、sqrt）..." : "Search formulae (e.g. sin, partial, King, sqrt)..."}
              />
            </div>
            <div className="modal-body formula-grid-modal">
              {filteredFormulae.map((f, i) => (
                <div key={i} className="formula-tile">
                  <div className="formula-tile-cat">
                    {lang === "zh" ? f.categoryZh : f.categoryEn}
                  </div>
                  <div className="formula-tile-title">
                    {lang === "zh" ? f.titleZh : f.titleEn}
                  </div>
                  <div className="formula-tile-math">
                    <KaTeXRenderer latex={f.latex} displayMode />
                  </div>
                  <p className="formula-tile-note">
                    {lang === "zh" ? f.noteZh : f.noteEn}
                  </p>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Multi-Problem Batch Drawer / Modal */}
      {multiOpen && (
        <div className="studio-modal-backdrop" onClick={() => setMultiOpen(false)}>
          <div className="studio-modal modal-wide" onClick={e => e.stopPropagation()}>
            <div className="modal-head">
              <div className="flex items-center gap-2">
                <ListChecks size={16} className="text-emerald-700" />
                <strong>{lang === "zh" ? "多題工作紙批次求解" : "Multi-Problem Worksheet Solver"}</strong>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  className="batch-add-btn"
                  onClick={() =>
                    setParts(prev => [
                      ...prev,
                      {
                        id: Date.now(),
                        label: String.fromCharCode(97 + (prev.length % 26)),
                        expression: "",
                        lower: "",
                        upper: "",
                        result: null,
                      },
                    ])
                  }
                >
                  <Plus size={13} />
                  {lang === "zh" ? "新增一題" : "Add row"}
                </button>
                <button type="button" className="batch-run-btn" onClick={solveBatch}>
                  <CheckCircle2 size={13} />
                  {lang === "zh" ? "全部計算" : "Solve all"}
                </button>
                <button
                  type="button"
                  className="modal-close"
                  onClick={() => setMultiOpen(false)}
                  aria-label="Close"
                >
                  <X size={16} />
                </button>
              </div>
            </div>
            <div className="modal-body batch-list">
              <p className="batch-hint">
                {lang === "zh"
                  ? "上下限留空 = 不定積分；填寫 a 與 b = 定積分（支援 pi, sqrt(3), Infinity）。"
                  : "Leave a & b blank for indefinite; enter both for definite (supports pi, sqrt(3), Infinity)."}
              </p>
              {parts.map(p => (
                <div key={p.id} className="batch-row">
                  <div className="batch-inputs">
                    <span className="batch-tag">({p.label})</span>
                    <input
                      className="batch-expr"
                      value={p.expression}
                      placeholder="f(x)"
                      onChange={e =>
                        setParts(old =>
                          old.map(it =>
                            it.id === p.id ? { ...it, expression: e.target.value, result: null } : it
                          )
                        )
                      }
                    />
                    <input
                      className="batch-bound"
                      value={p.lower}
                      placeholder="a"
                      onChange={e =>
                        setParts(old =>
                          old.map(it =>
                            it.id === p.id ? { ...it, lower: e.target.value, result: null } : it
                          )
                        )
                      }
                    />
                    <input
                      className="batch-bound"
                      value={p.upper}
                      placeholder="b"
                      onChange={e =>
                        setParts(old =>
                          old.map(it =>
                            it.id === p.id ? { ...it, upper: e.target.value, result: null } : it
                          )
                        )
                      }
                    />
                    <button
                      type="button"
                      className="batch-del"
                      onClick={() => setParts(old => old.filter(it => it.id !== p.id))}
                      aria-label="Remove row"
                    >
                      <Trash2 size={13} />
                    </button>
                  </div>
                  {p.result && (
                    <div className={`batch-ans ${p.result.status === "ok" ? "is-ok" : "is-err"}`}>
                      {p.result.status === "ok" ? (
                        <KaTeXRenderer
                          latex={
                            "lowerLatex" in p.result
                              ? `\\int_{${p.result.lowerLatex}}^{${p.result.upperLatex}} ${p.result.integrandLatex}\\,d${p.result.variableLatex ?? "x"} = ${p.result.valueLatex}`
                              : `\\int ${p.result.integrandLatex}\\,d${p.result.variableLatex ?? "x"} = ${p.result.answerLatex}`
                          }
                          displayMode
                        />
                      ) : (
                        <span>{lang === "zh" ? p.result.hintZh : p.result.hintEn}</span>
                      )}
                    </div>
                  )}
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export function PageHeading({
  title,
  english,
  description,
}: {
  number: string;
  title: string;
  english: string;
  description: string;
  symbol?: string;
}) {
  const { lang } = useLang();
  return (
    <div className="compact-page-heading">
      <h1>{lang === "zh" ? title : english}</h1>
      <p>{description}</p>
    </div>
  );
}

export function ScopeNote() {
  const { lang } = useLang();
  return (
    <div className="scope-note">
      <Check size={13} />
      <span>
        {lang === "zh"
          ? "精確符號積分 · 幾何圖象 · 教科書逐步推導"
          : "Exact symbolic integration · Live graph · Textbook steps"}
      </span>
    </div>
  );
}
