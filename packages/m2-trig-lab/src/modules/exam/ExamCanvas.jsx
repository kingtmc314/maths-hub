import { useCanvas } from '../../hooks/useCanvas.js';
import { Plot, COLORS, piTicks, ticksFor } from '../../lib/plot.js';
import { piText } from '../../lib/exact.js';
import { fmt } from '../../lib/format.js';

const TAU = Math.PI * 2;
const MONO = '"IBM Plex Mono", monospace';
const SERIF = '"Fraunces", serif';
const P = Math.PI;

function basePlot(ctx, w, h, { xMin, xMax, yMin, yMax, small }) {
  return new Plot(ctx, w, h, {
    padL: small ? 30 : 40,
    padR: 16,
    padT: 18,
    padB: 28,
    xMin,
    xMax,
    yMin,
    yMax,
  });
}

function axesPi(plot, { xMin, xMax, yTicks, small, degMode = false }) {
  const xt = piTicks(xMin, xMax, P / 2);
  plot.grid({ xTicks: xt, yTicks, color: '#EDF1F1' });
  plot.axes({
    xTicks: xt,
    yTicks,
    xFmt: (v) => (degMode ? `${Math.round((v * 180) / P)}°` : piText(v)),
    yFmt: (v) => fmt(v, 1),
    color: '#B6C2C4',
    tickSize: 3,
    fontSize: small ? 8 : 9,
    labelPills: true,
    xLabel: 'x',
    yLabel: 'y',
  });
}

function drawSolverLinear(plot, { a, b, c, result, unit, focusIdx, small, lang }) {
  const R = result.R;
  const f = (x) => a * Math.sin(x) + b * Math.cos(x);
  const yMaxBound = Math.max(R, Math.abs(c), 1.5) * 1.28;
  const yTicks = ticksFor(-yMaxBound, yMaxBound, 6);
  axesPi(plot, { xMin: -0.25, xMax: TAU + 0.25, yTicks, small, degMode: unit === 'deg' });

  plot.hLine(0, { color: '#B6C2C4', width: 1 });
  // Domain shade [0, 2π]
  plot.vLine(0, { color: '#CBD5D6', width: 1 });
  plot.vLine(TAU, { color: '#CBD5D6', width: 1, dash: [3, 3] });

  if (R > 1e-9) {
    plot.hLine(R, { color: COLORS.violet, width: 1.1, dash: [4, 4], opacity: 0.65 });
    plot.hLine(-R, { color: COLORS.violet, width: 1.1, dash: [4, 4], opacity: 0.65 });
    plot.text(plot.pad.l + 8, plot.sy(R) - 6, `y = +R (${fmt(R, 2)})`, {
      color: COLORS.violet,
      size: 8.5,
      font: MONO,
      align: 'left',
      baseline: 'bottom',
      pill: true,
    });
    plot.text(plot.pad.l + 8, plot.sy(-R) + 6, `y = −R (${fmt(-R, 2)})`, {
      color: COLORS.violet,
      size: 8.5,
      font: MONO,
      align: 'left',
      baseline: 'top',
      pill: true,
    });
  }

  // Main wave y = a sin x + b cos x
  plot.curve(f, { color: COLORS.ink, width: 2.5, samples: 1200 });

  // Target horizontal line y = c
  plot.hLine(c, { color: COLORS.coral, width: 2, dash: [6, 4] });
  plot.text(plot.pad.l + plot.plotW - 6, plot.sy(c) - 8, `y = c = ${fmt(c, 2)}`, {
    color: COLORS.coral,
    size: small ? 8 : 9,
    font: MONO,
    align: 'right',
    baseline: 'bottom',
    pill: true,
  });

  if (result.status === 'no-solution') {
    plot.text(
      plot.pad.l + plot.plotW / 2,
      plot.pad.t + 16,
      lang === 'zh'
        ? `無交點：|c| = ${fmt(Math.abs(c), 2)} > R = ${fmt(R, 3)}（無實解）`
        : `No intersection: |c| = ${fmt(Math.abs(c), 2)} > R = ${fmt(R, 3)} (No real roots)`,
      {
        color: COLORS.coral,
        size: small ? 9 : 10,
        font: MONO,
        pill: true,
      },
    );
    return;
  }

  // Highlight every root intersection (x_i, c)
  result.roots.forEach((r, idx) => {
    const active = focusIdx === idx;
    const col = r.color || COLORS.signal;
    plot.vLine(r.rad, { color: col, width: active ? 1.8 : 1.1, dash: [3, 3], opacity: active ? 0.95 : 0.55 });
    plot.dot(r.rad, c, { r: active ? 7.5 : 5.5, fill: col, stroke: '#fff', strokeWidth: 2 });
    const lbl = unit === 'deg' ? r.degText : r.radLabel;
    const offsetY = idx % 2 === 0 ? -15 : 16;
    plot.text(plot.sx(r.rad), plot.sy(c) + offsetY, `x${idx + 1}=${lbl}`, {
      color: col,
      size: small ? 8.5 : 9.5,
      font: MONO,
      align: r.rad > TAU - 0.8 ? 'right' : r.rad < 0.6 ? 'left' : 'center',
      baseline: offsetY < 0 ? 'bottom' : 'top',
      pill: true,
    });
  });
}

