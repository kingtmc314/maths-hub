import { Braces } from "lucide-react";
import { useCalculator } from "@/contexts/CalculatorContext";
import { formatReal } from "@/engine/numeric";
import type { Scalar } from "@/engine/types";

function text(value: Scalar): string {
  if (value.kind === "real") return formatReal(value.value).main;
  const re = formatReal(value.re).main;
  const im = formatReal(value.im.abs()).main;
  if (value.im.isZero()) return re;
  if (value.re.isZero()) return `${value.im.isNegative() ? "−" : ""}${im}i`;
  return `${re}${value.im.isNegative() ? "−" : "+"}${im}i`;
}

const ORDER = ["A", "B", "C", "D", "E", "F", "X", "Y", "M"];
const ALPHA_KEY: Record<string, string> = {
  A: "neg",
  B: "dms",
  C: "hyp",
  D: "sin",
  E: "cos",
  F: "tan",
  X: "rparen",
  Y: "comma",
  M: "mplus",
};

export function VariablesPanel() {
  const calc = useCalculator();
  const vars = calc.state.variables;
  const used = ORDER.filter((name) => text(vars[name]) !== "0");

  return (
    <section className="rounded-xl border border-line bg-card">
      <div className="flex items-center justify-between border-b border-line px-4 py-3">
        <div className="flex items-center gap-2">
          <Braces className="size-3.5 text-casio" />
          <h2 className="font-mono text-[10px] tracking-[0.18em] text-ink-soft">變數 · VARIABLES</h2>
        </div>
        <span className="font-mono text-[9px] text-ink-soft/60">STO / RCL</span>
      </div>

      <div className="grid grid-cols-5 gap-px bg-line/60">
        {ORDER.map((name) => {
          const value = text(vars[name]);
          const nonzero = value !== "0";
          return (
            <button
              key={name}
              type="button"
              onClick={() => {
                calc.press("rcl");
                calc.press("alpha");
                calc.press(ALPHA_KEY[name]);
              }}
              className="group bg-card px-1 py-2 text-center transition-colors hover:bg-paper-deep"
              title={`RCL ${name}`}
            >
              <span className="block font-mono text-[9px] text-ink-soft/70">{name}</span>
              <span className={`block truncate font-mono text-[10.5px] ${nonzero ? "text-ink" : "text-ink-soft/35"}`}>
                {value.length > 7 ? `${value.slice(0, 6)}…` : value}
              </span>
            </button>
          );
        })}
      </div>

      <div className="flex items-center justify-between border-t border-line px-4 py-2.5">
        <span className="font-mono text-[9px] tracking-[0.16em] text-ink-soft">ANS</span>
        <span className="font-mono text-[12px] text-ink">{text(calc.state.ans)}</span>
      </div>

      {used.length > 0 && (
        <p className="border-t border-line/60 px-4 py-2 text-[10px] leading-4 text-ink-soft">
          已使用：<span className="font-mono text-ink">{used.join(" · ")}</span>
        </p>
      )}
    </section>
  );
}
