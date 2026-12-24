// VectorPage — 1-Page Textbook Studio for 2D/3D Vectors, Triangle Centres & Spatial Angles
import { useState, useCallback, useMemo } from "react";
import { useLocation, useSearch } from "wouter";
import { useLanguage } from "@/contexts/LanguageContext";
import MathCellInput from "@/components/MathCellInput";
import StepDisplay from "@/components/StepDisplay";
import KatexRenderer from "@/components/KatexRenderer";
import VectorPlot2D from "@/components/VectorPlot2D";
import VectorPlot3D from "@/components/VectorPlot3D";
import TriangleCentersWorkspace from "@/components/TriangleCentersWorkspace";
import SpatialAnglesPanel from "@/components/SpatialAnglesPanel";
import type { DerivationMode } from "@/lib/derivationPlayback";
import {
  vecAdd,
  vecSub,
  vecDot,
  vecCross,
  vecMagnitude,
  vecAngle,
  vecNormalize,
  vecProjection,
  vecToLatex,
  type Vec3,
} from "@/lib/vectorMath";
import { exactVectorDerivation } from "@/lib/vectorExact";
import { Button } from "@/components/ui/button";
import {
  AlertCircle,
  CheckCircle2,
  Lightbulb,
  RotateCcw,
  Triangle,
} from "lucide-react";
import PracticePanel from "@/components/PracticePanel";
import DseVectorPracticePanel from "@/components/DseVectorPracticePanel";
import { generateRandomVectorQuestion } from "@/lib/practiceGenerator";

type Dim = "2d" | "3d";
type VecOp =
  | "add"
  | "sub"
  | "dot"
  | "cross"
  | "mag"
  | "angle"
  | "normalize"
  | "projection";

const OPS_2D: VecOp[] = ["add", "sub", "dot", "mag", "angle", "normalize", "projection"];
const OPS_3D: VecOp[] = ["add", "sub", "dot", "cross", "mag", "angle", "normalize", "projection"];
const NEEDS_B: VecOp[] = ["add", "sub", "dot", "cross", "angle", "projection"];

const VECTOR_PRESETS = [
  {
    id: "angle-45",
    zh: "45° 夾角（精確弧度＋度數）",
    en: "45° Angle (rad & deg)",
    dim: "2d" as Dim,
    op: "angle" as VecOp,
    a: [1, 0],
    b: [1, 1],
    rawA: ["1", "0"],
    rawB: ["1", "1"],
  },
  {
    id: "proj-2d",
    zh: "2D 正交投影",
    en: "2D Projection",
    dim: "2d" as Dim,
    op: "projection" as VecOp,
    a: [2, 3],
    b: [3, 1],
    rawA: ["2", "3"],
    rawB: ["3", "1"],
  },
  {
    id: "cross-3d",
    zh: "3D 叉積法向量",
    en: "3D Cross Normal",
    dim: "3d" as Dim,
    op: "cross" as VecOp,
    a: [1, 2, 0],
    b: [0, 1, 2],
    rawA: ["1", "2", "0"],
    rawB: ["0", "1", "2"],
  },
  {
    id: "ortho-3d",
    zh: "3D 正交檢驗 (90°)",
    en: "3D Orthogonal (90°)",
    dim: "3d" as Dim,
    op: "angle" as VecOp,
    a: [1, -1, 2],
    b: [2, 2, 0],
    rawA: ["1", "-1", "2"],
    rawB: ["2", "2", "0"],
  },
];