function drawSolverQuad(plot, { a, b, c, subtype, result, unit, focusIdx, small, lang }) {
  const isCos2 = subtype === 'cos2';
  const f = (x) =>
    isCos2 ? a * Math.cos(x) ** 2 + b * Math.sin(x) + c : a * Math.sin(x) ** 2 + b * Math.cos(x) + c;

  // Sample extrema for nice y-ticks
  let minY = 0;
  let maxY = 0;
  for (let i = 0; i <= 180; i += 1) {
    const y = f((i / 180) * TAU);
    if (y < minY) minY = y;
    if (y > maxY) maxY = y;
  }
  const span = Math.max(maxY - minY, 2);
  const yTicks = ticksFor(minY - span * 0.2, maxY + span * 0.2, 6);
  axesPi(plot, { xMin: -0.25, xMax: TAU + 0.25, yTicks, small, degMode: unit === 'deg' });

  plot.hLine(0, { color: '#7D8F94', width: 1.4 });
  plot.vLine(0, { color: '#CBD5D6', width: 1 });
  plot.vLine(TAU, { color: '#CBD5D6', width: 1, dash: [3, 3] });

  plot.curve(f, { color: COLORS.blue, width: 2.5, samples: 1200 });

  if (result.status === 'no-solution') {
    plot.text(
      plot.pad.l + plot.plotW / 2,
      plot.pad.t + 16,
      lang === 'zh' ? '曲線與 x 軸無交點（無實解）' : 'Curve never crosses y = 0 (No real roots)',
      {
        color: COLORS.coral,
        size: small ? 9 : 10,
        font: MONO,
        pill: true,
      },
    );
    return;
  }

  result.roots.forEach((r, idx) => {
    const active = focusIdx === idx;
    const col = r.color || COLORS.signal;
    plot.vLine(r.rad, { color: col, width: active ? 1.8 : 1.1, dash: [3, 3], opacity: active ? 0.95 : 0.5 });
    plot.dot(r.rad, 0, { r: active ? 7.5 : 5.2, fill: col, stroke: '#fff', strokeWidth: 2 });
    const lbl = unit === 'deg' ? r.degText : r.radLabel;
    const offsetY = idx % 2 === 0 ? -15 : 16;
    plot.text(plot.sx(r.rad), plot.sy(0) + offsetY, lbl, {
      color: col,
      size: small ? 8.5 : 9.2,
      font: MONO,
      align: r.rad > TAU - 0.7 ? 'right' : r.rad < 0.5 ? 'left' : 'center',
      baseline: offsetY < 0 ? 'bottom' : 'top',
      pill: true,
    });
  });
}

function drawGeneral(plot, focusRoot, small) {
  const f = (x) => 2 * Math.cos(x) ** 2 + 3 * Math.sin(x) - 3;
  axesPi(plot, { xMin: -0.25, xMax: TAU + 0.25, yTicks: [-6, -4, -2, 0, 2], small });
  plot.hLine(0, { color: '#9FB0B0', width: 1.2 });
  plot.curve(f, { color: COLORS.blue, width: 2.4 });
  plot.xBracket(0, TAU, -6.2, '0 ≤ x < 2π', { color: COLORS.graphite, size: small ? 8 : 9 });

  const roots = [
    { x: P / 6, label: 'π/6', color: COLORS.signal },
    { x: P / 2, label: 'π/2', color: COLORS.coral },
    { x: (5 * P) / 6, label: '5π/6', color: COLORS.signal },
  ];
  for (const r of roots) {
    const active = focusRoot === r.label;
    plot.vLine(r.x, { color: r.color, width: active ? 1.6 : 1, dash: [3, 4], opacity: active ? 0.9 : 0.45 });
    plot.dot(r.x, 0, { r: active ? 7 : 4.8, fill: r.color, stroke: '#fff', strokeWidth: 2 });
    plot.text(plot.sx(r.x), plot.sy(0) + (r.label === 'π/2' ? 16 : -16), r.label, {
      color: r.color,
      size: small ? 8.5 : 9.5,
      font: MONO,
      align: 'center',
      baseline: r.label === 'π/2' ? 'top' : 'bottom',
      pill: true,
    });
  }

  plot.text(plot.sx(0) + 10, plot.pad.t + 8, 'y = 2cos²x + 3sinx − 3', {
    color: COLORS.blue,
    size: small ? 8 : 9,
    font: MONO,
    align: 'left',
    baseline: 'top',
    pill: true,
  });
}

