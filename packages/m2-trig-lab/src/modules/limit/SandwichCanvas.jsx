import { useCanvas } from '../../hooks/useCanvas.js';
import { Plot, COLORS } from '../../lib/plot.js';
import { fmt } from '../../lib/format.js';

const MONO = '"IBM Plex Mono", monospace';
const SERIF = '"Fraunces", serif';

function drawScene(plot, theta, { mini = false } = {}) {
  const c = Math.cos(theta);
  const s = Math.sin(theta);
  const t = Math.tan(theta);
  const fs = mini ? 8 : 9.5;

  // outer triangle OBC (orange)
  plot.poly(
    [
      [0, 0],
      [1, 0],
      [1, t],
    ],
    { fill: 'rgba(228,87,46,0.16)', stroke: 'rgba(228,87,46,0.45)', width: 1.2 },
  );
  // sector OAB (teal)
  plot.wedge(0, 0, 1, 0, theta, { fill: 'rgba(14,124,123,0.22)' });
  // inner triangle OAB (blue)
  plot.poly(
    [
      [0, 0],
      [c, s],
      [1, 0],
    ],
    { fill: 'rgba(37,99,235,0.20)', stroke: 'rgba(37,99,235,0.5)', width: 1.2 },
  );

  // unit arc
  plot.arc(0, 0, 1, 0, Math.PI / 2, { stroke: '#C9D3D3', width: 1 });
  plot.arc(0, 0, 1, 0, theta, { stroke: COLORS.signal, width: 2.5 });
  plot.segment(0, 0, 1, 0, { color: COLORS.ink, width: 1.5 });
  plot.segment(1, 0, 1, t, { color: COLORS.coral, width: 2.2 });
  plot.segment(0, 0, c, s, { color: COLORS.ink, width: 1.5 });
  plot.segment(c, 0, c, s, { color: COLORS.blue, width: 1.3, dash: [3, 3] });

  plot.dot(1, 0, { r: mini ? 2.6 : 3.8, fill: COLORS.ink, stroke: '#fff', strokeWidth: 1.2 });
  plot.dot(c, s, { r: mini ? 2.8 : 4.2, fill: COLORS.blue, stroke: '#fff', strokeWidth: 1.5 });
  plot.dot(1, t, { r: mini ? 2.6 : 3.8, fill: COLORS.coral, stroke: '#fff', strokeWidth: 1.2 });
  plot.ring(0, 0, { r: mini ? 2.2 : 3.2, stroke: COLORS.ink, strokeWidth: 1.3 });

  if (!mini) {
    plot.text(plot.sx(0) - 6, plot.sy(0) + 8, 'O', { color: COLORS.graphite, size: 10, font: SERIF, align: 'right', baseline: 'top' });
    plot.text(plot.sx(1), plot.sy(0) + 10, 'B(1,0)', { color: COLORS.graphite, size: 9, font: MONO, align: 'center', baseline: 'top' });
    plot.text(plot.sx(c) - 7, plot.sy(s) - 6, 'A', { color: COLORS.blue, size: 10.5, font: SERIF, align: 'right', baseline: 'bottom', pill: true });
    plot.text(plot.sx(1) + 7, plot.sy(t), 'C(1, tanθ)', { color: COLORS.coral, size: 9, font: MONO, align: 'left', pill: true });
    plot.arc(0, 0, 0.22, 0, theta, { stroke: COLORS.signal, width: 1.4 });
    plot.text(plot.sx(0.29 * Math.cos(theta / 2)), plot.sy(0.29 * Math.sin(theta / 2)), 'θ', {
      color: COLORS.signal,
      size: 10.5,
      font: SERIF,
      pill: true,
    });

    if (theta > 0.2) {
      plot.text(plot.sx(0.68), plot.sy(Math.max(0.08, s * 0.28)), '½ sinθ', { color: COLORS.blue, size: fs, font: MONO, pill: true });
      plot.text(plot.sx(0.88 * Math.cos(theta / 2)), plot.sy(0.88 * Math.sin(theta / 2)), '½ θ', { color: COLORS.signal, size: fs, font: MONO, pill: true });
      plot.text(plot.sx(1.04), plot.sy(t * 0.5), '½ tanθ', { color: COLORS.coral, size: fs, font: MONO, align: 'left', pill: true });
    }
  }
}

