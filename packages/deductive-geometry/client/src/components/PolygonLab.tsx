import { useMemo, useState } from "react";
import { Calculator, CheckCircle2, Eye, Layers, Sparkles, XCircle } from "lucide-react";
import { P, pointsAttr, regularPolygon, rad, type Pt } from "@/lib/geo";
import {
  computePolygonMetrics,
  solveInversePolygon,
  type InversePolygonMode,
} from "@/lib/geometryMath";
import { AngleArc, Point } from "@/components/geo/primitives";
import { MathTex } from "@/components/MathTex";
import { useLang } from "@/contexts/LanguageContext";

const N_PRESETS = [3, 4, 5, 6, 7, 8, 10, 12, 15, 18, 24, 36];

const INVERSE_PRESETS: Record<
  InversePolygonMode,
  Array<{ val: number; labelZh: string; labelEn: string; bad?: boolean }>
> = {
  interior: [
    { val: 120, labelZh: "120° (n=6)", labelEn: "120° (n=6)" },
    { val: 144, labelZh: "144° (n=10)", labelEn: "144° (n=10)" },
    { val: 150, labelZh: "150° (n=12)", labelEn: "150° (n=12)" },
    { val: 162, labelZh: "162° (n=20)", labelEn: "162° (n=20)" },
    { val: 165, labelZh: "165° (n=24)", labelEn: "165° (n=24)" },
    { val: 130, labelZh: "130° (無解!)", labelEn: "130° (invalid!)", bad: true },
  ],
  exterior: [
    { val: 45, labelZh: "45° (n=8)", labelEn: "45° (n=8)" },
    { val: 24, labelZh: "24° (n=15)", labelEn: "24° (n=15)" },
    { val: 20, labelZh: "20° (n=18)", labelEn: "20° (n=18)" },
    { val: 15, labelZh: "15° (n=24)", labelEn: "15° (n=24)" },
    { val: 10, labelZh: "10° (n=36)", labelEn: "10° (n=36)" },
    { val: 50, labelZh: "50° (無解!)", labelEn: "50° (invalid!)", bad: true },
  ],
  sum: [
    { val: 720, labelZh: "720° (n=6)", labelEn: "720° (n=6)" },
    { val: 1440, labelZh: "1440° (n=10)", labelEn: "1440° (n=10)" },
    { val: 1800, labelZh: "1800° (n=12)", labelEn: "1800° (n=12)" },
    { val: 2340, labelZh: "2340° (n=15)", labelEn: "2340° (n=15)" },
    { val: 1000, labelZh: "1000° (無解!)", labelEn: "1000° (invalid!)", bad: true },
  ],
};

