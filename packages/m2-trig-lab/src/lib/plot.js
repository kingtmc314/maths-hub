import { niceStep } from './format.js';

export const COLORS = {
  ink: '#0F2027',
  inkSoft: '#33474F',
  graphite: '#5F7178',
  mute: '#8B9AA0',
  rule: '#DDE3E6',
  ruleSoft: '#EDF1F1',
  grid: '#E6EBEA',
  signal: '#0E7C7B',
  blue: '#2563EB',
  coral: '#E4572E',
  violet: '#6D4AFF',
  teal: '#0F766E',
  amber: '#B45309',
  magenta: '#BE185D',
  paper: '#FDFDFB',
  white: '#FFFFFF',
};

const FONT_UI = '"Inter", "Noto Sans TC", system-ui, sans-serif';
const FONT_MONO = '"IBM Plex Mono", ui-monospace, monospace';

export class Plot {
  constructor(ctx, w, h, opts = {}) {
    this.ctx = ctx;
    this.w = w;
    this.h = h;
    this.pad = {
      l: opts.padL ?? 46,
      r: opts.padR ?? 18,
      t: opts.padT ?? 18,
      b: opts.padB ?? 32,
    };
    this.xMin = opts.xMin ?? -1;
    this.xMax = opts.xMax ?? 1;
    this.yMin = opts.yMin ?? -1;
    this.yMax = opts.yMax ?? 1;
    this.plotW = Math.max(1, w - this.pad.l - this.pad.r);
    this.plotH = Math.max(1, h - this.pad.t - this.pad.b);
  }

  get xSpan() {
    return this.xMax - this.xMin;
  }

  get ySpan() {
    return this.yMax - this.yMin;
  }

  sx(x) {
    return this.pad.l + ((x - this.xMin) / this.xSpan) * this.plotW;
  }

  sy(y) {
    return this.pad.t + ((this.yMax - y) / this.ySpan) * this.plotH;
  }

  clip() {
    const { ctx } = this;
    ctx.save();
    ctx.beginPath();
    ctx.rect(this.pad.l, this.pad.t, this.plotW, this.plotH);
    ctx.clip();
  }

  unclip() {
    this.ctx.restore();
  }

  clear(color = COLORS.paper) {
    const { ctx } = this;
    ctx.save();
    ctx.fillStyle = color;
    ctx.fillRect(0, 0, this.w, this.h);
    ctx.restore();
  }

  /** Corner ticks that frame the plotting area like an instrument scale. */
  frameTicks(color = '#C9D3D3') {
    const { ctx } = this;
    const { l, t, r, b } = this.pad;
    const x0 = l;
    const x1 = this.w - r;
    const y0 = t;
    const y1 = this.h - b;
    ctx.save();
    ctx.strokeStyle = color;
    ctx.lineWidth = 1;
    ctx.beginPath();
    const len = 6;
    // corners
    ctx.moveTo(x0, y0 + len);
    ctx.lineTo(x0, y0);
    ctx.lineTo(x0 + len, y0);
    ctx.moveTo(x1 - len, y0);
    ctx.lineTo(x1, y0);
    ctx.lineTo(x1, y0 + len);
    ctx.moveTo(x1, y1 - len);
    ctx.lineTo(x1, y1);
    ctx.lineTo(x1 - len, y1);
    ctx.moveTo(x0 + len, y1);
    ctx.lineTo(x0, y1);
    ctx.lineTo(x0, y1 - len);
    ctx.stroke();
    ctx.restore();
  }

  grid({ xTicks = [], yTicks = [], color = COLORS.grid, width = 1, dash = [] } = {}) {
    const { ctx } = this;
    ctx.save();
    this.clip();
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.setLineDash(dash);
    ctx.beginPath();
    for (const x of xTicks) {
      const px = Math.round(this.sx(x)) + 0.5;
      ctx.moveTo(px, this.pad.t);
      ctx.lineTo(px, this.pad.t + this.plotH);
    }
    for (const y of yTicks) {
      const py = Math.round(this.sy(y)) + 0.5;
      ctx.moveTo(this.pad.l, py);
      ctx.lineTo(this.pad.l + this.plotW, py);
    }
    ctx.stroke();
    this.unclip();
    ctx.restore();
  }

  autoGrid({ xTarget = 8, yTarget = 6, color } = {}) {
    const xs = ticksFor(this.xMin, this.xMax, xTarget);
    const ys = ticksFor(this.yMin, this.yMax, yTarget);
    this.grid({ xTicks: xs, yTicks: ys, color });
    return { xs, ys };
  }

