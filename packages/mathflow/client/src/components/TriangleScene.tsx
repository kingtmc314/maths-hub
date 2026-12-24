import React, { useEffect, useRef, useState, type CSSProperties } from "react";
import {
  MATH_SCALE,
  add,
  computeTriangleGeometry,
  distance,
  dot,
  fmt,
  fmtFixed,
  initialVertices,
  isValidTriangle,
  length,
  midpoint,
  scale,
  subtract,
  type Lang,
  type Point,
  type TriangleVertices,
  type VertexName,
} from "@/lib/mathGeometry";

export { initialVertices, type TriangleVertices };

type TriangleSceneProps = {
  step: number;
  mode?: "centers" | "nine" | "midline";
  lang?: Lang;
  compact?: boolean;
  vertices: TriangleVertices;
  onVerticesChange: (vertices: TriangleVertices) => void;
  selectedVertex?: VertexName | null;
  onInteractionStart?: () => void;
  onCollinearAttempt?: () => void;
};

type Frame = { x: number; y: number; width: number; height: number };
type Drag = { name: VertexName; pointerId: number; offset: Point; frame: Frame };

const colors = {
  paper: "#fdfcf8",
  ink: "#0f172a",
  muted: "#64748b",
  centroid: "#2563eb",
  incenter: "#059669",
  circumcenter: "#d97706",
  orthocenter: "#e11d48",
  nineCircle: "#7c3aed",
  euler: "#334155",
};

function fitFrame(
  points: Point[],
  compact: boolean,
  screenWidth: number,
  topInsetPixels = 0,
  bottomInsetPixels = 0,
  paddingPixels = 44,
  minimumWidth?: number
): Frame {
  const baseWidth = compact ? 600 : 760;
  const ratio = baseWidth / (compact ? 470 : 480);
  const xs = points.map(p => p.x);
  const ys = points.map(p => p.y);
  const minX = Math.min(...xs);
  const maxX = Math.max(...xs);
  const minY = Math.min(...ys);
  const maxY = Math.max(...ys);
  const px = Math.min(0.22, paddingPixels / screenWidth);
  const py = Math.min(0.22, paddingPixels / (screenWidth / ratio));
  const topInset = Math.min(0.25, topInsetPixels / (screenWidth / ratio));
  const bottomInset = Math.min(0.25, bottomInsetPixels / (screenWidth / ratio));
  const width = Math.max(
    minimumWidth ?? baseWidth,
    (maxX - minX) / (1 - 2 * px),
    ((maxY - minY) * ratio) / (1 - 2 * py - topInset - bottomInset)
  );
  const height = width / ratio;
  return {
    x: minX + (maxX - minX) / 2 - width / 2,
    y: minY + (maxY - minY) / 2 - height / 2 + (height * (bottomInset - topInset)) / 2,
    width,
    height,
  };
}

function DrawLine({
  from,
  to,
  color,
  active,
  unit,
  width = 1.9,
  opacity = 0.88,
  dashed = false,
}: {
  from: Point;
  to: Point;
  color: string;
  active: boolean;
  unit: number;
  width?: number;
  opacity?: number;
  dashed?: boolean;
}) {
  if (dashed) {
    return (
      <line
        x1={from.x}
        y1={from.y}
        x2={to.x}
        y2={to.y}
        fill="none"
        stroke={color}
        strokeWidth={width * unit}
        strokeOpacity={opacity}
        strokeDasharray={`${5 * unit} ${5 * unit}`}
      />
    );
  }
  return (
    <line
      x1={from.x}
      y1={from.y}
      x2={to.x}
      y2={to.y}
      pathLength={1}
      fill="none"
      stroke={color}
      strokeWidth={width * unit}
      strokeOpacity={opacity}
      strokeLinecap="round"
      strokeDasharray="1 1"
      className="triangle-draw-line"
      style={{ strokeDashoffset: active ? 0 : 1 }}
    />
  );
}

function DrawCircle({
  center,
  radius,
  color,
  active,
  unit,
}: {
  center: Point;
  radius: number;
  color: string;
  active: boolean;
  unit: number;
}) {
  return (
    <circle
      cx={center.x}
      cy={center.y}
      r={radius}
      pathLength={1}
      fill="none"
      stroke={color}
      strokeWidth={2.2 * unit}
      strokeOpacity={0.85}
      strokeDasharray="1 1"
      className="triangle-draw-circle"
      style={{ strokeDashoffset: active ? 0 : 1 }}
    />
  );
}

function textStyle(unit: number, size = 18): CSSProperties {
  return {
    fontFamily: 'Georgia, "Times New Roman", serif',
    fontSize: size * unit,
    fontStyle: "italic",
    fontWeight: 700,
    paintOrder: "stroke",
    stroke: colors.paper,
    strokeWidth: 4.5 * unit,
    strokeLinejoin: "round",
  };
}

function captionStyle(unit: number, size = 12.5): CSSProperties {
  return {
    fontFamily: '"DM Sans", "Noto Sans TC", system-ui, sans-serif',
    fontWeight: 700,
    fontSize: size * unit,
    paintOrder: "stroke",
    stroke: colors.paper,
    strokeWidth: 4.5 * unit,
    strokeLinejoin: "round",
  };
}

type NineLabel = { key: string; symbol: string; subscript: string; point: Point; color: string };
type LabelBox = { x1: number; y1: number; x2: number; y2: number };

