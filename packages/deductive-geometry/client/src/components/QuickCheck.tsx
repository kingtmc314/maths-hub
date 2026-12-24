import { useState } from "react";
import { Check, RotateCcw, X } from "lucide-react";
import type { Quiz } from "@/lib/quizzes";
import { MathProse } from "@/components/MathTex";
import { useLang } from "@/contexts/LanguageContext";

function Question({ quiz, index }: { quiz: Quiz; index: number }) {
  const [picked, setPicked] = useState<number | null>(null);
  const { t } = useLang();
  const answered = picked !== null;
  const correct = picked === quiz.answer;
  const Figure = quiz.Figure;

  return (
    <div className="quiz quiz-compact">
      <div className="quiz-head">
        <span className="mono" style={{ color: "var(--blue)", fontSize: 11, fontWeight: 600 }}>
          Q{index + 1}
        </span>
        <span style={{ fontSize: 12.5, fontWeight: 600, lineHeight: 1.45 }}>
          <MathProse text={quiz.prompt} />
        </span>
      </div>
      <div className="quiz-body">
        <div className="quiz-fig-box">
          <Figure />
        </div>
        <div className="opts">
          {quiz.options.map((opt, i) => {
            const cls = !answered
              ? "opt"
              : i === quiz.answer
                ? "opt is-correct"
                : i === picked
                  ? "opt is-wrong"
                  : "opt";
            return (
              <button
                key={i}
                type="button"
                className={cls}
                disabled={answered}
                onClick={() => setPicked(i)}
              >
                <b>{String.fromCharCode(65 + i)}</b>
                <span>{opt}</span>
                {answered && i === quiz.answer ? (
                  <Check size={14} style={{ marginLeft: "auto", flex: "none", color: "var(--mint)" }} />
                ) : null}
                {answered && i === picked && i !== quiz.answer ? (
                  <X size={14} style={{ marginLeft: "auto", flex: "none", color: "var(--coral)" }} />
                ) : null}
              </button>
            );
          })}
        </div>
        {answered ? (
          <>
            <div className="explain">
              <b style={{ color: correct ? "var(--mint)" : "var(--coral)" }}>
                {correct ? t("答對了！", "Correct!") : t("再想想。", "Not quite.")}
              </b>{" "}
              <MathProse text={quiz.explanation} />
            </div>
            <button
              type="button"
              className="mini-pill"
              style={{ marginTop: 8 }}
              onClick={() => setPicked(null)}
            >
              <RotateCcw size={11} /> {t("再試一次", "Try again")}
            </button>
          </>
        ) : (
          <p className="small" style={{ marginTop: 8, fontSize: 11.5 }}>
            {t("點選選項即刻核對 DSE 理由與步驟。", "Select an option to check the HKDSE reasoning.")}
          </p>
        )}
      </div>
    </div>
  );
}

export function QuickCheck({ quizzes }: { quizzes: Quiz[] }) {
  if (!quizzes?.length) return null;
  return (
    <div className="inspector-stack">
      {quizzes.map((q, i) => (
        <Question key={q.id} quiz={q} index={i} />
      ))}
    </div>
  );
}