function drawIdentity(plot, theta, small) {
  const xMin = -0.35;
  const xMax = TAU + 0.35;
  axesPi(plot, { xMin, xMax, yTicks: [0, 1, 2, 3], small });
  plot.hLine(2, { color: COLORS.signal, width: 3 });

  const holes = [0, P / 2, P, (3 * P) / 2, TAU];
  for (const hx of holes) {
    plot.dot(hx, 2, { r: 4.6, fill: '#FDFDFB', stroke: COLORS.signal, strokeWidth: 2 });
    plot.text(plot.sx(hx), plot.sy(2) - 10, piText(hx), {
      color: COLORS.graphite,
      size: small ? 8 : 9,
      font: MONO,
      align: 'center',
      baseline: 'bottom',
      pill: true,
    });
  }

  plot.text(plot.sx(0.35), plot.sy(2) + 16, 'LHS ≡ 2  (θ ≠ kπ/2)', {
    color: COLORS.signal,
    size: 10,
    font: MONO,
    align: 'left',
    baseline: 'top',
    pill: true,
  });

  const isHole = Math.abs(Math.sin(theta) * Math.cos(theta)) < 1e-9;
  plot.vLine(theta, { color: isHole ? COLORS.coral : COLORS.blue, width: 1.4, dash: [4, 4] });
  if (isHole) {
    plot.dot(theta, 2, { r: 7, fill: '#FDFDFB', stroke: COLORS.coral, strokeWidth: 2.2 });
    plot.text(plot.sx(theta), plot.sy(2) + 38, 'undefined (0/0)', {
      color: COLORS.coral,
      size: 9,
      font: MONO,
      align: 'center',
      pill: true,
    });
  } else {
    plot.dot(theta, 2, { r: 5, fill: COLORS.blue, stroke: '#fff', strokeWidth: 1.8 });
  }
}

