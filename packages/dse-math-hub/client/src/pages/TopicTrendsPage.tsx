import { useLanguage } from "@/contexts/LanguageContext";
import { useEffect, useMemo, useState } from "react";
import { Link } from "wouter";
import {
  Search,
  TrendingDown,
  TrendingUp,
  Grid3X3,
  BarChart3,
  CheckCircle2,
  ArrowUpRight,
  Layers,
  Award,
} from "lucide-react";
import {
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ReferenceLine,
  ResponsiveContainer,
  Legend,
} from "recharts";
import { useDseData, getDseYears } from "@/contexts/DseDataContext";
import {
  computeTopicAnalytics,
  type TopicAnalyticsItem,
} from "@/lib/topicMatcher";
import { getTopicDisplayName, getTopicSortKey } from "@/data/topicTranslations";
import PerformanceBar from "@/components/PerformanceBar";
import { StudioShell, getDifficultyMeta } from "@/components/StudioShell";

type PaperScope = "all" | "paper1" | "paper2" | "m2";
type SortMode = "hardest" | "easiest" | "frequency";
type ViewMode = "ranking" | "matrix";

export default function TopicTrendsPage({
  initialMode = "ranking",
}: {
  initialMode?: ViewMode;
  params?: Record<string, string | undefined>;
} = {}) {
  const { data: dseData } = useDseData();
  const { lang } = useLanguage();

  const [viewMode, setViewMode] = useState<ViewMode>(initialMode);
  const [paperScope, setPaperScope] = useState<PaperScope>("all");
  const [sortMode, setSortMode] = useState<SortMode>("hardest");
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedTopicName, setSelectedTopicName] = useState<string>("");

  useEffect(() => {
    setViewMode(initialMode);
  }, [initialMode]);

  const analytics = useMemo(() => {
    const papers: Array<"paper1" | "paper2" | "m2"> =
      paperScope === "all" ? ["paper1", "paper2", "m2"] : [paperScope];
    return computeTopicAnalytics(
      {
        paper1: dseData.paper1,
        paper2: dseData.paper2,
        paper1_topics: dseData.paper1_topics,
        paper2_topics: dseData.paper2_topics,
        m2: dseData.m2,
        m2_topics: dseData.m2_topics,
      },
      { papers }
    );
  }, [dseData, paperScope]);

  const filteredTopics = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    let list = analytics.topics;
    if (q) {
      list = list.filter(
        t =>
          t.topic.toLowerCase().includes(q) ||
          getTopicDisplayName(t.topic, "zh").toLowerCase().includes(q)
      );
    }
    return [...list].sort((a, b) => {
      if (sortMode === "hardest") return a.avgScore - b.avgScore;
      if (sortMode === "easiest") return b.avgScore - a.avgScore;
      return b.totalQuestions - a.totalQuestions || a.avgScore - b.avgScore;
    });
  }, [analytics.topics, searchQuery, sortMode]);

  useEffect(() => {
    if (!filteredTopics.length) {
      setSelectedTopicName("");
      return;
    }
    if (!filteredTopics.some(t => t.topic === selectedTopicName)) {
      setSelectedTopicName(filteredTopics[0].topic);
    }
  }, [filteredTopics, selectedTopicName]);

  const selectedTopic: TopicAnalyticsItem | null = useMemo(() => {
    return filteredTopics.find(t => t.topic === selectedTopicName) || filteredTopics[0] || null;
  }, [filteredTopics, selectedTopicName]);

  // Matrix view data (scoped cleanly to selected paper or paper1 when "all")
  const matrixPaper: "paper1" | "paper2" | "m2" =
    paperScope === "all" ? "paper1" : paperScope;
  const matrixYears = useMemo(
    () => getDseYears(dseData, matrixPaper),
    [dseData, matrixPaper]
  );

  const matrixRows = useMemo(() => {
    const topicMap = new Map<string, Record<string, string>>();
    if (matrixPaper === "paper2") {
      for (const year of matrixYears) {
        const yMap = dseData.paper2_topics[year] || {};
        for (const [qNum, topic] of Object.entries(yMap)) {
          const row = topicMap.get(topic) || {};
          row[year] = row[year] ? `${row[year]}, ${qNum}` : qNum;
          topicMap.set(topic, row);
        }
      }
    } else {
      const src = matrixPaper === "paper1" ? dseData.paper1_topics : dseData.m2_topics;
      for (const year of matrixYears) {
        for (const entry of src[year] || []) {
          const row = topicMap.get(entry.topic) || {};
          row[year] = row[year] ? `${row[year]}, ${entry.questions}` : entry.questions;
          topicMap.set(entry.topic, row);
        }
      }
    }

    const q = searchQuery.trim().toLowerCase();
    return Array.from(topicMap.entries())
      .filter(
        ([topic]) =>
          !q ||
          topic.toLowerCase().includes(q) ||
          getTopicDisplayName(topic, "zh").toLowerCase().includes(q)
      )
      .map(([topic, cells]) => ({
        topic,
        cells,
        freq: matrixYears.filter(y => Boolean(cells[y])).length,
      }))
      .sort((a, b) => getTopicSortKey(a.topic) - getTopicSortKey(b.topic));
  }, [dseData, matrixPaper, matrixYears, searchQuery]);

  const markUnit = lang === "zh" ? "分" : "marks";
  const hasMultiPaperInTopic =
    selectedTopic !== null &&
    selectedTopic.papers.includes("paper1") &&
    selectedTopic.papers.includes("paper2");

  const masterHeader = (
    <div className="space-y-2">
      <div className="flex items-center justify-between gap-2">
        <div>
          <h1 className="font-display font-bold text-sm text-slate-900 leading-tight">
            {lang === "zh" ? "課題難度排名與歷年趨勢" : "Topic Difficulty & Trends"}
          </h1>
          <p className="text-[11px] text-slate-500">
            {lang === "zh"
              ? `共 ${filteredTopics.length} 個課題 · 零重複子題配對`
              : `${filteredTopics.length} topics · Deduplicated sub-part match`}
          </p>
        </div>
        <span
          className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-teal-50 border border-teal-200 text-teal-700 font-mono text-[10px] font-bold"
          title={
            lang === "zh"
              ? `卷一配對率 ${analytics.matchStats.paper1.matchRate.toFixed(1)}% · M2配對率 ${analytics.matchStats.m2.matchRate.toFixed(1)}%`
              : `P1 match ${analytics.matchStats.paper1.matchRate.toFixed(1)}% · M2 match ${analytics.matchStats.m2.matchRate.toFixed(1)}%`
          }
        >
          <CheckCircle2 className="w-3 h-3" />
          {analytics.matchStats.combinedRate.toFixed(1)}%
        </span>
      </div>

      {/* Mode Switcher */}
      <div className="grid grid-cols-2 gap-1 p-0.5 rounded-lg bg-slate-100 text-[11px] font-semibold">
        <button
          type="button"
          onClick={() => setViewMode("ranking")}
          className={`flex items-center justify-center gap-1.5 py-1 rounded-md transition-all ${
            viewMode === "ranking"
              ? "bg-white text-teal-700 shadow-xs"
              : "text-slate-500 hover:text-slate-800"
          }`}
        >
          <BarChart3 className="w-3.5 h-3.5" />
          {lang === "zh" ? "難度排名與趨勢" : "Ranking & Trends"}
        </button>
        <button
          type="button"
          onClick={() => setViewMode("matrix")}
          className={`flex items-center justify-center gap-1.5 py-1 rounded-md transition-all ${
            viewMode === "matrix"
              ? "bg-white text-teal-700 shadow-xs"
              : "text-slate-500 hover:text-slate-800"
          }`}
        >
          <Grid3X3 className="w-3.5 h-3.5" />
          {lang === "zh" ? "歷屆出題矩陣" : "Topic Matrix"}
        </button>
      </div>

      {/* Paper Filter Pills */}
      <div className="grid grid-cols-4 gap-1 p-0.5 rounded-lg bg-slate-100 text-[11px] font-semibold">
        {(
          [
            { id: "all", zh: "全部", en: "All" },
            { id: "paper1", zh: "卷一", en: "P1" },
            { id: "paper2", zh: "卷二", en: "P2" },
            { id: "m2", zh: "M2", en: "M2" },
          ] as const
        ).map(opt => (
          <button
            key={opt.id}
            type="button"
            onClick={() => setPaperScope(opt.id)}
            className={`py-1 rounded-md transition-all ${
              paperScope === opt.id
                ? "bg-white text-teal-700 shadow-xs"
                : "text-slate-500 hover:text-slate-800"
            }`}
          >
            {lang === "zh" ? opt.zh : opt.en}
          </button>
        ))}
      </div>

      {/* Search + Sort */}
      <div className="flex items-center gap-1.5">
        <div className="relative flex-1 min-w-0">
          <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={searchQuery}
            onChange={e => setSearchQuery(e.target.value)}
            placeholder={lang === "zh" ? "搜尋課題名稱..." : "Search topic..."}
            className="w-full pl-7 pr-2.5 py-1 text-xs rounded-lg border border-slate-200 bg-slate-50/70 focus:bg-white focus:outline-none focus:ring-2 focus:ring-teal-500/25 focus:border-teal-400"
          />
        </div>

        <select
          value={sortMode}
          onChange={e => setSortMode(e.target.value as SortMode)}
          className="px-2 py-1 text-xs font-semibold rounded-lg border border-slate-200 bg-white text-slate-700 focus:outline-none focus:ring-2 focus:ring-teal-500/25"
          aria-label={lang === "zh" ? "排序方式" : "Sort order"}
        >
          <option value="hardest">{lang === "zh" ? "最難優先" : "Hardest"}</option>
          <option value="easiest">{lang === "zh" ? "最易優先" : "Easiest"}</option>
          <option value="frequency">{lang === "zh" ? "高頻優先" : "Most Freq"}</option>
        </select>
      </div>
    </div>
  );

  const masterBody = (
    <div className="divide-y divide-slate-100">
      {filteredTopics.map((item, idx) => {
        const isSelected = selectedTopic?.topic === item.topic && viewMode === "ranking";
        return (
          <button
            key={item.topic}
            type="button"
            onClick={() => {
              setSelectedTopicName(item.topic);
              if (viewMode !== "ranking") setViewMode("ranking");
            }}
            className={`w-full text-left px-3.5 py-2.5 transition-colors flex flex-col gap-1.5 ${
              isSelected
                ? "bg-teal-50/90 border-l-[3px] border-l-teal-600 pl-[11px]"
                : "hover:bg-slate-50 border-l-[3px] border-l-transparent pl-[11px]"
            }`}
          >
            <div className="flex items-start justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <span
                  className={`w-5 h-5 rounded-md flex items-center justify-center font-mono text-[10px] font-bold shrink-0 ${
                    idx < 3
                      ? "bg-rose-100 text-rose-700"
                      : idx < 8
                      ? "bg-amber-100 text-amber-700"
                      : "bg-slate-100 text-slate-500"
                  }`}
                >
                  {idx + 1}
                </span>
                <span className="text-xs font-semibold text-slate-800 truncate">
                  {getTopicDisplayName(item.topic, lang)}
                </span>
              </div>
              <div className="flex items-center gap-1 shrink-0">
                {item.trend === "down" && (
                  <TrendingDown className="w-3.5 h-3.5 text-rose-500" />
                )}
                {item.trend === "up" && (
                  <TrendingUp className="w-3.5 h-3.5 text-emerald-500" />
                )}
              </div>
            </div>

            <div className="flex items-center justify-between text-[10px] text-slate-500 pl-7">
              <span className="font-mono">
                {item.totalQuestions}{lang === "zh" ? " 題" : " Q"} · {item.yearsAppeared}
                {lang === "zh" ? " 年" : " yrs"}
              </span>
              <div className="flex items-center gap-1">
                {item.papers.map(p => (
                  <span
                    key={p}
                    className={`px-1.5 py-0.2 rounded text-[9px] font-bold ${
                      p === "paper1"
                        ? "bg-sky-100 text-sky-700"
                        : p === "paper2"
                        ? "bg-amber-100 text-amber-700"
                        : "bg-violet-100 text-violet-700"
                    }`}
                  >
                    {p === "paper1" ? "P1" : p === "paper2" ? "P2" : "M2"}
                  </span>
                ))}
              </div>
            </div>

            <div className="pl-7">
              <PerformanceBar value={item.avgScore} />
            </div>
          </button>
        );
      })}
      {filteredTopics.length === 0 && (
        <div className="py-10 text-center text-xs text-slate-400">
          {lang === "zh" ? "找不到相關課題" : "No matching topics"}
        </div>
      )}
    </div>
  );

  const detail =
    viewMode === "matrix" ? (
      <div className="rounded-xl bg-white border border-slate-200/90 shadow-xs p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="font-display font-bold text-sm text-slate-900 flex items-center gap-1.5">
              <Grid3X3 className="w-4 h-4 text-teal-600" />
              {lang === "zh"
                ? `歷屆課題出題矩陣 — ${matrixPaper === "paper1" ? "必修卷一" : matrixPaper === "paper2" ? "必修卷二 MC" : "延伸 M2"}`
                : `Topic-Year Matrix — ${matrixPaper === "paper1" ? "Paper 1" : matrixPaper === "paper2" ? "Paper 2 MC" : "M2"}`}
            </h2>
            <p className="text-xs text-slate-500">
              {lang === "zh"
                ? "點擊任何課題列即可切換查看其歷年得分趨勢與完整題目清單"
                : "Click any topic row to inspect its historical performance trend and questions"}
            </p>
          </div>
          <div className="flex items-center gap-1 p-0.5 rounded-lg bg-slate-100 text-xs font-semibold">
            {(["paper1", "paper2", "m2"] as const).map(p => (
              <button
                key={p}
                type="button"
                onClick={() => setPaperScope(p)}
                className={`px-2.5 py-1 rounded-md transition-all ${
                  matrixPaper === p
                    ? "bg-white text-teal-700 shadow-xs"
                    : "text-slate-500 hover:text-slate-800"
                }`}
              >
                {p === "paper1" ? (lang === "zh" ? "卷一" : "P1") : p === "paper2" ? (lang === "zh" ? "卷二" : "P2") : "M2"}
              </button>
            ))}
          </div>
        </div>

        <div className="overflow-x-auto border border-slate-200/80 rounded-lg">
          <table className="w-full text-[11px] border-collapse">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200">
                <th className="sticky left-0 z-20 bg-slate-50 px-3 py-2 text-left font-bold text-slate-700 border-r border-slate-200 min-w-[165px]">
                  {lang === "zh" ? "課題" : "Topic"}
                </th>
                <th className="px-2 py-2 text-center font-bold text-slate-500 border-r border-slate-200">
                  {lang === "zh" ? "年" : "#"}
                </th>
                {matrixYears.map(y => (
                  <th key={y} className="px-1.5 py-2 text-center font-mono font-semibold text-slate-600 min-w-[42px]">
                    {y.slice(-2)}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {matrixRows.map(row => (
                <tr
                  key={row.topic}
                  onClick={() => {
                    setSelectedTopicName(row.topic);
                    setViewMode("ranking");
                  }}
                  className="hover:bg-teal-50/40 cursor-pointer transition-colors group"
                >
                  <td className="sticky left-0 z-10 bg-white group-hover:bg-teal-50/40 px-3 py-2 font-medium text-slate-800 border-r border-slate-200 max-w-[200px] truncate">
                    {getTopicDisplayName(row.topic, lang)}
                  </td>
                  <td className="px-2 py-2 text-center border-r border-slate-200">
                    <span
                      className={`inline-flex items-center justify-center w-5 h-5 rounded-full font-mono text-[10px] font-bold ${
                        row.freq >= 12
                          ? "bg-teal-100 text-teal-800"
                          : row.freq >= 7
                          ? "bg-sky-100 text-sky-700"
                          : "bg-slate-100 text-slate-600"
                      }`}
                    >
                      {row.freq}
                    </span>
                  </td>
                  {matrixYears.map(y => {
                    const cell = row.cells[y];
                    return (
                      <td
                        key={y}
                        className={`px-1 py-1.5 text-center font-mono text-[10px] ${
                          cell ? "bg-teal-50/80 text-teal-900 font-semibold" : "text-slate-300"
                        }`}
                      >
                        {cell || "·"}
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    ) : selectedTopic ? (
      <>
        {/* 1. Selected Topic Deep-Dive Header */}
        <div className="rounded-xl bg-white border border-slate-200/90 shadow-xs overflow-hidden">
          <div className="px-4 py-3 border-b border-slate-100 bg-gradient-to-r from-teal-50/80 via-white to-white flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="font-display font-bold text-base text-slate-900">
                {getTopicDisplayName(selectedTopic.topic, lang)}
              </h2>
              {lang === "zh" && getTopicDisplayName(selectedTopic.topic, "zh") !== selectedTopic.topic && (
                <p className="text-xs text-slate-500">{selectedTopic.topic}</p>
              )}
            </div>
            <div className="flex items-center gap-1.5">
              <span
                className={`px-2.5 py-0.5 rounded-md border text-xs font-bold ${
                  getDifficultyMeta(selectedTopic.avgScore, lang).badgeClass
                }`}
              >
                {getDifficultyMeta(selectedTopic.avgScore, lang).label}
              </span>
              {selectedTopic.trend === "down" && (
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-rose-50 border border-rose-200 text-rose-700 text-xs font-semibold">
                  <TrendingDown className="w-3.5 h-3.5" />
                  {lang === "zh" ? "近年趨難" : "Harder recently"}
                </span>
              )}
              {selectedTopic.trend === "up" && (
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-emerald-50 border border-emerald-200 text-emerald-700 text-xs font-semibold">
                  <TrendingUp className="w-3.5 h-3.5" />
                  {lang === "zh" ? "近年回升" : "Improving"}
                </span>
              )}
            </div>
          </div>

          <div className="p-4 grid grid-cols-2 sm:grid-cols-4 gap-2.5">
            <div className="rounded-lg border border-slate-200/80 bg-slate-50/70 p-2.5">
              <div className="text-[11px] text-slate-500 font-medium">
                {lang === "zh" ? "歷年去重平均得分率" : "Deduplicated Avg"}
              </div>
              <div
                className={`font-mono font-bold text-xl mt-0.5 ${
                  getDifficultyMeta(selectedTopic.avgScore, lang).textClass
                }`}
              >
                {selectedTopic.avgScore.toFixed(1)}%
              </div>
            </div>
            <div className="rounded-lg border border-slate-200/80 bg-slate-50/70 p-2.5">
              <div className="text-[11px] text-slate-500 font-medium">
                {lang === "zh" ? "獨立題目數 (子題數)" : "Distinct Qs (Parts)"}
              </div>
              <div className="font-mono font-bold text-xl text-slate-900 mt-0.5">
                {selectedTopic.totalQuestions}{" "}
                <span className="text-xs font-normal text-slate-400">
                  ({selectedTopic.totalSubParts})
                </span>
              </div>
            </div>
            <div className="rounded-lg border border-slate-200/80 bg-slate-50/70 p-2.5">
              <div className="text-[11px] text-slate-500 font-medium">
                {lang === "zh" ? "出題年份覆蓋" : "Years Appeared"}
              </div>
              <div className="font-mono font-bold text-xl text-teal-700 mt-0.5">
                {selectedTopic.yearsAppeared}{" "}
                <span className="text-xs font-normal text-slate-400">
                  {lang === "zh" ? "年" : "yrs"}
                </span>
              </div>
            </div>
            <div className="rounded-lg border border-teal-200/80 bg-teal-50/60 p-2.5">
              <div className="text-[11px] text-teal-700 font-medium">
                {selectedTopic.totalFullMarks > 0
                  ? lang === "zh" ? "長題目累計分值" : "Long-Q Total Marks"
                  : lang === "zh" ? "子題精準配對率" : "Parser Match Rate"}
              </div>
              <div className="font-mono font-bold text-xl text-teal-800 mt-0.5">
                {selectedTopic.totalFullMarks > 0
                  ? `${selectedTopic.totalFullMarks} ${markUnit}`
                  : `${analytics.matchStats.combinedRate.toFixed(1)}%`}
              </div>
            </div>
          </div>
        </div>

        {/* 2. Multi-Year Historical Scoring Trend Chart */}
        {selectedTopic.yearScores.length >= 2 && (
          <div className="rounded-xl bg-white border border-slate-200/90 shadow-xs p-4">
            <h3 className="font-display font-bold text-sm text-slate-900 mb-3 flex items-center gap-1.5">
              <TrendingUp className="w-4 h-4 text-teal-600" />
              {lang === "zh"
                ? "歷年得分率走勢（按 (年份, 題號) 去重及分值加權）"
                : "Historical Score Rate Trend (Deduplicated & Mark-Weighted)"}
            </h3>
            <div className="h-56 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart
                  data={selectedTopic.yearScores}
                  margin={{ top: 8, right: 16, left: -12, bottom: 2 }}
                >
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                  <XAxis dataKey="year" tick={{ fontSize: 10, fill: "#64748b" }} tickLine={false} />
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
                      boxShadow: "0 6px 18px rgba(15,23,42,0.08)",
                    }}
                    formatter={(val: number, name: string) => [`${val}%`, name]}
                    labelFormatter={l => `${l} DSE`}
                  />
                  <ReferenceLine
                    y={50}
                    stroke="#94a3b8"
                    strokeDasharray="4 4"
                    strokeWidth={1.2}
                  />
                  {hasMultiPaperInTopic ? (
                    <>
                      <Legend wrapperStyle={{ fontSize: "11px" }} />
                      <Line
                        type="monotone"
                        dataKey="p1Avg"
                        name={lang === "zh" ? "卷一加權" : "Paper 1"}
                        stroke="#0284c7"
                        strokeWidth={2.5}
                        connectNulls
                        dot={{ r: 4, fill: "#0284c7", stroke: "#fff", strokeWidth: 1.5 }}
                      />
                      <Line
                        type="monotone"
                        dataKey="p2Avg"
                        name={lang === "zh" ? "卷二 MC" : "Paper 2 MC"}
                        stroke="#d97706"
                        strokeWidth={2.5}
                        connectNulls
                        dot={{ r: 4, fill: "#d97706", stroke: "#fff", strokeWidth: 1.5 }}
                      />
                    </>
                  ) : (
                    <Line
                      type="monotone"
                      dataKey="avg"
                      name={lang === "zh" ? "平均得分率" : "Avg Score Rate"}
                      stroke={selectedTopic.papers.includes("m2") ? "#7c3aed" : "#0d9488"}
                      strokeWidth={2.5}
                      dot={{
                        r: 4,
                        fill: selectedTopic.papers.includes("m2") ? "#7c3aed" : "#0d9488",
                        stroke: "#fff",
                        strokeWidth: 1.5,
                      }}
                    />
                  )}
                </LineChart>
              </ResponsiveContainer>
            </div>
          </div>
        )}

        {/* 3. Chronological Question Records */}
        <div className="rounded-xl bg-white border border-slate-200/90 shadow-xs p-4">
          <div className="flex items-center justify-between mb-3">
            <h3 className="font-display font-bold text-sm text-slate-900 flex items-center gap-1.5">
              <Layers className="w-4 h-4 text-teal-600" />
              {lang === "zh"
                ? `歷年相關題目明細（已按題號去重，共 ${selectedTopic.records.length} 題）`
                : `Historical Questions (${selectedTopic.records.length} deduplicated)`}
            </h3>
            <span className="text-[11px] text-slate-400">
              {lang === "zh" ? "點擊年份可跳至該卷" : "Click year to inspect"}
            </span>
          </div>

          <div className="divide-y divide-slate-100">
            {selectedTopic.records.map((rec, idx) => {
              const targetHref = `/${rec.paper}/${rec.year}`;
              return (
                <div
                  key={`${rec.paper}-${rec.year}-${rec.baseNo}-${idx}`}
                  className="py-2.5 flex flex-wrap sm:flex-nowrap items-center gap-2.5"
                >
                  <Link
                    href={targetHref}
                    className="inline-flex items-center gap-0.5 px-2 py-0.5 rounded-md bg-slate-100 hover:bg-teal-100 text-slate-700 hover:text-teal-800 font-mono text-xs font-bold shrink-0 transition-colors"
                  >
                    {rec.year}
                    <ArrowUpRight className="w-3 h-3" />
                  </Link>
                  <span
                    className={`px-1.5 py-0.5 rounded text-[10px] font-bold shrink-0 ${
                      rec.paper === "paper1"
                        ? "bg-sky-100 text-sky-700"
                        : rec.paper === "paper2"
                        ? "bg-amber-100 text-amber-700"
                        : "bg-violet-100 text-violet-700"
                    }`}
                  >
                    {rec.paper === "paper1"
                      ? lang === "zh" ? "卷一" : "P1"
                      : rec.paper === "paper2"
                      ? lang === "zh" ? "卷二" : "P2"
                      : "M2"}
                  </span>
                  <span className="font-mono text-xs font-semibold text-slate-800 min-w-[96px] shrink-0">
                    {rec.question}
                  </span>
                  {rec.answer && (
                    <span className="inline-flex items-center justify-center w-5 h-5 rounded-full bg-emerald-100 text-emerald-700 font-mono text-[11px] font-bold shrink-0">
                      {rec.answer}
                    </span>
                  )}
                  {typeof rec.fullMarks === "number" && rec.fullMarks > 0 && (
                    <span className="font-mono text-[11px] text-slate-400 shrink-0">
                      {rec.meanMarks?.toFixed(1)}/{rec.fullMarks}{lang === "zh" ? "分" : "m"}
                    </span>
                  )}
                  <div className="flex-1 min-w-[120px]">
                    <PerformanceBar value={rec.performance} />
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </>
    ) : (
      <div className="py-16 text-center text-sm text-slate-400">
        {lang === "zh" ? "請從左側選擇課題" : "Select a topic from the left"}
      </div>
    );

  return (
    <StudioShell
      masterHeader={masterHeader}
      masterBody={masterBody}
      detail={detail}
      accent="teal"
    />
  );
}
