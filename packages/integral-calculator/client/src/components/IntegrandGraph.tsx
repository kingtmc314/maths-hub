import { useMemo, useState } from "react";
import { parse } from "mathjs";
import { useLang } from "@/contexts/LangContext";
import { preprocess } from "@/lib/integralEngine";

function realPow(base: number, exp: number): number {
  if (base >= 0 || Number.isInteger(exp)) return Math.pow(base, exp);
  for (const q of [3, 5, 7, 9]) {
    const p = Math.round(exp * q);
    if (Math.abs(exp - p / q) < 1e-11) {
      const root = Math.pow(-base, 1 / q);
      const val = Math.pow(root, p);
      return Math.abs(p) % 2 === 1 ? -val : val;
    }
  }
  return NaN;
}

function compileSafe(expr: string, variable: string): ((x: number) => number) | null {
  try {
    const norm = preprocess(expr);
    if (!norm) return null;
    const ast = (parse(norm) as any).transform((n: any) => {
      if (n.type === "OperatorNode" && n.op === "^") {
        const eText = n.args[1].toString();
        if (eText.includes("/")) {
          return parse(`__rpow(${n.args[0].toString()},${eText})`);
        }
      }
      return n;
    });
    const compiled = ast.compile();
    return (x: number) => {
      try {
        const res = compiled.evaluate({ [variable]: x, __rpow: realPow });
        const num = typeof res === "number" ? res : Number(res);
        return Number.isFinite(num) && Math.abs(num) < 1e6 ? num : NaN;
      } catch {
        return NaN;
      }
    };
  } catch {
    return null;
  }
}

function parseBound(s: string | undefined): number | null {
  if (!s) return null;
  try {
    const norm = preprocess(s);
    if (norm === "Infinity") return Infinity;
    if (norm === "-Infinity") return -Infinity;
    const v = Number(parse(norm).compile().evaluate({}));
    return Number.isFinite(v) ? v : null;
  } catch {
    return null;
  }
}

function fmtNum(v: number): string {
  if (!Number.isFinite(v)) return "—";
  if (Math.abs(v) < 1e-9) return "0";
  if (Math.abs(v) >= 100) return v.toFixed(1);
  if (Math.abs(v) >= 10) return v.toFixed(2);
  return v.toFixed(3).replace(/\.?0+$/, "");
}

interface Props {
  expression: string;
  variable?: string;
  antiderivative?: string;
  definite?: boolean;
  lower?: string;
  upper?: string;
  numericValue?: number;
}

