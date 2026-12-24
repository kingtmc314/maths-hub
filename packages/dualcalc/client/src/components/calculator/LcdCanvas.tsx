import { useEffect, useRef, useState } from "react";
import { glyphLayers, lcdTextCells, SEG } from "./lcd-font";

export interface LcdView {
  line1: string;
  cursor: number;
  overwrite?: boolean;
  hasLeft?: boolean;
  hasRight?: boolean;
  line2: string;
  line2Mode: "segments" | "text";
  line2Text?: string;
  line2Cells?: string[];
  line2Align?: "left" | "right";
  left?: string;
  exp?: string;
  baseLabel?: string;
  indicators: string[];
  aux?: string;
}

const GLASS = { w: 588, h: 245 };
const ON = "#1a2320";
const GHOST = "rgba(26, 35, 32, 0.085)";

function smallText(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  text: string,
  dotW: number,
  dotH = dotW,
  maxChars = Number.POSITIVE_INFINITY,
  color = ON
) {
  ctx.fillStyle = color;
  let cx = x;
  for (const cell of lcdTextCells(text).slice(0, maxChars)) {
    for (const cols of glyphLayers(cell)) {
      for (let i = 0; i < 5; i++) {
        for (let r = 0; r < 7; r++) {
          if (cols[i] & (1 << r)) {
            ctx.fillRect(cx + i * dotW, y + r * dotH, dotW, dotH);
          }
        }
      }
    }
    cx += 6 * dotW;
  }
  return cx - x;
}

function drawLine1(ctx: CanvasRenderingContext2D, view: LcdView, blink: boolean) {
  const columns = 16;
  const cellPitch = 32.0;
  const dotW = 5.5;
  const dotH = 8.4;
  const x0 = 38;
  const y0 = 46;
  const text = lcdTextCells(view.line1 || "").slice(0, columns);
  while (text.length < columns) text.push(" ");

  if (view.hasLeft) smallText(ctx, 10, y0 + 10, "◀", 3.4, 5.2, 1, ON);
  if (view.hasRight) smallText(ctx, 560, y0 + 10, "▶", 3.4, 5.2, 1, ON);

  for (let col = 0; col < columns; col++) {
    const cx = x0 + col * cellPitch;
    const isCursor = col === view.cursor;
    if (isCursor && blink) {
      ctx.fillStyle = ON;
      if (view.overwrite) ctx.fillRect(cx, y0 + dotH * 7 - 3.5, dotW * 5, 3.5);
      else ctx.fillRect(cx - 2.2, y0, 3.4, dotH * 7);
    }
    for (const cols of glyphLayers(text[col])) {
      ctx.fillStyle = ON;
      for (let i = 0; i < 5; i++) {
        for (let r = 0; r < 7; r++) {
          if (cols[i] & (1 << r)) {
            ctx.fillRect(cx + i * dotW, y0 + r * dotH, dotW, dotH);
          }
        }
      }
    }
  }
  if (view.cursor === columns && blink) {
    ctx.fillStyle = ON;
    ctx.fillRect(x0 + columns * cellPitch - 2.2, y0, 3.4, dotH * 7);
  }
}

function drawSmallLine2(ctx: CanvasRenderingContext2D, text: string, left?: string, align: "left" | "right" = "right") {
  const cells = lcdTextCells(text);
  const cellCount = Math.max(1, cells.length);
  const maxWidth = 532;
  const dotW = Math.min(7.2, maxWidth / (cellCount * 6));
  const dotH = Math.min(11.6, dotW * 1.62);
  const totalW = cellCount * 6 * dotW;
  const x0 = align === "right" ? Math.max(26, 564 - totalW) : 30;
  const y0 = 136 + Math.max(0, (82 - dotH * 7) / 2);
  if (left) smallText(ctx, 16, 154, left, 4.2, 5.6);
  smallText(ctx, x0, y0, text, dotW, dotH);
}

