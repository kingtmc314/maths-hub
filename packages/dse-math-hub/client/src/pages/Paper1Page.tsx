import { useLanguage } from "@/contexts/LanguageContext";
import { useParams } from "wouter";
import { useEffect, useMemo, useState } from "react";
import {
  Search,
  TrendingUp,
  TrendingDown,
  BarChart3,
  BookOpen,
  Lightbulb,
  ChevronLeft,
  ChevronRight,
  Layers,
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
} from "recharts";
import { useDseData, useDseYear } from "@/contexts/DseDataContext";
import {
  computeWeightedMean,
  findTopicsForLongQuestion,
  matchPaper1Questions,
  parseQuestionId,
  type Paper1Question,
} from "@/lib/topicMatcher";
import { getTopicDisplayName } from "@/data/topicTranslations";
import PerformanceBar from "@/components/PerformanceBar";
import TopicBadge from "@/components/TopicBadge";
import LatexRenderer from "@/components/LatexRenderer";
import { StudioShell, CompactYearPills, getDifficultyMeta } from "@/components/StudioShell";

type SectionFilter = "all" | "A1" | "A2" | "B";

function getPaper1Section(qStr: string): "A1" | "A2" | "B" {
  const parsed = parseQuestionId(qStr);
  const n = parsed?.base ?? 1;
  if (n <= 9) return "A1";
  if (n <= 14) return "A2";
  return "B";
}

function getSectionLabel(sec: "A1" | "A2" | "B", lang: "zh" | "en"): string {
  if (sec === "A1") return lang === "zh" ? "甲(1) Q1–9" : "Sec A(1)";
  if (sec === "A2") return lang === "zh" ? "甲(2) Q10–14" : "Sec A(2)";
  return lang === "zh" ? "乙部 Q15–19" : "Sec B";
}

