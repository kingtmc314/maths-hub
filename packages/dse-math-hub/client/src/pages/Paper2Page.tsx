import { useLanguage } from "@/contexts/LanguageContext";
import { useParams } from "wouter";
import { useEffect, useMemo, useState } from "react";
import {
  Search,
  CheckCircle2,
  AlertTriangle,
  BarChart3,
  BookOpen,
  ChevronLeft,
  ChevronRight,
  Sparkles,
  Table2,
  PieChart,
} from "lucide-react";
import {
  BarChart,
  Bar,
  Cell,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ReferenceLine,
  ResponsiveContainer,
  Legend,
} from "recharts";
import { useDseData, useDseYear } from "@/contexts/DseDataContext";
import solutionsData from "@/data/solutions.json";
import { getTopicDisplayName } from "@/data/topicTranslations";
import TopicBadge from "@/components/TopicBadge";
import PerformanceBar from "@/components/PerformanceBar";
import { SolutionBlock } from "@/components/LatexRenderer";
import { StudioShell, CompactYearPills, getDifficultyMeta } from "@/components/StudioShell";

interface Paper2Question {
  q: number;
  ans: string;
  A: number;
  B: number;
  C: number;
  D: number;
}

interface SolutionEntry {
  answer?: string;
  pct?: number | null;
  solution_text?: string;
  latex?: string[];
  solution_images?: string[];
  generated?: boolean;
}

type SubMode = "detail" | "table" | "dist";
type SectionFilter = "all" | "secA" | "secB";

const OPTIONS: Array<"A" | "B" | "C" | "D"> = ["A", "B", "C", "D"];

const OPTION_BADGE: Record<string, string> = {
  A: "bg-rose-100 text-rose-700 border-rose-200",
  B: "bg-sky-100 text-sky-700 border-sky-200",
  C: "bg-emerald-100 text-emerald-700 border-emerald-200",
  D: "bg-amber-100 text-amber-700 border-amber-200",
};

