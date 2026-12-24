import React, { type CSSProperties } from "react";
import {
  ODD_LAYER_COLORS,
  clamp,
  computeOddSumMetrics,
  computePythagorasMetrics,
  computeSumOfSquaresMetrics,
  fmt,
  type Lang,
} from "@/lib/mathGeometry";

export type MathSceneTopic = "pythagoras" | "squares" | "odd";

export type MathSceneProps = {
  topic: MathSceneTopic;
  step: number;
  lang?: Lang;
  compact?: boolean;
  pythA?: number;
  pythB?: number;
  sqA?: number;
  sqB?: number;
  oddN?: number;
};

const palette = {
  paper: "#fdfcf8",
  ink: "#0f172a",
  slate: "#334155",
  muted: "#64748b",
  divider: "#cbd5e1",
  blue: "#2563eb",
  amber: "#d97706",
  emerald: "#059669",
  rose: "#e11d48",
  violet: "#7c3aed",
};

const smooth: CSSProperties = {
  transition:
    "opacity 480ms ease, fill 480ms ease, fill-opacity 480ms ease, stroke 480ms ease, stroke-opacity 480ms ease, transform 680ms cubic-bezier(.22,1,.36,1)",
};

const italicMath: CSSProperties = {
  fontFamily: 'Georgia, "Times New Roman", serif',
  fontStyle: "italic",
  fontWeight: 700,
  paintOrder: "stroke",
  stroke: palette.paper,
  strokeWidth: 4,
  strokeLinejoin: "round",
};

const dimFont: CSSProperties = {
  fontFamily: '"DM Sans", "Noto Sans TC", system-ui, sans-serif',
  fontWeight: 700,
  paintOrder: "stroke",
  stroke: palette.paper,
  strokeWidth: 4,
  strokeLinejoin: "round",
};

function LegendRow({
  y,
  color,
  label,
  value,
  active = true,
  outline = false,
}: {
  y: number;
  color: string;
  label: string;
  value?: string;
  active?: boolean;
  outline?: boolean;
}) {
  return (
    <g style={{ ...smooth, opacity: active ? 1 : 0.36 }}>
      <rect
        x={522}
        y={y - 10}
        width={13}
        height={13}
        rx={3}
        fill={outline ? "none" : color}
        fillOpacity={outline ? 0 : 0.25}
        stroke={color}
        strokeWidth={2}
      />
      <text x={544} y={y + 1} className="mf-svg-legend">
        {label}
      </text>
      {value && (
        <text
          x={736}
          y={y + 1}
          textAnchor="end"
          className="mf-svg-legend-val"
          fill={color}
        >
          {value}
        </text>
      )}
    </g>
  );
}

