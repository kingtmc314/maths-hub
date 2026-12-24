import { Minus, Move, Plus, RotateCcw } from "lucide-react";
import { PointerEvent, useEffect, useMemo, useRef, useState } from "react";
import { getCopy } from "@/lib/copy";
import type { Locale } from "@/lib/locale";
import type { Optimisation, ParsedConstraint, Rational, SolveResult } from "@/lib/linear-programming";
import {
  addRational, compareRational, constraintNumbers, equalRational, evaluateExpression,
  formatExactNumber, latexForExpression, latexRational, multiplyRational,
  pointLatex, rational, subtractRational, variableLatex,
} from "@/lib/linear-programming";
import { interpolateLevel, objectiveIntercepts, objectiveLevelRange, objectiveLineNumbers, teachingLevelRange } from "@/lib/objective-level";
import MathExpression from "./MathExpression";
import ObjectiveLevelControls from "./ObjectiveLevelControls";
import FixedObjectiveControls, { getFixedObjectiveCopy } from "./FixedObjectiveControls";
import { displayedObjectiveLevel, fixedObjectiveState, type FixedObjective } from "./fixed-objective";

interface CoordinateGraphProps {
  result: SolveResult;
  locale: Locale;
  objectiveName: string;
  optimisation: Optimisation;
  fixedObjective?: FixedObjective;
  integerMode?: boolean;
}

const colours = ["#3B5BDB", "#E8590C", "#0CA678", "#7950F2", "#D97706", "#0891B2"];
const WIDTH = 560;
const HEIGHT = 420;
const ZERO = rational(0n);
const OBJECTIVE_COLOUR = "#7E22CE";

type XY = { x: number; y: number };
interface Domain {
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
  rangeX: number;
  rangeY: number;
  maxOffsetX: number;
  maxOffsetY: number;
}

export function vertexNameLatex(index: number): string {
  return index < 26 ? String.fromCharCode(65 + index) : `V_{${index + 1}}`;
}

function lineSegment(item: { a: number; b: number; rhs: number }, domain: Domain) {
  const candidates: XY[] = [];
  const add = (point: XY) => {
    if (
      Number.isFinite(point.x) && Number.isFinite(point.y) &&
      point.x >= domain.minX - 1e-7 * Math.max(1, domain.rangeX) &&
      point.x <= domain.maxX + 1e-7 * Math.max(1, domain.rangeX) &&
      point.y >= domain.minY - 1e-7 * Math.max(1, domain.rangeY) &&
      point.y <= domain.maxY + 1e-7 * Math.max(1, domain.rangeY)
    ) candidates.push(point);
  };
  if (item.b !== 0) {
    add({ x: domain.minX, y: (item.rhs - item.a * domain.minX) / item.b });
    add({ x: domain.maxX, y: (item.rhs - item.a * domain.maxX) / item.b });
  }
  if (item.a !== 0) {
    add({ x: (item.rhs - item.b * domain.minY) / item.a, y: domain.minY });
    add({ x: (item.rhs - item.b * domain.maxY) / item.a, y: domain.maxY });
  }
  const unique = candidates.filter((point, index) =>
    candidates.findIndex(candidate => Math.abs(candidate.x - point.x) < 1e-6 * Math.max(1, domain.rangeX) && Math.abs(candidate.y - point.y) < 1e-6 * Math.max(1, domain.rangeY)) === index,
  );
  return unique.length ? [unique[0], unique[1] ?? unique[0]] : null;
}

function feasibleSideArrow(constraint: ParsedConstraint, variables: [string, string], segment: XY[], rangeY: number, index: number) {
  if (constraint.comparator === "=") return null;
  const { a, b } = constraintNumbers(constraint, variables);
  const magnitude = Math.hypot(a, b);
  if (magnitude === 0) return null;
  const fraction = 0.32 + (index % 3) * 0.18;
  const anchor = {
    x: segment[0].x + (segment[1].x - segment[0].x) * fraction,
    y: segment[0].y + (segment[1].y - segment[0].y) * fraction,
  };
  const length = rangeY * 0.095;
  return { start: anchor, end: { x: anchor.x - (a / magnitude) * length, y: anchor.y - (b / magnitude) * length } };
}

function niceTickGap(range: number) {
  const raw = range / 7;
  const magnitude = 10 ** Math.floor(Math.log10(Math.max(raw, 0.0001)));
  const factor = raw / magnitude;
  return (factor <= 1 ? 1 : factor <= 2 ? 2 : factor <= 5 ? 5 : 10) * magnitude;
}

function ticksFor(minimum: number, maximum: number, gap: number) {
  const count = Math.min(40, Math.floor((maximum - minimum) / gap) + 3);
  return Array.from({ length: count }, (_, index) => Math.ceil(minimum / gap) * gap + index * gap)
    .filter(tick => tick >= minimum - 1e-8 && tick <= maximum + 1e-8);
}

