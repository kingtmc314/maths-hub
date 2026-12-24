import React, {
  Fragment,
  memo,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  Check,
  ChevronDown,
  Hand,
  Lightbulb,
  Pause,
  Play,
  RotateCcw,
  Ruler,
} from "lucide-react";
import katex from "katex";
import "katex/dist/katex.min.css";
import MathScene from "@/components/MathScene";
import TriangleScene from "@/components/TriangleScene";
import SimsonScene from "@/components/SimsonScene";
import InscribedAngleScene from "@/components/InscribedAngleScene";
import {
  INITIAL_INSCRIBED_ANGLES,
  INSCRIBED_PRESETS,
  MATH_SCALE,
  PYTHAGORAS_PRESETS,
  SQUARES_PRESETS,
  TRIANGLE_PRESETS,
  classifyTriangle,
  computeCircumcircle,
  computeInscribedAngleGeometry,
  computeOddSumMetrics,
  computePythagorasMetrics,
  computeSimsonGeometry,
  computeSumOfSquaresMetrics,
  computeTriangleGeometry,
  fmt,
  fmtCoord,
  fmtFixed,
  initialVertices,
  isValidTriangle,
  resolveDraggedCircleAngle,
  svgToMath,
  verticesMathToSvg,
  verticesSvgToMath,
  type InscribedAngles,
  type Lang,
  type TriangleKind,
  type TriangleVertices,
  type VertexName,
} from "@/lib/mathGeometry";
import {
  TOPICS,
  getDynamicSteps,
  getProofBlock,
  type TopicId,
} from "@/lib/lessonContent";

// Memoized KaTeX component so 60fps animation frames never thrash katex.renderToString
const Latex = memo(function Latex({
  children,
  display = false,
}: {
  children: string;
  display?: boolean;
}) {
  const html = useMemo(
    () =>
      katex.renderToString(children, {
        displayMode: display,
        throwOnError: false,
        strict: false,
      }),
    [children, display]
  );
  return (
    <span
      className={display ? "math display-math" : "math"}
      aria-label={children}
      dangerouslySetInnerHTML={{ __html: html }}
    />
  );
});

// Renders prose containing inline $...$ KaTeX expressions and **...** bold spans
const RichMathText = memo(function RichMathText({ text }: { text: string }) {
  const tokens = useMemo(() => {
    const out: Array<{ kind: "text" | "math" | "bold"; value: string }> = [];
    const regex = /\$([^$]+)\$|\*\*([^*]+)\*\*/g;
    let lastIndex = 0;
    let match: RegExpExecArray | null;
    while ((match = regex.exec(text)) !== null) {
      if (match.index > lastIndex) {
        out.push({ kind: "text", value: text.slice(lastIndex, match.index) });
      }
      if (match[1] !== undefined) {
        out.push({ kind: "math", value: match[1] });
      } else if (match[2] !== undefined) {
        out.push({ kind: "bold", value: match[2] });
      }
      lastIndex = regex.lastIndex;
    }
    if (lastIndex < text.length) {
      out.push({ kind: "text", value: text.slice(lastIndex) });
    }
    return out;
  }, [text]);

  return (
    <>
      {tokens.map((tok, idx) =>
        tok.kind === "math" ? (
          <Latex key={idx}>{tok.value}</Latex>
        ) : tok.kind === "bold" ? (
          <strong key={idx}>{tok.value}</strong>
        ) : (
          <Fragment key={idx}>{tok.value}</Fragment>
        )
      )}
    </>
  );
});

type CoordDraft = Record<VertexName, { x: string; y: string }>;

function verticesToDraft(v: TriangleVertices): CoordDraft {
  const m = verticesSvgToMath(v);
  return {
    A: { x: fmt(m.A.x, 2), y: fmt(m.A.y, 2) },
    B: { x: fmt(m.B.x, 2), y: fmt(m.B.y, 2) },
    C: { x: fmt(m.C.x, 2), y: fmt(m.C.y, 2) },
  };
}

const SHAPE_LABELS: Record<TriangleKind, Record<Lang, string>> = {
  acute: { zh: "銳角三角形", en: "Acute △" },
  right: { zh: "直角三角形", en: "Right △" },
  obtuse: { zh: "鈍角三角形", en: "Obtuse △" },
  equilateral: { zh: "正三角形", en: "Equilateral △" },
};

