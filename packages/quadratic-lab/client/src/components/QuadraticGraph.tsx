import React, { useEffect, useId, useRef, useState } from "react";
import { analysis, Rational } from "../lib/quadratic";

type QuadraticGraphProps = {
  a: Rational | number;
  b: Rational | number;
  c: Rational | number;
  highlight: string;
  lang: "zh" | "en";
  zoom?: number;
  onDragVertex?: (newH: Rational, newK: Rational) => void;
  onDragYInt?: (newC: Rational) => void;
};

const COLORS = {
  curve: "#818cf8",
  curveCore: "#a5b4fc",
  vertex: "#fb923c",
  axis: "#c084fc",
  xint: "#34d399",
  yint: "#38bdf8",
  grid: "#1c2d52",
  gridMajor: "#253a66",
  axisLine: "#64748b",
  tick: "#94a3b8",
};

function niceStep(span: number, target: number): number {
  if (!Number.isFinite(span) || span <= 0) return 1;
  const raw = span / target;
  const mag = 10 ** Math.floor(Math.log10(raw));
  const frac = raw / mag;
  const nice = frac <= 1 ? 1 : frac <= 2 ? 2 : frac <= 2.5 ? 2.5 : frac <= 5 ? 5 : 10;
  return nice * mag;
}

function makeTicks(min: number, max: number, step: number): number[] {
  const first = Math.ceil(min / step - 1e-10);
  const last = Math.floor(max / step + 1e-10);
  const out: number[] = [];
  for (let i = first; i <= last && out.length < 40; i++) {
    out.push(i === 0 ? 0 : i * step);
  }
  return out;
}

function fmtTick(v: number, step: number): string {
  if (Math.abs(v) < 1e-12) return "0";
  if (Math.abs(v) >= 1e6 || step < 0.001) return v.toExponential(1);
  const digits = Math.max(0, Math.min(4, -Math.floor(Math.log10(step)) + 1));
  return String(Number(v.toFixed(digits)));
}

function fmtCoord(v: number): string {
  if (!Number.isFinite(v)) return "0";
  if (Math.abs(v) < 1e-9) return "0";
  const r = Math.round(v * 100) / 100;
  return String(Number(r.toFixed(2)));
}

function snapHalf(v: number, step: number): Rational {
  const snap = step >= 4 ? 1 : step >= 1.5 ? 0.5 : step >= 0.5 ? 0.25 : 0.1;
  const snapped = Math.round(v / snap) * snap;
  return Rational.fromNumber(Number(snapped.toFixed(4)));
}

