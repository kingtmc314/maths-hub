import { useRef } from 'react';
import { useCanvas } from '../../hooks/useCanvas.js';
import { Plot, COLORS } from '../../lib/plot.js';

const MONO = '"IBM Plex Mono", monospace';
const SERIF = '"Fraunces", serif';

const clamp01 = (v) => Math.max(0, Math.min(1, v));

function rightMark(plot, vx, vy, u, v, s = 0.035, color = '#9AA9AC') {
  plot.poly(
    [
      [vx + u[0] * s, vy + u[1] * s],
      [vx + (u[0] + v[0]) * s, vy + (u[1] + v[1]) * s],
      [vx + v[0] * s, vy + v[1] * s],
    ],
    { close: false, stroke: color, width: 1.1, opacity: 0.9 },
  );
}

/** Check whether (A, B, op) fits the first-quadrant acute rectangle proof. */
export function isAcuteProof(Adeg, Bdeg, op) {
  if (op === '+') return Adeg >= 5 && Bdeg >= 5 && Adeg + Bdeg <= 85;
  return Bdeg >= 5 && Adeg <= 85 && Adeg - Bdeg >= 5;
}

function makeEqualPlot(ctx, w, h, cx, cy, halfSpan, pad = { l: 26, r: 16, t: 16, b: 22 }) {
  const plotW = Math.max(10, w - pad.l - pad.r);
  const plotH = Math.max(10, h - pad.t - pad.b);
  let spanX;
  let spanY;
  if (plotW >= plotH) {
    spanY = halfSpan * 2;
    spanX = spanY * (plotW / plotH);
  } else {
    spanX = halfSpan * 2;
    spanY = spanX * (plotH / plotW);
  }
  return new Plot(ctx, w, h, {
    padL: pad.l,
    padR: pad.r,
    padT: pad.t,
    padB: pad.b,
    xMin: cx - spanX / 2,
    xMax: cx + spanX / 2,
    yMin: cy - spanY / 2,
    yMax: cy + spanY / 2,
  });
}

