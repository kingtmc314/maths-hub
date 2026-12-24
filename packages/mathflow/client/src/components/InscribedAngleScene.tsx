import React, {
  useEffect,
  useRef,
  useState,
  type CSSProperties,
  type KeyboardEvent,
  type PointerEvent,
} from "react";
import {
  INITIAL_INSCRIBED_ANGLES,
  INSCRIBED_CENTER,
  INSCRIBED_RADIUS,
  clamp,
  computeInscribedAngleGeometry,
  distance,
  fmt,
  normalizeAngle360,
  resolveDraggedCircleAngle,
  type InscribedAngles,
  type Lang,
  type Point,
} from "@/lib/mathGeometry";

export type InscribedAngleSceneProps = {
  step: number;
  lang?: Lang;
  compact?: boolean;
  angles: InscribedAngles;
  onAnglesChange: (angles: InscribedAngles) => void;
  onInteractionStart?: () => void;
};

type HandleName = "A" | "B" | "C";
type Drag = {
  handle: HandleName;
  pointerId: number;
  angleOffset: number;
};

const colors = {
  paper: "#fdfcf8",
  ink: "#0f172a",
  muted: "#64748b",
  circle: "#d97706",
  pointC: "#2563eb",
  pointAB: "#0f172a",
  inscribed: "#059669",
  central: "#e11d48",
  diameter: "#7c3aed",
  cyclic: "#6366f1",
};

const radians = (deg: number) => (deg * Math.PI) / 180;
const degrees = (rad: number) => (rad * 180) / Math.PI;

