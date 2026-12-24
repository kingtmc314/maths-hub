import { useRef } from 'react';
import { useCanvas } from '../../hooks/useCanvas.js';
import { Plot, COLORS, piTicks } from '../../lib/plot.js';
import { piText } from '../../lib/exact.js';
import { FN_MAP, TRIG_FUNCTIONS, fnValue } from './functions.js';

const TAU = Math.PI * 2;

export function TrigGraphCanvas({ thetaRef, curves, lang, onAngleChange }) {
  const dragging = useRef(false);

  const scrub = (event) => {
    if (!onAngleChange) return;
    const rect = event.currentTarget.getBoundingClientRect();
    const padL = rect.width < 340 ? 28 : 36;
    const padR = 12;
    const plotW = Math.max(1, rect.width - padL - padR);
    const frac = Math.max(0, Math.min(1, (event.clientX - rect.left - padL) / plotW));
    const angle = -TAU + frac * (TAU * 2);
    onAngleChange(angle);
  };

  const canvasRef = useCanvas(
    (ctx, w, h) => {
      const theta = thetaRef.current;
      const padL = w < 340 ? 28 : 36;
      const padR = 12;
      const padT = 14;
      const padB = 24;
      const plot = new Plot(ctx, w, h, {
        padL,
        padR,
        padT,
        padB,
        xMin: -TAU,
        xMax: TAU,
        yMin: -3.1,
        yMax: 3.1,
      });
      plot.clear('#FDFDFB');

      const gridTicks = piTicks(-TAU, TAU, Math.PI / 2);
      const labelTicks = piTicks(-TAU, TAU, Math.PI);
      const yTicks = [-3, -2, -1, 0, 1, 2, 3];
      plot.grid({ xTicks: gridTicks, yTicks, color: '#E9EEED' });

      plot.axes({
        xTicks: labelTicks,
        yTicks: [-3, -2, -1, 1, 2, 3],
        xFmt: (v) => piText(v),
        yFmt: (v) => String(v),
        color: '#B6C2C4',
        tickSize: 4,
        fontSize: w < 340 ? 8 : 9,
        xLabel: 'x',
        labelPills: true,
      });

      const tanAsym = [];
      for (let k = -2; k <= 2; k += 1) tanAsym.push(Math.PI / 2 + k * Math.PI);
      const sinAsym = [];
      for (let k = -2; k <= 2; k += 1) sinAsym.push(k * Math.PI);

      if (curves.tan || curves.sec) {
        plot.asymptotes(
          tanAsym.filter((x) => x > -TAU && x < TAU),
          { color: '#6D4AFF', label: '', showLabel: false },
        );
      }
      if (curves.csc || curves.cot) {
        plot.asymptotes(
          sinAsym.filter((x) => x > -TAU + 0.01 && x < TAU - 0.01),
          { color: '#0F766E', label: '', showLabel: false },
        );
      }

      const order = ['cot', 'csc', 'sec', 'tan', 'cos', 'sin'];
      for (const key of order) {
        if (!curves[key]) continue;
        const f = FN_MAP[key];
        plot.curve(
          (x) => {
            const v = fnValue(key, x);
            return v === null ? NaN : v;
          },
          { color: f.color, width: key === 'sin' || key === 'cos' ? 2.4 : 1.9, samples: 1100 },
        );
      }

      plot.vLine(theta, { color: '#0F2027', width: 1.2, dash: [3, 3], opacity: 0.6 });

      let labelIndex = 0;
      for (const key of ['sin', 'cos', 'tan', 'csc', 'sec', 'cot']) {
        if (!curves[key]) continue;
        const v = fnValue(key, theta);
        if (v === null || Math.abs(v) > 3.05) continue;
        const f = FN_MAP[key];
        plot.dot(theta, v, { r: 4.5, fill: f.color, stroke: '#fff', strokeWidth: 1.5 });
        if (labelIndex < 2 && w >= 320) {
          const isSin = key === 'sin';
          const below = isSin ? v >= 0 : v < 0;
          const canRight = plot.sx(theta) + 60 < w - 6;
          const canLeft = plot.sx(theta) - 60 > plot.pad.l + 4;
          const toRight = isSin ? canRight || !canLeft : !canLeft && canRight;
          plot.text(
            plot.sx(theta) + (toRight ? 7 : -7),
            plot.sy(v) + (below ? 10 : -10),
            `${f.short} ${v.toFixed(2)}`,
            {
              color: f.color,
              size: w < 340 ? 8 : 8.5,
              font: '"IBM Plex Mono", monospace',
              align: toRight ? 'left' : 'right',
              baseline: below ? 'top' : 'bottom',
              pill: true,
            },
          );
        }
        labelIndex += 1;
      }

      const captionX = plot.pad.l + plot.plotW - 6;
      plot.text(captionX, plot.pad.t + 8, `θ = ${piText(theta)}`, {
        color: COLORS.ink,
        size: w < 340 ? 8 : 9,
        font: '"IBM Plex Mono", monospace',
        pill: true,
        align: 'right',
        baseline: 'middle',
      });

      plot.frameTicks();
    },
    [curves, lang],
    { animate: true },
  );

  return (
    <div className="canvas-frame min-h-[220px] flex-1 w-full md:min-h-0">
      <canvas
        ref={canvasRef}
        className={onAngleChange ? 'cursor-ew-resize' : ''}
        aria-label={lang === 'zh' ? '三角函數圖像' : 'Trigonometric graph'}
        onPointerDown={(e) => {
          if (!onAngleChange) return;
          dragging.current = true;
          e.currentTarget.setPointerCapture?.(e.pointerId);
          scrub(e);
        }}
        onPointerMove={(e) => {
          if (dragging.current) scrub(e);
        }}
        onPointerUp={(e) => {
          dragging.current = false;
          e.currentTarget.releasePointerCapture?.(e.pointerId);
        }}
        onPointerCancel={() => {
          dragging.current = false;
        }}
      />
    </div>
  );
}

export function CurveLegend({ curves, onToggle }) {
  return (
    <div className="flex flex-wrap gap-1">
      {TRIG_FUNCTIONS.map((f) => (
        <button
          key={f.key}
          type="button"
          onClick={() => onToggle(f.key)}
          aria-pressed={curves[f.key]}
          className="inline-flex items-center gap-1 rounded-full border px-2 py-[2px] text-[10px] font-semibold transition-all"
          style={{
            borderColor: curves[f.key] ? f.color : '#DDE3E6',
            background: curves[f.key] ? `${f.color}12` : '#fff',
            color: curves[f.key] ? f.color : '#8B9AA0',
          }}
        >
          <span className="h-1.5 w-3 rounded-full" style={{ background: curves[f.key] ? f.color : '#CBD5D6' }} />
          {f.short}
        </button>
      ))}
    </div>
  );
}
