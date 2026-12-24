import { memo, useEffect, useId, useMemo, useRef, useState } from 'react';
import type { AnimationFrame, Asymptotes, GraphAffine, GraphRange, SpecialTransform, TransformStep } from '../types';
import { composeSteps, evaluateAffine, formatLinearLatex, IDENTITY_AFFINE, interpolateAffine, transformAsymptotes } from '../lib/transforms';
import { analyseCurve, sampleCurve, tangentAt, type Marker, type Point } from '../lib/plotting';
import { constrainRange, GRAPH_VIEW, graphGeometry, svgPointer } from '../lib/graphGeometry';
import { CurveInspector } from './CurveInspector';

interface GraphCanvasProps {
  evaluator: (x: number) => number;
  steps: TransformStep[];
  specialTransform?: SpecialTransform;
  range: GraphRange;
  onRangeChange: (next: GraphRange) => void;
  showIntermediate: boolean;
  originalAsymptotes: Asymptotes;
  language: 'zh' | 'en';
  animation?: AnimationFrame;
}

function ticks(min: number, max: number, step: number): number[] {
  const first = Math.ceil(min / step) * step;
  const values: number[] = [];
  for (let index = 0; index < 100; index += 1) {
    const value = first + step * index;
    if (value > max + step * 1e-6) break;
    values.push(Number(value.toPrecision(12)));
  }
  return values;
}

function gridStep(span: number): number {
  const target = span / 8;
  const exponent = Math.floor(Math.log10(target));
  const fraction = target / 10 ** exponent;
  return (fraction <= 1 ? 1 : fraction <= 2 ? 2 : fraction <= 5 ? 5 : 10) * 10 ** exponent;
}

const num = (x: number) => Number(x.toPrecision(6)).toString();
const unique = (values: Array<number | undefined>) => [...new Set(values.filter((v): v is number => v !== undefined && Number.isFinite(v)))];
const verticals = (a: Asymptotes) => unique([a.vertical, ...(a.verticals ?? [])]);
const horizontals = (a: Asymptotes) => unique([a.horizontal, ...(a.horizontals ?? [])]);
const breaksFor = (a: Asymptotes) => unique([...verticals(a), ...(a.holes?.map((p) => p.x) ?? [])]);

function formatLinearPlain(slope: number, intercept: number): string {
  return formatLinearLatex(slope, intercept, 'x')
    .replace(/\\frac\{([^}]+)\}\{([^}]+)\}/g, '$1/$2');
}

function pathFrom(segments: Point[][], geometry: ReturnType<typeof graphGeometry>, matrix: GraphAffine = IDENTITY_AFFINE) {
  return segments.map((segment) => {
    let drawing = false;
    return segment.map((point) => {
      const x = geometry.toX(matrix.ax * point.x + matrix.bx);
      const y = geometry.toY(matrix.ay * point.y + matrix.by);
      if (!Number.isFinite(x) || !Number.isFinite(y)) { drawing = false; return ''; }
      const command = `${drawing ? 'L' : 'M'}${x.toFixed(2)},${y.toFixed(2)}`;
      drawing = true;
      return command;
    }).join(' ');
  }).join(' ');
}

function reflectionLines(steps: TransformStep[]) {
  return steps.flatMap<{ axis: 'v' | 'h'; value: number }>((step) =>
    step.kind === 'reflect-vertical' ? [{ axis: 'v', value: step.c ?? 0 }]
      : step.kind === 'reflect-horizontal' ? [{ axis: 'h', value: step.c ?? 0 }] : [],
  );
}

