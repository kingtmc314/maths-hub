import { useEffect, useState } from "react";
import {
  AlertTriangle,
  BookMarked,
  BookOpen,
  Calculator,
  CheckCircle,
  Compass,
  Lightbulb,
  ListChecks,
  Sparkles,
} from "lucide-react";
import { TOPICS, topicBySlug } from "@/lib/topics";
import { SCENES } from "@/scenes";
import { QUIZZES } from "@/lib/quizzes";
import {
  SceneProofPanel,
  SceneStage,
  useSceneController,
} from "@/components/ScenePlayer";
import {
  InversePolygonSolverPanel,
  PolygonExplorerPanel,
  PolygonLabStage,
} from "@/components/PolygonLab";
import { QuickCheck } from "@/components/QuickCheck";
import { ReasonBankPanel } from "@/components/ReasonBankPanel";
import { MathTex, MathProse } from "@/components/MathTex";
import { useLang } from "@/contexts/LanguageContext";
import { NotFoundBody } from "./NotFound";

export type InspectorTab =
  | "proof"
  | "lab"
  | "solver"
  | "theorem"
  | "pitfalls"
  | "quiz"
  | "reasons";

export default function Studio({
  slug,
  initialTab,
  reasonsDefaultAll = false,
}: {
  slug: string;
  initialTab?: InspectorTab;
  reasonsDefaultAll?: boolean;
}) {
  const topic = topicBySlug(slug);
  const { lang, t } = useLang();
  const [activeSceneIdx, setActiveSceneIdx] = useState(0);
  const [polygonLabMode, setPolygonLabMode] = useState(false);
  const [polyN, setPolyN] = useState(6);
  const [polyDiagonals, setPolyDiagonals] = useState(false);
  const [tab, setTab] = useState<InspectorTab>(initialTab ?? "proof");

  // Reset scene index and tab cleanly when switching topic or initialTab
  useEffect(() => {
    setActiveSceneIdx(0);
    setPolygonLabMode(false);
    setTab(initialTab ?? "proof");
  }, [slug, initialTab]);

  if (!topic) {
    return (
      <div className="wrap" style={{ paddingTop: 48 }}>
        <NotFoundBody message={t(`找不到「${slug}」這個課題。`, `Topic "${slug}" not found.`)} />
      </div>
    );
  }

  const scenes = SCENES[topic.slug] ?? [];
  const safeIdx = Math.min(activeSceneIdx, Math.max(0, scenes.length - 1));
  const scene = scenes[safeIdx] ?? SCENES[TOPICS[0].slug][0];
  const quizzes = QUIZZES[topic.slug] ?? [];

  return (
    <StudioBody
      key={`${topic.slug}-${scene.id}`}
      topic={topic}
      scenes={scenes}
      activeSceneIdx={safeIdx}
      scene={scene}
      quizzes={quizzes}
      polygonLabMode={polygonLabMode && topic.slug === "polygon"}
      onSelectScene={(i) => {
        setPolygonLabMode(false);
        setActiveSceneIdx(i);
        if (tab === "lab" || tab === "solver") setTab("proof");
      }}
      onOpenPolygonLab={(initialSubTab: "lab" | "solver" = "lab") => {
        setPolygonLabMode(true);
        setTab(initialSubTab);
      }}
      polyN={polyN}
      setPolyN={setPolyN}
      polyDiagonals={polyDiagonals}
      setPolyDiagonals={setPolyDiagonals}
      tab={tab}
      setTab={setTab}
      reasonsDefaultAll={reasonsDefaultAll}
      lang={lang}
      t={t}
    />
  );
}