function drawCell(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  ch: string,
  dp = false
) {
  const t = h * 0.105;
  const g = t * 0.16;
  const slant = h * 0.05;
  const P = (px: number, py: number): [number, number] => [x + px + (1 - py / h) * slant, y + py];
  const poly = (pts: [number, number][]) => {
    ctx.beginPath();
    pts.forEach((p, i) => (i ? ctx.lineTo(p[0], p[1]) : ctx.moveTo(p[0], p[1])));
    ctx.closePath();
    ctx.fill();
  };
  const horiz = (yc: number) =>
    poly([
      P(t / 2 + g, yc - t / 2),
      P(w - t / 2 - g, yc - t / 2),
      P(w - g, yc),
      P(w - t / 2 - g, yc + t / 2),
      P(t / 2 + g, yc + t / 2),
      P(g, yc),
    ]);
  const vert = (xc: number, y0: number, y1: number) =>
    poly([
      P(xc - t / 2, y0 + t / 2 + g),
      P(xc, y0 + g),
      P(xc + t / 2, y0 + t / 2 + g),
      P(xc + t / 2, y1 - t / 2 - g),
      P(xc, y1 - g),
      P(xc - t / 2, y1 - t / 2 - g),
    ]);

  ctx.fillStyle = ON;
  if (ch === "⌐" || ch === "┘") {
    vert(w - t / 2, h / 2, h);
    horiz(h - t / 2);
    return;
  }
  if (ch === "°") {
    ctx.lineWidth = h * 0.075;
    ctx.strokeStyle = ON;
    ctx.beginPath();
    ctx.arc(x + w * 0.45, y + h * 0.2, w * 0.22, 0, Math.PI * 2);
    ctx.stroke();
    return;
  }
  if (ch === "′") {
    ctx.fillRect(x + w * 0.42, y + h * 0.08, w * 0.16, h * 0.26);
    return;
  }
  if (ch === "″") {
    ctx.fillRect(x + w * 0.24, y + h * 0.08, w * 0.14, h * 0.26);
    ctx.fillRect(x + w * 0.56, y + h * 0.08, w * 0.14, h * 0.26);
    return;
  }
  if (ch === "+") {
    horiz(h / 2);
    vert(w / 2, h * 0.22, h * 0.78);
    return;
  }
  if (ch === "i") {
    const tw = w * 0.22;
    ctx.fillRect(x + w * 0.39, y + h * 0.34, tw, h * 0.62);
    ctx.fillRect(x + w * 0.39, y + h * 0.13, tw, tw * 0.95);
    return;
  }
  if (ch === "∠") {
    ctx.strokeStyle = ON;
    ctx.lineWidth = h * 0.08;
    ctx.beginPath();
    ctx.moveTo(x + w * 0.9, y + h * 0.2);
    ctx.lineTo(x + w * 0.1, y + h * 0.92);
    ctx.lineTo(x + w * 0.92, y + h * 0.92);
    ctx.stroke();
    return;
  }
  if (ch === "π") {
    horiz(t / 2);
    vert(t / 2, 0, h);
    vert(w - t / 2, 0, h);
    return;
  }
  const mask = SEG[ch] !== undefined ? SEG[ch] : ch === " " ? 0 : SEG["-"];
  const on = (bit: number) => (mask & (1 << bit)) !== 0;
  if (on(0)) horiz(t / 2);
  if (on(1)) vert(w - t / 2, 0, h / 2);
  if (on(2)) vert(w - t / 2, h / 2, h);
  if (on(3)) horiz(h - t / 2);
  if (on(4)) vert(t / 2, h / 2, h);
  if (on(5)) vert(t / 2, 0, h / 2);
  if (on(6)) horiz(h / 2);
  if (dp) {
    const r = w * 0.11;
    ctx.beginPath();
    ctx.arc(x + w + r * 1.5, y + h - r, r, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawLine2(ctx: CanvasRenderingContext2D, view: LcdView) {
  if (view.line2Cells) {
    const pitch = 46;
    const cellW = 34;
    const cellH = 86;
    const firstX = 56;
    const y = 132;
    view.line2Cells.slice(0, 10).forEach((ch, index) => {
      if (ch && ch !== " ") drawCell(ctx, firstX + index * pitch, y, cellW, cellH, ch);
    });
    return;
  }
  if (view.line2Mode === "text") {
    const full = `${view.line2Text ?? view.line2}${view.exp ? `×10^${view.exp}` : ""}${view.baseLabel ? ` ${view.baseLabel}` : ""}`;
    drawSmallLine2(ctx, full, view.left, view.line2Align ?? "right");
    return;
  }
  if (view.left) smallText(ctx, 16, 154, view.left, 4.2, 5.6);
  const raw = view.line2;
  if (!raw) return;
  const negative = raw.startsWith("-") || raw.startsWith("−");
  const payload = negative ? raw.slice(1) : raw;
  const cells: { ch: string; dp: boolean }[] = [];
  for (const ch of payload) {
    if ((ch === "." || ch === ",") && cells.length) cells[cells.length - 1].dp = true;
    else cells.push({ ch, dp: false });
  }
  const maxCells = 10;
  if (cells.length > maxCells) {
    const full = `${raw}${view.exp ? `×10^${view.exp}` : ""}${view.baseLabel ? ` ${view.baseLabel}` : ""}`;
    drawSmallLine2(ctx, full, view.left, "right");
    return;
  }
  const start = Math.max(0, maxCells - cells.length);
  const firstX = 56;
  const rightEdge = view.exp ? 478 : view.baseLabel ? 536 : 558;
  const pitch = Math.min(46, (rightEdge - firstX) / maxCells);
  const cellW = pitch * (34.5 / 46);
  const cellH = 88;
  const y = 130;
  if (negative) {
    const signX = start > 0 ? firstX + (start - 1) * pitch : 18;
    drawCell(ctx, signX, y, cellW * 0.72, cellH, "-");
  }
  for (let i = 0; i < cells.length; i++) {
    drawCell(ctx, firstX + (start + i) * pitch, y, cellW, cellH, cells[i].ch, cells[i].dp);
  }
  if (view.baseLabel) smallText(ctx, GLASS.w - 36, 134, view.baseLabel, 5, 7);
  if (view.exp) {
    smallText(ctx, 496, 180, "×10", 4.1, 5.6);
    smallText(ctx, 496, 134, view.exp, Math.min(4.2, 82 / Math.max(1, lcdTextCells(view.exp).length * 6)), 6.2);
  }
}

function drawIndicators(ctx: CanvasRenderingContext2D, lit: string[], off: boolean) {
  const on = new Set(lit);
  const y = 9;
  const isBaseMode = on.has("BASE") || on.has("DEC") || on.has("HEX") || on.has("BIN") || on.has("OCT");
  const slots: { label: string; x: number; match?: string[]; ghost?: boolean }[] = [
    { label: "S", x: 10, ghost: true },
    { label: "A", x: 28, ghost: true },
    { label: "hyp", x: 46, ghost: true },
    { label: "M", x: 88, ghost: true },
    { label: "STO", x: 106, ghost: true },
    { label: "RCL", x: 148, ghost: true },
    { label: "STAT", x: 190, match: ["SD", "REG"], ghost: true },
    { label: "CMPLX", x: 244, ghost: true },
    isBaseMode
      ? { label: "BASE", x: 310, match: ["BASE", "DEC", "HEX", "BIN", "OCT"], ghost: false }
      : { label: "PRGM", x: 310, match: ["PROG", "PRGM", "P1", "P2", "P3", "P4"], ghost: true },
    { label: "D", x: 366, match: ["DEG", "D"], ghost: true },
    { label: "R", x: 382, match: ["RAD", "R"], ghost: true },
    { label: "G", x: 398, match: ["GRA", "G"], ghost: true },
    { label: "FIX", x: 418, ghost: true },
    { label: "SCI", x: 460, ghost: true },
    { label: "Disp", x: 502, match: ["Disp", "R⇔I"], ghost: true },
  ];

  // Subtle horizontal divider under status strip
  ctx.fillStyle = "rgba(22, 32, 28, 0.11)";
  ctx.fillRect(8, 31, GLASS.w - 16, 1.5);

  if (off) return;

  for (const slot of slots) {
    const isLit = slot.match ? slot.match.some((k) => on.has(k)) : on.has(slot.label);
    if (isLit) {
      const displayLabel =
        slot.label === "STAT"
          ? on.has("REG")
            ? "REG"
            : "SD"
          : slot.label === "BASE"
            ? (["HEX", "BIN", "OCT", "DEC"].find((b) => on.has(b)) ?? "BASE")
            : slot.label;
      smallText(ctx, slot.x, y, displayLabel, 1.98, 2.35, 8, ON);
    } else if (slot.ghost) {
      smallText(ctx, slot.x, y, slot.label, 1.98, 2.35, 8, GHOST);
    }
  }

  // Active program slot P1..P4 badge on far right
  const activeSlot = ["P1", "P2", "P3", "P4"].find((s) => on.has(s));
  if (activeSlot) {
    smallText(ctx, 556, y, activeSlot, 1.95, 2.35, 4, ON);
  }
}

export function paintLcd(ctx: CanvasRenderingContext2D, view: LcdView, blink = true, off = false) {
  drawIndicators(ctx, view.indicators, off);
  if (!off) {
    ctx.save();
    // Subtle physical shadow cast by real LCD crystal segments onto the reflective backing plate
    ctx.shadowColor = "rgba(20, 30, 26, 0.16)";
    ctx.shadowOffsetX = 1.4;
    ctx.shadowOffsetY = 1.8;
    ctx.shadowBlur = 0.8;
    drawLine1(ctx, view, blink);
    drawLine2(ctx, view);
    ctx.restore();
  }
}

export function LcdCanvas({ view, contrast = 3, powered = true }: { view: LcdView; contrast?: number; powered?: boolean }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const [blink, setBlink] = useState(true);

  useEffect(() => {
    const timer = window.setInterval(() => setBlink((v) => !v), 530);
    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => {
    const canvas = ref.current;
    if (!canvas) return;
    const render = () => {
      const rect = canvas.getBoundingClientRect();
      if (!rect.width || !rect.height) return;
      const dpr = Math.min(3, window.devicePixelRatio || 1);
      canvas.width = Math.round(rect.width * dpr);
      canvas.height = Math.round(rect.height * dpr);
      const ctx = canvas.getContext("2d");
      if (!ctx) return;
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      ctx.setTransform(canvas.width / GLASS.w, 0, 0, canvas.height / GLASS.h, 0, 0);
      ctx.imageSmoothingEnabled = false;
      paintLcd(ctx, view, blink, !powered);
    };
    render();
    const ro = typeof ResizeObserver !== "undefined" ? new ResizeObserver(render) : null;
    if (ro) ro.observe(canvas);
    return () => ro?.disconnect();
  }, [view, blink, powered]);

  const lower = view.line2Cells
    ? view.line2Cells.join("").trim()
    : view.line2Mode === "text"
      ? view.line2Text ?? view.line2
      : view.line2;
  const label = `${view.line1} ${lower}${view.exp ? ` ×10^${view.exp}` : ""}${view.baseLabel ? ` ${view.baseLabel}` : ""}`.trim();

  return (
    <canvas
      ref={ref}
      className="block h-full w-full"
      style={{
        filter: powered
          ? `brightness(${(1.06 - Math.max(1, Math.min(9, contrast)) * 0.025).toFixed(3)})`
          : "brightness(0.86)",
      }}
      aria-label={label || "Casio LCD"}
      title={view.aux}
      role="img"
    />
  );
}