function GraphCanvasComponent({
  evaluator, steps, specialTransform = 'none', range, onRangeChange,
  showIntermediate, originalAsymptotes, language, animation,
}: GraphCanvasProps) {
  const svgRef = useRef<SVGSVGElement>(null);
  const dragRef = useRef<{ x: number; y: number; range: GraphRange } | null>(null);
  const clipId = useId().replace(/:/g, '');
  const arrowId = `${clipId}-arr`;
  const [probeX, setProbeX] = useState(1);
  const [showProbe, setShowProbe] = useState(true);
  const [showTangent, setShowTangent] = useState(false);

  const t = (zh: string, en: string) => (language === 'zh' ? zh : en);
  const geometry = useMemo(() => graphGeometry(range), [range]);
  const { left, top, width, height, toX, toY } = geometry;

  const isSpecial = specialTransform !== 'none';
  const finalAffine = useMemo(() => (isSpecial ? IDENTITY_AFFINE : composeSteps(steps)), [steps, isSpecial]);
  const endpoint = !isSpecial && animation?.to ? animation.to : finalAffine;
  const { ax, bx, ay, by } = endpoint;
  const activeAffine = useMemo(() => ({ ax, bx, ay, by }), [ax, bx, ay, by]);

  const transformed = useMemo(() => {
    if (specialTransform === 'abs-y') return (x: number) => { const v = evaluator(x); return Number.isFinite(v) ? Math.abs(v) : NaN; };
    if (specialTransform === 'abs-x') return (x: number) => evaluator(Math.abs(x));
    if (specialTransform === 'reciprocal') return (x: number) => { const v = evaluator(x); return !Number.isFinite(v) || Math.abs(v) < 1e-12 ? NaN : 1 / v; };
    return (x: number) => evaluateAffine(evaluator, activeAffine, x);
  }, [evaluator, activeAffine, specialTransform]);

  const moving = !isSpecial && !!animation && animation.progress > 0 && animation.progress < 1;
  const visibleAffine = !isSpecial && animation ? interpolateAffine(animation.from, animation.to, animation.progress) : activeAffine;

  const originalBreaks = useMemo(() => breaksFor(originalAsymptotes), [originalAsymptotes]);
  const originalMarkers = useMemo(() => analyseCurve(evaluator, range, 'f', { breaks: originalBreaks }), [evaluator, range, originalBreaks]);

  // For 1/f(x), zeros of f(x) become vertical asymptotes & breaks!
  const reciprocalZeros = useMemo(() => {
    if (specialTransform !== 'reciprocal') return [];
    return originalMarkers.filter((m) => m.kind === 'root').map((m) => m.x);
  }, [specialTransform, originalMarkers]);

  const resultAsymptotes = useMemo(() => {
    if (specialTransform === 'reciprocal') {
      return { verticals: reciprocalZeros, horizontals: [0] };
    }
    if (specialTransform === 'abs-x') {
      const posV = verticals(originalAsymptotes).filter((v) => v > 0);
      return { verticals: [...posV, ...posV.map((v) => -v)], horizontals: horizontals(originalAsymptotes) };
    }
    if (specialTransform === 'abs-y') {
      return { verticals: verticals(originalAsymptotes), horizontals: horizontals(originalAsymptotes).map((v) => Math.abs(v)) };
    }
    return transformAsymptotes(originalAsymptotes, activeAffine);
  }, [originalAsymptotes, activeAffine, specialTransform, reciprocalZeros]);

  const resultBreaks = useMemo(() => unique([...breaksFor(resultAsymptotes), ...(specialTransform === 'abs-x' ? [0] : [])]), [resultAsymptotes, specialTransform]);
  const originalSegments = useMemo(() => sampleCurve(evaluator, range, { pixelWidth: width, pixelHeight: height, breaks: originalBreaks }), [evaluator, range, width, height, originalBreaks]);
  const resultSegments = useMemo(() => sampleCurve(transformed, range, { pixelWidth: width, pixelHeight: height, breaks: resultBreaks }), [transformed, range, width, height, resultBreaks]);
  const resultMarkers = useMemo(() => analyseCurve(transformed, range, !isSpecial && animation ? `g${animation.stage}` : 'g', { breaks: resultBreaks }), [transformed, range, isSpecial, animation?.stage, resultBreaks]);

  const from = animation?.from ?? IDENTITY_AFFINE;
  const to = animation?.to ?? IDENTITY_AFFINE;
  const animationSegments = useMemo(() => {
    if (isSpecial || !animation) return [];
    const xs = [range.xmin, range.xmax];
    const ys = [range.ymin, range.ymax];
    for (const matrix of [from, to]) {
      if (matrix.ax !== 0) xs.push((range.xmin - matrix.bx) / matrix.ax, (range.xmax - matrix.bx) / matrix.ax);
      if (matrix.ay !== 0) ys.push((range.ymin - matrix.by) / matrix.ay, (range.ymax - matrix.by) / matrix.ay);
    }
    const xspan = Math.max(...xs) - Math.min(...xs);
    const yspan = Math.max(...ys) - Math.min(...ys);
    const sourceRange = { xmin: Math.min(...xs) - xspan * 0.1, xmax: Math.max(...xs) + xspan * 0.1, ymin: Math.min(...ys) - yspan * 0.1, ymax: Math.max(...ys) + yspan * 0.1 };
    return sampleCurve(evaluator, sourceRange, { pixelWidth: 1200, pixelHeight: 800, breaks: originalBreaks });
  }, [evaluator, range, originalBreaks, isSpecial, !!animation, from.ax, from.bx, from.ay, from.by, to.ax, to.bx, to.ay, to.by]);

  const completed = !isSpecial && animation ? Math.max(0, animation.stage - (moving ? 1 : 0)) : steps.length;
  const intermediatePaths = useMemo(() => !isSpecial && showIntermediate ? steps.slice(0, Math.min(steps.length - 1, completed)).map((_, index) => {
    const matrix = composeSteps(steps.slice(0, index + 1));
    const stageBreaks = breaksFor(transformAsymptotes(originalAsymptotes, matrix));
    const segments = sampleCurve((x) => evaluateAffine(evaluator, matrix, x), range, { pixelWidth: width, pixelHeight: height, breaks: stageBreaks });
    return pathFrom(segments, geometry);
  }) : [], [isSpecial, showIntermediate, steps, completed, originalAsymptotes, evaluator, range, geometry, width, height]);

  useEffect(() => {
    const svg = svgRef.current;
    if (!svg) return undefined;
    const handleWheel = (event: WheelEvent) => {
      event.preventDefault();
      const point = svgPointer(svg, event.clientX, event.clientY);
      if (!point) return;
      const centerX = geometry.fromX(point.x);
      const centerY = geometry.fromY(point.y);
      const scale = event.deltaY > 0 ? 1.16 : 0.86;
      onRangeChange(constrainRange({
        xmin: centerX + (range.xmin - centerX) * scale,
        xmax: centerX + (range.xmax - centerX) * scale,
        ymin: centerY + (range.ymin - centerY) * scale,
        ymax: centerY + (range.ymax - centerY) * scale,
      }));
    };
    svg.addEventListener('wheel', handleWheel, { passive: false });
    return () => svg.removeEventListener('wheel', handleWheel);
  }, [range, geometry, onRangeChange]);

  const handlePointerDown = (event: React.PointerEvent<SVGSVGElement>) => {
    const point = svgPointer(event.currentTarget, event.clientX, event.clientY);
    if (!point) return;
    dragRef.current = { x: point.x, y: point.y, range };
    event.currentTarget.setPointerCapture(event.pointerId);
  };
  const handlePointerMove = (event: React.PointerEvent<SVGSVGElement>) => {
    const drag = dragRef.current;
    const point = svgPointer(event.currentTarget, event.clientX, event.clientY);
    if (!drag || !point) return;
    const dragGeometry = graphGeometry(drag.range);
    const dx = (point.x - drag.x) / dragGeometry.scale;
    const dy = (point.y - drag.y) / dragGeometry.scale;
    onRangeChange(constrainRange({
      xmin: drag.range.xmin - dx, xmax: drag.range.xmax - dx,
      ymin: drag.range.ymin + dy, ymax: drag.range.ymax + dy,
    }));
  };

  const step = gridStep(Math.min(range.xmax - range.xmin, range.ymax - range.ymin));
  const xTicks = ticks(range.xmin, range.xmax, step);
  const yTicks = ticks(range.ymin, range.ymax, step);
  const axisX = Math.max(left, Math.min(left + width, toX(0)));
  const axisY = Math.max(top, Math.min(top + height, toY(0)));

  const lines = [
    ...verticals(originalAsymptotes).map((value) => ({ axis: 'v' as const, value, color: '#0e7490', name: 'f' })),
    ...horizontals(originalAsymptotes).map((value) => ({ axis: 'h' as const, value, color: '#0e7490', name: 'f' })),
    ...(!moving ? verticals(resultAsymptotes).map((value) => ({ axis: 'v' as const, value, color: '#e11d48', name: 'g' })) : []),
    ...(!moving ? horizontals(resultAsymptotes).map((value) => ({ axis: 'h' as const, value, color: '#e11d48', name: 'g' })) : []),
  ];
  const obliques = [
    { data: originalAsymptotes, color: '#0e7490', name: 'f' },
    ...(!moving ? [{ data: resultAsymptotes, color: '#e11d48', name: 'g' }] : []),
  ].flatMap(({ data, color, name }) => (data.obliques ?? []).map((line) => ({ ...line, color, name })));
  const holes = [
    { data: originalAsymptotes, color: '#0e7490' },
    ...(!moving ? [{ data: resultAsymptotes, color: '#e11d48' }] : []),
  ].flatMap(({ data, color }) => (data.holes ?? []).map((point) => ({ ...point, color })));

  const mirrors = isSpecial ? [] : reflectionLines(animation && animation.stage > 0 ? steps.slice(animation.stage - 1, animation.stage) : steps);

  const probeY = evaluator(probeX);
  const probeResult = specialTransform === 'abs-y'
    ? { x: probeX, y: Math.abs(probeY) }
    : specialTransform === 'abs-x'
      ? { x: probeX, y: evaluator(Math.abs(probeX)) }
      : specialTransform === 'reciprocal'
        ? { x: probeX, y: Math.abs(probeY) < 1e-12 ? NaN : 1 / probeY }
        : { x: visibleAffine.ax * probeX + visibleAffine.bx, y: visibleAffine.ay * probeY + visibleAffine.by };

  const tangent = showTangent && !moving ? tangentAt(transformed, probeResult.x) : undefined;

  const fitFeatures = () => {
    const spanY = range.ymax - range.ymin;
    const extended = { ...range, ymin: range.ymin - 10 * spanY, ymax: range.ymax + 10 * spanY };
    const features = [
      ...analyseCurve(evaluator, extended, 'f', { breaks: originalBreaks, maxPoints: 8192 }),
      ...analyseCurve(transformed, extended, 'g', { breaks: resultBreaks, maxPoints: 8192 }),
    ];
    const ys = features.map((pt) => pt.y).filter((y) => Number.isFinite(y) && Math.abs(y) < 100);
    if (!ys.length) { onRangeChange({ xmin: -8, xmax: 8, ymin: -6, ymax: 6 }); return; }
    const min = Math.min(-2, ...ys);
    const max = Math.max(2, ...ys);
    const margin = Math.max(1.5, (max - min) * 0.22);
    onRangeChange(constrainRange({ ...range, ymin: min - margin, ymax: max + margin }));
  };

  const resetView = () => onRangeChange({ xmin: -8, xmax: 8, ymin: -6, ymax: 6 });
  const zoomBy = (factor: number) => {
    const cx = (range.xmin + range.xmax) / 2, cy = (range.ymin + range.ymax) / 2;
    const rx = ((range.xmax - range.xmin) / 2) * factor, ry = ((range.ymax - range.ymin) / 2) * factor;
    onRangeChange(constrainRange({ xmin: cx - rx, xmax: cx + rx, ymin: cy - ry, ymax: cy + ry }));
  };

  const markerElements = (markers: Marker[], original: boolean) => {
    const groups: Array<{ marker: Marker; labels: string[] }> = [];
    for (const marker of markers) {
      const group = groups.find((item) => Math.abs(item.marker.x - marker.x) < (range.xmax - range.xmin) * 1e-6 && Math.abs(item.marker.y - marker.y) < (range.ymax - range.ymin) * 1e-6);
      if (group) group.labels.push(marker.label);
      else groups.push({ marker, labels: [marker.label] });
    }
    return groups.slice(0, 10).map(({ marker, labels }) => (
      <g key={`${original}-${marker.kind}-${marker.label}-${marker.x}`} className={`marker marker-${original ? 'original' : 'result'}`}>
        <circle cx={toX(marker.x)} cy={toY(marker.y)} r="4" />
        <text x={toX(marker.x) + 7} y={toY(marker.y) + (original ? -7 : 15)}>{labels.join('/')}</text>
      </g>
    ));
  };

  return (
    <div className="gt-canvas-card">
      <div className="gt-canvas-bar">
        <div className="gt-legend">
          <span><i className="leg-orig" />{t('原函數 f(x)', 'Original f(x)')}</span>
          <span><i className="leg-res" />{t('變換後 g(x)', 'Result g(x)')}</span>
          {intermediatePaths.length > 0 && <span><i className="leg-mid" />{t('中間步驟', 'Intermediate')}</span>}
        </div>
        <div className="gt-view-btns">
          <button type="button" onClick={() => zoomBy(0.75)} title="Zoom in">＋</button>
          <button type="button" onClick={() => zoomBy(1.33)} title="Zoom out">－</button>
          <button type="button" onClick={fitFeatures} disabled={moving}>{t('對齊重點', 'Fit')}</button>
          <button type="button" onClick={resetView}>{t('重設視窗', 'Reset')}</button>
        </div>
      </div>

      <div className="gt-svg-host">
        <svg
          ref={svgRef}
          className="gt-svg"
          viewBox={`0 0 ${GRAPH_VIEW.width} ${GRAPH_VIEW.height}`}
          role="img"
          aria-label={t('等比例坐標平面，顯示原始及變換曲線', 'Equal-scale coordinate plane showing original and transformed curves')}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={() => { dragRef.current = null; }}
          onPointerCancel={() => { dragRef.current = null; }}
        >
          <defs>
            <clipPath id={clipId}><rect x={left} y={top} width={width} height={height} /></clipPath>
            <marker id={arrowId} viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6.5" markerHeight="6.5" orient="auto">
              <path d="M 0 1 L 10 5 L 0 9 z" fill="#7c3aed" />
            </marker>
          </defs>
          <rect className="plot-background" x={left} y={top} width={width} height={height} rx="6" />
          {xTicks.map((x) => <line key={`xg-${x}`} className="grid-line" x1={toX(x)} x2={toX(x)} y1={top} y2={top + height} />)}
          {yTicks.map((y) => <line key={`yg-${y}`} className="grid-line" x1={left} x2={left + width} y1={toY(y)} y2={toY(y)} />)}

          <g clipPath={`url(#${clipId})`}>
            {/* Invariant y = ±1 lines for 1/f(x) */}
            {specialTransform === 'reciprocal' && [1, -1].map((invY) => (
              <g key={`inv-${invY}`}>
                <line x1={left} x2={left + width} y1={toY(invY)} y2={toY(invY)} stroke="#94a3b8" strokeDasharray="3 5" strokeWidth="1.2" />
                <text x={left + width - 6} y={toY(invY) - 4} textAnchor="end" fill="#64748b" fontSize="11">y = {invY} ({t('不動線', 'invariant')})</text>
              </g>
            ))}

            {lines.map((line, i) => line.axis === 'v'
              ? <line key={`a-${i}`} className="asymptote" stroke={line.color} x1={toX(line.value)} x2={toX(line.value)} y1={top} y2={top + height} />
              : <line key={`a-${i}`} className="asymptote" stroke={line.color} x1={left} x2={left + width} y1={toY(line.value)} y2={toY(line.value)} />)}
            {obliques.map((line, i) => (
              <line key={`ob-${i}`} className="asymptote" stroke={line.color} x1={left} x2={left + width} y1={toY(line.slope * range.xmin + line.intercept)} y2={toY(line.slope * range.xmax + line.intercept)} />
            ))}
            {mirrors.map((line, i) => line.axis === 'v'
              ? <line key={`m-${i}`} className="reflection-line" x1={toX(line.value)} x2={toX(line.value)} y1={top} y2={top + height} />
              : <line key={`m-${i}`} className="reflection-line" x1={left} x2={left + width} y1={toY(line.value)} y2={toY(line.value)} />)}

            {intermediatePaths.map((path, i) => <path key={`mid-${i}`} className="curve-intermediate" d={path} />)}
            <path className="curve-original" d={pathFrom(originalSegments, geometry)} />
            <path className="curve-result" d={moving ? pathFrom(animationSegments, geometry, visibleAffine) : pathFrom(resultSegments, geometry)} />

            {tangent && (
              <line className="tangent-line" x1={left} x2={left + width} y1={toY(tangent.slope * range.xmin + tangent.intercept)} y2={toY(tangent.slope * range.xmax + tangent.intercept)} />
            )}

            {markerElements(originalMarkers, true)}
            {!moving && markerElements(resultMarkers, false)}
            {holes.map((pt, i) => <circle key={`h-${i}`} className="hole-marker" cx={toX(pt.x)} cy={toY(pt.y)} r="5" stroke={pt.color} />)}

            {/* Animated point-tracking arrow P -> P' */}
            {showProbe && Number.isFinite(probeY) && Number.isFinite(probeResult.y) && (
              <g>
                <line
                  className="point-correspondence"
                  x1={toX(probeX)} y1={toY(probeY)}
                  x2={toX(probeResult.x)} y2={toY(probeResult.y)}
                  markerEnd={`url(#${arrowId})`}
                />
                <circle cx={toX(probeX)} cy={toY(probeY)} r="6" fill="#0e7490" stroke="#fff" strokeWidth="2" />
                <text x={toX(probeX) + 9} y={toY(probeY) - 8} fill="#0e7490" fontWeight="800" fontSize="13">P</text>
                <circle cx={toX(probeResult.x)} cy={toY(probeResult.y)} r="6.5" fill="#e11d48" stroke="#fff" strokeWidth="2" />
                <text x={toX(probeResult.x) + 9} y={toY(probeResult.y) + 16} fill="#e11d48" fontWeight="800" fontSize="13">P′</text>
              </g>
            )}

            {lines.map((line, i) => line.axis === 'v'
              ? <text key={`al-${i}`} className="asymptote-label" fill={line.color} x={toX(line.value) + 5} y={top + 16 + (line.name === 'f' ? 0 : 14)}>{`${line.name}: x=${num(line.value)}`}</text>
              : <text key={`al-${i}`} className="asymptote-label" fill={line.color} x={left + 8} y={toY(line.value) - 6}>{`${line.name}: y=${num(line.value)}`}</text>)}
            {obliques.map((line, i) => (
              <text key={`obl-${i}`} className="asymptote-label" fill={line.color} x={left + 8} y={top + 44 + i * 14}>
                {`${line.name}: y=${formatLinearPlain(line.slope, line.intercept)}`}
              </text>
            ))}
            {mirrors.map((line, i) => (
              <text key={`ml-${i}`} className="reflection-label" x={line.axis === 'v' ? toX(line.value) + 6 : left + 8} y={line.axis === 'v' ? top + 36 : toY(line.value) - 10}>
                {`${line.axis === 'v' ? 'x' : 'y'}=${num(line.value)}`}
              </text>
            ))}
          </g>

          {range.xmin <= 0 && range.xmax >= 0 && <line className="axis-line" x1={toX(0)} x2={toX(0)} y1={top} y2={top + height} />}
          {range.ymin <= 0 && range.ymax >= 0 && <line className="axis-line" x1={left} x2={left + width} y1={toY(0)} y2={toY(0)} />}
          {xTicks.map((x) => x !== 0 && <text key={`xl-${x}`} className="tick-label" x={toX(x)} y={Math.min(top + height + 18, axisY + 16)} textAnchor="middle">{num(x)}</text>)}
          {yTicks.map((y) => y !== 0 && <text key={`yl-${y}`} className="tick-label" x={axisX - 8} y={toY(y) + 4} textAnchor="end">{num(y)}</text>)}
          {range.xmin <= 0 && range.xmax >= 0 && range.ymin <= 0 && range.ymax >= 0 && <text className="origin-label" x={toX(0) + 7} y={toY(0) + 15}>O</text>}
          <text className="axis-name" x={left + width + 8} y={axisY - 6}>x</text>
          <text className="axis-name" x={axisX + 10} y={top + 14}>y</text>
        </svg>
      </div>

      <CurveInspector
        evaluator={evaluator}
        transformed={transformed}
        affine={activeAffine}
        specialTransform={specialTransform}
        probeX={probeX}
        setProbeX={setProbeX}
        showProbe={showProbe}
        setShowProbe={setShowProbe}
        showTangent={showTangent}
        setShowTangent={setShowTangent}
        markers={[...originalMarkers, ...(!moving ? resultMarkers : [])]}
        language={language}
        moving={moving}
      />
    </div>
  );
}

export const GraphCanvas = memo(GraphCanvasComponent);