const GEOM_HINTS: Record<VecOp, { zh: string; en: string }> = {
  add: {
    zh: "平行四邊形法則：兩向量首尾相接，對角線即為合向量 a + b。",
    en: "Parallelogram rule: place vectors tip-to-tail; the diagonal is a + b.",
  },
  sub: {
    zh: "a − b 是由 b 的終點指向 a 的終點的向量，亦即 a + (−b)。",
    en: "a − b points from tip of b to tip of a, equivalently a + (−b).",
  },
  dot: {
    zh: "點積 a·b = |a||b|cosθ；正值為銳角、零為垂直、負值為鈍角。",
    en: "a·b = |a||b|cosθ: positive for acute, zero for perpendicular, negative for obtuse.",
  },
  cross: {
    zh: "叉積 a×b 同時垂直於 a 與 b（右手定則），大小 |a×b| 等於平行四邊形面積。",
    en: "a×b is perpendicular to both a and b (right-hand rule); |a×b| equals the parallelogram area.",
  },
  mag: {
    zh: "向量的模 |a| = √(x² + y² [+ z²])，即原點到終點的歐氏距離。",
    en: "Magnitude |a| = √(x² + y² [+ z²]), the Euclidean distance from the origin.",
  },
  angle: {
    zh: "夾角 θ = arccos(a·b / |a||b|)，同時顯示精確弧度式與角度 (°)。",
    en: "Angle θ = arccos(a·b / |a||b|), shown in both exact radians and degrees (°).",
  },
  normalize: {
    zh: "單位向量 â = a / |a| 保持原方向，長度縮放為 1。",
    en: "Unit vector â = a / |a| preserves direction while scaling length to 1.",
  },
  projection: {
    zh: "投影將 a 分解為沿 b 的平行分量（綠）與垂直分量（黃虛線）。",
    en: "Projection decomposes a into a component along b (green) and an orthogonal residual (amber).",
  },
};