export function SandwichCanvas({ theta, lang }) {
  const canvasRef = useCanvas(
    (ctx, w, h) => {
      const small = w < 420;
      const padL = small ? 26 : 34;
      const padR = 16;
      const padT = 16;
      const padB = small ? 22 : 28;
      const spanY = 1.35;
      const y0 = -0.1;
      const plotW = Math.max(10, w - padL - padR);
      const plotH = Math.max(10, h - padT - padB);
      const spanX = spanY * (plotW / plotH);
      const x0 = -0.12;
      const plot = new Plot(ctx, w, h, {
        padL,
        padR,
        padT,
        padB,
        xMin: x0,
        xMax: x0 + spanX,
        yMin: y0,
        yMax: y0 + spanY,
      });
      plot.clear('#FDFDFB');
      plot.grid({ xTicks: [0, 0.25, 0.5, 0.75, 1], yTicks: [0, 0.25, 0.5, 0.75, 1], color: '#EEF2F1' });
      plot.hLine(0, { color: '#B6C4C4', width: 1 });
      plot.vLine(0, { color: '#B6C4C4', width: 1 });
      plot.arrow(0, 0, 1.18, 0, { color: '#B6C4C4', width: 1, head: 5 });
      plot.arrow(0, 0, 0, 1.18, { color: '#B6C4C4', width: 1, head: 5 });

      drawScene(plot, theta);

      // Magnifying zoom inset near B(1,0) when θ is small so students see the squeeze up close!
      if (theta < 0.35 && w >= 320 && h >= 220) {
        const boxW = Math.min(180, w * 0.38);
        const boxH = Math.min(125, h * 0.36);
        const bx = w - boxW - 14;
        const by = 14;
        ctx.save();
        ctx.fillStyle = '#FFFFFF';
        ctx.strokeStyle = '#0E7C7B';
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.roundRect(bx, by, boxW, boxH, 8);
        ctx.fill();
        ctx.stroke();

        const zSpanY = Math.max(Math.tan(theta) * 1.45, 0.002);
        const zSpanX = zSpanY * (boxW / boxH);
        const zoomPlot = new Plot(ctx, w, h, {
          padL: bx + 8,
          padR: w - (bx + boxW) + 8,
          padT: by + 22,
          padB: h - (by + boxH) + 8,
          xMin: 1 - zSpanX * 0.88,
          xMax: 1 + zSpanX * 0.12,
          yMin: -zSpanY * 0.12,
          yMax: zSpanY * 0.88,
        });
        zoomPlot.clip();
        drawScene(zoomPlot, theta, { mini: true });
        zoomPlot.unclip();

        ctx.fillStyle = '#0E7C7B';
        ctx.font = `600 9px ${MONO}`;
        ctx.textAlign = 'left';
        ctx.textBaseline = 'top';
        ctx.fillText(
          lang === 'zh' ? `放大 B(1,0) · sinθ/θ=${fmt(Math.sin(theta) / theta, 6)}` : `Zoom @ B · sinθ/θ=${fmt(Math.sin(theta) / theta, 6)}`,
          bx + 8,
          by + 6,
        );
        ctx.restore();
      }

      plot.frameTicks();
    },
    [theta, lang],
    { animate: false },
  );

  return (
    <div className="canvas-frame min-h-[260px] flex-1 w-full md:min-h-0">
      <canvas
        ref={canvasRef}
        role="img"
        aria-label={
          lang === 'zh'
            ? '單位圓內的三角形、扇形與外切三角形，用面積比較證明 sinθ/θ 的極限'
            : 'Triangle, sector and outer triangle on the unit circle comparing areas for the sinθ/θ limit'
        }
      />
    </div>
  );
}
