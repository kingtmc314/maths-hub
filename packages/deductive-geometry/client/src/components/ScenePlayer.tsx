import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ChevronLeft,
  ChevronRight,
  FastForward,
  Lightbulb,
  Pause,
  Play,
  RotateCcw,
} from "lucide-react";
import {
  DEFAULT_VIEWBOX,
  sceneText,
  type Scene,
  type ScenePreset,
  type SceneValues,
} from "@/lib/scenes";
import { StepContext } from "./geo/StepContext";
import { MathProse } from "./MathTex";
import { useLang } from "@/contexts/LanguageContext";

const DWELL = 4600;

export function useSceneController(scene: Scene, autoPlay = false) {
  const total = scene.steps.length;
  const initialStep = autoPlay ? 0 : Math.max(0, total - 1);
  const [step, setStep] = useState(initialStep);
  const [playing, setPlaying] = useState(autoPlay);
  const defaults = useMemo<SceneValues>(
    () => Object.fromEntries((scene.params ?? []).map((p) => [p.id, p.value])),
    [scene],
  );
  const [values, setValues] = useState<SceneValues>(defaults);
  const [reduce, setReduce] = useState(false);

  useEffect(() => {
    setValues(defaults);
    setStep(autoPlay ? 0 : Math.max(0, scene.steps.length - 1));
    setPlaying(autoPlay);
  }, [defaults, autoPlay, scene.steps.length]);

  useEffect(() => {
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    setReduce(mq.matches);
    const onChange = (e: MediaQueryListEvent) => setReduce(e.matches);
    mq.addEventListener("change", onChange);
    return () => mq.removeEventListener("change", onChange);
  }, []);

  const go = useCallback(
    (next: number) => setStep(Math.max(0, Math.min(total - 1, next))),
    [total],
  );

  useEffect(() => {
    if (!playing || reduce) return;
    if (step >= total - 1) {
      setPlaying(false);
      return;
    }
    const id = window.setTimeout(() => setStep((s) => Math.min(total - 1, s + 1)), DWELL);
    return () => window.clearTimeout(id);
  }, [playing, step, total, reduce]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && target.closest("input, textarea, select, [contenteditable='true']")) return;
      if (e.key === "ArrowRight") {
        e.preventDefault();
        setPlaying(false);
        go(step + 1);
      } else if (e.key === "ArrowLeft") {
        e.preventDefault();
        setPlaying(false);
        go(step - 1);
      } else if (e.key === " " || e.code === "Space") {
        e.preventDefault();
        if (step >= total - 1) {
          setStep(0);
          setPlaying(true);
        } else {
          setPlaying((p) => !p);
        }
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [step, total, go]);

  const restart = useCallback(() => {
    setStep(0);
    setPlaying(false);
  }, []);

  const jumpEnd = useCallback(() => {
    setPlaying(false);
    setStep(total - 1);
  }, [total]);

  const setParam = useCallback(
    (id: string, raw: string) => {
      const spec = scene.params?.find((p) => p.id === id);
      if (!spec) return;
      const n = Number(raw);
      if (!Number.isFinite(n)) return;
      const next = Math.min(spec.max, Math.max(spec.min, n));
      setValues((prev) => ({ ...prev, [id]: next }));
      setPlaying(false);
    },
    [scene],
  );

  const change = useCallback((patch: SceneValues) => {
    setValues((prev) => ({ ...prev, ...patch }));
    setPlaying(false);
  }, []);

  const applyPreset = useCallback(
    (preset: ScenePreset) => {
      setValues((prev) => ({ ...prev, ...preset.values }));
      if (preset.step !== undefined) {
        go(preset.step);
      }
      setPlaying(false);
    },
    [go],
  );

  const resetValues = useCallback(() => {
    setValues(defaults);
    setPlaying(false);
  }, [defaults]);

  return {
    step,
    total,
    playing,
    values,
    defaults,
    go,
    setPlaying,
    restart,
    jumpEnd,
    setParam,
    change,
    applyPreset,
    resetValues,
  };
}

export type SceneController = ReturnType<typeof useSceneController>;