function layoutNineLabels(
  labels: NineLabel[],
  vertices: Point[],
  centers: Point[],
  frame: Frame,
  unit: number
) {
  const boxes: LabelBox[] = vertices.map((point, index) => ({
    x1: point.x - 11 * unit,
    x2: point.x + 11 * unit,
    y1: point.y + (index === 0 ? -29 : 9) * unit,
    y2: point.y + (index === 0 ? -11 : 26) * unit,
  }));
  boxes.push({
    x1: frame.x + 4 * unit,
    x2: frame.x + 280 * unit,
    y1: frame.y + 3 * unit,
    y2: frame.y + 34 * unit,
  });
  const candidates: [number, number][] = [
    [0, -19], [18, -10], [-18, -10], [0, 22], [18, 20], [-18, 20],
    [0, -34], [34, -10], [-34, -10], [0, 37], [32, 24], [-32, 24],
    [24, -30], [-24, -30], [38, 10], [-38, 10], [23, 37], [-23, 37],
  ];
  const pointsToAvoid = [...vertices, ...centers, ...labels.map(label => label.point)];
  return labels.map(label => {
    let best = { x: label.point.x, y: label.point.y, box: boxes[0], distance: 0 };
    let bestScore = Infinity;
    candidates.forEach(([dx, dy], index) => {
      const x = label.point.x + dx * unit;
      const y = label.point.y + dy * unit;
      const box = { x1: x - 11 * unit, x2: x + 11 * unit, y1: y - 12 * unit, y2: y + 4 * unit };
      let score = index * 0.5;
      for (const other of boxes) {
        const overlapX = Math.max(0, Math.min(box.x2, other.x2) - Math.max(box.x1, other.x1));
        const overlapY = Math.max(0, Math.min(box.y2, other.y2) - Math.max(box.y1, other.y1));
        score += ((overlapX * overlapY) / (unit * unit)) * 8;
      }
      for (const point of pointsToAvoid) {
        const closest = {
          x: Math.max(box.x1, Math.min(point.x, box.x2)),
          y: Math.max(box.y1, Math.min(point.y, box.y2)),
        };
        const gap = distance(point, closest) / unit;
        if (gap < 7) score += (7 - gap) * 12;
      }
      const margin = 4 * unit;
      score +=
        ((Math.max(0, frame.x + margin - box.x1) +
          Math.max(0, box.x2 - frame.x - frame.width + margin) +
          Math.max(0, frame.y + margin - box.y1) +
          Math.max(0, box.y2 - frame.y - frame.height + margin)) /
          unit) *
        30;
      if (score < bestScore) {
        bestScore = score;
        best = { x, y, box, distance: Math.hypot(dx, dy) };
      }
    });
    boxes.push(best.box);
    return { ...label, ...best };
  });
}

type MidlineLabel = { name: "A" | "B" | "C" | "D" | "E"; point: Point };

function segmentMeetsBox(a: Point, b: Point, box: LabelBox): boolean {
  let first = 0;
  let last = 1;
  for (const [start, delta, low, high] of [
    [a.x, b.x - a.x, box.x1, box.x2],
    [a.y, b.y - a.y, box.y1, box.y2],
  ]) {
    if (Math.abs(delta) < 1e-12) {
      if (start < low || start > high) return false;
      continue;
    }
    const t1 = (low - start) / delta;
    const t2 = (high - start) / delta;
    first = Math.max(first, Math.min(t1, t2));
    last = Math.min(last, Math.max(t1, t2));
    if (first > last) return false;
  }
  return true;
}

function midlineTickPositions(a: Point, b: Point, c: Point, unit: number) {
  const fractions = [0.18, 0.22, 0.26, 0.3, 0.34];
  const at = (end: Point, t: number) => add(a, scale(subtract(end, a), t));
  let best = { ab: 0.26, ac: 0.26, points: [at(b, 0.26), at(b, 0.76), at(c, 0.26), at(c, 0.76)] };
  let bestScore = Infinity;
  for (const ab of fractions) {
    for (const ac of fractions) {
      const points = [at(b, ab), at(b, ab + 0.5), at(c, ac), at(c, ac + 0.5)];
      let score = (Math.abs(ab - 0.25) + Math.abs(ac - 0.25)) * 15;
      for (const p of points.slice(0, 2)) {
        for (const q of points.slice(2)) {
          score += Math.max(0, 22 - distance(p, q) / unit) ** 2;
        }
      }
      for (const p of points) {
        for (const q of [a, b, c, midpoint(a, b), midpoint(a, c)]) {
          score += Math.max(0, 12 - distance(p, q) / unit) ** 2;
        }
      }
      if (score < bestScore) {
        bestScore = score;
        best = { ab, ac, points };
      }
    }
  }
  return best;
}

function midlineArrowPositions(
  d: Point,
  e: Point,
  b: Point,
  c: Point,
  avoid: Point[],
  unit: number
) {
  const fractions = [0.32, 0.41, 0.5, 0.59, 0.68];
  const at = (p: Point, q: Point, t: number) => add(p, scale(subtract(q, p), t));
  let best = [midpoint(d, e), midpoint(b, c)];
  let bestScore = Infinity;
  for (const x of fractions) {
    for (const y of fractions) {
      const points = [at(d, e, x), at(b, c, y)];
      let score = (Math.abs(x - 0.5) + Math.abs(y - 0.5)) * 15;
      score += Math.max(0, 22 - distance(points[0], points[1]) / unit) ** 2;
      for (const p of points) {
        for (const q of avoid) score += Math.max(0, 15 - distance(p, q) / unit) ** 2;
      }
      if (score < bestScore) {
        bestScore = score;
        best = points;
      }
    }
  }
  return best;
}

function layoutMidlineLabels(
  labels: MidlineLabel[],
  edges: [Point, Point][],
  markers: Point[],
  frame: Frame,
  unit: number,
  hasFooter: boolean
) {
  const boxes: LabelBox[] = [];
  const center = add(
    labels[0].point,
    scale(add(subtract(labels[1].point, labels[0].point), subtract(labels[2].point, labels[0].point)), 1 / 3)
  );
  return labels.map(label => {
    let best = { x: label.point.x, y: label.point.y, box: { x1: 0, x2: 0, y1: 0, y2: 0 }, distance: 0 };
    let bestScore = Infinity;
    for (const radius of [20, 29, 40, 53, 69, 88, 110, 136]) {
      for (let i = 0; i < 16; i++) {
        const angle = (i * Math.PI) / 8;
        const x = Math.max(
          frame.x + 12 * unit,
          Math.min(frame.x + frame.width - 12 * unit, label.point.x + Math.cos(angle) * radius * unit)
        );
        const maxY = frame.y + frame.height - (hasFooter ? 39 : 6) * unit;
        const y = Math.max(
          frame.y + 16 * unit,
          Math.min(maxY, label.point.y + (Math.sin(angle) * radius + 5) * unit)
        );
        const box = { x1: x - 10 * unit, x2: x + 10 * unit, y1: y - 15 * unit, y2: y + 4 * unit };
        let score = (distance(label.point, { x, y: y - 5 * unit }) / unit) * 0.32;
        if (dot(subtract({ x, y: y - 5 * unit }, label.point), subtract(label.point, center)) < 0) {
          score += 8;
        }
        for (const other of boxes) {
          const overlapX = Math.max(0, Math.min(box.x2, other.x2) - Math.max(box.x1, other.x1) + 4 * unit) / unit;
          const overlapY = Math.max(0, Math.min(box.y2, other.y2) - Math.max(box.y1, other.y1) + 4 * unit) / unit;
          score += overlapX * overlapY * 40;
        }
        for (const point of markers) {
          const closest = {
            x: Math.max(box.x1, Math.min(point.x, box.x2)),
            y: Math.max(box.y1, Math.min(point.y, box.y2)),
          };
          score += Math.max(0, 9 - distance(point, closest) / unit) ** 2 * 12;
        }
        for (const [p, q] of edges) if (segmentMeetsBox(p, q, box)) score += 180;
        if (score < bestScore) {
          bestScore = score;
          best = { x, y, box, distance: distance(label.point, { x, y: y - 5 * unit }) / unit };
        }
      }
    }
    boxes.push(best.box);
    return { ...label, ...best };
  });
}