export default function IntegrandGraph({
  expression,
  variable = "x",
  antiderivative,
  definite = false,
  lower,
  upper,
  numericValue,
}: Props) {
  const { lang } = useLang();
  const [constC, setConstC] = useState(0);
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);

  const W = 480;
  const H = 252;
  const padL = 42;
  const padR = 16;
  const padT = 18;
  const padB = 28;
  const plotW = W - padL - padR;
  const plotH = H - padT - padB;

  const data = useMemo(() => {
    const f = compileSafe(expression, variable);
    if (!f) return null;
    const F = !definite && antiderivative ? compileSafe(antiderivative, variable) : null;

    const aRaw = definite ? parseBound(lower) : null;
    const bRaw = definite ? parseBound(upper) : null;

    let xMin = -3.5;
    let xMax = 3.5;
    let shadeA: number | null = null;
    let shadeB: number | null = null;

    if (definite && aRaw !== null && bRaw !== null) {
      const aFin = Number.isFinite(aRaw);
      const bFin = Number.isFinite(bRaw);
      if (aFin && bFin) {
        const lo = Math.min(aRaw, bRaw);
        const hi = Math.max(aRaw, bRaw);
        const span = Math.max(1.2, hi - lo);
        xMin = lo - span * 0.28;
        xMax = hi + span * 0.28;
        shadeA = lo;
        shadeB = hi;
      } else if (aFin && bRaw === Infinity) {
        xMin = aRaw - 1;
        xMax = aRaw + 7;
        shadeA = aRaw;
        shadeB = xMax;
      } else if (aRaw === -Infinity && bFin) {
        xMin = bRaw - 7;
        xMax = bRaw + 1;
        shadeA = xMin;
        shadeB = bRaw;
      } else {
        xMin = -5;
        xMax = 5;
        shadeA = xMin;
        shadeB = xMax;
      }
    } else {
      let posValid = 0;
      let negValid = 0;
      for (let i = 1; i <= 8; i++) {
        if (Number.isFinite(f(i * 0.4))) posValid++;
        if (Number.isFinite(f(-i * 0.4))) negValid++;
      }
      if (posValid > 0 && negValid === 0) {
        xMin = -0.5;
        xMax = 5.5;
      }
    }

    const N = 220;
    const xs: number[] = [];
    const ys: number[] = [];
    const Fs: number[] = [];
    const finiteY: number[] = [];

    for (let i = 0; i <= N; i++) {
      const x = xMin + ((xMax - xMin) * i) / N;
      const y = f(x);
      const fv = F ? F(x) : NaN;
      xs.push(x);
      ys.push(y);
      Fs.push(fv);
      if (Number.isFinite(y) && Math.abs(y) < 1e4) finiteY.push(y);
      if (Number.isFinite(fv) && Math.abs(fv) < 1e4) finiteY.push(fv + constC);
    }

    if (finiteY.length < 4) return null;
    finiteY.sort((u, v) => u - v);
    const qLow = finiteY[Math.floor(finiteY.length * 0.04)];
    const qHigh = finiteY[Math.floor(finiteY.length * 0.96)];
    let yMin = Math.min(0, qLow);
    let yMax = Math.max(0, qHigh);
    if (yMax - yMin < 0.5) {
      yMin -= 1;
      yMax += 1;
    }
    const yPad = (yMax - yMin) * 0.16;
    yMin -= yPad;
    yMax += yPad;
    const maxSpan = 80;
    if (yMax - yMin > maxSpan) {
      const mid = (qLow + qHigh) / 2;
      yMin = Math.max(yMin, mid - maxSpan / 2);
      yMax = Math.min(yMax, mid + maxSpan / 2);
    }

    const toX = (x: number) => padL + ((x - xMin) / (xMax - xMin)) * plotW;
    const toY = (y: number) => padT + ((yMax - y) / (yMax - yMin)) * plotH;

    // Pick a clean default tangent-probe index near 66% of domain where f and F are finite & in bounds
    let defaultProbeIdx: number | null = null;
    if (!definite && F) {
      const preferred = Math.round(N * 0.67);
      let bestDist = Infinity;
      for (let i = Math.round(N * 0.25); i <= Math.round(N * 0.85); i++) {
        const yv = ys[i];
        const Fv = Fs[i] + constC;
        if (
          Number.isFinite(yv) &&
          Number.isFinite(Fv) &&
          Fv > yMin + (yMax - yMin) * 0.14 &&
          Fv < yMax - (yMax - yMin) * 0.14 &&
          Math.abs(yv) > 0.08
        ) {
          const dist = Math.abs(i - preferred);
          if (dist < bestDist) {
            bestDist = dist;
            defaultProbeIdx = i;
          }
        }
      }
    }

    const buildPath = (arr: number[], offset = 0) => {
      const segs: string[] = [];
      let inSeg = false;
      let prevY = 0;
      for (let i = 0; i <= N; i++) {
        const val = arr[i] + offset;
        if (!Number.isFinite(val) || val < yMin - (yMax - yMin) * 2 || val > yMax + (yMax - yMin) * 2) {
          inSeg = false;
          continue;
        }
        if (inSeg && Math.abs(val - prevY) > (yMax - yMin) * 0.7) {
          inSeg = false;
        }
        const px = toX(xs[i]);
        const py = Math.max(padT - 6, Math.min(padT + plotH + 6, toY(val)));
        segs.push(`${inSeg ? "L" : "M"}${px.toFixed(1)},${py.toFixed(1)}`);
        prevY = val;
        inSeg = true;
      }
      return segs.join(" ");
    };

    const posPolys: string[] = [];
    const negPolys: string[] = [];
    let endPtA: { x: number; y: number } | null = null;
    let endPtB: { x: number; y: number } | null = null;

    if (definite && shadeA !== null && shadeB !== null) {
      const y0 = toY(0);
      const clampY = (v: number) => Math.max(padT, Math.min(padT + plotH, toY(v)));
      const yZeroClamped = Math.max(padT, Math.min(padT + plotH, y0));
      let curSign: 1 | -1 | 0 = 0;
      let pts: Array<[number, number]> = [];
      const flush = () => {
        if (pts.length >= 2 && curSign !== 0) {
          const firstX = pts[0][0];
          const lastX = pts[pts.length - 1][0];
          const d =
            `M${firstX.toFixed(1)},${yZeroClamped.toFixed(1)} ` +
            pts.map(([px, py]) => `L${px.toFixed(1)},${py.toFixed(1)}`).join(" ") +
            ` L${lastX.toFixed(1)},${yZeroClamped.toFixed(1)} Z`;
          if (curSign === 1) posPolys.push(d);
          else negPolys.push(d);
        }
        pts = [];
      };

      const M = 160;
      for (let i = 0; i <= M; i++) {
        const t = i / M;
        const x = shadeA + (shadeB - shadeA) * (0.002 + 0.996 * t);
        const y = f(x);
        if (!Number.isFinite(y) || Math.abs(y) > (yMax - yMin) * 8) {
          flush();
          curSign = 0;
          continue;
        }
        const s: 1 | -1 = y >= 0 ? 1 : -1;
        const px = toX(x);
        const py = clampY(y);
        if (curSign !== 0 && s !== curSign) {
          pts.push([px, yZeroClamped]);
          flush();
          pts.push([px, yZeroClamped]);
        }
        curSign = s;
        pts.push([px, py]);
      }
      flush();

      const yA = f(shadeA);
      const yB = f(shadeB);
      if (Number.isFinite(yA) && yA >= yMin && yA <= yMax) {
        endPtA = { x: toX(shadeA), y: toY(yA) };
      }
      if (Number.isFinite(yB) && yB >= yMin && yB <= yMax) {
        endPtB = { x: toX(shadeB), y: toY(yB) };
      }
    }

    // Nice tick arrays
    const makeTicks = (min: number, max: number, count: number) => {
      const span = max - min;
      const rawStep = span / count;
      const pow = Math.pow(10, Math.floor(Math.log10(rawStep)));
      const norm = rawStep / pow;
      const step = norm < 1.5 ? pow : norm < 3.5 ? 2 * pow : norm < 7.5 ? 5 * pow : 10 * pow;
      const start = Math.ceil(min / step) * step;
      const ticks: number[] = [];
      for (let v = start; v <= max + step * 0.001; v += step) {
        if (v >= min - 1e-9 && v <= max + 1e-9) {
          ticks.push(Math.abs(v) < 1e-9 ? 0 : v);
        }
      }
      return ticks.slice(0, 8);
    };

    return {
      xs,
      ys,
      Fs,
      xMin,
      xMax,
      yMin,
      yMax,
      toX,
      toY,
      xTicks: makeTicks(xMin, xMax, 5),
      yTicks: makeTicks(yMin, yMax, 4),
      fPath: buildPath(ys),
      FPath: F ? buildPath(Fs, constC) : "",
      ghostPaths: F ? [-2, -1, 1, 2].map(dc => buildPath(Fs, constC + dc)) : [],
      posPolys,
      negPolys,
      endPtA,
      endPtB,
      shadeA,
      shadeB,
      hasF: Boolean(F),
      defaultProbeIdx,
      isInfRight: bRaw === Infinity,
      isInfLeft: aRaw === -Infinity,
    };
  }, [expression, variable, antiderivative, definite, lower, upper, constC]);

  if (!data) {
    return (
      <div className="graph-card graph-empty">
        <span>
          {lang === "zh"
            ? "輸入有效函數以預覽幾何圖象"
            : "Enter a valid function to preview its graph"}
        </span>
      </div>
    );
  }

  const zeroY = data.toY(0);
  const zeroX = data.toX(0);
  const showXAxis = zeroY >= padT && zeroY <= padT + plotH;
  const showYAxis = zeroX >= padL && zeroX <= padL + plotW;

  const activeIdx = hoverIdx !== null ? hoverIdx : data.defaultProbeIdx;
  const activeX = activeIdx !== null ? data.xs[activeIdx] : null;
  const activeY = activeIdx !== null ? data.ys[activeIdx] : null;
  const activeF = activeIdx !== null && data.hasF ? data.Fs[activeIdx] + constC : null;

  // Tangent line segment on F(x)+C at activeX with exact slope m = f(activeX)
  let tangentLine: { x1: number; y1: number; x2: number; y2: number; cx: number; cy: number } | null = null;
  if (
    !definite &&
    data.hasF &&
    activeX !== null &&
    activeY !== null &&
    activeF !== null &&
    Number.isFinite(activeY) &&
    Number.isFinite(activeF)
  ) {
    const cx = data.toX(activeX);
    const cy = data.toY(activeF);
    if (cy >= padT + 4 && cy <= padT + plotH - 4) {
      const pxPerX = plotW / (data.xMax - data.xMin);
      const pxPerY = plotH / (data.yMax - data.yMin);
      const vx = pxPerX;
      const vy = -activeY * pxPerY;
      const len = Math.hypot(vx, vy) || 1;
      const half = 36;
      const dx = (vx / len) * half;
      const dy = (vy / len) * half;
      tangentLine = {
        x1: cx - dx,
        y1: cy - dy,
        x2: cx + dx,
        y2: cy + dy,
        cx,
        cy,
      };
    }
  }

  return (
    <div className="graph-card">
      <div className="graph-head">
        <div className="graph-legend">
          <span className="legend-chip legend-f">
            <i />
            {definite ? `y = f(${variable})` : `f(${variable}) = F'`}
          </span>
          {!definite && data.hasF && (
            <>
              <span className="legend-chip legend-F">
                <i />
                F({variable}){constC >= 0 ? ` + ${fmtNum(constC)}` : ` − ${fmtNum(-constC)}`}
              </span>
              <span className="legend-chip legend-tan">
                <i />
                {lang === "zh" ? "切線斜率" : "Tangent"}
              </span>
            </>
          )}
          {definite && (
            <>
              <span className="legend-chip legend-area">
                <i />
                {lang === "zh" ? "正面積 (+)" : "Positive (+)"}
              </span>
              <span className="legend-chip legend-area-neg">
                <i />
                {lang === "zh" ? "負面積 (−)" : "Negative (−)"}
              </span>
            </>
          )}
        </div>
        {!definite && data.hasF && (
          <label className="c-slider">
            <span>C = {fmtNum(constC)}</span>
            <input
              type="range"
              min={-3}
              max={3}
              step={0.25}
              value={constC}
              onChange={e => setConstC(Number(e.target.value))}
              aria-label="Constant of integration C"
            />
          </label>
        )}
      </div>

      <div className="graph-svg-wrap">
        <svg
          viewBox={`0 0 ${W} ${H}`}
          className="graph-svg"
          onMouseMove={e => {
            const rect = e.currentTarget.getBoundingClientRect();
            const relX = ((e.clientX - rect.left) / rect.width) * W;
            const t = (relX - padL) / plotW;
            if (t < 0 || t > 1) {
              setHoverIdx(null);
              return;
            }
            const idx = Math.max(0, Math.min(data.xs.length - 1, Math.round(t * (data.xs.length - 1))));
            setHoverIdx(idx);
          }}
          onMouseLeave={() => setHoverIdx(null)}
        >
          <defs>
            <clipPath id="integral-plot-clip">
              <rect x={padL} y={padT} width={plotW} height={plotH} rx={6} />
            </clipPath>
            <linearGradient id="pos-area-grad" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#10b981" stopOpacity="0.42" />
              <stop offset="100%" stopColor="#10b981" stopOpacity="0.12" />
            </linearGradient>
            <linearGradient id="neg-area-grad" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#f43f5e" stopOpacity="0.12" />
              <stop offset="100%" stopColor="#f43f5e" stopOpacity="0.38" />
            </linearGradient>
          </defs>

          {/* Clean drafting frame */}
          <rect
            x={padL}
            y={padT}
            width={plotW}
            height={plotH}
            rx={6}
            fill="#fbfdfb"
            stroke="#dde7dc"
            strokeWidth="1"
          />

          {/* Grid lines from smart ticks */}
          {data.xTicks.map(tx => {
            const px = data.toX(tx);
            if (px < padL + 2 || px > padL + plotW - 2) return null;
            return (
              <line
                key={`gx-${tx}`}
                x1={px}
                y1={padT}
                x2={px}
                y2={padT + plotH}
                stroke={tx === 0 ? "#cbd8ce" : "#ebf1ea"}
                strokeWidth="1"
              />
            );
          })}
          {data.yTicks.map(ty => {
            const py = data.toY(ty);
            if (py < padT + 2 || py > padT + plotH - 2) return null;
            return (
              <line
                key={`gy-${ty}`}
                x1={padL}
                y1={py}
                x2={padL + plotW}
                y2={py}
                stroke={ty === 0 ? "#cbd8ce" : "#ebf1ea"}
                strokeWidth="1"
              />
            );
          })}

          {/* Coordinate Axes */}
          {showXAxis && (
            <g>
              <line
                x1={padL}
                y1={zeroY}
                x2={padL + plotW}
                y2={zeroY}
                stroke="#64748b"
                strokeWidth="1.35"
              />
              <polygon
                points={`${padL + plotW},${zeroY} ${padL + plotW - 6},${zeroY - 3} ${padL + plotW - 6},${zeroY + 3}`}
                fill="#64748b"
              />
            </g>
          )}
          {showYAxis && (
            <g>
              <line
                x1={zeroX}
                y1={padT + plotH}
                x2={zeroX}
                y2={padT}
                stroke="#64748b"
                strokeWidth="1.35"
              />
              <polygon
                points={`${zeroX},${padT} ${zeroX - 3},${padT + 6} ${zeroX + 3},${padT + 6}`}
                fill="#64748b"
              />
            </g>
          )}

          <g clipPath="url(#integral-plot-clip)">
            {/* Definite shaded regions */}
            {data.posPolys.map((d, i) => (
              <path key={`p${i}`} d={d} fill="url(#pos-area-grad)" />
            ))}
            {data.negPolys.map((d, i) => (
              <path key={`n${i}`} d={d} fill="url(#neg-area-grad)" />
            ))}

            {/* Indefinite family ghost curves F(x) + C ± k */}
            {data.ghostPaths.map((d, i) => (
              <path
                key={`g${i}`}
                d={d}
                fill="none"
                stroke="rgba(79, 70, 229, 0.2)"
                strokeWidth="1.25"
              />
            ))}

            {/* Antiderivative F(x) + C */}
            {data.FPath && (
              <path
                d={data.FPath}
                fill="none"
                stroke="#4f46e5"
                strokeWidth="2.8"
                strokeLinecap="round"
              />
            )}

            {/* Integrand f(x) */}
            <path
              d={data.fPath}
              fill="none"
              stroke="#0f766e"
              strokeWidth={definite ? "2.8" : "2.2"}
              strokeDasharray={!definite && data.hasF ? "6 3.5" : undefined}
              strokeLinecap="round"
            />

            {/* Definite bound lines & glowing endpoints */}
            {definite && data.shadeA !== null && !data.isInfLeft && (
              <line
                x1={data.toX(data.shadeA)}
                y1={padT}
                x2={data.toX(data.shadeA)}
                y2={padT + plotH}
                stroke="#0f766e"
                strokeWidth="1.5"
                strokeDasharray="4 3"
              />
            )}
            {definite && data.shadeB !== null && !data.isInfRight && (
              <line
                x1={data.toX(data.shadeB)}
                y1={padT}
                x2={data.toX(data.shadeB)}
                y2={padT + plotH}
                stroke="#0f766e"
                strokeWidth="1.5"
                strokeDasharray="4 3"
              />
            )}
            {definite && data.endPtA && (
              <circle
                cx={data.endPtA.x}
                cy={data.endPtA.y}
                r="4.4"
                fill="#0f766e"
                stroke="#ffffff"
                strokeWidth="1.8"
              />
            )}
            {definite && data.endPtB && (
              <circle
                cx={data.endPtB.x}
                cy={data.endPtB.y}
                r="4.4"
                fill="#0f766e"
                stroke="#ffffff"
                strokeWidth="1.8"
              />
            )}

            {/* Active tangent & vertical slope link */}
            {activeX !== null && (
              <>
                <line
                  x1={data.toX(activeX)}
                  y1={padT}
                  x2={data.toX(activeX)}
                  y2={padT + plotH}
                  stroke={hoverIdx !== null ? "#64748b" : "#cbd5e1"}
                  strokeWidth="1.15"
                  strokeDasharray="3 3"
                />
                {tangentLine && (
                  <>
                    <line
                      x1={tangentLine.x1}
                      y1={tangentLine.y1}
                      x2={tangentLine.x2}
                      y2={tangentLine.y2}
                      stroke="rgba(249, 115, 22, 0.28)"
                      strokeWidth="6.5"
                      strokeLinecap="round"
                    />
                    <line
                      x1={tangentLine.x1}
                      y1={tangentLine.y1}
                      x2={tangentLine.x2}
                      y2={tangentLine.y2}
                      stroke="#ea580c"
                      strokeWidth="2.5"
                      strokeLinecap="round"
                    />
                  </>
                )}
                {activeY !== null && Number.isFinite(activeY) && (
                  <circle
                    cx={data.toX(activeX)}
                    cy={Math.max(padT, Math.min(padT + plotH, data.toY(activeY)))}
                    r="4.4"
                    fill="#0f766e"
                    stroke="#ffffff"
                    strokeWidth="1.8"
                  />
                )}
                {activeF !== null && Number.isFinite(activeF) && (
                  <circle
                    cx={data.toX(activeX)}
                    cy={Math.max(padT, Math.min(padT + plotH, data.toY(activeF)))}
                    r="4.8"
                    fill="#ea580c"
                    stroke="#ffffff"
                    strokeWidth="1.8"
                  />
                )}
              </>
            )}
          </g>

          {/* Floating Calculus Insight Pill inside canvas */}
          {!definite && tangentLine && activeX !== null && activeY !== null && (
            <g transform={`translate(${padL + 8}, ${padT + 8})`}>
              <rect
                x={0}
                y={0}
                width={204}
                height={22}
                rx={11}
                fill="rgba(255, 247, 237, 0.94)"
                stroke="#fdba74"
                strokeWidth="1"
              />
              <circle cx={11} cy={11} r={3.5} fill="#ea580c" />
              <text
                x={20}
                y={14.5}
                fontSize="10"
                fontWeight="700"
                fill="#9a3412"
                fontFamily="JetBrains Mono, monospace"
              >
                {`F'(${fmtNum(activeX)}) = f(${fmtNum(activeX)}) = ${fmtNum(activeY)}`}
              </text>
            </g>
          )}

          {definite && typeof numericValue === "number" && Number.isFinite(numericValue) && (
            <g transform={`translate(${padL + plotW - 144}, ${padT + 8})`}>
              <rect
                x={0}
                y={0}
                width={136}
                height={22}
                rx={11}
                fill="rgba(236, 253, 245, 0.94)"
                stroke="#6ee7b7"
                strokeWidth="1"
              />
              <text
                x={68}
                y={14.5}
                fontSize="10.2"
                fontWeight="700"
                fill="#065f46"
                textAnchor="middle"
                fontFamily="JetBrains Mono, monospace"
              >
                {`${lang === "zh" ? "有向面積" : "Area"} ≈ ${fmtNum(numericValue)}`}
              </text>
            </g>
          )}

          {/* Numbered X-axis ticks */}
          {data.xTicks.map(tx => {
            const px = data.toX(tx);
            if (px < padL + 12 || px > padL + plotW - 12) return null;
            // Avoid colliding with definite bound pills
            if (
              definite &&
              ((data.shadeA !== null && Math.abs(px - data.toX(data.shadeA)) < 34) ||
                (data.shadeB !== null && Math.abs(px - data.toX(data.shadeB)) < 34))
            ) {
              return null;
            }
            return (
              <text
                key={`tx-${tx}`}
                x={px}
                y={H - 9}
                fontSize="9.5"
                fill="#64748b"
                textAnchor="middle"
                fontFamily="JetBrains Mono, monospace"
              >
                {fmtNum(tx)}
              </text>
            );
          })}

          {/* Numbered Y-axis ticks */}
          {data.yTicks.map(ty => {
            const py = data.toY(ty);
            if (py < padT + 8 || py > padT + plotH - 4) return null;
            return (
              <text
                key={`ty-${ty}`}
                x={padL - 6}
                y={py + 3}
                fontSize="9.5"
                fill="#64748b"
                textAnchor="end"
                fontFamily="JetBrains Mono, monospace"
              >
                {fmtNum(ty)}
              </text>
            );
          })}

          {/* Bound pill labels for definite mode */}
          {definite && data.shadeA !== null && !data.isInfLeft && (
            <g transform={`translate(${data.toX(data.shadeA)}, ${H - 18})`}>
              <rect x={-22} y={0} width={44} height={16} rx={8} fill="#143d31" />
              <text
                x={0}
                y={11.5}
                fontSize="9.5"
                fontWeight="700"
                fill="#ffffff"
                textAnchor="middle"
                fontFamily="JetBrains Mono, monospace"
              >
                a={lower}
              </text>
            </g>
          )}
          {definite && data.shadeB !== null && !data.isInfRight && (
            <g transform={`translate(${data.toX(data.shadeB)}, ${H - 18})`}>
              <rect x={-22} y={0} width={44} height={16} rx={8} fill="#143d31" />
              <text
                x={0}
                y={11.5}
                fontSize="9.5"
                fontWeight="700"
                fill="#ffffff"
                textAnchor="middle"
                fontFamily="JetBrains Mono, monospace"
              >
                b={upper}
              </text>
            </g>
          )}
        </svg>
      </div>

      <div className="graph-foot">
        {activeX !== null && hoverIdx !== null ? (
          <span className="graph-readout">
            {variable} = <b>{fmtNum(activeX)}</b> · f({variable}) = <b>{fmtNum(activeY ?? NaN)}</b>
            {activeF !== null && Number.isFinite(activeF) && (
              <>
                {" "}· F({variable})+C = <b>{fmtNum(activeF)}</b>
              </>
            )}
          </span>
        ) : (
          <span className="graph-tip">
            {definite
              ? lang === "zh"
                ? "翡翠綠 = 正面積，珊瑚紅 = 負面積。滑鼠移過曲線可檢視各點座標。"
                : "Emerald = positive area, Coral = negative area. Hover curve to inspect values."
              : lang === "zh"
                ? "橙色切線顯示 F'(x₀) = f(x₀)；移過圖象移動切點，拖動 C 觀察垂直平移族。"
                : "Orange tangent shows F'(x₀) = f(x₀); hover plot to slide x₀ or drag C to shift family."}
          </span>
        )}
      </div>
    </div>
  );
}
