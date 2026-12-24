import { useMemo, useState } from "react";
import {
  Check,
  ChevronDown,
  ChevronUp,
  Copy,
  FileCode2,
  Play,
  Printer,
  Search,
  Sparkles,
} from "lucide-react";
import { toast } from "sonner";
import { useCalculator } from "@/contexts/CalculatorContext";
import { PROGRAM_CATEGORIES, PROGRAMS, type Program, type ProgramCategoryId } from "@shared/programs";
import type { ProgramSlot } from "@/engine/types";
import { MathTex } from "@/components/MathTex";
import { cn } from "@/lib/utils";

const SLOTS: ProgramSlot[] = ["P1", "P2", "P3", "P4"];

export function ProgLibraryTab({
  lang = "zh",
  selectedIds,
  onToggleSelect,
  onOpenInStudio,
  onExportSinglePdf,
}: {
  lang?: "zh" | "en";
  selectedIds: string[];
  onToggleSelect: (id: string) => void;
  onOpenInStudio: (slot: ProgramSlot, program: Program) => void;
  onExportSinglePdf: (program: Program) => void;
}) {
  const calc = useCalculator();
  const [category, setCategory] = useState<ProgramCategoryId | "all">("all");
  const [tagFilter, setTagFilter] = useState<string>("all");
  const [query, setQuery] = useState("");
  const [targetSlot, setTargetSlot] = useState<ProgramSlot>("P1");
  const [expandedId, setExpandedId] = useState<string | null>("dse-four-centres");

  const bytesMap = useMemo(() => {
    const map = new Map<string, number>();
    for (const p of PROGRAMS) {
      try {
        map.set(p.id, calc.prepareProgram(p.code, p.runMode, "fx-50FHII").bytes);
      } catch {
        map.set(p.id, p.code.length);
      }
    }
    return map;
  }, [calc]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return PROGRAMS.filter((p) => {
      if (category !== "all" && p.category !== category) return false;
      if (tagFilter !== "all" && !p.tags.includes(tagFilter) && p.runMode !== tagFilter) return false;
      if (!q) return true;
      return (
        p.nameZh.toLowerCase().includes(q) ||
        p.nameEn.toLowerCase().includes(q) ||
        p.summary.toLowerCase().includes(q) ||
        p.tags.some((t) => t.toLowerCase().includes(q))
      );
    });
  }, [category, tagFilter, query]);

  const loadAndRun = (p: Program, runNow: boolean) => {
    if (!p.models.includes(calc.state.model)) {
      toast.info(`此程式需 9 變數，已自動切換至 fx-50FH II`);
      calc.setModel("fx-50FHII");
    }
    const res = calc.saveProgram(targetSlot, p.code, p.runMode, p.nameZh, true);
    if (!res.ok) {
      toast.error(lang === "zh" ? "裝載失敗" : "Load failed", {
        description: `${res.error}（可到編輯室開啟「解除 680B 限制」）`,
      });
      return;
    }
    if (runNow) {
      calc.runProgram(targetSlot);
      toast.success(`已裝載至 ${targetSlot} 並啟動執行！`, {
        description: `請在左側計數機依序輸入並按 EXE`,
      });
    } else {
      toast.success(`已裝載「${p.nameZh}」至 ${targetSlot}`);
    }
  };

  return (
    <div className="space-y-3">
      {/* Search + Slot Target Bar */}
      <div className="flex flex-wrap items-center gap-2">
        <div className="relative min-w-[180px] flex-1">
          <Search className="pointer-events-none absolute left-2.5 top-1/2 size-3.5 -translate-y-1/2 text-ink-soft" />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={lang === "zh" ? "搜尋 31 款 DSE / M2 程式（如：四心、三合一、圓、矩陣…）" : "Search 31 verified DSE/M2 programs..."}
            className="w-full rounded-lg border border-line bg-paper py-1.5 pl-8 pr-3 text-[11.5px] text-ink outline-none focus:border-casio"
          />
        </div>

        <div className="flex items-center gap-1 rounded-lg border border-line bg-paper p-0.5">
          <span className="px-1.5 text-[10px] font-medium text-ink-soft">
            {lang === "zh" ? "目標槽位" : "Slot"}
          </span>
          {SLOTS.map((s) => (
            <button
              key={s}
              type="button"
              onClick={() => setTargetSlot(s)}
              className={cn(
                "rounded-md px-2 py-1 font-mono text-[10px] font-bold transition-colors",
                targetSlot === s ? "bg-casio text-white" : "text-ink-soft hover:text-ink"
              )}
            >
              {s}
            </button>
          ))}
        </div>
      </div>

      {/* Category Filter Pills */}
      <div className="flex flex-wrap gap-1.5">
        <button
          type="button"
          onClick={() => setCategory("all")}
          className={cn(
            "rounded-full border px-2.5 py-1 text-[10.5px] font-semibold transition-colors",
            category === "all"
              ? "border-ink bg-ink text-paper"
              : "border-line bg-card text-ink-soft hover:border-ink/40 hover:text-ink"
          )}
        >
          {lang === "zh" ? `全部 (${PROGRAMS.length})` : `All (${PROGRAMS.length})`}
        </button>
        {PROGRAM_CATEGORIES.map((cat) => {
          const count = PROGRAMS.filter((p) => p.category === cat.id).length;
          const active = category === cat.id;
          return (
            <button
              key={cat.id}
              type="button"
              onClick={() => setCategory(cat.id)}
              className={cn(
                "flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[10.5px] font-medium transition-colors",
                active
                  ? "border-transparent text-white shadow-xs"
                  : "border-line bg-card text-ink-soft hover:border-ink/40 hover:text-ink"
              )}
              style={active ? { background: cat.accent } : undefined}
            >
              <span
                className="size-1.5 rounded-full"
                style={{ background: active ? "#fff" : cat.accent }}
              />
              {lang === "zh" ? cat.label : cat.labelEn}
              <span className="font-mono text-[9.5px] opacity-75">{count}</span>
            </button>
          );
        })}
      </div>

      {/* Quick Tag Filter Row */}
      <div className="flex flex-wrap items-center gap-1.5 text-[10px]">
        <Sparkles className="size-3 text-casio" />
        {[
          { id: "all", label: lang === "zh" ? "全部標籤" : "All Tags" },
          { id: "整合神式", label: "整合神式" },
          { id: "名師神技", label: "名師神技" },
          { id: "WebCal 經典", label: "WebCal 經典" },
          { id: "M0 必修", label: "M0 必修" },
          { id: "M2 延伸", label: "M2 延伸" },
          { id: "CMPLX", label: "CMPLX 複數" },
        ].map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setTagFilter(t.id)}
            className={cn(
              "rounded-md border px-2 py-0.5 font-medium transition-colors",
              tagFilter === t.id
                ? "border-casio bg-casio/12 text-casio-deep"
                : "border-line bg-paper text-ink-soft hover:text-ink"
            )}
          >
            {t.label}
          </button>
        ))}
        <span className="ml-auto font-mono text-[10px] text-ink-soft">
          {filtered.length} / {PROGRAMS.length}
        </span>
      </div>

      {/* Program Cards List */}
      <div className="space-y-2.5">
        {filtered.map((p) => {
          const cat = PROGRAM_CATEGORIES.find((c) => c.id === p.category)!;
          const bytes = bytesMap.get(p.id) ?? 0;
          const expanded = expandedId === p.id;
          const isSelected = selectedIds.includes(p.id);

          return (
            <article
              key={p.id}
              className="overflow-hidden rounded-xl border border-line bg-card transition-shadow hover:shadow-xs"
              style={{ borderLeftWidth: "3.5px", borderLeftColor: cat.accent }}
            >
              <div className="p-3">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => onToggleSelect(p.id)}
                        title={lang === "zh" ? "勾選加入自選 PDF 手冊" : "Select for custom PDF"}
                        className={cn(
                          "grid size-4 shrink-0 place-items-center rounded border transition-colors",
                          isSelected
                            ? "border-casio bg-casio text-white"
                            : "border-line bg-paper text-transparent hover:border-casio"
                        )}
                      >
                        <Check className="size-3" />
                      </button>
                      <h3 className="text-[12.5px] font-bold text-ink leading-snug">
                        {lang === "zh" ? p.nameZh : p.nameEn}
                      </h3>
                      <span
                        className={cn(
                          "rounded px-1.5 py-0.5 font-mono text-[9px] font-bold",
                          p.runMode === "CMPLX"
                            ? "bg-pink-100 text-pink-800"
                            : "bg-sky-100 text-sky-800"
                        )}
                      >
                        {p.runMode}
                      </span>
                      <span className="rounded bg-ink px-1.5 py-0.5 font-mono text-[9px] font-semibold text-paper">
                        {bytes} B
                      </span>
                      {p.tags.map((t) => (
                        <span
                          key={t}
                          className="rounded border border-line bg-paper px-1.5 py-0.5 text-[9px] font-medium text-ink-soft"
                        >
                          {t}
                        </span>
                      ))}
                    </div>
                    <p className="mt-1 text-[11px] leading-relaxed text-ink-soft">{p.summary}</p>
                  </div>
                </div>

                {/* KaTeX Formula Strip */}
                <div className="mt-2 overflow-x-auto rounded-lg border border-line/70 bg-paper px-2.5 py-1.5 text-[11.5px]">
                  <MathTex tex={p.formulaLatex} />
                </div>

                {/* Worked DSE Example Strip */}
                <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 rounded-lg bg-amber-50/80 px-2.5 py-1.5 font-mono text-[10px] text-amber-950 border border-amber-200/70">
                  <span>
                    <strong className="text-amber-800">例題輸入：</strong>
                    {p.example.input}
                  </span>
                  <span>
                    <strong className="text-casio-deep">輸出：</strong>
                    {p.example.output}
                  </span>
                </div>

                {/* Action Buttons */}
                <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => loadAndRun(p, true)}
                    className="flex items-center gap-1 rounded-lg bg-casio px-2.5 py-1.5 text-[11px] font-bold text-white transition-opacity hover:opacity-90"
                  >
                    <Play className="size-3" />
                    {lang === "zh" ? `裝載 ${targetSlot} 並運行` : `Run in ${targetSlot}`}
                  </button>
                  <button
                    type="button"
                    onClick={() => onOpenInStudio(targetSlot, p)}
                    className="flex items-center gap-1 rounded-lg border border-line bg-paper px-2.5 py-1.5 text-[11px] font-medium text-ink hover:border-ink/40"
                  >
                    <FileCode2 className="size-3" />
                    {lang === "zh" ? "載入編輯室" : "Edit"}
                  </button>
                  <button
                    type="button"
                    onClick={() => onExportSinglePdf(p)}
                    className="flex items-center gap-1 rounded-lg border border-line bg-paper px-2 py-1.5 text-[11px] text-ink-soft hover:border-casio hover:text-casio-deep"
                    title="單一程式精裝 A4 PDF 卡"
                  >
                    <Printer className="size-3" /> PDF
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      navigator.clipboard?.writeText(p.code.replace(/\n/g, ":"));
                      toast.success("已複製單行真機程式碼");
                    }}
                    className="flex items-center gap-1 rounded-lg border border-line bg-paper px-2 py-1.5 text-[11px] text-ink-soft hover:text-ink"
                  >
                    <Copy className="size-3" /> {lang === "zh" ? "複製" : "Copy"}
                  </button>
                  <button
                    type="button"
                    onClick={() => setExpandedId(expanded ? null : p.id)}
                    className="ml-auto flex items-center gap-1 rounded-lg px-2 py-1 text-[10.5px] font-medium text-ink-soft hover:bg-paper hover:text-ink"
                  >
                    {expanded ? (
                      <>
                        {lang === "zh" ? "收起程式碼" : "Hide code"} <ChevronUp className="size-3.5" />
                      </>
                    ) : (
                      <>
                        {lang === "zh" ? "程式碼與按鍵教學" : "Code & Guide"} <ChevronDown className="size-3.5" />
                      </>
                    )}
                  </button>
                </div>
              </div>

              {/* Expanded Code & Keystroke Guide */}
              {expanded && (
                <div className="space-y-2.5 border-t border-line bg-paper/70 p-3 text-[11px]">
                  <div className="overflow-hidden rounded-lg bg-[#1a1f27] text-[#edf2f7]">
                    <div className="flex items-center justify-between border-b border-white/10 bg-[#12161c] px-3 py-1 font-mono text-[9px] text-slate-400">
                      <span>CASIO PROG SOURCE · {p.models.join(" / ")}</span>
                      <span>{p.source?.label ?? "DualCalc Verified"}</span>
                    </div>
                    <pre className="overflow-x-auto p-2.5 font-mono text-[11.5px] leading-relaxed">
                      {p.code}
                    </pre>
                  </div>

                  <div className="grid gap-2 sm:grid-cols-2">
                    <div className="rounded-lg border border-line bg-card p-2.5">
                      <p className="font-mono text-[9px] font-bold tracking-wider text-ink-soft">輸入 INPUTS</p>
                      <ul className="mt-1 list-disc space-y-0.5 pl-4 text-[10.5px] text-ink">
                        {p.inputs.map((x, idx) => (
                          <li key={idx}>{x}</li>
                        ))}
                      </ul>
                    </div>
                    <div className="rounded-lg border border-line bg-card p-2.5">
                      <p className="font-mono text-[9px] font-bold tracking-wider text-ink-soft">輸出 OUTPUTS</p>
                      <ul className="mt-1 list-disc space-y-0.5 pl-4 text-[10.5px] text-ink">
                        {p.outputs.map((x, idx) => (
                          <li key={idx}>{x}</li>
                        ))}
                      </ul>
                    </div>
                  </div>

                  <div className="rounded-lg border border-line bg-card p-2.5">
                    <p className="font-mono text-[9px] font-bold tracking-wider text-casio-deep">
                      按鍵輸入要訣 KEYSTROKE GUIDE
                    </p>
                    <ul className="mt-1 list-disc space-y-0.5 pl-4 text-[10.5px] text-ink">
                      {p.keystrokeGuide.map((g, idx) => (
                        <li key={idx}>{g}</li>
                      ))}
                    </ul>
                  </div>
                </div>
              )}
            </article>
          );
        })}

        {filtered.length === 0 && (
          <div className="rounded-xl border border-dashed border-line bg-card p-8 text-center text-[12px] text-ink-soft">
            找不到符合條件的程式，請調整搜尋關鍵字或分類。
          </div>
        )}
      </div>
    </div>
  );
}
