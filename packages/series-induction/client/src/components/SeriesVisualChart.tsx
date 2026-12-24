import { useMemo, useState } from "react";
import { useLang } from "@/contexts/LangContext";
import {
  compileExpression,
  evaluateTermReal,
} from "../../../server/seriesMath";

interface Props {
  term: string;
  lower: string;
  upper: string;
  seriesType?: string;
}

interface PointData {
  n: number;
  termVal: number | null; // exact f(r) or ΔS_n
  sumVal: number;
  lo: number;
  hi: number;
}

type ChartMode = "staircase" | "curve" | "term";
type IntuitionKind = "sum_r" | "sum_r2" | "sum_r3" | "telescoping" | "geometric" | "oscillating" | "general";

function fmtCompact(v: number): string {
  if (!Number.isFinite(v)) return "—";
  if (Math.abs(v) < 1e-12) return "0";
  if (Number.isInteger(v) && Math.abs(v) < 1e6) return String(v);
  if (Math.abs(v) >= 1e5 || (Math.abs(v) < 1e-3 && v !== 0)) {
    return v.toExponential(2);
  }
  return Number(v.toFixed(4)).toString();
}

function detectIntuition(term: string, seriesType: string | undefined, behavior: string): IntuitionKind {
  const norm = term.replace(/\s+/g, "").toLowerCase();
  if (seriesType === "telescoping" || seriesType === "surd_telescoping") return "telescoping";
  if (norm === "r" || norm === "k" || norm === "i" || /^(\d+\*?)?r([+-]\d+)?$/.test(norm)) return "sum_r";
  if (norm === "r^2" || norm === "r²" || norm === "k^2" || norm === "r*r") return "sum_r2";
  if (norm === "r^3" || norm === "r³" || norm === "k^3") return "sum_r3";
  if (behavior === "oscillating") return "oscillating";
  if (seriesType === "geometric" || seriesType === "arithmetico_geometric") return "geometric";
  return "general";
}