function MidlineTicks({
  start,
  end,
  fraction,
  double,
  unit,
  color,
}: {
  start: Point;
  end: Point;
  fraction: number;
  double: boolean;
  unit: number;
  color: string;
}) {
  const side = subtract(end, start);
  const sideLength = length(side);
  const along = scale(side, 1 / sideLength);
  const normal = { x: -along.y, y: along.x };
  const half = Math.min(6 * unit, sideLength * 0.12);
  const spacing = Math.min(3 * unit, sideLength * 0.04);
  return (
    <g data-midline-equality={double ? "AE=EC" : "AD=DB"}>
      {[fraction, fraction + 0.5].map((t, index) => {
        const center = add(start, scale(side, t));
        return (
          <g key={index}>
            {(double ? [-spacing / 2, spacing / 2] : [0]).map((offset, mark) => {
              const p = add(center, scale(along, offset));
              const from = add(p, scale(normal, -half));
              const to = add(p, scale(normal, half));
              return (
                <g key={mark}>
                  <line
                    x1={from.x}
                    y1={from.y}
                    x2={to.x}
                    y2={to.y}
                    stroke={colors.paper}
                    strokeWidth={4.5 * unit}
                    strokeLinecap="round"
                  />
                  <line
                    x1={from.x}
                    y1={from.y}
                    x2={to.x}
                    y2={to.y}
                    stroke={color}
                    strokeWidth={2.2 * unit}
                    strokeLinecap="round"
                  />
                </g>
              );
            })}
          </g>
        );
      })}
    </g>
  );
}

function MidlineArrow({
  point,
  direction,
  size,
  unit,
}: {
  point: Point;
  direction: Point;
  size: number;
  unit: number;
}) {
  const normal = { x: -direction.y, y: direction.x };
  const tip = add(point, scale(direction, size / 2));
  const tail = add(point, scale(direction, -size / 2));
  const left = add(tail, scale(normal, size * 0.55));
  const right = add(tail, scale(normal, -size * 0.55));
  const path = `${left.x},${left.y} ${tip.x},${tip.y} ${right.x},${right.y}`;
  return (
    <g>
      <polyline
        points={path}
        fill="none"
        stroke={colors.paper}
        strokeWidth={4.5 * unit}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <polyline
        points={path}
        fill="none"
        stroke={colors.incenter}
        strokeWidth={2.2 * unit}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </g>
  );
}

function Center({
  point,
  label,
  color,
  unit,
  active = false,
  dx = 12,
  dy = -10,
  anchor = "start",
}: {
  point: Point;
  label: string;
  color: string;
  unit: number;
  active?: boolean;
  dx?: number;
  dy?: number;
  anchor?: "start" | "end" | "middle";
}) {
  return (
    <g>
      <circle cx={point.x} cy={point.y} r={10 * unit} fill={color} fillOpacity={0.14} />
      <circle
        data-center={active ? label : undefined}
        cx={point.x}
        cy={point.y}
        r={4.8 * unit}
        fill={color}
        stroke={colors.paper}
        strokeWidth={2 * unit}
      />
      <text
        x={point.x + dx * unit}
        y={point.y + dy * unit}
        textAnchor={anchor}
        fill={color}
        style={textStyle(unit)}
      >
        {label}
      </text>
    </g>
  );
}

function RightAngle({
  foot,
  sideStart,
  sideEnd,
  toward,
  color,
  unit,
  size = 9,
}: {
  foot: Point;
  sideStart: Point;
  sideEnd: Point;
  toward: Point;
  color: string;
  unit: number;
  size?: number;
}) {
  const side = subtract(sideEnd, sideStart);
  const sideLength = length(side);
  if (!sideLength) return null;
  let along = scale(side, 1 / sideLength);
  if (dot(along, subtract(midpoint(sideStart, sideEnd), foot)) < 0) along = scale(along, -1);
  let normal = { x: -along.y, y: along.x };
  if (dot(normal, subtract(toward, foot)) < 0) normal = scale(normal, -1);
  const first = add(foot, scale(along, size * unit));
  const corner = add(first, scale(normal, size * unit));
  const last = add(foot, scale(normal, size * unit));
  return (
    <polyline
      points={`${first.x},${first.y} ${corner.x},${corner.y} ${last.x},${last.y}`}
      fill="none"
      stroke={color}
      strokeWidth={1.6 * unit}
      strokeOpacity={0.9}
      strokeLinejoin="round"
    />
  );
}

