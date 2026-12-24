import { History, RotateCcw, Trash2 } from "lucide-react";
import { useCalculator } from "@/contexts/CalculatorContext";
import { cn } from "@/lib/utils";

const MODE_LABEL: Record<string, string> = {
  COMP: "COMP",
  CMPLX: "CMPLX",
  SD: "SD",
  REG: "REG",
  BASE: "BASE",
  PROG: "PROG",
};

export function HistoryPanel() {
  const calc = useCalculator();
  const history = calc.state.history;

  return (
    <section className="rounded-xl border border-line bg-card">
      <div className="flex items-center justify-between border-b border-line px-4 py-3">
        <div className="flex items-center gap-2">
          <History className="size-3.5 text-casio" />
          <h2 className="font-mono text-[10px] tracking-[0.18em] text-ink-soft">計算紀錄 · HISTORY</h2>
        </div>
        {history.length > 0 && (
          <button
            type="button"
            onClick={() => calc.clearHistory()}
            className="flex items-center gap-1 rounded px-1.5 py-1 text-[10px] text-ink-soft transition-colors hover:bg-paper-deep hover:text-ink"
          >
            <Trash2 className="size-3" />
            清除
          </button>
        )}
      </div>

      {history.length === 0 ? (
        <div className="px-4 py-8 text-center">
          <p className="text-[12px] text-ink-soft">按 EXE 後，算式會自動記在這裡。</p>
          <p className="mt-1 font-mono text-[10px] text-ink-soft/60">例如 2÷2(2+2)：50FH II = 4、3650P II = 0.25</p>
        </div>
      ) : (
        <ul className="scroll-thin max-h-[290px] divide-y divide-line/60 overflow-y-auto">
          {history.slice(0, 12).map((entry, i) => (
            <li key={`${entry.at}-${i}`}>
              <button
                type="button"
                onClick={() => calc.setExpression(entry.expression)}
                className="group flex w-full items-start justify-between gap-3 px-4 py-2.5 text-left transition-colors hover:bg-paper-deep/60"
                title="點擊載回算式"
              >
                <div className="min-w-0">
                  <p className="truncate font-mono text-[11.5px] text-ink-soft">{entry.expression}</p>
                  <p className="mt-0.5 font-mono text-[13px] text-ink">= {entry.result}</p>
                </div>
                <div className="flex shrink-0 flex-col items-end gap-1">
                  <span className="rounded border border-line px-1 font-mono text-[8px] text-ink-soft">
                    {MODE_LABEL[entry.mode] ?? entry.mode}
                  </span>
                  <span className="font-mono text-[8px] text-ink-soft/50">
                    {new Date(entry.at).toLocaleTimeString("zh-HK", { hour: "2-digit", minute: "2-digit" })}
                  </span>
                </div>
                <RotateCcw className={cn("mt-1 size-3 shrink-0 text-ink-soft/0 transition-colors", "group-hover:text-casio")} />
              </button>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