type DragState =
  | { kind: "pan"; pointerId: number; start: XY; pan: XY }
  | { kind: "objective"; pointerId: number; start: XY; level: Rational; normal: { a: number; b: number }; span: number };

export default function CoordinateGraph({
  result,
  locale,
  objectiveName,
  optimisation,
  fixedObjective,
  integerMode = false,
}: CoordinateGraphProps) {
  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const [showObjective, setShowObjective] = useState(true);
  const [level, setLevel] = useState<Rational>(ZERO);
  const isFixedMode = fixedObjective !== undefined;
  const displayedLevel = displayedObjectiveLevel(level, fixedObjective);
  const fixedState = isFixedMode ? fixedObjectiveState(result, displayedLevel) : null;
  const fixedCopy = getFixedObjectiveCopy(locale);
  const dragging = useRef<DragState | null>(null);
  const svgRef = useRef<SVGSVGElement>(null);
  const boundsKey = `${result.bounds.minX}:${result.bounds.maxX}:${result.bounds.minY}:${result.bounds.maxY}`;
  const copy = getCopy(locale).graph;
  const modelKey = `${latexForExpression(result.objective)}|${result.variables.join(",")}|${result.constraints.map(item => item.raw).join(";")}|${result.isReady}`;

  const range = useMemo(() => {
    if (!result.objective) return { min: ZERO, max: ZERO };
    const raw = objectiveLevelRange(result.objective, result.variables, result.bounds);
    return teachingLevelRange(raw.min, raw.max);
  }, [result.objective, result.variables, result.bounds]);

  const initialLevel = useMemo(() => {
    if (!result.objective) return ZERO;
    const values = result.vertices.map(point => evaluateExpression(result.objective!, point, result.variables));
    if (!values.length) return interpolateLevel(range.min, range.max, 500);
    const minimum = values.reduce((a, b) => (compareRational(a, b) < 0 ? a : b));
    const maximum = values.reduce((a, b) => (compareRational(a, b) > 0 ? a : b));
    return interpolateLevel(minimum, maximum, 500);
  }, [result.objective, result.vertices, result.variables, range]);

  useEffect(() => {
    setZoom(1);
    setPan({ x: 0, y: 0 });
    dragging.current = null;
  }, [boundsKey]);
  useEffect(() => {
    if (!isFixedMode) setLevel(initialLevel);
    dragging.current = null;
  }, [modelKey, isFixedMode]);

  // Enforce STRICT 1:1 mathematical aspect ratio (pxPerUnitX === pxPerUnitY)
  // so perpendicular lines, 45° slopes, and normal vectors are geometrically true!
  const domain = useMemo<Domain>(() => {
    const aspect = WIDTH / HEIGHT;
    const baseSpanY = result.bounds.span;
    const baseSpanX = baseSpanY * aspect;
    const rangeY = baseSpanY / zoom;
    const rangeX = rangeY * aspect;
    const maxOffsetX = Math.max(0, baseSpanX - rangeX);
    const maxOffsetY = Math.max(0, baseSpanY - rangeY);
    const offsetX = Math.min(maxOffsetX, Math.max(-baseSpanX * 0.5, pan.x));
    const offsetY = Math.min(maxOffsetY, Math.max(-baseSpanY * 0.5, pan.y));
    // Keep x-axis anchored cleanly at minX when minX === 0, otherwise center horizontally
    const baseMinX = result.bounds.minX === 0
      ? -baseSpanX * 0.04
      : (result.bounds.minX + result.bounds.maxX) / 2 - baseSpanX / 2;
    const baseMinY = result.bounds.minY === 0
      ? -baseSpanY * 0.06
      : (result.bounds.minY + result.bounds.maxY) / 2 - baseSpanY / 2;
    return {
      minX: baseMinX + offsetX,
      maxX: baseMinX + offsetX + rangeX,
      minY: baseMinY + offsetY,
      maxY: baseMinY + offsetY + rangeY,
      rangeX,
      rangeY,
      maxOffsetX,
      maxOffsetY,
    };
  }, [pan.x, pan.y, result.bounds, zoom]);

  const toSvg = (point: XY) => ({
    x: ((point.x - domain.minX) / domain.rangeX) * WIDTH,
    y: HEIGHT - ((point.y - domain.minY) / domain.rangeY) * HEIGHT,
  });
  const inDomain = (point: XY) =>
    point.x >= domain.minX && point.x <= domain.maxX && point.y >= domain.minY && point.y <= domain.maxY;

  const svgPosition = (event: PointerEvent) => {
    const matrix = svgRef.current?.getScreenCTM();
    if (!matrix) return null;
    const point = new DOMPoint(event.clientX, event.clientY).matrixTransform(matrix.inverse());
    return { x: point.x, y: point.y };
  };

  const polygonPoints = result.feasiblePolygon.map(toSvg).map(point => `${point.x},${point.y}`).join(" ");
  const tickGap = niceTickGap(domain.rangeY);
  const xTicks = ticksFor(domain.minX, domain.maxX, tickGap);
  const yTicks = ticksFor(domain.minY, domain.maxY, tickGap);
  const zeroVisibleX = domain.minX <= 0 && domain.maxX >= 0;
  const zeroVisibleY = domain.minY <= 0 && domain.maxY >= 0;
  const axisX = zeroVisibleX ? toSvg({ x: 0, y: 0 }).x : 16;
  const axisY = zeroVisibleY ? toSvg({ x: 0, y: 0 }).y : HEIGHT - 16;

  const objectiveNumbers = result.objective && displayedLevel !== null
    ? objectiveLineNumbers(result.objective, result.variables, displayedLevel) : null;
  const hasObjectiveLine = Boolean(result.isReady && objectiveNumbers);
  const movable = !isFixedMode && hasObjectiveLine;
  const objectiveSegment = hasObjectiveLine && objectiveNumbers ? lineSegment(objectiveNumbers, domain) : null;
  const equation = displayedLevel === null ? "" : `${objectiveName} = ${latexForExpression(result.objective)} = ${latexRational(displayedLevel)}`;
  const intercepts = hasObjectiveLine && result.objective && displayedLevel !== null
    ? objectiveIntercepts(result.objective, result.variables, displayedLevel) : [];

  // Unified collision-avoidance placement for vertices, objective equation pill, and intercepts
  const placedLabels = useMemo(() => {
    type Rect = { x: number; y: number; w: number; h: number };
    const pad = 4;
    const boxes: Rect[] = [
      // Reserve top-right drag hint pill so labels never collide with it
      { x: WIDTH - 196, y: 4, w: 192, h: 30 },
    ];
    // Reserve small keep-out halos around vertex dots & origin
    const visibleVertices = result.vertices.filter(inDomain);
    const vertexPositions = visibleVertices.map(point => ({
      point,
      index: result.vertices.indexOf(point),
      pos: toSvg(point),
    }));

    const overlaps = (a: Rect, margin = 3) =>
      boxes.some(
        b =>
          a.x < b.x + b.w - margin &&
          a.x + a.w - margin > b.x &&
          a.y < b.y + b.h - margin &&
          a.y + a.h - margin > b.y,
      );

    const clampRect = (x: number, y: number, w: number, h: number): Rect => ({
      x: Math.max(pad, Math.min(WIDTH - w - pad, x)),
      y: Math.max(pad, Math.min(HEIGHT - h - pad, y)),
      w,
      h,
    });

    // Compute centroid of feasible polygon in SVG space to push vertex labels cleanly outward
    const polyPts = result.feasiblePolygon.map(toSvg);
    const centroid = polyPts.length
      ? {
          x: polyPts.reduce((s, p) => s + p.x, 0) / polyPts.length,
          y: polyPts.reduce((s, p) => s + p.y, 0) / polyPts.length,
        }
      : { x: WIDTH / 2, y: HEIGHT / 2 };

    const scoreVertexBox = (rect: Rect, pos: XY) => {
      let score = 0;
      if (overlaps(rect, 2)) score += 500;
      const cx = rect.x + rect.w / 2;
      const cy = rect.y + rect.h / 2;
      // Prefer moving outward from feasible polygon centroid
      const outX = pos.x - centroid.x;
      const outY = pos.y - centroid.y;
      const lblX = cx - pos.x;
      const lblY = cy - pos.y;
      const dot = outX * lblX + outY * lblY;
      if (dot < 0) score += 28;
      // Avoid crossing the y-axis or x-axis lines if avoidable
      if (zeroVisibleX && rect.x < axisX + 3 && rect.x + rect.w > axisX - 3) score += 22;
      if (zeroVisibleY && rect.y < axisY + 3 && rect.y + rect.h > axisY - 3) score += 22;
      // Avoid covering other vertex dots
      for (const other of vertexPositions) {
        if (
          other.pos.x >= rect.x - 6 &&
          other.pos.x <= rect.x + rect.w + 6 &&
          other.pos.y >= rect.y - 6 &&
          other.pos.y <= rect.y + rect.h + 6
        ) {
          score += 120;
        }
      }
      return score;
    };

    const vertices = vertexPositions.map(({ point, index, pos }) => {
      const hasFrac = point.exactX.denominator !== 1n || point.exactY.denominator !== 1n;
      const w = hasFrac ? 128 : 96;
      const h = hasFrac ? 38 : 30;
      const rawCandidates = [
        { x: pos.x + 12, y: pos.y - h - 6 },
        { x: pos.x + 12, y: pos.y - h / 2 },
        { x: pos.x + 12, y: pos.y + 8 },
        { x: pos.x - w - 10, y: pos.y - h - 6 },
        { x: pos.x - w - 10, y: pos.y + 8 },
        { x: pos.x - w / 2, y: pos.y - h - 12 },
        { x: pos.x - w / 2, y: pos.y + 12 },
      ].map(c => clampRect(c.x, c.y, w, h));

      rawCandidates.sort((a, b) => scoreVertexBox(a, pos) - scoreVertexBox(b, pos));
      const chosen = rawCandidates[0];
      boxes.push(chosen);
      return { point, index, pos, box: chosen };
    });

    // Place objective equation pill along the objective line without colliding with vertices or hint
    let objectiveBox: Rect | null = null;
    if (showObjective && objectiveSegment && objectiveNumbers) {
      const start = toSvg(objectiveSegment[0]);
      const end = toSvg(objectiveSegment[1]);
      const segDx = end.x - start.x;
      const segDy = end.y - start.y;
      const segLen = Math.hypot(segDx, segDy) || 1;
      const nx = -segDy / segLen;
      const ny = segDx / segLen;
      const w = 198;
      const h = 34;

      const candidates: Rect[] = [];
      for (const frac of [0.56, 0.34, 0.72, 0.22, 0.82]) {
        const ax = start.x + segDx * frac;
        const ay = start.y + segDy * frac;
        candidates.push(clampRect(ax + nx * 22 - w / 2, ay + ny * 22 - h / 2, w, h));
        candidates.push(clampRect(ax - nx * 22 - w / 2, ay - ny * 22 - h / 2, w, h));
      }
      const scoreObj = (rect: Rect) => {
        let s = overlaps(rect, 2) ? 500 : 0;
        const cx = rect.x + rect.w / 2;
        const cy = rect.y + rect.h / 2;
        const distCentroid = Math.hypot(cx - centroid.x, cy - centroid.y);
        // Slightly prefer keeping label near center-right outside dense interior
        if (distCentroid < 55) s += 35;
        for (const v of vertexPositions) {
          if (v.pos.x >= rect.x - 8 && v.pos.x <= rect.x + rect.w + 8 && v.pos.y >= rect.y - 8 && v.pos.y <= rect.y + rect.h + 8) {
            s += 150;
          }
        }
        return s;
      };
      candidates.sort((a, b) => scoreObj(a) - scoreObj(b));
      objectiveBox = candidates[0];
      boxes.push(objectiveBox);
    }

    // Place intercept badges (I_1 on x-axis, I_2 on y-axis) cleanly away from axes, vertices & objective label
    const placedIntercepts: Array<{ axis: "x" | "y"; point: typeof intercepts[number]["point"]; pos: XY; box: Rect }> = [];
    if (showObjective) {
      const visible = intercepts.filter(({ point }) => inDomain(point));
      visible.forEach(({ axis, point }, idx) => {
        if (
          visible.findIndex(
            item => equalRational(item.point.exactX, point.exactX) && equalRational(item.point.exactY, point.exactY),
          ) !== idx
        ) {
          return;
        }
        const pos = toSvg(point);
        const hasFrac = point.exactX.denominator !== 1n || point.exactY.denominator !== 1n;
        const w = hasFrac ? 124 : 104;
        const h = hasFrac ? 36 : 28;
        const candidates =
          axis === "x"
            ? [
                clampRect(pos.x + 8, pos.y - h - 8, w, h),
                clampRect(pos.x - w - 8, pos.y - h - 8, w, h),
                clampRect(pos.x + 8, pos.y + 8, w, h),
                clampRect(pos.x - w / 2, pos.y - h - 14, w, h),
              ]
            : [
                clampRect(pos.x + 12, pos.y - h - 6, w, h),
                clampRect(pos.x + 12, pos.y + 8, w, h),
                clampRect(pos.x + 12, pos.y - h / 2, w, h),
                clampRect(pos.x - w - 8, pos.y - h / 2, w, h),
              ];
        const scoreInt = (rect: Rect) => {
          let s = overlaps(rect, 2) ? 500 : 0;
          if (zeroVisibleY && axis === "x" && rect.y < axisY + 2 && rect.y + rect.h > axisY - 2) s += 45;
          if (zeroVisibleX && axis === "y" && rect.x < axisX + 2 && rect.x + rect.w > axisX - 2) s += 45;
          return s;
        };
        candidates.sort((a, b) => scoreInt(a) - scoreInt(b));
        const chosen = candidates[0];
        boxes.push(chosen);
        placedIntercepts.push({ axis, point, pos, box: chosen });
      });
    }

    return { vertices, objectiveBox, intercepts: placedIntercepts };
  }, [result.vertices, result.feasiblePolygon, domain, showObjective, objectiveSegment, objectiveNumbers, intercepts, axisX, axisY, zeroVisibleX, zeroVisibleY]);

  const changeLevel = (value: Rational) => { setLevel(value); setShowObjective(true); };

  const startPan = (event: PointerEvent<SVGSVGElement>) => {
    if (dragging.current || (event.pointerType === "mouse" && event.button !== 0)) return;
    const start = svgPosition(event);
    if (!start) return;
    event.currentTarget.setPointerCapture(event.pointerId);
    dragging.current = { kind: "pan", pointerId: event.pointerId, start, pan };
  };

  const startObjective = (event: PointerEvent<SVGGElement>) => {
    if (isFixedMode) return;
    event.stopPropagation();
    if (!objectiveNumbers || !svgRef.current || dragging.current || (event.pointerType === "mouse" && event.button !== 0)) return;
    const start = svgPosition(event);
    if (!start) return;
    const low = objectiveLineNumbers(result.objective!, result.variables, range.min)!;
    const high = objectiveLineNumbers(result.objective!, result.variables, range.max)!;
    const span = high.rhs - low.rhs;
    if (!span) return;
    svgRef.current.setPointerCapture(event.pointerId);
    dragging.current = { kind: "objective", pointerId: event.pointerId, start, level, normal: objectiveNumbers, span };
  };

  const drag = (event: PointerEvent<SVGSVGElement>) => {
    const state = dragging.current;
    if (!state || state.pointerId !== event.pointerId) return;
    const point = svgPosition(event);
    if (!point) return;
    const dx = ((point.x - state.start.x) / WIDTH) * domain.rangeX;
    const dy = -((point.y - state.start.y) / HEIGHT) * domain.rangeY;
    if (state.kind === "pan") {
      setPan({
        x: Math.min(domain.maxOffsetX + domain.rangeX * 0.4, Math.max(-domain.rangeX * 0.4, state.pan.x - dx)),
        y: Math.min(domain.maxOffsetY + domain.rangeY * 0.4, Math.max(-domain.rangeY * 0.4, state.pan.y - dy)),
      });
      return;
    }
    if (isFixedMode || !result.objective) return;
    const steps = Math.round(((state.normal.a * dx + state.normal.b * dy) / state.span) * 1000);
    let next = addRational(state.level, multiplyRational(subtractRational(range.max, range.min), rational(BigInt(steps), 1000n)));
    if (compareRational(next, range.min) < 0) next = range.min;
    if (compareRational(next, range.max) > 0) next = range.max;
    const numbers = objectiveLineNumbers(result.objective, result.variables, next);
    if (numbers) {
      const normalLength = Math.hypot((numbers.a * domain.rangeX) / WIDTH, (numbers.b * domain.rangeY) / HEIGHT);
      let nearest = 8;
      const snapPoints = integerMode && result.integerPoints?.length ? [...result.vertices, ...(result.integerOptimum?.optimalPoints ?? [])] : result.vertices;
      for (const vertex of snapPoints) {
        const value = evaluateExpression(result.objective, vertex, result.variables);
        const candidate = objectiveLineNumbers(result.objective, result.variables, value);
        const distance = candidate ? Math.abs(candidate.rhs - numbers.rhs) / normalLength : Infinity;
        if (distance < nearest) { nearest = distance; next = value; }
      }
    }
    setLevel(next);
  };

  const endDrag = (event: PointerEvent<SVGSVGElement>) => {
    if (dragging.current?.pointerId !== event.pointerId) return;
    dragging.current = null;
    if (event.currentTarget.hasPointerCapture(event.pointerId)) event.currentTarget.releasePointerCapture(event.pointerId);
  };

  return (
    <section className="graph-panel lp-studio-pane" aria-label={copy.title}>
      <div className="lp-pane-header">
        <div className="lp-graph-title">
          <strong>{copy.title}</strong>
          <span className="lp-aspect-badge">1:1</span>
          {integerMode && (
            <span className="lp-int-badge">
              {locale === "en" ? "ℤ Lattice" : "整數格點 ℤ"}
            </span>
          )}
        </div>
        <div className="graph-actions" aria-label={copy.controls}>
          <button type="button" className="icon-button" aria-label={copy.zoomOut} onClick={() => setZoom(current => Math.max(0.5, Number((current - 0.25).toFixed(2))))}><Minus size={15} /></button>
          <button type="button" className="zoom-readout" aria-label={`${copy.reset}; ${copy.zoom(Math.round(zoom * 100))}`} onClick={() => { setZoom(1); setPan({ x: 0, y: 0 }); }}>{Math.round(zoom * 100)}%</button>
          <button type="button" className="icon-button" aria-label={copy.zoomIn} onClick={() => setZoom(current => Math.min(3, Number((current + 0.25).toFixed(2))))}><Plus size={15} /></button>
          <button type="button" className="icon-button" aria-label={copy.reset} onClick={() => { setZoom(1); setPan({ x: 0, y: 0 }); }}><RotateCcw size={14} /></button>
        </div>
      </div>

      <div className="lp-graph-body">
        <div className="graph-stage">
          <svg
            ref={svgRef}
            viewBox={`0 0 ${WIDTH} ${HEIGHT}`}
            role="img"
            aria-label={copy.aria}
            aria-describedby="graph-instruction"
            onPointerDown={startPan}
            onPointerMove={drag}
            onPointerUp={endDrag}
            onPointerCancel={endDrag}
            onLostPointerCapture={() => { dragging.current = null; }}
          >
            <defs>
              <linearGradient id="region-fill" x1="0" x2="1" y1="0" y2="1">
                <stop offset="0%" stopColor="#4361EE" stopOpacity="0.34" />
                <stop offset="52%" stopColor="#0EA5E9" stopOpacity="0.24" />
                <stop offset="100%" stopColor="#10B981" stopOpacity="0.28" />
              </linearGradient>
              <pattern id="region-hatch" width="12" height="12" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
                <line x1="0" y1="0" x2="0" y2="12" stroke="#3B5BDB" strokeOpacity="0.11" strokeWidth="1.4" />
              </pattern>
              {colours.map((colour, index) => (
                <marker key={colour} id={`feasible-arrow-${index}`} viewBox="0 0 10 10" refX="8.5" refY="5" markerWidth="5.5" markerHeight="5.5" orient="auto-start-reverse">
                  <path d="M 1 1 L 9 5 L 1 9 z" fill={colour} />
                </marker>
              ))}
              <marker id="objective-increase-arrow" viewBox="0 0 10 10" refX="8.5" refY="5" markerWidth="6.5" markerHeight="6.5" orient="auto">
                <path d="M 1 1 L 9 5 L 1 9 z" fill={OBJECTIVE_COLOUR} />
              </marker>
            </defs>
            <rect width={WIDTH} height={HEIGHT} rx="14" fill="#FAFBFD" />

            {/* Gridlines & Ticks (avoid colliding with axis titles) */}
            {xTicks.map(tick => {
              const x = toSvg({ x: tick, y: 0 }).x;
              return (
                <g key={`x-${tick}`}>
                  <line x1={x} y1="0" x2={x} y2={HEIGHT} className="graph-gridline" />
                  {Math.abs(tick) > 1e-8 && x > 18 && x < WIDTH - 32 && (
                    <text x={x} y={Math.min(HEIGHT - 7, Math.max(14, axisY + 15))} className="axis-label" textAnchor="middle">
                      {formatExactNumber(tick)}
                    </text>
                  )}
                </g>
              );
            })}
            {yTicks.map(tick => {
              const y = toSvg({ x: 0, y: tick }).y;
              return (
                <g key={`y-${tick}`}>
                  <line x1="0" y1={y} x2={WIDTH} y2={y} className="graph-gridline" />
                  {Math.abs(tick) > 1e-8 && y > 28 && y < HEIGHT - 18 && (
                    <text
                      x={axisX > 32 ? axisX - 7 : Math.min(WIDTH - 28, axisX + 8)}
                      y={y + 4}
                      textAnchor={axisX > 32 ? "end" : "start"}
                      className="axis-label"
                    >
                      {formatExactNumber(tick)}
                    </text>
                  )}
                </g>
              );
            })}

            {zeroVisibleY && <line x1="0" y1={axisY} x2={WIDTH} y2={axisY} className="graph-axis" />}
            {zeroVisibleX && <line x1={axisX} y1="0" x2={axisX} y2={HEIGHT} className="graph-axis" />}

            {/* Feasible polygon with luminous gradient + subtle textbook hatch + crisp border */}
            {polygonPoints && (
              <g>
                <polygon points={polygonPoints} fill="url(#region-fill)" stroke="none" />
                <polygon points={polygonPoints} fill="url(#region-hatch)" stroke="#3B5BDB" strokeWidth="2.4" strokeLinejoin="round" />
              </g>
            )}

            {/* Constraint boundary lines (strict < / > are dashed, = is bold solid without arrow) */}
            {result.constraints.map((constraint, index) => {
              const segment = lineSegment(constraintNumbers(constraint, result.variables), domain);
              if (!segment) return null;
              const start = toSvg(segment[0]);
              const end = toSvg(segment[1]);
              const arrow = feasibleSideArrow(constraint, result.variables, segment, domain.rangeY, index);
              const arrowStart = arrow ? toSvg(arrow.start) : null;
              const arrowEnd = arrow ? toSvg(arrow.end) : null;
              const colour = colours[index % colours.length];
              return (
                <g key={`${constraint.raw}-${index}`}>
                  <line
                    x1={start.x}
                    y1={start.y}
                    x2={end.x}
                    y2={end.y}
                    stroke={colour}
                    strokeWidth={constraint.comparator === "=" ? "3.2" : "2.6"}
                    strokeDasharray={constraint.strict ? "7 5" : undefined}
                    strokeLinecap="round"
                  />
                  {arrowStart && arrowEnd && (
                    <line
                      className="graph-feasible-arrow"
                      x1={arrowStart.x}
                      y1={arrowStart.y}
                      x2={arrowEnd.x}
                      y2={arrowEnd.y}
                      stroke={colour}
                      strokeWidth="2.2"
                      strokeLinecap="round"
                      markerEnd={`url(#feasible-arrow-${index % colours.length})`}
                    />
                  )}
                </g>
              );
            })}

            {/* Feasible Integer Lattice Points (high-visibility emerald dots when Integer Mode is ON) */}
            {integerMode && result.integerPoints && result.integerPoints.filter(inDomain).map(pt => {
              const pos = toSvg(pt);
              const isIntBest = result.integerOptimum?.optimalPoints.some(
                opt => equalRational(opt.exactX, pt.exactX) && equalRational(opt.exactY, pt.exactY)
              );
              return (
                <g key={`int-${pt.x}-${pt.y}`} pointerEvents="none">
                  {isIntBest && (
                    <>
                      <circle cx={pos.x} cy={pos.y} r="11" fill="rgba(16,185,129,0.26)" stroke="#059669" strokeWidth="2.4" />
                      <circle cx={pos.x} cy={pos.y} r="7.5" fill="none" stroke="#F59E0B" strokeWidth="1.8" />
                    </>
                  )}
                  <circle
                    cx={pos.x}
                    cy={pos.y}
                    r={isIntBest ? "5.2" : "3.8"}
                    fill={isIntBest ? "#047857" : "#059669"}
                    stroke="#ffffff"
                    strokeWidth={isIntBest ? "2" : "1.5"}
                  />
                </g>
              );
            })}

            {/* Draggable Objective Level Line + Geometrically Exact Perpendicular Normal Arrow */}
            {showObjective && objectiveSegment && objectiveNumbers && (() => {
              const start = toSvg(objectiveSegment[0]);
              const end = toSvg(objectiveSegment[1]);
              const handle = { x: start.x + (end.x - start.x) * 0.56, y: start.y + (end.y - start.y) * 0.56 };
              const direction = {
                x: (objectiveNumbers.a * domain.rangeX) / WIDTH,
                y: (-objectiveNumbers.b * domain.rangeY) / HEIGHT,
              };
              const length = Math.hypot(direction.x, direction.y) || 1;
              const arrowEnd = {
                x: handle.x + (direction.x / length) * 44,
                y: handle.y + (direction.y / length) * 44,
              };
              const atOptimum = isFixedMode ? fixedState?.status === "matched" : equalRational(level, result.optimum?.value);
              const lineTitle = isFixedMode ? fixedCopy.lineTitle : copy.dragLine;
              const objBox = placedLabels.objectiveBox;
              return (
                <g
                  className={isFixedMode ? undefined : "objective-line-group"}
                  data-fixed-objective={isFixedMode || undefined}
                  onPointerDown={isFixedMode ? undefined : startObjective}
                  pointerEvents={isFixedMode ? "none" : undefined}
                  aria-label={lineTitle}
                >
                  <title>{lineTitle}</title>
                  <line x1={start.x} y1={start.y} x2={end.x} y2={end.y} stroke="#ffffff" strokeWidth="5.4" strokeOpacity="0.7" />
                  <line x1={start.x} y1={start.y} x2={end.x} y2={end.y} stroke={atOptimum ? "#581C87" : OBJECTIVE_COLOUR} strokeWidth="2.8" strokeDasharray="9 5" />
                  {!isFixedMode && <line data-objective-hit="true" x1={start.x} y1={start.y} x2={end.x} y2={end.y} stroke="transparent" strokeWidth="28" pointerEvents="stroke" />}
                  <line x1={handle.x} y1={handle.y} x2={arrowEnd.x} y2={arrowEnd.y} stroke={OBJECTIVE_COLOUR} strokeWidth="2.2" markerEnd="url(#objective-increase-arrow)" pointerEvents="none">
                    <title>{copy.increase}</title>
                  </line>
                  {!isFixedMode && <circle data-objective-handle="true" cx={handle.x} cy={handle.y} r="8.5" fill="#fff" stroke={OBJECTIVE_COLOUR} strokeWidth="3" />}
                  {!isFixedMode && <circle cx={handle.x} cy={handle.y} r="2.8" fill={OBJECTIVE_COLOUR} pointerEvents="none" />}
                  {objBox && (
                    <foreignObject
                      x={objBox.x}
                      y={objBox.y}
                      width={objBox.w}
                      height={objBox.h}
                      className="objective-label"
                    >
                      <div><MathExpression latex={equation} /></div>
                    </foreignObject>
                  )}
                </g>
              );
            })()}

            {/* Collision-free Objective Intercepts */}
            {placedLabels.intercepts.map(({ axis, point, pos, box }) => (
              <g key={`intercept-${axis}`} className="objective-intercept-point" pointerEvents="none">
                <circle cx={pos.x} cy={pos.y} r="4.2" fill="#ffffff" stroke={OBJECTIVE_COLOUR} strokeWidth="2.2" />
                <foreignObject x={box.x} y={box.y} width={box.w} height={box.h}>
                  <div><MathExpression latex={`${axis === "x" ? "I_1" : "I_2"}=${pointLatex(point)}`} /></div>
                </foreignObject>
              </g>
            ))}

            {/* Vertices with collision-free white-halo label pills & >26 vertex support */}
            {placedLabels.vertices.map(({ point, index, pos, box }) => (
              <g key={`${point.exactX.numerator}/${point.exactX.denominator}-${point.exactY.numerator}/${point.exactY.denominator}`} pointerEvents="none">
                <circle cx={pos.x} cy={pos.y} r="5.5" fill="#141B3A" stroke="#ffffff" strokeWidth="2.6" />
                <foreignObject x={box.x} y={box.y} width={box.w} height={box.h} className="vertex-coordinate-label">
                  <div><MathExpression latex={`${vertexNameLatex(index)}${pointLatex(point)}`} /></div>
                </foreignObject>
              </g>
            ))}

            {/* Continuous Optimum Ring */}
            {result.optimum && inDomain(result.optimum.point) && (() => {
              const position = toSvg(result.optimum.point);
              return (
                <g pointerEvents="none">
                  <circle cx={position.x} cy={position.y} r="11" fill="rgba(245, 158, 11, 0.14)" stroke="#F59E0B" strokeWidth="3" className="optimum-ring" />
                </g>
              );
            })()}

            {zeroVisibleX && zeroVisibleY && (
              <text x={Math.max(7, Math.min(WIDTH - 35, axisX - 13))} y={Math.max(18, Math.min(HEIGHT - 6, axisY + 16))} className="axis-title" pointerEvents="none">O</text>
            )}
            <text x={WIDTH - 18} y={Math.max(20, axisY - 9)} className="axis-title">{result.variables[0]}</text>
            <text x={Math.min(WIDTH - 24, axisX + 10)} y="18" className="axis-title">{result.variables[1]}</text>
          </svg>
          <div id="graph-instruction" className="graph-hint"><Move size={12} /> {isFixedMode ? fixedCopy.graphHint : copy.drag}</div>
        </div>

        {/* Compact Legend */}
        <div className="plot-legend">
          <span><i className="legend-region" />{copy.region}</span>
          {result.constraints.map((constraint, index) => (
            <span key={`${constraint.raw}-legend-${index}`}>
              <i style={{ background: colours[index % colours.length] }} />
              {copy.constraint(index + 1)}
            </span>
          ))}
          {showObjective && hasObjectiveLine && (
            <span className="objective-legend"><i />{isFixedMode ? fixedCopy.title : copy.objective}</span>
          )}
          {integerMode && (
            <span className="lp-int-legend"><i />{locale === "en" ? "Integer optimum" : "整數最優解"}</span>
          )}
        </div>

        {/* Compact Draggable Level-Line Dock */}
        {isFixedMode ? (
          <FixedObjectiveControls
            result={result}
            locale={locale}
            objectiveName={objectiveName}
            optimisation={optimisation}
            level={displayedLevel}
            visible={showObjective}
            offscreen={!objectiveSegment}
            onVisible={setShowObjective}
          />
        ) : (
          <ObjectiveLevelControls
            result={result}
            locale={locale}
            objectiveName={objectiveName}
            level={level}
            range={range}
            visible={showObjective}
            movable={movable}
            offscreen={!objectiveSegment}
            modelKey={modelKey}
            onVisible={setShowObjective}
            onChange={changeLevel}
            onReset={() => changeLevel(initialLevel)}
          />
        )}
      </div>
    </section>
  );
}