export default function QuadraticGraph({
  a, b, c, highlight, lang, zoom = 1.45, onDragVertex, onDragYInt
}: QuadraticGraphProps) {
  const id = useId().replace(/:/g, "");
  const wrapRef = useRef<HTMLDivElement | null>(null);
  const svgRef = useRef<SVGSVGElement | null>(null);
  const [size, setSize] = useState({ w: 640, h: 520 });
  const [dragging, setDragging] = useState<"vertex" | "yint" | null>(null);
  const [hoverPt, setHoverPt] = useState<{ x: number; y: number } | null>(null);
  const frozenBounds = useRef<{ xMin: number; xMax: number; yMin: number; yMax: number } | null>(null);

  useEffect(() => {
    const el = wrapRef.current;
    if (!el) return;
    const measure = () => {
      const rect = el.getBoundingClientRect();
      const w = Math.max(320, Math.round(rect.width));
      const h = Math.max(220, Math.round(rect.height));
      setSize((prev) => (Math.abs(prev.w - w) > 2 || Math.abs(prev.h - h) > 2 ? { w, h } : prev));
    };
    measure();
    if (typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const WIDTH = size.w;
  const HEIGHT = size.h;
  const PLOT = { left: 40, right: WIDTH - 14, top: 14, bottom: HEIGHT - 26 };
  const plotW = Math.max(120, PLOT.right - PLOT.left);
  const plotH = Math.max(120, PLOT.bottom - PLOT.top);

  const zh = lang === "zh";
  const aRat = a instanceof Rational ? a : Rational.fromNumber(a);
  const bRat = b instanceof Rational ? b : Rational.fromNumber(b);
  const cRat = c instanceof Rational ? c : Rational.fromNumber(c);
  const info = analysis(aRat, bRat, cRat);
  const aNum = aRat.toNumber();
  const cNum = cRat.toNumber();
  const hNum = info.h.toNumber();
  const kNum = info.k.toNumber();
  const roots = info.roots;

  if (![aNum, cNum, hNum, kNum, ...roots].every(Number.isFinite) || aNum === 0) {
    return (
      <div ref={wrapRef} className="quad-svg-host">
        <svg viewBox={`0 0 ${WIDTH} ${HEIGHT}`} width="100%" height="100%" role="img" aria-label="Range error">
          <rect width={WIDTH} height={HEIGHT} rx="10" fill="#0f172a" />
          <text x={WIDTH / 2} y={HEIGHT / 2} textAnchor="middle" fill="#94a3b8" fontSize="14">
            {zh ? "數值超出繪圖範圍" : "Values exceed drawable range"}
          </text>
        </svg>
      </div>
    );
  }

  let xMin: number, xMax: number, yMin: number, yMax: number;
  if (dragging && frozenBounds.current) {
    ({ xMin, xMax, yMin, yMax } = frozenBounds.current);
  } else {
    const xMarks = [0, hNum, ...roots];
    const xSpan = Math.max(...xMarks) - Math.min(...xMarks);
    const curvW = Math.sqrt(Math.max(4, Math.abs(kNum) * 0.15, Math.abs(cNum) * 0.15) / Math.abs(aNum));
    const xPad = Math.max(xSpan * 0.3, curvW * (xSpan === 0 ? 1.1 : 0.32), 2.2);
    const bXMin = Math.min(...xMarks) - xPad;
    const bXMax = Math.max(...xMarks) + xPad;

    const yMarks = [0, kNum, cNum];
    const ySpan = Math.max(...yMarks) - Math.min(...yMarks);
    const yPad = Math.max(ySpan * 0.28, 2.6);
    const bYMin = Math.min(...yMarks) - (aNum > 0 ? yPad * 0.85 : yPad * 1.75);
    const bYMax = Math.max(...yMarks) + (aNum > 0 ? yPad * 1.75 : yPad * 0.85);

    const safeZoom = Number.isFinite(zoom) && zoom >= 0.5 ? zoom : 1.45;
    const xC = (bXMin + bXMax) / 2;
    const yC = (bYMin + bYMax) / 2;
    const xR = ((bXMax - bXMin) / 2) * safeZoom;
    const yR = ((bYMax - bYMin) / 2) * safeZoom;
    xMin = xC - xR;
    xMax = xC + xR;
    yMin = yC - yR;
    yMax = yC + yR;
  }

  const sx = (x: number) => PLOT.left + ((x - xMin) / (xMax - xMin)) * plotW;
  const sy = (y: number) => PLOT.bottom - ((y - yMin) / (yMax - yMin)) * plotH;
  const invX = (px: number) => xMin + ((px - PLOT.left) / plotW) * (xMax - xMin);
  const invY = (py: number) => yMin + ((PLOT.bottom - py) / plotH) * (yMax - yMin);

  const axisX = sx(0);
  const axisY = sy(0);
  const xStep = niceStep(xMax - xMin, Math.max(5, Math.round(plotW / 75)));
  const yStep = niceStep(yMax - yMin, Math.max(5, Math.round(plotH / 65)));
  const xTicks = makeTicks(xMin, xMax, xStep);
  const yTicks = makeTicks(yMin, yMax, yStep);

  // Exact quadratic Bézier curve clipped to visible y-range
  const yEdge = aNum > 0 ? yMax : yMin;
  const halfW = Math.sqrt(Math.max(0, (yEdge - kNum) / aNum));
  const cLeft = Math.max(xMin - (xMax - xMin) * 0.08, hNum - halfW);
  const cRight = Math.min(xMax + (xMax - xMin) * 0.08, hNum + halfW);
  const cMid = (cLeft + cRight) / 2;
  const evalY = (x: number) => kNum + aNum * (x - hNum) * (x - hNum);
  const y0 = evalY(cLeft), y2 = evalY(cRight), ym = evalY(cMid);
  const ctrlY = 2 * sy(ym) - (sy(y0) + sy(y2)) / 2;
  const curvePath = `M ${sx(cLeft).toFixed(2)} ${sy(y0).toFixed(2)} Q ${sx(cMid).toFixed(2)} ${ctrlY.toFixed(2)} ${sx(cRight).toFixed(2)} ${sy(y2).toFixed(2)}`;
  const areaPath = `${curvePath} L ${sx(cRight).toFixed(2)} ${sy(yEdge).toFixed(2)} L ${sx(cLeft).toFixed(2)} ${sy(yEdge).toFixed(2)} Z`;

  const toLocalSvg = (e: React.PointerEvent) => {
    const el = svgRef.current;
    if (!el) return null;
    const rect = el.getBoundingClientRect();
    const px = ((e.clientX - rect.left) / rect.width) * WIDTH;
    const py = ((e.clientY - rect.top) / rect.height) * HEIGHT;
    return { x: invX(px), y: invY(py), px, py };
  };

  const handlePointerMove = (e: React.PointerEvent<SVGSVGElement>) => {
    const pt = toLocalSvg(e);
    if (!pt) return;
    if (dragging) {
      setHoverPt(null);
      if (dragging === "vertex" && onDragVertex) {
        onDragVertex(snapHalf(pt.x, xStep), snapHalf(pt.y, yStep));
      } else if (dragging === "yint" && onDragYInt) {
        onDragYInt(snapHalf(pt.y, yStep));
      }
      return;
    }
    if (pt.px >= PLOT.left && pt.px <= PLOT.right && pt.py >= PLOT.top && pt.py <= PLOT.bottom) {
      const yCurve = evalY(pt.x);
      if (Number.isFinite(yCurve)) setHoverPt({ x: pt.x, y: yCurve });
    } else {
      setHoverPt(null);
    }
  };

  const startDrag = (kind: "vertex" | "yint") => (e: React.PointerEvent) => {
    e.stopPropagation();
    (e.currentTarget as Element).setPointerCapture?.(e.pointerId);
    frozenBounds.current = { xMin, xMax, yMin, yMax };
    setDragging(kind);
    setHoverPt(null);
  };

  const endDrag = () => {
    setDragging(null);
    frozenBounds.current = null;
  };

  const isVertexHL = highlight === "vertex" || highlight === "extremum";
  const isAxisHL = highlight === "axis";
  const isRootsHL = highlight === "xint";
  const isYIntHL = highlight === "yint";
  const isOpenHL = highlight === "opening";

  const clampedAxisX = Math.max(PLOT.left + 12, Math.min(PLOT.right - 12, axisX));
  const clampedAxisY = Math.max(PLOT.top + 14, Math.min(PLOT.bottom - 14, axisY));
  const vx = sx(hNum), vy = sy(kNum);
  const yIntPy = sy(cNum);

  // Zero-overlap smart label placement
  const placedBoxes: { cx: number; cy: number; w: number; h: number }[] = [];
  const placeBadge = (prefX: number, prefY: number, w: number, h: number, fallbacks: [number, number][] = []) => {
    const all: [number, number][] = [[prefX, prefY], ...fallbacks];
    for (const [cx0, cy0] of all) {
      const cx = Math.max(PLOT.left + w / 2 + 6, Math.min(PLOT.right - w / 2 - 6, cx0));
      const cy = Math.max(PLOT.top + h / 2 + 6, Math.min(PLOT.bottom - h / 2 - 26, cy0));
      const clash = placedBoxes.some(
        (b) => Math.abs(cx - b.cx) < (w + b.w) / 2 + 5 && Math.abs(cy - b.cy) < (h + b.h) / 2 + 4
      );
      if (!clash) {
        placedBoxes.push({ cx, cy, w, h });
        return { cx, cy };
      }
    }
    const cx = Math.max(PLOT.left + w / 2 + 6, Math.min(PLOT.right - w / 2 - 6, prefX));
    const cy = Math.max(PLOT.top + h / 2 + 6, Math.min(PLOT.bottom - h / 2 - 26, prefY));
    placedBoxes.push({ cx, cy, w, h });
    return { cx, cy };
  };

  // Reserve axis-of-symmetry pill at top
  const axisLabelText = `x = ${info.h.toText()}`;
  const axisLabelW = Math.max(66, axisLabelText.length * 7 + 16);
  const axisLabelPos = placeBadge(vx, PLOT.top + 16, axisLabelW, 20, [
    [vx + 56, PLOT.top + 16],
    [vx - 56, PLOT.top + 16],
  ]);

  // Reserve vertex badge cleanly below (a > 0) or above (a < 0)
  const vertexLabelText = `V(${info.h.toText()}, ${info.k.toText()})`;
  const vertexLabelW = Math.max(96, vertexLabelText.length * 7.2 + 20);
  const vDir = aNum > 0 ? 1 : -1;
  const vertexPos = placeBadge(vx, vy + vDir * 28, vertexLabelW, 22, [
    [vx, vy - vDir * 28],
    [vx + vertexLabelW * 0.65, vy + vDir * 20],
    [vx - vertexLabelW * 0.65, vy + vDir * 20],
  ]);

  // Place x-intercept root badges on the OPPOSITE side of x-axis from vertex so they NEVER crowd V(h,k)!
  const rootDir = aNum > 0 ? -1 : 1; // above x-axis if parabola opens up (vertex below)
  const rootBadges = roots.map((rx, i) => {
    const px = sx(rx);
    const lbl = `(${info.exactRealRoots[i]?.text ?? rx.toFixed(2)}, 0)`;
    const w = Math.max(58, lbl.length * 6.5 + 14);
    const sideShift = roots.length === 2 ? (i === 0 ? -16 : 16) : 0;
    const pos = placeBadge(px + sideShift, axisY + rootDir * 22, w, 20, [
      [px + sideShift * 2, axisY + rootDir * 22],
      [px + sideShift, axisY - rootDir * 24],
      [px, axisY + rootDir * 40],
    ]);
    return { rx, px, lbl, w, pos };
  });

  // Place y-intercept badge cleanly away from vertex and roots
  const yIntLabelText = `(0, ${cRat.toText()})`;
  const yIntW = Math.max(66, yIntLabelText.length * 6.8 + 16);
  const ySide = hNum >= 0 ? -1 : 1;
  const yIntPos = placeBadge(axisX + ySide * (yIntW / 2 + 14), yIntPy, yIntW, 20, [
    [axisX - ySide * (yIntW / 2 + 14), yIntPy],
    [axisX + ySide * (yIntW / 2 + 14), yIntPy - 24],
    [axisX + ySide * (yIntW / 2 + 14), yIntPy + 24],
  ]);

  return (
    <div ref={wrapRef} className="quad-svg-host">
      <svg
        ref={svgRef}
        viewBox={`0 0 ${WIDTH} ${HEIGHT}`}
        width="100%"
        height="100%"
        className="quad-svg"
        style={{ display: "block", width: "100%", height: "100%", touchAction: "none", userSelect: "none" }}
        onPointerMove={handlePointerMove}
        onPointerLeave={() => { setHoverPt(null); }}
        onPointerUp={endDrag}
        onPointerCancel={endDrag}
        role="img"
        aria-label={zh ? "互動二次函數拋物線圖像" : "Interactive quadratic parabola graph"}
      >
        <defs>
          <clipPath id={`${id}-clip`}>
            <rect x={PLOT.left} y={PLOT.top} width={plotW} height={plotH} rx="8" />
          </clipPath>
          <linearGradient id={`${id}-bg`} x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#0b1326" />
            <stop offset="55%" stopColor="#111d3a" />
            <stop offset="100%" stopColor="#152447" />
          </linearGradient>
          <linearGradient id={`${id}-sym`} x1="0" y1="0" x2="1" y2="0">
            <stop offset="0%" stopColor="#a855f7" stopOpacity="0" />
            <stop offset="50%" stopColor="#a855f7" stopOpacity={isAxisHL ? "0.26" : "0.14"} />
            <stop offset="100%" stopColor="#a855f7" stopOpacity="0" />
          </linearGradient>
          <linearGradient id={`${id}-area`} x1="0" y1={aNum > 0 ? "0" : "1"} x2="0" y2={aNum > 0 ? "1" : "0"}>
            <stop offset="0%" stopColor="#6366f1" stopOpacity="0.19" />
            <stop offset="100%" stopColor="#6366f1" stopOpacity="0.02" />
          </linearGradient>
          <filter id={`${id}-glow`} x="-40%" y="-40%" width="180%" height="180%">
            <feGaussianBlur stdDeviation="3.2" result="blur" />
            <feMerge><feMergeNode in="blur" /><feMergeNode in="SourceGraphic" /></feMerge>
          </filter>
        </defs>

        {/* Deep Indigo Blueprint Backdrop */}
        <rect width={WIDTH} height={HEIGHT} rx="10" fill={`url(#${id}-bg)`} />
        <rect x={PLOT.left} y={PLOT.top} width={plotW} height={plotH} rx="8" fill="rgba(15,23,42,0.34)" stroke="#243860" strokeWidth="1.2" />

        <g clipPath={`url(#${id}-clip)`}>
          {/* Blueprint Grid Lines */}
          {xTicks.map((t) => (
            <line
              key={`gx-${t}`}
              x1={sx(t)} x2={sx(t)} y1={PLOT.top} y2={PLOT.bottom}
              stroke={Math.abs(t) < 1e-12 ? COLORS.gridMajor : COLORS.grid}
              strokeWidth="1"
              strokeDasharray="3 3"
            />
          ))}
          {yTicks.map((t) => (
            <line
              key={`gy-${t}`}
              x1={PLOT.left} x2={PLOT.right} y1={sy(t)} y2={sy(t)}
              stroke={Math.abs(t) < 1e-12 ? COLORS.gridMajor : COLORS.grid}
              strokeWidth="1"
              strokeDasharray="3 3"
            />
          ))}

          {/* Shaded Axis of Symmetry Ribbon */}
          <rect x={vx - 16} y={PLOT.top} width="32" height={plotH} fill={`url(#${id}-sym)`} />

          {/* Coordinate Axes */}
          {axisX >= PLOT.left && axisX <= PLOT.right && (
            <line x1={axisX} x2={axisX} y1={PLOT.top} y2={PLOT.bottom} stroke={COLORS.axisLine} strokeWidth="1.7" />
          )}
          {axisY >= PLOT.top && axisY <= PLOT.bottom && (
            <line x1={PLOT.left} x2={PLOT.right} y1={axisY} y2={axisY} stroke={COLORS.axisLine} strokeWidth="1.7" />
          )}

          {/* Extremum horizontal reference line */}
          {highlight === "extremum" && (
            <line
              x1={PLOT.left} x2={PLOT.right} y1={vy} y2={vy}
              stroke={COLORS.vertex} strokeWidth="1.8" strokeDasharray="5 4" opacity="0.9"
            />
          )}

          {/* Axis of symmetry x = h */}
          <line
            x1={vx} x2={vx} y1={PLOT.top} y2={PLOT.bottom}
            stroke={COLORS.axis}
            strokeWidth={isAxisHL ? "2.6" : "1.8"}
            strokeDasharray="6 5"
            opacity={isAxisHL ? "1" : "0.82"}
          />

          {/* Soft Interior Parabola Shading + Radiant Curve */}
          <path d={areaPath} fill={`url(#${id}-area)`} />
          <path
            d={curvePath}
            fill="none"
            stroke="#4f46e5"
            strokeWidth={isOpenHL ? "7.5" : "6"}
            strokeLinecap="round"
            opacity="0.28"
          />
          <path
            d={curvePath}
            fill="none"
            stroke={COLORS.curve}
            strokeWidth={isOpenHL ? "4.2" : "3.3"}
            strokeLinecap="round"
            filter={`url(#${id}-glow)`}
          />

          {/* Opening direction indicator arrows */}
          {isOpenHL && (() => {
            const dx = Math.min((xMax - xMin) * 0.22, Math.abs(cRight - hNum) * 0.7);
            const xL = hNum - dx, xR = hNum + dx;
            const yArrow = evalY(xR);
            const dyDir = aNum > 0 ? -18 : 18;
            return [xL, xR].map((ax, idx) => (
              <g key={idx} transform={`translate(${sx(ax)}, ${sy(yArrow)})`}>
                <line x1="0" y1="0" x2="0" y2={dyDir} stroke="#a5b4fc" strokeWidth="2.8" />
                <path
                  d={aNum > 0 ? "M -6 -11 L 0 -20 L 6 -11" : "M -6 11 L 0 20 L 6 11"}
                  fill="none" stroke="#a5b4fc" strokeWidth="2.8" strokeLinecap="round" strokeLinejoin="round"
                />
              </g>
            ));
          })()}

          {/* Hover Crosshair & Live Curve Point */}
          {hoverPt && !dragging && (
            <g pointerEvents="none">
              <line x1={sx(hoverPt.x)} x2={sx(hoverPt.x)} y1={PLOT.top} y2={PLOT.bottom} stroke="#38bdf8" strokeWidth="1" strokeDasharray="3 3" opacity="0.6" />
              {hoverPt.y >= yMin && hoverPt.y <= yMax && (
                <>
                  <line x1={PLOT.left} x2={PLOT.right} y1={sy(hoverPt.y)} y2={sy(hoverPt.y)} stroke="#38bdf8" strokeWidth="1" strokeDasharray="3 3" opacity="0.45" />
                  <circle cx={sx(hoverPt.x)} cy={sy(hoverPt.y)} r="4.5" fill="#38bdf8" stroke="#0f172a" strokeWidth="2" />
                </>
              )}
            </g>
          )}

          {/* x-intercepts (Glowing Emerald Root Pins) */}
          {rootBadges.map(({ px, lbl, w, pos }, i) => (
            <g key={`root-${i}`}>
              <line x1={px} y1={axisY} x2={pos.cx} y2={pos.cy} stroke={COLORS.xint} strokeWidth="1" strokeDasharray="2 2" opacity="0.55" />
              <circle cx={px} cy={axisY} r={isRootsHL ? "12" : "9.5"} fill={COLORS.xint} opacity="0.24" />
              <circle cx={px} cy={axisY} r={isRootsHL ? "6.2" : "5.2"} fill={COLORS.xint} stroke="#0f172a" strokeWidth="2" />
              <g transform={`translate(${pos.cx}, ${pos.cy})`}>
                <rect x={-w / 2} y="-10" width={w} height="20" rx="6" fill="rgba(6, 78, 59, 0.9)" stroke="#34d399" strokeWidth="1.2" />
                <text x="0" y="3.5" textAnchor="middle" fill="#a7f3d0" fontSize="10.5" fontWeight="800">{lbl}</text>
              </g>
            </g>
          ))}

          {/* y-intercept draggable handle */}
          <g
            style={{ cursor: onDragYInt ? (dragging === "yint" ? "grabbing" : "ns-resize") : "default" }}
            onPointerDown={onDragYInt ? startDrag("yint") : undefined}
          >
            <line x1={axisX} y1={yIntPy} x2={yIntPos.cx} y2={yIntPos.cy} stroke={COLORS.yint} strokeWidth="1" strokeDasharray="2 2" opacity="0.55" />
            <circle cx={axisX} cy={yIntPy} r={isYIntHL || dragging === "yint" ? "14" : "10.5"} fill={COLORS.yint} opacity="0.24" />
            <circle cx={axisX} cy={yIntPy} r={isYIntHL || dragging === "yint" ? "7" : "5.8"} fill={COLORS.yint} stroke="#0f172a" strokeWidth="2" />
            <g transform={`translate(${yIntPos.cx}, ${yIntPos.cy})`}>
              <rect x={-yIntW / 2} y="-10" width={yIntW} height="20" rx="6" fill="rgba(12, 74, 110, 0.92)" stroke="#38bdf8" strokeWidth="1.2" />
              <text x="0" y="3.5" textAnchor="middle" fill="#bae6fd" fontSize="10.5" fontWeight="800">{yIntLabelText}</text>
            </g>
          </g>

          {/* Vertex draggable handle */}
          <g
            style={{ cursor: onDragVertex ? (dragging === "vertex" ? "grabbing" : "grab") : "default" }}
            onPointerDown={onDragVertex ? startDrag("vertex") : undefined}
          >
            <line x1={vx} y1={vy} x2={vertexPos.cx} y2={vertexPos.cy} stroke={COLORS.vertex} strokeWidth="1.2" strokeDasharray="2 2" opacity="0.65" />
            <circle cx={vx} cy={vy} r={isVertexHL || dragging === "vertex" ? "18" : "14"} fill={COLORS.vertex} opacity="0.22" />
            <circle cx={vx} cy={vy} r={isVertexHL || dragging === "vertex" ? "11.5" : "9.5"} fill="none" stroke={COLORS.vertex} strokeWidth="1.4" strokeDasharray="3 2" opacity="0.85" />
            <circle cx={vx} cy={vy} r={isVertexHL || dragging === "vertex" ? "7.5" : "6.5"} fill={COLORS.vertex} stroke="#ffffff" strokeWidth="2.2" />
            <g transform={`translate(${vertexPos.cx}, ${vertexPos.cy})`}>
              <rect x={-vertexLabelW / 2} y="-11" width={vertexLabelW} height="22" rx="7" fill="rgba(124, 45, 18, 0.94)" stroke="#fb923c" strokeWidth="1.4" />
              <text x="0" y="3.5" textAnchor="middle" fill="#ffedd5" fontSize="11" fontWeight="800">{vertexLabelText}</text>
            </g>
          </g>

          {/* Axis label pill */}
          <g transform={`translate(${axisLabelPos.cx}, ${axisLabelPos.cy})`}>
            <rect x={-axisLabelW / 2} y="-10" width={axisLabelW} height="20" rx="6" fill="rgba(76, 29, 149, 0.9)" stroke="#c084fc" strokeWidth="1.2" />
            <text x="0" y="3.5" textAnchor="middle" fill="#f3e8ff" fontSize="10.5" fontWeight="800">{axisLabelText}</text>
          </g>
        </g>

        {/* Axis Tick Numbers */}
        {xTicks.filter((t) => Math.abs(t) > 1e-12).map((t) => (
          <text
            key={`tx-${t}`}
            x={sx(t)}
            y={PLOT.bottom + 14}
            textAnchor="middle"
            fill={COLORS.tick}
            fontSize="10"
            fontWeight="600"
          >
            {fmtTick(t, xStep)}
          </text>
        ))}
        {yTicks.filter((t) => Math.abs(t) > 1e-12).map((t) => (
          <text
            key={`ty-${t}`}
            x={PLOT.left - 7}
            y={sy(t) + 3.5}
            textAnchor="end"
            fill={COLORS.tick}
            fontSize="10"
            fontWeight="600"
          >
            {fmtTick(t, yStep)}
          </text>
        ))}

        {/* Axis names x, y */}
        <text x={PLOT.right - 7} y={clampedAxisY - 7} textAnchor="end" fill="#e2e8f0" fontSize="12" fontWeight="800" fontStyle="italic">x</text>
        <text x={clampedAxisX + 9} y={PLOT.top + 15} textAnchor="start" fill="#e2e8f0" fontSize="12" fontWeight="800" fontStyle="italic">y</text>

        {/* Live hover coordinate pill top-left */}
        {hoverPt && !dragging && (
          <g transform={`translate(${PLOT.left + 8}, ${PLOT.top + 8})`} pointerEvents="none">
            <rect width="124" height="21" rx="6" fill="rgba(15, 23, 42, 0.86)" stroke="#38bdf8" strokeWidth="1" />
            <text x="62" y="14" textAnchor="middle" fill="#e0f2fe" fontSize="10.5" fontWeight="700">
              ({fmtCoord(hoverPt.x)}, {fmtCoord(hoverPt.y)})
            </text>
          </g>
        )}

        {/* Drag hint pill bottom-left inside canvas */}
        <g transform={`translate(${PLOT.left + 8}, ${PLOT.bottom - 24})`}>
          <rect x="0" y="0" width={zh ? "198" : "214"} height="20" rx="6" fill="rgba(15, 23, 42, 0.82)" stroke="#334155" />
          <text x="9" y="13.5" fill="#cbd5e1" fontSize="10" fontWeight="650">
            {zh ? "✋ 可直接拖動頂點 V 或 y 截距點" : "✋ Drag Vertex V or y-intercept directly"}
          </text>
        </g>
      </svg>
    </div>
  );
}
