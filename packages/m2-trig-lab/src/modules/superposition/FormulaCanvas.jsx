import { useRef } from 'react';
import { useCanvas } from '../../hooks/useCanvas.js';
import { Plot, COLORS, piTicks } from '../../lib/plot.js';
import { piText } from '../../lib/exact.js';

const TAU = Math.PI * 2;

export function FormulaCanvas({ mode, A, B, lang }) {
  const animRef = useRef({ A, B });
  const canvasRef = useCanvas(
    (ctx, w, h) => {
      const cur = animRef.current;
      for (const k of ['A', 'B']) {
        const target = k === 'A' ? A : B;
        cur[k] += (target - cur[k]) * 0.16;
        if (Math.abs(target - cur[k]) < 1e-4) cur[k] = target;
      }
      const a = cur.A;
      const b = cur.B;
      const small = w < 480;
      const isSum = mode === 'sum';
      const plot = new Plot(ctx, w, h, {
        padL: small ? 30 : 38,
        padR: 14,
        padT: 18,
        padB: 28,
        xMin: -TAU,
        xMax: TAU,
        yMin: isSum ? -2.45 : -1.25,
        yMax: isSum ? 2.45 : 1.25,
      });
      plot.clear('#FDFDFB');

      const xt = piTicks(-TAU, TAU, Math.PI / 2);
      const yTicks = isSum ? [-2, -1, 0, 1, 2] : [-1, 0, 1];
      plot.grid({ xTicks: xt, yTicks, color: '#EDF1F1' });
      plot.axes({
        xTicks: piTicks(-TAU, TAU, Math.PI),
        yTicks,
        xFmt: (v) => piText(v),
        yFmt: (v) => String(v),
        xLabel: 'x',
        tickSize: 4,
        fontSize: small ? 8.5 : 9.5,
        labelPills: true,
      });

      const lhs = isSum
        ? (x) => Math.sin(a * x) + Math.sin(b * x)
        : (x) => Math.sin(a * x) * Math.cos(b * x);
      const rhs = isSum
        ? (x) => 2 * Math.sin(((a + b) * x) / 2) * Math.cos(((a - b) * x) / 2)
        : (x) => 0.5 * (Math.sin((a + b) * x) + Math.sin((a - b) * x));

      plot.curve(lhs, { color: COLORS.blue, width: 3, samples: 1600 });
      plot.curve(rhs, { color: COLORS.coral, width: 1.8, dash: [7, 6], samples: 1600, opacity: 0.95 });

      plot.text(plot.pad.l + 8, plot.pad.t + 8, lang === 'zh' ? '兩邊完全重合' : 'LHS and RHS coincide', {
        color: COLORS.graphite,
        size: small ? 8 : 9,
        font: '"IBM Plex Sans", sans-serif',
        align: 'left',
        baseline: 'top',
        pill: true,
      });
    },
    [mode, A, B, lang],
    { animate: true },
  );

  return (
    <canvas
      ref={canvasRef}
      className="h-full w-full"
      role="img"
      aria-label={
        lang === 'zh'
          ? '和差化積或積化和差恆等式的左右兩邊圖像'
          : 'Graphs of both sides of a sum-to-product or product-to-sum identity'
      }
    />
  );
}