export default function Home() {
  const [lang, setLang] = useState<Lang>("zh");
  const [topicId, setTopicId] = useState<TopicId>("triangle");
  const [step, setStep] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [speed, setSpeed] = useState(1);
  const [runId, setRunId] = useState(0);
  const [speedOpen, setSpeedOpen] = useState(false);
  const [compact, setCompact] = useState(() =>
    typeof window !== "undefined" ? window.matchMedia("(max-width: 550px)").matches : false
  );

  // Interactive geometry states
  const [vertices, setVertices] = useState<TriangleVertices>(initialVertices);
  const [coordDraft, setCoordDraft] = useState<CoordDraft>(() =>
    verticesToDraft(initialVertices)
  );
  const [collinearWarn, setCollinearWarn] = useState<null | "drag" | "input">(null);
  const [simsonAngle, setSimsonAngle] = useState(35);
  const [inscribedAngles, setInscribedAngles] = useState<InscribedAngles>(
    INITIAL_INSCRIBED_ANGLES
  );

  // Parameterized visual-proof sliders
  const [pythA, setPythA] = useState(3);
  const [pythB, setPythB] = useState(4);
  const [sqA, setSqA] = useState(5);
  const [sqB, setSqB] = useState(3);
  const [oddN, setOddN] = useState(4);

  const tabsRef = useRef<HTMLDivElement>(null);
  const visualRef = useRef<HTMLDivElement>(null);
  const warnTimerRef = useRef<number | null>(null);
  const remainingRef = useRef(3400);
  const timerVersionRef = useRef(0);
  const manualStepRef = useRef(true);

  const topicMeta = useMemo(
    () => TOPICS.find(item => item.id === topicId)!,
    [topicId]
  );

  const steps = useMemo(
    () =>
      getDynamicSteps(topicId, {
        lang,
        vertices,
        simsonAngle,
        inscribedAngles,
        pythA,
        pythB,
        sqA,
        sqB,
        oddN,
      }),
    [lang, topicId, vertices, simsonAngle, inscribedAngles, pythA, pythB, sqA, sqB, oddN]
  );

  const currentStep = steps[Math.min(step, steps.length - 1)];
  const proofBlock = useMemo(() => getProofBlock(topicId, lang), [topicId, lang]);

  const isTriangleTopic =
    topicId === "triangle" ||
    topicId === "nine" ||
    topicId === "simson" ||
    topicId === "midline";

  const triangleKind = useMemo(() => classifyTriangle(vertices), [vertices]);
  const triangleGeo = useMemo(() => computeTriangleGeometry(vertices), [vertices]);
  const simsonGeo = useMemo(
    () => computeSimsonGeometry(vertices, simsonAngle),
    [vertices, simsonAngle]
  );
  const inscribedGeo = useMemo(
    () => computeInscribedAngleGeometry(inscribedAngles),
    [inscribedAngles]
  );
  const pythMetrics = useMemo(() => computePythagorasMetrics(pythA, pythB), [pythA, pythB]);
  const sqMetrics = useMemo(() => computeSumOfSquaresMetrics(sqA, sqB), [sqA, sqB]);
  const oddMetrics = useMemo(() => computeOddSumMetrics(oddN), [oddN]);

  useEffect(() => {
    const query = window.matchMedia("(max-width: 550px)");
    const update = () => setCompact(query.matches);
    query.addEventListener("change", update);
    return () => query.removeEventListener("change", update);
  }, []);

  // Scroll active topic pill cleanly into view on iPad (1024px)
  useEffect(() => {
    const tabs = tabsRef.current;
    const active = tabs?.querySelector<HTMLElement>('[aria-selected="true"]');
    if (!tabs || !active) return;
    active.scrollIntoView({
      behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth",
      inline: "nearest",
      block: "nearest",
    });
  }, [topicId]);

  // Playback timer
  useEffect(() => {
    if (!playing) return;
    const remaining = remainingRef.current;
    const version = timerVersionRef.current;
    const startedAt = performance.now();
    let completed = false;
    const timeout = window.setTimeout(() => {
      completed = true;
      if (step >= steps.length - 1) {
        remainingRef.current = 3400;
        setPlaying(false);
      } else {
        const next = step + 1;
        remainingRef.current = next === steps.length - 1 ? 1400 : 3400;
        setStep(next);
      }
    }, remaining / speed);
    return () => {
      window.clearTimeout(timeout);
      if (!completed && version === timerVersionRef.current) {
        remainingRef.current = Math.max(0, remaining - (performance.now() - startedAt) * speed);
      }
    };
  }, [playing, step, speed, steps.length, runId]);

  // Sync Web Animations playback rate with speed / pause state
  useEffect(() => {
    const frame = requestAnimationFrame(() => {
      const animations = visualRef.current?.getAnimations({ subtree: true }) ?? [];
      for (const animation of animations) {
        if (animation.playState === "finished") continue;
        if (manualStepRef.current) {
          try {
            animation.finish();
          } catch {
            /* ignore */
          }
        } else {
          animation.updatePlaybackRate(speed);
          if (playing) animation.play();
          else animation.pause();
        }
      }
      manualStepRef.current = false;
    });
    return () => cancelAnimationFrame(frame);
  }, [playing, speed, step, topicId, runId, compact]);

  // Clear temporary drag warning timer on unmount
  useEffect(() => {
    return () => {
      if (warnTimerRef.current !== null) window.clearTimeout(warnTimerRef.current);
    };
  }, []);

  const resetTimer = useCallback(() => {
    timerVersionRef.current += 1;
    remainingRef.current = 3400;
  }, []);

  const pauseForInteraction = useCallback(() => {
    manualStepRef.current = true;
    for (const animation of visualRef.current?.getAnimations({ subtree: true }) ?? []) {
      if (animation.playState !== "finished") {
        try {
          animation.finish();
        } catch {
          /* ignore */
        }
      }
    }
    setPlaying(prev => {
      if (prev) resetTimer();
      return false;
    });
  }, [resetTimer]);

  const clearCollinearWarn = useCallback(() => {
    if (warnTimerRef.current !== null) {
      window.clearTimeout(warnTimerRef.current);
      warnTimerRef.current = null;
    }
    setCollinearWarn(null);
  }, []);

  const handleCollinearDrag = useCallback(() => {
    setCollinearWarn("drag");
    if (warnTimerRef.current !== null) window.clearTimeout(warnTimerRef.current);
    warnTimerRef.current = window.setTimeout(() => {
      setCollinearWarn(prev => (prev === "drag" ? null : prev));
    }, 2800);
  }, []);

  const applyValidVertices = useCallback(
    (next: TriangleVertices) => {
      pauseForInteraction();
      clearCollinearWarn();
      setVertices(next);
      setCoordDraft(verticesToDraft(next));
    },
    [pauseForInteraction, clearCollinearWarn]
  );

  function handleCoordInputChange(vertex: VertexName, axis: "x" | "y", raw: string) {
    const nextDraft: CoordDraft = {
      ...coordDraft,
      [vertex]: { ...coordDraft[vertex], [axis]: raw },
    };
    setCoordDraft(nextDraft);

    const parsed: Record<VertexName, { x: number; y: number }> = {
      A: { x: Number(nextDraft.A.x), y: Number(nextDraft.A.y) },
      B: { x: Number(nextDraft.B.x), y: Number(nextDraft.B.y) },
      C: { x: Number(nextDraft.C.x), y: Number(nextDraft.C.y) },
    };
    const allFinite = (["A", "B", "C"] as VertexName[]).every(
      k =>
        nextDraft[k].x.trim() !== "" &&
        nextDraft[k].y.trim() !== "" &&
        Number.isFinite(parsed[k].x) &&
        Number.isFinite(parsed[k].y) &&
        Math.abs(parsed[k].x) <= 50 &&
        Math.abs(parsed[k].y) <= 50
    );
    if (!allFinite) return;

    const svgCandidate = verticesMathToSvg(parsed);
    const valid =
      topicId === "simson"
        ? computeCircumcircle(svgCandidate) !== null
        : isValidTriangle(svgCandidate, topicId === "nine" ? "nine" : "centers");

    if (!valid) {
      setCollinearWarn("input");
      return;
    }
    pauseForInteraction();
    clearCollinearWarn();
    setVertices(svgCandidate);
  }

  function restoreValidDraft() {
    clearCollinearWarn();
    setCoordDraft(verticesToDraft(vertices));
  }

  function chooseTopic(id: TopicId) {
    resetTimer();
    manualStepRef.current = true;
    clearCollinearWarn();
    setTopicId(id);
    setStep(0);
    setPlaying(false);
    setSpeedOpen(false);
    setRunId(v => v + 1);
  }

  function chooseStep(next: number) {
    const clamped = Math.max(0, Math.min(steps.length - 1, next));
    resetTimer();
    if (clamped !== step) manualStepRef.current = true;
    setStep(clamped);
    setPlaying(false);
  }

  function togglePlay() {
    if (playing) {
      setPlaying(false);
      return;
    }
    if (step >= steps.length - 1) {
      resetTimer();
      setStep(0);
      setRunId(v => v + 1);
    }
    manualStepRef.current = false;
    setPlaying(true);
  }

  function replay() {
    resetTimer();
    manualStepRef.current = false;
    setStep(0);
    setRunId(v => v + 1);
    setPlaying(true);
  }

  const zh = lang === "zh";

  // Contextual top-right badge inside SVG stage
  const stageBadge = useMemo(() => {
    if (isTriangleTopic) return SHAPE_LABELS[triangleKind][lang];
    if (topicId === "inscribed") {
      if (inscribedGeo.isSemicircle) return zh ? "半圓 · 泰勒斯 90°" : "Thales 90°";
      return inscribedGeo.cOnMinorArc
        ? zh
          ? "C 在劣弧 · 優圓心角"
          : "Minor Arc · Reflex θ"
        : zh
          ? "C 在優弧 · θ = 2φ"
          : "Major Arc · θ = 2φ";
    }
    if (topicId === "pythagoras") return `a=${pythA}, b=${pythB}, c=${pythMetrics.cPlain}`;
    if (topicId === "squares") return `(${sqA}+${sqB})² = ${sqMetrics.totalArea}`;
    return `n = ${oddN} → ${oddMetrics.sum}`;
  }, [
    isTriangleTopic,
    triangleKind,
    lang,
    topicId,
    inscribedGeo,
    zh,
    pythA,
    pythB,
    pythMetrics,
    sqA,
    sqB,
    sqMetrics,
    oddN,
    oddMetrics,
  ]);

  // Dynamic observation note inside Intuition Tip card
  const liveObservation = useMemo(() => {
    if (topicId === "triangle") {
      if (triangleKind === "equilateral") {
        return zh
          ? "目前是正三角形：G、I、O、H 四心完全重合，拖曳任一頂點立刻拉出歐拉線！"
          : "Equilateral triangle: G, I, O, H all coincide. Drag any vertex to reveal the Euler line!";
      }
      if (triangleKind === "right") {
        return zh
          ? "直角三角形特例：外心 O 恰好落在斜邊中點，垂心 H 正好是直角頂點！"
          : "Right triangle: Circumcenter O sits at the hypotenuse midpoint and Orthocenter H is at the right-angle vertex!";
      }
      if (triangleKind === "obtuse") {
        return zh
          ? "鈍角三角形特例：外心 O 與垂心 H 都落在三角形外部，但 O-G-H 依然精準維持 2 : 1！"
          : "Obtuse triangle: both O and H move outside the triangle, yet GH : OG remains 2 : 1!";
      }
    }
    if (topicId === "nine" && triangleKind === "right") {
      return zh
        ? "直角三角形中，垂心 H 位於直角頂點，部分垂足與頂點重合，但九點圓半徑仍是 R/2。"
        : "In a right triangle, H sits on the right vertex causing some points to coincide, while r₉ = R/2 still holds.";
    }
    if (topicId === "inscribed" && inscribedGeo.cOnMinorArc) {
      return zh
        ? `C 已跨入劣弧 AB！此時圓內接四邊形對角互補：φ (${fmt(inscribedGeo.inscribedAngle, 1)}°) + φ' (${fmt(inscribedGeo.majorArcInscribedAngle, 1)}°) = 180°。`
        : `C is on the minor arc! Cyclic opposite angles are supplementary: φ (${fmt(inscribedGeo.inscribedAngle, 1)}°) + φ' (${fmt(inscribedGeo.majorArcInscribedAngle, 1)}°) = 180°.`;
    }
    return "";
  }, [topicId, triangleKind, inscribedGeo, zh]);

  const dragHintText = useMemo(() => {
    if (topicId === "simson") return zh ? "拖曳 A、B、C 或沿圓拖曳 P" : "Drag A, B, C or P on circle";
    if (isTriangleTopic) return zh ? "拖曳頂點 A、B、C" : "Drag vertices A, B, C";
    if (topicId === "inscribed") return zh ? "繞整圓拖曳 A、B、C" : "Drag A, B, C around circle";
    return zh ? "調整下方參數即時觀察" : "Adjust sliders below";
  }, [topicId, isTriangleTopic, zh]);

  return (
    <div className="mf-shell">
      {/* Compact 46px Textbook Studio Header */}
      <header className="mf-header">
        <div className="mf-brand">
          <span className="mf-brand-mark" aria-hidden="true">
            <span>m</span>
            <i />
          </span>
          <span className="mf-brand-name">
            MathFlow<span>.</span>
          </span>
        </div>

        <div
          className="mf-topic-bar"
          ref={tabsRef}
          role="tablist"
          aria-label={zh ? "選擇數學主題" : "Select mathematics topic"}
        >
          {TOPICS.map(item => {
            const active = item.id === topicId;
            return (
              <button
                key={item.id}
                role="tab"
                aria-selected={active}
                className={`mf-topic-pill ${active ? "active" : ""}`}
                onClick={() => chooseTopic(item.id)}
              >
                <span className="mf-pill-idx">{item.index}</span>
                <span>{item.shortTitle[lang]}</span>
              </button>
            );
          })}
        </div>

        <div className="mf-lang-switch" role="group" aria-label="Language">
          <button
            className={lang === "zh" ? "active" : ""}
            aria-pressed={lang === "zh"}
            onClick={() => setLang("zh")}
          >
            繁中
          </button>
          <button
            className={lang === "en" ? "active" : ""}
            aria-pressed={lang === "en"}
            onClick={() => setLang("en")}
          >
            EN
          </button>
        </div>
      </header>

      {/* Main 60% / 40% Textbook Studio Split */}
      <main className="mf-studio">
        {/* LEFT COLUMN (60%): Full-height Paper-Grid Canvas + Slim Playback/Param Dock */}
        <section className="mf-canvas-col" ref={visualRef}>
          <div className="mf-stage-card">
            <div className="mf-stage-topbar">
              <div className="mf-stage-title">
                <span className="mf-fig-tag">FIG. {topicMeta.index}</span>
                <span className="mf-stage-name">{topicMeta.title[lang]}</span>
              </div>
              <div className="mf-stage-meta">
                <span className="mf-drag-pill">
                  <Hand size={12} />
                  {dragHintText}
                </span>
                <span className="mf-state-badge">{stageBadge}</span>
              </div>
            </div>

            {/* Collinear Warning Toast/Banner */}
            {collinearWarn && (
              <div className="mf-collinear-toast" role="alert">
                <AlertTriangle size={15} />
                <span>
                  {zh
                    ? "頂點 A、B、C 共線或重合（面積 = 0），外心與垂心無定義！"
                    : "Vertices A, B, C are collinear or coincident (Area = 0) — centers undefined!"}
                </span>
                <button
                  type="button"
                  onClick={
                    collinearWarn === "input"
                      ? restoreValidDraft
                      : () => applyValidVertices(initialVertices)
                  }
                >
                  {zh ? "恢復有效三角形" : "Restore Valid"}
                </button>
              </div>
            )}

            {/* SVG Interactive Canvas */}
            <div className="mf-svg-wrap" key={`scene-${topicId}-${runId}`}>
              {topicId === "triangle" || topicId === "nine" || topicId === "midline" ? (
                <TriangleScene
                  mode={topicId === "nine" ? "nine" : topicId === "midline" ? "midline" : "centers"}
                  step={step}
                  lang={lang}
                  compact={compact}
                  vertices={vertices}
                  onVerticesChange={applyValidVertices}
                  onInteractionStart={pauseForInteraction}
                  onCollinearAttempt={handleCollinearDrag}
                />
              ) : topicId === "simson" ? (
                <SimsonScene
                  step={step}
                  lang={lang}
                  compact={compact}
                  vertices={vertices}
                  onVerticesChange={applyValidVertices}
                  onInteractionStart={pauseForInteraction}
                  onCollinearAttempt={handleCollinearDrag}
                  angleDegrees={simsonAngle}
                  onAngleChange={deg => {
                    pauseForInteraction();
                    setSimsonAngle(deg);
                  }}
                />
              ) : topicId === "inscribed" ? (
                <InscribedAngleScene
                  step={step}
                  lang={lang}
                  compact={compact}
                  angles={inscribedAngles}
                  onAnglesChange={next => {
                    pauseForInteraction();
                    setInscribedAngles(next);
                  }}
                  onInteractionStart={pauseForInteraction}
                />
              ) : (
                <MathScene
                  topic={topicId}
                  step={step}
                  lang={lang}
                  compact={compact}
                  pythA={pythA}
                  pythB={pythB}
                  sqA={sqA}
                  sqB={sqB}
                  oddN={oddN}
                />
              )}
            </div>

            {/* Live Color-Coded Formula Strip */}
            <div className="mf-stage-formula">
              <Latex>{currentStep.formula}</Latex>
            </div>
          </div>

          {/* Slim Bottom Parameter & Playback Dock */}
          <div className="mf-dock">
            {/* Row 1: Topic-specific interactive parameters or presets */}
            <div className="mf-dock-params">
              {topicId === "pythagoras" && (
                <>
                  <label className="mf-slider-chip">
                    <span className="mf-chip-dot blue" />
                    <span>a = {pythA}</span>
                    <input
                      type="range"
                      min={1}
                      max={8}
                      step={1}
                      value={pythA}
                      aria-label="Leg a"
                      onChange={e => {
                        pauseForInteraction();
                        setPythA(Number(e.target.value));
                      }}
                    />
                  </label>
                  <label className="mf-slider-chip">
                    <span className="mf-chip-dot amber" />
                    <span>b = {pythB}</span>
                    <input
                      type="range"
                      min={1}
                      max={8}
                      step={1}
                      value={pythB}
                      aria-label="Leg b"
                      onChange={e => {
                        pauseForInteraction();
                        setPythB(Number(e.target.value));
                      }}
                    />
                  </label>
                  <div className="mf-preset-group">
                    {PYTHAGORAS_PRESETS.map(pr => (
                      <button
                        key={pr.label}
                        className={`mf-preset-btn ${pythA === pr.a && pythB === pr.b ? "active" : ""}`}
                        onClick={() => {
                          pauseForInteraction();
                          setPythA(pr.a);
                          setPythB(pr.b);
                        }}
                      >
                        {pr.label}
                      </button>
                    ))}
                  </div>
                </>
              )}

              {topicId === "squares" && (
                <>
                  <label className="mf-slider-chip">
                    <span className="mf-chip-dot blue" />
                    <span>a = {sqA}</span>
                    <input
                      type="range"
                      min={1}
                      max={8}
                      step={1}
                      value={sqA}
                      aria-label="Side a"
                      onChange={e => {
                        pauseForInteraction();
                        setSqA(Number(e.target.value));
                      }}
                    />
                  </label>
                  <label className="mf-slider-chip">
                    <span className="mf-chip-dot amber" />
                    <span>b = {sqB}</span>
                    <input
                      type="range"
                      min={1}
                      max={8}
                      step={1}
                      value={sqB}
                      aria-label="Side b"
                      onChange={e => {
                        pauseForInteraction();
                        setSqB(Number(e.target.value));
                      }}
                    />
                  </label>
                  <div className="mf-preset-group">
                    {SQUARES_PRESETS.map(pr => (
                      <button
                        key={pr.label}
                        className={`mf-preset-btn ${sqA === pr.a && sqB === pr.b ? "active" : ""}`}
                        onClick={() => {
                          pauseForInteraction();
                          setSqA(pr.a);
                          setSqB(pr.b);
                        }}
                      >
                        {pr.label}
                      </button>
                    ))}
                  </div>
                </>
              )}

              {topicId === "odd" && (
                <>
                  <label className="mf-slider-chip mf-slider-wide">
                    <span className="mf-chip-dot violet" />
                    <span>n = {oddN}</span>
                    <input
                      type="range"
                      min={1}
                      max={10}
                      step={1}
                      value={oddN}
                      aria-label="Number of odd layers n"
                      onChange={e => {
                        pauseForInteraction();
                        setOddN(Number(e.target.value));
                        if (step < 2) setStep(3);
                      }}
                    />
                  </label>
                  <div className="mf-preset-group">
                    {[3, 5, 7, 10].map(val => (
                      <button
                        key={val}
                        className={`mf-preset-btn ${oddN === val ? "active" : ""}`}
                        onClick={() => {
                          pauseForInteraction();
                          setOddN(val);
                          if (step < 2) setStep(3);
                        }}
                      >
                        n={val}
                      </button>
                    ))}
                  </div>
                </>
              )}

              {isTriangleTopic && (
                <>
                  <div className="mf-preset-group">
                    {TRIANGLE_PRESETS.map(pr => (
                      <button
                        key={pr.id}
                        className="mf-preset-btn"
                        onClick={() => applyValidVertices(pr.vertices)}
                      >
                        {zh ? pr.zh : pr.en}
                      </button>
                    ))}
                  </div>
                  {topicId === "simson" && (
                    <label className="mf-slider-chip">
                      <span className="mf-chip-dot blue" />
                      <span>P {Math.round(simsonAngle)}°</span>
                      <input
                        type="range"
                        min={0}
                        max={360}
                        step={1}
                        value={Math.round(simsonAngle)}
                        aria-label="Point P angle"
                        onChange={e => {
                          pauseForInteraction();
                          setSimsonAngle(Number(e.target.value));
                        }}
                      />
                    </label>
                  )}
                  <button
                    className="mf-reset-btn"
                    onClick={() => {
                      applyValidVertices(initialVertices);
                      if (topicId === "simson") setSimsonAngle(35);
                    }}
                    title={zh ? "重設圖形" : "Reset geometry"}
                  >
                    <RotateCcw size={12} />
                    {zh ? "重設" : "Reset"}
                  </button>
                </>
              )}

              {topicId === "inscribed" && (
                <>
                  <div className="mf-preset-group">
                    {INSCRIBED_PRESETS.map(pr => (
                      <button
                        key={pr.id}
                        className="mf-preset-btn"
                        onClick={() => {
                          pauseForInteraction();
                          setInscribedAngles(pr.angles);
                        }}
                      >
                        {zh ? pr.zh : pr.en}
                      </button>
                    ))}
                  </div>
                  <label className="mf-slider-chip">
                    <span className="mf-chip-dot blue" />
                    <span>C {Math.round(inscribedAngles.angleC)}°</span>
                    <input
                      type="range"
                      min={0}
                      max={359}
                      step={1}
                      value={Math.round(inscribedAngles.angleC)}
                      aria-label="Vertex C angle on circle"
                      onChange={e => {
                        pauseForInteraction();
                        setInscribedAngles(prev =>
                          resolveDraggedCircleAngle("C", Number(e.target.value), prev)
                        );
                      }}
                    />
                  </label>
                  <button
                    className="mf-reset-btn"
                    onClick={() => {
                      pauseForInteraction();
                      setInscribedAngles(INITIAL_INSCRIBED_ANGLES);
                    }}
                  >
                    <RotateCcw size={12} />
                    {zh ? "重設" : "Reset"}
                  </button>
                </>
              )}
            </div>

            {/* Row 2: Slim Playback Bar */}
            <div className="mf-player-row">
              <button
                className="mf-play-btn"
                onClick={togglePlay}
                aria-label={playing ? (zh ? "暫停" : "Pause") : zh ? "播放" : "Play"}
              >
                {playing ? <Pause size={15} fill="currentColor" /> : <Play size={15} fill="currentColor" />}
              </button>
              <button
                className="mf-icon-btn"
                onClick={() => chooseStep(step - 1)}
                disabled={step === 0}
                aria-label={zh ? "上一步" : "Previous step"}
              >
                <ArrowLeft size={15} />
              </button>
              <button
                className="mf-icon-btn"
                onClick={() => chooseStep(step + 1)}
                disabled={step >= steps.length - 1}
                aria-label={zh ? "下一步" : "Next step"}
              >
                <ArrowRight size={15} />
              </button>
              <div className="mf-scrubber">
                <input
                  type="range"
                  min={0}
                  max={steps.length - 1}
                  value={step}
                  aria-label={zh ? "步驟進度" : "Step progress"}
                  onChange={e => chooseStep(Number(e.target.value))}
                  style={
                    {
                      "--pct": `${(step / Math.max(1, steps.length - 1)) * 100}%`,
                    } as React.CSSProperties
                  }
                />
              </div>
              <span className="mf-step-counter">
                {step + 1} / {steps.length}
              </span>
              <button
                className="mf-icon-btn"
                onClick={replay}
                aria-label={zh ? "重新播放" : "Replay"}
                title={zh ? "重新播放" : "Replay"}
              >
                <RotateCcw size={14} />
              </button>
              <div className="mf-speed-wrap">
                <button
                  className="mf-speed-btn"
                  onClick={() => setSpeedOpen(open => !open)}
                  aria-expanded={speedOpen}
                >
                  {speed}× <ChevronDown size={11} />
                </button>
                {speedOpen && (
                  <div className="mf-speed-menu">
                    {[0.5, 1, 1.5, 2].map(v => (
                      <button
                        key={v}
                        onClick={() => {
                          setSpeed(v);
                          setSpeedOpen(false);
                        }}
                      >
                        {v}× {speed === v && <Check size={12} />}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>
        </section>

        {/* RIGHT COLUMN (40%, independently scrollable with 56px bottom clearance) */}
        <aside className="mf-inspector-col" aria-live="polite">
          {/* Card 1: Active Theorem & Step Equation */}
          <div className="mf-card mf-theorem-card">
            <div className="mf-card-head">
              <span className="mf-kicker">{topicMeta.category[lang]} · {topicMeta.enSub}</span>
              <span className="mf-step-badge">
                {zh ? `步驟 ${step + 1} / ${steps.length}` : `STEP ${step + 1} / ${steps.length}`}
              </span>
            </div>
            <h2 className="mf-step-title">{currentStep.title}</h2>
            <p className="mf-step-desc">
              <RichMathText text={currentStep.description} />
            </p>
            <div className="mf-eq-box">
              <span className="mf-eq-label">
                {zh ? "核心定理與動態公式" : "LIVE COLOR-CODED EQUATION"}
              </span>
              <Latex display>{currentStep.formula}</Latex>
            </div>
            {proofBlock && (
              <details className="mf-proof-accordion">
                <summary>{proofBlock.summary}</summary>
                <div className="mf-proof-body">
                  {proofBlock.items.map((item, idx) =>
                    item.type === "text" ? (
                      <p key={idx}>
                        <RichMathText text={item.value} />
                      </p>
                    ) : (
                      <div key={idx} className="mf-proof-math">
                        <Latex display>{item.value}</Latex>
                      </div>
                    )
                  )}
                </div>
              </details>
            )}
          </div>

          {/* Card 2: Clickable Step-by-Step Visual Proof Path */}
          <div className="mf-card mf-steps-card">
            <div className="mf-card-head">
              <span className="mf-kicker">
                {zh ? "互動視覺證明步驟" : "VISUAL PROOF STEPS"}
              </span>
              <span className="mf-muted-hint">
                {zh ? "點擊跳轉進度" : "Click to jump"}
              </span>
            </div>
            <div className="mf-step-list">
              {steps.map((st, idx) => {
                const isCur = idx === step;
                const isDone = idx < step;
                return (
                  <button
                    key={idx}
                    className={`mf-step-row ${isCur ? "current" : ""} ${isDone ? "done" : ""}`}
                    onClick={() => chooseStep(idx)}
                  >
                    <span className="mf-step-num">
                      {isDone ? <Check size={11} /> : String(idx + 1).padStart(2, "0")}
                    </span>
                    <span className="mf-step-text">{st.title}</span>
                    {isCur && <ArrowRight size={13} className="mf-step-arrow" />}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Card 3: Live Numeric Measurements HUD (+ Editable Vertex Coordinates) */}
          <div className="mf-card mf-hud-card">
            <div className="mf-card-head">
              <span className="mf-kicker">
                <Ruler size={12} /> {zh ? "即時數值測量 HUD" : "LIVE MEASUREMENTS HUD"}
              </span>
              {isTriangleTopic && (
                <span className="mf-muted-hint">
                  {zh ? "可直接編輯頂點座標" : "Editable coords"}
                </span>
              )}
            </div>

            {/* Editable Vertex Coordinates for Triangle / Nine / Simson / Midline */}
            {isTriangleTopic && (
              <div className={`mf-coord-editor ${collinearWarn === "input" ? "error" : ""}`}>
                {(["A", "B", "C"] as VertexName[]).map(vName => (
                  <div key={vName} className="mf-coord-row">
                    <span className="mf-vertex-tag">{vName}</span>
                    <label>
                      <span>x</span>
                      <input
                        type="number"
                        step="0.5"
                        value={coordDraft[vName].x}
                        aria-label={`${vName} x coordinate`}
                        onChange={e => handleCoordInputChange(vName, "x", e.target.value)}
                      />
                    </label>
                    <label>
                      <span>y</span>
                      <input
                        type="number"
                        step="0.5"
                        value={coordDraft[vName].y}
                        aria-label={`${vName} y coordinate`}
                        onChange={e => handleCoordInputChange(vName, "y", e.target.value)}
                      />
                    </label>
                  </div>
                ))}
              </div>
            )}

            {/* Topic-specific live metrics grid */}
            {topicId === "triangle" && (
              <div className="mf-hud-grid">
                <div className="mf-metric blue">
                  <span>{zh ? "重心 G" : "Centroid G"}</span>
                  <strong>{fmtCoord(svgToMath(triangleGeo.G))}</strong>
                </div>
                <div className="mf-metric emerald">
                  <span>{zh ? "內心 I" : "Incenter I"}</span>
                  <strong>{fmtCoord(svgToMath(triangleGeo.I))}</strong>
                </div>
                <div className="mf-metric amber">
                  <span>{zh ? "外心 O" : "Circumcenter O"}</span>
                  <strong>{fmtCoord(svgToMath(triangleGeo.O))}</strong>
                </div>
                <div className="mf-metric rose">
                  <span>{zh ? "垂心 H" : "Orthocenter H"}</span>
                  <strong>{fmtCoord(svgToMath(triangleGeo.H))}</strong>
                </div>
                <div className="mf-metric">
                  <span>OG · GH</span>
                  <strong>
                    {fmtFixed(triangleGeo.distOG / MATH_SCALE, 2)} ·{" "}
                    {fmtFixed(triangleGeo.distGH / MATH_SCALE, 2)}
                  </strong>
                </div>
                <div className="mf-metric violet highlight">
                  <span>{zh ? "歐拉線比 GH : OG" : "Euler Ratio GH : OG"}</span>
                  <strong>
                    {triangleGeo.eulerRatio !== null
                      ? `${fmtFixed(triangleGeo.eulerRatio, 2)} : 1 ✓`
                      : zh
                        ? "重合 (0 : 0)"
                        : "Coincident"}
                  </strong>
                </div>
              </div>
            )}

            {topicId === "nine" && (
              <div className="mf-hud-grid">
                <div className="mf-metric amber">
                  <span>{zh ? "外心 O" : "Circumcenter O"}</span>
                  <strong>{fmtCoord(svgToMath(triangleGeo.O))}</strong>
                </div>
                <div className="mf-metric rose">
                  <span>{zh ? "垂心 H" : "Orthocenter H"}</span>
                  <strong>{fmtCoord(svgToMath(triangleGeo.H))}</strong>
                </div>
                <div className="mf-metric violet">
                  <span>{zh ? "九點圓心 N" : "Center N=(O+H)/2"}</span>
                  <strong>{fmtCoord(svgToMath(triangleGeo.N))}</strong>
                </div>
                <div className="mf-metric">
                  <span>R · r₉</span>
                  <strong>
                    {fmtFixed(triangleGeo.circumradius / MATH_SCALE, 2)} ·{" "}
                    {fmtFixed(triangleGeo.nineRadius / MATH_SCALE, 2)}
                  </strong>
                </div>
                <div className="mf-metric violet highlight span-2">
                  <span>{zh ? "半徑驗證 r₉ / R" : "Radius Ratio r₉ / R"}</span>
                  <strong>
                    {fmtFixed(triangleGeo.nineRadiusRatio, 3)} (= ½) ·{" "}
                    {zh ? "最大偏差" : "Max err"}{" "}
                    {(triangleGeo.maxNineResidual / MATH_SCALE).toExponential(1)} ✓
                  </strong>
                </div>
              </div>
            )}

            {topicId === "simson" && simsonGeo && (
              <div className="mf-hud-grid">
                <div className="mf-metric blue">
                  <span>{zh ? "動點 P" : "Point P"}</span>
                  <strong>{fmtCoord(svgToMath(simsonGeo.P))}</strong>
                </div>
                <div className="mf-metric emerald">
                  <span>{zh ? "垂足 D (⊥BC)" : "Foot D (⊥BC)"}</span>
                  <strong>{fmtCoord(svgToMath(simsonGeo.feet[0]))}</strong>
                </div>
                <div className="mf-metric emerald">
                  <span>{zh ? "垂足 E (⊥CA)" : "Foot E (⊥CA)"}</span>
                  <strong>{fmtCoord(svgToMath(simsonGeo.feet[1]))}</strong>
                </div>
                <div className="mf-metric emerald">
                  <span>{zh ? "垂足 F (⊥AB)" : "Foot F (⊥AB)"}</span>
                  <strong>{fmtCoord(svgToMath(simsonGeo.feet[2]))}</strong>
                </div>
                <div className="mf-metric rose highlight span-2">
                  <span>{zh ? "共線驗證 Area(△DEF)" : "Collinearity Area Δ(D,E,F)"}</span>
                  <strong>
                    {fmtFixed(simsonGeo.collinearityAreaMath, 5)} ≈ 0{" "}
                    {zh ? "✓ 共線" : "✓ Collinear"}
                  </strong>
                </div>
              </div>
            )}

            {topicId === "midline" && (
              <div className="mf-hud-grid">
                <div className="mf-metric blue">
                  <span>{zh ? "AB 中點 D" : "Midpoint D (AB)"}</span>
                  <strong>{fmtCoord(svgToMath(triangleGeo.midD))}</strong>
                </div>
                <div className="mf-metric amber">
                  <span>{zh ? "AC 中點 E" : "Midpoint E (AC)"}</span>
                  <strong>{fmtCoord(svgToMath(triangleGeo.midE))}</strong>
                </div>
                <div className="mf-metric emerald">
                  <span>DE · BC</span>
                  <strong>
                    {fmtFixed(triangleGeo.lenDE / MATH_SCALE, 2)} ·{" "}
                    {fmtFixed(triangleGeo.lenBC / MATH_SCALE, 2)}
                  </strong>
                </div>
                <div className="mf-metric emerald highlight">
                  <span>DE / BC</span>
                  <strong>{fmtFixed(triangleGeo.midlineRatio, 3)} (= ½) ✓</strong>
                </div>
                <div className="mf-metric span-2">
                  <span>{zh ? "平行傾角 & 面積比" : "Parallel Angle & Area Ratio"}</span>
                  <strong>
                    {fmt(triangleGeo.parallelAngleDeg, 1)}° (DE ∥ BC) · △ADE/△ABC ={" "}
                    {fmtFixed(triangleGeo.midlineAreaRatio, 2)}
                  </strong>
                </div>
              </div>
            )}

            {topicId === "inscribed" && (
              <div className="mf-hud-grid">
                <div className="mf-metric rose">
                  <span>
                    {inscribedGeo.cOnMinorArc
                      ? zh
                        ? "優圓心角 θ = ∠AOB"
                        : "Reflex θ = ∠AOB"
                      : zh
                        ? "圓心角 θ = ∠AOB"
                        : "Central θ = ∠AOB"}
                  </span>
                  <strong>{fmt(inscribedGeo.centralAngle, 1)}°</strong>
                </div>
                <div className="mf-metric emerald">
                  <span>{zh ? "圓周角 φ = ∠ACB" : "Inscribed φ = ∠ACB"}</span>
                  <strong>{fmt(inscribedGeo.inscribedAngle, 1)}°</strong>
                </div>
                <div className="mf-metric violet highlight">
                  <span>{zh ? "倍角比 θ / φ" : "Ratio θ / φ"}</span>
                  <strong>
                    {fmtFixed(inscribedGeo.centralAngle / inscribedGeo.inscribedAngle, 2)} ✓
                  </strong>
                </div>
                <div className="mf-metric blue">
                  <span>{zh ? "圓內接四邊形對角和" : "Cyclic Quad φ + φ′"}</span>
                  <strong>
                    {fmt(inscribedGeo.majorArcInscribedAngle, 1)}° +{" "}
                    {fmt(inscribedGeo.minorArcInscribedAngle, 1)}° = 180°
                  </strong>
                </div>
              </div>
            )}

            {topicId === "pythagoras" && (
              <div className="mf-hud-grid">
                <div className="mf-metric blue">
                  <span>a · a²</span>
                  <strong>
                    {pythMetrics.a} · {pythMetrics.a2}
                  </strong>
                </div>
                <div className="mf-metric amber">
                  <span>b · b²</span>
                  <strong>
                    {pythMetrics.b} · {pythMetrics.b2}
                  </strong>
                </div>
                <div className="mf-metric violet highlight">
                  <span>c · c²</span>
                  <strong>
                    {pythMetrics.cPlain} · {pythMetrics.c2}
                  </strong>
                </div>
                <div className="mf-metric rose">
                  <span>{zh ? "4 三角形 (2ab)" : "4 Triangles (2ab)"}</span>
                  <strong>{pythMetrics.fourTrianglesArea}</strong>
                </div>
              </div>
            )}

            {topicId === "squares" && (
              <div className="mf-hud-grid">
                <div className="mf-metric blue">
                  <span>a²</span>
                  <strong>
                    {sqMetrics.a}² = {sqMetrics.a2}
                  </strong>
                </div>
                <div className="mf-metric emerald">
                  <span>2ab</span>
                  <strong>
                    2({sqMetrics.ab}) = {sqMetrics.twoAb}
                  </strong>
                </div>
                <div className="mf-metric amber">
                  <span>b²</span>
                  <strong>
                    {sqMetrics.b}² = {sqMetrics.b2}
                  </strong>
                </div>
                <div className="mf-metric violet highlight">
                  <span>(a + b)²</span>
                  <strong>
                    {sqMetrics.sum}² = {sqMetrics.totalArea} ✓
                  </strong>
                </div>
              </div>
            )}

            {topicId === "odd" && (
              <div className="mf-hud-grid">
                <div className="mf-metric blue">
                  <span>{zh ? "層數 n" : "Layers n"}</span>
                  <strong>{oddMetrics.n}</strong>
                </div>
                <div className="mf-metric rose">
                  <span>{zh ? "最外層 2n − 1" : "Outer Layer 2n − 1"}</span>
                  <strong>+{oddMetrics.lastOdd}</strong>
                </div>
                <div className="mf-metric emerald highlight span-2">
                  <span>{zh ? "總和 1 + 3 + … + (2n−1)" : "Total Sum"}</span>
                  <strong>
                    {oddMetrics.n}² = {oddMetrics.sum} ✓
                  </strong>
                </div>
              </div>
            )}
          </div>

          {/* Card 4: Plain-Language Intuition Tip */}
          <div className="mf-card mf-tip-card">
            <div className="mf-tip-head">
              <Lightbulb size={15} />
              <span>{zh ? "直覺提示" : "INTUITION TIP"}</span>
            </div>
            <p className="mf-tip-text">
              <RichMathText text={currentStep.insight} />
            </p>
            {liveObservation && (
              <div className="mf-tip-obs">
                <strong>{zh ? "動態觀察" : "LIVE NOTE"}</strong>
                <span>{liveObservation}</span>
              </div>
            )}
          </div>
        </aside>
      </main>
    </div>
  );
}
