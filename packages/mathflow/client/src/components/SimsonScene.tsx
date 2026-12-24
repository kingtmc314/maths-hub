import React, { useEffect, useRef, useState, type CSSProperties } from "react";
import {
  add,
  computeCircumcircle,
  computeSimsonGeometry,
  distance,
  dot,
  finitePoint,
  fmtFixed,
  initialVertices,
  length,
  normalizeAngle360,
  scale,
  subtract,
  type Lang,
  type Point,
  type TriangleVertices,
  type VertexName,
} from "@/lib/mathGeometry";

type FootName = "D" | "E" | "F";
type Frame = { x: number; y: number; width: number; height: number };

type SimsonSceneProps = {
  step: number;
  lang?: Lang;
  compact?: boolean;
  vertices: TriangleVertices;
  onVerticesChange: (v: TriangleVertices) => void;
  selectedVertex?: VertexName | null;
  onInteractionStart?: () => void;
  onCollinearAttempt?: () => void;
  angleDegrees: number;
  onAngleChange: (deg: number) => void;
};

type Drag =
  | { kind: "vertex"; name: VertexName; pointerId: number; offset: Point }
  | { kind: "point"; pointerId: number; angleOffset: number };
type RangeGesture = { pointerId: number; angleChanged: boolean };

const colors = {
  paper: "#fdfcf8",
  ink: "#0f172a",
  muted: "#64748b",
  circle: "#d97706",
  point: "#2563eb",
  feet: "#059669",
  simson: "#e11d48",
};

const vertexNames: VertexName[] = ["A", "B", "C"];

function fitFrame(points: Point[], compact: boolean, screenWidth: number): Frame {
  const baseWidth = compact ? 600 : 760;
  const ratio = baseWidth / (compact ? 470 : 480);
  const minX = Math.min(...points.map(p => p.x));
  const maxX = Math.max(...points.map(p => p.x));
  const minY = Math.min(...points.map(p => p.y));
  const maxY = Math.max(...points.map(p => p.y));
  const px = Math.min(0.24, 49 / screenWidth);
  const py = Math.min(0.24, 49 / (screenWidth / ratio));
  const width = Math.max(
    baseWidth,
    (maxX - minX) / (1 - 2 * px),
    ((maxY - minY) * ratio) / (1 - 2 * py)
  );
  const height = width / ratio;
  return {
    x: minX + (maxX - minX) / 2 - width / 2,
    y: minY + (maxY - minY) / 2 - height / 2,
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
  width = 1.8,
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
      className="simson-draw-line"
      style={{ strokeDashoffset: active ? 0 : 1 }}
    />
  );
}