export function PolygonLabStage({
  n,
  onChangeN,
  showDiagonals,
  onToggleDiagonals,
}: {
  n: number;
  onChangeN: (next: number) => void;
  showDiagonals: boolean;
  onToggleDiagonals: () => void;
}) {
  const { t } = useLang();
  const [rawInput, setRawInput] = useState(String(n));

  // Keep text box synced when n changes from presets, slider, or inverse solver.
  const displayInput = Number(rawInput) === n ? rawInput : String(n);

  const metrics = useMemo(() => computePolygonMetrics(n), [n]);

  // Render at most 144 segments smoothly on SVG while preserving exact theoretical angles at top vertex P.
  const drawN = Math.min(n, 144);
  const cx = 360;
  const cy = 266;
  const radius = 138;
  const pts = useMemo(() => regularPolygon(drawN, cx, cy, radius, -90), [drawN]);

  // Exact top vertex P = (cx, cy - radius) and exact adjacent ray directions based on true n.
  const v: Pt = P(cx, cy - radius);
  const halfInt = metrics.eachInterior.decimal / 2;
  // Rays pointing downwards-left and downwards-right from top vertex P:
  // In SVG (+y down, +x right), downward is +90°.
  // Right adjacent edge direction: 90 - halfInt; Left adjacent edge direction: 90 + halfInt.
  const rayLen = 110;
  const rightRay: Pt = P(
    v[0] + rayLen * Math.cos(rad(90 - halfInt)),
    v[1] + rayLen * Math.sin(rad(90 - halfInt)),
  );
  const leftRay: Pt = P(
    v[0] + rayLen * Math.cos(rad(90 + halfInt)),
    v[1] + rayLen * Math.sin(rad(90 + halfInt)),
  );
  // Extend left edge (coming into v from leftRay) straight beyond v: direction opposite to (v -> leftRay)
  const extDir = 90 + halfInt - 180;
  const extPt: Pt = P(
    v[0] + 84 * Math.cos(rad(extDir)),
    v[1] + 84 * Math.sin(rad(extDir)),
  );

  const intLabel = metrics.eachInterior.isInteger
    ? metrics.eachInterior.plain
    : `${metrics.eachInterior.plain} (≈${metrics.eachInterior.decimal.toFixed(1)}°)`;
  const extLabel = metrics.eachExterior.isInteger
    ? metrics.eachExterior.plain
    : `${metrics.eachExterior.plain} (≈${metrics.eachExterior.decimal.toFixed(1)}°)`;

  const applyManual = (raw: string) => {
    setRawInput(raw);
    const parsed = Math.floor(Number(raw));
    if (Number.isFinite(parsed) && parsed >= 3) {
      onChangeN(Math.min(1000, parsed));
    }
  };

  return (
    <div className="plate studio-plate">
      <div className="plate-head studio-plate-head">
        <div style={{ display: "flex", alignItems: "baseline", gap: 8, minWidth: 0 }}>
          <span className="studio-scene-name">
            {t(`正 ${n} 邊形實驗室`, `Regular ${n}-gon Lab`)}
          </span>
          <span className="studio-scene-sub">
            {t("支援任意 n ≥ 3（滑桿 + 直接輸入至 1000）", "Arbitrary n ≥ 3 (slider + direct input up to 1000)")}
          </span>
        </div>
        <button
          type="button"
          className={`mini-pill ${showDiagonals ? "is-active" : ""}`}
          onClick={onToggleDiagonals}
          disabled={n > 36}
          title={n > 36 ? t("n ≤ 36 時可顯示對角線", "Diagonals shown for n ≤ 36") : undefined}
        >
          <Eye size={12} />
          {t(`對角線 (${Math.max(0, n - 3)})`, `Diagonals (${Math.max(0, n - 3)})`)}
        </button>
      </div>

      <div className="plate-body studio-canvas-body">
        <span className="reg reg-tl" />
        <span className="reg reg-tr" />
        <span className="reg reg-bl" />
        <span className="reg reg-br" />

        <div className="stage-legend" aria-hidden>
          <span>
            <i style={{ background: "var(--blue)" }} />
            {t("內角 int.", "Interior")}
          </span>
          <span>
            <i style={{ background: "var(--coral)" }} />
            {t("外角 ext.", "Exterior")}
          </span>
          <span>
            <i style={{ background: "var(--amber)" }} />
            {t("延長線", "Extension")}
          </span>
        </div>

        <svg
          className="geo-svg studio-svg"
          viewBox="0 0 720 468"
          preserveAspectRatio="xMidYMid meet"
          role="img"
          aria-label={t(`正 ${n} 邊形示意圖`, `Regular ${n}-gon diagram`)}
        >
          {/* Optional vertex diagonals showing (n-2) triangles */}
          {showDiagonals && n <= 36
            ? pts.map((p, i) => {
                if (i < 2 || i > drawN - 2) return null;
                return (
                  <line
                    key={`diag-${i}`}
                    x1={v[0]}
                    y1={v[1]}
                    x2={p[0]}
                    y2={p[1]}
                    stroke="var(--violet)"
                    strokeWidth={n > 18 ? 0.9 : 1.35}
                    strokeDasharray="4 4"
                    opacity={0.7}
                  />
                );
              })
            : null}

          <polygon
            points={pointsAttr(pts)}
            fill="rgba(47,75,240,0.06)"
            stroke="var(--ink)"
            strokeWidth={2.1}
            strokeLinejoin="round"
          />

          {/* Highlighted adjacent edges meeting at P */}
          {n <= 36 ? (
            <>
              <line x1={v[0]} y1={v[1]} x2={pts[1][0]} y2={pts[1][1]} stroke="var(--blue)" strokeWidth={2.5} />
              <line x1={v[0]} y1={v[1]} x2={pts[drawN - 1][0]} y2={pts[drawN - 1][1]} stroke="var(--blue)" strokeWidth={2.5} />
            </>
          ) : null}

          {/* Extended side beyond P for exterior angle */}
          <line
            x1={v[0]}
            y1={v[1]}
            x2={extPt[0]}
            y2={extPt[1]}
            stroke="var(--amber)"
            strokeWidth={2.6}
            strokeDasharray="8 6"
            strokeLinecap="round"
          />

          {/* Interior and exterior angle arcs */}
          <AngleArc
            v={v}
            a={leftRay}
            b={rightRay}
            r={44}
            tone="blue"
            label={metrics.eachInterior.plain}
            labelR={72}
          />
          <AngleArc
            v={v}
            a={extPt}
            b={rightRay}
            r={34}
            tone="coral"
            label={metrics.eachExterior.plain}
            labelR={64}
            labelDy={-4}
          />

          <Point p={v} label="P" tone="ink" dx={-14} dy={-12} anchor="end" />

          {/* Bottom live equation strip */}
          <rect x={80} y={422} width={560} height={34} rx={17} fill="#fffdf8" stroke="var(--line)" />
          <text
            x={360}
            y={440}
            textAnchor="middle"
            dominantBaseline="central"
            style={{
              fontFamily: "var(--font-mono)",
              fontStyle: "normal",
              fontSize: 12.5,
              fill: "var(--ink)",
            }}
          >
            {`n = ${n}  ·  內角 ${intLabel}  +  外角 ${extLabel}  =  180°`}
          </text>
          {n > 72 ? (
            <text
              x={360}
              y={254}
              textAnchor="middle"
              dominantBaseline="central"
              style={{
                fontFamily: "var(--font-mono)",
                fontStyle: "normal",
                fontSize: 12,
                fill: "var(--ink-3)",
              }}
            >
              {t(`n = ${n}（邊數很大，形狀趨近圓形）`, `n = ${n} (approaches a circle)`)}
            </text>
          ) : null}
        </svg>
      </div>

      {/* Compact Control Dock */}
      <div className="studio-dock">
        <div className="dock-row">
          <label className="dock-slider-group">
            <span className="dock-label">
              {t("邊數 n", "Sides n")}
            </span>
            <input
              type="range"
              min={3}
              max={24}
              step={1}
              value={Math.min(24, n)}
              onChange={(e) => {
                const vNext = Number(e.target.value);
                setRawInput(String(vNext));
                onChangeN(vNext);
              }}
              aria-label={t("多邊形邊數滑桿", "Polygon sides slider")}
              className="dock-range"
            />
          </label>
          <label className="dock-direct-input">
            <span className="mono" style={{ fontSize: 11, color: "var(--ink-3)" }}>
              n =
            </span>
            <input
              type="number"
              min={3}
              max={1000}
              step={1}
              value={displayInput}
              onChange={(e) => applyManual(e.target.value)}
              aria-label={t("直接輸入任意邊數 n (3–1000)", "Direct integer n (3–1000)")}
            />
            <span className="mono" style={{ fontSize: 10, color: "var(--ink-3)" }}>
              (3–1000)
            </span>
          </label>
        </div>

        <div className="preset-strip">
          <span className="preset-tag">DSE</span>
          {N_PRESETS.map((p) => (
            <button
              key={p}
              type="button"
              className={`preset-btn ${p === n ? "is-on" : ""}`}
              onClick={() => {
                setRawInput(String(p));
                onChangeN(p);
              }}
            >
              {p}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}

export function PolygonExplorerPanel({ n }: { n: number }) {
  const { t } = useLang();
  const m = useMemo(() => computePolygonMetrics(n), [n]);

  return (
    <div className="inspector-stack">
      <div className="intuition-card">
        <div className="intuition-head">
          <Sparkles size={13} />
          <span>{t("核心區分：任意凸 vs 僅正多邊形", "Key Distinction: All Convex vs. Regular Only")}</span>
        </div>
        <p>
          {t(
            "「總和」公式（內角和、外角和）對所有凸 n 邊形皆成立；只有「每個內角／外角相等」才限定於正多邊形！",
            "Angle-sum formulas hold for ALL convex n-gons; dividing by n for individual angles applies ONLY to REGULAR polygons!",
          )}
        </p>
      </div>

      {/* Section 1: ALL convex polygons */}
      <div className="metric-group">
        <div className="metric-group-head">
          <Layers size={13} style={{ color: "var(--mint)" }} />
          <span>{t(`任意凸 ${n} 邊形`, `All Convex ${n}-gons`)}</span>
          <span className="scope-badge scope-all">{t("全部適用", "All convex")}</span>
        </div>

        <div className="metric-card">
          <div className="metric-label">{t("內角和 Interior angle sum", "Interior angle sum")}</div>
          <MathTex
            tex={`(n - 2)\\times 180^\\circ = (${n} - 2)\\times 180^\\circ = \\textcolor{#2f4bf0}{${m.interiorSum}^\\circ}`}
          />
          <div className="metric-reason">∠ sum of polygon</div>
        </div>

        <div className="metric-card">
          <div className="metric-label">{t("外角和 Exterior angle sum", "Exterior angle sum")}</div>
          <MathTex tex={`\\text{恆為 } \\textcolor{#f4553d}{360^\\circ} \\;(\\text{與 } n \\text{ 無關})`} />
          <div className="metric-reason">ext. ∠ sum of polygon</div>
        </div>

        <div className="metric-card">
          <div className="metric-label">{t("對角線總數 Total diagonals", "Total diagonals")}</div>
          <MathTex
            tex={`\\frac{n(n - 3)}{2} = \\frac{${n} \\times ${n - 3}}{2} = ${m.totalDiagonals}`}
          />
          <div className="metric-note">
            {t(
              `從一頂點可拉 ${m.diagonalsFromVertex} 條對角線，切成 ${m.trianglesFromVertex} 個三角形`,
              `${m.diagonalsFromVertex} diagonals from one vertex → ${m.trianglesFromVertex} triangles`,
            )}
          </div>
        </div>
      </div>

      {/* Section 2: REGULAR polygons only */}
      <div className="metric-group">
        <div className="metric-group-head">
          <Sparkles size={13} style={{ color: "var(--blue)" }} />
          <span>{t(`正 ${n} 邊形專屬公式`, `Regular ${n}-gon Only`)}</span>
          <span className="scope-badge scope-regular">{t("僅正多邊形", "Regular only")}</span>
        </div>

        <div className="metric-card metric-highlight-blue">
          <div className="metric-label">
            {t("每個內角 Each interior angle（僅正多邊形）", "Each interior angle (regular only)")}
          </div>
          <MathTex
            tex={`\\frac{(${n} - 2)\\times 180^\\circ}{${n}} = \\textcolor{#2f4bf0}{${m.eachInterior.latex}}${
              m.eachInterior.isInteger ? "" : ` \\approx ${m.eachInterior.decimal.toFixed(2)}^\\circ`
            }`}
          />
        </div>

        <div className="metric-card metric-highlight-coral">
          <div className="metric-label">
            {t("每個外角 Each exterior angle（僅正多邊形）", "Each exterior angle (regular only)")}
          </div>
          <MathTex
            tex={`\\frac{360^\\circ}{${n}} = \\textcolor{#f4553d}{${m.eachExterior.latex}}${
              m.eachExterior.isInteger ? "" : ` \\approx ${m.eachExterior.decimal.toFixed(2)}^\\circ`
            }`}
          />
        </div>

        <div className="metric-card">
          <div className="metric-label">
            {t("對稱性 Symmetry（DSE Paper 2 常考・僅正多邊形）", "Symmetry (regular only)")}
          </div>
          <div className="metric-inline">
            <span>{t(`反射對稱軸：${m.axesOfSymmetry} 條`, `Reflection axes: ${m.axesOfSymmetry}`)}</span>
            <span>·</span>
            <span>{t(`旋轉對稱：${m.rotationalOrder} 折`, `Rotational order: ${m.rotationalOrder}`)}</span>
          </div>
        </div>
      </div>
    </div>
  );
}

export function InversePolygonSolverPanel({
  onSolvedN,
}: {
  onSolvedN: (n: number) => void;
}) {
  const { lang, t } = useLang();
  const [mode, setMode] = useState<InversePolygonMode>("interior");
  const [inputText, setInputText] = useState("150");

  const parsedValue = Number(inputText);
  const result = useMemo(
    () => solveInversePolygon(mode, inputText.trim() === "" ? NaN : parsedValue),
    [mode, inputText, parsedValue],
  );

  const switchMode = (nextMode: InversePolygonMode) => {
    setMode(nextMode);
    const firstVal = INVERSE_PRESETS[nextMode][0].val;
    setInputText(String(firstVal));
    const r = solveInversePolygon(nextMode, firstVal);
    if (r.valid && r.n) onSolvedN(r.n);
  };

  const applyValue = (raw: string) => {
    setInputText(raw);
    const val = Number(raw);
    if (raw.trim() !== "" && Number.isFinite(val)) {
      const r = solveInversePolygon(mode, val);
      if (r.valid && r.n && r.n <= 1000) onSolvedN(r.n);
    }
  };

  const steps = lang === "zh" ? result.stepsZh : result.stepsEn;

  return (
    <div className="inspector-stack">
      <div className="solver-mode-bar" role="tablist">
        {(
          [
            ["interior", "每個內角", "Each Int. ∠"],
            ["exterior", "每個外角", "Each Ext. ∠"],
            ["sum", "內角和", "Int. Sum"],
          ] as const
        ).map(([m, zh, en]) => (
          <button
            key={m}
            type="button"
            role="tab"
            aria-selected={mode === m}
            className={`solver-mode-btn ${mode === m ? "is-on" : ""}`}
            onClick={() => switchMode(m)}
          >
            {t(zh, en)}
          </button>
        ))}
      </div>

      <div className="solver-input-box">
        <label className="solver-input-label">
          <span>
            <Calculator size={13} style={{ display: "inline", marginRight: 5, verticalAlign: -2 }} />
            {mode === "interior"
              ? t("輸入正多邊形每個內角", "Target interior angle (regular)")
              : mode === "exterior"
                ? t("輸入正多邊形每個外角", "Target exterior angle (regular)")
                : t("輸入凸多邊形內角和", "Target interior angle sum (convex)")}
          </span>
          <div className="solver-input-row">
            <input
              type="number"
              step="any"
              value={inputText}
              onChange={(e) => applyValue(e.target.value)}
              aria-label={t("輸入目標角度", "Enter target angle")}
            />
            <span className="solver-unit">°</span>
          </div>
        </label>

        <div className="preset-strip" style={{ marginTop: 8 }}>
          {INVERSE_PRESETS[mode].map((p) => (
            <button
              key={p.val}
              type="button"
              className={`preset-btn ${Number(inputText) === p.val ? "is-on" : ""} ${p.bad ? "is-warn" : ""}`}
              onClick={() => applyValue(String(p.val))}
            >
              {t(p.labelZh, p.labelEn)}
            </button>
          ))}
        </div>
      </div>

      {/* Verdict banner */}
      <div className={`solver-verdict ${result.valid ? "is-valid" : "is-invalid"}`}>
        {result.valid ? (
          <CheckCircle2 size={16} style={{ flex: "none", marginTop: 1 }} />
        ) : (
          <XCircle size={16} style={{ flex: "none", marginTop: 1 }} />
        )}
        <div>
          <div className="solver-verdict-title">
            {result.valid
              ? t(`有效解：n = ${result.n} 邊形（已同步更新左圖）`, `Valid: n = ${result.n}-gon (synced on canvas)`)
              : t("無效多邊形（不存在整數 n ≥ 3）", "Invalid polygon (no integer n ≥ 3)")}
          </div>
          <p>{lang === "zh" ? result.verdictZh : result.verdictEn}</p>
        </div>
      </div>

      {/* Step-by-step KaTeX derivation */}
      {steps.length > 0 ? (
        <div className="solver-steps">
          {steps.map((s, idx) => (
            <div className="solver-step-card" key={idx}>
              <div className="solver-step-label">{s.label}</div>
              <MathTex tex={s.tex} display />
              {s.note ? <div className="solver-step-note">{s.note}</div> : null}
            </div>
          ))}
        </div>
      ) : null}
    </div>
  );
}

/** Standalone wrapper kept for compatibility if imported directly. */
export function PolygonLab() {
  const [n, setN] = useState(6);
  const [showDiagonals, setShowDiagonals] = useState(false);
  const [tab, setTab] = useState<"explorer" | "solver">("explorer");
  const { t } = useLang();

  return (
    <div className="work-grid studio-grid">
      <PolygonLabStage
        n={n}
        onChangeN={setN}
        showDiagonals={showDiagonals}
        onToggleDiagonals={() => setShowDiagonals((v) => !v)}
      />
      <div className="card studio-inspector">
        <div className="inspector-tabs">
          <button
            type="button"
            className={`insp-tab ${tab === "explorer" ? "is-on" : ""}`}
            onClick={() => setTab("explorer")}
          >
            {t("公式數據", "Explorer")}
          </button>
          <button
            type="button"
            className={`insp-tab ${tab === "solver" ? "is-on" : ""}`}
            onClick={() => setTab("solver")}
          >
            {t("反推邊數", "Inverse Solver")}
          </button>
        </div>
        <div className="inspector-body">
          {tab === "explorer" ? (
            <PolygonExplorerPanel n={n} />
          ) : (
            <InversePolygonSolverPanel onSolvedN={setN} />
          )}
        </div>
      </div>
    </div>
  );
}