function StudioBody({
  topic,
  scenes,
  activeSceneIdx,
  scene,
  quizzes,
  polygonLabMode,
  onSelectScene,
  onOpenPolygonLab,
  polyN,
  setPolyN,
  polyDiagonals,
  setPolyDiagonals,
  tab,
  setTab,
  reasonsDefaultAll,
  lang,
  t,
}: {
  topic: NonNullable<ReturnType<typeof topicBySlug>>;
  scenes: (typeof SCENES)[string];
  activeSceneIdx: number;
  scene: (typeof SCENES)[string][number];
  quizzes: (typeof QUIZZES)[string];
  polygonLabMode: boolean;
  onSelectScene: (i: number) => void;
  onOpenPolygonLab: (sub?: "lab" | "solver") => void;
  polyN: number;
  setPolyN: (n: number) => void;
  polyDiagonals: boolean;
  setPolyDiagonals: React.Dispatch<React.SetStateAction<boolean>>;
  tab: InspectorTab;
  setTab: (next: InspectorTab) => void;
  reasonsDefaultAll: boolean;
  lang: "zh" | "en";
  t: (zh: string, en: string) => string;
}) {
  // Always disable autoPlay by default so scenes never jump unexpectedly while studying.
  const ctrl = useSceneController(scene, false);

  const tabs: Array<{ id: InspectorTab; labelZh: string; labelEn: string; icon: React.ReactNode }> = polygonLabMode
    ? [
        { id: "lab", labelZh: "數據", labelEn: "Metrics", icon: <Compass size={13} /> },
        { id: "solver", labelZh: "反推 n", labelEn: "Solver", icon: <Calculator size={13} /> },
        { id: "theorem", labelZh: "定理", labelEn: "Theorem", icon: <BookOpen size={13} /> },
        { id: "pitfalls", labelZh: "易錯", labelEn: "Pitfalls", icon: <AlertTriangle size={13} /> },
        { id: "quiz", labelZh: "自測", labelEn: "Quiz", icon: <CheckCircle size={13} /> },
        { id: "reasons", labelZh: "理由", labelEn: "Reasons", icon: <BookMarked size={13} /> },
      ]
    : [
        { id: "proof", labelZh: "推導", labelEn: "Proof", icon: <ListChecks size={13} /> },
        { id: "theorem", labelZh: "定理", labelEn: "Theorem", icon: <BookOpen size={13} /> },
        { id: "pitfalls", labelZh: "易錯", labelEn: "Pitfalls", icon: <AlertTriangle size={13} /> },
        { id: "quiz", labelZh: "自測", labelEn: "Quiz", icon: <CheckCircle size={13} /> },
        { id: "reasons", labelZh: "理由", labelEn: "Reasons", icon: <BookMarked size={13} /> },
      ];

  const effectiveTab: InspectorTab =
    tabs.some((x) => x.id === tab) ? tab : tabs[0].id;

  return (
    <div className="studio-shell">
      <div className="work-grid studio-grid">
        {/* LEFT COLUMN: Scene Strip + Interactive Geometry Stage */}
        <section className="studio-stage-col" aria-label={t("互動幾何圖版", "Interactive geometry stage")}>
          <div className="scene-bar">
            <div className="scene-tabs studio-scene-tabs" role="tablist" aria-label={t("動畫場景", "Scenes")}>
              {scenes.map((s, i) => {
                const isOn = !polygonLabMode && i === activeSceneIdx;
                return (
                  <button
                    key={s.id}
                    type="button"
                    role="tab"
                    aria-selected={isOn}
                    className={`scene-tab ${isOn ? "is-on" : ""}`}
                    onClick={() => onSelectScene(i)}
                  >
                    <b>{String(i + 1).padStart(2, "0")}</b>
                    <span>{lang === "zh" ? s.zh : s.title}</span>
                  </button>
                );
              })}

              {topic.slug === "polygon" ? (
                <button
                  type="button"
                  role="tab"
                  aria-selected={polygonLabMode}
                  className={`scene-tab scene-tab-lab ${polygonLabMode ? "is-on" : ""}`}
                  onClick={() => onOpenPolygonLab("lab")}
                >
                  <Sparkles size={12} />
                  <span>{t("多邊形實驗室 & 反推", "Polygon Lab & Solver")}</span>
                </button>
              ) : null}
            </div>

            <div className="topic-badge-chip" title={topic.tagline}>
              <span className="swatch" style={{ background: topic.accentHex, marginTop: 0 }} />
              <span className="mono">{topic.num}</span>
              <span>{lang === "zh" ? topic.zh : topic.en}</span>
            </div>
          </div>

          {polygonLabMode ? (
            <PolygonLabStage
              n={polyN}
              onChangeN={setPolyN}
              showDiagonals={polyDiagonals}
              onToggleDiagonals={() => setPolyDiagonals((v) => !v)}
            />
          ) : (
            <SceneStage scene={scene} ctrl={ctrl} />
          )}
        </section>

        {/* RIGHT COLUMN: Tabbed Textbook Inspector */}
        <aside className="card studio-inspector" aria-label={t("推導與重點面板", "Proof and study inspector")}>
          <div className="inspector-tabs" role="tablist">
            {tabs.map((item) => (
              <button
                key={item.id}
                type="button"
                role="tab"
                aria-selected={effectiveTab === item.id}
                className={`insp-tab ${effectiveTab === item.id ? "is-on" : ""}`}
                onClick={() => setTab(item.id)}
              >
                {item.icon}
                <span>{lang === "zh" ? item.labelZh : item.labelEn}</span>
              </button>
            ))}
          </div>

          <div className="inspector-body">
            {effectiveTab === "proof" && !polygonLabMode ? (
              <SceneProofPanel
                scene={scene}
                ctrl={ctrl}
                accent={topic.accent}
                fallbackIntuitionZh={topic.intuitionZh}
                fallbackIntuitionEn={topic.intuitionEn}
              />
            ) : null}

            {effectiveTab === "lab" && polygonLabMode ? (
              <PolygonExplorerPanel n={polyN} />
            ) : null}

            {effectiveTab === "solver" && polygonLabMode ? (
              <InversePolygonSolverPanel onSolvedN={setPolyN} />
            ) : null}

            {effectiveTab === "theorem" ? (
              <div className="inspector-stack">
                <div className="theorem-banner">
                  <div className="eyebrow" style={{ color: "var(--blue)", marginBottom: 6 }}>
                    {t(`課題 ${topic.num} 核心定理`, `TOPIC ${topic.num} CORE THEOREM`)}
                  </div>
                  <div className="theorem-katex-wrap">
                    <MathTex tex={topic.theorem.formulaTex} display />
                  </div>
                  <p className="theorem-body">
                    {lang === "zh" ? topic.theorem.body : topic.theorem.bodyEn}
                  </p>
                  <div className="theorem-exam">
                    {lang === "zh" ? topic.exam : topic.examEn}
                  </div>
                </div>

                <div className="intuition-card">
                  <div className="intuition-head">
                    <Lightbulb size={13} />
                    <span>{t("一句話直覺記憶", "Plain-Language Intuition")}</span>
                  </div>
                  <p>
                    <MathProse text={lang === "zh" ? topic.intuitionZh : topic.intuitionEn} />
                  </p>
                </div>

                {topic.slug === "centres" ? (
                  <div className="card" style={{ padding: 12 }}>
                    <dl className="kv" style={{ fontSize: 12.5 }}>
                      <dt>G {t("重心", "Centroid")}</dt>
                      <dd>{t("三中線交點；分中線 2 : 1（必在 △ 內）。", "Medians meet; 2 : 1 ratio (always inside).")}</dd>
                      <dt>O {t("外心", "Circum.")}</dt>
                      <dd>{t("三垂直平分線交點；OA = OB = OC（鈍角 △ 在外）。", "Perp. bisectors; OA = OB = OC (outside if obtuse).")}</dd>
                      <dt>I {t("內心", "Incentre")}</dt>
                      <dd>{t("三角平分線交點；到三邊等距（必在 △ 內）。", "Angle bisectors; equidistant to sides (always inside).")}</dd>
                      <dt>H {t("垂心", "Ortho.")}</dt>
                      <dd>{t("三高交點（鈍角 △ 在外；直角 △ 在直角頂點）。", "Altitudes meet (outside if obtuse; right vertex if right △).")}</dd>
                    </dl>
                  </div>
                ) : null}

                {topic.slug === "polygon" && !polygonLabMode ? (
                  <button
                    type="button"
                    className="btn btn-accent btn-sm"
                    style={{ width: "100%" }}
                    onClick={() => onOpenPolygonLab("solver")}
                  >
                    <Calculator size={14} />
                    {t("打開任意 n 邊形實驗室 & 反推邊數計算器", "Open Polygon Lab & Inverse Solver")}
                  </button>
                ) : null}

                {topic.extra ? (
                  <div className="note-box" style={{ display: "flex", gap: 9 }}>
                    <Sparkles size={15} style={{ flex: "none", marginTop: 2 }} />
                    <div>
                      <b>{t("額外知識（非 DSE 必修）", "Enrichment (Outside HKDSE Compulsory)")}</b>
                      <div style={{ marginTop: 3 }}>
                        {lang === "zh" ? topic.extra : (topic.extraEn ?? topic.extra)}
                      </div>
                    </div>
                  </div>
                ) : null}
              </div>
            ) : null}

            {effectiveTab === "pitfalls" ? (
              <div className="inspector-stack">
                <div className="warn-box">
                  <div style={{ display: "flex", alignItems: "center", gap: 6, fontWeight: 700, marginBottom: 6 }}>
                    <AlertTriangle size={14} />
                    <span>{t("DSE 考場高頻失分陷阱", "Common HKDSE Exam Pitfalls")}</span>
                  </div>
                  <p style={{ margin: 0, fontSize: 12 }}>
                    {t(
                      "演繹幾何評分「結論 + 理由」並重，檢查以下每項易錯點，避免白白失分：",
                      "HKDSE proofs grade both statements and reasons—watch out for these classic traps:",
                    )}
                  </p>
                </div>

                <ol className="pitfall-list">
                  {(lang === "zh" ? topic.mistakes : topic.mistakesEn).map((m, i) => (
                    <li key={i} className="pitfall-card">
                      <span className="pitfall-num">0{i + 1}</span>
                      <span>
                        <MathProse text={m} />
                      </span>
                    </li>
                  ))}
                </ol>
              </div>
            ) : null}

            {effectiveTab === "quiz" ? <QuickCheck quizzes={quizzes} /> : null}

            {effectiveTab === "reasons" ? (
              <ReasonBankPanel
                topicSlug={topic.slug}
                defaultAll={reasonsDefaultAll}
              />
            ) : null}
          </div>
        </aside>
      </div>
    </div>
  );
}