function PythagorasScene({
  step,
  lang,
  a,
  b,
}: {
  step: number;
  lang: Lang;
  a: number;
  b: number;
}) {
  const m = computePythagorasMetrics(a, b);
  const S = 304;
  const x0 = 148;
  const y0 = 66;
  const u = S / (a + b);
  const aPx = a * u;
  const bPx = b * u;
  const ra = clamp(Math.min(aPx, bPx) * 0.24, 6, 15);
  const rearranged = step >= 3;

  // Rigid pure-translation proof inside [0, S] × [0, S]:
  // Config A (steps 1–2): 4 triangles surround central tilted c² square.
  // Config B (step 3): T2 shifts (-bPx, -aPx), T1 shifts (0, +bPx), T3 shifts (+aPx, 0)
  // forming two a×b rectangles and revealing exact a² (bottom-left) and b² (top-right)!
  const tris = [
    {
      id: "T0",
      pts: `0,0 ${aPx},0 0,${bPx}`,
      raPts: `${ra},0 ${ra},${ra} 0,${ra}`,
      tx: 0,
      ty: 0,
      visible: true,
    },
    {
      id: "T1",
      pts: `${S},0 ${S},${aPx} ${aPx},0`,
      raPts: `${S - ra},0 ${S - ra},${ra} ${S},${ra}`,
      tx: rearranged ? 0 : 0,
      ty: rearranged ? bPx : 0,
      visible: step >= 1,
    },
    {
      id: "T2",
      pts: `${S},${S} ${bPx},${S} ${S},${aPx}`,
      raPts: `${S - ra},${S} ${S - ra},${S - ra} ${S},${S - ra}`,
      tx: rearranged ? -bPx : 0,
      ty: rearranged ? -aPx : 0,
      visible: step >= 1,
    },
    {
      id: "T3",
      pts: `0,${S} 0,${bPx} ${bPx},${S}`,
      raPts: `0,${S - ra} ${ra},${S - ra} ${ra},${S}`,
      tx: rearranged ? aPx : 0,
      ty: rearranged ? 0 : 0,
      visible: step >= 1,
    },
  ];

  const aSquareFont = clamp(aPx * 0.28, 11, 24);
  const bSquareFont = clamp(bPx * 0.28, 11, 24);
  const cSquareFont = clamp(Math.min(S * 0.14, (m.c * u) * 0.2), 14, 28);
  const hypMidX = aPx / 2 + 12;
  const hypMidY = bPx / 2 + 14;

  return (
    <>
      <line x1={500} y1={56} x2={500} y2={394} stroke={palette.divider} strokeDasharray="4 4" />
      <text x={522} y={84} className="mf-svg-kicker">
        {lang === "zh" ? "動態面積對照" : "LIVE AREA LEDGER"}
      </text>
      <LegendRow
        y={122}
        color={palette.rose}
        label={lang === "zh" ? "4 個直角三角形" : "4 Right Triangles"}
        value={`2ab = ${fmt(m.fourTrianglesArea)}`}
        active={step >= 1}
      />
      <LegendRow
        y={162}
        color={palette.violet}
        label={lang === "zh" ? "斜邊正方形 c²" : "Hypotenuse c²"}
        value={`${fmt(m.c2)}`}
        active={step >= 1 && step <= 2}
      />
      <LegendRow
        y={202}
        color={palette.blue}
        label={lang === "zh" ? "股邊正方形 a²" : "Leg Square a²"}
        value={`${fmt(m.a2)}`}
        active={rearranged}
      />
      <LegendRow
        y={242}
        color={palette.amber}
        label={lang === "zh" ? "股邊正方形 b²" : "Leg Square b²"}
        value={`${fmt(m.b2)}`}
        active={rearranged}
      />
      <LegendRow
        y={282}
        color={palette.ink}
        label={lang === "zh" ? "大正方形 (a+b)²" : "Outer Square"}
        value={`${fmt(m.outerArea)}`}
        outline
      />

      {/* Live summary box on right side */}
      <rect
        x={520}
        y={308}
        width={220}
        height={84}
        rx={8}
        fill="#f1f5f9"
        stroke={palette.divider}
        strokeWidth={1.2}
      />
      <text x={534} y={332} className="mf-svg-caption" fill={palette.muted}>
        {lang === "zh" ? "即時邊長與面積" : "LIVE DIMENSIONS"}
      </text>
      <text x={534} y={356} className="mf-svg-val" fill={palette.ink}>
        <tspan fill={palette.blue}>a = {a}</tspan>
        <tspan fill={palette.muted}> · </tspan>
        <tspan fill={palette.amber}>b = {b}</tspan>
        <tspan fill={palette.muted}> · </tspan>
        <tspan fill={palette.violet}>c = {m.cPlain}</tspan>
      </text>
      <text x={534} y={379} className="mf-svg-val" fill={palette.ink}>
        <tspan fill={palette.blue}>{m.a2}</tspan>
        <tspan> + </tspan>
        <tspan fill={palette.amber}>{m.b2}</tspan>
        <tspan> = </tspan>
        <tspan fill={palette.violet}>{m.c2}</tspan>
        {!m.cIsExactInt && (
          <tspan fill={palette.muted} fontSize={12}>{` (c≈${m.c.toFixed(2)})`}</tspan>
        )}
      </text>

      {/* Main Geometric Proof Frame */}
      <g transform={`translate(${x0}, ${y0})`}>
        {/* Outer (a+b) x (a+b) square */}
        <rect
          x={0}
          y={0}
          width={S}
          height={S}
          fill={palette.paper}
          stroke={palette.ink}
          strokeWidth={step >= 2 ? 2.4 : 1.5}
          strokeOpacity={step === 0 ? 0.35 : 0.9}
          strokeDasharray={step === 0 ? "6 6" : undefined}
          style={smooth}
        />

        {/* Central tilted c² square (steps 1–2) */}
        <g style={{ ...smooth, opacity: step >= 1 && !rearranged ? 1 : 0 }}>
          <polygon
            data-pythagoras-square="c2"
            points={`${aPx},0 ${S},${aPx} ${bPx},${S} 0,${bPx}`}
            fill={palette.violet}
            fillOpacity={step === 2 ? 0.24 : 0.12}
            stroke={palette.violet}
            strokeWidth={step === 2 ? 2.8 : 1.8}
            strokeLinejoin="round"
            style={smooth}
          />
          <text
            x={S / 2}
            y={S / 2 + cSquareFont * 0.34}
            textAnchor="middle"
            fill={palette.violet}
            style={{ ...italicMath, fontSize: cSquareFont }}
          >
            c² = {m.c2}
          </text>
        </g>

        {/* Rearranged empty squares a² (bottom-left) and b² (top-right) at step 3 */}
        <g style={{ ...smooth, opacity: rearranged ? 1 : 0 }}>
          <rect
            data-pythagoras-square="a2"
            x={0}
            y={bPx}
            width={aPx}
            height={aPx}
            fill={palette.blue}
            fillOpacity={0.22}
            stroke={palette.blue}
            strokeWidth={2.6}
            style={smooth}
          />
          <text
            x={aPx / 2}
            y={bPx + aPx / 2 + aSquareFont * 0.34}
            textAnchor="middle"
            fill={palette.blue}
            style={{ ...dimFont, fontSize: aSquareFont }}
          >
            {aPx >= 56 ? `a² = ${m.a2}` : `${m.a2}`}
          </text>

          <rect
            data-pythagoras-square="b2"
            x={aPx}
            y={0}
            width={bPx}
            height={bPx}
            fill={palette.amber}
            fillOpacity={0.22}
            stroke={palette.amber}
            strokeWidth={2.6}
            style={smooth}
          />
          <text
            x={aPx + bPx / 2}
            y={bPx / 2 + bSquareFont * 0.34}
            textAnchor="middle"
            fill={palette.amber}
            style={{ ...dimFont, fontSize: bSquareFont }}
          >
            {bPx >= 56 ? `b² = ${m.b2}` : `${m.b2}`}
          </text>
        </g>

        {/* 4 Congruent Right Triangles (with smooth pure-translation animation!) */}
        {tris.map(tri => (
          <g
            key={tri.id}
            style={{
              ...smooth,
              opacity: tri.visible ? 1 : 0,
              transform: `translate(${tri.tx}px, ${tri.ty}px)`,
            }}
          >
            <polygon
              points={tri.pts}
              fill={palette.rose}
              fillOpacity={rearranged ? 0.16 : step === 2 ? 0.18 : 0.24}
              stroke={palette.rose}
              strokeWidth={1.9}
              strokeLinejoin="round"
            />
            <polyline
              points={tri.raPts}
              fill="none"
              stroke={palette.ink}
              strokeWidth={1.5}
              strokeOpacity={0.75}
            />
          </g>
        ))}

        {/* Highlight legs a, b and hypotenuse c on the primary triangle in step 0 */}
        <line
          x1={0}
          y1={0}
          x2={aPx}
          y2={0}
          stroke={palette.blue}
          strokeWidth={step === 0 ? 4 : 2.6}
          strokeLinecap="round"
        />
        <line
          x1={0}
          y1={0}
          x2={0}
          y2={bPx}
          stroke={palette.amber}
          strokeWidth={step === 0 ? 4 : 2.6}
          strokeLinecap="round"
        />
        {!rearranged && (
          <line
            x1={aPx}
            y1={0}
            x2={0}
            y2={bPx}
            stroke={palette.violet}
            strokeWidth={step === 0 ? 3.5 : 2.2}
            strokeLinecap="round"
          />
        )}

        {/* Dynamic side labels around outer frame */}
        <text
          x={aPx / 2}
          y={-14}
          textAnchor="middle"
          fill={palette.blue}
          style={{ ...dimFont, fontSize: 16 }}
        >
          a = {a}
        </text>
        <text
          x={-16}
          y={bPx / 2 + 5}
          textAnchor="end"
          fill={palette.amber}
          style={{ ...dimFont, fontSize: 16 }}
        >
          b = {b}
        </text>
        {step === 0 && (
          <text
            x={hypMidX}
            y={hypMidY}
            textAnchor="start"
            fill={palette.violet}
            style={{ ...dimFont, fontSize: 17 }}
          >
            c = {m.cPlain}
          </text>
        )}
        <g style={{ ...smooth, opacity: step >= 1 ? 1 : 0 }}>
          <text
            x={aPx + bPx / 2}
            y={-14}
            textAnchor="middle"
            fill={palette.amber}
            style={{ ...dimFont, fontSize: 16 }}
          >
            b = {b}
          </text>
          <text
            x={-16}
            y={bPx + aPx / 2 + 5}
            textAnchor="end"
            fill={palette.blue}
            style={{ ...dimFont, fontSize: 16 }}
          >
            a = {a}
          </text>
        </g>

        {/* Bottom dynamic outer dimension bracket */}
        <g style={{ ...smooth, opacity: step >= 1 ? 1 : 0.45 }}>
          <path
            d={`M 0 ${S + 18} v 10 M 0 ${S + 23} H ${S} M ${S} ${S + 18} v 10`}
            fill="none"
            stroke={palette.slate}
            strokeWidth={1.5}
          />
          <text
            x={S / 2}
            y={S + 47}
            textAnchor="middle"
            fill={palette.ink}
            style={{ ...dimFont, fontSize: 15 }}
          >
            {lang === "zh"
              ? `外框邊長 a + b = ${m.outerSide}（總面積 ${m.outerArea}）`
              : `Outer side a + b = ${m.outerSide} (Area ${m.outerArea})`}
          </text>
        </g>
      </g>
    </>
  );
}

