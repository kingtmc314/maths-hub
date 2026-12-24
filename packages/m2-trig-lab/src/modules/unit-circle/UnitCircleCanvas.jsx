import { useRef } from 'react';
import { useCanvas } from '../../hooks/useCanvas.js';
import { Plot, COLORS } from '../../lib/plot.js';
import { FN_MAP, quadrantOf } from './functions.js';
import { unwrapNear } from '../../lib/format.js';

const fmt = (v) => {
  if (v === null) return '—';
  return Math.abs(v) < 5e-4 ? '0' : v.toFixed(2);
};

function computeBounds(w, h, pad = 20) {
  const plotW = Math.max(10, w - pad * 2);
  const plotH = Math.max(10, h - pad * 2);
  const baseSpan = 3.8;
  const cxData = 0.15;
  const cyData = 0;
  let spanX;
  let spanY;
  if (plotW >= plotH) {
    spanY = baseSpan;
    spanX = baseSpan * (plotW / plotH);
  } else {
    spanX = baseSpan;
    spanY = baseSpan * (plotH / plotW);
  }
  return {
    pad,
    plotW,
    plotH,
    xMin: cxData - spanX / 2,
    xMax: cxData + spanX / 2,
    yMin: cyData - spanY / 2,
    yMax: cyData + spanY / 2,
  };
}