function GeometricIntuitionBadge({
  kind,
  seriesType,
  behavior,
  zh,
}: {
  kind: IntuitionKind;
  seriesType?: string;
  behavior: string;
  zh: boolean;
}) {
  if (kind === "sum_r2") {
    // Stacked square pyramid visual for Σ r²
    return (
      <div className="sv-intuition-badge poly">
        <svg className="sv-int-svg" viewBox="0 0 88 46" aria-hidden="true">
          {/* 4x4, 3x3, 2x2, 1x1 layered pyramid blocks */}
          <rect x="6" y="34" width="38" height="9" rx="2" fill="#2563eb" opacity="0.28" stroke="#2563eb" strokeWidth="1" />
          <rect x="11" y="24" width="28" height="9" rx="2" fill="#2563eb" opacity="0.48" stroke="#2563eb" strokeWidth="1" />
          <rect x="16" y="14" width="18" height="9" rx="2" fill="#2563eb" opacity="0.72" stroke="#2563eb" strokeWidth="1" />
          <rect x="21" y="4" width="8" height="9" rx="2" fill="#1d4ed8" />
          <text x="50" y="12" fontSize="8.5" fontWeight="700" fill="#1e40af">1²</text>
          <text x="50" y="22" fontSize="8.5" fontWeight="700" fill="#1e40af">+2²</text>
          <text x="50" y="32" fontSize="8.5" fontWeight="700" fill="#1e40af">+3²</text>
          <text x="50" y="42" fontSize="8.5" fontWeight="700" fill="#1e40af">+4²…</text>
        </svg>
        <div className="sv-int-copy">
          <strong>{zh ? "幾何直覺：平方金字塔" : "Visual: Square Pyramid"}</strong>
          <span>{zh ? "每層 r×r 方塊堆疊，三座金字塔恰拼成 n(n+1)(2n+1)/2 長方體！" : "Layers of r×r squares; 3 pyramids pack into an n(n+1)(2n+1)/2 box!"}</span>
        </div>
      </div>
    );
  }

  if (kind === "sum_r") {
    // Triangular staircase + mirrored rectangle for Σ r
    return (
      <div className="sv-intuition-badge poly">
        <svg className="sv-int-svg" viewBox="0 0 88 46" aria-hidden="true">
          {[0, 1, 2, 3].map(row =>
            Array.from({ length: 5 }, (_, col) => {
              const isMain = col <= row;
              return (
                <rect
                  key={`${row}-${col}`}
                  x={10 + col * 13}
                  y={5 + row * 9.5}
                  width="11"
                  height="7.5"
                  rx="1.5"
                  fill={isMain ? "#2563eb" : "#93c5fd"}
                  opacity={isMain ? 0.88 : 0.45}
                />
              );
            })
          )}
        </svg>
        <div className="sv-int-copy">
          <strong>{zh ? "幾何直覺：雙三角拼矩形" : "Visual: Twin Triangles"}</strong>
          <span>{zh ? "兩組 1+2+…+n 階梯互補成 n×(n+1) 矩形，故和為 n(n+1)/2。" : "Two staircases of 1+…+n tile an n×(n+1) rectangle → n(n+1)/2."}</span>
        </div>
      </div>
    );
  }

  if (kind === "sum_r3") {
    return (
      <div className="sv-intuition-badge poly">
        <svg className="sv-int-svg" viewBox="0 0 88 46" aria-hidden="true">
          <rect x="20" y="3" width="40" height="40" rx="3" fill="#dbeafe" stroke="#2563eb" strokeWidth="1.2" />
          <rect x="20" y="3" width="24" height="24" rx="2" fill="#93c5fd" stroke="#2563eb" strokeWidth="1" />
          <rect x="20" y="3" width="10" height="10" rx="1.5" fill="#2563eb" />
          <text x="66" y="20" fontSize="8.5" fontWeight="800" fill="#1e40af">(Σr)²</text>
          <text x="66" y="32" fontSize="8" fontWeight="600" fill="#475569">= Σr³</text>
        </svg>
        <div className="sv-int-copy">
          <strong>{zh ? "幾何直覺：日晷方陣定理" : "Visual: Nicomachus Square"}</strong>
          <span>{zh ? "1³+2³+…+n³ 恰好鋪滿邊長為 (1+2+…+n) 的大正方形！" : "Cubes 1³+…+n³ tile a giant square of side (1+2+…+n)!"}</span>
        </div>
      </div>
    );
  }

  if (kind === "telescoping") {
    // Visual telescoping cancellation arrows a₁ − [a₂] + [a₂] − [a₃] + … − aₙ₊₁
    return (
      <div className="sv-intuition-badge tele">
        <svg className="sv-int-svg wide" viewBox="0 0 132 46" aria-hidden="true">
          {/* Surviving a1 */}
          <rect x="2" y="15" width="20" height="18" rx="4" fill="#d1fae5" stroke="#059669" strokeWidth="1.2" />
          <text x="12" y="27" textAnchor="middle" fontSize="9.5" fontWeight="800" fill="#047857">a₁</text>
          <text x="27" y="27" textAnchor="middle" fontSize="10" fontWeight="700" fill="#64748b">−</text>
          {/* Cancelled pair 1: a2 + a2 */}
          <text x="38" y="27" textAnchor="middle" fontSize="9.5" fontWeight="700" fill="#94a3b8">a₂</text>
          <line x1="32" y1="30" x2="44" y2="17" stroke="#e11d48" strokeWidth="1.6" />
          <text x="49" y="27" textAnchor="middle" fontSize="10" fontWeight="700" fill="#64748b">+</text>
          <text x="60" y="27" textAnchor="middle" fontSize="9.5" fontWeight="700" fill="#94a3b8">a₂</text>
          <line x1="54" y1="30" x2="66" y2="17" stroke="#e11d48" strokeWidth="1.6" />
          <path d="M 38 14 Q 49 4 60 14" fill="none" stroke="#e11d48" strokeWidth="1.3" strokeDasharray="2 1.5" />
          <text x="72" y="27" textAnchor="middle" fontSize="10" fontWeight="700" fill="#64748b">−</text>
          {/* Cancelled a3 */}
          <text x="83" y="27" textAnchor="middle" fontSize="9.5" fontWeight="700" fill="#94a3b8">a₃</text>
          <line x1="77" y1="30" x2="89" y2="17" stroke="#e11d48" strokeWidth="1.6" />
          <text x="97" y="27" textAnchor="middle" fontSize="9.5" fontWeight="700" fill="#64748b">…−</text>
          {/* Surviving tail */}
          <rect x="107" y="15" width="23" height="18" rx="4" fill="#d1fae5" stroke="#059669" strokeWidth="1.2" />
          <text x="118.5" y="27" textAnchor="middle" fontSize="8.5" fontWeight="800" fill="#047857">aₙ₊₁</text>
        </svg>
        <div className="sv-int-copy">
          <strong>{seriesType === "surd_telescoping" ? (zh ? "根式望遠鏡對消" : "Surd Telescoping") : (zh ? "望遠鏡前後抵銷" : "Telescoping Cancel")}</strong>
          <span>{zh ? "中間相鄰正負項兩兩對消，只留首尾邊界項！" : "Adjacent ± terms cancel pairwise, leaving only boundary terms!"}</span>
        </div>
      </div>
    );
  }

  if (kind === "geometric" || kind === "oscillating") {
    return (
      <div className="sv-intuition-badge geo">
        <div className="sv-int-copy">
          <strong>
            {kind === "oscillating"
              ? zh ? "正負交替振盪級數" : "Alternating / Oscillating Series"
              : seriesType === "arithmetico_geometric"
                ? zh ? "錯位相減：Sₙ − a·Sₙ" : "Shift & Subtract: Sₙ − a·Sₙ"
                : zh ? "等比倍率累積" : "Geometric Scaling"}
          </strong>
          <span>
            {kind === "oscillating"
              ? zh ? "負公比令通項正負交錯，觀察藍/紅柱與階梯 Sₙ 上下擺動。" : "Negative ratio alternates signs — watch blue/rose bars and staircase oscillate."
              : zh ? "乘公比錯位一格後相減，把所有中間高次項一次消去！" : "Multiplying by ratio a shifts terms by 1 step so middle terms collapse!"}
          </span>
        </div>
      </div>
    );
  }

  return (
    <div className="sv-intuition-badge neutral">
      <div className="sv-int-copy">
        <strong>{behavior === "converging" ? (zh ? "收斂趨勢逼近極限" : "Converging Partial Sums") : (zh ? "階梯部分和與通項增長" : "Staircase Sum & Term Growth")}</strong>
        <span>
          {behavior === "converging"
            ? zh ? "通項迅速趨近 0，階梯 Sₙ 趨平並貼近橙色漸近線。" : "Terms shrink toward 0 as staircase Sₙ levels along the dashed asymptote."
            : zh ? "懸停任意柱位可查看該步 r、通項 f(r) 與累積部分和 Sᵣ。" : "Hover any column to inspect r, term f(r), and cumulative sum Sᵣ."}
        </span>
      </div>
    </div>
  );
}