function SquaresScene({
  step,
  lang,
  a,
  b,
}: {
  step: number;
  lang: Lang;
  a: number;
  b: number;
}) {
  const m = computeSumOfSquaresMetrics(a, b);
  const S = 296;
  const x0 = 152;
  const y0 = 70;
  const u = S / (a + b);
  const aPx = a * u;
  const bPx = b * u;
  const exploded = step === 2;
  const gap = exploded ? 8 : 0;
  const split = step >= 1;

  const fontA2 = clamp(aPx * 0.25, 11, 24);
  const fontB2 = clamp(bPx * 0.25, 11, 22);
  const fontAB = clamp(Math.min(aPx, bPx) * 0.28, 11, 20);

  return (
    <>
      <line x1={500} y1={56} x2={500} y2={394} stroke={palette.divider} strokeDasharray="4 4" />
      <text x={522} y={84} className="mf-svg-kicker">
        {lang === "zh" ? "四塊面積分解" : "AREA DECOMPOSITION"}
      </text>
      <LegendRow
        y={122}
        color={palette.blue}
        label={lang === "zh" ? "正方形 a²" : "Square a²"}
        value={`${a}² = ${m.a2}`}
        active={split}
      />
      <LegendRow
        y={162}
        color={palette.emerald}
        label={lang === "zh" ? "兩個長方形 2ab" : "Two Rectangles 2ab"}
        value={`2×${m.ab} = ${m.twoAb}`}
        active={split}
      />
      <LegendRow
        y={202}
        color={palette.amber}
        label={lang === "zh" ? "正方形 b²" : "Square b²"}
        value={`${b}² = ${m.b2}`}
        active={split}
      />
      <LegendRow
        y={242}
        color={palette.ink}
        label={lang === "zh" ? "整體面積 (a+b)²" : "Total Area (a+b)²"}
        value={`${m.sum}² = ${m.totalArea}`}
        outline
      />

      <rect
        x={520}
        y={274}
        width={220}
        height={110}
        rx={8}
        fill="#f1f5f9"
        stroke={palette.divider}
        strokeWidth={1.2}
      />
      <text x={534} y={298} className="mf-svg-caption" fill={palette.muted}>
        {lang === "zh" ? "即時數值驗證" : "LIVE VERIFICATION"}
      </text>
      <text x={534} y={324} className="mf-svg-val" fill={palette.ink}>
        ({a} + {b})² = {m.sum}² = {m.totalArea}
      </text>
      <text x={534} y={350} className="mf-svg-val" fill={palette.ink}>
        <tspan fill={palette.blue}>{m.a2}</tspan>
        <tspan> + </tspan>
        <tspan fill={palette.emerald}>{m.twoAb}</tspan>
        <tspan> + </tspan>
        <tspan fill={palette.amber}>{m.b2}</tspan>
        <tspan> = {m.totalArea}</tspan>
      </text>
      <text x={534} y={372} className="mf-svg-caption" fill={palette.emerald}>
        {lang === "zh" ? "✓ 別忘了中間的 2ab！" : "✓ Don't forget the 2ab cross-term!"}
      </text>

      <g transform={`translate(${x0}, ${y0})`}>
        {/* Step 0 unified outer square */}
        <rect
          x={0}
          y={0}
          width={S}
          height={S}
          fill={palette.blue}
          fillOpacity={split ? 0 : 0.14}
          stroke={palette.ink}
          strokeWidth={split ? 0 : 2.4}
          style={smooth}
        />
        {!split && (
          <text
            x={S / 2}
            y={S / 2 + 10}
            textAnchor="middle"
            fill={palette.ink}
            style={{ ...dimFont, fontSize: 26 }}
          >
            ({a} + {b})² = {m.totalArea}
          </text>
        )}

        {/* Top-left: a² square */}
        <g
          style={{
            ...smooth,
            opacity: split ? 1 : 0,
            transform: `translate(${-gap}px, ${-gap}px)`,
          }}
        >
          <rect
            data-squares-part="a2"
            x={0}
            y={0}
            width={aPx}
            height={aPx}
            fill={palette.blue}
            fillOpacity={0.22}
            stroke={palette.blue}
            strokeWidth={2.4}
          />
          <text
            x={aPx / 2}
            y={aPx / 2 + fontA2 * 0.34}
            textAnchor="middle"
            fill={palette.blue}
            style={{ ...dimFont, fontSize: fontA2 }}
          >
            {aPx >= 64 ? `a² = ${m.a2}` : `${m.a2}`}
          </text>
        </g>

        {/* Top-right: a × b rectangle */}
        <g
          style={{
            ...smooth,
            opacity: split ? 1 : 0,
            transform: `translate(${gap}px, ${-gap}px)`,
          }}
        >
          <rect
            data-squares-part="ab1"
            x={aPx}
            y={0}
            width={bPx}
            height={aPx}
            fill={palette.emerald}
            fillOpacity={0.22}
            stroke={palette.emerald}
            strokeWidth={2.4}
          />
          <text
            x={aPx + bPx / 2}
            y={aPx / 2 + fontAB * 0.34}
            textAnchor="middle"
            fill={palette.emerald}
            style={{ ...dimFont, fontSize: fontAB }}
          >
            {bPx >= 58 && aPx >= 40 ? `ab = ${m.ab}` : `${m.ab}`}
          </text>
        </g>

        {/* Bottom-left: b × a rectangle */}
        <g
          style={{
            ...smooth,
            opacity: split ? 1 : 0,
            transform: `translate(${-gap}px, ${gap}px)`,
          }}
        >
          <rect
            data-squares-part="ab2"
            x={0}
            y={aPx}
            width={aPx}
            height={bPx}
            fill={palette.emerald}
            fillOpacity={0.22}
            stroke={palette.emerald}
            strokeWidth={2.4}
          />
          <text
            x={aPx / 2}
            y={aPx + bPx / 2 + fontAB * 0.34}
            textAnchor="middle"
            fill={palette.emerald}
            style={{ ...dimFont, fontSize: fontAB }}
          >
            {aPx >= 58 && bPx >= 40 ? `ab = ${m.ab}` : `${m.ab}`}
          </text>
        </g>

        {/* Bottom-right: b² square */}
        <g
          style={{
            ...smooth,
            opacity: split ? 1 : 0,
            transform: `translate(${gap}px, ${gap}px)`,
          }}
        >
          <rect
            data-squares-part="b2"
            x={aPx}
            y={aPx}
            width={bPx}
            height={bPx}
            fill={palette.amber}
            fillOpacity={0.24}
            stroke={palette.amber}
            strokeWidth={2.4}
          />
          <text
            x={aPx + bPx / 2}
            y={aPx + bPx / 2 + fontB2 * 0.34}
            textAnchor="middle"
            fill={palette.amber}
            style={{ ...dimFont, fontSize: fontB2 }}
          >
            {bPx >= 64 ? `b² = ${m.b2}` : `${m.b2}`}
          </text>
        </g>

        {/* Side dimension labels */}
        <g style={{ ...smooth, opacity: split ? 1 : 0 }}>
          <text
            x={aPx / 2 - gap}
            y={-14 - gap}
            textAnchor="middle"
            fill={palette.blue}
            style={{ ...dimFont, fontSize: 16 }}
          >
            a = {a}
          </text>
          <text
            x={aPx + bPx / 2 + gap}
            y={-14 - gap}
            textAnchor="middle"
            fill={palette.amber}
            style={{ ...dimFont, fontSize: 16 }}
          >
            b = {b}
          </text>
          <text
            x={-14 - gap}
            y={aPx / 2 + 5 - gap}
            textAnchor="end"
            fill={palette.blue}
            style={{ ...dimFont, fontSize: 16 }}
          >
            a = {a}
          </text>
          <text
            x={-14 - gap}
            y={aPx + bPx / 2 + 5 + gap}
            textAnchor="end"
            fill={palette.amber}
            style={{ ...dimFont, fontSize: 16 }}
          >
            b = {b}
          </text>
        </g>

        {/* Bottom total bracket */}
        <path
          d={`M 0 ${S + 20 + gap} v 10 M 0 ${S + 25 + gap} H ${S} M ${S} ${S + 20 + gap} v 10`}
          fill="none"
          stroke={palette.slate}
          strokeWidth={1.5}
        />
        <text
          x={S / 2}
          y={S + 49 + gap}
          textAnchor="middle"
          fill={palette.ink}
          style={{ ...dimFont, fontSize: 15 }}
        >
          a + b = {m.sum}
        </text>
      </g>
    </>
  );
}