export function UnitCircleCanvas({ thetaRef, show, lang, onAngleChange }) {
  const dragging = useRef(false);

  const angleFromEvent = (event, canvas) => {
    const rect = canvas.getBoundingClientRect();
    const b = computeBounds(rect.width, rect.height);
    const sx0 = b.pad + ((0 - b.xMin) / (b.xMax - b.xMin)) * b.plotW;
    const sy0 = b.pad + ((b.yMax - 0) / (b.yMax - b.yMin)) * b.plotH;
    const dx = event.clientX - rect.left - sx0;
    const dy = event.clientY - rect.top - sy0;
    return Math.atan2(-dy, dx);
  };

  const handlePointer = (event) => {
    if (!onAngleChange) return;
    const raw = angleFromEvent(event, event.currentTarget);
    onAngleChange(unwrapNear(raw, thetaRef.current));
  };

  const canvasRef = useCanvas(
    (ctx, w, h) => {
      const theta = thetaRef.current;
      const b = computeBounds(w, h);
      const plot = new Plot(ctx, w, h, {
        padL: b.pad,
        padR: b.pad,
        padT: b.pad,
        padB: b.pad,
        xMin: b.xMin,
        xMax: b.xMax,
        yMin: b.yMin,
        yMax: b.yMax,
      });
      plot.clear('#FDFDFB');

      const gridX = [];
      for (let v = Math.ceil(b.xMin * 2) / 2; v <= b.xMax; v += 0.5) gridX.push(v);
      const gridY = [];
      for (let v = Math.ceil(b.yMin * 2) / 2; v <= b.yMax; v += 0.5) gridY.push(v);
      plot.grid({ xTicks: gridX, yTicks: gridY, color: '#E9EEED' });

      const small = w < 340;
      const tiny = w < 390;
      const fs = small ? 8.5 : 9.5;
      const qf = '"IBM Plex Mono", monospace';
      plot.text(plot.pad.l + 8, plot.pad.t + 8, 'II (S)', { color: '#B4C2C4', size: fs, font: qf, align: 'left', baseline: 'top' });
      plot.text(plot.pad.l + plot.plotW - 8, plot.pad.t + 8, 'I (A)', { color: '#B4C2C4', size: fs, font: qf, align: 'right', baseline: 'top' });
      plot.text(plot.pad.l + 8, plot.pad.t + plot.plotH - 8, 'III (T)', { color: '#B4C2C4', size: fs, font: qf, align: 'left', baseline: 'bottom' });
      plot.text(plot.pad.l + plot.plotW - 8, plot.pad.t + plot.plotH - 8, 'IV (C)', { color: '#B4C2C4', size: fs, font: qf, align: 'right', baseline: 'bottom' });

      plot.axes({
        xTicks: [-2, -1, 1, 2],
        yTicks: [-2, -1, 1, 2],
        xFmt: (v) => String(v),
        yFmt: (v) => String(v),
        color: '#B6C2C4',
        tickSize: 4,
        fontSize: small ? 8.5 : 9.5,
      });

      // unit circle (true circle because aspect is 1:1!)
      plot.circle(0, 0, 1, { stroke: '#2B3B41', width: 1.8 });
      plot.dot(1, 0, { r: 2.3, fill: '#2B3B41', strokeWidth: 0 });
      plot.dot(0, 1, { r: 2.3, fill: '#2B3B41', strokeWidth: 0 });
      plot.dot(-1, 0, { r: 2.3, fill: '#2B3B41', strokeWidth: 0 });
      plot.dot(0, -1, { r: 2.3, fill: '#2B3B41', strokeWidth: 0 });

      plot.text(plot.pad.l + plot.plotW - 5, plot.sy(0) - 7, 'x', { color: COLORS.mute, size: 10, font: '"Fraunces", serif', align: 'right', baseline: 'bottom' });
      plot.text(plot.sx(0) - 6, plot.pad.t + 2, 'y', { color: COLORS.mute, size: 10, font: '"Fraunces", serif', align: 'right', baseline: 'top' });

      const s = Math.sin(theta);
      const c = Math.cos(theta);
      const t = Math.abs(c) < 1e-12 ? null : s / c;
      const px = c;
      const py = s;

      // angle wedge + arc
      if (Math.abs(theta) > 0.001) {
        plot.wedge(0, 0, 0.36, 0, theta, { fill: 'rgba(14,124,123,0.11)' });
        plot.arc(0, 0, 0.36, 0, theta, { stroke: COLORS.signal, width: 1.6 });
        const mid = theta / 2;
        plot.text(plot.sx(0.49 * Math.cos(mid)), plot.sy(0.49 * Math.sin(mid)), 'θ', {
          color: COLORS.signal,
          size: fs + 1,
          font: '"Fraunces", serif',
          pill: true,
        });
      }

      if (show.tan || show.sec) plot.vLine(1, { color: '#6D4AFF', width: 1, dash: [3, 3], opacity: 0.32 });
      if (show.cot || show.csc) plot.hLine(1, { color: '#BE185D', width: 1, dash: [3, 3], opacity: 0.32 });

      const limY = Math.max(1.85, Math.abs(b.yMax) - 0.05);
      const limX = Math.max(1.85, Math.abs(b.xMax) - 0.05);
      const clampView = (v, lim) => Math.max(-lim, Math.min(lim, v));

      if (show.cos) {
        plot.segment(0, 0, c, 0, { color: FN_MAP.cos.color, width: 3.4 });
        plot.text(plot.sx(c / 2), plot.sy(0) + (s >= 0 ? 13 : -13), tiny ? 'cos' : `cos = ${fmt(c)}`, {
          color: FN_MAP.cos.color,
          size: fs,
          font: '"IBM Plex Mono", monospace',
          pill: true,
        });
      }

      if (show.sin) {
        plot.segment(c, 0, c, s, { color: FN_MAP.sin.color, width: 3.4 });
        const lx = c + (c >= 0 ? -0.1 : 0.1);
        plot.text(plot.sx(lx), plot.sy(s / 2), tiny ? 'sin' : `sin = ${fmt(s)}`, {
          color: FN_MAP.sin.color,
          size: fs,
          font: '"IBM Plex Mono", monospace',
          align: c >= 0 ? 'right' : 'left',
          pill: true,
        });
        const d = 0.065;
        const sx = c >= 0 ? -1 : 1;
        const sy = s >= 0 ? 1 : -1;
        if (Math.abs(c) > 0.08 && Math.abs(s) > 0.08) {
          plot.poly(
            [
              [c + sx * d, 0],
              [c + sx * d, sy * d],
              [c, sy * d],
            ],
            { stroke: '#8B9AA0', width: 1, fill: null },
          );
        }
      }

      if (show.tan && t !== null) {
        const ty = clampView(t, limY);
        plot.segment(1, 0, 1, ty, { color: FN_MAP.tan.color, width: 3.2 });
        const tanFits = plot.sx(1) + 74 < w - 6;
        plot.text(
          plot.sx(1) + (tanFits ? 6 : -6),
          plot.sy(ty / 2),
          tiny ? 'tan' : `tan = ${fmt(t)}`,
          {
            color: FN_MAP.tan.color,
            size: fs,
            font: '"IBM Plex Mono", monospace',
            align: tanFits ? 'left' : 'right',
            pill: true,
          },
        );
        plot.dot(1, ty, { r: 3, fill: FN_MAP.tan.color });
      }

      if (show.cot && t !== null && Math.abs(t) > 1e-9) {
        const cx = clampView(1 / t, limX);
        plot.segment(0, 1, cx, 1, { color: FN_MAP.cot.color, width: 3.2 });
        plot.text(plot.sx(cx / 2), plot.sy(1) - 10, tiny ? 'cot' : `cot = ${fmt(1 / t)}`, {
          color: FN_MAP.cot.color,
          size: fs,
          font: '"IBM Plex Mono", monospace',
          pill: true,
        });
      }

      if (show.sec && t !== null) {
        const ty = clampView(t, limY);
        plot.segment(0, 0, 1, ty, { color: FN_MAP.sec.color, width: 2.1, dash: [5, 3] });
        plot.text(plot.sx(0.68), plot.sy(ty * 0.68) + (ty > 0 ? 12 : -12), tiny ? 'sec' : `sec = ${fmt(1 / c)}`, {
          color: FN_MAP.sec.color,
          size: fs,
          font: '"IBM Plex Mono", monospace',
          pill: true,
        });
      }

      if (show.csc && t !== null && Math.abs(t) > 1e-9) {
        const cx = clampView(1 / t, limX);
        plot.segment(0, 0, cx, 1, { color: FN_MAP.csc.color, width: 2.1, dash: [5, 3] });
        plot.text(plot.sx(cx * 0.68) - 8, plot.sy(0.68), tiny ? 'csc' : `csc = ${fmt(1 / s)}`, {
          color: FN_MAP.csc.color,
          size: fs,
          font: '"IBM Plex Mono", monospace',
          align: 'right',
          pill: true,
        });
      }

      plot.segment(0, 0, px, py, { color: '#0F2027', width: 1.7 });
      plot.dot(px, py, { r: 6, fill: COLORS.coral, stroke: '#fff', strokeWidth: 2 });
      const pFits = plot.sx(px) + 20 < w - 6;
      plot.text(plot.sx(px) + (pFits ? 11 : -11), plot.sy(py) - 11, 'P', {
        color: COLORS.ink,
        size: 11.5,
        font: '"Fraunces", serif',
        align: pFits ? 'left' : 'right',
        pill: true,
      });

      const q = quadrantOf(theta);
      if (q.key !== 'axis') {
        plot.text(plot.pad.l + 10, plot.pad.t + 26, `Q ${q.key}`, {
          color: COLORS.signal,
          size: 9.5,
          font: '"IBM Plex Mono", monospace',
          align: 'left',
          pill: true,
        });
      }

      plot.frameTicks();
    },
    [show, lang],
    { animate: true },
  );

  return (
    <div className="canvas-frame min-h-[250px] flex-1 w-full md:min-h-0">
      <canvas
        ref={canvasRef}
        className="cursor-grab active:cursor-grabbing"
        aria-label={lang === 'zh' ? '單位圓互動圖，可拖動圓上的點 P' : 'Interactive unit circle; drag point P'}
        onPointerDown={(e) => {
          dragging.current = true;
          e.currentTarget.setPointerCapture?.(e.pointerId);
          handlePointer(e);
        }}
        onPointerMove={(e) => {
          if (dragging.current) handlePointer(e);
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