function drawAux(ctx, w, hgt, plot, a, b, focus, small, lang) {
  const R = Math.hypot(a, b);
  let alpha = Math.atan2(b, a);
  if (alpha < -1e-12) alpha += TAU;
  const f = (x) => a * Math.sin(x) + b * Math.cos(x);
  const yTicks = R < 1e-9 ? [-1, 0, 1] : ticksFor(-R * 1.1, R * 1.1, 6);
  axesPi(plot, { xMin: -0.3, xMax: TAU + 0.3, yTicks, small });
  plot.hLine(0, { color: '#B6C2C4', width: 1 });

  if (R < 1e-9) {
    plot.hLine(0, { color: COLORS.ink, width: 2.5 });
    return;
  }

  plot.hLine(R, { color: COLORS.violet, width: 1.2, dash: [5, 4], opacity: 0.75 });
  plot.hLine(-R, { color: COLORS.violet, width: 1.2, dash: [5, 4], opacity: 0.75 });
  plot.text(plot.pad.l + 8, plot.sy(R) - 6, `+R = ${fmt(R, 3)}`, {
    color: COLORS.violet,
    size: 8.5,
    font: MONO,
    align: 'left',
    baseline: 'bottom',
    pill: true,
  });
  plot.text(plot.pad.l + 8, plot.sy(-R) + 6, `−R = ${fmt(-R, 3)}`, {
    color: COLORS.violet,
    size: 8.5,
    font: MONO,
    align: 'left',
    baseline: 'top',
    pill: true,
  });

  plot.curve((x) => a * Math.sin(x), { color: COLORS.blue, width: 1.2, dash: [5, 4], opacity: 0.55 });
  plot.curve((x) => b * Math.cos(x), { color: COLORS.coral, width: 1.2, dash: [2, 3], opacity: 0.6 });
  plot.curve(f, { color: COLORS.ink, width: 2.6 });

  const xMaxAt = ((P / 2 - alpha) % TAU + TAU) % TAU;
  const xMinAt = ((3 * P) / 2 - alpha + TAU) % TAU;
  const pts = [
    { x: xMaxAt, y: R, label: `max = ${fmt(R, 3)}`, color: COLORS.signal, key: 'max' },
    { x: xMinAt, y: -R, label: `min = ${fmt(-R, 3)}`, color: COLORS.coral, key: 'min' },
  ];
  for (const p of pts) {
    const active = focus === p.key;
    plot.dot(p.x, p.y, { r: active ? 6.8 : 4.8, fill: p.color, stroke: '#fff', strokeWidth: 2 });
    plot.vLine(p.x, { color: p.color, width: 1.1, dash: [3, 4], opacity: active ? 0.85 : 0.4 });
    plot.text(plot.sx(p.x), plot.sy(p.y) + (p.y > 0 ? -10 : 10), p.label, {
      color: p.color,
      size: small ? 8.5 : 9.2,
      font: MONO,
      align: p.x > P ? 'right' : 'left',
      baseline: p.y > 0 ? 'bottom' : 'top',
      pill: true,
    });
  }

  // Mini Quadrant Phasor Inset showing (a, b) and α in all 4 quadrants!
  if (w >= 340 && hgt >= 220) {
    const sz = Math.min(96, Math.round(hgt * 0.34));
    const bx = w - sz - 18;
    const by = 18;
    const cx = bx + sz / 2;
    const cy = by + sz / 2 + 4;
    const radPx = sz * 0.34;
    ctx.save();
    ctx.fillStyle = 'rgba(255,255,255,0.94)';
    ctx.strokeStyle = '#C9D3D4';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.roundRect(bx, by, sz, sz + 8, 8);
    ctx.fill();
    ctx.stroke();

    // Inset axes
    ctx.strokeStyle = '#D5DFDF';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(bx + 8, cy);
    ctx.lineTo(bx + sz - 8, cy);
    ctx.moveTo(cx, by + 16);
    ctx.lineTo(cx, by + sz);
    ctx.stroke();

    // Circle of radius R
    ctx.beginPath();
    ctx.arc(cx, cy, radPx, 0, TAU);
    ctx.strokeStyle = '#E2E9E9';
    ctx.stroke();

    // Angle arc α (anticlockwise in math => clockwise negative in canvas)
    ctx.beginPath();
    ctx.arc(cx, cy, radPx * 0.42, 0, -alpha, true);
    ctx.strokeStyle = COLORS.coral;
    ctx.lineWidth = 1.5;
    ctx.stroke();

    // Vector (a, b)
    const vx = cx + (a / R) * radPx;
    const vy = cy - (b / R) * radPx;
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.lineTo(vx, vy);
    ctx.strokeStyle = COLORS.signal;
    ctx.lineWidth = 2;
    ctx.stroke();

    ctx.beginPath();
    ctx.arc(vx, vy, 3.5, 0, TAU);
    ctx.fillStyle = COLORS.coral;
    ctx.fill();

    ctx.fillStyle = COLORS.ink;
    ctx.font = `600 8px ${MONO}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    ctx.fillText(lang === 'zh' ? `向量(a,b) α=${fmt((alpha * 180) / P, 1)}°` : `(a,b) α=${fmt((alpha * 180) / P, 1)}°`, cx, by + 3);
    ctx.restore();
  }
}

function drawCalculus(plot, mode, x0, h, b, small) {
  const f = (x) => x * Math.sin(x);
  axesPi(plot, { xMin: -0.25, xMax: TAU + 0.25, yTicks: [-4, -2, 0, 2, 4], small });
  plot.hLine(0, { color: '#B6C2C4', width: 1 });
  plot.curve(f, { color: COLORS.blue, width: 2.4 });

  if (mode === 'tangent') {
    const y0 = f(x0);
    const m = Math.sin(x0) + x0 * Math.cos(x0);
    const x1 = Math.min(x0 + h, TAU);
    const y1 = f(x1);
    const sec = (y1 - y0) / (x1 - x0 || 1);

    const tw = 1.35;
    const xa = Math.max(x0 - tw, -0.2);
    const xb = Math.min(x0 + tw, TAU + 0.2);
    plot.segment(xa, y0 + m * (xa - x0), xb, y0 + m * (xb - x0), { color: COLORS.coral, width: 2.2 });

    const sa = Math.max(x0 - 0.5, -0.2);
    const sb = Math.min(x1 + 0.5, TAU + 0.2);
    plot.segment(sa, y0 + sec * (sa - x0), sb, y0 + sec * (sb - x0), { color: COLORS.violet, width: 1.6, dash: [5, 4] });

    plot.segment(x0, y0, x0 + 1, y0, { color: '#9FB0B0', width: 1, dash: [3, 3] });
    plot.segment(x0 + 1, y0, x0 + 1, y0 + m, { color: COLORS.coral, width: 1.4 });
    plot.text(plot.sx(x0 + 1) + 5, plot.sy(y0 + m / 2), `m=${fmt(m, 3)}`, {
      color: COLORS.coral,
      size: 9,
      font: MONO,
      align: 'left',
      pill: true,
    });

    plot.dot(x0, y0, { r: 5.5, fill: COLORS.coral, stroke: '#fff', strokeWidth: 2 });
    plot.dot(x1, y1, { r: 4, fill: COLORS.violet, stroke: '#fff', strokeWidth: 1.6 });
  } else {
    plot.area(f, 0, b, { fill: 'rgba(14,124,123,0.22)', base: 0 });
    plot.vLine(b, { color: COLORS.signal, width: 1.6 });
    const area = Math.sin(b) - b * Math.cos(b);
    plot.text(plot.sx(b / 2), plot.sy(Math.max(f(b / 2) / 2, 0.4)), `A = ${fmt(area, 4)}`, {
      color: COLORS.signal,
      size: small ? 9 : 10.5,
      font: MONO,
      align: 'center',
      pill: true,
    });
    plot.dot(b, 0, { r: 4.5, fill: COLORS.signal, stroke: '#fff', strokeWidth: 1.6 });
  }
}

export function ExamCanvas({
  kind,
  focusRoot,
  theta,
  a,
  b,
  c,
  subtype,
  result,
  unit,
  focusIdx,
  focusPoint,
  mode,
  x0,
  h,
  upper,
  lang,
}) {
  const canvasRef = useCanvas(
    (ctx, w, hgt) => {
      const small = w < 420;
      if (kind === 'solver-linear') {
        const R = result?.R ?? Math.hypot(a, b);
        const yBound = Math.max(R, Math.abs(c), 1.5) * 1.28;
        const plot = basePlot(ctx, w, hgt, { xMin: -0.25, xMax: TAU + 0.25, yMin: -yBound, yMax: yBound, small });
        plot.clear('#FDFDFB');
        drawSolverLinear(plot, { a, b, c, result, unit, focusIdx, small, lang });
      } else if (kind === 'solver-quad') {
        const isCos2 = subtype === 'cos2';
        const f = (x) =>
          isCos2 ? a * Math.cos(x) ** 2 + b * Math.sin(x) + c : a * Math.sin(x) ** 2 + b * Math.cos(x) + c;
        let minY = -1;
        let maxY = 1;
        for (let i = 0; i <= 180; i += 1) {
          const y = f((i / 180) * TAU);
          if (y < minY) minY = y;
          if (y > maxY) maxY = y;
        }
        const pad = Math.max((maxY - minY) * 0.24, 0.8);
        const plot = basePlot(ctx, w, hgt, { xMin: -0.25, xMax: TAU + 0.25, yMin: minY - pad, yMax: maxY + pad, small });
        plot.clear('#FDFDFB');
        drawSolverQuad(plot, { a, b, c, subtype, result, unit, focusIdx, small, lang });
      } else if (kind === 'general') {
        const plot = basePlot(ctx, w, hgt, { xMin: -0.25, xMax: TAU + 0.25, yMin: -6.6, yMax: 3.2, small });
        plot.clear('#FDFDFB');
        drawGeneral(plot, focusRoot, small);
      } else if (kind === 'identity') {
        const plot = basePlot(ctx, w, hgt, { xMin: -0.35, xMax: TAU + 0.35, yMin: -0.4, yMax: 3.4, small });
        plot.clear('#FDFDFB');
        drawIdentity(plot, theta, small);
      } else if (kind === 'aux') {
        const R = Math.max(Math.hypot(a, b), 1);
        const plot = basePlot(ctx, w, hgt, { xMin: -0.3, xMax: TAU + 0.3, yMin: -R * 1.25, yMax: R * 1.25, small });
        plot.clear('#FDFDFB');
        drawAux(ctx, w, hgt, plot, a, b, focusPoint, small, lang);
      } else {
        const plot = basePlot(ctx, w, hgt, { xMin: -0.25, xMax: TAU + 0.25, yMin: -5.4, yMax: 5.4, small });
        plot.clear('#FDFDFB');
        drawCalculus(plot, mode, x0, h, upper, small);
      }
    },
    [kind, focusRoot, theta, a, b, c, subtype, result, unit, focusIdx, focusPoint, mode, x0, h, upper, lang],
    { animate: false },
  );

  return (
    <div className="canvas-frame min-h-[260px] flex-1 w-full md:min-h-0">
      <canvas ref={canvasRef} role="img" aria-label={lang === 'zh' ? 'DSE 解題圖像' : 'DSE problem graph'} />
    </div>
  );
}
