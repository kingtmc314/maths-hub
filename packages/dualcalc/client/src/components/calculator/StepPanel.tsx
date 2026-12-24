import { Footprints } from "lucide-react";
import { useCalculator } from "@/contexts/CalculatorContext";
import { explainTokens } from "@/engine/explain";
import { MathTex } from "@/components/MathTex";
import { cn } from "@/lib/utils";

export function StepPanel({ lang = "zh" }: { lang?: "zh" | "en" }) {
  const calc = useCalculator();
  const steps = explainTokens(calc);

  return (
    <section className="rounded-xl border border-line bg-card">
      <div className="flex items-center justify-between border-b border-line px-3.5 py-2.5">
        <div className="flex items-center gap-2">
          <Footprints className="size-3.5 text-casio" />
          <h2 className="text-[12px] font-semibold text-ink">
            {lang === "zh" ? "逐步算式解說（KaTeX）" : "Step-by-Step Trace (KaTeX)"}
          </h2>
        </div>
        <span className="font-mono text-[9.5px] text-ink-soft/75">S.V.P.A.M.</span>
      </div>

      {steps.length === 0 ? (
        <div className="px-3.5 py-4 text-[11.5px] leading-5 text-ink-soft">
          <p>
            {lang === "zh"
              ? "在左側計數機輸入算式（例如 2(3)+5² 或 (1+i)^4），這裡會即時以標準數學公式逐步展示："
              : "Enter an expression on the calculator (e.g. 2(3)+5² or sin(30)) to see live KaTeX steps:"}
          </p>
          <div className="mt-2 flex flex-wrap gap-1.5">
            {["2(3)+5²", "1┘2+1┘3", "cos(60)+sin(30)", "√(3²+4²)"].map((ex) => (
              <button
                key={ex}
                type="button"
                onClick={() => {
                  calc.setExpression(ex);
                  calc.press("exe");
                }}
                className="rounded-md border border-line bg-paper px-2 py-1 font-mono text-[10.5px] text-ink transition-colors hover:border-casio hover:text-casio-deep"
              >
                {ex}
              </button>
            ))}
          </div>
        </div>
      ) : (
        <ol className="divide-y divide-line/60 px-3.5 py-1.5">
          {steps.map((step, i) => (
            <li key={i} className="flex items-center gap-2.5 py-2">
              <span
                className={cn(
                  "grid size-5 shrink-0 place-items-center rounded-full font-mono text-[9.5px] font-semibold",
                  step.kind === "result"
                    ? "bg-casio text-white"
                    : step.kind === "substitute"
                      ? "bg-blue-100 text-blue-800"
                      : "bg-paper-deep text-ink-soft"
                )}
              >
                {i + 1}
              </span>
              <div className="min-w-0 flex-1 overflow-x-auto">
                {step.kind === "substitute" ? (
                  <div className="flex items-center gap-2 text-[13px]">
                    <MathTex tex={step.latex} />
                    <span className="rounded bg-blue-50 px-1.5 py-0.5 text-[9.5px] text-blue-700">
                      {lang === "zh" ? "代入變數" : "Subst"}
                    </span>
                  </div>
                ) : step.kind === "result" ? (
                  <div className="flex flex-wrap items-baseline gap-2 text-[14px] font-semibold text-casio-deep">
                    <MathTex tex={`${step.latex} = ${step.resultLatex}`} />
                  </div>
                ) : (
                  <div className="flex flex-wrap items-baseline gap-2 text-[13px] text-ink">
                    <MathTex tex={`${step.latex} = ${step.resultLatex}`} />
                    {step.note && (
                      <span className="rounded border border-line bg-paper px-1.5 py-0.5 font-mono text-[9px] text-ink-soft">
                        {step.note}
                      </span>
                    )}
                  </div>
                )}
              </div>
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}