export default function VectorPage() {
  const { t, lang } = useLanguage();
  const zh = lang === "zh";
  const [, navigate] = useLocation();
  const search = useSearch();
  const requestedTab = new URLSearchParams(search).get("tab") ?? "calc";
  const activeTab = ["calc", "centers", "spatial", "practice", "dse"].includes(requestedTab)
    ? requestedTab
    : "calc";
  const genQuestion = useCallback(() => generateRandomVectorQuestion(lang), [lang]);

  const [dim, setDim] = useState<Dim>("2d");
  const [op, setOp] = useState<VecOp>("angle");
  const [vecA, setVecA] = useState<number[]>([1, 2]);
  const [vecB, setVecB] = useState<number[]>([3, 1]);
  const [rawA, setRawA] = useState<string[]>(["1", "2"]);
  const [rawB, setRawB] = useState<string[]>(["3", "1"]);
  const [rightTab, setRightTab] = useState<"plot" | "steps">("plot");
  const [derivation, setDerivation] = useState<{ index: number; mode: DerivationMode }>({
    index: 0,
    mode: "all",
  });

  const onDerivationStep = useCallback(
    (index: number, mode: DerivationMode) =>
      setDerivation((prev) =>
        prev.index === index && prev.mode === mode ? prev : { index, mode }
      ),
    []
  );

  // Preserve existing x, y entries when toggling between 2D and 3D!
  function switchDim(d: Dim) {
    setDim(d);
    if (d === "2d") {
      setVecA((prev) => [prev[0] ?? 1, prev[1] ?? 2]);
      setVecB((prev) => [prev[0] ?? 3, prev[1] ?? 1]);
      setRawA((prev) => [prev[0] ?? "1", prev[1] ?? "2"]);
      setRawB((prev) => [prev[0] ?? "3", prev[1] ?? "1"]);
      if (op === "cross") setOp("dot");
    } else {
      setVecA((prev) => [prev[0] ?? 1, prev[1] ?? 2, prev[2] ?? 0]);
      setVecB((prev) => [prev[0] ?? 3, prev[1] ?? 1, prev[2] ?? 1]);
      setRawA((prev) => [prev[0] ?? "1", prev[1] ?? "2", prev[2] ?? "0"]);
      setRawB((prev) => [prev[0] ?? "3", prev[1] ?? "1", prev[2] ?? "1"]);
    }
    setDerivation({ index: 0, mode: "all" });
  }

  function applyPreset(p: (typeof VECTOR_PRESETS)[number]) {
    setDim(p.dim);
    setOp(p.op);
    setVecA([...p.a]);
    setVecB([...p.b]);
    setRawA([...p.rawA]);
    setRawB([...p.rawB]);
    setDerivation({ index: 0, mode: "all" });
  }

  function handleReset() {
    setVecA(dim === "2d" ? [1, 2] : [1, 2, 0]);
    setVecB(dim === "2d" ? [3, 1] : [3, 1, 1]);
    setRawA(dim === "2d" ? ["1", "2"] : ["1", "2", "0"]);
    setRawB(dim === "2d" ? ["3", "1"] : ["3", "1", "1"]);
    setDerivation({ index: 0, mode: "all" });
  }

  // Live exact computation
  const computed = useMemo(() => {
    if ([...vecA, ...vecB].some((v) => !Number.isFinite(v) || Math.abs(v) > 1_000_000)) {
      return {
        error: zh
          ? "請輸入有限數值（絕對值不可超過 1,000,000）。"
          : "Enter finite values with |component| ≤ 1,000,000.",
      };
    }
    try {
      let res: any;
      switch (op) {
        case "add": res = vecAdd(vecA, vecB); break;
        case "sub": res = vecSub(vecA, vecB); break;
        case "dot": res = vecDot(vecA, vecB); break;
        case "cross":
          if (dim !== "3d") return { error: t.errDimMismatch };
          res = vecCross(vecA as Vec3, vecB as Vec3);
          break;
        case "mag": res = vecMagnitude(vecA); break;
        case "angle": res = vecAngle(vecA, vecB); break;
        case "normalize": res = vecNormalize(vecA); break;
        case "projection": res = vecProjection(vecA, vecB); break;
      }
      if (res?.error) {
        return {
          error:
            op === "angle" || op === "normalize" || op === "projection"
              ? zh ? "零向量沒有定義方向／夾角／投影。" : "Zero vector has undefined direction, angle, or projection."
              : t.errInvalidInput,
        };
      }
      const exact = exactVectorDerivation(op, vecA, vecB);
      res.exactLatex = exact.latex;
      res.steps = exact.steps.map((step, index) =>
        index === exact.steps.length - 1
          ? { ...step, value: res.vector ?? res.scalar ?? res.projVector }
          : step
      );
      return { result: res };
    } catch {
      return { error: t.errInvalidInput };
    }
  }, [vecA, vecB, op, dim, zh, t]);

  const result = computed.result;
  const error = computed.error;

  const opLabels: Record<VecOp, string> = {
    add: t.opVecAdd,
    sub: t.opVecSubtract,
    dot: t.opDotProduct,
    cross: t.opCrossProduct,
    mag: t.opMagnitude,
    angle: t.opAngle,
    normalize: t.opNormalize,
    projection: zh ? "向量投影" : "Projection",
  };

  const availableOps = dim === "2d" ? OPS_2D : OPS_3D;
  const needsB = NEEDS_B.includes(op);
  const labels = dim === "2d" ? ["x", "y"] : ["x", "y", "z"];

  const resultStep =
    result?.steps?.findIndex((s: { value?: unknown }) => s.value !== undefined) ?? -1;
  const constructionStage =
    derivation.mode === "all"
      ? 2
      : derivation.index >= (resultStep >= 0 ? resultStep : (result?.steps?.length ?? 1) - 1)
        ? 2
        : derivation.index >= 1
          ? 1
          : 0;
  const revealResult = constructionStage === 2;
  const isProjection = op === "projection";

  const visVectors2D = [
    { x: vecA[0], y: vecA[1], color: "#2563EB", label: "a" },
    ...(needsB ? [{ x: vecB[0], y: vecB[1], color: "#DC2626", label: "b" }] : []),
    ...(!isProjection && revealResult && result?.vector
      ? [{ x: result.vector[0], y: result.vector[1], color: "#16A34A", label: "result" }]
      : []),
  ];

  const visVectors3D = [
    { x: vecA[0], y: vecA[1], z: vecA[2] || 0, color: "#2563EB", label: "a" },
    ...(needsB
      ? [{ x: vecB[0], y: vecB[1], z: vecB[2] || 0, color: "#DC2626", label: "b" }]
      : []),
    ...(!isProjection && revealResult && result?.vector
      ? [
          {
            x: result.vector[0],
            y: result.vector[1],
            z: result.vector[2] || 0,
            color: "#16A34A",
            label: "r",
          },
        ]
      : []),
  ];

  return (
    <div className="studio-page vector-workspace">
      <div className="studio-subbar">
        <div className="studio-title-inline">
          <h1>
            {activeTab === "centers"
              ? zh ? "三角形四心工作室" : "Triangle Centres Studio"
              : activeTab === "spatial"
                ? zh ? "直線與平面夾角" : "Lines & Planes"
                : activeTab === "dse"
                  ? zh ? "DSE 向量精選題組" : "DSE Vector Practice"
                  : activeTab === "practice"
                    ? zh ? "向量隨機練習" : "Vector Practice"
                    : zh ? "向量互動工作室" : "Vector Studio"}
          </h1>
          <p>
            {zh
              ? "即時精確分數與根式 · 夾角同步顯示弧度與度數 · 2D/3D 幾何視覺化"
              : "Live exact fractions & surds · Angles in radians & degrees · 2D/3D geometry"}
          </p>
        </div>

        <div className="studio-tabs-bar" role="tablist">
          {([
            { id: "calc", zh: "計算與圖像", en: "Calculator" },
            { id: "centers", zh: "四心 G/I/O/H", en: "Centres", icon: true },
            { id: "spatial", zh: "空間夾角", en: "Spatial" },
            { id: "practice", zh: "練習", en: "Practice" },
            { id: "dse", zh: "DSE 專區", en: "DSE" },
          ] as const).map((item) => (
            <button
              key={item.id}
              type="button"
              role="tab"
              aria-selected={activeTab === item.id}
              onClick={() => navigate(`/vector?tab=${item.id}`, { replace: true })}
              className={`studio-tab-btn${activeTab === item.id ? " is-active" : ""}`}
            >
              {"icon" in item && item.icon && <Triangle size={12} />}
              {zh ? item.zh : item.en}
            </button>
          ))}
        </div>
      </div>

      {activeTab === "calc" && (
        <div className="studio-split">
          {/* LEFT PANE: 2D/3D, Ops, Presets, Vector Inputs, Intuition */}
          <section className="studio-pane">
            <div className="studio-pane-header">
              <div className="flex items-center gap-2">
                <span className="text-xs font-semibold uppercase tracking-wider text-primary">
                  {zh ? "維度與運算" : "Dimension & Op"}
                </span>
                <div className="inline-flex rounded-md border border-border bg-background p-0.5">
                  {(["2d", "3d"] as Dim[]).map((d) => (
                    <button
                      key={d}
                      type="button"
                      aria-pressed={dim === d}
                      onClick={() => switchDim(d)}
                      className={`rounded px-2.5 py-0.5 font-mono text-xs font-semibold ${
                        dim === d
                          ? "bg-primary text-primary-foreground"
                          : "text-muted-foreground hover:text-foreground"
                      }`}
                    >
                      {d.toUpperCase()}
                    </button>
                  ))}
                </div>
              </div>
              <Button variant="ghost" size="sm" onClick={handleReset} className="h-7 gap-1 px-2 text-xs">
                <RotateCcw size={12} />
                {t.reset}
              </Button>
            </div>

            <div className="studio-pane-scroll space-y-3">
              {/* Presets */}
              <div className="flex flex-wrap gap-1.5">
                {VECTOR_PRESETS.map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => applyPreset(p)}
                    className="studio-preset-pill"
                  >
                    {zh ? p.zh : p.en}
                  </button>
                ))}
              </div>

              {/* Operation pills */}
              <div className="flex flex-wrap gap-1.5">
                {availableOps.map((o) => (
                  <button
                    key={o}
                    type="button"
                    aria-pressed={op === o}
                    onClick={() => {
                      setOp(o);
                      setDerivation({ index: 0, mode: "all" });
                    }}
                    className={`rounded-lg border px-2.5 py-1.5 text-xs font-semibold transition-colors ${
                      op === o
                        ? "border-primary bg-primary text-primary-foreground shadow-sm"
                        : "border-border bg-card text-foreground hover:border-primary/40 hover:bg-secondary"
                    }`}
                  >
                    {opLabels[o]}
                  </button>
                ))}
              </div>

              {/* Vector A */}
              <div className="rounded-xl border border-blue-200 border-l-4 border-l-blue-600 bg-gradient-to-br from-blue-50/60 to-white p-3 space-y-2 shadow-[0_1px_4px_rgba(37,99,235,0.06)]">
                <div className="flex items-center justify-between">
                  <span className="flex items-center gap-1.5 text-xs font-bold text-blue-800">
                    <span className="h-2.5 w-2.5 rounded-full bg-blue-600" />
                    {t.vectorA}
                  </span>
                  <KatexRenderer latex={`\\mathbf{a} = ${vecToLatex(vecA)}`} />
                </div>
                <div
                  className="grid gap-2"
                  style={{ gridTemplateColumns: `repeat(${labels.length}, minmax(0, 1fr))` }}
                >
                  {vecA.map((v, i) => (
                    <label key={i} className="space-y-1">
                      <span className="block font-mono text-xs text-muted-foreground">{labels[i]}</span>
                      <MathCellInput
                        value={v}
                        rawText={rawA[i]}
                        aria-label={`${t.vectorA} ${labels[i]}`}
                        onValueChange={(num, raw) => {
                          setVecA((prev) => prev.map((x, idx) => (idx === i ? num : x)));
                          setRawA((prev) => prev.map((x, idx) => (idx === i ? raw : x)));
                        }}
                        className="matrix-cell !h-9 !w-full !border-blue-300 !text-sm"
                      />
                    </label>
                  ))}
                </div>
              </div>

              {/* Vector B */}
              {needsB && (
                <div className="rounded-xl border border-rose-200 border-l-4 border-l-rose-600 bg-gradient-to-br from-rose-50/60 to-white p-3 space-y-2 shadow-[0_1px_4px_rgba(225,29,72,0.06)]">
                  <div className="flex items-center justify-between">
                    <span className="flex items-center gap-1.5 text-xs font-bold text-rose-800">
                      <span className="h-2.5 w-2.5 rounded-full bg-rose-600" />
                      {t.vectorB}
                    </span>
                    <KatexRenderer latex={`\\mathbf{b} = ${vecToLatex(vecB)}`} />
                  </div>
                  <div
                    className="grid gap-2"
                    style={{ gridTemplateColumns: `repeat(${labels.length}, minmax(0, 1fr))` }}
                  >
                    {vecB.map((v, i) => (
                      <label key={i} className="space-y-1">
                        <span className="block font-mono text-xs text-muted-foreground">{labels[i]}</span>
                        <MathCellInput
                          value={v}
                          rawText={rawB[i]}
                          aria-label={`${t.vectorB} ${labels[i]}`}
                          onValueChange={(num, raw) => {
                            setVecB((prev) => prev.map((x, idx) => (idx === i ? num : x)));
                            setRawB((prev) => prev.map((x, idx) => (idx === i ? raw : x)));
                          }}
                          className="matrix-cell !h-9 !w-full !border-rose-300 !text-sm"
                        />
                      </label>
                    ))}
                  </div>
                </div>
              )}

              {/* Geometric Intuition Tip */}
              <div className="studio-tip flex items-start gap-2">
                <Lightbulb size={15} className="mt-0.5 shrink-0 text-primary" />
                <span>{zh ? GEOM_HINTS[op].zh : GEOM_HINTS[op].en}</span>
              </div>
            </div>
          </section>

          {/* RIGHT PANE: Exact Result Banner + Tabbed Interactive Plot & Steps */}
          <section className="studio-pane">
            <div className="studio-pane-header">
              <div className="flex items-center gap-2">
                <CheckCircle2 size={15} className="text-primary" />
                <span className="text-xs font-semibold text-foreground">
                  {dim.toUpperCase()} · {opLabels[op]}
                </span>
              </div>
              <div className="studio-tabs-bar">
                <button
                  type="button"
                  onClick={() => setRightTab("plot")}
                  className={`studio-tab-btn${rightTab === "plot" ? " is-active" : ""}`}
                >
                  {zh ? "互動幾何圖" : "Interactive Plot"}
                </button>
                <button
                  type="button"
                  onClick={() => setRightTab("steps")}
                  className={`studio-tab-btn${rightTab === "steps" ? " is-active" : ""}`}
                >
                  {zh ? `逐步推導 (${result?.steps?.length ?? 0})` : `Steps (${result?.steps?.length ?? 0})`}
                </button>
              </div>
            </div>

            <div className="studio-pane-scroll space-y-3">
              {error ? (
                <div role="alert" className="studio-result-banner is-rose flex items-start gap-2 text-sm text-destructive">
                  <AlertCircle size={16} className="mt-0.5 shrink-0" />
                  <span>{error}</span>
                </div>
              ) : (
                result && (
                  <div className="studio-result-banner">
                    <div className="overflow-x-auto">
                      <KatexRenderer latex={result.exactLatex} displayMode />
                    </div>
                  </div>
                )
              )}

              {rightTab === "plot" ? (
                <div className="space-y-2">
                  {dim === "2d" ? (
                    <VectorPlot2D
                      vectors={visVectors2D}
                      op={op}
                      lang={lang}
                      projVector={isProjection && revealResult ? result?.projVector : undefined}
                      perpVector={isProjection && revealResult ? result?.perpVector : undefined}
                      constructionStage={constructionStage}
                    />
                  ) : (
                    <VectorPlot3D
                      vectors={visVectors3D}
                      op={op}
                      lang={lang}
                      projVector={isProjection && revealResult ? result?.projVector : undefined}
                      perpVector={isProjection && revealResult ? result?.perpVector : undefined}
                      constructionStage={constructionStage}
                    />
                  )}
                  <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground">
                    <span className="flex items-center gap-1.5">
                      <span className="inline-block h-1 w-4 rounded bg-blue-600" />
                      {t.vectorA}
                    </span>
                    {needsB && (
                      <span className="flex items-center gap-1.5">
                        <span className="inline-block h-1 w-4 rounded bg-red-600" />
                        {t.vectorB}
                      </span>
                    )}
                    {(result?.vector || result?.projVector) && (
                      <span className="flex items-center gap-1.5">
                        <span className="inline-block h-1 w-4 rounded bg-green-600" />
                        {t.result}
                      </span>
                    )}
                  </div>
                </div>
              ) : (
                result?.steps && (
                  <StepDisplay
                    steps={result.steps}
                    title={t.steps}
                    onStepChange={onDerivationStep}
                  />
                )
              )}
            </div>
          </section>
        </div>
      )}

      {activeTab === "centers" && (
        <div className="studio-pane flex-1">
          <div className="studio-pane-scroll">
            <TriangleCentersWorkspace />
          </div>
        </div>
      )}

      {activeTab === "spatial" && (
        <div className="studio-pane flex-1">
          <div className="studio-pane-scroll">
            <SpatialAnglesPanel />
          </div>
        </div>
      )}

      {activeTab === "practice" && (
        <div className="studio-pane flex-1">
          <div className="studio-pane-scroll">
            <PracticePanel
              generateQuestion={genQuestion}
              moduleLabel={zh ? "向量練習" : "Vector Practice"}
            />
          </div>
        </div>
      )}

      {activeTab === "dse" && (
        <div className="studio-pane flex-1">
          <div className="studio-pane-scroll">
            <DseVectorPracticePanel />
          </div>
        </div>
      )}
    </div>
  );
}