export function CompoundCanvas({ Adeg, Bdeg, op = '+', step, lang }) {
  const stepRef = useRef(step);
  stepRef.current = step;
  const easeRef = useRef(step);

  const canvasRef = useCanvas(
    (ctx, w, h) => {
      const target = stepRef.current;
      easeRef.current += (target - easeRef.current) * 0.2;
      if (Math.abs(target - easeRef.current) < 0.002) easeRef.current = target;
      const e = easeRef.current;

      const A = (Adeg * Math.PI) / 180;
      const B = (Bdeg * Math.PI) / 180;
      const sign = op === '-' ? -1 : 1;
      const total = A + sign * B;
      const acute = isAcuteProof(Adeg, Bdeg, op);
      const small = w < 400;

      const ca = Math.cos(A);
      const sa = Math.sin(A);
      const cb = Math.cos(B);
      const sb = Math.sin(B);

      // Foot F = (cos B) * u_A; P = F + sign * (sin B) * u_A^\perp = (cos(A±B), sin(A±B))
      const Fx = cb * ca;
      const Fy = cb * sa;
      const Px = Math.cos(total);
      const Py = Math.sin(total);

      const t1 = clamp01(e);
      const t2 = clamp01(e - 1);
      const t3 = clamp01(e - 2);

      const label = (plot, x, y, text, color, opts = {}) =>
        plot.text(x, y, text, {
          color,
          size: small ? 8 : 9.2,
          font: MONO,
          pill: true,
          ...opts,
        });

      if (acute) {
        // ---- First-quadrant Textbook Rectangle Geometric Proof ----
        const plot = makeEqualPlot(ctx, w, h, 0.5, 0.48, 0.64, { l: 26, r: 16, t: 22, b: 24 });
        plot.clear('#FDFDFB');

        const ticks = [0, 0.25, 0.5, 0.75, 1];
        plot.grid({ xTicks: ticks, yTicks: ticks, color: '#EEF2F1' });
        plot.hLine(0, { color: '#B6C4C4', width: 1 });
        plot.vLine(0, { color: '#B6C4C4', width: 1 });
        plot.arrow(0, 0, 1.08, 0, { color: '#B6C4C4', width: 1, head: 5 });
        plot.arrow(0, 0, 0, 1.06, { color: '#B6C4C4', width: 1, head: 5 });

        // Unit quarter-circle guide
        plot.arc(0, 0, 1, 0, Math.PI / 2, { stroke: '#D5DFDF', width: 1, dash: [4, 4] });

        // Outer bounding rectangle for P
        plot.poly(
          [
            [0, 0],
            [Px, 0],
            [Px, Py],
            [0, Py],
          ],
          { fill: 'rgba(14,124,123,0.035)', stroke: '#C9D6D5', width: 1, dash: [4, 4] },
        );

        // Inner projection rectangle (S-Q-R-F)
        if (t2 > 0) {
          plot.poly(
            [
              [Fx, 0],
              [Px, 0],
              [Px, Fy],
              [Fx, Fy],
            ],
            { fill: `rgba(180,83,9,${0.07 * t2})`, stroke: '#D8C7AE', width: 1, dash: [3, 3], opacity: t2 },
          );
        }

        // Triangle O-F-P
        plot.poly(
          [
            [0, 0],
            [Fx, Fy],
            [Px, Py],
          ],
          { fill: 'rgba(14,124,123,0.10)', stroke: 'rgba(14,124,123,0.28)', width: 1 },
        );

        // Triangle O-F-S (step 1)
        if (t1 > 0) {
          plot.poly(
            [
              [0, 0],
              [Fx, Fy],
              [Fx, 0],
            ],
            { fill: `rgba(37,99,235,${0.10 * t1})`, stroke: 'rgba(37,99,235,0.25)', width: 1, opacity: t1 },
          );
        }

        // Triangle F-R-P (step 2)
        if (t2 > 0) {
          plot.poly(
            [
              [Fx, Fy],
              [Px, Fy],
              [Px, Py],
            ],
            { fill: `rgba(109,74,255,${0.10 * t2})`, stroke: 'rgba(109,74,255,0.25)', width: 1, opacity: t2 },
          );
        }

        // Right-angle marks
        const perpDir = op === '+' ? [-sa, ca] : [sa, -ca];
        rightMark(plot, Fx, Fy, [-ca, -sa], perpDir, 0.034);
        rightMark(plot, Fx, 0, [-1, 0], [0, 1], 0.03, '#B6C4C4');
        if (t2 > 0.35) {
          rightMark(plot, Px, Fy, [op === '+' ? 1 : -1, 0], [0, op === '+' ? 1 : -1], 0.03, '#C9B79E');
        }

        // Core sides: OP, OF, FP
        plot.segment(0, 0, Px, Py, { color: COLORS.ink, width: 2.1 });
        plot.segment(0, 0, Fx, Fy, { color: COLORS.signal, width: 2.5 });
        plot.segment(Fx, Fy, Px, Py, { color: COLORS.coral, width: 2.5 });

        // Step 1: OS, FS
        if (t1 > 0.01) {
          plot.segment(0, 0, Fx, 0, { color: COLORS.blue, width: 3.1, opacity: t1 });
          plot.segment(Fx, 0, Fx, Fy, { color: COLORS.amber, width: 3.1, opacity: t1 });
        }

        // Step 2: FR (horizontal) & PR (vertical)
        if (t2 > 0.01) {
          plot.segment(Fx, Fy, Px, Fy, { color: COLORS.violet, width: 3.1, opacity: t2 });
          plot.segment(Px, Fy, Px, Py, { color: COLORS.teal, width: 3.1, opacity: t2 });
        }

        // Step 3: Resultant OQ = cos(A±B) and PQ = sin(A±B)
        if (t3 > 0.01) {
          plot.segment(0, -0.025, Px, -0.025, { color: COLORS.coral, width: 3.2, opacity: t3 });
          plot.segment(Px + 0.025, 0, Px + 0.025, Py, { color: COLORS.magenta, width: 3.2, opacity: t3 });
        }

        // Angle arcs
        const rA = 0.21;
        plot.arc(0, 0, rA, 0, A, { stroke: COLORS.amber, width: 1.6 });
        if (op === '+') {
          plot.arc(0, 0, rA + 0.075, A, total, { stroke: COLORS.signal, width: 1.8 });
          plot.text(plot.sx((rA + 0.03) * Math.cos(A / 2)), plot.sy((rA + 0.03) * Math.sin(A / 2)), 'A', {
            color: COLORS.amber,
            size: 10.5,
            font: SERIF,
            pill: true,
          });
          plot.text(plot.sx((rA + 0.11) * Math.cos(A + B / 2)), plot.sy((rA + 0.11) * Math.sin(A + B / 2)), 'B', {
            color: COLORS.signal,
            size: 10.5,
            font: SERIF,
            pill: true,
          });
        } else {
          plot.arc(0, 0, rA + 0.075, total, A, { stroke: COLORS.signal, width: 1.8 });
          plot.text(plot.sx((rA + 0.035) * Math.cos(total / 2)), plot.sy((rA + 0.035) * Math.sin(total / 2)), 'A−B', {
            color: COLORS.coral,
            size: 9.5,
            font: MONO,
            pill: true,
          });
          plot.text(plot.sx((rA + 0.11) * Math.cos(total + B / 2)), plot.sy((rA + 0.11) * Math.sin(total + B / 2)), 'B', {
            color: COLORS.signal,
            size: 10.5,
            font: SERIF,
            pill: true,
          });
        }

        // Dots & vertices
        plot.dot(Px, Py, { r: 5, fill: COLORS.coral, stroke: '#fff', strokeWidth: 1.8 });
        plot.dot(Fx, Fy, { r: 4.2, fill: COLORS.signal, stroke: '#fff', strokeWidth: 1.6 });
        plot.ring(0, 0, { r: 3.3, stroke: COLORS.ink, strokeWidth: 1.4 });

        // Side labels
        if (e < 2.6) {
          label(plot, plot.sx(Fx / 2 + sa * 0.035), plot.sy(Fy / 2 - ca * 0.035), 'cos B', COLORS.signal);
        }
        if (e < 1.6) {
          label(plot, plot.sx((Fx + Px) / 2 + ca * 0.04), plot.sy((Fy + Py) / 2 + sa * 0.04), 'sin B', COLORS.coral);
        }
        if (t1 > 0.15 && e < 2.6) {
          label(plot, plot.sx(Fx / 2), plot.sy(-0.055), 'cosA cosB', COLORS.blue);
          label(plot, plot.sx(Fx) - 5, plot.sy(Fy / 2), 'sinA cosB', COLORS.amber, { align: 'right' });
        }
        if (t2 > 0.15 && e < 2.6) {
          label(plot, plot.sx((Fx + Px) / 2), plot.sy(Fy + (op === '+' ? -0.03 : 0.035)), 'sinA sinB', COLORS.violet);
          label(plot, plot.sx(Px) + 5, plot.sy((Fy + Py) / 2), 'cosA sinB', COLORS.teal, { align: 'left' });
        }
        if (t3 > 0.15) {
          label(plot, plot.sx(Px / 2), plot.sy(-0.075), `cos(A${op}B)`, COLORS.coral, { size: small ? 8.5 : 9.8 });
          label(plot, plot.sx(Px) + 7, plot.sy(Py / 2), `sin(A${op}B)`, COLORS.magenta, { align: 'left', size: small ? 8.5 : 9.8 });
        }

        // Point letters
        plot.text(plot.sx(Px) + 7, plot.sy(Py) - 7, 'P', { color: COLORS.ink, size: 10.5, font: SERIF, align: 'left', pill: true });
        plot.text(plot.sx(Fx) - 7, plot.sy(Fy) - 6, 'F', { color: COLORS.ink, size: 10, font: SERIF, align: 'right', pill: true });
        plot.text(plot.sx(0) - 6, plot.sy(0) + 8, 'O', { color: COLORS.graphite, size: 9.5, font: SERIF });
        plot.text(plot.sx(Px), plot.sy(0) + 9, 'Q', { color: COLORS.graphite, size: 9, font: SERIF });
        plot.text(plot.sx(Fx), plot.sy(0) + 9, 'S', { color: COLORS.graphite, size: 9, font: SERIF });
        if (t2 > 0.4) {
          plot.text(plot.sx(Px) + 5, plot.sy(Fy), 'R', { color: COLORS.graphite, size: 9, font: SERIF, align: 'left' });
        }

        plot.text(
          plot.pad.l + 6,
          plot.pad.t - 4,
          lang === 'zh' ? `銳角矩形幾何證明 (${op === '+' ? 'A + B' : 'A − B'})` : `Acute Rectangle Proof (${op === '+' ? 'A + B' : 'A − B'})`,
          { color: COLORS.signal, size: 8.5, font: MONO, align: 'left', baseline: 'top', pill: true },
        );
      } else {
        // ---- General-Angle Unit-Circle Vector Decomposition (Works for ALL angles -180°..360°!) ----
        const plot = makeEqualPlot(ctx, w, h, 0, 0, 1.32, { l: 24, r: 16, t: 22, b: 22 });
        plot.clear('#FDFDFB');
        plot.grid({ xTicks: [-1, -0.5, 0, 0.5, 1], yTicks: [-1, -0.5, 0, 0.5, 1], color: '#EEF2F1' });
        plot.axes({
          xTicks: [-1, 1],
          yTicks: [-1, 1],
          xFmt: (v) => String(v),
          yFmt: (v) => String(v),
          color: '#B6C2C4',
          tickSize: 3,
          fontSize: 8.5,
        });

        // Unit circle
        plot.circle(0, 0, 1, { stroke: '#C6D1D1', width: 1.4 });

        // Reference ray u_A
        plot.segment(0, 0, ca, sa, { color: COLORS.amber, width: 1.5, dash: [4, 4], opacity: 0.75 });
        plot.dot(ca, sa, { r: 3.4, fill: COLORS.amber, stroke: '#fff', strokeWidth: 1.2 });

        // Triangle O-F-P (orthogonal decomposition of u_{A±B} along u_A and u_A^\perp!)
        plot.poly(
          [
            [0, 0],
            [Fx, Fy],
            [Px, Py],
          ],
          { fill: 'rgba(14,124,123,0.09)', stroke: 'rgba(14,124,123,0.28)', width: 1 },
        );

        // OF = (cos B) u_A and FP = (±sin B) u_A^\perp
        plot.segment(0, 0, Fx, Fy, { color: COLORS.signal, width: 2.5 });
        plot.segment(Fx, Fy, Px, Py, { color: COLORS.coral, width: 2.5 });
        plot.segment(0, 0, Px, Py, { color: COLORS.ink, width: 2.2 });

        // Step 1: Project OF onto axes -> (cosA cosB, sinA cosB)
        if (t1 > 0.01) {
          plot.segment(0, 0, Fx, 0, { color: COLORS.blue, width: 3, opacity: t1 });
          plot.segment(Fx, 0, Fx, Fy, { color: COLORS.amber, width: 3, opacity: t1 });
        }
        // Step 2: Project FP onto axes -> (∓sinA sinB, ±cosA sinB)
        if (t2 > 0.01) {
          plot.segment(Fx, Fy, Px, Fy, { color: COLORS.violet, width: 3, opacity: t2 });
          plot.segment(Px, Fy, Px, Py, { color: COLORS.teal, width: 3, opacity: t2 });
        }
        // Step 3: Resultant coordinates of P = (cos(A±B), sin(A±B))
        if (t3 > 0.01) {
          plot.segment(0, 0, Px, 0, { color: COLORS.coral, width: 3.4, opacity: t3 });
          plot.segment(Px, 0, Px, Py, { color: COLORS.magenta, width: 3.4, opacity: t3 });
        }

        // Angle arcs
        plot.arc(0, 0, 0.25, 0, A, { stroke: COLORS.amber, width: 1.6 });
        plot.arc(0, 0, 0.34, A, total, { stroke: COLORS.signal, width: 1.8 });

        plot.dot(Fx, Fy, { r: 4, fill: COLORS.signal, stroke: '#fff', strokeWidth: 1.5 });
        plot.dot(Px, Py, { r: 5.5, fill: COLORS.coral, stroke: '#fff', strokeWidth: 2 });
        plot.ring(0, 0, { r: 3, stroke: COLORS.ink, strokeWidth: 1.3 });

        label(plot, plot.sx(ca * 1.12), plot.sy(sa * 1.12), `A=${Adeg}°`, COLORS.amber);
        label(plot, plot.sx(Px * 1.15), plot.sy(Py * 1.15), `P(${Adeg + sign * Bdeg}°)`, COLORS.coral);

        plot.text(
          plot.pad.l + 6,
          plot.pad.t - 4,
          lang === 'zh'
            ? `任意角單位圓向量分解 (${Adeg}° ${op === '+' ? '+' : '−'} ${Bdeg}° = ${Adeg + sign * Bdeg}°)`
            : `General-Angle Unit Circle (${Adeg}° ${op === '+' ? '+' : '−'} ${Bdeg}° = ${Adeg + sign * Bdeg}°)`,
          { color: COLORS.violet, size: 8.5, font: MONO, align: 'left', baseline: 'top', pill: true },
        );
      }
    },
    [Adeg, Bdeg, op, step, lang],
    { animate: true },
  );

  return (
    <div className="canvas-frame min-h-[260px] flex-1 w-full md:min-h-0">
      <canvas
        ref={canvasRef}
        role="img"
        aria-label={
          lang === 'zh'
            ? '複角公式幾何與單位圓向量證明'
            : 'Geometric and unit-circle proof of compound angle formulae'
        }
      />
    </div>
  );
}
