import { useMemo, useState } from "react";
import { ArrowRightLeft, Atom, BarChart3, Braces, Calculator as CalcIcon, Play, Search, Sigma, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { useCalculator, formatScalar } from "@/contexts/CalculatorContext";
import { FORMULAS } from "@/data/formulas";
import { CONSTANTS } from "@/data/constants";
import { CONVERSIONS } from "@/data/conversions";
import { formattedNumberText, formatReal, D } from "@/engine/numeric";
import { real, type Scalar } from "@/engine/types";
import { MathTex } from "@/components/MathTex";
import { cn } from "@/lib/utils";

const VAR_ORDER = ["A", "B", "C", "D", "E", "F", "X", "Y", "M"] as const;
const VAR_KEY: Record<string, string> = {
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

function fmtVar(value: Scalar, calc: ReturnType<typeof useCalculator>): string {
  return formattedNumberText(formatScalar(value, calc.state.display, calc.state.model));
}

export function FormulasMemoryTab({ lang = "zh" }: { lang?: "zh" | "en" }) {
  const calc = useCalculator();
  const [subTab, setSubTab] = useState<"fmla" | "const" | "conv">("fmla");
  const [search, setSearch] = useState("");
  const [statInput, setStatInput] = useState("");

  const is3650 = calc.state.model === "fx-3650PII";
  const stats = calc.computeStats();

  const filteredFormulas = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return FORMULAS;
    return FORMULAS.filter(
      (f) =>
        f.nameZh.toLowerCase().includes(q) ||
        f.nameEn.toLowerCase().includes(q) ||
        f.category.toLowerCase().includes(q) ||
        String(f.id).includes(q)
    );
  }, [search]);

  const filteredConstants = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return CONSTANTS;
    return CONSTANTS.filter(
      (c) =>
        c.nameZh.toLowerCase().includes(q) ||
        c.nameEn.toLowerCase().includes(q) ||
        c.symbol.toLowerCase().includes(q)
    );
  }, [search]);

  const filteredConvs = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return CONVERSIONS;
    return CONVERSIONS.filter(
      (c) =>
        c.nameZh.toLowerCase().includes(q) ||
        c.nameEn.toLowerCase().includes(q) ||
        c.label.toLowerCase().includes(q)
    );
  }, [search]);

  const launchFormula = (id: number) => {
    if (is3650) {
      toast.info("fx-50FH II 專享 23 條內置公式，已為你切換至 fx-50FH II");
      calc.setModel("fx-50FHII");
    }
    if (calc.state.mode !== "COMP") calc.setMode("COMP");
    calc.press("fmla");
    const index = FORMULAS.findIndex((f) => f.id === id);
    if (index >= 0) calc.selectMenu(index);
  };

  return (
    <div className="space-y-3">
      {/* Memory Registers Grid */}
      <section className="rounded-xl border border-line bg-card p-3">
        <div className="mb-2 flex items-center justify-between">
          <div className="flex items-center gap-1.5">
            <Braces className="size-3.5 text-casio" />
            <h2 className="text-[12px] font-bold text-ink">
              {lang === "zh" ? "變數寄存器 (STO / RCL)" : "Memory Registers (STO / RCL)"}
            </h2>
          </div>
          <div className="flex items-center gap-2">
            <span className="font-mono text-[10.5px] text-ink-soft">
              Ans = <strong className="text-ink">{fmtVar(calc.state.ans, calc)}</strong>
            </span>
            <button
              type="button"
              onClick={() => {
                VAR_ORDER.forEach((v) => calc.setVariable(v, real(0)));
                toast.info("已清空 A–F / X / Y / M 變數");
              }}
              className="flex items-center gap-1 rounded border border-line bg-paper px-1.5 py-0.5 text-[10px] text-ink-soft hover:text-red-600"
            >
              <Trash2 className="size-2.5" /> 清空
            </button>
          </div>
        </div>

        <div className="grid grid-cols-5 gap-1.5 sm:grid-cols-9">
          {VAR_ORDER.map((v) => {
            const disabled = is3650 && (v === "E" || v === "F");
            const val = fmtVar(calc.state.variables[v], calc);
            const active = val !== "0";
            return (
              <button
                key={v}
                type="button"
                disabled={disabled}
                onClick={() => {
                  calc.press("rcl");
                  calc.press(VAR_KEY[v]);
                }}
                title={disabled ? "fx-3650P II 不設此寄存器" : `點按 RCL ${v}`}
                className={cn(
                  "rounded-lg border px-1.5 py-1.5 text-center transition-colors",
                  disabled
                    ? "border-dashed border-line/60 bg-paper/40 opacity-40"
                    : active
                      ? "border-casio/40 bg-casio/8 hover:border-casio"
                      : "border-line bg-paper hover:border-ink/40"
                )}
              >
                <span className="block font-mono text-[9.5px] font-bold text-casio-deep">{v}</span>
                <span className="block truncate font-mono text-[10.5px] text-ink">{val}</span>
              </button>
            );
          })}
        </div>
      </section>

      {/* Live SD / REG Stats Quick Bar */}
      {(calc.state.mode === "SD" || calc.state.mode === "REG" || calc.state.statsData.length > 0) && (
        <section className="rounded-xl border border-blue-200 bg-blue-50/60 p-3">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 text-[11.5px] font-bold text-blue-950">
              <BarChart3 className="size-3.5 text-blue-600" />
              {calc.state.mode} {lang === "zh" ? "統計數據表" : "Stats Table"} ({calc.state.statsData.length}{" "}
              {lang === "zh" ? "列" : "rows"})
            </div>
            <div className="flex items-center gap-1">
              <input
                type="text"
                value={statInput}
                onChange={(e) => setStatInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && statInput.trim()) {
                    if (calc.state.mode !== "SD" && calc.state.mode !== "REG") calc.setMode("SD");
                    calc.setExpression(statInput.trim());
                    calc.press("mplus");
                    setStatInput("");
                  }
                }}
                placeholder={calc.state.mode === "REG" ? "x,y 或 x,y;f" : "x 或 x;頻數"}
                className="w-28 rounded border border-blue-300 bg-white px-2 py-0.5 font-mono text-[10.5px]"
              />
              <button
                type="button"
                onClick={() => {
                  if (!statInput.trim()) return;
                  if (calc.state.mode !== "SD" && calc.state.mode !== "REG") calc.setMode("SD");
                  calc.setExpression(statInput.trim());
                  calc.press("mplus");
                  setStatInput("");
                }}
                className="rounded bg-blue-600 px-2 py-0.5 font-mono text-[10px] font-bold text-white"
              >
                +DT
              </button>
            </div>
          </div>
          {stats && (
            <div className="mt-2 grid grid-cols-3 gap-1.5 font-mono text-[10px] sm:grid-cols-6">
              {[
                ["n", String(stats.n)],
                ["Σx", formattedNumberText(formatReal(stats.sumX))],
                ["x̄", formattedNumberText(formatReal(stats.meanX))],
                ["xσn", formattedNumberText(formatReal(stats.sigmaX))],
                ["xσn-1", stats.sx.isFinite() ? formattedNumberText(formatReal(stats.sx)) : "—"],
                ["r", stats.r ? formattedNumberText(formatReal(stats.r)) : "—"],
              ].map(([k, v]) => (
                <div key={k} className="rounded border border-blue-200/80 bg-white px-2 py-1">
                  <span className="block text-[8.5px] text-blue-700">{k}</span>
                  <strong className="block truncate text-ink">{v}</strong>
                </div>
              ))}
            </div>
          )}
        </section>
      )}

      {/* fx-3650P II Calculus Quick Insert */}
      {is3650 && (
        <section className="rounded-xl border border-line bg-card p-3">
          <div className="flex items-center justify-between gap-2">
            <span className="flex items-center gap-1.5 text-[11.5px] font-bold text-ink">
              <Sigma className="size-3.5 text-casio" /> fx-3650P II 內置微積分快捷鍵
            </span>
            <div className="flex gap-1.5">
              <button
                type="button"
                onClick={() => {
                  calc.setExpression("∫(X²,0,3)");
                  calc.press("exe");
                }}
                className="rounded-md bg-ink px-2.5 py-1 font-mono text-[10.5px] text-paper hover:opacity-90"
              >
                試算 ∫(X²,0,3)
              </button>
              <button
                type="button"
                onClick={() => {
                  calc.setExpression("d/dx(X³,2)");
                  calc.press("exe");
                }}
                className="rounded-md border border-line bg-paper px-2.5 py-1 font-mono text-[10.5px] text-ink hover:border-casio"
              >
                試算 d/dx(X³,2)
              </button>
            </div>
          </div>
        </section>
      )}

      {/* Sub-tabs: 23 FMLA / 40 CONST / 20 CONV */}
      <div className="flex flex-wrap items-center gap-2">
        <div className="flex gap-1 rounded-lg border border-line bg-paper p-0.5">
          {[
            { id: "fmla" as const, zh: "23 內置公式 (FMLA)", en: "23 Formulas", icon: CalcIcon },
            { id: "const" as const, zh: "40 科學常數 (CONST)", en: "40 Constants", icon: Atom },
            { id: "conv" as const, zh: "20 單位換算 (CONV)", en: "20 Conversions", icon: ArrowRightLeft },
          ].map((t) => {
            const Icon = t.icon;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => setSubTab(t.id)}
                className={cn(
                  "flex items-center gap-1 rounded-md px-2.5 py-1 text-[10.5px] font-semibold transition-colors",
                  subTab === t.id ? "bg-ink text-paper" : "text-ink-soft hover:text-ink"
                )}
              >
                <Icon className="size-3" />
                {lang === "zh" ? t.zh : t.en}
              </button>
            );
          })}
        </div>
        <div className="relative min-w-[140px] flex-1">
          <Search className="pointer-events-none absolute left-2 top-1/2 size-3 -translate-y-1/2 text-ink-soft" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={lang === "zh" ? "篩選…" : "Filter..."}
            className="w-full rounded-lg border border-line bg-paper py-1 pl-6 pr-2 text-[11px] text-ink outline-none focus:border-casio"
          />
        </div>
      </div>

      {/* Sub-tab content */}
      {subTab === "fmla" && (
        <div className="grid gap-2 sm:grid-cols-2">
          {filteredFormulas.map((f) => (
            <div
              key={f.id}
              className="flex flex-col justify-between rounded-xl border border-line bg-card p-2.5 transition-colors hover:border-casio/50"
            >
              <div>
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono text-[10px] font-bold text-casio-deep">
                    FMLA {String(f.id).padStart(2, "0")} · {f.category}
                  </span>
                  <button
                    type="button"
                    onClick={() => launchFormula(f.id)}
                    className="flex items-center gap-1 rounded-md bg-casio px-2 py-0.5 text-[10px] font-bold text-white hover:opacity-90"
                  >
                    <Play className="size-2.5" /> {lang === "zh" ? "啟動" : "Run"}
                  </button>
                </div>
                <p className="mt-1 text-[12px] font-bold text-ink">{lang === "zh" ? f.nameZh : f.nameEn}</p>
                <div className="mt-1.5 overflow-x-auto rounded border border-line/70 bg-paper px-2 py-1 text-[11px]">
                  <MathTex tex={f.latex} />
                </div>
              </div>
              {f.note && <p className="mt-1.5 text-[9.5px] text-ink-soft">{f.note}</p>}
            </div>
          ))}
        </div>
      )}

      {subTab === "const" && (
        <div className="grid gap-1.5 sm:grid-cols-2">
          {filteredConstants.map((c) => (
            <button
              key={c.id}
              type="button"
              onClick={() => {
                if (is3650) calc.setModel("fx-50FHII");
                calc.insertToken({ type: "const", id: `const.${c.id}`, text: c.symbol, value: D(c.value) });
                calc.emit();
                toast.success(`已插入常數 ${c.symbol} (${c.nameZh})`);
              }}
              className="flex items-center justify-between gap-2 rounded-lg border border-line bg-card px-2.5 py-2 text-left transition-colors hover:border-casio"
            >
              <div className="min-w-0">
                <span className="font-mono text-[11px] font-bold text-casio-deep">
                  {String(c.id).padStart(2, "0")} {c.symbol}
                </span>
                <span className="ml-1.5 text-[11px] font-medium text-ink">
                  {lang === "zh" ? c.nameZh : c.nameEn}
                </span>
              </div>
              <span className="shrink-0 font-mono text-[10px] text-ink-soft">
                {c.value} {c.unit}
              </span>
            </button>
          ))}
        </div>
      )}

      {subTab === "conv" && (
        <div className="grid gap-1.5 sm:grid-cols-2">
          {filteredConvs.map((conv) => (
            <button
              key={conv.id}
              type="button"
              onClick={() => {
                if (is3650) calc.setModel("fx-50FHII");
                calc.press("shift");
                calc.press("8");
                const idx = calc.state.menu?.items.findIndex((i) => i.action === `conv:${conv.id}`) ?? -1;
                if (idx >= 0) calc.selectMenu(idx);
                toast.success(`已換算 ${conv.label}`);
              }}
              className="flex items-center justify-between gap-2 rounded-lg border border-line bg-card px-2.5 py-2 text-left transition-colors hover:border-casio"
            >
              <div>
                <span className="font-mono text-[11px] font-bold text-casio-deep">{conv.label}</span>
                <span className="ml-1.5 text-[11px] font-medium text-ink">
                  {lang === "zh" ? conv.nameZh : conv.nameEn}
                </span>
              </div>
              <span className="font-mono text-[10px] text-ink-soft">{conv.formula}</span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