export default function Paper1Page() {
  const { data: dseData } = useDseData();
  const { lang } = useLanguage();
  const params = useParams<{ year?: string }>();
  const { years, selectedYear, setSelectedYear } = useDseYear("paper1", params.year);

  const [sectionFilter, setSectionFilter] = useState<SectionFilter>("all");
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedQId, setSelectedQId] = useState<string>("");

  const yearData = useMemo<Paper1Question[]>(() => {
    return dseData.paper1[selectedYear] || [];
  }, [selectedYear, dseData]);

  const yearTopics = useMemo(() => {
    return dseData.paper1_topics[selectedYear] || [];
  }, [selectedYear, dseData]);

  // Exact sub-part topic lookup map for the selected year
  const questionTopicMap = useMemo(() => {
    const map: Record<string, string[]> = {};
    for (const q of yearData) {
      map[q.q] = findTopicsForLongQuestion(q.q, yearTopics, yearData);
    }
    return map;
  }, [yearData, yearTopics]);

  // True mark-weighted summary for full year & each section
  const yearWeighted = useMemo(() => computeWeightedMean(yearData), [yearData]);

  const sectionSummaries = useMemo(() => {
    const a1 = yearData.filter(q => getPaper1Section(q.q) === "A1");
    const a2 = yearData.filter(q => getPaper1Section(q.q) === "A2");
    const b = yearData.filter(q => getPaper1Section(q.q) === "B");
    return [
      { id: "A1" as const, count: a1.length, ...computeWeightedMean(a1) },
      { id: "A2" as const, count: a2.length, ...computeWeightedMean(a2) },
      { id: "B" as const, count: b.length, ...computeWeightedMean(b) },
    ];
  }, [yearData]);

  const highest = useMemo(
    () => (yearData.length ? yearData.reduce((a, b) => (a.pct >= b.pct ? a : b)) : null),
    [yearData]
  );
  const lowest = useMemo(
    () => (yearData.length ? yearData.reduce((a, b) => (a.pct <= b.pct ? a : b)) : null),
    [yearData]
  );

  // Filtered list for Left Master Pane
  const filteredQuestions = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();
    return yearData.filter(q => {
      if (sectionFilter !== "all" && getPaper1Section(q.q) !== sectionFilter) return false;
      if (!query) return true;
      if (`q${q.q}`.toLowerCase().includes(query) || q.q.toLowerCase().includes(query)) return true;
      const tList = questionTopicMap[q.q] || [];
      return tList.some(
        t =>
          t.toLowerCase().includes(query) ||
          getTopicDisplayName(t, "zh").toLowerCase().includes(query)
      );
    });
  }, [yearData, sectionFilter, searchQuery, questionTopicMap]);

  // Ensure a valid selected question
  useEffect(() => {
    if (!yearData.length) {
      setSelectedQId("");
      return;
    }
    if (!yearData.some(q => q.q === selectedQId)) {
      setSelectedQId(yearData[0].q);
    }
  }, [yearData, selectedQId]);

  const selectedQuestion = useMemo(() => {
    return yearData.find(q => q.q === selectedQId) || yearData[0] || null;
  }, [yearData, selectedQId]);

  const selectedIndex = useMemo(
    () => (selectedQuestion ? yearData.findIndex(q => q.q === selectedQuestion.q) : -1),
    [yearData, selectedQuestion]
  );

  // Sibling sub-parts sharing the same base question number
  const siblingParts = useMemo(() => {
    if (!selectedQuestion) return [];
    const base = parseQuestionId(selectedQuestion.q)?.base;
    if (base === undefined) return [];
    return yearData.filter(q => parseQuestionId(q.q)?.base === base);
  }, [yearData, selectedQuestion]);

  const siblingWeighted = useMemo(() => computeWeightedMean(siblingParts), [siblingParts]);

  // Topic breakdown for the selected year (exact sub-part matched, deduplicated, mark-weighted)
  const topicBreakdown = useMemo(() => {
    return yearTopics
      .map(entry => {
        const matched = matchPaper1Questions(entry.questions, yearData);
        const wm = computeWeightedMean(matched);
        return {
          topic: entry.topic,
          ref: entry.questions,
          matched,
          ...wm,
        };
      })
      .filter(item => item.matched.length > 0)
      .sort((a, b) => a.weightedPct - b.weightedPct);
  }, [yearTopics, yearData]);

  // Chart data
  const chartData = useMemo(
    () =>
      yearData.map(q => ({
        q: q.q,
        label: `Q${q.q}`,
        pct: q.pct,
        mean: q.mean,
        full: q.full,
        section: getPaper1Section(q.q),
      })),
    [yearData]
  );

  const selectedTopics = selectedQuestion ? questionTopicMap[selectedQuestion.q] || [] : [];
  const selectedSec = selectedQuestion ? getPaper1Section(selectedQuestion.q) : "A1";
  const selectedSecSummary = sectionSummaries.find(s => s.id === selectedSec);
  const diffMeta = selectedQuestion ? getDifficultyMeta(selectedQuestion.pct, lang) : null;

  const markUnit = lang === "zh" ? "分" : "marks";

  const masterHeader = (
    <div className="space-y-2">
      <div className="flex items-center justify-between gap-2">
        <div>
          <h1 className="font-display font-bold text-sm text-slate-900 leading-tight">
            {lang === "zh" ? "必修卷一 · 長題目分析" : "Paper 1 · Long Questions"}
          </h1>
          <p className="text-[11px] text-slate-500">
            {lang === "zh"
              ? `${selectedYear} 年 · 真實加權均分 ${yearWeighted.weightedPct.toFixed(1)}%`
              : `${selectedYear} · Mark-weighted mean ${yearWeighted.weightedPct.toFixed(1)}%`}
          </p>
        </div>
        <span className="px-2 py-0.5 rounded-md bg-sky-50 border border-sky-200 text-sky-700 font-mono text-xs font-bold">
          {yearWeighted.totalMean.toFixed(1)}/{yearWeighted.totalFull}
        </span>
      </div>

      {/* Year Pills */}
      <CompactYearPills
        years={years}
        selected={selectedYear}
        onChange={setSelectedYear}
        accent="sky"
      />

      {/* Section Filter + Search */}
      <div className="flex items-center gap-1.5">
        <div className="flex items-center gap-0.5 p-0.5 rounded-lg bg-slate-100 text-[11px] font-semibold shrink-0">
          {(
            [
              { id: "all", zh: "全部", en: "All" },
              { id: "A1", zh: "甲(1)", en: "A1" },
              { id: "A2", zh: "甲(2)", en: "A2" },
              { id: "B", zh: "乙部", en: "B" },
            ] as const
          ).map(opt => (
            <button
              key={opt.id}
              type="button"
              onClick={() => setSectionFilter(opt.id)}
              className={`px-2 py-1 rounded-md transition-all ${
                sectionFilter === opt.id
                  ? "bg-white text-sky-700 shadow-xs"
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
            placeholder={lang === "zh" ? "搜尋題號或課題..." : "Search Q / topic..."}
            className="w-full pl-7 pr-2.5 py-1 text-xs rounded-lg border border-slate-200 bg-slate-50/70 focus:bg-white focus:outline-none focus:ring-2 focus:ring-sky-500/25 focus:border-sky-400"
          />
        </div>
      </div>

      {/* Quick Jump Best / Hardest Chips */}
      {highest && lowest && (
        <div className="grid grid-cols-2 gap-1.5">
          <button
            type="button"
            onClick={() => setSelectedQId(highest.q)}
            className="flex items-center justify-between px-2.5 py-1 rounded-lg bg-emerald-50/80 border border-emerald-200/80 hover:bg-emerald-100/70 transition-colors text-left"
          >
            <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-700">
              <TrendingUp className="w-3 h-3" />
              {lang === "zh" ? "最高" : "Best"} Q{highest.q}
            </span>
            <span className="font-mono text-[11px] font-bold text-emerald-700">{highest.pct}%</span>
          </button>
          <button
            type="button"
            onClick={() => setSelectedQId(lowest.q)}
            className="flex items-center justify-between px-2.5 py-1 rounded-lg bg-rose-50/80 border border-rose-200/80 hover:bg-rose-100/70 transition-colors text-left"
          >
            <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-rose-700">
              <TrendingDown className="w-3 h-3" />
              {lang === "zh" ? "最難" : "Hard"} Q{lowest.q}
            </span>
            <span className="font-mono text-[11px] font-bold text-rose-700">{lowest.pct}%</span>
          </button>
        </div>
      )}
    </div>
  );

  const masterBody = (
    <div className="divide-y divide-slate-100">
      {filteredQuestions.map(q => {
        const isSelected = selectedQuestion?.q === q.q;
        const primaryTopic = (questionTopicMap[q.q] || [])[0];
        const sec = getPaper1Section(q.q);
        return (
          <button
            key={q.q}
            type="button"
            onClick={() => setSelectedQId(q.q)}
            className={`w-full text-left px-3.5 py-2.5 transition-colors flex flex-col gap-1.5 ${
              isSelected
                ? "bg-sky-50/90 border-l-[3px] border-l-sky-600 pl-[11px]"
                : "hover:bg-slate-50 border-l-[3px] border-l-transparent pl-[11px]"
            }`}
          >
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5 min-w-0">
                <span className="font-mono font-bold text-xs text-slate-900 shrink-0">
                  Q{q.q}
                </span>
                <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-slate-100 text-slate-500 shrink-0">
                  {sec}
                </span>
                <span className="text-[11px] font-mono text-slate-400 shrink-0">
                  {q.mean}/{q.full}{lang === "zh" ? "分" : "m"}
                </span>
              </div>
              {primaryTopic && (
                <span className="text-[10px] font-medium text-slate-500 truncate max-w-[140px]">
                  {getTopicDisplayName(primaryTopic, lang)}
                </span>
              )}
            </div>
            <PerformanceBar value={q.pct} />
          </button>
        );
      })}
      {filteredQuestions.length === 0 && (
        <div className="py-10 text-center text-xs text-slate-400">
          {lang === "zh" ? "沒有符合篩選條件的題目" : "No matching questions"}
        </div>
      )}
    </div>
  );

  const detail = selectedQuestion && diffMeta ? (
    <>
      {/* 1. Selected Question Deep-Dive Card */}
      <div className="rounded-xl bg-white border border-slate-200/90 shadow-xs overflow-hidden">
        <div className="px-4 py-3 border-b border-slate-100 bg-gradient-to-r from-sky-50/80 via-white to-white flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2.5 flex-wrap">
            <span className="inline-flex items-center justify-center px-2.5 py-1 rounded-lg bg-sky-600 text-white font-mono font-bold text-sm shadow-xs">
              {selectedYear} · Q{selectedQuestion.q}
            </span>
            <span className="px-2 py-0.5 rounded-md bg-slate-100 text-slate-700 text-xs font-semibold">
              {getSectionLabel(selectedSec, lang)}
            </span>
            <span className={`px-2 py-0.5 rounded-md border text-xs font-semibold ${diffMeta.badgeClass}`}>
              {diffMeta.label}
            </span>
          </div>

          <div className="flex items-center gap-1">
            <button
              type="button"
              disabled={selectedIndex <= 0}
              onClick={() => selectedIndex > 0 && setSelectedQId(yearData[selectedIndex - 1].q)}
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
                selectedIndex < yearData.length - 1 && setSelectedQId(yearData[selectedIndex + 1].q)
              }
              className="p-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 disabled:opacity-35 transition-colors"
              aria-label={lang === "zh" ? "下一題" : "Next question"}
            >
              <ChevronRight className="w-4 h-4 text-slate-700" />
            </button>
          </div>
        </div>

        <div className="p-4 space-y-3.5">
          {/* Metrics Row */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
            <div className="rounded-lg border border-slate-200/80 bg-slate-50/70 p-2.5">
              <div className="text-[11px] text-slate-500 font-medium">
                {lang === "zh" ? "本題得分率" : "Score Rate"}
              </div>
              <div className={`font-mono font-bold text-xl mt-0.5 ${diffMeta.textClass}`}>
                {selectedQuestion.pct.toFixed(1)}%
              </div>
            </div>
            <div className="rounded-lg border border-slate-200/80 bg-slate-50/70 p-2.5">
              <div className="text-[11px] text-slate-500 font-medium">
                {lang === "zh" ? "平均分 / 滿分" : "Mean / Full"}
              </div>
              <div className="font-mono font-bold text-xl text-slate-900 mt-0.5">
                {selectedQuestion.mean}{" "}
                <span className="text-xs font-medium text-slate-400">
                  / {selectedQuestion.full} {markUnit}
                </span>
              </div>
            </div>
            <div className="rounded-lg border border-slate-200/80 bg-slate-50/70 p-2.5">
              <div className="text-[11px] text-slate-500 font-medium">
                {lang === "zh" ? "相對全卷均分" : "vs Paper Mean"}
              </div>
              {(() => {
                const delta = selectedQuestion.pct - yearWeighted.weightedPct;
                return (
                  <div
                    className={`font-mono font-bold text-xl mt-0.5 ${
                      delta >= 0 ? "text-emerald-600" : "text-rose-600"
                    }`}
                  >
                    {delta >= 0 ? "+" : ""}
                    {delta.toFixed(1)}%
                  </div>
                );
              })()}
            </div>
            <div className="rounded-lg border border-sky-200/80 bg-sky-50/60 p-2.5">
              <div className="text-[11px] text-sky-700 font-medium">
                {lang === "zh" ? "佔卷一總分比重" : "Paper 1 Weight"}
              </div>
              <div className="font-mono font-bold text-xl text-sky-700 mt-0.5">
                {((selectedQuestion.full / (yearWeighted.totalFull || 105)) * 100).toFixed(1)}%
              </div>
            </div>
          </div>

          {/* Exact Sub-Part Topics */}
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs font-semibold text-slate-500 flex items-center gap-1">
              <BookOpen className="w-3.5 h-3.5 text-sky-600" />
              {lang === "zh" ? "精準課題配對：" : "Exact Sub-Part Topic:"}
            </span>
            {selectedTopics.length > 0 ? (
              selectedTopics.map(topic => <TopicBadge key={topic} topic={topic} />)
            ) : (
              <span className="text-xs text-slate-400">—</span>
            )}
          </div>

          {/* Sibling Sub-Parts (when question has multiple parts) */}
          {siblingParts.length > 1 && (
            <div className="rounded-lg border border-slate-200/80 bg-slate-50/60 p-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
                <span className="text-xs font-semibold text-slate-700 flex items-center gap-1.5">
                  <Layers className="w-3.5 h-3.5 text-sky-600" />
                  {lang === "zh"
                    ? `同大題各分部（Q${parseQuestionId(selectedQuestion.q)?.base} 整題共 ${siblingWeighted.totalFull} 分）`
                    : `Full Question Parts (Q${parseQuestionId(selectedQuestion.q)?.base} Total ${siblingWeighted.totalFull} ${markUnit})`}
                </span>
                <span className="text-xs font-mono font-bold text-sky-700">
                  {lang === "zh" ? "整題加權得分率：" : "Whole-Q Weighted:"}{" "}
                  {siblingWeighted.weightedPct.toFixed(1)}% ({siblingWeighted.totalMean.toFixed(1)}/{siblingWeighted.totalFull})
                </span>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {siblingParts.map(sp => {
                  const spMeta = getDifficultyMeta(sp.pct, lang);
                  const active = sp.q === selectedQuestion.q;
                  return (
                    <button
                      key={sp.q}
                      type="button"
                      onClick={() => setSelectedQId(sp.q)}
                      className={`px-2.5 py-1 rounded-md text-xs font-mono font-semibold border transition-all ${
                        active
                          ? "bg-sky-600 text-white border-sky-600 shadow-xs"
                          : "bg-white text-slate-700 border-slate-200 hover:border-sky-300"
                      }`}
                    >
                      Q{sp.q}{" "}
                      <span className={active ? "text-sky-100" : spMeta.textClass}>
                        {sp.pct}%
                      </span>{" "}
                      <span className={active ? "text-sky-200" : "text-slate-400"}>
                        ({sp.full}{lang === "zh" ? "分" : "m"})
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* Examiner Insight */}
          <div className="rounded-lg border-l-4 border-l-sky-500 border border-sky-100 bg-sky-50/40 p-3 flex items-start gap-2.5">
            <Lightbulb className="w-4 h-4 text-sky-600 shrink-0 mt-0.5" />
            <div className="text-xs text-slate-700 leading-relaxed">
              <span className="font-bold text-slate-900 mr-1">
                {lang === "zh" ? "考評局表現洞察：" : "Examiner Insight:"}
              </span>
              {selectedQuestion.pct < 30
                ? lang === "zh"
                  ? `此分部屬 ${selectedYear} 年高鑑別度「殺手題」（得分率僅 ${selectedQuestion.pct}%，低於${getSectionLabel(selectedSec, "zh")}加權均分 ${selectedSecSummary?.weightedPct.toFixed(1)}%）。考取 5* / 5** 的關鍵在於掌握此類壓軸步驟分（佔 ${selectedQuestion.full} 分）。`
                  : `High-discrimination killer sub-part (${selectedQuestion.pct}% vs ${getSectionLabel(selectedSec, "en")} weighted mean ${selectedSecSummary?.weightedPct.toFixed(1)}%). Securing method marks out of ${selectedQuestion.full} ${markUnit} here separates Level 5* and 5** candidates.`
                : selectedQuestion.pct >= 70
                ? lang === "zh"
                  ? `此題屬「必取穩分題」（得分率 ${selectedQuestion.pct}%，平均取 ${selectedQuestion.mean}/${selectedQuestion.full} 分）。應確保零失誤，為乙部難題建立穩固分數緩衝。`
                  : `Core banking question (${selectedQuestion.pct}%, mean ${selectedQuestion.mean}/${selectedQuestion.full} ${markUnit}). Aim for full marks cleanly to build buffer for Section B.`
                : lang === "zh"
                ? `此題屬中段分水嶺（得分率 ${selectedQuestion.pct}%，考生平均失 ${(selectedQuestion.full - selectedQuestion.mean).toFixed(1)} 分）。穩取此題可明顯拉開與 Lv 4 的差距。`
                : `Mid-tier differentiator (${selectedQuestion.pct}%, average loss ${(selectedQuestion.full - selectedQuestion.mean).toFixed(1)} ${markUnit}). Mastering this pattern reliably pushes candidates above Level 4.`}
            </div>
          </div>
        </div>
      </div>

      {/* 2. Interactive Year Performance Chart (Recharts) + True Mark-Weighted Formula */}
      <div className="rounded-xl bg-white border border-slate-200/90 shadow-xs p-4">
        <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
          <div>
            <h2 className="font-display font-bold text-sm text-slate-900 flex items-center gap-1.5">
              <BarChart3 className="w-4 h-4 text-sky-600" />
              {lang === "zh"
                ? `${selectedYear} 卷一各題得分率分佈（點擊柱條切換題目）`
                : `${selectedYear} Paper 1 Question Performance (Click bar to inspect)`}
            </h2>
          </div>
          <div className="px-2.5 py-1 rounded-lg bg-slate-50 border border-slate-200/80 text-xs">
            <LatexRenderer
              displayMode={false}
              latex={`\\bar{p}_{\\text{w}} = \\frac{\\sum \\bar{x}}{\\sum M} = \\frac{${yearWeighted.totalMean.toFixed(1)}}{${yearWeighted.totalFull}} = ${yearWeighted.weightedPct.toFixed(1)}\\%`}
            />
          </div>
        </div>

        <div className="h-52 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={chartData} margin={{ top: 8, right: 12, left: -12, bottom: 2 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
              <XAxis
                dataKey="q"
                tick={{ fontSize: 10, fill: "#64748b" }}
                interval="preserveStartEnd"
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
                cursor={{ fill: "rgba(2, 132, 199, 0.08)" }}
                contentStyle={{
                  backgroundColor: "#ffffff",
                  border: "1px solid #e2e8f0",
                  borderRadius: "10px",
                  fontSize: "12px",
                  boxShadow: "0 6px 18px rgba(15,23,42,0.08)",
                }}
                formatter={(_value: number, _name: string, props: any) => {
                  const row = props.payload;
                  return [
                    `${row.pct}% (${row.mean}/${row.full} ${markUnit})`,
                    lang === "zh" ? "得分率" : "Score Rate",
                  ];
                }}
                labelFormatter={label => `${selectedYear} Paper 1 · Q${label}`}
              />
              <ReferenceLine
                y={Number(yearWeighted.weightedPct.toFixed(1))}
                stroke="#0284c7"
                strokeDasharray="5 4"
                strokeWidth={1.8}
                label={{
                  value: `${lang === "zh" ? "加權均分" : "Weighted"} ${yearWeighted.weightedPct.toFixed(1)}%`,
                  position: "insideTopRight",
                  fill: "#0369a1",
                  fontSize: 10,
                  fontWeight: 600,
                }}
              />
              <Bar
                dataKey="pct"
                radius={[4, 4, 0, 0]}
                onClick={(entry: any) => {
                  if (entry?.q) setSelectedQId(entry.q);
                }}
                className="cursor-pointer"
              >
                {chartData.map(entry => {
                  const isSel = entry.q === selectedQuestion.q;
                  const meta = getDifficultyMeta(entry.pct, lang);
                  return (
                    <Cell
                      key={entry.q}
                      fill={isSel ? "#0284c7" : meta.barColor}
                      fillOpacity={isSel ? 1 : 0.72}
                      stroke={isSel ? "#0f172a" : "none"}
                      strokeWidth={isSel ? 1.5 : 0}
                    />
                  );
                })}
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </div>

        {/* Section A(1) / A(2) / B True Mark-Weighted Comparison */}
        <div className="grid grid-cols-3 gap-2.5 mt-3 pt-3 border-t border-slate-100">
          {sectionSummaries.map(sec => (
            <button
              key={sec.id}
              type="button"
              onClick={() => setSectionFilter(sectionFilter === sec.id ? "all" : sec.id)}
              className={`text-left rounded-lg border p-2.5 transition-all ${
                sectionFilter === sec.id
                  ? "border-sky-400 bg-sky-50/70"
                  : "border-slate-200/80 bg-slate-50/50 hover:border-slate-300"
              }`}
            >
              <div className="flex items-center justify-between text-[11px] font-semibold text-slate-600">
                <span>{getSectionLabel(sec.id, lang)}</span>
                <span className="font-mono text-slate-400">
                  {sec.totalMean.toFixed(1)}/{sec.totalFull}
                </span>
              </div>
              <div className="mt-1.5">
                <PerformanceBar value={sec.weightedPct} />
              </div>
            </button>
          ))}
        </div>
      </div>

      {/* 3. Selected Year Topic Breakdown (Exact Sub-Part Matched, Mark-Weighted) */}
      {topicBreakdown.length > 0 && (
        <div className="rounded-xl bg-white border border-slate-200/90 shadow-xs p-4">
          <h2 className="font-display font-bold text-sm text-slate-900 mb-3 flex items-center justify-between">
            <span className="flex items-center gap-1.5">
              <BookOpen className="w-4 h-4 text-sky-600" />
              {lang === "zh"
                ? `${selectedYear} 卷一課題得分率拆解（按佔分加權）`
                : `${selectedYear} Paper 1 Topic Breakdown (Mark-Weighted)`}
            </span>
            <span className="text-[11px] font-normal text-slate-400">
              {topicBreakdown.length} {lang === "zh" ? "個課題" : "topics"}
            </span>
          </h2>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            {topicBreakdown.map(item => (
              <button
                key={item.topic}
                type="button"
                onClick={() => item.matched[0] && setSelectedQId(item.matched[0].q)}
                className="text-left rounded-lg border border-slate-200/80 hover:border-sky-300 bg-slate-50/40 hover:bg-sky-50/40 p-2.5 transition-colors"
              >
                <div className="flex items-center justify-between gap-2 mb-1">
                  <span className="text-xs font-semibold text-slate-800 truncate">
                    {getTopicDisplayName(item.topic, lang)}
                  </span>
                  <span className="text-[10px] font-mono text-slate-500 shrink-0">
                    {item.totalFull}{lang === "zh" ? "分" : "m"}
                  </span>
                </div>
                <div className="text-[10px] font-mono text-slate-400 mb-1.5 truncate">
                  Q{item.ref}
                </div>
                <PerformanceBar value={item.weightedPct} />
              </button>
            ))}
          </div>
        </div>
      )}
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
      accent="sky"
    />
  );
}
