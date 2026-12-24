import type { ReactNode } from "react";
import { useLanguage } from "@/contexts/LanguageContext";
import { useDseData, getDseYears } from "@/contexts/DseDataContext";
import { useMemo } from "react";

interface StudioShellProps {
  /** Fixed top controls inside the left master column */
  masterHeader: ReactNode;
  /** Vertically scrollable list inside the left master column */
  masterBody: ReactNode;
  /** Independently scrollable right detail column */
  detail: ReactNode;
  /** Optional accent color for top border indicator */
  accent?: "sky" | "amber" | "violet" | "teal" | "rose";
}

export function StudioShell({
  masterHeader,
  masterBody,
  detail,
}: StudioShellProps) {
  const { lang } = useLanguage();
  const { data, status } = useDseData();
  const years = useMemo(
    () =>
      Array.from(
        new Set([
          ...getDseYears(data, "paper1"),
          ...getDseYears(data, "paper2"),
          ...getDseYears(data, "m2"),
        ])
      ).sort(),
    [data]
  );

  return (
    <div className="flex-1 min-h-0 flex flex-col md:flex-row md:overflow-hidden bg-slate-50">
      {/* Left Master Column (~36-38% on iPad/Desktop, independent vertical scroll) */}
      <aside className="w-full md:w-[38%] lg:w-[37%] xl:w-[36%] md:h-full flex flex-col min-h-0 bg-white border-b md:border-b-0 md:border-r border-slate-200/90 shadow-[1px_0_0_rgba(15,23,42,0.03)]">
        <div className="shrink-0 border-b border-slate-200/80 bg-white px-3.5 py-2.5">
          {masterHeader}
        </div>
        <div className="flex-1 min-h-0 md:overflow-y-auto studio-scroll">
          {masterBody}
        </div>
      </aside>

      {/* Right Detail Column (~62-64% on iPad/Desktop, independent vertical scroll with 56px bottom clearance) */}
      <section className="flex-1 min-h-0 md:h-full md:overflow-y-auto studio-scroll bg-slate-50/70">
        <div className="p-3.5 md:p-5 pb-16 md:pb-[56px] max-w-5xl mx-auto space-y-4">
          {detail}

          <footer className="pt-2 border-t border-slate-200/70 flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-400">
            <span>
              {lang === "zh"
                ? `數據來源：HKEAA 考評局歷屆試題報告 (${years[0] || "2012"}–${years[years.length - 1] || "2026"})`
                : `Source: HKEAA Examination Reports (${years[0] || "2012"}–${years[years.length - 1] || "2026"})`}
            </span>
            {status === "live" && (
              <span className="inline-flex items-center gap-1 text-emerald-600/80 font-medium">
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                {lang === "zh" ? "實時同步" : "Live"}
              </span>
            )}
          </footer>
        </div>
      </section>
    </div>
  );
}

interface CompactYearPillsProps {
  years: string[];
  selected: string;
  onChange: (year: string) => void;
  accent?: "sky" | "amber" | "violet" | "teal";
}

export function CompactYearPills({
  years,
  selected,
  onChange,
  accent = "sky",
}: CompactYearPillsProps) {
  const activeClass =
    accent === "violet"
      ? "bg-violet-600 text-white shadow-sm shadow-violet-600/20"
      : accent === "amber"
      ? "bg-amber-600 text-white shadow-sm shadow-amber-600/20"
      : accent === "teal"
      ? "bg-teal-600 text-white shadow-sm shadow-teal-600/20"
      : "bg-sky-600 text-white shadow-sm shadow-sky-600/20";

  return (
    <div className="flex items-center gap-1 overflow-x-auto no-scrollbar pb-0.5">
      {years
        .slice()
        .reverse()
        .map(year => (
          <button
            key={year}
            type="button"
            onClick={() => onChange(year)}
            className={`shrink-0 px-2.5 py-1 rounded-md text-xs font-mono font-semibold transition-all duration-150 ${
              selected === year
                ? activeClass
                : "bg-slate-100 text-slate-600 hover:bg-slate-200/80 hover:text-slate-900"
            }`}
          >
            {year}
          </button>
        ))}
    </div>
  );
}

export function getDifficultyMeta(pct: number, lang: "zh" | "en") {
  if (pct < 30) {
    return {
      label: lang === "zh" ? "極難" : "Very Hard",
      badgeClass: "bg-rose-50 text-rose-700 border-rose-200",
      barColor: "#ef4444",
      textClass: "text-rose-600",
    };
  }
  if (pct < 50) {
    return {
      label: lang === "zh" ? "困難" : "Hard",
      badgeClass: "bg-amber-50 text-amber-700 border-amber-200",
      barColor: "#f59e0b",
      textClass: "text-amber-600",
    };
  }
  if (pct < 70) {
    return {
      label: lang === "zh" ? "中等" : "Medium",
      badgeClass: "bg-sky-50 text-sky-700 border-sky-200",
      barColor: "#0284c7",
      textClass: "text-sky-600",
    };
  }
  return {
    label: lang === "zh" ? "容易" : "Easy",
    badgeClass: "bg-emerald-50 text-emerald-700 border-emerald-200",
    barColor: "#10b981",
    textClass: "text-emerald-600",
  };
}