function symbolStyle(unit: number, size = 18): CSSProperties {
  return {
    fontFamily: 'Georgia, "Times New Roman", serif',
    fontStyle: "italic",
    fontWeight: 700,
    fontSize: size * unit,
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

type LabelName = "A" | "B" | "C" | "O" | "θ" | "φ" | "T" | "C′";
type LabelSpec = {
  name: LabelName;
  anchor: Point;
  preferred: Point;
  color: string;
  size: number;
  tip?: Point;
  forceLeader?: boolean;
};
type PlacedLabel = LabelSpec & { center: Point; leader: boolean };
type Rect = { left: number; right: number; top: number; bottom: number };

function layoutLabels(
  specs: LabelSpec[],
  points: { point: Point; radius: number }[],
  frame: Rect,
  unit: number,
  caption?: Rect
) {
  const placed: PlacedLabel[] = [];
  const halfW = 13 * unit;
  const halfH = 13 * unit;
  const box = (p: Point): Rect => ({
    left: p.x - halfW,
    right: p.x + halfW,
    top: p.y - halfH,
    bottom: p.y + halfH,
  });
  const overlap = (a: Rect, b: Rect) =>
    Math.max(0, Math.min(a.right, b.right) - Math.max(a.left, b.left)) *
    Math.max(0, Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top));
  const bounds = (p: Point): Point => ({
    x: clamp(p.x, frame.left + halfW + 3 * unit, frame.right - halfW - 3 * unit),
    y: clamp(p.y, frame.top + halfH + 3 * unit, frame.bottom - halfH - 3 * unit),
  });

  for (const spec of specs) {
    const baseAngle = Math.atan2(
      spec.preferred.y - spec.anchor.y,
      spec.preferred.x - spec.anchor.x
    );
    const candidates = [bounds(spec.preferred)];
    for (const radius of [22, 30, 38, 48, 60, 74]) {
      for (let i = 0; i < 24; i++) {
        const a = baseAngle + (i * Math.PI) / 12;
        candidates.push(
          bounds({
            x: spec.anchor.x + radius * unit * Math.cos(a),
            y: spec.anchor.y + radius * unit * Math.sin(a),
          })
        );
      }
    }
    let best = candidates[0];
    let bestScore = Infinity;
    for (const candidate of candidates) {
      const cBox = box(candidate);
      let collisions = caption ? overlap(cBox, caption) : 0;
      for (const other of placed) collisions += overlap(cBox, box(other.center));
      for (const { point, radius } of points) {
        const dx = Math.max(cBox.left - point.x, 0, point.x - cBox.right);
        const dy = Math.max(cBox.top - point.y, 0, point.y - cBox.bottom);
        const intrusion = Math.max(0, (radius + 3) * unit - Math.hypot(dx, dy));
        collisions += intrusion * intrusion;
      }
      const shift = distance(candidate, spec.preferred) / unit;
      const fromAnchor = distance(candidate, spec.anchor) / unit;
      const score =
        (collisions / (unit * unit)) * 10000 +
        shift * shift +
        Math.max(0, fromAnchor - 46) ** 2 * 0.35;
      if (score < bestScore) {
        bestScore = score;
        best = candidate;
      }
    }
    placed.push({
      ...spec,
      center: best,
      leader:
        !!spec.forceLeader ||
        distance(best, spec.preferred) > 13 * unit ||
        distance(best, spec.anchor) > 48 * unit,
    });
  }
  return Object.fromEntries(placed.map(l => [l.name, l])) as Partial<
    Record<LabelName, PlacedLabel>
  >;
}

function SceneLabel({
  label,
  unit,
}: {
  label: PlacedLabel | undefined;
  unit: number;
}) {
  if (!label) return null;
  const tip = label.tip ?? label.anchor;
  const dx = label.center.x - tip.x;
  const dy = label.center.y - tip.y;
  const len = Math.hypot(dx, dy) || 1;
  const endInset = Math.min(len, 13 * unit);
  const startInset = label.tip ? 0 : Math.min(len, 9 * unit);
  return (
    <g pointerEvents="none" aria-hidden="true">
      {label.leader && len > startInset + endInset && (
        <line
          x1={tip.x + (dx / len) * startInset}
          y1={tip.y + (dy / len) * startInset}
          x2={label.center.x - (dx / len) * endInset}
          y2={label.center.y - (dy / len) * endInset}
          stroke={label.color}
          strokeWidth={1.1 * unit}
          strokeOpacity={0.75}
        />
      )}
      <text
        data-scene-label={label.name}
        x={label.center.x}
        y={label.center.y + 5 * unit}
        textAnchor="middle"
        fill={label.color}
        style={symbolStyle(unit, label.size)}
      >
        {label.name}
      </text>
    </g>
  );
}

export default function InscribedAngleScene({
  step,
  lang = "zh",
  compact = false,
  angles = INITIAL_INSCRIBED_ANGLES,
  onAnglesChange,
  onInteractionStart,
}: InscribedAngleSceneProps) {
  const current = Number.isFinite(step) ? clamp(Math.floor(step), 0, 3) : 0;
  const g = computeInscribedAngleGeometry(angles, INSCRIBED_CENTER, INSCRIBED_RADIUS);
  const { O, R, A, B, C, T, CPrime } = g;

  const svgRef = useRef<SVGSVGElement>(null);
  const dragRef = useRef<Drag | null>(null);
  const latestAngles = useRef(angles);
  latestAngles.current = angles;
  const [dragging, setDragging] = useState(false);
  const [screenSize, setScreenSize] = useState({
    width: compact ? 360 : 760,
    height: compact ? 360 : 450,
  });

  const frame = compact
    ? { x: 150, y: -5, width: 460, height: 460 }
    : { x: 0, y: 0, width: 760, height: 450 };
  const ratio = frame.width / frame.height;
  const drawingWidth = Math.max(1, Math.min(screenSize.width, screenSize.height * ratio));
  const unit = frame.width / drawingWidth;

  const inscribedRadius = Math.min(
    28 * unit,
    distance(C, A) * 0.42,
    distance(C, B) * 0.42
  );
  const centralRadius = (g.cOnMinorArc ? 32 : 28) * unit;

  const inscribedPath = g.buildInscribedSectorPath(inscribedRadius);
  const centralPath = g.buildCentralSectorPath(centralRadius);

  // Thales right-angle square when θ ≈ 180° (φ ≈ 90°)
  let rightAnglePts: string | null = null;
  if (g.isSemicircle) {
    const caLen = distance(C, A) || 1;
    const cbLen = distance(C, B) || 1;
    const uA = { x: (A.x - C.x) / caLen, y: (A.y - C.y) / caLen };
    const uB = { x: (B.x - C.x) / cbLen, y: (B.y - C.y) / cbLen };
    const sq = Math.min(14 * unit, caLen * 0.25, cbLen * 0.25);
    const p1 = { x: C.x + uA.x * sq, y: C.y + uA.y * sq };
    const p2 = { x: p1.x + uB.x * sq, y: p1.y + uB.y * sq };
    const p3 = { x: C.x + uB.x * sq, y: C.y + uB.y * sq };
    rightAnglePts = `${p1.x},${p1.y} ${p2.x},${p2.y} ${p3.x},${p3.y}`;
  }

  const phiNeedsLeader = Math.min(distance(C, A), distance(C, B)) < 46 * unit;
  const cDir = radians(g.angleC);
  const phiPos = phiNeedsLeader
    ? { x: C.x - 36 * unit * Math.cos(cDir), y: C.y - 36 * unit * Math.sin(cDir) }
    : {
        x: C.x + (inscribedRadius + 18 * unit) * Math.cos(g.inscribedBisectorRad),
        y: C.y + (inscribedRadius + 18 * unit) * Math.sin(g.inscribedBisectorRad),
      };
  const phiTip = {
    x: C.x + inscribedRadius * 0.78 * Math.cos(g.inscribedBisectorRad),
    y: C.y + inscribedRadius * 0.78 * Math.sin(g.inscribedBisectorRad),
  };

  const thetaPos = {
    x: O.x + (centralRadius + 18 * unit) * Math.cos(g.centralBisectorRad),
    y: O.y + (centralRadius + 18 * unit) * Math.sin(g.centralBisectorRad),
  };
  const thetaTip = {
    x: O.x + centralRadius * 0.85 * Math.cos(g.centralBisectorRad),
    y: O.y + centralRadius * 0.85 * Math.sin(g.centralBisectorRad),
  };

  const tDir = cDir + Math.PI;
  const nearEndpoint = Math.min(distance(T, A), distance(T, B)) < 36 * unit;
  const preferredT = nearEndpoint
    ? { x: T.x - 28 * unit * Math.sin(tDir), y: T.y + 28 * unit * Math.cos(tDir) }
    : { x: T.x + 24 * unit * Math.cos(tDir), y: T.y + 24 * unit * Math.sin(tDir) };

  const captionY = frame.y + frame.height - 10 * unit;

  const phiSpec: LabelSpec = {
    name: "φ",
    anchor: C,
    preferred: phiPos,
    color: colors.inscribed,
    size: 17,
    tip: phiTip,
    forceLeader: phiNeedsLeader,
  };
  const thetaSpec: LabelSpec = {
    name: "θ",
    anchor: O,
    preferred: thetaPos,
    color: colors.central,
    size: 17,
    tip: thetaTip,
  };
  const tSpec: LabelSpec = {
    name: "T",
    anchor: T,
    preferred: preferredT,
    color: colors.diameter,
    size: 16,
    forceLeader: nearEndpoint,
  };
  const cPrimeSpec: LabelSpec = {
    name: "C′",
    anchor: CPrime,
    preferred: {
      x: CPrime.x + 23 * unit * Math.cos(g.centralBisectorRad),
      y: CPrime.y + 23 * unit * Math.sin(g.centralBisectorRad),
    },
    color: colors.cyclic,
    size: 15,
  };

  const specs: LabelSpec[] = [
    {
      name: "A",
      anchor: A,
      preferred: {
        x: A.x + 24 * unit * Math.cos(radians(g.angleA)),
        y: A.y + 24 * unit * Math.sin(radians(g.angleA)),
      },
      color: colors.pointAB,
      size: 18,
    },
    {
      name: "B",
      anchor: B,
      preferred: {
        x: B.x + 24 * unit * Math.cos(radians(g.angleB)),
        y: B.y + 24 * unit * Math.sin(radians(g.angleB)),
      },
      color: colors.pointAB,
      size: 18,
    },
    {
      name: "C",
      anchor: C,
      preferred: {
        x: C.x + 26 * unit * Math.cos(cDir),
        y: C.y + 26 * unit * Math.sin(cDir),
      },
      color: colors.pointC,
      size: 18,
    },
    {
      name: "O",
      anchor: O,
      preferred: {
        x: O.x - 22 * unit * Math.cos(g.centralBisectorRad),
        y: O.y - 22 * unit * Math.sin(g.centralBisectorRad),
      },
      color: colors.circle,
      size: 16,
    },
    ...(current >= 1 ? [phiSpec] : []),
    ...(current >= 2 ? [thetaSpec] : []),
    ...(current >= 2 && g.cOnMinorArc ? [cPrimeSpec] : []),
    ...(current >= 3 ? [tSpec] : []),
  ];

  const obstacles = [
    { point: A, radius: 8 },
    { point: B, radius: 8 },
    { point: C, radius: 9 },
    { point: O, radius: 5 },
    ...(current >= 3 ? [{ point: T, radius: 7 }] : []),
    ...(current >= 2 && g.cOnMinorArc ? [{ point: CPrime, radius: 6 }] : []),
  ];

  const labels = layoutLabels(
    specs,
    obstacles,
    {
      left: frame.x,
      right: frame.x + frame.width,
      top: frame.y,
      bottom: frame.y + frame.height,
    },
    unit,
    current >= 1
      ? {
          left: O.x - 190 * unit,
          right: O.x + 190 * unit,
          top: captionY - 18 * unit,
          bottom: captionY + 6 * unit,
        }
      : undefined
  );
  const hiddenLabel = (spec: LabelSpec): PlacedLabel => ({
    ...spec,
    center: spec.preferred,
    leader: !!spec.forceLeader,
  });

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
      if (event.target instanceof Element && event.target.closest(".inscribed-hit")) {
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

  function pointerAngleDeg(clientX: number, clientY: number): number | null {
    const svg = svgRef.current;
    const matrix = svg?.getScreenCTM();
    if (!svg || !matrix) return null;
    try {
      const pt = svg.createSVGPoint();
      pt.x = clientX;
      pt.y = clientY;
      const p = pt.matrixTransform(matrix.inverse());
      if (!Number.isFinite(p.x) || !Number.isFinite(p.y) || Math.hypot(p.x - O.x, p.y - O.y) < 1e-6) {
        return null;
      }
      return normalizeAngle360(degrees(Math.atan2(p.y - O.y, p.x - O.x)));
    } catch {
      return null;
    }
  }

  function updateHandle(handle: HandleName, deg: number) {
    const next = resolveDraggedCircleAngle(handle, deg, latestAngles.current);
    latestAngles.current = next;
    onAnglesChange(next);
  }

  function startDrag(event: PointerEvent<SVGGElement>, handle: HandleName) {
    if (dragRef.current || (event.pointerType === "mouse" && event.button !== 0)) return;
    onInteractionStart?.();
    const pointer = pointerAngleDeg(event.clientX, event.clientY);
    if (pointer === null) return;
    event.preventDefault();
    event.currentTarget.focus({ preventScroll: true });
    try {
      event.currentTarget.setPointerCapture(event.pointerId);
    } catch {
      return;
    }
    const currentDeg =
      handle === "A"
        ? latestAngles.current.angleA
        : handle === "B"
          ? latestAngles.current.angleB
          : latestAngles.current.angleC;
    dragRef.current = {
      handle,
      pointerId: event.pointerId,
      angleOffset: currentDeg - pointer,
    };
    setDragging(true);
  }

  function moveDrag(event: PointerEvent<SVGGElement>) {
    const drag = dragRef.current;
    if (!drag || drag.pointerId !== event.pointerId) return;
    const pointer = pointerAngleDeg(event.clientX, event.clientY);
    if (pointer === null) return;
    updateHandle(drag.handle, pointer + drag.angleOffset);
  }

  function endDrag(event: PointerEvent<SVGGElement>) {
    if (dragRef.current?.pointerId !== event.pointerId) return;
    dragRef.current = null;
    setDragging(false);
    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId);
    }
  }

  function moveWithKeyboard(event: KeyboardEvent<SVGGElement>, handle: HandleName) {
    if (dragRef.current) return;
    const dirs: Record<string, number> = {
      ArrowRight: 1,
      ArrowUp: -1,
      ArrowLeft: -1,
      ArrowDown: 1,
    };
    if (!(event.key in dirs)) return;
    event.preventDefault();
    onInteractionStart?.();
    const cur =
      handle === "A"
        ? latestAngles.current.angleA
        : handle === "B"
          ? latestAngles.current.angleB
          : latestAngles.current.angleC;
    updateHandle(handle, cur + dirs[event.key] * (event.shiftKey ? 10 : 2));
  }

  const shown = (at: number): CSSProperties => ({
    opacity: current >= at ? 1 : 0,
    pointerEvents: "none",
  });
  const lineStyle = (at: number): CSSProperties => ({
    strokeDashoffset: current >= at ? 0 : 1,
  });

  const centralStr = `${fmt(g.centralAngle, 1)}°`;
  const inscribedStr = `${fmt(g.inscribedAngle, 1)}°`;
  const majorPhiStr = `${fmt(g.majorArcInscribedAngle, 1)}°`;

  const ariaLabel =
    lang === "zh"
      ? `圓周角定理：圓心角 θ = ${centralStr}，圓周角 φ = ${inscribedStr}，可自由拖曳 A、B、C 三點繞整圓移動。`
      : `Inscribed Angle Theorem: central angle θ = ${centralStr}, inscribed angle φ = ${inscribedStr}. Drag A, B, or C around the entire circle.`;

  const handles: { name: HandleName; point: Point; color: string; rOuter: number }[] = [
    { name: "A", point: A, color: colors.pointAB, rOuter: 7.5 },
    { name: "B", point: B, color: colors.pointAB, rOuter: 7.5 },
    { name: "C", point: C, color: colors.pointC, rOuter: 8.5 },
  ];

  return (
    <svg
      ref={svgRef}
      className="inscribed-scene"
      data-dragging={dragging ? "true" : "false"}
      data-arc-mode={g.cOnMinorArc ? "minor" : g.isSemicircle ? "semicircle" : "major"}
      viewBox={`${frame.x} ${frame.y} ${frame.width} ${frame.height}`}
      width="100%"
      height="100%"
      preserveAspectRatio="xMidYMid meet"
      role="group"
      aria-label={ariaLabel}
      xmlns="http://www.w3.org/2000/svg"
      style={{ display: "block", width: "100%", height: "100%", overflow: "visible" }}
    >
      <style>{`
        .inscribed-scene .inscribed-layer { transition: opacity 420ms ease; }
        .inscribed-scene .inscribed-line { transition: stroke-dashoffset 680ms cubic-bezier(.22,1,.36,1); }
        .inscribed-scene[data-dragging="true"] .inscribed-line { transition: none; }
        .inscribed-scene .inscribed-handle { cursor: grab; outline: none; user-select: none; touch-action: none; }
        .inscribed-scene .inscribed-handle:active { cursor: grabbing; }
        .inscribed-scene .inscribed-hit { touch-action: none; }
        .inscribed-scene .inscribed-focus { opacity: 0; }
        .inscribed-scene .inscribed-handle:focus-visible .inscribed-focus { opacity: 1; }
        @media (prefers-reduced-motion: reduce) {
          .inscribed-scene * { transition-duration: 0.01ms !important; animation-duration: 0.01ms !important; }
        }
      `}</style>

      <g aria-hidden="true" pointerEvents="none">
        {/* Main circle */}
        <circle
          cx={O.x}
          cy={O.y}
          r={R}
          fill="#ffffff"
          fillOpacity={0.55}
          stroke={colors.circle}
          strokeOpacity={0.78}
          strokeWidth={2 * unit}
        />

        {/* Chord AB */}
        <line
          x1={A.x}
          y1={A.y}
          x2={B.x}
          y2={B.y}
          stroke={colors.ink}
          strokeOpacity={0.7}
          strokeWidth={1.8 * unit}
          strokeDasharray={g.isSemicircle ? `${6 * unit} ${4 * unit}` : undefined}
        />

        {/* Cyclic Quadrilateral supplementary ghost helper when C crosses onto minor arc */}
        {g.cOnMinorArc && (
          <g className="inscribed-layer" style={shown(2)} data-cyclic-quad="true">
            <line
              x1={CPrime.x}
              y1={CPrime.y}
              x2={A.x}
              y2={A.y}
              stroke={colors.cyclic}
              strokeWidth={1.4 * unit}
              strokeOpacity={0.55}
              strokeDasharray={`${5 * unit} ${4 * unit}`}
            />
            <line
              x1={CPrime.x}
              y1={CPrime.y}
              x2={B.x}
              y2={B.y}
              stroke={colors.cyclic}
              strokeWidth={1.4 * unit}
              strokeOpacity={0.55}
              strokeDasharray={`${5 * unit} ${4 * unit}`}
            />
            <circle
              cx={CPrime.x}
              cy={CPrime.y}
              r={4.2 * unit}
              fill={colors.paper}
              stroke={colors.cyclic}
              strokeWidth={1.8 * unit}
            />
            <SceneLabel label={labels["C′"] ?? hiddenLabel(cPrimeSpec)} unit={unit} />
          </g>
        )}

        {/* Step 3 diameter CT */}
        <g className="inscribed-layer" style={shown(3)}>
          <line
            data-diameter="CT"
            x1={C.x}
            y1={C.y}
            x2={T.x}
            y2={T.y}
            stroke={colors.diameter}
            strokeWidth={1.7 * unit}
            strokeOpacity={0.82}
            strokeDasharray={`${5 * unit} ${4 * unit}`}
          />
        </g>

        {/* Center O */}
        <circle cx={O.x} cy={O.y} r={8.5 * unit} fill={colors.circle} fillOpacity={0.14} />
        <circle data-center="O" cx={O.x} cy={O.y} r={4 * unit} fill={colors.circle} />
        <SceneLabel label={labels.O} unit={unit} />

        {/* Step 1: Inscribed angle φ = ∠ACB */}
        <g className="inscribed-layer" style={shown(1)}>
          {[A, B].map((pt, i) => (
            <line
              key={i}
              x1={C.x}
              y1={C.y}
              x2={pt.x}
              y2={pt.y}
              pathLength={1}
              stroke={colors.inscribed}
              strokeWidth={2.2 * unit}
              strokeOpacity={0.95}
              strokeLinecap="round"
              strokeDasharray="1 1"
              className="inscribed-line"
              style={lineStyle(1)}
            />
          ))}
          <path
            data-inscribed-angle={Math.round(g.inscribedAngle * 1e6) / 1e6}
            d={inscribedPath}
            fill={colors.inscribed}
            fillOpacity={0.22}
            stroke={colors.inscribed}
            strokeWidth={1.9 * unit}
            strokeLinejoin="round"
          />
          {rightAnglePts && (
            <polyline
              points={rightAnglePts}
              fill="none"
              stroke={colors.inscribed}
              strokeWidth={2 * unit}
            />
          )}
          <SceneLabel label={labels["φ"] ?? hiddenLabel(phiSpec)} unit={unit} />
        </g>

        {/* Step 2: Central angle θ = ∠AOB and bold intercepted arc */}
        <g className="inscribed-layer" style={shown(2)}>
          {[A, B].map((pt, i) => (
            <line
              key={i}
              x1={O.x}
              y1={O.y}
              x2={pt.x}
              y2={pt.y}
              pathLength={1}
              stroke={colors.central}
              strokeWidth={2 * unit}
              strokeOpacity={0.9}
              strokeLinecap="round"
              strokeDasharray="1 1"
              className="inscribed-line"
              style={lineStyle(2)}
            />
          ))}
          <path
            data-intercepted-arc="AB"
            d={g.interceptedArcPath}
            pathLength={1}
            fill="none"
            stroke={colors.central}
            strokeWidth={4.2 * unit}
            strokeLinecap="round"
            strokeDasharray="1 1"
            className="inscribed-line"
            style={lineStyle(2)}
          />
          <path
            data-central-angle={Math.round(g.centralAngle * 1e6) / 1e6}
            d={centralPath}
            fill={colors.central}
            fillOpacity={0.2}
            stroke={colors.central}
            strokeWidth={1.9 * unit}
            strokeLinejoin="round"
          />
          <SceneLabel label={labels["θ"] ?? hiddenLabel(thetaSpec)} unit={unit} />
        </g>

        {/* Step 3 diameter endpoint T */}
        <g className="inscribed-layer" style={shown(3)}>
          <circle
            data-diameter-point="T"
            cx={T.x}
            cy={T.y}
            r={6 * unit}
            fill={colors.paper}
            stroke={colors.diameter}
            strokeWidth={2 * unit}
          />
          <SceneLabel label={labels.T ?? hiddenLabel(tSpec)} unit={unit} />
        </g>

        {/* Live Dynamic Readout Strip (NEVER static hardcoded degrees!) */}
        <g className="inscribed-layer" style={shown(1)}>
          <text
            x={O.x}
            y={captionY}
            textAnchor="middle"
            fill={colors.ink}
            style={captionStyle(unit, 13)}
          >
            <tspan fill={colors.inscribed}>φ = {inscribedStr}</tspan>
            {current >= 2 && (
              <>
                <tspan fill={colors.muted}> · </tspan>
                <tspan fill={colors.central}>
                  {g.cOnMinorArc
                    ? lang === "zh"
                      ? `優圓心角 θ = ${centralStr}`
                      : `Reflex θ = ${centralStr}`
                    : `θ = ${centralStr}`}
                </tspan>
                <tspan fill={colors.muted}> · </tspan>
                <tspan fill={colors.ink}>
                  {g.cOnMinorArc
                    ? `θ = 2φ & φ + ${majorPhiStr} = 180°`
                    : "θ = 2φ"}
                </tspan>
              </>
            )}
          </text>
        </g>
      </g>

      {/* Draggable Handles for ALL THREE vertices A, B, C across the entire 360° circle */}
      {handles.map(h => (
        <g
          key={h.name}
          className="inscribed-handle"
          role="slider"
          tabIndex={0}
          aria-label={
            lang === "zh"
              ? `圓周頂點 ${h.name}，可自由拖曳繞整圓移動`
              : `Circle vertex ${h.name}, drag smoothly anywhere along the circle`
          }
          aria-valuemin={0}
          aria-valuemax={360}
          aria-valuenow={Math.round(
            h.name === "A" ? g.angleA : h.name === "B" ? g.angleB : g.angleC
          )}
          onPointerDown={e => startDrag(e, h.name)}
          onPointerMove={moveDrag}
          onPointerUp={endDrag}
          onPointerCancel={endDrag}
          onLostPointerCapture={endDrag}
          onKeyDown={e => moveWithKeyboard(e, h.name)}
        >
          <circle
            className="inscribed-hit"
            cx={h.point.x}
            cy={h.point.y}
            r={24 * unit}
            fill="transparent"
            pointerEvents="all"
          />
          <circle
            className="inscribed-focus"
            cx={h.point.x}
            cy={h.point.y}
            r={13 * unit}
            fill="none"
            stroke={h.color}
            strokeWidth={2 * unit}
            pointerEvents="none"
          />
          <circle
            cx={h.point.x}
            cy={h.point.y}
            r={h.rOuter * unit}
            fill={colors.paper}
            stroke={h.color}
            strokeWidth={2.4 * unit}
            pointerEvents="none"
          />
          <circle
            data-circle-point={h.name}
            cx={h.point.x}
            cy={h.point.y}
            r={3.8 * unit}
            fill={h.color}
            pointerEvents="none"
          />
          <SceneLabel label={labels[h.name]} unit={unit} />
        </g>
      ))}
    </svg>
  );
}
