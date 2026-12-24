import { useState } from "react";
import {
  Check,
  CheckCircle2,
  Copy,
  Sparkles,
  TriangleAlert,
} from "lucide-react";
import { useLang } from "@/contexts/LangContext";
import { isDefinite, type Calculation } from "@/lib/reasoning";
import KaTeXRenderer from "./KaTeXRenderer";
import ReasoningPlayer from "./ReasoningPlayer";
import SolutionComparison from "./SolutionComparison";

function fmtApprox(v: number): string {
  if (!Number.isFinite(v)) return "";
  if (Math.abs(v) < 1e-10) return "0";
  return Number(v.toFixed(6)).toString();
}

export default function CalculationResult({
  result,
  collapsibleReasoning = false,
}: {
  result: Calculation | null;
  collapsibleReasoning?: boolean;
}) {
  const { lang } = useLang();
  const [copied, setCopied] = useState(false);
  const [pauseId, setPauseId] = useState(0);

  if (!result)
    return (
      <section className="empty-result">
        <div className="empty-illustration" aria-hidden="true">
          <span>∫</span>
          <div />
          <i>?</i>
        </div>
        <h2>
          {lang === "zh" ? "輸入函數或選擇例題" : "Enter an integral or pick a preset"}
        </h2>
        <p>
          {lang === "zh"
            ? "精確符號答案、幾何面積與逐步教科書推導會在此即時顯示。"
            : "Exact symbolic answer, visual graph, and textbook step-by-step derivation appear here."}
        </p>
        <div className="empty-tags">
          <span>
            <CheckCircle2 size={13} />
            {lang === "zh" ? "精確符號解" : "Exact symbolic"}
          </span>
          <span>
            <Sparkles size={13} />
            {lang === "zh" ? "逐步推導" : "Step-by-step"}
          </span>
        </div>
      </section>
    );

  if (result.status !== "ok")
    return (
      <section className="error-result" role="status">
        <TriangleAlert size={22} />
        <h2>
          {result.status === "invalid"
            ? lang === "zh"
              ? "請檢查輸入格式"
              : "Check the input expression"
            : lang === "zh"
              ? "此積分暫未支援或區間發散"
              : "Unsupported or divergent integral"}
        </h2>
        <p>{lang === "zh" ? result.hintZh : result.hintEn}</p>
      </section>
    );

  const definite = isDefinite(result);
  const answer = definite ? result.valueLatex : result.answerLatex;
  const equation = definite
    ? `\\int_{${result.lowerLatex}}^{${result.upperLatex}}${result.integrandLatex}\\,d${result.variableLatex ?? "x"}=${answer}`
    : `\\int ${result.integrandLatex}\\,d${result.variableLatex ?? "x"}=${answer}`;
  const resultKey = JSON.stringify([
    result.normalized,
    definite ? result.lower : null,
    definite ? result.upper : null,
  ]);

  const showApprox =
    definite &&
    typeof result.numericValue === "number" &&
    Number.isFinite(result.numericValue) &&
    result.valueExpr !== fmtApprox(result.numericValue);

  const player = (
    <ReasoningPlayer
      key={resultKey}
      result={result}
      command={{ id: pauseId, action: "pause" }}
    />
  );

  return (
    <div className="result-stack">
      <section className="answer-card sticky-answer">
        <div className="answer-card-head">
          <div className="answer-head-left">
            <span className="answer-label">
              <CheckCircle2 size={14} />
              {lang === "zh" ? "精確答案" : "EXACT ANSWER"}
            </span>
            <span className="method-pill">
              {lang === "zh" ? result.methodZh : result.method}
            </span>
          </div>
          <div className="answer-head-right">
            {showApprox && (
              <span className="approx-pill" title={lang === "zh" ? "數值驗證" : "Numerical value"}>
                ≈ {fmtApprox(result.numericValue!)}
              </span>
            )}
            <button
              type="button"
              className="copy-button"
              onClick={async () => {
                try {
                  await navigator.clipboard.writeText(equation);
                  setCopied(true);
                  window.setTimeout(() => setCopied(false), 1600);
                } catch {
                  setCopied(false);
                }
              }}
              aria-label={lang === "zh" ? "複製 LaTeX 答案" : "Copy LaTeX answer"}
            >
              {copied ? <Check size={13} /> : <Copy size={13} />}
              {copied ? (lang === "zh" ? "已複製" : "Copied") : "LaTeX"}
            </button>
          </div>
        </div>
        <div className="answer-formula">
          <KaTeXRenderer latex={equation} displayMode />
        </div>
      </section>

      <SolutionComparison
        key={resultKey}
        result={result}
        onOpen={() => setPauseId(i => i + 1)}
      />

      {collapsibleReasoning ? (
        <details className="compact-reasoning">
          <summary>
            {lang === "zh" ? "查看逐步推導" : "View step-by-step derivation"}
          </summary>
          {player}
        </details>
      ) : (
        player
      )}
    </div>
  );
}
