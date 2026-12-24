import React, { useMemo, useState, useEffect, useRef, useId } from 'react';
import { Plus, Minus, Maximize2, Layers } from 'lucide-react';
import { ln, cn } from '../lib/solver';
import { useLanguage } from '../i18n';
import { MathText } from './Derivation';

function fmtCoord(n) {
  if (!Number.isFinite(n)) return '—';
  const v = Math.abs(n) < 1e-8 ? 0 : n;
  return Number(v.toFixed(2)).toString();
}

export default function Graph({ input, result = null, stage = 3, phase = 0.5, compact = false, showControls = true }) {
  const { t, language } = useLanguage();
  const zh = language === 'zh';
  const clip = useId().replace(/:/g, '');
  const svg = useRef(null);
  const pointers = useRef(new Map());
  const [showSlice, setShowSlice] = useState(true);
  const [sliceFrac, setSliceFrac] = useState(0.54);

  const data = useMemo(() => {
    const a = cn(input.a);
    const b = cn(input.b);
    if (!Number.isFinite(a) || !Number.isFinite(b) || a >= b) return null;
    const span = b - a;
    const eps = span * 1e-4;
    const points = Array.from({ length: 181 }, (_, i) => {
      const v = a + eps + ((span - 2 * eps) * i) / 180;
      return {
        v,
        f: ln(input.f, v, input.variable),
        g: ln(input.g || '0', v, input.variable),
      };
    });
    if (points.some((p) => !Number.isFinite(p.f) || !Number.isFinite(p.g))) return null;

    // Extended ghost curve tails slightly outside [a, b] for true textbook visual framing
    const extLo = a - span * 0.24;
    const extHi = b + span * 0.24;
    const extPoints = Array.from({ length: 121 }, (_, i) => {
      const v = extLo + ((extHi - extLo) * i) / 120;
      const f = ln(input.f, v, input.variable);
      const g = ln(input.g || '0', v, input.variable);
      return { v, f, g };
    });

    // Detect boundary & interior intersection markers
    const markers = [];
    const first = points[0];
    const last = points[points.length - 1];
    const pushMarker = (v, dep, isCrossing) => {
      if (!Number.isFinite(v) || !Number.isFinite(dep)) return;
      if (markers.some((m) => Math.hypot(m.v - v, m.dep - dep) < Math.max(0.04 * span, 0.04))) return;
      markers.push({ v, dep, isCrossing });
    };
    const startTouch = Math.abs(first.f - first.g) < 0.04 * Math.max(1, Math.abs(first.f) + Math.abs(first.g));
    pushMarker(a, first.f, startTouch);
    if (!startTouch) pushMarker(a, first.g, false);
    const endTouch = Math.abs(last.f - last.g) < 0.04 * Math.max(1, Math.abs(last.f) + Math.abs(last.g));
    pushMarker(b, last.f, endTouch);
    if (!endTouch) pushMarker(b, last.g, false);

    for (let i = 1; i < points.length; i++) {
      const d0 = points[i - 1].f - points[i - 1].g;
      const d1 = points[i].f - points[i].g;
      if (d0 * d1 < 0) {
        const frac = Math.abs(d0) / (Math.abs(d0) + Math.abs(d1));
        const vx = points[i - 1].v + frac * (points[i].v - points[i - 1].v);
        const fy = points[i - 1].f + frac * (points[i].f - points[i - 1].f);
        pushMarker(vx, fy, true);
      }
    }

    const vals = points.flatMap((p) => [p.f, p.g]).sort((x, y) => x - y);
    let min = vals[Math.floor(vals.length * 0.02)];
    let max = vals[Math.floor(vals.length * 0.98)];
    if (input.axis) {
      const axVal = cn(input.axisValue || '0');
      if (
        Number.isFinite(axVal) &&
        ((input.variable === 'x' && ['x-axis', 'y=k'].includes(input.axis)) ||
          (input.variable === 'y' && ['y-axis', 'x=h'].includes(input.axis)))
      ) {
        min = Math.min(min, axVal);
        max = Math.max(max, axVal);
      }
    }
    const pad = (max - min || 1) * 0.24;
    const base =
      input.variable === 'y'
        ? { x0: min - pad, x1: max + pad, y0: a - span * 0.18, y1: b + span * 0.18 }
        : { x0: a - span * 0.18, x1: b + span * 0.18, y0: min - pad, y1: max + pad };
    return { a, b, points, extPoints, markers, base };
  }, [input.f, input.g, input.a, input.b, input.variable, input.axis, input.axisValue]);

  const [view, setView] = useState(null);
  useEffect(() => setView(data?.base || null), [data]);

  if (!data || !view) return <div className="graph-empty">{t('graphInvalid')}</div>;

  const W = 720;
  const H = compact ? 290 : 440;
  const P = 48;
  const X = (x) => P + ((x - view.x0) / (view.x1 - view.x0)) * (W - 2 * P);
  const Y = (y) => H - P - ((y - view.y0) / (view.y1 - view.y0)) * (H - 2 * P);
  const pt = (v, dep) =>
    input.variable === 'y' ? `${X(dep).toFixed(1)},${Y(v).toFixed(1)}` : `${X(v).toFixed(1)},${Y(dep).toFixed(1)}`;
  const ptXY = (v, dep) => (input.variable === 'y' ? [X(dep), Y(v)] : [X(v), Y(dep)]);

  const buildSplitPath = (pts, key) => {
    let out = '';
    let penDown = false;
    const ySpan = Math.max(1, view.y1 - view.y0);
    const xSpan = Math.max(1, view.x1 - view.x0);
    for (const p of pts) {
      const val = p[key];
      const ok = Number.isFinite(val) && Math.abs(val) < Math.max(ySpan, xSpan) * 12;
      if (!ok) {
        penDown = false;
        continue;
      }
      out += (penDown ? ' L' : ' M') + pt(p.v, val);
      penDown = true;
    }
    return out;
  };

  const extPathF = buildSplitPath(data.extPoints, 'f');
  const extPathG = buildSplitPath(data.extPoints, 'g');
  const path = data.points.map((p, i) => `${i ? 'L' : 'M'}${pt(p.v, p.f)}`).join(' ');
  const path2 = data.points.map((p, i) => `${i ? 'L' : 'M'}${pt(p.v, p.g)}`).join(' ');
  const region = path + ' ' + [...data.points].reverse().map((p) => 'L' + pt(p.v, p.g)).join(' ') + ' Z';

  const zoom = (factor, cx = (view.x0 + view.x1) / 2, cy = (view.y0 + view.y1) / 2) =>
    setView((v) => ({
      x0: cx + (v.x0 - cx) * factor,
      x1: cx + (v.x1 - cx) * factor,
      y0: cy + (v.y0 - cy) * factor,
      y1: cy + (v.y1 - cy) * factor,
    }));

  function tickVals(lo, hi) {
    const raw = (hi - lo) / 6;
    const base = 10 ** Math.floor(Math.log10(raw || 1));
    const step = [1, 2, 5, 10].map((x) => x * base).find((x) => x >= raw) || base * 10;
    return Array.from({ length: Math.min(20, Math.ceil((hi - lo) / step) + 1) }, (_, i) => Math.ceil(lo / step) * step + i * step).filter(
      (x) => x <= hi + 1e-9
    );
  }

  const xs = tickVals(view.x0, view.x1);
  const ys = tickVals(view.y0, view.y1);
  const xf = Math.max(P, Math.min(W - P, X(0)));
  const yf = Math.max(P, Math.min(H - P, Y(0)));
  const count = stage === 2 ? Math.floor(8 + phase * 32) : stage === 1 ? 1 : 0;

  // Interactive representative slice strip (dx / dy) when viewing full 2D graph
  const repSample = (() => {
    if (compact || !showControls || !showSlice || stage !== 3) return null;
    const span = data.b - data.a;
    const v = data.a + span * (0.08 + 0.84 * sliceFrac);
    const thick = span * 0.032;
    const f = ln(input.f, v, input.variable);
    const g = ln(input.g || '0', v, input.variable);
    if (!Number.isFinite(f) || !Number.isFinite(g)) return null;
    const hVal = Math.abs(f - g);
    return { v, thick, f, g, hVal };
  })();

  function slice(i) {
    const dx = (data.b - data.a) / (count || 1);
    const v = stage === 1 ? data.a + (data.b - data.a) * (0.2 + 0.6 * phase) : data.a + i * dx;
    const thick = stage === 1 ? (data.b - data.a) * 0.028 : dx * 0.94;
    const sampleV = Math.min(data.b - 1e-4, Math.max(data.a + 1e-4, v + (stage === 1 ? 0 : dx / 2)));
    const f = ln(input.f, sampleV, input.variable);
    const g = ln(input.g || '0', sampleV, input.variable);
    if (!Number.isFinite(f) || !Number.isFinite(g)) return null;
    if (input.variable === 'y') {
      return (
        <rect
          key={i}
          x={X(Math.min(f, g))}
          y={Y(v + thick)}
          width={Math.abs(X(f) - X(g))}
          height={Math.abs(Y(v + thick) - Y(v))}
          className="slice"
        />
      );
    }
    return (
      <rect
        key={i}
        x={X(v)}
        y={Y(Math.max(f, g))}
        width={Math.abs(X(v + thick) - X(v))}
        height={Math.abs(Y(f) - Y(g))}
        className="slice"
      />
    );
  }

  const screenPoint = (e) => {
    const r = svg.current.getBoundingClientRect();
    return { x: e.clientX - r.left, y: e.clientY - r.top, w: r.width, h: r.height };
  };

  function move(e) {
    if (!pointers.current.has(e.pointerId)) return;
    const before = [...pointers.current.values()];
    const p = screenPoint(e);
    pointers.current.set(e.pointerId, p);
    const after = [...pointers.current.values()];
    if (after.length === 1) {
      const old = before[0];
      const dx = ((p.x - old.x) / p.w) * (view.x1 - view.x0);
      const dy = ((p.y - old.y) / p.h) * (view.y1 - view.y0);
      setView((v) => ({ x0: v.x0 - dx, x1: v.x1 - dx, y0: v.y0 + dy, y1: v.y1 + dy }));
    } else if (after.length === 2) {
      const dist = (q) => Math.hypot(q[0].x - q[1].x, q[0].y - q[1].y);
      const factor = dist(before) / dist(after);
      if (Number.isFinite(factor)) zoom(Math.max(0.8, Math.min(1.2, factor)));
    }
  }

  const heroTex = result
    ? result.closed
      ? `${result.kind === 'area' ? 'A' : 'V'} = ${result.latex}`
      : result.formula
    : null;

  return (
    <div className={'graph-wrap ' + (compact ? 'compact' : '')}>
      {showControls && !compact && heroTex && (
        <div className="graph-hero-pill" aria-label={t('exactResult')}>
          <span className="graph-hero-dot" />
          <MathText tex={heroTex} display={false} />
        </div>
      )}

      <svg
        ref={svg}
        viewBox={`0 0 ${W} ${H}`}
        role="img"
        aria-label={t('graphTitle')}
        onPointerDown={(e) => {
          if (!showControls) return;
          svg.current.setPointerCapture(e.pointerId);
          pointers.current.set(e.pointerId, screenPoint(e));
        }}
        onPointerMove={move}
        onPointerUp={(e) => pointers.current.delete(e.pointerId)}
        onPointerCancel={(e) => pointers.current.delete(e.pointerId)}
        onDoubleClick={() => setView(data.base)}
        onWheel={(e) => {
          if (showControls) zoom(e.deltaY > 0 ? 1.1 : 0.9);
        }}
        style={{ touchAction: showControls ? 'none' : 'auto' }}
      >
        <defs>
          <clipPath id={clip}>
            <rect x={P} y={P} width={W - 2 * P} height={H - 2 * P} />
          </clipPath>
          <linearGradient id={clip + 'fill'} x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#0d9488" stopOpacity="0.34" />
            <stop offset="55%" stopColor="#14b8a6" stopOpacity="0.22" />
            <stop offset="100%" stopColor="#0284c7" stopOpacity="0.26" />
          </linearGradient>
          <pattern id={clip + 'hatch'} width="10" height="10" patternTransform="rotate(45 0 0)" patternUnits="userSpaceOnUse">
            <line x1="0" y1="0" x2="0" y2="10" stroke="#0d9488" strokeOpacity="0.16" strokeWidth="1.4" />
          </pattern>
        </defs>

        <rect x={P} y={P} width={W - 2 * P} height={H - 2 * P} fill="#ffffff" rx="8" />

        <g className="grid-lines">
          {xs.map((x) => (
            <line key={x} x1={X(x)} x2={X(x)} y1={P} y2={H - P} />
          ))}
          {ys.map((y) => (
            <line key={y} y1={Y(y)} y2={Y(y)} x1={P} x2={W - P} />
          ))}
        </g>

        {/* Bound vertical/horizontal dashed guide lines at a and b */}
        <g clipPath={`url(#${clip})`}>
          {input.variable === 'x' ? (
            <>
              <line x1={X(data.a)} x2={X(data.a)} y1={P} y2={H - P} stroke="#94a3b8" strokeWidth="1.2" strokeDasharray="4 4" />
              <line x1={X(data.b)} x2={X(data.b)} y1={P} y2={H - P} stroke="#94a3b8" strokeWidth="1.2" strokeDasharray="4 4" />
            </>
          ) : (
            <>
              <line x1={P} x2={W - P} y1={Y(data.a)} y2={Y(data.a)} stroke="#94a3b8" strokeWidth="1.2" strokeDasharray="4 4" />
              <line x1={P} x2={W - P} y1={Y(data.b)} y2={Y(data.b)} stroke="#94a3b8" strokeWidth="1.2" strokeDasharray="4 4" />
            </>
          )}
        </g>

        <g className="graph-axes">
          <line x1={P} x2={W - P + 10} y1={yf} y2={yf} />
          <line x1={xf} x2={xf} y1={P - 10} y2={H - P} />
          {/* Axis arrowheads */}
          <polygon points={`${W - P + 12},${yf} ${W - P + 5},${yf - 4} ${W - P + 5},${yf + 4}`} fill="#475569" />
          <polygon points={`${xf},${P - 12} ${xf - 4},${P - 5} ${xf + 4},${P - 5}`} fill="#475569" />
        </g>

        <g className="tick-labels">
          {xs.map((x) => (
            <text key={x} x={X(x)} y={H - P + 19} textAnchor="middle">
              {Math.abs(x) < 1e-9 ? '0' : Number(x.toPrecision(4))}
            </text>
          ))}
          {ys.map((y) => (
            <text key={y} x={P - 9} y={Y(y) + 4} textAnchor="end">
              {Math.abs(y) < 1e-9 ? '0' : Number(y.toPrecision(4))}
            </text>
          ))}
          <text x={W - P + 18} y={yf + 4} fontWeight="700" fill="#334155">x</text>
          <text x={xf + 10} y={P - 10} fontWeight="700" fill="#334155">y</text>
        </g>

        <g clipPath={`url(#${clip})`}>
          {/* Extended ghost curve tails outside [a, b] */}
          <path d={extPathF} fill="none" stroke="#0d9488" strokeWidth="1.7" strokeDasharray="5 5" opacity="0.34" />
          <path d={extPathG} fill="none" stroke="#ea580c" strokeWidth="1.7" strokeDasharray="5 5" opacity="0.34" />

          {/* Luminous gradient-shaded integration region + subtle textbook hatch */}
          <path d={region} fill={`url(#${clip + 'fill'})`} opacity={stage === 2 ? 0.42 : 1} />
          <path d={region} fill={`url(#${clip + 'hatch'})`} opacity={stage === 2 ? 0.35 : 0.85} />

          {count > 0 && Array.from({ length: count }, (_, i) => slice(i))}

          {/* Interactive representative dx / dy slice strip */}
          {repSample && (() => {
            const { v, thick, f, g, hVal } = repSample;
            const isY = input.variable === 'y';
            const rx = isY ? X(Math.min(f, g)) : X(v - thick / 2);
            const ry = isY ? Y(v + thick / 2) : Y(Math.max(f, g));
            const rw = isY ? Math.max(2, Math.abs(X(f) - X(g))) : Math.max(5, Math.abs(X(v + thick / 2) - X(v - thick / 2)));
            const rh = isY ? Math.max(5, Math.abs(Y(v + thick / 2) - Y(v - thick / 2))) : Math.max(2, Math.abs(Y(f) - Y(g)));
            const [p1x, p1y] = ptXY(v, f);
            const [p2x, p2y] = ptXY(v, g);
            const midX = (p1x + p2x) / 2;
            const midY = (p1y + p2y) / 2;
            const tag = `d${input.variable} · |f−g|=${fmtCoord(hVal)}`;
            const tw = Math.max(96, tag.length * 6.5 + 14);
            const bx = Math.min(W - P - tw - 6, Math.max(P + 6, midX + 12));
            const by = Math.min(H - P - 28, Math.max(P + 8, midY - 12));
            return (
              <g className="rep-slice-group">
                <rect x={rx} y={ry} width={rw} height={rh} rx="2" fill="rgba(124, 58, 237, 0.28)" stroke="#7c3aed" strokeWidth="1.6" />
                <circle cx={p1x} cy={p1y} r="4.5" fill="#0d9488" stroke="#ffffff" strokeWidth="1.8" />
                <circle cx={p2x} cy={p2y} r="4.5" fill="#ea580c" stroke="#ffffff" strokeWidth="1.8" />
                <rect x={bx} y={by} width={tw} height={22} rx="6" fill="rgba(255,255,255,0.95)" stroke="#7c3aed" strokeWidth="1.3" />
                <text x={bx + tw / 2} y={by + 14.5} textAnchor="middle" fill="#6d28d9" fontSize="10.5" fontWeight="700" fontFamily="JetBrains Mono, monospace">
                  {tag}
                </text>
              </g>
            );
          })()}

          {/* Bold vivid curves */}
          <path d={path} className="curve first" />
          <path d={path2} className="curve second" />

          {input.axis && (
            <line
              className="rotation-line"
              x1={['y-axis', 'x=h'].includes(input.axis) ? X(cn(input.axisValue || '0')) : P}
              x2={['y-axis', 'x=h'].includes(input.axis) ? X(cn(input.axisValue || '0')) : W - P}
              y1={['y-axis', 'x=h'].includes(input.axis) ? P : Y(cn(input.axisValue || '0'))}
              y2={['y-axis', 'x=h'].includes(input.axis) ? H - P : Y(cn(input.axisValue || '0'))}
            />
          )}

          {/* Glowing intersection & endpoint markers */}
          {!compact &&
            data.markers.map((m, idx) => {
              const [mx, my] = ptXY(m.v, m.dep);
              const cx = input.variable === 'y' ? m.dep : m.v;
              const cy = input.variable === 'y' ? m.v : m.dep;
              const label = `(${fmtCoord(cx)}, ${fmtCoord(cy)})`;
              const bw = Math.max(48, label.length * 6.5 + 12);
              const lx = Math.min(W - P - bw - 4, Math.max(P + 4, mx + (mx > W * 0.65 ? -bw - 10 : 10)));
              const ly = Math.min(H - P - 24, Math.max(P + 6, my + (my < P + 40 ? 10 : -26)));
              return (
                <g key={idx}>
                  <circle cx={mx} cy={my} r="8.5" fill={m.isCrossing ? 'rgba(13,148,136,0.22)' : 'rgba(234,88,12,0.18)'} />
                  <circle cx={mx} cy={my} r="4.6" fill={m.isCrossing ? '#0f766e' : '#ea580c'} stroke="#ffffff" strokeWidth="2" />
                  <rect x={lx} y={ly} width={bw} height={20} rx="6" fill="rgba(255,255,255,0.94)" stroke={m.isCrossing ? '#0d9488' : '#cbd5e1'} strokeWidth="1.2" />
                  <text x={lx + bw / 2} y={ly + 13.5} textAnchor="middle" fill="#0f172a" fontSize="10.5" fontWeight="700" fontFamily="JetBrains Mono, monospace">
                    {label}
                  </text>
                </g>
              );
            })}
        </g>

        <rect x={P} y={P} width={W - 2 * P} height={H - 2 * P} fill="none" stroke="#cbd5e1" strokeWidth="1" rx="8" />
      </svg>

      {showControls && (
        <div className="graph-controls">
          <button
            className={`slice-toggle-btn ${showSlice ? 'on' : ''}`}
            onClick={() => setShowSlice((s) => !s)}
            title={zh ? `顯示 / 隱藏微元切片 d${input.variable}` : `Toggle d${input.variable} slice`}
          >
            <Layers size={13} />
            <span>d{input.variable}</span>
          </button>
          <button className="icon-button" onClick={() => zoom(0.8)} aria-label={t('zoomIn')}><Plus size={15} /></button>
          <button className="icon-button" onClick={() => zoom(1.25)} aria-label={t('zoomOut')}><Minus size={15} /></button>
          <button className="icon-button" onClick={() => setView(data.base)} aria-label={t('fit')}><Maximize2 size={14} /></button>
        </div>
      )}

      <div className="graph-legend">
        <div className="legend-items-row">
          <span><i className="legend-dot green" />f({input.variable}) = {input.f}</span>
          <span><i className="legend-dot amber" />g({input.variable}) = {input.g || '0'}</span>
          {input.axis && <span><i className="legend-dot red" />{t('axis')}</span>}
        </div>
        {showControls && !compact && showSlice && (
          <label className="slice-scrubber">
            <span>{zh ? `切片位置 ${input.variable}₀` : `Slice ${input.variable}₀`}</span>
            <input
              type="range"
              min="0"
              max="1"
              step="0.01"
              value={sliceFrac}
              onChange={(e) => setSliceFrac(parseFloat(e.target.value))}
            />
          </label>
        )}
      </div>
    </div>
  );
}
