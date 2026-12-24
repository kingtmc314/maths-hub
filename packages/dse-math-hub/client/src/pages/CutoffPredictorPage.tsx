import { useLanguage } from "@/contexts/LanguageContext";
import { useMemo, useState } from "react";
import {
  Award,
  TrendingUp,
  Target,
  Sparkles,
  Calculator,
  CheckCircle2,
  ArrowUpCircle,
  Sliders,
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
import { useDseData } from "@/contexts/DseDataContext";
import {
  M2_MAX,
  PAPER1_MAX,
  PAPER2_MAX,
  clamp,
  predictCompulsoryAcrossYears,
  predictM2AcrossYears,
  type CompulsoryCutoffRow,
  type DseGrade,
  type M2CutoffRow,
} from "@/lib/cutoffPredictor";
import LatexRenderer from "@/components/LatexRenderer";
import { StudioShell } from "@/components/StudioShell";

type CourseMode = "compulsory" | "m2";

const GRADE_STYLE: Record<
  DseGrade,
  { badge: string; ring: string; soft: string; text: string }
> = {
  "5**": {
    badge: "bg-gradient-to-br from-amber-400 via-yellow-500 to-orange-500 text-white shadow-md shadow-amber-500/25",
    ring: "ring-amber-300",
    soft: "bg-amber-50 border-amber-200 text-amber-800",
    text: "text-amber-600",
  },
  "5*": {
    badge: "bg-gradient-to-br from-indigo-500 to-violet-600 text-white shadow-md shadow-indigo-500/25",
    ring: "ring-indigo-300",
    soft: "bg-indigo-50 border-indigo-200 text-indigo-800",
    text: "text-indigo-600",
  },
  "5": {
    badge: "bg-gradient-to-br from-sky-500 to-blue-600 text-white shadow-md shadow-sky-500/25",
    ring: "ring-sky-300",
    soft: "bg-sky-50 border-sky-200 text-sky-800",
    text: "text-sky-600",
  },
  "4": {
    badge: "bg-gradient-to-br from-teal-500 to-emerald-600 text-white shadow-sm",
    ring: "ring-teal-300",
    soft: "bg-teal-50 border-teal-200 text-teal-800",
    text: "text-teal-600",
  },
  "3": {
    badge: "bg-emerald-600 text-white shadow-sm",
    ring: "ring-emerald-200",
    soft: "bg-emerald-50 border-emerald-200 text-emerald-800",
    text: "text-emerald-600",
  },
  "2": {
    badge: "bg-slate-600 text-white",
    ring: "ring-slate-300",
    soft: "bg-slate-100 border-slate-200 text-slate-700",
    text: "text-slate-600",
  },
  "1": {
    badge: "bg-orange-600 text-white",
    ring: "ring-orange-200",
    soft: "bg-orange-50 border-orange-200 text-orange-800",
    text: "text-orange-600",
  },
  "U": {
    badge: "bg-rose-600 text-white",
    ring: "ring-rose-200",
    soft: "bg-rose-50 border-rose-200 text-rose-800",
    text: "text-rose-600",
  },
};

const COMPULSORY_PRESETS = [
  { labelZh: "Lv 5**", labelEn: "5**", p1: 98, p2: 42 },
  { labelZh: "Lv 5*", labelEn: "5*", p1: 90, p2: 39 },
  { labelZh: "Lv 5", labelEn: "5", p1: 82, p2: 36 },
  { labelZh: "Lv 4", labelEn: "4", p1: 68, p2: 29 },
  { labelZh: "Lv 3", labelEn: "3", p1: 52, p2: 23 },
  { labelZh: "Lv 2", labelEn: "2", p1: 36, p2: 16 },
];

const M2_PRESETS = [
  { labelZh: "Lv 5**", labelEn: "5**", score: 88 },
  { labelZh: "Lv 5*", labelEn: "5*", score: 76 },
  { labelZh: "Lv 5", labelEn: "5", score: 65 },
  { labelZh: "Lv 4", labelEn: "4", score: 52 },
  { labelZh: "Lv 3", labelEn: "3", score: 41 },
  { labelZh: "Lv 2", labelEn: "2", score: 28 },
];

export default function CutoffPredictorPage() {
  const { data: dseData } = useDseData();
  const { lang } = useLanguage();

  const [course, setCourse] = useState<CourseMode>("compulsory");
  const [p1Score, setP1Score] = useState<number>(82);
  const [p2Score, setP2Score] = useState<number>(36);
  const [m2Score, setM2Score] = useState<number>(72);
  const [refYearKey, setRefYearKey] = useState<string>("latest");

  const compulsoryCutoffs = useMemo(
    () => (dseData.cutoff as CompulsoryCutoffRow[]) || [],
    [dseData.cutoff]
  );
  const m2Cutoffs = useMemo(
    () => (dseData.m2_cutoff as M2CutoffRow[]) || [],
    [dseData.m2_cutoff]
  );

  const compulsoryPred = useMemo(
    () => predictCompulsoryAcrossYears(p1Score, p2Score, compulsoryCutoffs),
    [p1Score, p2Score, compulsoryCutoffs]
  );

  const m2Pred = useMemo(
    () => predictM2AcrossYears(m2Score, m2Cutoffs),
    [m2Score, m2Cutoffs]
  );

  const activeYears = course === "compulsory" ? compulsoryPred.years : m2Pred.years;
  const firstYear = activeYears[0]?.year ?? 2012;
  const latestYearObj = activeYears[activeYears.length - 1];
  const latestYear = latestYearObj?.year ?? 2026;
  const yearRangeLabel = `${firstYear}–${latestYear}`;
  const studentScorePct =
    course === "compulsory" ? compulsoryPred.breakdown.weightedPct : m2Pred.score;

  // Determine active reference year prediction (latest, average, or specific historical year)
  const activeReference = useMemo(() => {
    if (refYearKey === "avg") {
      return {
        label: lang === "zh" ? "歷年平均標準" : "Historical Average",
        thresholds:
          course === "compulsory"
            ? compulsoryPred.averageThresholds
            : m2Pred.averageThresholds,
        gap:
          course === "compulsory"
            ? compulsoryPred.averagePrediction
            : m2Pred.averagePrediction,
      };
    }
    const targetYear =
      refYearKey === "latest"
        ? latestYearObj
        : activeYears.find(y => String(y.year) === refYearKey) || latestYearObj;

    if (!targetYear) {
      return {
        label: "—",
        thresholds: compulsoryPred.averageThresholds,
        gap: compulsoryPred.averagePrediction,
      };
    }
    return {
      label: `${targetYear.year} DSE`,
      thresholds: targetYear.thresholds,
      gap: targetYear.gap,
    };
  }, [refYearKey, course, activeYears, latestYearObj, compulsoryPred, m2Pred, lang]);

  // Multi-year Cutoff Chart Data (raw reported cutoffs for clean transparency)
  const cutoffChartData = useMemo(() => {
    if (course === "compulsory") {
      return [...compulsoryCutoffs]
        .sort((a, b) => a.year - b.year)
        .map(row => ({
          year: String(row.year),
          lv5ss: Math.round(row["Lv 5** Cut-off %"] * 1000) / 10,
          lv5s: Math.round(row["Lv 5* Cut-off %"] * 1000) / 10,
          lv5: Math.round(row["Lv 5 Cut-off %"] * 1000) / 10,
          lv4: Math.round(row["Lv 4 Cut-off %"] * 1000) / 10,
          lv3: Math.round(row["Lv 3 Cut-off %"] * 1000) / 10,
          lv2: Math.round(row["Lv 2 Cut-off %"] * 1000) / 10,
        }));
    }
    return [...m2Cutoffs]
      .sort((a, b) => a.year - b.year)
      .map(row => ({
        year: String(row.year),
        lv5ss: row["Lv 5** Min"] ?? null,
        lv5s: row["Lv 5* Min"] ?? null,
        lv5: row["Lv 5 Min"] ?? null,
        lv4: row["Lv 4 Min"] ?? null,
        lv3: row["Lv 3 Min"] ?? null,
        lv2: row["Lv 2 Min"] ?? null,
      }));
  }, [course, compulsoryCutoffs, m2Cutoffs]);

  // Distribution summary across all historical years
  const gradeDistribution = useMemo(() => {
    const counts = new Map<DseGrade, number>();
    for (const y of activeYears) {
      counts.set(y.grade, (counts.get(y.grade) || 0) + 1);
    }
    return Array.from(counts.entries()).sort((a, b) => b[1] - a[1]);
  }, [activeYears]);

  // Summary min / avg / max table for Lv 2..5**
  const bandStats = useMemo(() => {
    const keys: Array<{ key: "lv5ss" | "lv5s" | "lv5" | "lv4" | "lv3" | "lv2"; label: DseGrade }> = [
      { key: "lv5ss", label: "5**" },
      { key: "lv5s", label: "5*" },
      { key: "lv5", label: "5" },
      { key: "lv4", label: "4" },
      { key: "lv3", label: "3" },
      { key: "lv2", label: "2" },
    ];
    return keys.map(({ key, label }) => {
      const vals = cutoffChartData
        .map(r => r[key])
        .filter((v): v is number => typeof v === "number" && Number.isFinite(v));
      const latest = vals[vals.length - 1] ?? 0;
      const min = vals.length ? Math.min(...vals) : 0;
      const max = vals.length ? Math.max(...vals) : 0;
      const avg = vals.length ? vals.reduce((s, v) => s + v, 0) / vals.length : 0;
      return { grade: label, latest, min, avg, max };
    });
  }, [cutoffChartData]);

  const liveKatexFormula =
    course === "compulsory"
      ? `S = 65\\%\\times\\frac{${compulsoryPred.breakdown.p1Score}}{105} + 35\\%\\times\\frac{${compulsoryPred.breakdown.p2Score}}{45} = ${compulsoryPred.breakdown.p1ContribPct.toFixed(1)}\\% + ${compulsoryPred.breakdown.p2ContribPct.toFixed(1)}\\% = \\mathbf{${compulsoryPred.breakdown.weightedPct.toFixed(1)}\\%}`
      : `S_{\\text{M2}} = \\frac{${m2Pred.score}}{100} = \\mathbf{${m2Pred.score.toFixed(1)}\\%}`;

  const currentStyle = GRADE_STYLE[activeReference.gap.currentGrade];
  const markUnit = lang === "zh" ? "分" : "marks";

  const masterHeader = (
    <div className="space-y-2">
      <div className="flex items-center justify-between gap-2">
        <div>
          <h1 className="font-display font-bold text-sm text-slate-900 leading-tight flex items-center gap-1.5">
            <Award className="w-4 h-4 text-indigo-600" />
            {lang === "zh" ? "HKDSE 等級分數線預測器" : "HKDSE Grade Cutoff Predictor"}
          </h1>
          <p className="text-[11px] text-slate-500">
            {lang === "zh"
              ? `即時按官方權重換算分數並對照 ${yearRangeLabel} 歷屆等級線`
              : `Live official weighted score mapped to ${yearRangeLabel} cutoffs`}
          </p>
        </div>
      </div>

      {/* Course Toggle */}
      <div className="grid grid-cols-2 gap-1 p-0.5 rounded-lg bg-slate-100 text-xs font-semibold">
        <button
          type="button"
          onClick={() => setCourse("compulsory")}
          className={`py-1.5 px-2 rounded-md transition-all ${
            course === "compulsory"
              ? "bg-white text-indigo-700 shadow-xs"
              : "text-slate-500 hover:text-slate-800"
          }`}
        >
          {lang === "zh" ? "必修 Compulsory (P1+P2)" : "Compulsory (P1+P2)"}
        </button>
        <button
          type="button"
          onClick={() => setCourse("m2")}
          className={`py-1.5 px-2 rounded-md transition-all ${
            course === "m2"
              ? "bg-white text-violet-700 shadow-xs"
              : "text-slate-500 hover:text-slate-800"
          }`}
        >
          {lang === "zh" ? "延伸單元二 M2 (/100)" : "Extended M2 (/100)"}
        </button>
      </div>
    </div>
  );

  const masterBody = (
    <div className="p-3.5 space-y-3.5">
      {/* Quick Target Presets */}
      <div>
        <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400 mb-1.5 flex items-center gap-1">
          <Sliders className="w-3 h-3" />
          {lang === "zh" ? "快速分數預設" : "Quick Presets"}
        </div>
        <div className="grid grid-cols-6 gap-1">
          {course === "compulsory"
            ? COMPULSORY_PRESETS.map(p => (
                <button
                  key={p.labelEn}
                  type="button"
                  onClick={() => {
                    setP1Score(p.p1);
                    setP2Score(p.p2);
                  }}
                  className="py-1 rounded-md border border-slate-200 bg-slate-50 hover:bg-indigo-50 hover:border-indigo-300 hover:text-indigo-700 font-mono text-[11px] font-bold text-slate-700 transition-colors"
                >
                  {p.labelEn}
                </button>
              ))
            : M2_PRESETS.map(p => (
                <button
                  key={p.labelEn}
                  type="button"
                  onClick={() => setM2Score(p.score)}
                  className="py-1 rounded-md border border-slate-200 bg-slate-50 hover:bg-violet-50 hover:border-violet-300 hover:text-violet-700 font-mono text-[11px] font-bold text-slate-700 transition-colors"
                >
                  {p.labelEn}
                </button>
              ))}
        </div>
      </div>

      {/* Score Sliders + Numeric Inputs */}
      {course === "compulsory" ? (
        <div className="space-y-3 rounded-xl border border-slate-200/80 bg-slate-50/60 p-3">
          {/* Paper 1 Slider */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <label
                htmlFor="p1-score-input"
                className="text-xs font-bold text-slate-800 flex items-center gap-1.5"
              >
                <span className="w-2 h-2 rounded-full bg-sky-600" />
                {lang === "zh" ? "卷一 Paper 1（佔 65%）" : "Paper 1 (65% weight)"}
              </label>
              <div className="flex items-center gap-1">
                <input
                  id="p1-score-input"
                  type="number"
                  min={0}
                  max={PAPER1_MAX}
                  value={p1Score}
                  onChange={e => setP1Score(clamp(Number(e.target.value), 0, PAPER1_MAX))}
                  className="w-14 px-1.5 py-0.5 text-right font-mono font-bold text-xs rounded-md border border-slate-300 bg-white text-sky-700 focus:outline-none focus:ring-2 focus:ring-sky-500/30"
                />
                <span className="font-mono text-xs text-slate-400">/ {PAPER1_MAX}</span>
              </div>
            </div>
            <input
              type="range"
              min={0}
              max={PAPER1_MAX}
              step={1}
              value={p1Score}
              onChange={e => setP1Score(Number(e.target.value))}
              aria-label={lang === "zh" ? "卷一分數" : "Paper 1 score"}
              className="w-full accent-sky-600 h-2 bg-slate-200 rounded-lg cursor-pointer"
            />
            <div className="flex justify-between text-[10px] font-mono text-slate-500">
              <span>{((p1Score / PAPER1_MAX) * 100).toFixed(1)}% raw</span>
              <span className="text-sky-700 font-semibold">
                +{compulsoryPred.breakdown.p1ContribPct.toFixed(1)}% {lang === "zh" ? "加權分" : "weighted"}
              </span>
            </div>
          </div>

          {/* Paper 2 Slider */}
          <div className="space-y-1.5 pt-2 border-t border-slate-200/70">
            <div className="flex items-center justify-between gap-2">
              <label
                htmlFor="p2-score-input"
                className="text-xs font-bold text-slate-800 flex items-center gap-1.5"
              >
                <span className="w-2 h-2 rounded-full bg-amber-500" />
                {lang === "zh" ? "卷二 MC（佔 35%）" : "Paper 2 MC (35% weight)"}
              </label>
              <div className="flex items-center gap-1">
                <input
                  id="p2-score-input"
                  type="number"
                  min={0}
                  max={PAPER2_MAX}
                  value={p2Score}
                  onChange={e => setP2Score(clamp(Number(e.target.value), 0, PAPER2_MAX))}
                  className="w-14 px-1.5 py-0.5 text-right font-mono font-bold text-xs rounded-md border border-slate-300 bg-white text-amber-700 focus:outline-none focus:ring-2 focus:ring-amber-500/30"
                />
                <span className="font-mono text-xs text-slate-400">/ {PAPER2_MAX}</span>
              </div>
            </div>
            <input
              type="range"
              min={0}
              max={PAPER2_MAX}
              step={1}
              value={p2Score}
              onChange={e => setP2Score(Number(e.target.value))}
              aria-label={lang === "zh" ? "卷二分數" : "Paper 2 MC score"}
              className="w-full accent-amber-500 h-2 bg-slate-200 rounded-lg cursor-pointer"
            />
            <div className="flex justify-between text-[10px] font-mono text-slate-500">
              <span>{((p2Score / PAPER2_MAX) * 100).toFixed(1)}% raw</span>
              <span className="text-amber-700 font-semibold">
                +{compulsoryPred.breakdown.p2ContribPct.toFixed(1)}% {lang === "zh" ? "加權分" : "weighted"}
              </span>
            </div>
          </div>

          {/* Stacked Weighted Progress Bar */}
          <div className="pt-1">
            <div className="h-2.5 w-full rounded-full bg-slate-200 overflow-hidden flex">
              <div
                className="h-full bg-sky-600 transition-all duration-200"
                style={{ width: `${compulsoryPred.breakdown.p1ContribPct}%` }}
              />
              <div
                className="h-full bg-amber-500 transition-all duration-200"
                style={{ width: `${compulsoryPred.breakdown.p2ContribPct}%` }}
              />
            </div>
          </div>
        </div>
      ) : (
        <div className="space-y-2 rounded-xl border border-violet-200/80 bg-violet-50/40 p-3">
          <div className="flex items-center justify-between gap-2">
            <label
              htmlFor="m2-score-input"
              className="text-xs font-bold text-slate-800 flex items-center gap-1.5"
            >
              <span className="w-2 h-2 rounded-full bg-violet-600" />
              {lang === "zh" ? "M2 卷面得分（滿分 100）" : "M2 Raw Score (out of 100)"}
            </label>
            <div className="flex items-center gap-1">
              <input
                id="m2-score-input"
                type="number"
                min={0}
                max={M2_MAX}
                value={m2Score}
                onChange={e => setM2Score(clamp(Number(e.target.value), 0, M2_MAX))}
                className="w-14 px-1.5 py-0.5 text-right font-mono font-bold text-xs rounded-md border border-violet-300 bg-white text-violet-700 focus:outline-none focus:ring-2 focus:ring-violet-500/30"
              />
              <span className="font-mono text-xs text-slate-400">/ {M2_MAX}</span>
            </div>
          </div>
          <input
            type="range"
            min={0}
            max={M2_MAX}
            step={1}
            value={m2Score}
            onChange={e => setM2Score(Number(e.target.value))}
            aria-label={lang === "zh" ? "M2 分數" : "M2 score"}
            className="w-full accent-violet-600 h-2 bg-violet-200/70 rounded-lg cursor-pointer"
          />
        </div>
      )}

      {/* Live KaTeX Formula Card */}
      <div className="rounded-xl border border-slate-200/90 bg-white px-3 py-2 shadow-2xs">
        <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400 mb-1 flex items-center gap-1">
          <Calculator className="w-3 h-3 text-indigo-500" />
          {lang === "zh" ? "即時加權公式" : "Live Weighted Formula"}
        </div>
        <div className="text-xs overflow-x-auto">
          <LatexRenderer latex={liveKatexFormula} displayMode={true} />
        </div>
      </div>

      {/* Predicted HKDSE Grade Hero + Reference Year Selector */}
      <div className="rounded-xl border border-slate-200/90 bg-white p-3.5 space-y-3 shadow-xs">
        <div className="flex items-center justify-between gap-2">
          <span className="text-xs font-bold text-slate-700 flex items-center gap-1">
            <Sparkles className="w-3.5 h-3.5 text-indigo-600" />
            {lang === "zh" ? "預測 HKDSE 等級" : "Predicted Grade"}
          </span>
          <select
            value={refYearKey}
            onChange={e => setRefYearKey(e.target.value)}
            className="px-2 py-0.5 rounded-md border border-slate-200 bg-slate-50 text-[11px] font-mono font-semibold text-slate-700 focus:outline-none focus:ring-2 focus:ring-indigo-500/25"
            aria-label={lang === "zh" ? "參考年份" : "Reference year"}
          >
            <option value="latest">
              {latestYearObj
                ? `${latestYearObj.year} (${lang === "zh" ? "最新" : "Latest"})`
                : "Latest"}
            </option>
            <option value="avg">{lang === "zh" ? "歷年平均" : "All-Yr Avg"}</option>
            {activeYears
              .slice()
              .reverse()
              .map(y => (
                <option key={y.year} value={String(y.year)}>
                  {y.year} DSE
                </option>
              ))}
          </select>
        </div>

        <div className="flex items-center gap-3.5">
          <div
            className={`w-16 h-16 rounded-2xl flex flex-col items-center justify-center shrink-0 ${currentStyle.badge}`}
          >
            <span className="text-[10px] font-semibold opacity-85 uppercase tracking-wider">
              Lv
            </span>
            <span className="font-display font-bold text-2xl leading-none">
              {activeReference.gap.currentGrade}
            </span>
          </div>
          <div className="min-w-0 flex-1">
            <div className="text-xs font-semibold text-slate-500">
              {activeReference.label} ·{" "}
              <span className="font-mono font-bold text-slate-900">
                {studentScorePct.toFixed(1)}%
              </span>
            </div>
            <div className="text-xs text-slate-600 mt-1">
              {activeReference.gap.nextGrade ? (
                lang === "zh" ? (
                  <>
                    高於現等級底線{" "}
                    <strong className="font-mono text-emerald-600">
                      +{activeReference.gap.safetyMarginPct.toFixed(1)}%
                    </strong>
                    ，距{" "}
                    <strong className="text-indigo-700">
                      Lv {activeReference.gap.nextGrade}
                    </strong>{" "}
                    差{" "}
                    <strong className="font-mono text-rose-600">
                      {activeReference.gap.pctGap.toFixed(1)}%
                    </strong>
                  </>
                ) : (
                  <>
                    <strong className="font-mono text-emerald-600">
                      +{activeReference.gap.safetyMarginPct.toFixed(1)}%
                    </strong>{" "}
                    above floor;{" "}
                    <strong className="font-mono text-rose-600">
                      {activeReference.gap.pctGap.toFixed(1)}%
                    </strong>{" "}
                    to <strong>Lv {activeReference.gap.nextGrade}</strong>
                  </>
                )
              ) : (
                <span className="inline-flex items-center gap-1 font-semibold text-amber-700">
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  {lang === "zh"
                    ? `已達最高 5**（高於底線 +${activeReference.gap.safetyMarginPct.toFixed(1)}%）`
                    : `Top 5** reached (+${activeReference.gap.safetyMarginPct.toFixed(1)}% safety margin)`}
                </span>
              )}
            </div>
          </div>
        </div>

        {/* Marks Needed for Next Grade Coach Card */}
        {activeReference.gap.nextGrade && (
          <div className="rounded-lg bg-indigo-50/70 border border-indigo-200/80 p-2.5 space-y-2">
            <div className="text-[11px] font-bold text-indigo-800 flex items-center gap-1">
              <ArrowUpCircle className="w-3.5 h-3.5" />
              {lang === "zh"
                ? `距離升上 Lv ${activeReference.gap.nextGrade}（${activeReference.gap.targetPct?.toFixed(1)}%）還差：`
                : `Marks needed to reach Lv ${activeReference.gap.nextGrade} (${activeReference.gap.targetPct?.toFixed(1)}%):`}
            </div>

            {course === "compulsory" ? (
              <div className="grid grid-cols-2 gap-2">
                <div className="rounded-lg bg-white border border-sky-200/80 px-2.5 py-2">
                  <div className="text-[10px] font-semibold text-sky-700">
                    {lang === "zh" ? "方案 A · 卷一加分" : "Option A · Paper 1"}
                  </div>
                  <div className="font-mono font-bold text-base text-slate-900 mt-0.5">
                    +{activeReference.gap.p1MarksNeeded}{" "}
                    <span className="text-xs font-normal text-slate-500">{markUnit}</span>
                  </div>
                  <div className="text-[10px] text-slate-400">
                    {activeReference.gap.p1Possible
                      ? lang === "zh"
                        ? `目標 ${p1Score + activeReference.gap.p1MarksNeeded}/105`
                        : `Target ${p1Score + activeReference.gap.p1MarksNeeded}/105`
                      : lang === "zh"
                      ? "需同時靠卷二補分"
                      : "Combine with P2"}
                  </div>
                </div>
                <div className="rounded-lg bg-white border border-amber-200/80 px-2.5 py-2">
                  <div className="text-[10px] font-semibold text-amber-700">
                    {lang === "zh" ? "方案 B · 卷二 MC" : "Option B · Paper 2"}
                  </div>
                  <div className="font-mono font-bold text-base text-slate-900 mt-0.5">
                    +{activeReference.gap.p2McNeeded}{" "}
                    <span className="text-xs font-normal text-slate-500">
                      {lang === "zh" ? "題 MC" : "MC Qs"}
                    </span>
                  </div>
                  <div className="text-[10px] text-slate-400">
                    {activeReference.gap.p2Possible
                      ? lang === "zh"
                        ? `目標 ${p2Score + activeReference.gap.p2McNeeded}/45`
                        : `Target ${p2Score + activeReference.gap.p2McNeeded}/45`
                      : lang === "zh"
                      ? "需同時靠卷一補分"
                      : "Combine with P1"}
                  </div>
                </div>
              </div>
            ) : (
              <div className="rounded-lg bg-white border border-violet-200/80 px-3 py-2 flex items-center justify-between">
                <span className="text-xs font-semibold text-violet-700">
                  {lang === "zh" ? "M2 卷面需多取" : "Additional M2 Marks"}
                </span>
                <span className="font-mono font-bold text-base text-slate-900">
                  +{activeReference.gap.m2MarksNeeded} {markUnit}
                  <span className="text-xs font-normal text-slate-400 ml-1">
                    (→ {Math.min(100, m2Score + activeReference.gap.m2MarksNeeded)}/100)
                  </span>
                </span>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );

  const detail = (
    <>
      {/* 1. Multi-Year Cutoff Trend Chart with Student Score Line Overlaid */}
      <div className="rounded-xl bg-white border border-slate-200/90 shadow-xs p-4">
        <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
          <div>
            <h2 className="font-display font-bold text-sm text-slate-900 flex items-center gap-1.5">
              <TrendingUp className="w-4 h-4 text-indigo-600" />
              {course === "compulsory"
                ? lang === "zh"
                  ? `歷屆必修部分等級分數線趨勢（${yearRangeLabel}）`
                  : `Historical Compulsory Grade Cut-off Trends (${yearRangeLabel})`
                : lang === "zh"
                ? `歷屆 M2 等級分數線趨勢（${yearRangeLabel}，滿分 100）`
                : `Historical M2 Grade Cut-off Trends (${yearRangeLabel}, /100)`}
            </h2>
            <p className="text-xs text-slate-500">
              {lang === "zh"
                ? `虛線為你的即時分數，直觀對照過去 ${activeYears.length} 年（含最新 ${latestYear} 年）等級線波幅`
                : `Dashed horizontal line overlays your live score against ${activeYears.length} years (incl. ${latestYear}) of cut-offs`}
            </p>
          </div>
          <span className="px-2.5 py-1 rounded-lg bg-rose-50 border border-rose-200 text-rose-700 font-mono text-xs font-bold flex items-center gap-1">
            <Target className="w-3.5 h-3.5" />
            {lang === "zh" ? "你的分數" : "Your Score"}: {studentScorePct.toFixed(1)}%
          </span>
        </div>

        <div className="h-64 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={cutoffChartData} margin={{ top: 10, right: 18, left: -12, bottom: 2 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
              <XAxis dataKey="year" tick={{ fontSize: 10, fill: "#64748b" }} tickLine={false} />
              <YAxis
                domain={[0, 100]}
                tick={{ fontSize: 10, fill: "#64748b" }}
                tickFormatter={v => (course === "compulsory" ? `${v}%` : `${v}`)}
                tickLine={false}
                axisLine={false}
              />
              <Tooltip
                contentStyle={{
                  backgroundColor: "#ffffff",
                  border: "1px solid #e2e8f0",
                  borderRadius: "10px",
                  fontSize: "12px",
                  boxShadow: "0 6px 18px rgba(15,23,42,0.08)",
                }}
                formatter={(val: number, name: string) => [
                  course === "compulsory" ? `${val}%` : `${val} ${markUnit}`,
                  name,
                ]}
                labelFormatter={l => `${l} HKDSE`}
              />
              <Legend wrapperStyle={{ fontSize: "11px" }} />

              <Line type="monotone" dataKey="lv5ss" name="Lv 5**" stroke="#f59e0b" strokeWidth={2.2} connectNulls dot={{ r: 3 }} />
              <Line type="monotone" dataKey="lv5s" name="Lv 5*" stroke="#6366f1" strokeWidth={2} connectNulls dot={{ r: 2.5 }} />
              <Line type="monotone" dataKey="lv5" name="Lv 5" stroke="#0284c7" strokeWidth={2} connectNulls dot={{ r: 2.5 }} />
              <Line type="monotone" dataKey="lv4" name="Lv 4" stroke="#0d9488" strokeWidth={1.8} connectNulls dot={{ r: 2 }} />
              <Line type="monotone" dataKey="lv3" name="Lv 3" stroke="#10b981" strokeWidth={1.6} connectNulls dot={{ r: 2 }} />
              <Line type="monotone" dataKey="lv2" name="Lv 2" stroke="#64748b" strokeWidth={1.5} connectNulls dot={{ r: 2 }} />

              {/* Student Score Horizontal Target Line */}
              <ReferenceLine
                y={Number(studentScorePct.toFixed(1))}
                stroke="#e11d48"
                strokeWidth={2.4}
                strokeDasharray="6 4"
                label={{
                  value: `${lang === "zh" ? "你的分數" : "You"} ${studentScorePct.toFixed(1)}%`,
                  position: "insideTopLeft",
                  fill: "#be123c",
                  fontSize: 11,
                  fontWeight: 700,
                }}
              />
            </LineChart>
          </ResponsiveContainer>
        </div>
      </div>

      {/* 2. Year-by-Year Historical Predicted Grade Matrix (2012–2026) */}
      <div className="rounded-xl bg-white border border-slate-200/90 shadow-xs p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="font-display font-bold text-sm text-slate-900">
            {lang === "zh"
              ? `套用歷屆每一年的預計等級（${yearRangeLabel} · 點擊年份設為參考標準）`
              : `Predicted Grade Across Every Year (${yearRangeLabel} · Click to inspect)`}
          </h3>
          <div className="flex flex-wrap items-center gap-1.5">
            {gradeDistribution.map(([grade, count]) => (
              <span
                key={grade}
                className={`px-2 py-0.5 rounded-full border text-[11px] font-mono font-bold ${GRADE_STYLE[grade].soft}`}
              >
                Lv {grade}: {count} {lang === "zh" ? "年" : "yr"}
              </span>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-3 sm:grid-cols-5 gap-2">
          {activeYears
            .slice()
            .reverse()
            .map(item => {
              const style = GRADE_STYLE[item.grade];
              const isLatest = item.year === latestYearObj?.year;
              const isActive =
                refYearKey === String(item.year) ||
                (refYearKey === "latest" && isLatest);
              return (
                <button
                  key={item.year}
                  type="button"
                  onClick={() => setRefYearKey(String(item.year))}
                  className={`rounded-xl border p-2 text-center transition-all ${
                    isActive
                      ? "border-indigo-500 ring-2 ring-indigo-200 bg-indigo-50/40"
                      : "border-slate-200/80 bg-slate-50/40 hover:border-slate-300"
                  }`}
                >
                  <div className="font-mono text-[11px] font-semibold text-slate-500 flex items-center justify-center gap-1">
                    <span>{item.year}</span>
                    {isLatest && (
                      <span className="px-1 py-0 rounded bg-rose-100 text-rose-700 text-[9px] font-bold leading-tight">
                        {lang === "zh" ? "最新" : "NEW"}
                      </span>
                    )}
                  </div>
                  <div
                    className={`mt-1 inline-flex items-center justify-center min-w-[40px] px-2 py-0.5 rounded-lg font-display font-bold text-sm ${style.badge}`}
                  >
                    {item.grade}
                  </div>
                  <div className="mt-1 font-mono text-[10px] text-slate-400">
                    {item.gap.nextGrade
                      ? `-${item.gap.pctGap.toFixed(1)}%→${item.gap.nextGrade}`
                      : `+${item.gap.safetyMarginPct.toFixed(1)}%`}
                  </div>
                </button>
              );
            })}
        </div>
      </div>

      {/* 3. Compact Historical Cut-off Summary Table */}
      <div className="rounded-xl bg-white border border-slate-200/90 shadow-xs p-4">
        <h3 className="font-display font-bold text-sm text-slate-900 mb-2.5">
          {lang === "zh"
            ? "各等級分數線統計摘要（最新 / 歷年最低 / 平均 / 最高）"
            : "Cut-off Band Summary (Latest / Min / Avg / Max)"}
        </h3>
        <div className="overflow-x-auto">
          <table className="w-full text-xs">
            <thead>
              <tr className="border-b border-slate-200 text-slate-500">
                <th className="py-2 text-left font-semibold">{lang === "zh" ? "等級" : "Level"}</th>
                <th className="py-2 text-right font-semibold">
                  {latestYearObj ? `${latestYearObj.year}` : "Latest"}
                </th>
                <th className="py-2 text-right font-semibold">{lang === "zh" ? "歷年最低" : "Min"}</th>
                <th className="py-2 text-right font-semibold">{lang === "zh" ? "歷年平均" : "Avg"}</th>
                <th className="py-2 text-right font-semibold">{lang === "zh" ? "歷年最高" : "Max"}</th>
                <th className="py-2 text-right font-semibold">{lang === "zh" ? "與你的差距" : "Gap"}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 font-mono">
              {bandStats.map(row => {
                const diff = studentScorePct - row.latest;
                const unit = course === "compulsory" ? "%" : "";
                return (
                  <tr key={row.grade} className="hover:bg-slate-50/70">
                    <td className="py-2">
                      <span
                        className={`inline-flex items-center justify-center px-2 py-0.5 rounded-md border font-bold text-[11px] ${GRADE_STYLE[row.grade].soft}`}
                      >
                        Lv {row.grade}
                      </span>
                    </td>
                    <td className="py-2 text-right font-bold text-slate-900">
                      {row.latest.toFixed(1)}{unit}
                    </td>
                    <td className="py-2 text-right text-slate-500">
                      {row.min.toFixed(1)}{unit}
                    </td>
                    <td className="py-2 text-right text-slate-700">
                      {row.avg.toFixed(1)}{unit}
                    </td>
                    <td className="py-2 text-right text-slate-500">
                      {row.max.toFixed(1)}{unit}
                    </td>
                    <td
                      className={`py-2 text-right font-bold ${
                        diff >= 0 ? "text-emerald-600" : "text-rose-600"
                      }`}
                    >
                      {diff >= 0 ? "+" : ""}
                      {diff.toFixed(1)}{unit}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        <p className="mt-2.5 text-[11px] text-slate-400 leading-relaxed">
          {lang === "zh"
            ? `註：香港考評局（HKEAA）不公佈官方原始分數線，${yearRangeLabel} 分數線同步自 M0（Weighting and Cut-off，2026 卷一 111 + 卷二 64 = 175 分）及 M2（Cut-off，滿分 100 分）試算表統計數據，僅供估級參考。`
            : `Note: HKEAA does not publish official raw cut-offs. ${yearRangeLabel} boundaries are synchronised from the M0 (Weighting and Cut-off; 2026 P1 111 + P2 64 = 175) and M2 (Cut-off /100) Google Sheets for reference estimation.`}
        </p>
      </div>
    </>
  );

  return (
    <StudioShell
      masterHeader={masterHeader}
      masterBody={masterBody}
      detail={detail}
      accent="rose"
    />
  );
}
