import { X, ArrowUpRight } from "lucide-react";
import { useLang } from "@/contexts/LangContext";
import KaTeXRenderer from "./KaTeXRenderer";

interface Props {
  open: boolean;
  onClose: () => void;
  onLoadPreset: (lower: string, upper: string, term: string) => void;
}

const IDENTITIES = [
  {
    cat: "poly",
    zh: "前 n 個正整數之和",
    en: "Sum of first n integers",
    latex: "\\sum_{r=1}^{n} r = \\frac{n(n+1)}{2}",
    lower: "1",
    upper: "n",
    term: "r",
  },
  {
    cat: "poly",
    zh: "平方和",
    en: "Sum of squares",
    latex: "\\sum_{r=1}^{n} r^{2} = \\frac{n(n+1)(2n+1)}{6}",
    lower: "1",
    upper: "n",
    term: "r^2",
  },
  {
    cat: "poly",
    zh: "立方和",
    en: "Sum of cubes",
    latex: "\\sum_{r=1}^{n} r^{3} = \\frac{n^{2}(n+1)^{2}}{4}",
    lower: "1",
    upper: "n",
    term: "r^3",
  },
  {
    cat: "poly",
    zh: "含 n 多項式級數",
    en: "n-dependent polynomial",
    latex: "\\sum_{r=1}^{n} r(n-r) = \\frac{n(n-1)(n+1)}{6}",
    lower: "1",
    upper: "n",
    term: "r*(n-r)",
  },
  {
    cat: "geo",
    zh: "等比級數 (a ≠ 1)",
    en: "Geometric series (a ≠ 1)",
    latex: "\\sum_{r=0}^{n-1} a^{r} = \\frac{a^{n}-1}{a-1}",
    lower: "0",
    upper: "n-1",
    term: "2^r",
  },
  {
    cat: "geo",
    zh: "負公比等比級數",
    en: "Negative-base geometric",
    latex: "\\sum_{r=1}^{n} 3(-2)^{r-1} = 1-(-2)^{n}",
    lower: "1",
    upper: "n",
    term: "3*(-2)^(r-1)",
  },
  {
    cat: "ag",
    zh: "等差×等比級數",
    en: "Arithmetico-geometric",
    latex: "\\sum_{r=1}^{n} r\\cdot 2^{r} = (n-1)\\cdot 2^{n+1}+2",
    lower: "1",
    upper: "n",
    term: "r*2^r",
  },
  {
    cat: "tele",
    zh: "二項望遠鏡級數",
    en: "2-factor telescoping",
    latex: "\\sum_{r=1}^{n} \\frac{1}{r(r+1)} = \\frac{n}{n+1}",
    lower: "1",
    upper: "n",
    term: "1/(r*(r+1))",
  },
  {
    cat: "tele",
    zh: "三項望遠鏡級數",
    en: "3-factor telescoping",
    latex: "\\sum_{r=1}^{n} \\frac{1}{r(r+1)(r+2)} = \\frac{n(n+3)}{4(n+1)(n+2)}",
    lower: "1",
    upper: "n",
    term: "1/(r*(r+1)*(r+2))",
  },
  {
    cat: "tele",
    zh: "高次差分望遠鏡",
    en: "Higher-power telescoping",
    latex: "\\sum_{r=1}^{n} \\frac{2r+1}{r^{2}(r+1)^{2}} = \\frac{n(n+2)}{(n+1)^{2}}",
    lower: "1",
    upper: "n",
    term: "(2*r+1)/(r^2*(r+1)^2)",
  },
  {
    cat: "surd",
    zh: "根式有理化相消",
    en: "Surd telescoping",
    latex: "\\sum_{r=1}^{n} \\frac{1}{\\sqrt{r}+\\sqrt{r+1}} = \\sqrt{n+1}-1",
    lower: "1",
    upper: "n",
    term: "1/(sqrt(r)+sqrt(r+1))",
  },
  {
    cat: "mix",
    zh: "線性拆分組合",
    en: "Linear combination",
    latex: "\\sum_{r=1}^{n} (2r+3^{r}) = n(n+1)+\\frac{3^{n+1}-3}{2}",
    lower: "1",
    upper: "n",
    term: "2*r+3^r",
  },
];

export default function FormulaModal({ open, onClose, onLoadPreset }: Props) {
  const { lang } = useLang();
  const zh = lang === "zh";
  if (!open) return null;
  return (
    <div
      className="sf-modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label={zh ? "HKDSE M2 標準級數公式表" : "HKDSE M2 Standard Series Formulas"}
      onClick={onClose}
    >
      <div className="sf-modal-card" onClick={e => e.stopPropagation()}>
        <div className="sf-modal-head">
          <div>
            <h3>{zh ? "HKDSE M2 級數公式速查" : "HKDSE M2 Series Reference"}</h3>
            <p>
              {zh
                ? "點擊任何公式即可直接載入工作室並推導 / 證明"
                : "Click any identity to load it directly into the workspace"}
            </p>
          </div>
          <button type="button" className="sf-close-btn" onClick={onClose} aria-label="Close">
            <X size={18} />
          </button>
        </div>
        <div className="sf-modal-grid">
          {IDENTITIES.map(item => (
            <button
              key={item.en}
              type="button"
              className="sf-formula-item"
              onClick={() => {
                onLoadPreset(item.lower, item.upper, item.term);
                onClose();
              }}
            >
              <div className="sf-formula-top">
                <span>{zh ? item.zh : item.en}</span>
                <span className="sf-load-tag">
                  {zh ? "載入" : "Load"} <ArrowUpRight size={13} />
                </span>
              </div>
              <div className="sf-formula-math">
                <KaTeXRenderer latex={`\\displaystyle ${item.latex}`} displayMode />
              </div>
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
