import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent,
} from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import {
  BookOpen,
  ChevronLeft,
  ChevronRight,
  Compass,
  Layers,
  Lightbulb,
  Pause,
  Play,
  ScanLine,
  Sparkles,
  TriangleAlert,
} from "lucide-react";
import KaTeXRenderer from "./KaTeXRenderer";
import { useLang } from "@/contexts/LangContext";
import { reasoningScenes, type Calculation, type Scene } from "@/lib/reasoning";

function HintText({ text }: { text: string }) {
  return (
    <>
      {text
        .split(/(\$[^$]+\$)/g)
        .map((part, i) =>
          part.startsWith("$") && part.endsWith("$") ? (
            <KaTeXRenderer
              key={i}
              latex={part.slice(1, -1)}
              className="hint-math"
            />
          ) : (
            <span key={i}>{part}</span>
          )
        )}
    </>
  );
}

type StrategyTheme = "ibp" | "trigsub" | "sub" | "pf" | "king" | "direct";

interface StrategyTile {
  label: string;
  latex: string;
  tone?: "accent" | "muted";
}

interface StrategyInfo {
  theme: StrategyTheme;
  badgeZh: string;
  badgeEn: string;
  titleZh: string;
  titleEn: string;
  ruleLatex: string;
  tiles: StrategyTile[];
  showTriangle?: boolean;
}

/** Safely split top-level comma-separated assignments like "u = x, \\quad dv = \\sin(x)\\,dx" */
function extractAssignments(scenes: Scene[]): Record<string, string> {
  const found: Record<string, string> = {};
  for (const s of scenes) {
    const src = s.latex;
    // Split on top-level commas outside braces/parens
    const parts: string[] = [];
    let depth = 0;
    let start = 0;
    for (let i = 0; i < src.length; i++) {
      const ch = src[i];
      if (ch === "\\") {
        i++;
        continue;
      }
      if (ch === "{" || ch === "(" || ch === "[") depth++;
      else if (ch === "}" || ch === ")" || ch === "]") depth = Math.max(0, depth - 1);
      else if (ch === "," && depth === 0) {
        parts.push(src.slice(start, i));
        start = i + 1;
      }
    }
    parts.push(src.slice(start));

    for (const rawPart of parts) {
      const cleaned = rawPart.replace(/\\(?:quad|qquad|,|;|!)/g, " ").trim();
      const eqIdx = cleaned.indexOf("=");
      if (eqIdx <= 0) continue;
      const lhs = cleaned.slice(0, eqIdx).trim();
      const rhs = cleaned.slice(eqIdx + 1).trim();
      if (!rhs || rhs.length > 90) continue;
      // Verify balanced braces in rhs
      let b = 0;
      let ok = true;
      for (let i = 0; i < rhs.length; i++) {
        if (rhs[i] === "\\") {
          i++;
          continue;
        }
        if (rhs[i] === "{") b++;
        else if (rhs[i] === "}") {
          b--;
          if (b < 0) ok = false;
        }
      }
      if (!ok || b !== 0) continue;
      if (/^(u|du|dv|v|p|dp|dq|q|t|dt|x|dx)$/.test(lhs) && !found[lhs]) {
        found[lhs] = rhs;
      }
    }
  }
  return found;
}