export default function SeriesVisualChart({
  term,
  lower,
  upper,
  seriesType,
}: Props) {
  const { lang } = useLang();
  const zh = lang === "zh";
  const [maxN, setMaxN] = useState(10);
  const [mode, setMode] = useState<ChartMode>("staircase");
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);

  const chartData = useMemo(() => {
    try {
      const tComp = compileExpression(term, "term");
      const lComp = compileExpression(lower, "bound");
      const uComp = compileExpression(upper, "bound");
      const points: PointData[] = [];
      for (let n = 1; n <= maxN; n++) {
        const loRat = lComp.evaluateExact({ n });
        const hiRat = uComp.evaluateExact({ n });
        if (loRat.denominator !== BigInt(1) || hiRat.denominator !== BigInt(1)) continue;
        const lo = Number(loRat.numerator);
        const hi = Number(hiRat.numerator);
        if (hi < lo - 1 || hi - lo > 400) continue;
        let sum = 0;
        let lastVal: number | null = null;
        let ok = true;
        for (let r = lo; r <= hi; r++) {
          try {
            const v = evaluateTermReal(term, { r, n });
            if (!Number.isFinite(v) || Math.abs(v) > 1e12) {
              ok = false;
              break;
            }
            sum += v;
            lastVal = v;
          } catch {
            ok = false;
            break;
          }
        }
        if (ok && Number.isFinite(sum)) {
          const termVal =
            points.length > 0 && !tComp.symbols.includes("n")
              ? sum - points[points.length - 1].sumVal
              : lastVal;
          points.push({ n, termVal, sumVal: sum, lo, hi });
        }
      }
      return points;
    } catch {
      return [];
    }
  }, [term, lower, upper, maxN]);

  const behavior = useMemo(() => {
    if (chartData.length < 4) return "neutral";
    const sums = chartData.map(p => p.sumVal);
    const diffs = sums.slice(1).map((v, i) => v - sums[i]);
    const signChanges = diffs
      .slice(1)
      .filter((d, i) => d * diffs[i] < -1e-12).length;
    if (signChanges >= 2) return "oscillating";
    const lastDiff = Math.abs(diffs[diffs.length - 1]);
    const firstDiff = Math.abs(diffs[0]);
    if (firstDiff > 1e-9 && lastDiff < firstDiff * 0.18) return "converging";
    return "growing";
  }, [chartData]);

  if (!chartData.length) {
    return (
      <div className="sv-chart-empty">
        {zh
          ? "輸入有效通項即可即時繪製階梯部分和 Sₙ 與通項增長圖"
          : "Enter a valid term to visualize staircase partial sums Sₙ"}
      </div>
    );
  }

  const W = 336;
  const H = 178;
  const padL = 40;
  const padR = 12;
  const padT = 16;
  const padB = 24;
  const innerW = W - padL - padR;
  const innerH = H - padT - padB;

  const allVals: number[] = [0];
  for (const p of chartData) {
    if (mode !== "term") allVals.push(p.sumVal);
    if (p.termVal !== null) allVals.push(p.termVal);
  }
  let yMin = Math.min(...allVals);
  let yMax = Math.max(...allVals);
  if (Math.abs(yMax - yMin) < 1e-9) {
    yMin -= 1;
    yMax += 1;
  } else {
    const margin = (yMax - yMin) * 0.15;
    yMax += margin;
    if (yMin < 0) yMin -= margin;
  }

  const stepW = innerW / chartData.length;
  const toX = (idx: number) => padL + (idx + 0.5) * stepW;
  const toY = (val: number) =>
    padT + (1 - (val - yMin) / (yMax - yMin)) * innerH;
  const zeroY = toY(0);
  const barW = Math.max(5, Math.min(18, stepW * 0.54));

  // Build Staircase step-function path & shaded area under staircase
  const stairParts: string[] = [];
  chartData.forEach((p, i) => {
    const xL = padL + i * stepW;
    const xR = padL + (i + 1) * stepW;
    const y = toY(p.sumVal);
    if (i === 0) {
      stairParts.push(`M${xL.toFixed(1)},${y.toFixed(1)} L${xR.toFixed(1)},${y.toFixed(1)}`);
    } else {
      stairParts.push(`L${xL.toFixed(1)},${y.toFixed(1)} L${xR.toFixed(1)},${y.toFixed(1)}`);
    }
  });
  const stairPath = stairParts.join(" ");
  const stairAreaPath = `${stairPath} L${(padL + innerW).toFixed(1)},${zeroY.toFixed(1)} L${padL.toFixed(1)},${zeroY.toFixed(1)} Z`;

  // Smooth curve path
  const curvePath = chartData
    .map((p, i) => `${i === 0 ? "M" : "L"}${toX(i).toFixed(1)},${toY(p.sumVal).toFixed(1)}`)
    .join(" ");
  const curveAreaPath = `${curvePath} L${toX(chartData.length - 1).toFixed(1)},${zeroY.toFixed(1)} L${toX(0).toFixed(1)},${zeroY.toFixed(1)} Z`;

  const activeIdx =
    hoveredIdx !== null && hoveredIdx < chartData.length
      ? hoveredIdx
      : chartData.length - 1;
  const activePt = chartData[activeIdx];
  const intuitionKind = detectIntuition(term, seriesType, behavior);

  // Floating tooltip position inside SVG when hovering
  const tipXRaw = toX(activeIdx);
  const tipW = 122;
  const tipH = 38;
  const tipX = Math.max(padL + 3, Math.min(W - padR - tipW - 3, tipXRaw - tipW / 2));
  const tipY = padT + 2;

  return (
    <div className="sv-chart-card">
      <div className="sv-chart-head">
        <div className="sv-chart-title">
          <span className="sv-dot sv-dot-sum" />
          <span>{zh ? "階梯部分和與通項圖" : "Staircase Sum & Terms"}</span>
        </div>
        <div className="sv-chart-modes" role="group" aria-label="Chart mode">
          {(
            [
              ["staircase", zh ? "階梯" : "Steps"],
              ["curve", zh ? "曲線" : "Curve"],
              ["term", "f(r)"],
            ] as const
          ).map(([m, label]) => (
            <button
              key={m}
              type="button"
              className={mode === m ? "active" : ""}
              onClick={() => setMode(m)}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      <div className="sv-chart-readout">
        <span className="sv-pill-n">r = {activePt.n}</span>
        {activePt.termVal !== null && (
          <span className="sv-pill-term">
            f(r) = {fmtCompact(activePt.termVal)}
          </span>
        )}
        <span className="sv-pill-sum">Sᵣ = {fmtCompact(activePt.sumVal)}</span>
        <label className="sv-n-slider">
          <span>N={maxN}</span>
          <input
            type="range"
            min={5}
            max={15}
            value={maxN}
            onChange={e => {
              setMaxN(Number(e.target.value));
              setHoveredIdx(null);
            }}
          />
        </label>
      </div>

      <svg
        viewBox={`0 0 ${W} ${H}`}
        className="sv-svg"
        role="img"
        aria-label={zh ? "級數階梯部分和與通項圖表" : "Series staircase partial sums and terms chart"}
        onMouseLeave={() => setHoveredIdx(null)}
      >
        <defs>
          <linearGradient id="svStairFill" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#10b981" stopOpacity="0.24" />
            <stop offset="100%" stopColor="#10b981" stopOpacity="0.03" />
          </linearGradient>
          <linearGradient id="svBarPos" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#3b82f6" />
            <stop offset="100%" stopColor="#1d4ed8" />
          </linearGradient>
          <linearGradient id="svBarNeg" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#fb7185" />
            <stop offset="100%" stopColor="#e11d48" />
          </linearGradient>
        </defs>

        {/* Horizontal gridlines */}
        {[yMax, (yMax + yMin) / 2, yMin].map((tick, idx) => (
          <g key={idx}>
            <line
              x1={padL}
              y1={toY(tick)}
              x2={W - padR}
              y2={toY(tick)}
              stroke="#e2e8f0"
              strokeWidth="1"
              strokeDasharray={idx === 1 ? "3,3" : undefined}
            />
            <text
              x={padL - 5}
              y={toY(tick) + 3}
              textAnchor="end"
              fontSize="8.8"
              fill="#64748b"
              fontFamily="JetBrains Mono, monospace"
            >
              {fmtCompact(tick)}
            </text>
          </g>
        ))}

        {/* Active column subtle backdrop highlight */}
        <rect
          x={padL + activeIdx * stepW}
          y={padT}
          width={stepW}
          height={innerH}
          fill="#2563eb"
          opacity={hoveredIdx !== null ? 0.08 : 0.04}
        />

        {/* Zero axis */}
        <line
          x1={padL}
          y1={zeroY}
          x2={W - padR}
          y2={zeroY}
          stroke="#94a3b8"
          strokeWidth="1.2"
        />

        {/* Asymptote guide when converging */}
        {behavior === "converging" && mode !== "term" && (
          <line
            x1={padL}
            y1={toY(chartData[chartData.length - 1].sumVal)}
            x2={W - padR}
            y2={toY(chartData[chartData.length - 1].sumVal)}
            stroke="#d97706"
            strokeWidth="1.2"
            strokeDasharray="4,3"
          />
        )}

        {/* Shaded Partial-Sum Area */}
        {mode === "staircase" && (
          <path d={stairAreaPath} fill="url(#svStairFill)" />
        )}
        {mode === "curve" && (
          <path d={curveAreaPath} fill="url(#svStairFill)" />
        )}

        {/* Term growth bars */}
        {chartData.map((p, i) => {
          if (p.termVal === null) return null;
          const cx = toX(i);
          const yVal = toY(p.termVal);
          const top = Math.min(zeroY, yVal);
          const h = Math.max(1.8, Math.abs(zeroY - yVal));
          const isNeg = p.termVal < 0;
          const isActive = i === activeIdx;
          return (
            <rect
              key={`bar-${p.n}`}
              x={cx - barW / 2}
              y={top}
              width={barW}
              height={h}
              rx={2.5}
              fill={isNeg ? "url(#svBarNeg)" : "url(#svBarPos)"}
              opacity={mode === "term" ? (isActive ? 0.96 : 0.65) : isActive ? 0.92 : 0.44}
            />
          );
        })}

        {/* Staircase step-function or smooth partial-sum curve */}
        {mode === "staircase" && (
          <path
            d={stairPath}
            fill="none"
            stroke="#059669"
            strokeWidth="2.3"
            strokeLinejoin="miter"
          />
        )}
        {mode === "curve" && (
          <path
            d={curvePath}
            fill="none"
            stroke="#059669"
            strokeWidth="2.4"
            strokeLinejoin="round"
            strokeLinecap="round"
          />
        )}

        {/* Partial-sum nodes */}
        {mode !== "term" &&
          chartData.map((p, i) => {
            const cx = toX(i);
            const cy = toY(p.sumVal);
            const isActive = i === activeIdx;
            return (
              <circle
                key={`pt-${p.n}`}
                cx={cx}
                cy={cy}
                r={isActive ? 4.8 : 2.8}
                fill={isActive ? "#d97706" : "#059669"}
                stroke="#ffffff"
                strokeWidth="1.5"
              />
            );
          })}

        {/* Hover Floating Tooltip Box showing r, f(r), S_r */}
        {hoveredIdx !== null && (
          <g transform={`translate(${tipX.toFixed(1)}, ${tipY.toFixed(1)})`} pointerEvents="none">
            <rect
              width={tipW}
              height={tipH}
              rx="6"
              fill="rgba(15, 23, 42, 0.92)"
              stroke="#334155"
              strokeWidth="1"
            />
            <text x="8" y="14" fontSize="8.8" fontWeight="700" fill="#93c5fd" fontFamily="JetBrains Mono, monospace">
              r={activePt.n}{activePt.termVal !== null ? `  f(r)=${fmtCompact(activePt.termVal)}` : ""}
            </text>
            <text x="8" y="29" fontSize="9.2" fontWeight="700" fill="#6ee7b7" fontFamily="JetBrains Mono, monospace">
              Sᵣ = {fmtCompact(activePt.sumVal)}
            </text>
          </g>
        )}

        {/* X axis ticks + hover hit columns */}
        {chartData.map((p, i) => {
          const cx = toX(i);
          const showLabel =
            chartData.length <= 10 || i === 0 || i === chartData.length - 1 || i % 2 === 0;
          return (
            <g
              key={`hit-${p.n}`}
              style={{ cursor: "pointer" }}
              onMouseEnter={() => setHoveredIdx(i)}
              onClick={() => setHoveredIdx(i)}
            >
              <rect
                x={padL + i * stepW}
                y={padT}
                width={stepW}
                height={innerH + padB}
                fill="transparent"
              />
              {showLabel && (
                <text
                  x={cx}
                  y={H - 6}
                  textAnchor="middle"
                  fontSize="8.8"
                  fontWeight={i === activeIdx ? "700" : "500"}
                  fill={i === activeIdx ? "#0f172a" : "#64748b"}
                  fontFamily="JetBrains Mono, monospace"
                >
                  {p.n}
                </text>
              )}
            </g>
          );
        })}
      </svg>

      <GeometricIntuitionBadge
        kind={intuitionKind}
        seriesType={seriesType}
        behavior={behavior}
        zh={zh}
      />
    </div>
  );
}