export default function TriangleScene({
  step,
  mode = "centers",
  lang = "zh",
  compact = false,
  vertices,
  onVerticesChange,
  selectedVertex = null,
  onInteractionStart,
  onCollinearAttempt,
}: TriangleSceneProps) {
  const current = Number.isFinite(step)
    ? Math.max(0, Math.min(mode === "centers" ? 4 : 3, Math.floor(step)))
    : 0;
  const is = (n: number) => current === n;
  const valid = isValidTriangle(vertices, mode);
  const safeVertices = valid ? vertices : initialVertices;
  const latest = useRef(safeVertices);
  latest.current = safeVertices;
  const svgRef = useRef<SVGSVGElement>(null);
  const dragRef = useRef<Drag | null>(null);
  const [dragging, setDragging] = useState(false);
  const [screenSize, setScreenSize] = useState({
    width: compact ? 360 : 760,
    height: compact ? 282 : 480,
  });

  const geometry = computeTriangleGeometry(safeVertices);
  const {
    A,
    B,
    C,
    points,
    sides,
    G,
    I,
    O,
    H,
    N,
    feet,
    mids,
    orthomids,
    bisectors,
    inFoot,
    inradius,
    circumradius,
    nineRadius,
    coincident,
    eulerStart,
    eulerEnd,
    altitudes,
    midD: D,
    midE: E,
    lenDE,
    lenBC,
    eulerRatio,
  } = geometry;

  useEffect(() => {
    const svg = svgRef.current;
    if (!svg) return;
    const update = () => {
      const { width, height } = svg.getBoundingClientRect();
      if (width > 0 && height > 0) {
        setScreenSize(prev =>
          prev.width === width && prev.height === height ? prev : { width, height }
        );
      }
    };
    update();
    if (typeof ResizeObserver === "undefined") {
      window.addEventListener("resize", update);
      return () => window.removeEventListener("resize", update);
    }
    const observer = new ResizeObserver(update);
    observer.observe(svg);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    const svg = svgRef.current;
    if (!svg) return;
    const preventHandleScroll = (event: TouchEvent) => {
      if (event.target instanceof Element && event.target.closest(".triangle-hit")) {
        event.preventDefault();
      }
    };
    svg.addEventListener("touchstart", preventHandleScroll, { passive: false });
    svg.addEventListener("touchmove", preventHandleScroll, { passive: false });
    return () => {
      svg.removeEventListener("touchstart", preventHandleScroll);
      svg.removeEventListener("touchmove", preventHandleScroll);
    };
  }, []);

  const visiblePoints = [...points];
  if (mode === "nine") {
    visiblePoints.push(...mids);
    if (current >= 1) visiblePoints.push(...feet, ...altitudes.flat());
    if (current >= 2) visiblePoints.push(H, ...orthomids);
    if (current >= 3) {
      visiblePoints.push(
        O,
        N,
        { x: N.x - nineRadius, y: N.y - nineRadius },
        { x: N.x + nineRadius, y: N.y + nineRadius }
      );
    }
  } else if (mode === "centers") {
    if (is(1)) visiblePoints.push(I, inFoot);
    if (is(2)) {
      visiblePoints.push(
        O,
        { x: O.x - circumradius, y: O.y - circumradius },
        { x: O.x + circumradius, y: O.y + circumradius }
      );
    }
    if (is(3)) visiblePoints.push(H, ...feet, ...altitudes.flat());
    if (is(4)) visiblePoints.push(G, I, O, H, eulerStart, eulerEnd);
  }

  const ratio = compact ? 600 / 470 : 760 / 480;
  const drawingWidth = Math.max(1, Math.min(screenSize.width, screenSize.height * ratio));
  const frame =
    dragRef.current?.frame ??
    fitFrame(
      visiblePoints,
      compact,
      drawingWidth,
      mode === "nine" ? 30 : 0,
      mode === "nine" && current >= 3 ? 28 : mode === "midline" ? 38 : 18,
      mode === "midline" ? 56 : 44,
      mode === "midline" ? 0 : undefined
    );
  const unit = frame.width / drawingWidth;
  const groupStyle = (n: number): CSSProperties => ({
    opacity: is(n) ? 1 : 0,
    pointerEvents: "none",
  });

  const nineLabels: NineLabel[] =
    mode === "nine"
      ? [
          { symbol: "M", points: mids, color: colors.centroid, visible: true },
          { symbol: "D", points: feet, color: colors.incenter, visible: current >= 1 },
          { symbol: "X", points: orthomids, color: colors.circumcenter, visible: current >= 2 },
        ]
          .filter(group => group.visible)
          .flatMap(group =>
            group.points.map((point, index) => ({
              key: `${group.symbol}_${["A", "B", "C"][index]}`,
              symbol: group.symbol,
              subscript: ["A", "B", "C"][index],
              point,
              color: group.color,
            }))
          )
      : [];

  const placedNineLabels =
    mode === "nine"
      ? layoutNineLabels(
          nineLabels,
          points,
          current >= 3 ? [O, N, H] : current >= 2 ? [H] : [],
          frame,
          unit
        )
      : [];

  const ticks = mode === "midline" && current >= 1 ? midlineTickPositions(A, B, C, unit) : null;
  const arrows =
    mode === "midline" && current >= 2 && ticks
      ? midlineArrowPositions(D, E, B, C, [...points, D, E, ...ticks.points], unit)
      : null;
  const midlineLabels: MidlineLabel[] = [
    { name: "A", point: A },
    { name: "B", point: B },
    { name: "C", point: C },
  ];
  if (current >= 1) midlineLabels.push({ name: "D", point: D }, { name: "E", point: E });
  const midlineEdges: [Point, Point][] = [
    [A, B],
    [B, C],
    [C, A],
  ];
  if (current >= 2) midlineEdges.push([D, E]);
  const placedMidlineLabels =
    mode === "midline"
      ? layoutMidlineLabels(
          midlineLabels,
          midlineEdges,
          [...midlineLabels.map(l => l.point), ...(ticks?.points ?? []), ...(arrows ?? [])],
          frame,
          unit,
          current >= 3
        )
      : [];

  function svgPoint(clientX: number, clientY: number): Point | null {
    const svg = svgRef.current;
    const matrix = svg?.getScreenCTM();
    if (!svg || !matrix) return null;
    try {
      const p = svg.createSVGPoint();
      p.x = clientX;
      p.y = clientY;
      const result = p.matrixTransform(matrix.inverse());
      return Number.isFinite(result.x) && Number.isFinite(result.y)
        ? { x: result.x, y: result.y }
        : null;
    } catch {
      return null;
    }
  }

  function moveVertex(name: VertexName, point: Point) {
    const next = { ...latest.current, [name]: point };
    if (!isValidTriangle(next, mode)) {
      onCollinearAttempt?.();
      return;
    }
    latest.current = next;
    onVerticesChange(next);
  }

  function startDrag(event: React.PointerEvent<SVGGElement>, name: VertexName) {
    if (dragRef.current || (event.pointerType === "mouse" && event.button !== 0)) return;
    const point = svgPoint(event.clientX, event.clientY);
    if (!point) return;
    try {
      event.currentTarget.setPointerCapture(event.pointerId);
    } catch {
      return;
    }
    event.preventDefault();
    event.currentTarget.focus({ preventScroll: true });
    const names: VertexName[] = ["A", "B", "C"];
    const target =
      selectedVertex ??
      names.reduce(
        (nearest, candidate) =>
          distance(point, latest.current[candidate]) < distance(point, latest.current[nearest])
            ? candidate
            : nearest,
        name
      );
    onInteractionStart?.();
    dragRef.current = {
      name: target,
      pointerId: event.pointerId,
      offset: subtract(latest.current[target], point),
      frame,
    };
    setDragging(true);
  }

  function dragMove(event: React.PointerEvent<SVGGElement>) {
    const drag = dragRef.current;
    if (!drag || drag.pointerId !== event.pointerId) return;
    const point = svgPoint(event.clientX, event.clientY);
    if (point) moveVertex(drag.name, add(point, drag.offset));
  }

  function endDrag(event: React.PointerEvent<SVGGElement>) {
    if (!dragRef.current || dragRef.current.pointerId !== event.pointerId) return;
    dragRef.current = null;
    setDragging(false);
    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId);
    }
  }

  function moveWithKeyboard(event: React.KeyboardEvent<SVGGElement>, name: VertexName) {
    const deltas: Record<string, Point> = {
      ArrowLeft: { x: -4, y: 0 },
      ArrowRight: { x: 4, y: 0 },
      ArrowUp: { x: 0, y: -4 },
      ArrowDown: { x: 0, y: 4 },
    };
    const delta = deltas[event.key];
    if (!delta || dragRef.current) return;
    event.preventDefault();
    onInteractionStart?.();
    moveVertex(name, add(latest.current[name], scale(delta, event.shiftKey ? 5 : 1)));
  }

  const ariaTitle =
    mode === "nine"
      ? lang === "zh"
        ? "九點圓動態幾何圖"
        : "Nine-Point Circle Interactive Geometry"
      : mode === "midline"
        ? lang === "zh"
          ? "三角形中位線動態幾何圖"
          : "Triangle Midsegment Interactive Geometry"
        : lang === "zh"
          ? "三角形四心與歐拉線動態幾何圖"
          : "Four Triangle Centers and Euler Line";

  return (
    <svg
      ref={svgRef}
      className="triangle-scene"
      data-dragging={dragging ? "true" : "false"}
      viewBox={`${frame.x} ${frame.y} ${frame.width} ${frame.height}`}
      width="100%"
      height="100%"
      preserveAspectRatio="xMidYMid meet"
      role="group"
      aria-label={ariaTitle}
      xmlns="http://www.w3.org/2000/svg"
      style={{ display: "block", width: "100%", height: "100%", overflow: "visible" }}
    >
      <style>{`
        .triangle-scene .triangle-layer { transition: opacity 420ms ease; }
        .triangle-scene .triangle-draw-line { transition: stroke-dashoffset 680ms cubic-bezier(.22,1,.36,1); }
        .triangle-scene .triangle-draw-circle { transition: stroke-dashoffset 900ms cubic-bezier(.22,1,.36,1); }
        @keyframes triangle-nine-fade { from { opacity: 0; } to { opacity: 1; } }
        .triangle-scene .triangle-nine-enter { animation: triangle-nine-fade 420ms ease both; }
        .triangle-scene[data-dragging="true"] * { transition: none !important; }
        .triangle-scene .triangle-handle { cursor: grab; outline: none; }
        .triangle-scene .triangle-handle:active { cursor: grabbing; }
        .triangle-scene .triangle-focus { opacity: 0; }
        .triangle-scene .triangle-handle:focus-visible .triangle-focus { opacity: 1; }
        @media (prefers-reduced-motion: reduce) {
          .triangle-scene * { transition-duration: 0.01ms !important; animation-duration: 0.01ms !important; }
        }
      `}</style>

      {/* Main Triangle */}
      <polygon
        points={`${A.x},${A.y} ${B.x},${B.y} ${C.x},${C.y}`}
        fill="#2563eb"
        fillOpacity={0.04}
        stroke={colors.ink}
        strokeWidth={2.2 * unit}
        strokeOpacity={0.88}
        strokeLinejoin="round"
        pointerEvents="none"
      />

      {/* Midline Mode */}
      {mode === "midline" && (
        <g aria-hidden="true" pointerEvents="none">
          {current >= 3 && (
            <g className="triangle-nine-enter">
              <polygon
                points={`${A.x},${A.y} ${B.x},${B.y} ${C.x},${C.y}`}
                fill={colors.centroid}
                fillOpacity={0.1}
              />
              <polygon
                points={`${A.x},${A.y} ${D.x},${D.y} ${E.x},${E.y}`}
                fill={colors.circumcenter}
                fillOpacity={0.28}
              />
            </g>
          )}
          {ticks && (
            <g className="triangle-nine-enter">
              <MidlineTicks
                start={A}
                end={B}
                fraction={ticks.ab}
                double={false}
                color={colors.centroid}
                unit={unit}
              />
              <MidlineTicks
                start={A}
                end={C}
                fraction={ticks.ac}
                double
                color={colors.circumcenter}
                unit={unit}
              />
            </g>
          )}
          {arrows && (
            <g className="triangle-nine-enter">
              <line
                data-midline="true"
                x1={D.x}
                y1={D.y}
                x2={E.x}
                y2={E.y}
                stroke={colors.incenter}
                strokeWidth={2.8 * unit}
                strokeLinecap="round"
              />
              <MidlineArrow
                point={arrows[0]}
                direction={scale(subtract(C, B), 1 / distance(B, C))}
                size={Math.min(8.5 * unit, distance(D, E) * 0.18)}
                unit={unit}
              />
              <MidlineArrow
                point={arrows[1]}
                direction={scale(subtract(C, B), 1 / distance(B, C))}
                size={Math.min(8.5 * unit, distance(D, E) * 0.18)}
                unit={unit}
              />
            </g>
          )}
        </g>
      )}

      {/* Four Centers & Euler Line Mode */}
      {mode === "centers" && (
        <>
          <g className="triangle-layer" style={groupStyle(0)} aria-hidden="true">
            {points.map((vertex, index) => (
              <DrawLine
                key={index}
                from={vertex}
                to={mids[index]}
                color={colors.centroid}
                active={is(0)}
                unit={unit}
              />
            ))}
            {mids.map((point, index) => (
              <circle
                key={index}
                cx={point.x}
                cy={point.y}
                r={3.5 * unit}
                fill={colors.centroid}
              />
            ))}
            <Center point={G} label="G" color={colors.centroid} unit={unit} active={is(0)} />
            <text
              x={mids[0].x}
              y={mids[0].y + 22 * unit}
              textAnchor="middle"
              fill={colors.centroid}
              style={textStyle(unit)}
            >
              M
            </text>
            <text
              x={(A.x + G.x) / 2 - 14 * unit}
              y={(A.y + G.y) / 2}
              textAnchor="middle"
              fill={colors.centroid}
              style={captionStyle(unit)}
            >
              2
            </text>
            <text
              x={(G.x + mids[0].x) / 2 + 14 * unit}
              y={(G.y + mids[0].y) / 2}
              textAnchor="middle"
              fill={colors.centroid}
              style={captionStyle(unit)}
            >
              1
            </text>
          </g>

          <g className="triangle-layer" style={groupStyle(1)} aria-hidden="true">
            <DrawCircle center={I} radius={inradius} color={colors.incenter} active={is(1)} unit={unit} />
            {points.map((vertex, index) => (
              <DrawLine
                key={index}
                from={vertex}
                to={bisectors[index]}
                color={colors.incenter}
                active={is(1)}
                unit={unit}
                width={1.7}
                opacity={0.78}
              />
            ))}
            <DrawLine
              from={I}
              to={inFoot}
              color={colors.incenter}
              active={is(1)}
              unit={unit}
              width={1.4}
              opacity={0.7}
            />
            <RightAngle foot={inFoot} sideStart={B} sideEnd={C} toward={I} color={colors.incenter} unit={unit} />
            <Center point={I} label="I" color={colors.incenter} unit={unit} active={is(1)} />
          </g>

          <g className="triangle-layer" style={groupStyle(2)} aria-hidden="true">
            <DrawCircle
              center={O}
              radius={circumradius}
              color={colors.circumcenter}
              active={is(2)}
              unit={unit}
            />
            {sides.map(([p, q], index) => {
              const side = subtract(q, p);
              const mag = length(side);
              const perp = { x: -side.y / mag, y: side.x / mag };
              return (
                <g key={index}>
                  <DrawLine
                    from={add(O, scale(perp, -circumradius))}
                    to={add(O, scale(perp, circumradius))}
                    color={colors.circumcenter}
                    active={is(2)}
                    unit={unit}
                    width={1.5}
                    opacity={0.72}
                  />
                  <circle cx={mids[index].x} cy={mids[index].y} r={3.5 * unit} fill={colors.circumcenter} />
                  <RightAngle
                    foot={mids[index]}
                    sideStart={p}
                    sideEnd={q}
                    toward={distance(O, mids[index]) > 1e-8 ? O : points[index]}
                    color={colors.circumcenter}
                    unit={unit}
                  />
                </g>
              );
            })}
            <Center point={O} label="O" color={colors.circumcenter} unit={unit} active={is(2)} />
          </g>

          <g className="triangle-layer" style={groupStyle(3)} aria-hidden="true">
            {points.map((vertex, index) => {
              const [p, q] = sides[index];
              const side = subtract(q, p);
              const t = dot(subtract(feet[index], p), side) / dot(side, side);
              return (
                <g key={index}>
                  {t < 0 && (
                    <DrawLine
                      from={p}
                      to={feet[index]}
                      color={colors.muted}
                      active={is(3)}
                      unit={unit}
                      width={1.3}
                      opacity={0.75}
                      dashed
                    />
                  )}
                  {t > 1 && (
                    <DrawLine
                      from={q}
                      to={feet[index]}
                      color={colors.muted}
                      active={is(3)}
                      unit={unit}
                      width={1.3}
                      opacity={0.75}
                      dashed
                    />
                  )}
                  <DrawLine
                    from={altitudes[index][0]}
                    to={altitudes[index][1]}
                    color={colors.orthocenter}
                    active={is(3)}
                    unit={unit}
                  />
                  <circle cx={feet[index].x} cy={feet[index].y} r={3.5 * unit} fill={colors.orthocenter} />
                  <RightAngle
                    foot={feet[index]}
                    sideStart={p}
                    sideEnd={q}
                    toward={vertex}
                    color={colors.orthocenter}
                    unit={unit}
                  />
                </g>
              );
            })}
            <Center
              point={H}
              label="H"
              color={colors.orthocenter}
              unit={unit}
              active={is(3)}
              dx={-12}
              dy={-10}
              anchor="end"
            />
          </g>

          <g className="triangle-layer" style={groupStyle(4)} aria-hidden="true">
            {coincident ? (
              <>
                <Center
                  point={G}
                  label="G=I=O=H"
                  color={colors.nineCircle}
                  unit={unit}
                  dx={0}
                  dy={-16}
                  anchor="middle"
                />
                {is(4) &&
                  [
                    { name: "G", point: G },
                    { name: "I", point: I },
                    { name: "O", point: O },
                    { name: "H", point: H },
                  ].map(({ name, point }) => (
                    <circle key={name} data-center={name} cx={point.x} cy={point.y} r={0} />
                  ))}
              </>
            ) : (
              <>
                <DrawLine
                  from={eulerStart}
                  to={eulerEnd}
                  color={colors.nineCircle}
                  active={is(4)}
                  unit={unit}
                  width={2.6}
                  opacity={0.9}
                />
                <Center
                  point={H}
                  label="H"
                  color={colors.orthocenter}
                  unit={unit}
                  active={is(4)}
                  dx={-12}
                  dy={-10}
                  anchor="end"
                />
                <Center point={G} label="G" color={colors.centroid} unit={unit} active={is(4)} dx={12} dy={-10} />
                <Center
                  point={O}
                  label="O"
                  color={colors.circumcenter}
                  unit={unit}
                  active={is(4)}
                  dx={12}
                  dy={18}
                />
                <Center
                  point={I}
                  label="I"
                  color={colors.incenter}
                  unit={unit}
                  active={is(4)}
                  dx={-12}
                  dy={18}
                  anchor="end"
                />
                <text
                  x={frame.x + 14 * unit}
                  y={frame.y + frame.height - 12 * unit}
                  fill={colors.nineCircle}
                  style={captionStyle(unit)}
                >
                  {lang === "zh" ? "歐拉線 (O − G − H)" : "Euler Line (O − G − H)"}
                </text>
                <text
                  x={frame.x + frame.width - 14 * unit}
                  y={frame.y + frame.height - 12 * unit}
                  textAnchor="end"
                  fill={colors.ink}
                  style={captionStyle(unit)}
                >
                  {`GH : OG = ${eulerRatio !== null ? fmtFixed(eulerRatio, 2) : "—"} : 1`}
                </text>
              </>
            )}
          </g>
        </>
      )}

      {/* Nine-Point Circle Mode */}
      {mode === "nine" && (
        <g aria-hidden="true" pointerEvents="none">
          {current >= 1 && (
            <g className="triangle-nine-enter">
              {points.map((vertex, index) => {
                const [p, q] = sides[index];
                const side = subtract(q, p);
                const t = dot(subtract(feet[index], p), side) / dot(side, side);
                return (
                  <g key={index}>
                    {t < 0 && (
                      <DrawLine
                        from={p}
                        to={feet[index]}
                        color={colors.muted}
                        active
                        unit={unit}
                        width={1.2}
                        opacity={0.75}
                        dashed
                      />
                    )}
                    {t > 1 && (
                      <DrawLine
                        from={q}
                        to={feet[index]}
                        color={colors.muted}
                        active
                        unit={unit}
                        width={1.2}
                        opacity={0.75}
                        dashed
                      />
                    )}
                    <DrawLine
                      from={altitudes[index][0]}
                      to={altitudes[index][1]}
                      color={colors.orthocenter}
                      active
                      unit={unit}
                      width={1.5}
                      opacity={0.68}
                    />
                    <RightAngle
                      foot={feet[index]}
                      sideStart={p}
                      sideEnd={q}
                      toward={vertex}
                      color={colors.incenter}
                      unit={unit}
                      size={7}
                    />
                  </g>
                );
              })}
            </g>
          )}
          {current >= 3 && (
            <g className="triangle-nine-enter">
              <DrawCircle center={N} radius={nineRadius} color={colors.nineCircle} active unit={unit} />
              <Center
                point={O}
                label="O"
                color={colors.circumcenter}
                unit={unit}
                active
                dx={-12}
                dy={-10}
                anchor="end"
              />
              <Center point={N} label="N" color={colors.nineCircle} unit={unit} active dx={12} dy={-10} />
            </g>
          )}
          {current >= 2 && (
            <g className="triangle-nine-enter">
              <Center
                point={H}
                label="H"
                color={colors.orthocenter}
                unit={unit}
                active
                dx={-12}
                dy={19}
                anchor="end"
              />
            </g>
          )}
        </g>
      )}

      {/* Draggable Vertex Handles A, B, C */}
      {(["A", "B", "C"] as VertexName[]).map(name => {
        const point = safeVertices[name];
        const dy = name === "A" ? -18 : 23;
        const midlineLabel = placedMidlineLabels.find(label => label.name === name);
        return (
          <g
            key={name}
            data-vertex={name}
            className="triangle-handle"
            role="button"
            tabIndex={0}
            aria-label={
              lang === "zh"
                ? `頂點 ${name}，可拖曳或用方向鍵移動`
                : `Vertex ${name}, drag or use arrow keys to move`
            }
            aria-keyshortcuts="ArrowUp ArrowDown ArrowLeft ArrowRight"
            onPointerDown={e => startDrag(e, name)}
            onPointerMove={dragMove}
            onPointerUp={endDrag}
            onPointerCancel={endDrag}
            onLostPointerCapture={endDrag}
            onKeyDown={e => moveWithKeyboard(e, name)}
            style={{ userSelect: "none" }}
          >
            <circle
              className="triangle-hit"
              cx={point.x}
              cy={point.y}
              r={24 * unit}
              fill="transparent"
              pointerEvents="all"
              style={{ touchAction: "none" }}
            />
            {selectedVertex === name && (
              <circle
                cx={point.x}
                cy={point.y}
                r={15 * unit}
                fill="none"
                stroke={colors.incenter}
                strokeWidth={2 * unit}
                pointerEvents="none"
              />
            )}
            <circle
              className="triangle-focus"
              cx={point.x}
              cy={point.y}
              r={13 * unit}
              fill="none"
              stroke={colors.centroid}
              strokeWidth={2 * unit}
              pointerEvents="none"
            />
            <circle
              cx={point.x}
              cy={point.y}
              r={7.5 * unit}
              fill={colors.paper}
              stroke={colors.ink}
              strokeWidth={2.2 * unit}
              pointerEvents="none"
            />
            <circle cx={point.x} cy={point.y} r={3.4 * unit} fill={colors.ink} pointerEvents="none" />
            {midlineLabel && midlineLabel.distance > 32 && (
              <line
                x1={point.x}
                y1={point.y}
                x2={midlineLabel.x}
                y2={midlineLabel.y - 5 * unit}
                stroke={colors.muted}
                strokeOpacity={0.55}
                strokeWidth={unit}
                pointerEvents="none"
              />
            )}
            <text
              x={midlineLabel?.x ?? point.x}
              y={midlineLabel?.y ?? point.y + dy * unit}
              textAnchor="middle"
              fill={colors.ink}
              style={textStyle(unit, midlineLabel ? 16 : 18)}
              pointerEvents="none"
            >
              {name}
            </text>
          </g>
        );
      })}

      {/* Midline Midpoint Markers & Live Caption */}
      {mode === "midline" && current >= 1 && (
        <g className="triangle-nine-enter" aria-hidden="true" pointerEvents="none">
          {placedMidlineLabels
            .filter(label => label.name === "D" || label.name === "E")
            .map(label => {
              const color = label.name === "D" ? colors.centroid : colors.circumcenter;
              return (
                <g key={label.name}>
                  {label.distance > 32 && (
                    <line
                      x1={label.point.x}
                      y1={label.point.y}
                      x2={label.x}
                      y2={label.y - 5 * unit}
                      stroke={color}
                      strokeOpacity={0.6}
                      strokeWidth={unit}
                    />
                  )}
                  <circle
                    data-midline-point={label.name}
                    cx={label.point.x}
                    cy={label.point.y}
                    r={4.5 * unit}
                    fill={color}
                    stroke={colors.paper}
                    strokeWidth={1.8 * unit}
                  >
                    <title>{label.name}</title>
                  </circle>
                  <text
                    x={label.x}
                    y={label.y}
                    textAnchor="middle"
                    fill={color}
                    style={textStyle(unit, 16)}
                  >
                    {label.name}
                  </text>
                </g>
              );
            })}
        </g>
      )}
      {mode === "midline" && current >= 3 && (
        <text
          className="triangle-nine-enter"
          x={frame.x + frame.width / 2}
          y={frame.y + frame.height - 13 * unit}
          textAnchor="middle"
          style={captionStyle(unit, Math.min(13, drawingWidth / 22))}
          pointerEvents="none"
          aria-hidden="true"
        >
          <tspan fill={colors.circumcenter}>△ADE</tspan>
          <tspan fill={colors.ink}> ∼ </tspan>
          <tspan fill={colors.centroid}>△ABC</tspan>
          <tspan fill={colors.muted}> · </tspan>
          <tspan fill={colors.incenter}>{`DE = ${fmt(lenDE / MATH_SCALE)} = ½ BC (${fmt(lenBC / MATH_SCALE)})`}</tspan>
        </text>
      )}

      {/* Nine-Point Circle 9 Markers, Legend & Live Caption */}
      {mode === "nine" && (
        <g aria-hidden="true" pointerEvents="none">
          {(
            [
              { name: "midpoint", symbol: "M", points: mids, color: colors.centroid, radius: 9, visible: true },
              { name: "foot", symbol: "D", points: feet, color: colors.incenter, radius: 6, visible: current >= 1 },
              {
                name: "orthomidpoint",
                symbol: "X",
                points: orthomids,
                color: colors.circumcenter,
                radius: 3.3,
                visible: current >= 2,
              },
            ] as const
          ).map(
            group =>
              group.visible && (
                <g key={group.name} className="triangle-nine-enter">
                  {group.points.map((point, index) => (
                    <circle
                      key={index}
                      data-nine-group={group.name}
                      data-nine-index={index}
                      data-nine-label={`${group.symbol}_${["A", "B", "C"][index]}`}
                      cx={point.x}
                      cy={point.y}
                      r={group.radius * unit}
                      fill={group.name === "orthomidpoint" ? group.color : "none"}
                      stroke={group.color}
                      strokeWidth={2.2 * unit}
                    >
                      <title>{`${group.symbol}_${["A", "B", "C"][index]}`}</title>
                    </circle>
                  ))}
                </g>
              )
          )}
          {placedNineLabels.map(label => (
            <g key={label.key} className="triangle-nine-enter" data-nine-visible-label={label.key}>
              {label.distance > 25 && (
                <line
                  x1={label.point.x}
                  y1={label.point.y}
                  x2={label.x}
                  y2={label.y - 4 * unit}
                  stroke={label.color}
                  strokeOpacity={0.45}
                  strokeWidth={0.9 * unit}
                />
              )}
              <text
                x={label.x}
                y={label.y}
                textAnchor="middle"
                fill={label.color}
                style={textStyle(unit, 13.5)}
              >
                {label.symbol}
                <tspan baselineShift="sub" fontSize={9 * unit}>
                  {label.subscript}
                </tspan>
              </text>
            </g>
          ))}
          <g>
            <rect
              x={frame.x + 6 * unit}
              y={frame.y + 5 * unit}
              width={(lang === "zh" ? 268 : 272) * unit}
              height={26 * unit}
              rx={6 * unit}
              fill={colors.paper}
              fillOpacity={0.92}
              stroke="#e2e8f0"
              strokeWidth={1 * unit}
            />
            <circle
              cx={frame.x + 17 * unit}
              cy={frame.y + 18 * unit}
              r={4 * unit}
              fill="none"
              stroke={colors.centroid}
              strokeWidth={2 * unit}
            />
            <text
              x={frame.x + 26 * unit}
              y={frame.y + 22 * unit}
              fill={colors.centroid}
              style={captionStyle(unit, 11.5)}
            >
              {lang === "zh" ? "M 邊中點" : "M Midpts"}
            </text>
            <g opacity={current >= 1 ? 1 : 0.35}>
              <circle
                cx={frame.x + 95 * unit}
                cy={frame.y + 18 * unit}
                r={3.5 * unit}
                fill="none"
                stroke={colors.incenter}
                strokeWidth={2 * unit}
              />
              <text
                x={frame.x + 104 * unit}
                y={frame.y + 22 * unit}
                fill={colors.incenter}
                style={captionStyle(unit, 11.5)}
              >
                {lang === "zh" ? "D 垂足" : "D Feet"}
              </text>
            </g>
            <g opacity={current >= 2 ? 1 : 0.35}>
              <circle cx={frame.x + 156 * unit} cy={frame.y + 18 * unit} r={3.2 * unit} fill={colors.circumcenter} />
              <text
                x={frame.x + 165 * unit}
                y={frame.y + 22 * unit}
                fill={colors.circumcenter}
                style={captionStyle(unit, 11.5)}
              >
                {lang === "zh" ? "X 頂點–H 中點" : "X Mid(V, H)"}
              </text>
            </g>
          </g>
          {current >= 3 && (
            <text
              className="triangle-nine-enter"
              x={frame.x + frame.width / 2}
              y={frame.y + frame.height - 13 * unit}
              textAnchor="middle"
              fill={colors.nineCircle}
              style={captionStyle(unit, 12.5)}
            >
              {lang === "zh"
                ? `九點圓：r₉ = ${fmt(nineRadius / MATH_SCALE)} = ½ R (${fmt(circumradius / MATH_SCALE)})`
                : `Nine-Point Circle: r₉ = ${fmt(nineRadius / MATH_SCALE)} = ½ R (${fmt(circumradius / MATH_SCALE)})`}
            </text>
          )}
        </g>
      )}
    </svg>
  );
}