function OddScene({
  step,
  lang,
  n,
}: {
  step: number;
  lang: Lang;
  n: number;
}) {
  const m = computeOddSumMetrics(n);
  const shownCount =
    step === 0
      ? 1
      : step === 1
        ? Math.max(1, Math.min(n, Math.ceil(n / 2)))
        : n;
  const detachOuter = step === 2 && n > 1;
  const maxBox = 304;
  const unit = Math.min(58, maxBox / n);
  const gridPx = n * unit;
  const originX = 296 - gridPx / 2;
  const originY = 224 - gridPx / 2;
  const rowStep = Math.min(31, 290 / Math.max(n, 4));
  const activeSum = shownCount * shownCount;

  return (
    <>
      <line x1={500} y1={46} x2={500} y2={406} stroke={palette.divider} strokeDasharray="4 4" />
      <text x={520} y={70} className="mf-svg-kicker">
        {lang === "zh" ? `L 形奇數層 (n = ${n})` : `L-SHAPED LAYERS (n = ${n})`}
      </text>

      {/* Dynamic layer ledger for all n layers (1..10) */}
      {m.layers.map((count, idx) => {
        const color = ODD_LAYER_COLORS[idx % ODD_LAYER_COLORS.length];
        const isPresent = idx < shownCount;
        const isActive = idx === shownCount - 1;
        const y = 98 + idx * rowStep;
        return (
          <g
            key={idx}
            style={{ ...smooth, opacity: isPresent ? 1 : 0.28 }}
          >
            <rect
              x={520}
              y={y - 11}
              width={14}
              height={14}
              rx={3}
              fill={color}
              fillOpacity={isActive ? 0.85 : 0.45}
              stroke={color}
              strokeWidth={1.4}
            />
            <text x={542} y={y + 1} className="mf-svg-legend" fontSize={n > 7 ? 12 : 13.5}>
              {lang === "zh" ? `第 ${idx + 1} 層` : `Layer ${idx + 1}`}
            </text>
            <text
              x={646}
              y={y + 1}
              textAnchor="end"
              className="mf-svg-legend-val"
              fill={color}
              fontSize={n > 7 ? 12.5 : 14}
            >
              +{count}
            </text>
            <text
              x={738}
              y={y + 1}
              textAnchor="end"
              className="mf-svg-caption"
              fill={isActive ? palette.ink : palette.muted}
              fontSize={n > 7 ? 11.5 : 13}
            >
              Σ = {(idx + 1) * (idx + 1)}
            </text>
          </g>
        );
      })}

      {/* Main n × n Gnomon Square */}
      <g transform={`translate(${originX}, ${originY})`}>
        {/* Ghost n×n outline so students see the target square */}
        <rect
          x={0}
          y={0}
          width={gridPx}
          height={gridPx}
          fill="none"
          stroke={palette.divider}
          strokeWidth={1.5}
          strokeDasharray="5 5"
        />

        {/* Unit tiles colored by L-shaped gnomon layer max(row, col) */}
        {Array.from({ length: n }, (_, row) =>
          Array.from({ length: n }, (_, col) => {
            const layer = Math.max(row, col);
            const color = ODD_LAYER_COLORS[layer % ODD_LAYER_COLORS.length];
            const isVisible = layer < shownCount;
            const isNewest = layer === shownCount - 1;
            const shift = detachOuter && layer === n - 1 ? 14 : 0;
            return (
              <g
                key={`${row}-${col}`}
                style={{
                  ...smooth,
                  opacity: isVisible ? 1 : 0,
                  transform: `translate(${shift}px, ${shift}px)`,
                }}
              >
                <rect
                  data-odd-layer={layer + 1}
                  x={col * unit + 1.5}
                  y={row * unit + 1.5}
                  width={Math.max(4, unit - 3)}
                  height={Math.max(4, unit - 3)}
                  rx={Math.min(5, unit * 0.14)}
                  fill={color}
                  fillOpacity={isNewest ? 0.42 : 0.22}
                  stroke={color}
                  strokeWidth={isNewest ? 2.1 : 1.4}
                />
                {unit >= 26 && (
                  <text
                    x={col * unit + unit / 2}
                    y={row * unit + unit / 2 + 4}
                    textAnchor="middle"
                    fill={color}
                    style={{
                      fontFamily: '"DM Sans", system-ui, sans-serif',
                      fontSize: Math.min(13, unit * 0.34),
                      fontWeight: 700,
                      opacity: isNewest ? 1 : 0.72,
                    }}
                  >
                    {2 * layer + 1}
                  </text>
                )}
              </g>
            );
          })
        )}

        {/* Dynamic side dimensions */}
        <text
          x={(shownCount * unit) / 2}
          y={-14}
          textAnchor="middle"
          fill={palette.ink}
          style={{ ...dimFont, fontSize: 16 }}
        >
          {shownCount}
        </text>
        <text
          x={-16}
          y={(shownCount * unit) / 2 + 5}
          textAnchor="end"
          fill={palette.ink}
          style={{ ...dimFont, fontSize: 16 }}
        >
          {shownCount}
        </text>

        {/* Bottom live sum readout */}
        <text
          x={gridPx / 2}
          y={gridPx + (detachOuter ? 44 : 34)}
          textAnchor="middle"
          fill={palette.ink}
          style={{ ...dimFont, fontSize: 15 }}
        >
          {lang === "zh"
            ? `前 ${shownCount} 個奇數和 = ${shownCount}² = ${activeSum}`
            : `Sum of first ${shownCount} odds = ${shownCount}² = ${activeSum}`}
        </text>
      </g>
    </>
  );
}