function RightAngle({
  foot,
  start,
  end,
  toward,
  unit,
}: {
  foot: Point;
  start: Point;
  end: Point;
  toward: Point;
  unit: number;
}) {
  const side = subtract(end, start);
  const sideLength = length(side);
  const perpLen = distance(foot, toward);
  if (perpLen < unit * 2 || sideLength === 0) return null;
  let along = scale(side, 1 / sideLength);
  const middle = add(start, scale(side, 0.5));
  if (dot(along, subtract(middle, foot)) < 0) along = scale(along, -1);
  let normal = { x: -along.y, y: along.x };
  if (dot(normal, subtract(toward, foot)) < 0) normal = scale(normal, -1);
  const size = Math.min(9 * unit, perpLen * 0.4, sideLength * 0.2);
  const a = add(foot, scale(along, size));
  const b = add(a, scale(normal, size));
  const c = add(foot, scale(normal, size));
  return (
    <polyline
      points={`${a.x},${a.y} ${b.x},${b.y} ${c.x},${c.y}`}
      fill="none"
      stroke={colors.feet}
      strokeWidth={1.6 * unit}
      strokeOpacity={0.9}
      strokeLinejoin="round"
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

function captionStyle(unit: number): CSSProperties {
  return {
    fontFamily: '"DM Sans", "Noto Sans TC", system-ui, sans-serif',
    fontWeight: 700,
    fontSize: 12.5 * unit,
    paintOrder: "stroke",
    stroke: colors.paper,
    strokeWidth: 4.5 * unit,
    strokeLinejoin: "round",
  };
}

type Label = { key: string; text: string; point: Point; color: string; at?: number };

function layoutLabels(labels: Label[], frame: Frame, unit: number) {
  const boxes: { x1: number; y1: number; x2: number; y2: number }[] = [];
  const candidates = [
    [0, -19], [19, -8], [-19, -8], [0, 25], [19, 20], [-19, 20],
    [0, -35], [34, -8], [-34, -8], [0, 40], [32, 28], [-32, 28],
  ];
  return labels.map(label => {
    const textWidth = (label.text.length * 11 + 2) * unit;
    const textHeight = 19 * unit;
    let best = {
      x: label.point.x,
      y: label.point.y - 19 * unit,
      box: { x1: 0, y1: 0, x2: 0, y2: 0 },
    };
    let bestScore = Infinity;
    candidates.forEach(([dx, dy], index) => {
      const x = label.point.x + dx * unit;
      const y = label.point.y + dy * unit;
      const box = {
        x1: x - textWidth / 2,
        x2: x + textWidth / 2,
        y1: y - textHeight * 0.8,
        y2: y + textHeight * 0.2,
      };
      let score = index * 0.7;
      for (const other of boxes) {
        const overlapX = Math.max(0, Math.min(box.x2, other.x2) - Math.max(box.x1, other.x1));
        const overlapY = Math.max(0, Math.min(box.y2, other.y2) - Math.max(box.y1, other.y1));
        score += ((overlapX * overlapY) / (unit * unit)) * 5;
      }
      for (const other of labels) {
        const nearestX = Math.max(box.x1, Math.min(other.point.x, box.x2));
        const nearestY = Math.max(box.y1, Math.min(other.point.y, box.y2));
        const gap = distance(other.point, { x: nearestX, y: nearestY }) / unit;
        if (gap < 8) score += (8 - gap) * 10;
      }
      const margin = 5 * unit;
      score +=
        ((Math.max(0, frame.x + margin - box.x1) +
          Math.max(0, box.x2 - frame.x - frame.width + margin) +
          Math.max(0, frame.y + margin - box.y1) +
          Math.max(0, box.y2 - frame.y - frame.height + margin)) /
          unit) *
        20;
      if (score < bestScore) {
        bestScore = score;
        best = { x, y, box };
      }
    });
    boxes.push(best.box);
    return { ...label, x: best.x, y: best.y };
  });
}

export default function SimsonScene({
  step,
  lang = "zh",
  compact = false,
  vertices,
  onVerticesChange,
  selectedVertex = null,
  onInteractionStart,
  onCollinearAttempt,
  angleDegrees,
  onAngleChange,
}: SimsonSceneProps) {
  const current = Number.isFinite(step) ? Math.max(0, Math.min(3, Math.floor(step))) : 0;
  const angle = Number.isFinite(angleDegrees) ? normalizeAngle360(angleDegrees) : 0;

  const computed = computeSimsonGeometry(vertices, angle);
  const valid = computed !== null;
  const geometry = computed ?? computeSimsonGeometry(initialVertices, angle)!;
  const shownVertices = valid ? vertices : initialVertices;
  const { O, radius, P, sides, projections, feet, simson, collinearityAreaMath } = geometry;

  const latestVertices = useRef(shownVertices);
  const latestAngle = useRef(angle);
  const latestCircle = useRef({ O, radius });
  latestVertices.current = shownVertices;
  latestAngle.current = angle;
  latestCircle.current = { O, radius };

  const svgRef = useRef<SVGSVGElement>(null);
  const dragRef = useRef<Drag | null>(null);
  const rangeRef = useRef<RangeGesture | null>(null);
  const interactionCallback = useRef(onInteractionStart);
  interactionCallback.current = onInteractionStart;
  const previousAngle = useRef(angle);
  const [dragging, setDragging] = useState(false);
  const [screenSize, setScreenSize] = useState({
    width: compact ? 360 : 760,
    height: compact ? 282 : 480,
  });

  const ratio = compact ? 600 / 470 : 760 / 480;
  const drawingWidth = Math.max(1, Math.min(screenSize.width, screenSize.height * ratio));
  const fitPoints = [
    shownVertices.A,
    shownVertices.B,
    shownVertices.C,
    P,
    ...feet,
    { x: O.x - radius, y: O.y - radius },
    { x: O.x + radius, y: O.y + radius },
    ...(simson ?? []),
  ];
  const desiredFrame = fitFrame(fitPoints, compact, drawingWidth);
  const desiredFrameRef = useRef(desiredFrame);
  desiredFrameRef.current = desiredFrame;
  const [frame, setFrame] = useState<Frame>(() => desiredFrame);
  const unit = frame.width / drawingWidth;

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
      if (event.target instanceof Element && event.target.closest(".simson-hit")) {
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

  useEffect(() => {
    const down = (event: PointerEvent) => {
      const target = event.target;
      if (target instanceof HTMLInputElement && target.type === "range") {
        rangeRef.current = { pointerId: event.pointerId, angleChanged: false };
      }
    };
    const up = (event: PointerEvent) => {
      if (rangeRef.current?.pointerId !== event.pointerId) return;
      const changed = rangeRef.current.angleChanged;
      rangeRef.current = null;
      if (changed && !dragRef.current) setFrame(desiredFrameRef.current);
    };
    document.addEventListener("pointerdown", down, true);
    document.addEventListener("pointerup", up, true);
    document.addEventListener("pointercancel", up, true);
    return () => {
      document.removeEventListener("pointerdown", down, true);
      document.removeEventListener("pointerup", up, true);
      document.removeEventListener("pointercancel", up, true);
    };
  }, []);

  useEffect(() => {
    if (previousAngle.current !== angle) {
      previousAngle.current = angle;
      if (rangeRef.current && !rangeRef.current.angleChanged) {
        rangeRef.current.angleChanged = true;
        interactionCallback.current?.();
      }
    }
    if (dragRef.current || rangeRef.current) return;
    const timeout = window.setTimeout(() => {
      if (!dragRef.current && !rangeRef.current) setFrame(desiredFrameRef.current);
    }, 200);
    return () => window.clearTimeout(timeout);
  }, [
    angle,
    shownVertices.A.x,
    shownVertices.A.y,
    shownVertices.B.x,
    shownVertices.B.y,
    shownVertices.C.x,
    shownVertices.C.y,
    compact,
    drawingWidth,
  ]);

  function svgPoint(clientX: number, clientY: number): Point | null {
    const svg = svgRef.current;
    const matrix = svg?.getScreenCTM();
    if (!svg || !matrix) return null;
    try {
      const point = svg.createSVGPoint();
      point.x = clientX;
      point.y = clientY;
      const transformed = point.matrixTransform(matrix.inverse());
      return finitePoint(transformed) ? { x: transformed.x, y: transformed.y } : null;
    } catch {
      return null;
    }
  }

  function moveVertex(name: VertexName, point: Point) {
    const next = { ...latestVertices.current, [name]: point };
    const nextCircle = computeCircumcircle(next);
    if (!nextCircle) {
      onCollinearAttempt?.();
      return;
    }
    const nextGeo = computeSimsonGeometry(next, latestAngle.current);
    if (!nextGeo) {
      onCollinearAttempt?.();
      return;
    }
    latestVertices.current = next;
    latestCircle.current = nextCircle;
    onVerticesChange(next);
  }

  function movePoint(degrees: number) {
    const next = normalizeAngle360(degrees);
    if (!Number.isFinite(next)) return;
    latestAngle.current = next;
    onAngleChange(next);
  }

  function startDrag(event: React.PointerEvent<SVGGElement>, name: VertexName | "P") {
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
    onInteractionStart?.();
    if (name === "P") {
      const rel = subtract(point, latestCircle.current.O);
      const pointerAngle =
        length(rel) > latestCircle.current.radius * 1e-12
          ? (Math.atan2(rel.y, rel.x) * 180) / Math.PI
          : latestAngle.current;
      dragRef.current = {
        kind: "point",
        pointerId: event.pointerId,
        angleOffset: latestAngle.current - pointerAngle,
      };
    } else {
      const target =
        selectedVertex ??
        vertexNames.reduce(
          (nearest, candidate) =>
            distance(point, latestVertices.current[candidate]) <
            distance(point, latestVertices.current[nearest])
              ? candidate
              : nearest,
          name
        );
      dragRef.current = {
        kind: "vertex",
        name: target,
        pointerId: event.pointerId,
        offset: subtract(latestVertices.current[target], point),
      };
    }
    setDragging(true);
  }

  function dragMove(event: React.PointerEvent<SVGGElement>) {
    const drag = dragRef.current;
    if (!drag || drag.pointerId !== event.pointerId) return;
    const point = svgPoint(event.clientX, event.clientY);
    if (!point) return;
    if (drag.kind === "vertex") moveVertex(drag.name, add(point, drag.offset));
    else {
      const rel = subtract(point, latestCircle.current.O);
      if (length(rel) > latestCircle.current.radius * 1e-12) {
        movePoint((Math.atan2(rel.y, rel.x) * 180) / Math.PI + drag.angleOffset);
      }
    }
  }

  function endDrag(event: React.PointerEvent<SVGGElement>) {
    if (!dragRef.current || dragRef.current.pointerId !== event.pointerId) return;
    dragRef.current = null;
    setDragging(false);
    setFrame(desiredFrameRef.current);
    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId);
    }
  }

  function moveVertexWithKeyboard(event: React.KeyboardEvent<SVGGElement>, name: VertexName) {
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
    moveVertex(name, add(latestVertices.current[name], scale(delta, event.shiftKey ? 5 : 1)));
  }

  function movePointWithKeyboard(event: React.KeyboardEvent<SVGGElement>) {
    const deltas: Record<string, number> = {
      ArrowRight: 2,
      ArrowUp: 2,
      ArrowLeft: -2,
      ArrowDown: -2,
    };
    const delta = deltas[event.key];
    if (!delta || dragRef.current) return;
    event.preventDefault();
    onInteractionStart?.();
    movePoint(latestAngle.current + delta * (event.shiftKey ? 5 : 1));
  }

  const overlap = vertexNames.some(name => distance(P, shownVertices[name]) < 42 * unit);
  let grip = P;
  if (overlap) {
    const radial = Math.atan2(P.y - O.y, P.x - O.x);
    let bestScore = -Infinity;
    for (let i = 0; i < 16; i++) {
      const a = radial + (i * Math.PI) / 8;
      const candidate = add(P, { x: 46 * unit * Math.cos(a), y: 46 * unit * Math.sin(a) });
      const clearance = Math.min(
        ...vertexNames.map(name => distance(candidate, shownVertices[name]) / unit)
      );
      const margin = 25 * unit;
      const outside =
        (Math.max(0, frame.x + margin - candidate.x) +
          Math.max(0, candidate.x - frame.x - frame.width + margin) +
          Math.max(0, frame.y + margin - candidate.y) +
          Math.max(0, candidate.y - frame.y - frame.height + margin)) /
        unit;
      const score = Math.min(clearance, 65) - outside * 3;
      if (score > bestScore) {
        bestScore = score;
        grip = candidate;
      }
    }
  }

  const footNames: FootName[] = ["D", "E", "F"];
  const labels: Label[] = [
    ...vertexNames.map(name => ({ key: name, text: name, point: shownVertices[name], color: colors.ink })),
    { key: "P", text: "P", point: P, color: colors.point },
    { key: "O", text: "O", point: O, color: colors.circle },
  ];
  feet.forEach((point, index) =>
    labels.push({
      key: footNames[index],
      text: footNames[index],
      point,
      color: colors.feet,
      at: index === 0 ? 1 : 2,
    })
  );
  const placedLabels = layoutLabels(labels, frame, unit);
  const visible = (at: number): CSSProperties => ({
    opacity: current >= at ? 1 : 0,
    pointerEvents: "none",
  });

  return (
    <svg
      ref={svgRef}
      className="simson-scene"
      data-dragging={dragging ? "true" : "false"}
      viewBox={`${frame.x} ${frame.y} ${frame.width} ${frame.height}`}
      width="100%"
      height="100%"
      preserveAspectRatio="xMidYMid meet"
      role="group"
      aria-label={lang === "zh" ? "西姆松線互動幾何圖" : "Simson Line Interactive Geometry"}
      xmlns="http://www.w3.org/2000/svg"
      style={{ display: "block", width: "100%", height: "100%", overflow: "visible" }}
    >
      <style>{`
        .simson-scene .simson-layer { transition: opacity 420ms ease; }
        .simson-scene .simson-draw-line { transition: stroke-dashoffset 680ms cubic-bezier(.22,1,.36,1); }
        .simson-scene[data-dragging="true"] * { transition: none !important; }
        .simson-scene .simson-handle { cursor: grab; outline: none; }
        .simson-scene .simson-handle:active { cursor: grabbing; }
        .simson-scene .simson-focus { opacity: 0; }
        .simson-scene .simson-handle:focus-visible .simson-focus { opacity: 1; }
        @media (prefers-reduced-motion: reduce) {
          .simson-scene * { transition-duration: 0.01ms !important; animation-duration: 0.01ms !important; }
        }
      `}</style>

      {/* Circumcircle */}
      <circle
        cx={O.x}
        cy={O.y}
        r={radius}
        fill="#ffffff"
        fillOpacity={0.45}
        stroke={colors.circle}
        strokeWidth={2 * unit}
        strokeOpacity={0.8}
        pointerEvents="none"
      />
      {/* Triangle ABC */}
      <polygon
        points={`${shownVertices.A.x},${shownVertices.A.y} ${shownVertices.B.x},${shownVertices.B.y} ${shownVertices.C.x},${shownVertices.C.y}`}
        fill="#2563eb"
        fillOpacity={0.04}
        stroke={colors.ink}
        strokeWidth={2.2 * unit}
        strokeOpacity={0.88}
        strokeLinejoin="round"
        pointerEvents="none"
      />
      {/* Center O */}
      <circle cx={O.x} cy={O.y} r={9 * unit} fill={colors.circle} fillOpacity={0.14} pointerEvents="none" />
      <circle
        data-center="O"
        cx={O.x}
        cy={O.y}
        r={4.5 * unit}
        fill={colors.circle}
        stroke={colors.paper}
        strokeWidth={2 * unit}
        pointerEvents="none"
      />

      {/* Orthogonal Projections & Feet D, E, F */}
      {feet.map((foot, index) => {
        const [start, end] = sides[index];
        const t = projections[index].t;
        const at = index === 0 ? 1 : 2;
        return (
          <g key={footNames[index]} className="simson-layer" style={visible(at)} aria-hidden="true">
            {t < 0 && (
              <DrawLine
                from={start}
                to={foot}
                color={colors.muted}
                active={current >= at}
                unit={unit}
                width={1.3}
                opacity={0.75}
                dashed
              />
            )}
            {t > 1 && (
              <DrawLine
                from={end}
                to={foot}
                color={colors.muted}
                active={current >= at}
                unit={unit}
                width={1.3}
                opacity={0.75}
                dashed
              />
            )}
            <DrawLine from={P} to={foot} color={colors.feet} active={current >= at} unit={unit} />
            <RightAngle foot={foot} start={start} end={end} toward={P} unit={unit} />
            <circle
              data-simson-foot={current >= at ? footNames[index] : undefined}
              cx={foot.x}
              cy={foot.y}
              r={4.5 * unit}
              fill={colors.feet}
              stroke={colors.paper}
              strokeWidth={1.6 * unit}
            />
          </g>
        );
      })}

      {/* Simson Line through D, E, F */}
      <g className="simson-layer" style={visible(3)} aria-hidden="true">
        {simson && (
          <g data-simson-line="true">
            <DrawLine
              from={simson[0]}
              to={simson[1]}
              color={colors.simson}
              active={current >= 3}
              unit={unit}
              width={2.8}
              opacity={0.95}
            />
          </g>
        )}
        <text
          x={frame.x + 14 * unit}
          y={frame.y + frame.height - 13 * unit}
          fill={colors.simson}
          style={captionStyle(unit)}
        >
          {lang === "zh"
            ? `西姆松線 · Δ(D, E, F) = ${fmtFixed(collinearityAreaMath, 4)} (共線)`
            : `Simson Line · Δ(D, E, F) = ${fmtFixed(collinearityAreaMath, 4)} (Collinear)`}
        </text>
      </g>

      {/* Draggable Point P on Circumcircle */}
      <g
        data-simson-point="P"
        className="simson-handle"
        role="button"
        tabIndex={0}
        aria-label={
          lang === "zh"
            ? `外接圓上的動點 P，角度 ${Math.round(angle)}°`
            : `Moving point P on circumcircle, angle ${Math.round(angle)}°`
        }
        aria-keyshortcuts="ArrowUp ArrowDown ArrowLeft ArrowRight"
        onPointerDown={e => startDrag(e, "P")}
        onPointerMove={dragMove}
        onPointerUp={endDrag}
        onPointerCancel={endDrag}
        onLostPointerCapture={endDrag}
        onKeyDown={movePointWithKeyboard}
        style={{ userSelect: "none" }}
      >
        {overlap && (
          <line
            x1={P.x}
            y1={P.y}
            x2={grip.x}
            y2={grip.y}
            stroke={colors.point}
            strokeWidth={1.4 * unit}
            strokeOpacity={0.75}
            pointerEvents="none"
          />
        )}
        <circle
          className="simson-hit"
          cx={grip.x}
          cy={grip.y}
          r={24 * unit}
          fill="transparent"
          pointerEvents="all"
          style={{ touchAction: "none" }}
        />
        <circle
          className="simson-focus"
          cx={grip.x}
          cy={grip.y}
          r={13 * unit}
          fill="none"
          stroke={colors.point}
          strokeWidth={2 * unit}
          pointerEvents="none"
        />
        {overlap && (
          <circle
            cx={grip.x}
            cy={grip.y}
            r={6 * unit}
            fill={colors.paper}
            stroke={colors.point}
            strokeWidth={2 * unit}
            pointerEvents="none"
          />
        )}
        <circle
          cx={P.x}
          cy={P.y}
          r={8.5 * unit}
          fill={colors.paper}
          stroke={colors.point}
          strokeWidth={2.4 * unit}
          pointerEvents="none"
        />
        <circle cx={P.x} cy={P.y} r={3.8 * unit} fill={colors.point} pointerEvents="none" />
      </g>

      {/* Draggable Triangle Vertices A, B, C */}
      {vertexNames.map(name => {
        const point = shownVertices[name];
        return (
          <g
            key={name}
            data-vertex={name}
            className="simson-handle"
            role="button"
            tabIndex={0}
            aria-label={lang === "zh" ? `頂點 ${name}` : `Vertex ${name}`}
            aria-keyshortcuts="ArrowUp ArrowDown ArrowLeft ArrowRight"
            onPointerDown={e => startDrag(e, name)}
            onPointerMove={dragMove}
            onPointerUp={endDrag}
            onPointerCancel={endDrag}
            onLostPointerCapture={endDrag}
            onKeyDown={e => moveVertexWithKeyboard(e, name)}
            style={{ userSelect: "none" }}
          >
            <circle
              className="simson-hit"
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
                stroke={colors.feet}
                strokeWidth={2 * unit}
                pointerEvents="none"
              />
            )}
            <circle
              className="simson-focus"
              cx={point.x}
              cy={point.y}
              r={13 * unit}
              fill="none"
              stroke={colors.point}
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
          </g>
        );
      })}

      {overlap && (
        <circle
          cx={P.x}
          cy={P.y}
          r={10.5 * unit}
          fill="none"
          stroke={colors.point}
          strokeWidth={1.8 * unit}
          pointerEvents="none"
        />
      )}

      {/* Collision-avoided Labels */}
      <g pointerEvents="none" aria-hidden="true">
        {placedLabels.map(label => (
          <text
            key={label.key}
            className={label.at ? "simson-layer" : undefined}
            x={label.x}
            y={label.y}
            textAnchor="middle"
            fill={label.color}
            style={{ ...textStyle(unit), ...(label.at ? visible(label.at) : {}) }}
          >
            {label.text}
          </text>
        ))}
      </g>
    </svg>
  );
}