export function SceneStage({
  scene,
  ctrl,
}: {
  scene: Scene;
  ctrl: SceneController;
}) {
  const { lang, t } = useLang();
  const { step, total, playing, values, go, setPlaying, restart, jumpEnd, setParam, change, applyPreset, resetValues } = ctrl;
  const visibleParams = useMemo(
    () => (scene.params ?? []).filter((p) => !p.hidden),
    [scene],
  );
  const Figure = scene.Figure;
  const progress = ((step + 1) / total) * 100;

  return (
    <div className="plate studio-plate">
      <div className="plate-head studio-plate-head">
        <div style={{ display: "flex", alignItems: "baseline", gap: 8, minWidth: 0, flexWrap: "wrap" }}>
          <h2 className="studio-scene-name">{lang === "zh" ? scene.zh : scene.title}</h2>
          <span className="studio-scene-sub">
            {lang === "zh" ? scene.title : scene.zh}
          </span>
        </div>
        <div className="stage-legend-inline" aria-hidden>
          <span><i style={{ background: "var(--ink)" }} />{t("已知", "Given")}</span>
          <span><i style={{ background: "var(--amber)" }} />{t("輔助", "Aux")}</span>
          <span><i style={{ background: "var(--blue)" }} />{t("推導", "Deduced")}</span>
          <span><i style={{ background: "var(--coral)" }} />{t("重點", "Focus")}</span>
          <span><i style={{ background: "var(--mint)" }} />{t("結論", "Result")}</span>
        </div>
      </div>

      <div className="plate-body studio-canvas-body">
        <span className="reg reg-tl" />
        <span className="reg reg-tr" />
        <span className="reg reg-bl" />
        <span className="reg reg-br" />
        <svg
          className="geo-svg studio-svg"
          viewBox={scene.viewBox ?? DEFAULT_VIEWBOX}
          preserveAspectRatio="xMidYMid meet"
          role="img"
          aria-label={`${scene.title} ${scene.zh}`}
        >
          <StepContext.Provider value={step}>
            <Figure values={values} onChange={change} />
          </StepContext.Provider>
        </svg>
      </div>

      {/* Compact Control Dock: Presets + Live Sliders + Transport */}
      <div className="studio-dock">
        {scene.presets?.length || visibleParams.length ? (
          <div className="dock-controls">
            {scene.presets?.length ? (
              <div className="preset-strip">
                <span className="preset-tag">{t("預設", "PRESETS")}</span>
                {scene.presets.map((pr) => {
                  const isActive = Object.entries(pr.values).every(
                    ([k, val]) => Math.abs((values[k] ?? NaN) - val) < 1e-4,
                  );
                  return (
                    <button
                      key={pr.id}
                      type="button"
                      className={`preset-btn ${isActive ? "is-on" : ""}`}
                      onClick={() => applyPreset(pr)}
                    >
                      {lang === "zh" ? pr.labelZh : pr.labelEn}
                    </button>
                  );
                })}
              </div>
            ) : null}

            {visibleParams.length ? (
              <div className="param-inline-row">
                {visibleParams.map((p) => (
                  <label className="param-chip" key={p.id}>
                    <span className="param-chip-lbl">
                      {lang === "zh" ? p.label : (p.labelEn ?? p.label)}
                    </span>
                    <input
                      className="param-chip-range"
                      type="range"
                      min={p.min}
                      max={p.max}
                      step={p.step ?? 1}
                      value={values[p.id] ?? p.value}
                      onChange={(e) => setParam(p.id, e.target.value)}
                      aria-label={`${p.label} slider`}
                    />
                    <span className="param-chip-num">
                      <input
                        type="number"
                        min={p.min}
                        max={p.max}
                        step={p.step ?? 1}
                        value={values[p.id] ?? p.value}
                        onChange={(e) => setParam(p.id, e.target.value)}
                        aria-label={`${p.label} value`}
                      />
                      {p.unit ? <em>{p.unit}</em> : null}
                    </span>
                  </label>
                ))}
                <button type="button" className="param-reset" onClick={resetValues} title={t("重設數值", "Reset values")}>
                  {t("重設", "Reset")}
                </button>
              </div>
            ) : null}
          </div>
        ) : null}

        <div className="player-bar studio-player-bar">
          <button type="button" className="ctrl" onClick={restart} aria-label={t("重設到第一步", "Reset to step 1")} title={t("重設至第 1 步", "Reset to step 1")}>
            <RotateCcw size={14} strokeWidth={2.2} />
          </button>
          <button
            type="button"
            className="ctrl"
            onClick={() => {
              setPlaying(false);
              go(step - 1);
            }}
            disabled={step === 0}
            aria-label={t("上一步", "Previous step")}
            title={t("上一步 (←)", "Prev (←)")}
          >
            <ChevronLeft size={16} strokeWidth={2.4} />
          </button>
          <button
            type="button"
            className="ctrl ctrl-primary"
            onClick={() => {
              if (step >= total - 1) {
                go(0);
                setPlaying(true);
              } else {
                setPlaying((p) => !p);
              }
            }}
            aria-label={playing ? t("暫停", "Pause") : t("自動播放", "Play")}
            title={t("播放 / 暫停 (Space)", "Play / Pause (Space)")}
          >
            {playing ? <Pause size={15} strokeWidth={2.4} /> : <Play size={15} strokeWidth={2.4} />}
          </button>
          <button
            type="button"
            className="ctrl"
            onClick={() => {
              setPlaying(false);
              go(step + 1);
            }}
            disabled={step >= total - 1}
            aria-label={t("下一步", "Next step")}
            title={t("下一步 (→)", "Next (→)")}
          >
            <ChevronRight size={16} strokeWidth={2.4} />
          </button>
          <button
            type="button"
            className="mini-pill"
            onClick={jumpEnd}
            disabled={step === total - 1}
            title={t("直接查看完整證明", "Jump to final conclusion")}
          >
            <FastForward size={12} />
            <span>{t("直達結論", "Final")}</span>
          </button>

          <div className="dots" aria-hidden>
            {scene.steps.map((_, i) => (
              <button
                key={i}
                type="button"
                className={`dot ${i <= step ? "is-on" : ""} ${i === step ? "is-current" : ""}`}
                onClick={() => {
                  setPlaying(false);
                  go(i);
                }}
                tabIndex={-1}
              />
            ))}
          </div>

          <div className="player-meta">
            <span>
              {String(step + 1).padStart(2, "0")} / {String(total).padStart(2, "0")}
            </span>
          </div>

          <div className="player-track" aria-hidden>
            <div
              key={`${step}-${playing}`}
              className="player-fill"
              style={{
                width: playing ? undefined : `${progress}%`,
                animationDuration: `${DWELL}ms`,
                animationPlayState: playing ? "running" : "paused",
                ...(playing ? {} : { animation: "none" }),
              }}
            />
          </div>
        </div>
      </div>
    </div>
  );
}