function buildStrategy(result: Calculation, scenes: Scene[]): StrategyInfo {
  const m = (result.status === "ok" ? result.method : "").toLowerCase();
  const a = extractAssignments(scenes);

  if (/king|symmetry|odd|even/.test(m)) {
    return {
      theme: "king",
      badgeZh: "對稱策略",
      badgeEn: "SYMMETRY",
      titleZh: /odd/.test(m)
        ? "奇函數對稱區間消去"
        : "King 性質：區間對稱替換",
      titleEn: /odd/.test(m)
        ? "Odd Function on Symmetric Interval"
        : "King's Property Symmetry Swap",
      ruleLatex: /odd/.test(m)
        ? "\\int_{-a}^{a} f(x)\\,dx = 0 \\quad (f(-x)=-f(x))"
        : "\\int_a^b f(x)\\,dx = \\int_a^b f(a+b-x)\\,dx",
      tiles: [],
    };
  }

  if (/trigonometric substitution|trig sub/.test(m)) {
    const tiles: StrategyTile[] = [];
    if (a.x) tiles.push({ label: "Sub", latex: `x = ${a.x}`, tone: "accent" });
    if (a.dx) tiles.push({ label: "Diff", latex: `dx = ${a.dx}` });
    return {
      theme: "trigsub",
      badgeZh: "三角代換",
      badgeEn: "TRIG SUB",
      titleZh: "直角三角形消去根號",
      titleEn: "Right-Triangle Radical Substitution",
      ruleLatex: "\\sqrt{a^2-x^2} \\Rightarrow x = a\\sin\\theta",
      tiles,
      showTriangle: true,
    };
  }

  if (/parts|cycle/.test(m)) {
    const tiles: StrategyTile[] = [];
    if (a.u) tiles.push({ label: "u (微分)", latex: `u = ${a.u}`, tone: "accent" });
    if (a.dv) tiles.push({ label: "dv (積分)", latex: `dv = ${a.dv}`, tone: "accent" });
    if (a.du) tiles.push({ label: "du", latex: `du = ${a.du}` });
    if (a.v) tiles.push({ label: "v", latex: `v = ${a.v}` });
    return {
      theme: "ibp",
      badgeZh: "LIATE 分部策略",
      badgeEn: "IBP · LIATE",
      titleZh: "分部積分法（選 u 微分，dv 積分）",
      titleEn: "Integration by Parts (Pick u to differentiate, dv to integrate)",
      ruleLatex: "\\int u\\,dv = uv - \\int v\\,du",
      tiles,
    };
  }

  if (/partial/.test(m)) {
    return {
      theme: "pf",
      badgeZh: "部分分式",
      badgeEn: "PARTIAL FRAC",
      titleZh: "因式分解分母 → 拆成簡單分式",
      titleEn: "Factor Denominator → Split into Simple Fractions",
      ruleLatex: "\\frac{P(x)}{Q_1(x)Q_2(x)} = \\frac{A}{Q_1(x)} + \\frac{B}{Q_2(x)}",
      tiles: [],
    };
  }

  if (/substitution|weierstrass/.test(m)) {
    const tiles: StrategyTile[] = [];
    if (a.u) tiles.push({ label: "代換 u", latex: `u = ${a.u}`, tone: "accent" });
    if (a.du) tiles.push({ label: "微分 du", latex: `du = ${a.du}` });
    if (a.t) tiles.push({ label: "萬能 t", latex: `t = ${a.t}`, tone: "accent" });
    return {
      theme: "sub",
      badgeZh: /weierstrass/.test(m) ? "萬能代換" : "換元策略",
      badgeEn: /weierstrass/.test(m) ? "WEIERSTRASS" : "U-SUBSTITUTION",
      titleZh: /weierstrass/.test(m)
        ? "半角正切代換化為有理分式"
        : "換元積分法（內層函數 u 與導數配對）",
      titleEn: /weierstrass/.test(m)
        ? "Tangent Half-Angle Rationalization"
        : "u-Substitution (Match Inner Function & Derivative)",
      ruleLatex: /weierstrass/.test(m)
        ? "t = \\tan\\tfrac{x}{2}, \\; dx = \\frac{2\\,dt}{1+t^2}"
        : "\\int f(g(x))g'(x)\\,dx = \\int f(u)\\,du",
      tiles,
    };
  }

  return {
    theme: "direct",
    badgeZh: "標準法則",
    badgeEn: "DIRECT RULE",
    titleZh: result.status === "ok" ? result.methodZh : "直接積分法則",
    titleEn: result.status === "ok" ? result.method : "Direct Integration Rule",
    ruleLatex: "\\int f(x)\\,dx = F(x) + C \\iff F'(x) = f(x)",
    tiles: [],
  };
}

export type ReasoningCommand = {
  id: number;
  action: "play" | "pause" | "next" | "previous" | "restart" | "stage";
  stage?: number;
};

type Props = {
  result: Calculation;
  command?: ReasoningCommand;
  onPlayingChange?: (playing: boolean) => void;
  onInteraction?: () => void;
};