  axes({
    xTicks = [],
    yTicks = [],
    xFmt = (v) => String(v),
    yFmt = (v) => String(v),
    xLabel = '',
    yLabel = '',
    color = '#9AA9AE',
    textColor = COLORS.graphite,
    tickSize = 5,
    fontSize = 10.5,
    xLabelOffset = 0,
    hideYAxisLabels = false,
    hideXAxisLabels = false,
    labelPills = false,
    pillColor = 'rgba(253,253,251,0.9)',
  } = {}) {
    const { ctx } = this;
    const x0 = this.sx(0);
    const y0 = this.sy(0);
    const axisY = y0 >= this.pad.t && y0 <= this.pad.t + this.plotH ? y0 : this.pad.t + this.plotH;
    const axisX = x0 >= this.pad.l && x0 <= this.pad.l + this.plotW ? x0 : this.pad.l;

    ctx.save();
    ctx.strokeStyle = color;
    ctx.fillStyle = textColor;
    ctx.lineWidth = 1;
    ctx.font = `500 ${fontSize}px ${FONT_MONO}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';

    const tickLabel = (text, px, py, align, baseline) => {
      if (labelPills) {
        const wpx = ctx.measureText(text).width;
        let left = px;
        if (align === 'center') left = px - wpx / 2;
        else if (align === 'right') left = px - wpx;
        let top = py;
        if (baseline === 'middle') top = py - fontSize * 0.6;
        else if (baseline === 'bottom') top = py - fontSize;
        ctx.fillStyle = pillColor;
        roundRect(ctx, left - 2.5, top - 1.5, wpx + 5, fontSize * 1.15 + 3, 3);
        ctx.fill();
        ctx.fillStyle = textColor;
      }
      ctx.fillText(text, px, py);
    };

    // x axis
    ctx.beginPath();
    ctx.moveTo(this.pad.l, Math.round(axisY) + 0.5);
    ctx.lineTo(this.pad.l + this.plotW, Math.round(axisY) + 0.5);
    ctx.stroke();
    if (!hideXAxisLabels) {
      for (const x of xTicks) {
        const px = this.sx(x);
        if (px < this.pad.l + 8 || px > this.pad.l + this.plotW - 8) continue;
        ctx.beginPath();
        ctx.moveTo(Math.round(px) + 0.5, axisY);
        ctx.lineTo(Math.round(px) + 0.5, axisY + tickSize);
        ctx.stroke();
        tickLabel(xFmt(x), px, axisY + tickSize + 4, 'center', 'top');
      }
    }

    // y axis
    ctx.beginPath();
    ctx.moveTo(Math.round(axisX) + 0.5, this.pad.t);
    ctx.lineTo(Math.round(axisX) + 0.5, this.pad.t + this.plotH);
    ctx.stroke();
    if (!hideYAxisLabels) {
      ctx.textAlign = 'right';
      ctx.textBaseline = 'middle';
      for (const y of yTicks) {
        const py = this.sy(y);
        if (py < this.pad.t + 10 || py > this.pad.t + this.plotH - 4) continue;
        ctx.beginPath();
        ctx.moveTo(axisX - tickSize, Math.round(py) + 0.5);
        ctx.lineTo(axisX, Math.round(py) + 0.5);
        ctx.stroke();
        tickLabel(yFmt(y), axisX - tickSize - 4, py, 'right', 'middle');
      }
    }

    if (xLabel) {
      ctx.textAlign = 'right';
      ctx.textBaseline = 'bottom';
      ctx.font = `500 ${fontSize}px ${FONT_UI}`;
      ctx.fillStyle = COLORS.mute;
      ctx.fillText(xLabel, this.pad.l + this.plotW, axisY - 6 + xLabelOffset);
    }
    if (yLabel) {
      ctx.save();
      ctx.translate(this.pad.l - 2, this.pad.t + 2);
      ctx.textAlign = 'left';
      ctx.textBaseline = 'top';
      ctx.font = `500 ${fontSize}px ${FONT_UI}`;
      ctx.fillStyle = COLORS.mute;
      ctx.fillText(yLabel, 0, 0);
      ctx.restore();
    }
    ctx.restore();
  }

  curve(fn, opts = {}) {
    const {
      color = COLORS.blue,
      width = 2.2,
      dash = [],
      samples = 720,
      from = this.xMin,
      to = this.xMax,
      breakJumps = true,
      opacity = 1,
      cap = 'round',
    } = opts;
    const { ctx } = this;
    const span = this.ySpan;
    const guardHi = this.yMax + span * 3;
    const guardLo = this.yMin - span * 3;
    ctx.save();
    this.clip();
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.globalAlpha = opacity;
    ctx.lineJoin = 'round';
    ctx.lineCap = cap;
    ctx.setLineDash(dash);
    ctx.beginPath();
    let started = false;
    let prevY = null;
    for (let i = 0; i <= samples; i += 1) {
      const x = from + ((to - from) * i) / samples;
      let y;
      try {
        y = fn(x);
      } catch {
        y = NaN;
      }
      const bad = !Number.isFinite(y) || y > guardHi || y < guardLo;
      const jump = breakJumps && prevY !== null && Number.isFinite(y) && Math.abs(y - prevY) > span * 2.2;
      if (bad || jump) {
        started = false;
        prevY = Number.isFinite(y) ? y : null;
        continue;
      }
      const px = this.sx(x);
      const py = this.sy(y);
      if (!started) {
        ctx.moveTo(px, py);
        started = true;
      } else {
        ctx.lineTo(px, py);
      }
      prevY = y;
    }
    ctx.stroke();
    ctx.restore();
  }

  /** Vertical asymptotes: dashed lines plus optional labels. */
  asymptotes(list, { color = COLORS.violet, label = 'asymptote', showLabel = true, fontSize = 9.5 } = {}) {
    const { ctx } = this;
    ctx.save();
    this.clip();
    ctx.strokeStyle = color;
    ctx.globalAlpha = 0.55;
    ctx.lineWidth = 1.2;
    ctx.setLineDash([4, 4]);
    for (const x of list) {
      const px = Math.round(this.sx(x)) + 0.5;
      ctx.beginPath();
      ctx.moveTo(px, this.pad.t);
      ctx.lineTo(px, this.pad.t + this.plotH);
      ctx.stroke();
    }
    ctx.restore();
    if (showLabel) {
      ctx.save();
      ctx.font = `500 ${fontSize}px ${FONT_UI}`;
      ctx.fillStyle = color;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'top';
      for (const x of list) {
        const px = this.sx(x);
        if (px < this.pad.l + 14 || px > this.pad.l + this.plotW - 14) continue;
        ctx.fillText(label, px, this.pad.t + 2);
      }
      ctx.restore();
    }
  }

  hLine(y, { color = COLORS.mute, width = 1, dash = [], opacity = 1 } = {}) {
    const { ctx } = this;
    const py = Math.round(this.sy(y)) + 0.5;
    if (py < this.pad.t || py > this.pad.t + this.plotH) return;
    ctx.save();
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.globalAlpha = opacity;
    ctx.setLineDash(dash);
    ctx.beginPath();
    ctx.moveTo(this.pad.l, py);
    ctx.lineTo(this.pad.l + this.plotW, py);
    ctx.stroke();
    ctx.restore();
  }

  vLine(x, { color = COLORS.mute, width = 1, dash = [], opacity = 1 } = {}) {
    const { ctx } = this;
    const px = Math.round(this.sx(x)) + 0.5;
    if (px < this.pad.l || px > this.pad.l + this.plotW) return;
    ctx.save();
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.globalAlpha = opacity;
    ctx.setLineDash(dash);
    ctx.beginPath();
    ctx.moveTo(px, this.pad.t);
    ctx.lineTo(px, this.pad.t + this.plotH);
    ctx.stroke();
    ctx.restore();
  }

  segment(x1, y1, x2, y2, { color = COLORS.ink, width = 1.5, dash = [], opacity = 1, cap = 'round' } = {}) {
    const { ctx } = this;
    ctx.save();
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.globalAlpha = opacity;
    ctx.lineCap = cap;
    ctx.setLineDash(dash);
    ctx.beginPath();
    ctx.moveTo(this.sx(x1), this.sy(y1));
    ctx.lineTo(this.sx(x2), this.sy(y2));
    ctx.stroke();
    ctx.restore();
  }

  poly(points, { fill = null, stroke = COLORS.ink, width = 1.5, dash = [], close = true, opacity = 1 } = {}) {
    if (!points.length) return;
    const { ctx } = this;
    ctx.save();
    ctx.beginPath();
    points.forEach(([x, y], i) => {
      const px = this.sx(x);
      const py = this.sy(y);
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    });
    if (close) ctx.closePath();
    if (fill) {
      ctx.fillStyle = fill;
      ctx.globalAlpha = opacity;
      ctx.fill();
      ctx.globalAlpha = 1;
    }
    if (stroke) {
      ctx.strokeStyle = stroke;
      ctx.lineWidth = width;
      ctx.setLineDash(dash);
      ctx.stroke();
    }
    ctx.restore();
  }

  dot(x, y, { r = 4, fill = COLORS.coral, stroke = '#fff', strokeWidth = 1.6, opacity = 1 } = {}) {
    const { ctx } = this;
    ctx.save();
    ctx.globalAlpha = opacity;
    ctx.beginPath();
    ctx.arc(this.sx(x), this.sy(y), r, 0, Math.PI * 2);
    ctx.fillStyle = fill;
    ctx.fill();
    if (strokeWidth > 0) {
      ctx.strokeStyle = stroke;
      ctx.lineWidth = strokeWidth;
      ctx.stroke();
    }
    ctx.restore();
  }

  ring(x, y, { r = 4, stroke = COLORS.ink, strokeWidth = 1.6 } = {}) {
    const { ctx } = this;
    ctx.save();
    ctx.beginPath();
    ctx.arc(this.sx(x), this.sy(y), r, 0, Math.PI * 2);
    ctx.fillStyle = COLORS.paper;
    ctx.fill();
    ctx.strokeStyle = stroke;
    ctx.lineWidth = strokeWidth;
    ctx.stroke();
    ctx.restore();
  }

  /** Circle in data space (may look elliptical if axes are scaled unequally). */
  circle(cx, cy, r, { stroke = COLORS.ink, width = 1.5, fill = null, dash = [], opacity = 1 } = {}) {
    const { ctx } = this;
    const rx = Math.abs(this.sx(cx + r) - this.sx(cx));
    const ry = Math.abs(this.sy(cy + r) - this.sy(cy));
    ctx.save();
    ctx.globalAlpha = opacity;
    ctx.beginPath();
    ctx.ellipse(this.sx(cx), this.sy(cy), rx, ry, 0, 0, Math.PI * 2);
    if (fill) {
      ctx.fillStyle = fill;
      ctx.fill();
    }
    if (stroke) {
      ctx.strokeStyle = stroke;
      ctx.lineWidth = width;
      ctx.setLineDash(dash);
      ctx.stroke();
    }
    ctx.restore();
  }

  arc(cx, cy, r, a0, a1, { stroke = COLORS.ink, width = 1.5, dash = [], opacity = 1, fill = null } = {}) {
    const { ctx } = this;
    const rx = Math.abs(this.sx(cx + r) - this.sx(cx));
    const ry = Math.abs(this.sy(cy + r) - this.sy(cy));
    ctx.save();
    ctx.globalAlpha = opacity;
    ctx.beginPath();
    // Canvas y grows downward; negate angles so maths angles run anticlockwise.
    ctx.ellipse(this.sx(cx), this.sy(cy), rx, ry, 0, -a1, -a0, false);
    if (fill) {
      ctx.fillStyle = fill;
      ctx.fill();
    }
    if (stroke) {
      ctx.strokeStyle = stroke;
      ctx.lineWidth = width;
      ctx.setLineDash(dash);
      ctx.stroke();
    }
    ctx.restore();
  }

  wedge(cx, cy, r, a0, a1, { fill = 'rgba(14,124,123,0.18)', stroke = null, width = 1 } = {}) {
    const { ctx } = this;
    const rx = Math.abs(this.sx(cx + r) - this.sx(cx));
    const ry = Math.abs(this.sy(cy + r) - this.sy(cy));
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(this.sx(cx), this.sy(cy));
    ctx.ellipse(this.sx(cx), this.sy(cy), rx, ry, 0, -a1, -a0, false);
    ctx.closePath();
    ctx.fillStyle = fill;
    ctx.fill();
    if (stroke) {
      ctx.strokeStyle = stroke;
      ctx.lineWidth = width;
      ctx.stroke();
    }
    ctx.restore();
  }

  area(fn, a, b, { fill = 'rgba(37,99,235,0.16)', samples = 320, base = 0, stroke = null } = {}) {
    const { ctx } = this;
    ctx.save();
    this.clip();
    ctx.beginPath();
    ctx.moveTo(this.sx(a), this.sy(base));
    for (let i = 0; i <= samples; i += 1) {
      const x = a + ((b - a) * i) / samples;
      const y = fn(x);
      if (!Number.isFinite(y)) continue;
      ctx.lineTo(this.sx(x), this.sy(y));
    }
    ctx.lineTo(this.sx(b), this.sy(base));
    ctx.closePath();
    ctx.fillStyle = fill;
    ctx.fill();
    if (stroke) {
      ctx.strokeStyle = stroke;
      ctx.lineWidth = 1.2;
      ctx.stroke();
    }
    ctx.restore();
  }

  /** Pixel-space text with optional paper-coloured pill behind it. */
  text(px, py, str, opts = {}) {
    const {
      color = COLORS.ink,
      size = 11,
      font = FONT_UI,
      weight = 600,
      align = 'center',
      baseline = 'middle',
      pill = false,
      pillColor = 'rgba(253,253,251,0.92)',
      pillPad = 3,
      rotate = 0,
      letterSpacing = 0,
    } = opts;
    const { ctx } = this;
    ctx.save();
    ctx.font = `${weight} ${size}px ${font}`;
    ctx.textAlign = align;
    ctx.textBaseline = baseline;
    if (letterSpacing) ctx.letterSpacing = `${letterSpacing}px`;
    if (rotate) {
      ctx.translate(px, py);
      ctx.rotate(rotate);
      px = 0;
      py = 0;
    }
    if (pill) {
      const m = ctx.measureText(str);
      const w = m.width;
      let left = px;
      if (align === 'center') left = px - w / 2;
      else if (align === 'right') left = px - w;
      let top = py;
      if (baseline === 'middle') top = py - size * 0.62;
      else if (baseline === 'bottom') top = py - size;
      else if (baseline === 'top') top = py;
      ctx.fillStyle = pillColor;
      roundRect(ctx, left - pillPad, top - pillPad * 0.4, w + pillPad * 2, size * 1.2 + pillPad * 0.8, 3);
      ctx.fill();
    }
    ctx.fillStyle = color;
    ctx.fillText(str, px, py);
    ctx.restore();
  }

  /** Data-space text. */
  label(x, y, str, opts = {}) {
    this.text(this.sx(x), this.sy(y), str, opts);
  }

  /** Small caption inside the plot, anchored to a data point. */
  caption(x, y, str, opts = {}) {
    this.label(x, y, str, { pill: true, size: 10.5, ...opts });
  }

  arrow(x1, y1, x2, y2, { color = COLORS.ink, width = 1.4, head = 6, dash = [] } = {}) {
    const { ctx } = this;
    const p1 = [this.sx(x1), this.sy(y1)];
    const p2 = [this.sx(x2), this.sy(y2)];
    const ang = Math.atan2(p2[1] - p1[1], p2[0] - p1[0]);
    ctx.save();
    ctx.strokeStyle = color;
    ctx.fillStyle = color;
    ctx.lineWidth = width;
    ctx.setLineDash(dash);
    ctx.beginPath();
    ctx.moveTo(p1[0], p1[1]);
    ctx.lineTo(p2[0], p2[1]);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.beginPath();
    ctx.moveTo(p2[0], p2[1]);
    ctx.lineTo(p2[0] - head * Math.cos(ang - 0.38), p2[1] - head * Math.sin(ang - 0.38));
    ctx.lineTo(p2[0] - head * Math.cos(ang + 0.38), p2[1] - head * Math.sin(ang + 0.38));
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  /** Bracket along the x axis between a and b with a caption. */
  xBracket(a, b, y, text, { color = COLORS.signal, size = 10 } = {}) {
    const { ctx } = this;
    const py = this.sy(y);
    const xa = this.sx(a);
    const xb = this.sx(b);
    ctx.save();
    ctx.strokeStyle = color;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(xa, py - 4);
    ctx.lineTo(xa, py + 4);
    ctx.moveTo(xa, py);
    ctx.lineTo(xb, py);
    ctx.moveTo(xb, py - 4);
    ctx.lineTo(xb, py + 4);
    ctx.stroke();
    ctx.restore();
    this.text((xa + xb) / 2, py - 9, text, { color, size, font: FONT_MONO, pill: true });
  }
}

export function roundRect(ctx, x, y, w, h, r) {
  const rr = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rr, y);
  ctx.arcTo(x + w, y, x + w, y + h, rr);
  ctx.arcTo(x + w, y + h, x, y + h, rr);
  ctx.arcTo(x, y + h, x, y, rr);
  ctx.arcTo(x, y, x + w, y, rr);
  ctx.closePath();
}

export function ticksFor(min, max, target = 8) {
  const step = niceStep(max - min, target);
  const start = Math.ceil(min / step) * step;
  const out = [];
  for (let v = start; v <= max + step * 1e-6; v += step) {
    out.push(Math.abs(v) < step * 1e-6 ? 0 : v);
  }
  return out;
}

/** π-scaled ticks: multiples of π/2 (or a chosen unit) inside [min,max]. */
export function piTicks(min, max, unit = Math.PI / 2) {
  const out = [];
  const start = Math.ceil(min / unit - 1e-9);
  const end = Math.floor(max / unit + 1e-9);
  for (let k = start; k <= end; k += 1) out.push(k * unit);
  return out;
}

export { FONT_UI, FONT_MONO };