export default function MathScene({
  topic,
  step,
  lang = "zh",
  compact = false,
  pythA = 3,
  pythB = 4,
  sqA = 5,
  sqB = 3,
  oddN = 4,
}: MathSceneProps) {
  const safeStep = Number.isFinite(step) ? clamp(Math.floor(step), 0, 3) : 0;

  const ariaLabel =
    topic === "pythagoras"
      ? `Pythagorean Theorem a=${pythA}, b=${pythB}, step ${safeStep + 1}`
      : topic === "squares"
        ? `Square of a sum (a+b)^2 with a=${sqA}, b=${sqB}, step ${safeStep + 1}`
        : `Sum of first ${oddN} odd numbers equals ${oddN}^2, step ${safeStep + 1}`;

  return (
    <svg
      viewBox={compact ? "86 18 430 426" : "0 0 760 456"}
      width="100%"
      height="100%"
      preserveAspectRatio="xMidYMid meet"
      className="math-scene-root"
      role="img"
      aria-label={ariaLabel}
      xmlns="http://www.w3.org/2000/svg"
      style={{ display: "block", width: "100%", height: "100%", overflow: "visible" }}
    >
      <style>{`
        .mf-svg-kicker {
          fill: #64748b;
          font: 800 11px "Manrope", "Noto Sans TC", system-ui, sans-serif;
          letter-spacing: 0.12em;
        }
        .mf-svg-legend {
          fill: #1e293b;
          font: 600 13.5px "DM Sans", "Noto Sans TC", system-ui, sans-serif;
        }
        .mf-svg-legend-val {
          font: 700 14px "DM Sans", "Manrope", system-ui, sans-serif;
        }
        .mf-svg-caption {
          font: 600 12px "DM Sans", "Noto Sans TC", system-ui, sans-serif;
        }
        .mf-svg-val {
          font: 700 14.5px "DM Sans", "Manrope", system-ui, sans-serif;
        }
        @media (prefers-reduced-motion: reduce) {
          .math-scene-root * { transition-duration: 0.01ms !important; }
        }
      `}</style>
      {topic === "pythagoras" && (
        <PythagorasScene step={safeStep} lang={lang} a={pythA} b={pythB} />
      )}
      {topic === "squares" && (
        <SquaresScene step={safeStep} lang={lang} a={sqA} b={sqB} />
      )}
      {topic === "odd" && (
        <OddScene step={safeStep} lang={lang} n={oddN} />
      )}
    </svg>
  );
}