export default function ReasoningPlayer({
  result,
  command,
  onPlayingChange,
  onInteraction,
}: Props) {
  const { lang } = useLang();
  const scenes = useMemo(() => reasoningScenes(result), [result]);
  const strategy = useMemo(() => buildStrategy(result, scenes), [result, scenes]);
  const [index, setIndex] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [highlight, setHighlight] = useState(true);
  const [showAll, setShowAll] = useState(true);
  const [expandedStep, setExpandedStep] = useState<number | null>(null);
  const [tipsOpen, setTipsOpen] = useState(false);
  const [instant, setInstant] = useState(false);
  const root = useRef<HTMLElement>(null);
  const reduced = useReducedMotion();

  const scene = scenes[Math.min(index, scenes.length - 1)];
  const stages =
    lang === "zh"
      ? ["辨認", "設定", "計算", "檢查"]
      : ["Recognise", "Set up", "Calculate", "Check"];
  const title = lang === "zh" ? scene.titleZh : scene.titleEn;
  const thought = lang === "zh" ? scene.thoughtZh : scene.thoughtEn;
  const details = lang === "zh" ? scene.detailsZh : scene.detailsEn;

  const readingTime = Math.min(
    11000,
    Math.max(4500, 3500 + thought.length * (lang === "zh" ? 48 : 18))
  );

  useEffect(() => {
    if (!playing) return;
    if (index === scenes.length - 1) {
      setPlaying(false);
      return;
    }
    const timer = window.setTimeout(() => {
      setInstant(false);
      setIndex(i => Math.min(i + 1, scenes.length - 1));
    }, readingTime);
    return () => window.clearTimeout(timer);
  }, [playing, index, scenes.length, readingTime]);

  useEffect(() => {
    onPlayingChange?.(playing);
  }, [playing, onPlayingChange]);

  useEffect(() => {
    if (!command) return;
    setInstant(true);
    if (command.action === "pause") {
      setPlaying(false);
      return;
    }
    if (command.action === "play") {
      setShowAll(false);
      setTipsOpen(false);
      setIndex(i => (i === scenes.length - 1 ? 0 : i));
      setPlaying(true);
      return;
    }
    setPlaying(false);
    if (command.action === "restart") setIndex(0);
    if (command.action === "next")
      setIndex(i => Math.min(i + 1, scenes.length - 1));
    if (command.action === "previous") setIndex(i => Math.max(i - 1, 0));
    if (command.action === "stage") {
      const start = scenes.findIndex(s => s.stage === command.stage);
      if (start >= 0) setIndex(start);
    }
  }, [command?.id]);

  function go(i: number, keyboard = false) {
    onInteraction?.();
    setPlaying(false);
    setShowAll(false);
    setInstant(keyboard);
    setIndex(Math.max(0, Math.min(scenes.length - 1, i)));
  }

  function togglePlay() {
    setShowAll(false);
    setTipsOpen(false);
    setInstant(false);
    if (index === scenes.length - 1) setIndex(0);
    setPlaying(p => !p);
  }

  function onKeys(e: KeyboardEvent<HTMLElement>) {
    if ((e.target as HTMLElement).closest("input,select,textarea,button,summary,a"))
      return;
    if (e.key === "ArrowLeft") {
      e.preventDefault();
      go(index - 1, true);
    } else if (e.key === "ArrowRight") {
      e.preventDefault();
      go(index + 1, true);
    } else if (e.key === " ") {
      e.preventDefault();
      togglePlay();
    }
  }

  return (
    <section
      ref={root}
      className="reasoning-player"
      tabIndex={0}
      onKeyDown={onKeys}
      aria-label={lang === "zh" ? "教科書逐步推導" : "Step-by-step textbook derivation"}
    >
      {/* Color-Coded Method Strategy Banner */}
      <div className={`strategy-banner is-${strategy.theme}`}>
        <div className="strategy-top">
          <div className="strategy-heading">
            <span className="strategy-badge">
              <Compass size={11} />
              {lang === "zh" ? strategy.badgeZh : strategy.badgeEn}
            </span>
            <strong className="strategy-title">
              {lang === "zh" ? strategy.titleZh : strategy.titleEn}
            </strong>
          </div>
          <div className="strategy-rule-pill">
            <KaTeXRenderer latex={strategy.ruleLatex} />
          </div>
        </div>

        {(strategy.tiles.length > 0 || strategy.showTriangle) && (
          <div className="strategy-body">
            {strategy.tiles.length > 0 && (
              <div className="strategy-tiles">
                {strategy.tiles.map((t, idx) => (
                  <div
                    key={idx}
                    className={`strategy-tile ${t.tone === "accent" ? "is-accent" : ""}`}
                  >
                    <span className="strategy-tile-label">{t.label}</span>
                    <div className="strategy-tile-math">
                      <KaTeXRenderer latex={t.latex} />
                    </div>
                  </div>
                ))}
              </div>
            )}
            {strategy.showTriangle && (
              <svg
                viewBox="0 0 112 68"
                className="strategy-triangle"
                aria-hidden="true"
              >
                <polygon
                  points="14,56 96,56 96,14"
                  fill="rgba(245, 158, 11, 0.14)"
                  stroke="#d97706"
                  strokeWidth="2"
                  strokeLinejoin="round"
                />
                <rect x="87" y="47" width="9" height="9" fill="none" stroke="#d97706" strokeWidth="1.4" />
                <path d="M 32,56 A 18,18 0 0 0 29,48" fill="none" stroke="#b45309" strokeWidth="1.5" />
                <text x="36" y="52" fontSize="9.5" fontWeight="700" fill="#92400e">θ</text>
                <text x="48" y="30" fontSize="9.5" fontWeight="700" fill="#b45309">a</text>
                <text x="100" y="39" fontSize="9.5" fontWeight="700" fill="#b45309">x</text>
                <text x="45" y="66" fontSize="8.5" fontWeight="600" fill="#78350f">√(a²−x²)</text>
              </svg>
            )}
          </div>
        )}
      </div>

      {/* Single unified textbook control bar */}
      <div className="player-toolbar">
        <div className="toolbar-meta">
          <Lightbulb size={15} className="text-emerald-700 shrink-0" />
          <strong>{lang === "zh" ? "教科書推導步驟" : "Textbook Derivation"}</strong>
          <span className="step-counter">
            {showAll
              ? lang === "zh"
                ? `共 ${scenes.length} 步`
                : `${scenes.length} steps`
              : `${index + 1} / ${scenes.length}`}
          </span>
          {!showAll && (
            <span className={`stage-pill stage-pill-${scene.stage}`}>
              {stages[scene.stage] ?? stages[2]}
            </span>
          )}
        </div>

        <div className="toolbar-actions">
          {!showAll && (
            <>
              <button
                type="button"
                className="ctrl-icon"
                disabled={index === 0}
                onClick={e => go(index - 1, e.detail === 0)}
                aria-label={lang === "zh" ? "上一步" : "Previous step"}
                title={lang === "zh" ? "上一步 (←)" : "Previous (←)"}
              >
                <ChevronLeft size={16} />
              </button>
              <button
                type="button"
                className="ctrl-icon"
                disabled={index === scenes.length - 1}
                onClick={e => go(index + 1, e.detail === 0)}
                aria-label={lang === "zh" ? "下一步" : "Next step"}
                title={lang === "zh" ? "下一步 (→)" : "Next (→)"}
              >
                <ChevronRight size={16} />
              </button>
            </>
          )}
          <button
            type="button"
            className={`ctrl-play ${playing ? "is-playing" : ""}`}
            onClick={togglePlay}
          >
            {playing ? <Pause size={13} /> : <Play size={13} />}
            {playing
              ? lang === "zh"
                ? "暫停"
                : "Pause"
              : lang === "zh"
                ? "逐步播放"
                : "Play"}
          </button>
          <span className="toolbar-sep" />
          <button
            type="button"
            className={`ctrl-chip ${highlight ? "is-on" : ""}`}
            aria-pressed={highlight}
            onClick={() => setHighlight(v => !v)}
            title={lang === "zh" ? "高亮關鍵步驟" : "Highlight active expression"}
          >
            <ScanLine size={13} />
            {lang === "zh" ? "高亮" : "Focus"}
          </button>
          <button
            type="button"
            className={`ctrl-chip ${showAll ? "is-on" : ""}`}
            aria-pressed={showAll}
            onClick={() => {
              onInteraction?.();
              setPlaying(false);
              setShowAll(v => !v);
            }}
          >
            <Layers size={13} />
            {showAll
              ? lang === "zh"
                ? "單步卡片"
                : "Single card"
              : lang === "zh"
                ? "展開全部"
                : "All steps"}
          </button>
        </div>
      </div>

      {/* Slim progress indicator */}
      {!showAll && (
        <div
          className="reasoning-progress"
          role="progressbar"
          aria-valuemin={1}
          aria-valuemax={scenes.length}
          aria-valuenow={index + 1}
        >
          <span style={{ transform: `scaleX(${(index + 1) / scenes.length})` }} />
        </div>
      )}

      {/* Main textbook stage OR full stacked working */}
      {showAll ? (
        <div className="all-steps-sheet">
          {scenes.map((s, i) => {
            const isOpen = expandedStep === i;
            const stageIdx = Math.max(0, Math.min(3, s.stage));
            const sDetails = lang === "zh" ? s.detailsZh : s.detailsEn;
            const sPitfall = lang === "zh" ? s.pitfallZh : s.pitfallEn;
            return (
              <div
                key={i}
                className={`sheet-step stage-${stageIdx} ${i === index ? "is-current" : ""}`}
                onClick={() => {
                  onInteraction?.();
                  setIndex(i);
                }}
              >
                <div className="sheet-step-head">
                  <span className={`sheet-num stage-bg-${stageIdx}`}>
                    {String(i + 1).padStart(2, "0")}
                  </span>
                  <span className={`sheet-stage-tag stage-pill-${stageIdx}`}>
                    {stages[stageIdx]}
                  </span>
                  <span className="sheet-title">{lang === "zh" ? s.titleZh : s.titleEn}</span>
                  <button
                    type="button"
                    className={`sheet-detail-btn ${isOpen ? "is-open" : ""}`}
                    onClick={e => {
                      e.stopPropagation();
                      onInteraction?.();
                      setIndex(i);
                      setExpandedStep(isOpen ? null : i);
                    }}
                    aria-expanded={isOpen}
                  >
                    <Sparkles size={11} />
                    {lang === "zh" ? (isOpen ? "收起" : "詳解") : isOpen ? "Hide" : "Tips"}
                  </button>
                </div>
                <div className="sheet-formula">
                  <KaTeXRenderer latex={highlight ? s.highlightedLatex : s.latex} displayMode />
                </div>
                <p className="sheet-why">
                  <HintText text={lang === "zh" ? s.thoughtZh : s.thoughtEn} />
                </p>
                {isOpen && (
                  <div className="step-help-content sheet-inline-help">
                    {sDetails.length > 0 && (
                      <ol>
                        {sDetails.map((detail, di) => (
                          <li key={di}>
                            <HintText text={detail} />
                          </li>
                        ))}
                      </ol>
                    )}
                    <div className="step-pitfall">
                      <TriangleAlert size={13} className="shrink-0 mt-0.5" />
                      <p>
                        <strong>{lang === "zh" ? "易錯提醒：" : "Watch out: "}</strong>
                        <HintText text={sPitfall} />
                      </p>
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      ) : (
        <div className="scene-viewport" aria-live={playing ? "off" : "polite"}>
          <AnimatePresence mode="wait">
            <motion.div
              key={index}
              initial={reduced || instant ? false : { opacity: 0, y: 5 }}
              animate={{ opacity: 1, y: 0 }}
              exit={reduced || instant ? undefined : { opacity: 0, y: -3 }}
              transition={{ duration: reduced || instant ? 0 : 0.14 }}
            >
              <div className="scene-title-row">
                <h3>{title}</h3>
                <span className={`focus-tag ${highlight ? "is-highlighted" : ""}`}>
                  <i />
                  {lang === "zh" ? scene.focusLabelZh : scene.focusLabelEn}
                </span>
              </div>

              <div className="scene-formula">
                <KaTeXRenderer
                  latex={highlight ? scene.highlightedLatex : scene.latex}
                  displayMode
                />
              </div>

              <div className="thinking-note">
                <span>{lang === "zh" ? "直覺與思路" : "WHY THIS STEP"}</span>
                <p>
                  <HintText text={thought} />
                </p>
              </div>

              <div className="step-help">
                <button
                  type="button"
                  className="step-help-toggle"
                  aria-expanded={tipsOpen}
                  onClick={() => {
                    onInteraction?.();
                    setTipsOpen(v => !v);
                    setPlaying(false);
                  }}
                >
                  <BookOpen size={13} />
                  {lang === "zh"
                    ? tipsOpen
                      ? "收起詳解與易錯點"
                      : "展開詳解與易錯點"
                    : tipsOpen
                      ? "Hide breakdown & pitfall"
                      : "Show breakdown & pitfall"}
                  <ChevronRight size={13} className={tipsOpen ? "rotate-90" : ""} />
                </button>
                {tipsOpen && (
                  <div className="step-help-content">
                    <ol>
                      {details.map((detail, i) => (
                        <li key={i}>
                          <HintText text={detail} />
                        </li>
                      ))}
                    </ol>
                    <div className="step-pitfall">
                      <TriangleAlert size={13} />
                      <p>
                        <strong>{lang === "zh" ? "易錯提醒：" : "Watch out: "}</strong>
                        <HintText
                          text={lang === "zh" ? scene.pitfallZh : scene.pitfallEn}
                        />
                      </p>
                    </div>
                  </div>
                )}
              </div>
            </motion.div>
          </AnimatePresence>
        </div>
      )}
    </section>
  );
}