export default function Paper2Page({ initialMode = "detail" }: { initialMode?: SubMode; params?: Record<string, string | undefined> } = {}) {
  const { data: dseData } = useDseData();
  const { lang } = useLanguage();
  const params = useParams<{ year?: string }>();
  const { years, selectedYear, setSelectedYear } = useDseYear("paper2", params.year);

  const [subMode, setSubMode] = useState<SubMode>(initialMode);
  const [sectionFilter, setSectionFilter] = useState<SectionFilter>("all");
  const [onlyWithSol, setOnlyWithSol] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedQNum, setSelectedQNum] = useState<number>(1);
  const [highlightAns, setHighlightAns] = useState<string | null>(null);
  const [distSection, setDistSection] = useState<SectionFilter>("all");

  useEffect(() => {
    setSubMode(initialMode);
  }, [initialMode]);

  const yearData = useMemo<Paper2Question[]>(() => {
    return dseData.paper2[selectedYear] || [];
  }, [selectedYear, dseData]);

  const topicMap = useMemo<Record<string, string>>(() => {
    return dseData.paper2_topics[selectedYear] || {};
  }, [selectedYear, dseData]);

  const yearSolutions = useMemo<Record<string, SolutionEntry>>(() => {
    return (solutionsData as Record<string, Record<string, SolutionEntry>>)[selectedYear] || {};
  }, [selectedYear]);

  const hasSolutionFor = (qNum: number): boolean => {
    const sol = yearSolutions[String(qNum)];
    return Boolean(
      sol &&
        ((sol.latex && sol.latex.length > 0) ||
          (sol.solution_text && sol.solution_text.trim().length > 0) ||
          (sol.solution_images && sol.solution_images.length > 0))
    );
  };

  const getCorrectRate = (q: Paper2Question): number => {
    const val = q[q.ans as "A" | "B" | "C" | "D"];
    return typeof val === "number" && Number.isFinite(val) ? val : 0;
  };

  // Year summary metrics
  const yearSummary = useMemo(() => {
    if (!yearData.length) return { avg: 0, secAAvg: 0, secBAvg: 0, solCount: 0 };
    const avg = yearData.reduce((s, q) => s + getCorrectRate(q), 0) / yearData.length;
    const secA = yearData.filter(q => q.q <= 30);
    const secB = yearData.filter(q => q.q > 30);
    const secAAvg = secA.length ? secA.reduce((s, q) => s + getCorrectRate(q), 0) / secA.length : 0;
    const secBAvg = secB.length ? secB.reduce((s, q) => s + getCorrectRate(q), 0) / secB.length : 0;
    const solCount = yearData.filter(q => hasSolutionFor(q.q)).length;
    return { avg, secAAvg, secBAvg, solCount };
  }, [yearData, yearSolutions]);

  const filteredQuestions = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();
    return yearData.filter(q => {
      if (sectionFilter === "secA" && q.q > 30) return false;
      if (sectionFilter === "secB" && q.q <= 30) return false;
      if (onlyWithSol && !hasSolutionFor(q.q)) return false;
      if (!query) return true;
      if (`q${q.q}` === query || String(q.q) === query || `q${q.q}`.includes(query)) return true;
      if (q.ans.toLowerCase() === query) return true;
      const topic = topicMap[String(q.q)] || "";
      return (
        topic.toLowerCase().includes(query) ||
        getTopicDisplayName(topic, "zh").toLowerCase().includes(query)
      );
    });
  }, [yearData, sectionFilter, onlyWithSol, searchQuery, topicMap, yearSolutions]);

  useEffect(() => {
    if (!yearData.length) return;
    if (!yearData.some(q => q.q === selectedQNum)) {
      setSelectedQNum(yearData[0].q);
    }
  }, [yearData, selectedQNum]);

  const selectedQ = useMemo(() => {
    return yearData.find(q => q.q === selectedQNum) || yearData[0] || null;
  }, [yearData, selectedQNum]);

  const selectedIndex = useMemo(
    () => (selectedQ ? yearData.findIndex(q => q.q === selectedQ.q) : -1),
    [yearData, selectedQ]
  );

  const selectedSolution = selectedQ ? yearSolutions[String(selectedQ.q)] : undefined;
  const selectedHasSol = selectedQ ? hasSolutionFor(selectedQ.q) : false;
  const selectedTopic = selectedQ ? topicMap[String(selectedQ.q)] || null : null;
  const selectedCorrectRate = selectedQ ? getCorrectRate(selectedQ) : 0;

  // Find biggest distractor trap
  const topDistractor = useMemo(() => {
    if (!selectedQ) return null;
    const wrongs = OPTIONS.filter(opt => opt !== selectedQ.ans)
      .map(opt => ({ opt, pct: selectedQ[opt] }))
      .sort((a, b) => b.pct - a.pct);
    return wrongs[0] || null;
  }, [selectedQ]);

  const optionChartData = useMemo(() => {
    if (!selectedQ) return [];
    return OPTIONS.map(opt => ({
      option: opt,
      pct: selectedQ[opt],
      isCorrect: opt === selectedQ.ans,
      isTrap: opt === topDistractor?.opt && selectedQ[opt] >= 25,
    }));
  }, [selectedQ, topDistractor]);

  const yearProfileData = useMemo(
    () =>
      yearData.map(q => ({
        q: q.q,
        rate: getCorrectRate(q),
        ans: q.ans,
      })),
    [yearData]
  );

  // Data for Answer Master Table & Answer Distribution sub-modes
  const sortedYearsAsc = useMemo(() => years.slice().sort((a, b) => Number(a) - Number(b)), [years]);

  const answerGrid = useMemo(() => {
    const grid: Record<number, Record<string, string>> = {};
    for (const y of sortedYearsAsc) {
      for (const q of dseData.paper2[y] || []) {
        if (!grid[q.q]) grid[q.q] = {};
        grid[q.q][y] = q.ans;
      }
    }
    return grid;
  }, [sortedYearsAsc, dseData.paper2]);

  const tableQuestionNumbers = useMemo(() => {
    const nums = Object.keys(answerGrid).map(Number).sort((a, b) => a - b);
    if (sectionFilter === "secA") return nums.filter(n => n <= 30);
    if (sectionFilter === "secB") return nums.filter(n => n > 30);
    return nums;
  }, [answerGrid, sectionFilter]);

  const distChartData = useMemo(() => {
    return sortedYearsAsc.map(y => {
      const qs = (dseData.paper2[y] || []).filter(q => {
        if (distSection === "secA") return q.q <= 30;
        if (distSection === "secB") return q.q > 30;
        return true;
      });
      const counts = { year: y, A: 0, B: 0, C: 0, D: 0 };
      for (const q of qs) {
        if (q.ans === "A" || q.ans === "B" || q.ans === "C" || q.ans === "D") {
          counts[q.ans]++;
        }
      }
      return counts;
    });
  }, [sortedYearsAsc, dseData.paper2, distSection]);

  const masterHeader = (
    <div className="space-y-2">
      <div className="flex items-center justify-between gap-2">
        <div>
          <h1 className="font-display font-bold text-sm text-slate-900 leading-tight">
            {lang === "zh" ? "必修卷二 · MC 統計與 KaTeX 詳解" : "Paper 2 · MC Stats & Solutions"}
          </h1>
          <p className="text-[11px] text-slate-500">
            {lang === "zh"
              ? `${selectedYear} 年 · 均分 ${yearSummary.avg.toFixed(1)}% · ${yearSummary.solCount} 題詳解`
              : `${selectedYear} · Avg ${yearSummary.avg.toFixed(1)}% · ${yearSummary.solCount} solutions`}
          </p>
        </div>
        <span className="px-2 py-0.5 rounded-md bg-amber-50 border border-amber-200 text-amber-700 font-mono text-xs font-bold">
          45 MC
        </span>
      </div>

      {/* Sub-mode Toggle */}
      <div className="grid grid-cols-3 gap-1 p-0.5 rounded-lg bg-slate-100 text-[11px] font-semibold">
        {(
          [
            { id: "detail", zh: "單題詳解", en: "Solutions", icon: Sparkles },
            { id: "table", zh: "答案總表", en: "Ans Table", icon: Table2 },
            { id: "dist", zh: "選項分佈", en: "ABCD Dist", icon: PieChart },
          ] as const
        ).map(m => {
          const Icon = m.icon;
          return (
            <button
              key={m.id}
              type="button"
              onClick={() => setSubMode(m.id)}
              className={`flex items-center justify-center gap-1 py-1 rounded-md transition-all ${
                subMode === m.id
                  ? "bg-white text-amber-700 shadow-xs"
                  : "text-slate-500 hover:text-slate-800"
              }`}
            >
              <Icon className="w-3 h-3" />
              {lang === "zh" ? m.zh : m.en}
            </button>
          );
        })}
      </div>

      <CompactYearPills
        years={years}
        selected={selectedYear}
        onChange={setSelectedYear}
        accent="amber"
      />

      {/* Section Filter + Search */}
      <div className="flex items-center gap-1.5">
        <div className="flex items-center gap-0.5 p-0.5 rounded-lg bg-slate-100 text-[11px] font-semibold shrink-0">
          {(
            [
              { id: "all", zh: "全卷", en: "All" },
              { id: "secA", zh: "甲部", en: "A" },
              { id: "secB", zh: "乙部", en: "B" },
            ] as const
          ).map(opt => (
            <button
              key={opt.id}
              type="button"
              onClick={() => setSectionFilter(opt.id)}
              className={`px-2 py-1 rounded-md transition-all ${
                sectionFilter === opt.id
                  ? "bg-white text-amber-700 shadow-xs"
                  : "text-slate-500 hover:text-slate-800"
              }`}
            >
              {lang === "zh" ? opt.zh : opt.en}
            </button>
          ))}
        </div>

        <div className="relative flex-1 min-w-0">
          <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={searchQuery}
            onChange={e => setSearchQuery(e.target.value)}
            placeholder={lang === "zh" ? "Q34 / 課題 / 答案..." : "Q34 / topic / A-D..."}
            className="w-full pl-7 pr-2.5 py-1 text-xs rounded-lg border border-slate-200 bg-slate-50/70 focus:bg-white focus:outline-none focus:ring-2 focus:ring-amber-500/25 focus:border-amber-400"
          />
        </div>
      </div>

      {/* Sec A / Sec B Mini Summary + Solution Filter */}
      <div className="flex items-center justify-between gap-2 text-[11px]">
        <div className="flex items-center gap-2 text-slate-500 font-mono">
          <span>
            A: <strong className="text-slate-800">{yearSummary.secAAvg.toFixed(0)}%</strong>
          </span>
          <span>·</span>
          <span>
            B: <strong className="text-slate-800">{yearSummary.secBAvg.toFixed(0)}%</strong>
          </span>
        </div>
        <button
          type="button"
          onClick={() => setOnlyWithSol(v => !v)}
          className={`px-2 py-0.5 rounded-md border text-[10px] font-semibold transition-colors ${
            onlyWithSol
              ? "bg-amber-50 border-amber-300 text-amber-700"
              : "bg-white border-slate-200 text-slate-500 hover:text-slate-800"
          }`}
        >
          {lang === "zh" ? `僅看有詳解 (${yearSummary.solCount})` : `With Sol (${yearSummary.solCount})`}
        </button>
      </div>
    </div>
  );

  const masterBody = (
    <div className="divide-y divide-slate-100">
      {filteredQuestions.map(q => {
        const isSelected = selectedQ?.q === q.q && subMode === "detail";
        const rate = getCorrectRate(q);
        const topic = topicMap[String(q.q)];
        const solAvail = hasSolutionFor(q.q);

        return (
          <button
            key={q.q}
            type="button"
            onClick={() => {
              setSelectedQNum(q.q);
              if (subMode !== "detail") setSubMode("detail");
            }}
            className={`w-full text-left px-3.5 py-2 transition-colors flex flex-col gap-1 ${
              isSelected
                ? "bg-amber-50/90 border-l-[3px] border-l-amber-600 pl-[11px]"
                : "hover:bg-slate-50 border-l-[3px] border-l-transparent pl-[11px]"
            }`}
          >
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5 min-w-0">
                <span className="font-mono font-bold text-xs text-slate-900 w-7 shrink-0">
                  Q{q.q}
                </span>
                <span className="inline-flex items-center justify-center w-5 h-5 rounded-full bg-emerald-100 text-emerald-700 font-mono font-bold text-[11px] shrink-0">
                  {q.ans}
                </span>
                {solAvail && (
                  <span className="px-1.5 py-0.2 rounded bg-sky-50 border border-sky-200 text-sky-700 text-[9px] font-bold shrink-0">
                    KaTeX
                  </span>
                )}
              </div>
              {topic && (
                <span className="text-[10px] font-medium text-slate-500 truncate max-w-[140px]">
                  {getTopicDisplayName(topic, lang)}
                </span>
              )}
            </div>
            <PerformanceBar value={rate} />
          </button>
        );
      })}
      {filteredQuestions.length === 0 && (
        <div className="py-10 text-center text-xs text-slate-400">
          {lang === "zh" ? "沒有符合條件的 MC 題目" : "No matching MC questions"}
        </div>
      )}
    </div>
  );

  const detail =
    subMode === "table" ? (
      <div className="rounded-xl bg-white border border-slate-200/90 shadow-xs p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="font-display font-bold text-sm text-slate-900 flex items-center gap-1.5">
              <Table2 className="w-4 h-4 text-amber-600" />
              {lang === "zh" ? "歷屆卷二 MC 答案總表" : "Paper 2 MC Answer Master Table"}
            </h2>
            <p className="text-xs text-slate-500">
              {lang === "zh"
                ? "點擊 A/B/C/D 高亮特定選項，或點擊單元格直接跳至該題詳解"
                : "Highlight A/B/C/D options or click any cell to inspect its solution"}
            </p>
          </div>
          <div className="flex items-center gap-1">
            {OPTIONS.map(opt => (
              <button
                key={opt}
                type="button"
                onClick={() => setHighlightAns(highlightAns === opt ? null : opt)}
                className={`w-7 h-7 rounded-lg border font-mono text-xs font-bold transition-all ${
                  highlightAns === opt
                    ? `${OPTION_BADGE[opt]} ring-2 ring-amber-400`
                    : "bg-white border-slate-200 text-slate-600 hover:bg-slate-50"
                }`}
              >
                {opt}
              </button>
            ))}
          </div>
        </div>

        <div className="overflow-x-auto border border-slate-200/80 rounded-lg">
          <table className="w-full text-xs border-collapse">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200">
                <th className="sticky left-0 z-10 bg-slate-50 px-2.5 py-2 text-left font-mono font-bold text-slate-600 border-r border-slate-200">
                  Q
                </th>
                {sortedYearsAsc.map(y => (
                  <th key={y} className="px-1.5 py-2 text-center font-mono font-semibold text-slate-500">
                    {y.slice(-2)}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {tableQuestionNumbers.map(qNum => (
                <tr key={qNum} className="hover:bg-slate-50/70">
                  <td className="sticky left-0 z-10 bg-white px-2.5 py-1.5 font-mono font-bold text-slate-700 border-r border-slate-200">
                    {qNum}
                  </td>
                  {sortedYearsAsc.map(y => {
                    const ans = answerGrid[qNum]?.[y];
                    const dimmed = highlightAns && ans !== highlightAns;
                    return (
                      <td key={y} className="px-1 py-1 text-center">
                        {ans ? (
                          <button
                            type="button"
                            onClick={() => {
                              setSelectedYear(y);
                              setSelectedQNum(qNum);
                              setSubMode("detail");
                            }}
                            className={`w-6 h-6 rounded-md border font-mono text-[11px] font-bold transition-all ${
                              OPTION_BADGE[ans] || "bg-slate-100 text-slate-600"
                            } ${dimmed ? "opacity-20" : "hover:scale-110"}`}
                            title={`${y} Q${qNum}: ${ans}`}
                          >
                            {ans}
                          </button>
                        ) : (
                          <span className="text-slate-300">—</span>
                        )}
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    ) : subMode === "dist" ? (
      <div className="space-y-4">
        <div className="rounded-xl bg-white border border-slate-200/90 shadow-xs p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="font-display font-bold text-sm text-slate-900 flex items-center gap-1.5">
                <PieChart className="w-4 h-4 text-amber-600" />
                {lang === "zh" ? "歷屆 ABCD 正確答案數量分佈" : "Historical ABCD Correct Answer Distribution"}
              </h2>
              <p className="text-xs text-slate-500">
                {lang === "zh"
                  ? "驗證 HKEAA 各選項平衡分佈規律（全卷 / 甲部 / 乙部）"
                  : "Verify HKEAA option balance across All / Section A / Section B"}
              </p>
            </div>
            <div className="flex gap-1 p-0.5 rounded-lg bg-slate-100 text-xs font-semibold">
              {(
                [
                  { id: "all", zh: "全卷 45 題", en: "All (45)" },
                  { id: "secA", zh: "甲部 1–30", en: "Sec A (30)" },
                  { id: "secB", zh: "乙部 31–45", en: "Sec B (15)" },
                ] as const
              ).map(opt => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setDistSection(opt.id)}
                  className={`px-2.5 py-1 rounded-md transition-all ${
                    distSection === opt.id
                      ? "bg-white text-amber-700 shadow-xs"
                      : "text-slate-500 hover:text-slate-800"
                  }`}
                >
                  {lang === "zh" ? opt.zh : opt.en}
                </button>
              ))}
            </div>
          </div>

          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={distChartData} margin={{ top: 8, right: 12, left: -16, bottom: 2 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                <XAxis dataKey="year" tick={{ fontSize: 10, fill: "#64748b" }} tickLine={false} />
                <YAxis tick={{ fontSize: 10, fill: "#64748b" }} tickLine={false} axisLine={false} />
                <Tooltip
                  contentStyle={{
                    backgroundColor: "#fff",
                    border: "1px solid #e2e8f0",
                    borderRadius: "10px",
                    fontSize: "12px",
                  }}
                />
                <Legend wrapperStyle={{ fontSize: "11px" }} />
                <Bar dataKey="A" fill="#f43f5e" radius={[3, 3, 0, 0]} />
                <Bar dataKey="B" fill="#0284c7" radius={[3, 3, 0, 0]} />
                <Bar dataKey="C" fill="#10b981" radius={[3, 3, 0, 0]} />
                <Bar dataKey="D" fill="#f59e0b" radius={[3, 3, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>

          {/* Aggregate Option Counts */}
          <div className="grid grid-cols-4 gap-2 pt-2 border-t border-slate-100">
            {OPTIONS.map(opt => {
              const total = distChartData.reduce((s, row) => s + row[opt], 0);
              const grand = distChartData.reduce((s, r) => s + r.A + r.B + r.C + r.D, 0) || 1;
              return (
                <div key={opt} className={`rounded-lg border p-2.5 text-center ${OPTION_BADGE[opt]}`}>
                  <div className="font-mono font-bold text-lg">{opt}</div>
                  <div className="font-mono text-xs font-semibold">
                    {total} ({((total / grand) * 100).toFixed(1)}%)
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    ) : selectedQ ? (
      <>
        {/* 1. Selected MC Question Hero Card + Option Distribution */}
        <div className="rounded-xl bg-white border border-slate-200/90 shadow-xs overflow-hidden">
          <div className="px-4 py-3 border-b border-slate-100 bg-gradient-to-r from-amber-50/80 via-white to-white flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="inline-flex items-center justify-center px-2.5 py-1 rounded-lg bg-amber-600 text-white font-mono font-bold text-sm shadow-xs">
                {selectedYear} P2 · Q{selectedQ.q}
              </span>
              <span className="px-2 py-0.5 rounded-md bg-slate-100 text-slate-700 text-xs font-semibold">
                {selectedQ.q <= 30
                  ? lang === "zh" ? "甲部 (Q1–30)" : "Section A"
                  : lang === "zh" ? "乙部 (Q31–45)" : "Section B"}
              </span>
              {selectedTopic && <TopicBadge topic={selectedTopic} />}
            </div>

            <div className="flex items-center gap-1">
              <button
                type="button"
                disabled={selectedIndex <= 0}
                onClick={() => selectedIndex > 0 && setSelectedQNum(yearData[selectedIndex - 1].q)}
                className="p-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 disabled:opacity-35 transition-colors"
                aria-label={lang === "zh" ? "上一題" : "Previous question"}
              >
                <ChevronLeft className="w-4 h-4 text-slate-700" />
              </button>
              <span className="text-[11px] font-mono text-slate-500 px-1.5">
                {selectedIndex + 1}/{yearData.length}
              </span>
              <button
                type="button"
                disabled={selectedIndex >= yearData.length - 1}
                onClick={() =>
                  selectedIndex < yearData.length - 1 && setSelectedQNum(yearData[selectedIndex + 1].q)
                }
                className="p-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 disabled:opacity-35 transition-colors"
                aria-label={lang === "zh" ? "下一題" : "Next question"}
              >
                <ChevronRight className="w-4 h-4 text-slate-700" />
              </button>
            </div>
          </div>

          <div className="p-4 grid grid-cols-1 lg:grid-cols-[220px_1fr] gap-4 items-center">
            {/* Correct Answer & Rate Cards */}
            <div className="grid grid-cols-2 lg:grid-cols-1 gap-2.5">
              <div className="rounded-xl bg-emerald-50 border border-emerald-200/80 p-3 flex items-center justify-between">
                <div>
                  <div className="text-[11px] font-semibold text-emerald-700 flex items-center gap-1">
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    {lang === "zh" ? "正確答案" : "Answer"}
                  </div>
                  <div className="font-mono font-bold text-3xl text-emerald-700 mt-0.5">
                    {selectedQ.ans}
                  </div>
                </div>
                <div className="text-right">
                  <div className="text-[11px] text-emerald-700/80 font-medium">
                    {lang === "zh" ? "答對率" : "Correct"}
                  </div>
                  <div className="font-mono font-bold text-xl text-emerald-700">
                    {selectedCorrectRate.toFixed(0)}%
                  </div>
                </div>
              </div>

              {topDistractor && (
                <div
                  className={`rounded-xl border p-3 ${
                    topDistractor.pct >= 25
                      ? "bg-rose-50/80 border-rose-200"
                      : "bg-slate-50 border-slate-200/80"
                  }`}
                >
                  <div className="text-[11px] font-semibold flex items-center gap-1 text-slate-600">
                    <AlertTriangle
                      className={`w-3.5 h-3.5 ${
                        topDistractor.pct >= 25 ? "text-rose-500" : "text-slate-400"
                      }`}
                    />
                    {lang === "zh" ? "最大陷阱選項" : "Top Distractor"}
                  </div>
                  <div className="flex items-baseline justify-between mt-1">
                    <span
                      className={`font-mono font-bold text-lg ${
                        topDistractor.pct >= 25 ? "text-rose-700" : "text-slate-700"
                      }`}
                    >
                      {lang === "zh" ? `選項 ${topDistractor.opt}` : `Option ${topDistractor.opt}`}
                    </span>
                    <span className="font-mono text-sm font-bold text-rose-600">
                      {topDistractor.pct.toFixed(0)}%
                    </span>
                  </div>
                </div>
              )}
            </div>

            {/* Option Distribution Chart */}
            <div className="h-44 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={optionChartData}
                  layout="vertical"
                  margin={{ top: 4, right: 28, left: 0, bottom: 4 }}
                >
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" horizontal={false} />
                  <XAxis
                    type="number"
                    domain={[0, 100]}
                    tick={{ fontSize: 10, fill: "#64748b" }}
                    tickFormatter={v => `${v}%`}
                    tickLine={false}
                  />
                  <YAxis
                    type="category"
                    dataKey="option"
                    tick={{ fontSize: 12, fontWeight: 700, fill: "#0f172a" }}
                    tickLine={false}
                    axisLine={false}
                    width={26}
                  />
                  <Tooltip
                    formatter={(val: number) => [`${val}%`, lang === "zh" ? "選取比率" : "Response %"]}
                    contentStyle={{
                      backgroundColor: "#fff",
                      border: "1px solid #e2e8f0",
                      borderRadius: "10px",
                      fontSize: "12px",
                    }}
                  />
                  <Bar dataKey="pct" radius={[0, 6, 6, 0]} barSize={22}>
                    {optionChartData.map(entry => (
                      <Cell
                        key={entry.option}
                        fill={entry.isCorrect ? "#10b981" : entry.isTrap ? "#f43f5e" : "#94a3b8"}
                      />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>
        </div>

        {/* 2. Full Color-Coded KaTeX Solution & Diagram Card */}
        <div className="rounded-xl bg-white border border-slate-200/90 shadow-xs overflow-hidden">
          <div className="px-4 py-2.5 border-b border-slate-100 bg-sky-50/50 flex items-center justify-between">
            <h2 className="font-display font-bold text-sm text-slate-900 flex items-center gap-1.5">
              <BookOpen className="w-4 h-4 text-sky-600" />
              {lang === "zh" ? "完整 KaTeX 數學詳解與圖解" : "Full KaTeX Solution & Diagrams"}
            </h2>
            {selectedSolution?.generated && (
              <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-sky-100 text-sky-700">
                {lang === "zh" ? "重點推理 + 公式" : "Stepwise + Formulas"}
              </span>
            )}
          </div>
          <div className="p-4">
            {selectedHasSol && selectedSolution ? (
              <SolutionBlock
                solutionText={selectedSolution.solution_text || ""}
                latexBlocks={selectedSolution.latex || []}
                solutionImages={selectedSolution.solution_images || []}
                showTextWithLatex={Boolean(selectedSolution.generated)}
              />
            ) : (
              <div className="py-6 text-center text-xs text-slate-400">
                {lang === "zh"
                  ? `${selectedYear} 年 Q${selectedQ.q} 暫未收錄詳細步驟，可參考上方選項分佈與課題標籤。`
                  : `Detailed step-by-step solution for ${selectedYear} Q${selectedQ.q} is not yet archived.`}
              </div>
            )}
          </div>
        </div>

        {/* 3. Year 45-Question Accuracy Profile Chart */}
        <div className="rounded-xl bg-white border border-slate-200/90 shadow-xs p-4">
          <h2 className="font-display font-bold text-sm text-slate-900 mb-2.5 flex items-center justify-between">
            <span className="flex items-center gap-1.5">
              <BarChart3 className="w-4 h-4 text-amber-600" />
              {lang === "zh"
                ? `${selectedYear} 全卷 45 題答對率曲線（點擊柱條跳題）`
                : `${selectedYear} 45-Question Accuracy Profile (Click bar to jump)`}
            </span>
            <span className="font-mono text-xs text-slate-500">
              {lang === "zh" ? "平均" : "Avg"} {yearSummary.avg.toFixed(1)}%
            </span>
          </h2>

          <div className="h-44 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={yearProfileData} margin={{ top: 6, right: 8, left: -16, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                <XAxis
                  dataKey="q"
                  tick={{ fontSize: 10, fill: "#64748b" }}
                  tickFormatter={v => `Q${v}`}
                  interval={4}
                  tickLine={false}
                />
                <YAxis
                  domain={[0, 100]}
                  tick={{ fontSize: 10, fill: "#64748b" }}
                  tickFormatter={v => `${v}%`}
                  tickLine={false}
                  axisLine={false}
                />
                <Tooltip
                  contentStyle={{
                    backgroundColor: "#fff",
                    border: "1px solid #e2e8f0",
                    borderRadius: "10px",
                    fontSize: "12px",
                  }}
                  formatter={(v: number, _n: string, props: any) => [
                    `${v}% (${lang === "zh" ? "答案" : "Ans"}: ${props.payload.ans})`,
                    lang === "zh" ? "答對率" : "Correct Rate",
                  ]}
                  labelFormatter={l => `${selectedYear} P2 · Q${l}`}
                />
                <ReferenceLine
                  y={Number(yearSummary.avg.toFixed(1))}
                  stroke="#d97706"
                  strokeDasharray="4 4"
                  strokeWidth={1.5}
                />
                <Bar
                  dataKey="rate"
                  radius={[3, 3, 0, 0]}
                  onClick={(entry: any) => {
                    if (entry?.q) setSelectedQNum(Number(entry.q));
                  }}
                  className="cursor-pointer"
                >
                  {yearProfileData.map(entry => {
                    const isSel = entry.q === selectedQ.q;
                    const meta = getDifficultyMeta(entry.rate, lang);
                    return (
                      <Cell
                        key={entry.q}
                        fill={isSel ? "#d97706" : meta.barColor}
                        fillOpacity={isSel ? 1 : 0.7}
                        stroke={isSel ? "#0f172a" : "none"}
                        strokeWidth={isSel ? 1.5 : 0}
                      />
                    );
                  })}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </>
    ) : (
      <div className="py-16 text-center text-sm text-slate-400">
        {lang === "zh" ? "暫無數據" : "No data available"}
      </div>
    );

  return (
    <StudioShell
      masterHeader={masterHeader}
      masterBody={masterBody}
      detail={detail}
      accent="amber"
    />
  );
}
