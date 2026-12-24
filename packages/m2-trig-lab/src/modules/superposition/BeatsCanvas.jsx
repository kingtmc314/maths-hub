import { useRef } from 'react';
import { useCanvas } from '../../hooks/useCanvas.js';
import { Plot, COLORS, piTicks } from '../../lib/plot.js';
import { piText } from '../../lib/exact.js';
import { fmt } from '../../lib/format.js';

const TAU = Math.PI * 2;

export function BeatsCanvas({ A, B, showEnvelope, showComponents, lang }) {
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
      const d = a - b;
      const small = w < 480;
      const plot = new Plot(ctx, w, h, {
        padL: small ? 30 : 38,
        padR: 14,
        padT: 16,
        padB: 30,
        xMin: -TAU,
        xMax: TAU,
        yMin: -2.55,
        yMax: 2.55,
      });
      plot.clear('#FDFDFB');
      const xt = piTicks(-TAU, TAU, Math.PI / 2);
      plot.grid({ xTicks: xt, yTicks: [-2, -1, 0, 1, 2], color: '#EDF1F1' });
      plot.axes({
        xTicks: xt,
        yTicks: [-2, -1, 0, 1, 2],
        xFmt: (v) => piText(v),
        yFmt: (v) => String(v),
        xLabel: 'x',
        yLabel: 'y',
        tickSize: 4,
        fontSize: small ? 8.5 : 9.5,
        labelPills: true,
      });

      const env = (x) => 2 * Math.cos((d * x) / 2);
      const sum = (x) => Math.sin(a * x) + Math.sin(b * x);

      // soft band between the two envelopes
      if (showEnvelope && Math.abs(d) > 1e-6) {
        ctx.save();
        plot.clip();
        ctx.beginPath();
        for (let i = 0; i <= 240; i += 1) {
          const x = -TAU + (TAU * 2 * i) / 240;
          const y = env(x);
          if (i === 0) ctx.moveTo(plot.sx(x), plot.sy(y));
          else ctx.lineTo(plot.sx(x), plot.sy(y));
        }
        for (let i = 240; i >= 0; i -= 1) {
          const x = -TAU + (TAU * 2 * i) / 240;
          ctx.lineTo(plot.sx(x), plot.sy(-env(x)));
        }
        ctx.closePath();
        ctx.fillStyle = 'rgba(109,74,255,0.055)';
        ctx.fill();
        ctx.restore();
      }

      // beat nodes
      if (showEnvelope && Math.abs(d) > 1e-6) {
        const step = Math.PI / Math.abs(d);
        for (let x = -step; x > -TAU; x -= 2 * step) {
          plot.vLine(x, { color: 'rgba(109,74,255,0.22)', width: 1, dash: [2, 4] });
        }
        for (let x = step; x < TAU; x += 2 * step) {
          plot.vLine(x, { color: 'rgba(109,74,255,0.22)', width: 1, dash: [2, 4] });
        }
        // one annotated beat period
        if (step <= Math.PI * 1.6) {
          plot.xBracket(-step, step, -2.34, `${lang === 'zh' ? '拍頻週期' : 'beat period'} = ${fmt(2 * step, 3)}`, {
            color: COLORS.violet,
            size: small ? 8 : 9,
          });
        }
      }

      if (showComponents) {
        plot.curve((x) => Math.sin(a * x), { color: COLORS.blue, width: 1.3, dash: [5, 4], opacity: 0.55 });
        plot.curve((x) => Math.sin(b * x), { color: COLORS.coral, width: 1.3, dash: [2, 3], opacity: 0.6 });
      }

      if (showEnvelope) {
        plot.curve(env, { color: COLORS.violet, width: 1.6, dash: [6, 4], opacity: 0.85 });
        plot.curve((x) => -env(x), { color: COLORS.violet, width: 1.6, dash: [6, 4], opacity: 0.85 });
      }

      plot.curve(sum, { color: COLORS.ink, width: 2.4 });

      // zero line on top of grid
      plot.hLine(0, { color: '#C6D1D1', width: 1 });

      // label the first envelope maximum
      if (showEnvelope) {
        plot.text(plot.sx(0), plot.sy(2) - 6, lang === 'zh' ? '包絡線 ±2cos((A−B)x/2)' : 'envelope ±2cos((A−B)x/2)', {
          color: COLORS.violet,
          size: small ? 8 : 9.5,
          font: '"IBM Plex Mono", monospace',
          align: 'left',
          baseline: 'bottom',
          pill: true,
        });
      }
    },
    [A, B, showEnvelope, showComponents, lang],
    { animate: true },
  );

  return (
    <canvas
      ref={canvasRef}
      className="h-full w-full"
      role="img"
      aria-label={
        lang === 'zh'
          ? '兩個正弦波的疊加、包絡線與拍頻'
          : 'Superposition of two sine waves with envelope and beats'
      }
    />
  );
}