export function SceneProofPanel({
  scene,
  ctrl,
  accent = "var(--blue)",
  fallbackIntuitionZh,
  fallbackIntuitionEn,
}: {
  scene: Scene;
  ctrl: SceneController;
  accent?: string;
  fallbackIntuitionZh?: string;
  fallbackIntuitionEn?: string;
}) {
  const { lang, t } = useLang();
  const { step, total, values, go, setPlaying } = ctrl;
  const activeRef = useRef<HTMLButtonElement | null>(null);

  useEffect(() => {
    activeRef.current?.scrollIntoView({ block: "nearest", behavior: "smooth" });
  }, [step]);

  const intuition =
    lang === "zh"
      ? (scene.intuitionZh ?? fallbackIntuitionZh)
      : (scene.intuitionEn ?? fallbackIntuitionEn ?? scene.intuitionZh);

  return (
    <div className="inspector-stack">
      {intuition ? (
        <div className="intuition-card">
          <div className="intuition-head">
            <Lightbulb size={13} />
            <span>{t("白話直覺 · Plain-Language Intuition", "Plain-Language Intuition")}</span>
          </div>
          <p>
            <MathProse text={intuition} />
          </p>
        </div>
      ) : null}

      <div className="proof-header-row">
        <span className="eyebrow">{t("逐步推導 · 點擊可跳步", "Step-by-step Proof · Click any step")}</span>
        <span className="mono" style={{ color: accent, fontWeight: 600 }}>
          {String(step + 1).padStart(2, "0")} / {String(total).padStart(2, "0")}
        </span>
      </div>

      <div className="proof">
        {scene.steps.map((s, i) => {
          const state = i < step ? "is-done" : i === step ? "is-current" : "is-future";
          const rawStmt =
            lang === "en" && s.statementEn ? sceneText(s.statementEn, values) : sceneText(s.statement, values);
          const rawNote =
            lang === "en" && s.noteEn ? sceneText(s.noteEn, values) : sceneText(s.note, values);
          const title = lang === "en" && s.titleEn ? s.titleEn : s.title;

          return (
            <button
              key={i}
              ref={i === step ? activeRef : null}
              type="button"
              className={`step step-clickable ${state}`}
              onClick={() => {
                setPlaying(false);
                go(i);
              }}
            >
              <div className="step-num">{String(i + 1).padStart(2, "0")}</div>
              <div className="step-body">
                <div className="step-kicker">{title}</div>
                <div className="step-statement">
                  <MathProse text={rawStmt} />
                </div>
                {i <= step ? (
                  <>
                    {rawNote ? (
                      <div className="step-note">
                        <MathProse text={rawNote} />
                      </div>
                    ) : null}
                    {s.reason || s.extra ? (
                      <div className="step-reason">
                        {s.reason ? <span className="reason">{s.reason}</span> : null}
                        {s.extra ? <span className="chip chip-extra">{t("EXTRA 額外", "EXTRA")}</span> : null}
                      </div>
                    ) : null}
                  </>
                ) : (
                  <div className="step-locked">{t("點擊展開此步 →", "Click to reveal →")}</div>
                )}
              </div>
            </button>
          );
        })}
      </div>
    </div>
  );
}

type Props = {
  scene: Scene;
  accent?: string;
  autoPlay?: boolean;
};

/** Standalone ScenePlayer with autoPlay disabled by default. */
export function ScenePlayer({ scene, accent = "var(--blue)", autoPlay = false }: Props) {
  const ctrl = useSceneController(scene, autoPlay);
  return (
    <div className="work-grid studio-grid">
      <SceneStage scene={scene} ctrl={ctrl} />
      <div className="card studio-inspector">
        <div className="inspector-body">
          <SceneProofPanel scene={scene} ctrl={ctrl} accent={accent} />
        </div>
      </div>
    </div>
  );
}
