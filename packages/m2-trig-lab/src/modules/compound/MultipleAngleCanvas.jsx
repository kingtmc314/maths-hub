import { useRef } from 'react';
import { useCanvas } from '../../hooks/useCanvas.js';
import { Plot, COLORS, piTicks } from '../../lib/plot.js';
import { piText } from '../../lib/exact.js';

const TAU = Math.PI * 2;

export function multiplePair(mode, fn) {
  if (mode === 'double') {
    if (fn === 'sin') {
      return {
        lhs: (x) => Math.sin(2 * x),
        rhs: (x) => 2 * Math.sin(x) * Math.cos(x),
        lhsTex: '\\sin 2x',
        rhsTex: '2\\sin x\\cos x',
      };
    }
    return {
      lhs: (x) => Math.cos(2 * x),
      rhs: (x) => Math.cos(x) ** 2 - Math.sin(x) ** 2,
      lhsTex: '\\cos 2x',
      rhsTex: '\\cos^2 x-\\sin^2 x',
    };
  }
  if (fn === 'sin') {
    return {
      lhs: (x) => Math.sin(3 * x),
      rhs: (x) => 3 * Math.sin(x) - 4 * Math.sin(x) ** 3,
      lhsTex: '\\sin 3x',
      rhsTex: '3\\sin x-4\\sin^3 x',
    };
  }
  return {
    lhs: (x) => Math.cos(3 * x),
    rhs: (x) => 4 * Math.cos(x) ** 3 - 3 * Math.cos(x),
    lhsTex: '\\cos 3x',
    rhsTex: '4\\cos^3 x-3\\cos x',
  };
}

export function MultipleAngleCanvas({ mode, fn, angle, lang }) {
  const animRef = useRef(angle);
  const canvasRef = useCanvas(
    (ctx, w, h) => {
      let cur = animRef.current;
      cur += (angle - cur) * 0.18;
      if (Math.abs(angle - cur) < 1e-4) cur = angle;
      animRef.current = cur;

      const small = w < 430;
      const plot = new Plot(ctx, w, h, {
        padL: small ? 30 : 38,
        padR: 14,
        padT: 18,
        padB: 26,
        xMin: -TAU,
        xMax: TAU,
        yMin: -1.65,
        yMax: 1.65,
      });
      plot.clear('#FDFDFB');

      const xt = piTicks(-TAU, TAU, Math.PI / 2);
      plot.grid({ xTicks: xt, yTicks: [-1, 0, 1], color: '#EDF1F1' });
      plot.axes({
        xTicks: piTicks(-TAU, TAU, Math.PI),
        yTicks: [-1, 1],
        xFmt: (v) => piText(v),
        yFmt: (v) => String(v),
        xLabel: 'x',
        tickSize: 4,
        fontSize: small ? 8.5 : 9.5,
        labelPills: true,
      });

      const { lhs, rhs } = multiplePair(mode, fn);

      plot.curve(lhs, { color: COLORS.blue, width: 3.2, samples: 1400 });
      plot.curve(rhs, { color: COLORS.coral, width: 1.8, dash: [7, 6], samples: 1400, opacity: 0.95 });

      plot.vLine(cur, { color: '#0F2027', width: 1, dash: [3, 3], opacity: 0.45 });
      const y = lhs(cur);
      plot.dot(cur, y, { r: 6, fill: COLORS.coral, stroke: '#fff', strokeWidth: 2 });
      plot.dot(cur, y, { r: 2.2, fill: '#fff', strokeWidth: 0 });

      plot.text(plot.sx(cur) + (cur > 1.2 ? -8 : 8), plot.sy(y) - 14, `x = ${Math.round((cur * 180) / Math.PI)}°`, {
        color: COLORS.ink,
        size: small ? 8 : 9,
        font: '"IBM Plex Mono", monospace',
        align: cur > 1.2 ? 'right' : 'left',
        baseline: 'bottom',
        pill: true,
      });

      plot.text(plot.pad.l + 8, plot.pad.t + 8, lang === 'zh' ? '兩條曲線完全重合' : 'LHS and RHS curves coincide', {
        color: COLORS.graphite,
        size: small ? 8 : 9,
        font: '"IBM Plex Sans", sans-serif',
        align: 'left',
        baseline: 'top',
        pill: true,
      });
    },
    [mode, fn, angle, lang],
    { animate: true },
  );

  return (
    <div className="canvas-frame min-h-[260px] flex-1 w-full md:min-h-0">
      <canvas
        ref={canvasRef}
        role="img"
        aria-label={
          lang === 'zh'
            ? '倍角公式左右兩邊的函數圖像完全重合'
            : 'Graphs of both sides of a multiple-angle identity coincide'
        }
      />
    </div>
  );
}
