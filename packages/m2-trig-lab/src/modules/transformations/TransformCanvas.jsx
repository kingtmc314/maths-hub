import { useRef } from 'react';
import { useCanvas } from '../../hooks/useCanvas.js';
import { Plot, COLORS, piTicks, ticksFor } from '../../lib/plot.js';
import { piText } from '../../lib/exact.js';
import { fmt } from '../../lib/format.js';
import {
  baseFn,
  getAsymptotes,
  hasTurningExtrema,
  isAsymptotic,
  isBounded,
  periodValue,
} from './math.js';

const TAU = Math.PI * 2;

const COLORS_BY_BASE = {
  sin: '#2563EB',
  cos: '#E4572E',
  tan: '#6D4AFF',
  csc: '#0F766E',
  sec: '#B45309',
  cot: '#BE185D',
};

export function TransformCanvas({ base, A, B, C, D, lang }) {
  const animRef = useRef({ A, B, C, D });

  const canvasRef = useCanvas(
    (ctx, w, h) => {
      const target = { A, B, C, D };
      const cur = animRef.current;
      const ease = 0.2;
      for (const k of ['A', 'B', 'C', 'D']) {
        // Snap immediately across sign change on B so it never passes through B=0
        if (k === 'B' && cur.B * target.B <= 0) {
          cur.B = target.B;
          continue;
        }
        cur[k] += (target[k] - cur[k]) * ease;
        if (Math.abs(target[k] - cur[k]) < 1e-4) cur[k] = target[k];
      }

      const curA = cur.A;
      const curB = cur.B;
      const curC = cur.C;
      const curD = cur.D;
      const absA = Math.abs(A);
      const isFlat = absA < 1e-9;
      const asymptotic = isAsymptotic(base);
      const yHalf = asymptotic ? Math.max(4, absA * 2.5 + 1.2) : Math.max(1.6, absA + 0.95);
      const yMin = D - yHalf;
      const yMax = D + yHalf;
      const color = COLORS_BY_BASE[base] || '#2563EB';
      const small = w < 420;

      const plot = new Plot(ctx, w, h, {
        padL: small ? 32 : 40,
        padR: 14,
        padT: 18,
        padB: 26,
        xMin: -TAU,
        xMax: TAU,
        yMin,
        yMax,
      });
      plot.clear('#FDFDFB');

      const gridX = piTicks(-TAU, TAU, Math.PI / 2);
      const labelX = piTicks(-TAU, TAU, Math.PI);
      const yTicks = ticksFor(yMin, yMax, 6);
      plot.grid({ xTicks: gridX, yTicks, color: '#E9EEED' });
      plot.axes({
        xTicks: labelX,
        yTicks,
        xFmt: (v) => piText(v),
        yFmt: (v) => fmt(v, 1),
        color: '#B6C2C4',
        tickSize: 4,
        fontSize: small ? 8.5 : 9.5,
        labelPills: true,
        xLabel: 'x',
      });

      // Dynamic vertical asymptotes across entire [-2π, 2π] domain (even for large |B| or B < 0)
      if (asymptotic && !isFlat && Math.abs(B) >= 1e-9) {
        const asym = getAsymptotes(base, B, C, -TAU + 1e-4, TAU - 1e-4);
        plot.asymptotes(
          asym.map((a) => a.x),
          { color, showLabel: false },
        );
        // Label up to 6 asymptotes evenly so labels never overlap
        const stride = asym.length > 6 ? Math.ceil(asym.length / 6) : 1;
        asym.forEach((a, i) => {
          if (i % stride !== 0) return;
          const px = plot.sx(a.x);
          if (px < plot.pad.l + 24 || px > plot.pad.l + plot.plotW - 24) return;
          plot.text(px, plot.pad.t + 7 + ((i / stride) % 2) * 12, `x=${piText(a.x, 48)}`, {
            color,
            size: small ? 7.5 : 8.5,
            font: '"IBM Plex Mono", monospace',
            pill: true,
          });
        });
      }

      // Parent reference curve (grey dashed)
      plot.curve(baseFn(base), { color: '#AEBABC', width: 1.4, dash: [5, 4], samples: 1000, opacity: 0.9 });

      // Midline y = D
      plot.hLine(curD, { color: '#8B9AA0', width: 1, dash: [2, 3], opacity: 0.85 });

      // Transformed curve
      if (isFlat) {
        plot.hLine(curD, { color, width: 3 });
        plot.text(
          plot.pad.l + plot.plotW - 8,
          plot.sy(curD) - 10,
          lang === 'zh' ? `A = 0：常數線 y = ${fmt(D, 2)}` : `A = 0: flat line y = ${fmt(D, 2)}`,
          {
            color,
            size: small ? 8.5 : 9.5,
            font: '"IBM Plex Mono", monospace',
            align: 'right',
            pill: true,
          },
        );
      } else {
        const fn = baseFn(base);
        const f = (x) => curA * fn(curB * (x - curC)) + curD;
        plot.curve(f, { color, width: 2.8, samples: Math.min(2400, Math.max(1200, Math.round(Math.abs(B) * 600))) });
      }

      // Max/min or turning-point bands
      if (!isFlat && (isBounded(base) || hasTurningExtrema(base))) {
        const yHi = D + absA;
        const yLo = D - absA;
        plot.hLine(yHi, { color: '#C3CFD0', width: 1, dash: [4, 4] });
        plot.hLine(yLo, { color: '#C3CFD0', width: 1, dash: [4, 4] });
        const hiTag = isBounded(base) ? `max = ${fmt(yHi, 2)}` : `y = ${fmt(yHi, 2)}`;
        const loTag = isBounded(base) ? `min = ${fmt(yLo, 2)}` : `y = ${fmt(yLo, 2)}`;
        plot.text(plot.pad.l + plot.plotW - 6, plot.sy(yHi) - 7, hiTag, {
          color,
          size: small ? 8 : 9,
          font: '"IBM Plex Mono", monospace',
          align: 'right',
          pill: true,
        });
        plot.text(plot.pad.l + plot.plotW - 6, plot.sy(yLo) + 7, loTag, {
          color,
          size: small ? 8 : 9,
          font: '"IBM Plex Mono", monospace',
          align: 'right',
          baseline: 'top',
          pill: true,
        });

        // Amplitude guide for bounded curves (safe for BOTH B > 0 and B < 0!)
        if (isBounded(base) && absA > 0.08 && Math.abs(B) > 1e-9) {
          const Tpos = periodValue(B, base);
          let xA;
          if (base === 'sin') {
            // A sin(B(x - C)) = +|A| => sin(B(x - C)) = sign(A) => B(x - C) = sign(A) * π/2
            xA = C + ((A >= 0 ? 1 : -1) * Math.PI) / (2 * B);
          } else {
            // A cos(B(x - C)) = +|A| => cos(B(x - C)) = sign(A) => B(x - C) = 0 or π
            xA = C + (A >= 0 ? 0 : Math.PI / Math.abs(B));
          }
          // Wrap xA cleanly near 0 using positive period Tpos (no infinite loop!)
          if (Number.isFinite(Tpos) && Tpos > 1e-6) {
            xA -= Math.round(xA / Tpos) * Tpos;
          }
          if (xA > -TAU + 0.15 && xA < TAU - 0.15) {
            plot.segment(xA, D, xA, D + absA, { color, width: 1.7, dash: [3, 3] });
            plot.segment(xA - 0.08, D, xA + 0.08, D, { color, width: 1.7 });
            plot.segment(xA - 0.08, D + absA, xA + 0.08, D + absA, { color, width: 1.7 });
            const right = plot.sx(xA) + 72 < w - 6;
            plot.text(plot.sx(xA) + (right ? 8 : -8), plot.sy(D + absA / 2), `|A|=${fmt(absA, 2)}`, {
              color,
              size: small ? 8 : 9,
              font: '"IBM Plex Mono", monospace',
              align: right ? 'left' : 'right',
              pill: true,
            });
          }
        }
      }

      // Period bracket (using positive |B| period T)
      const T = periodValue(B, base);
      if (!isFlat && Number.isFinite(T) && T > 0.08) {
        const yB = yMin + (yMax - yMin) * 0.09;
        let x1 = C;
        while (x1 > TAU - T) x1 -= T;
        while (x1 < -TAU) x1 += T;
        const x2 = Math.min(x1 + T, TAU - 0.04);
        if (x2 > x1 + 0.08 && x1 >= -TAU) {
          const midPx = Math.min(
            Math.max((plot.sx(x1) + plot.sx(x2)) / 2, plot.pad.l + 46),
            plot.pad.l + plot.plotW - 46,
          );
          const label = `T = ${piText(T, 48)}`;
          plot.segment(x1, yB, x2, yB, { color: COLORS.signal, width: 1.3 });
          plot.segment(x1, yB - 0.07, x1, yB + 0.07, { color: COLORS.signal, width: 1.3 });
          plot.segment(x2, yB - 0.07, x2, yB + 0.07, { color: COLORS.signal, width: 1.3 });
          plot.text(midPx, plot.sy(yB) - 9, label, {
            color: COLORS.signal,
            size: small ? 8 : 9,
            font: '"IBM Plex Mono", monospace',
            pill: true,
          });
        }
      }

      // Horizontal shift arrow
      if (Math.abs(C) > 0.04) {
        const yS = yMin + (yMax - yMin) * 0.24;
        plot.arrow(0, yS, C, yS, { color: COLORS.amber, width: 1.4, head: 5.5 });
        plot.text(plot.sx(C / 2), plot.sy(yS) - 9, `C = ${piText(C, 24)}`, {
          color: COLORS.amber,
          size: small ? 8 : 9,
          font: '"IBM Plex Mono", monospace',
          pill: true,
        });
      }

      // Badge when B < 0
      if (B < 0 && !isFlat) {
        plot.text(
          plot.pad.l + 8,
          plot.pad.t + 8,
          lang === 'zh' ? 'B < 0：水平反射' : 'B < 0: horizontal reflection',
          {
            color: COLORS.coral,
            size: small ? 8 : 9,
            font: '"IBM Plex Mono", monospace',
            align: 'left',
            pill: true,
          },
        );
      }

      plot.frameTicks();
    },
    [base, A, B, C, D, lang],
    { animate: true },
  );

  return (
    <div className="canvas-frame min-h-[280px] flex-1 w-full md:min-h-0">
      <canvas ref={canvasRef} aria-label={lang === 'zh' ? '三角函數圖像變換' : 'Trigonometric graph transformation'} />
    </div>
  );
}
