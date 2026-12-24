/**
 * BaseCanvas2D — Interactive 2D textbook canvas for the base polygon.
 * Features:
 * - Crisp paper background with clean coordinate grid & axes
 * - Side length labels and interior angle arcs (with 90° right-angle squares)
 * - Optional ghostPoints overlay to compare SSA Ambiguous Case Branch 1 vs Branch 2
 * - Special centers (G, O, I, H), circumcircle, incircle, and Euler line + nine-point center N
 * - Direct pointer dragging of vertices
 */
import { memo, useRef, useEffect, useCallback, forwardRef, useImperativeHandle } from "react";
import type { NamedPoint, Point2D, CentersResult } from "@/lib/geometry";
import { getFaceColor, CENTER_COLORS, dist2D, interiorAngle } from "@/lib/geometry";
import { formatCleanNumber } from "@/lib/solver";

export interface CenterVisibility {
  centroid: boolean;
  circumcenter: boolean;
  incenter: boolean;
  orthocenter: boolean;
  circumcircle: boolean;
  incircle: boolean;
  eulerLine: boolean;
}

interface BaseCanvas2DProps {
  points: NamedPoint[];
  ghostPoints?: Point2D[] | null;
  ghostLabel?: string;
  onPointMove?: (index: number, x: number, y: number) => void;
  showGrid?: boolean;
  showCoordinates?: boolean;
  centers?: CentersResult | null;
  centerVisibility?: CenterVisibility;
}

export interface BaseCanvas2DHandle {
  getCanvas: () => HTMLCanvasElement | null;
}

const VERTEX_RADIUS = 7;
const DRAG_HIT = 16;

const BaseCanvas2D = forwardRef<BaseCanvas2DHandle, BaseCanvas2DProps>(function BaseCanvas2D({
  points,
  ghostPoints = null,
  ghostLabel,
  onPointMove,
  showGrid = true,
  showCoordinates = true,
  centers,
  centerVisibility,
}, ref) {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useImperativeHandle(ref, () => ({
    getCanvas: () => canvasRef.current,
  }));
  const dragIdx = useRef<number>(-1);
  const scaleRef = useRef<number>(50);
  const originRef = useRef<[number, number]>([300, 240]);
  const dragRafRef = useRef<number>(0);
  const pendingMoveRef = useRef<{ idx: number; wx: number; wy: number } | null>(null);
  const lastSnappedRef = useRef<{ idx: number; wx: number; wy: number } | null>(null);
  const onPointMoveRef = useRef(onPointMove);
  onPointMoveRef.current = onPointMove;

  const computeTransform = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas || points.length === 0) return;
    const W = canvas.width, H = canvas.height;
    const allPts: Point2D[] = ghostPoints && ghostPoints.length >= 3 ? [...points, ...ghostPoints] : points;
    const xs = allPts.map((p) => p.x);
    const ys = allPts.map((p) => p.y);
    const minX = Math.min(...xs, 0) - 1;
    const maxX = Math.max(...xs, 0) + 1;
    const minY = Math.min(...ys, 0) - 1;
    const maxY = Math.max(...ys, 0) + 1;
    const rangeX = maxX - minX || 4;
    const rangeY = maxY - minY || 4;
    const pad = 74;
    const scale = Math.min((W - pad * 2) / rangeX, (H - pad * 2) / rangeY, 100);
    scaleRef.current = scale;
    const cx = (minX + maxX) / 2;
    const cy = (minY + maxY) / 2;
    originRef.current = [W / 2 - cx * scale, H / 2 + cy * scale];
  }, [points, ghostPoints]);

  const w2c = (x: number, y: number): [number, number] => {
    const [ox, oy] = originRef.current;
    const s = scaleRef.current;
    return [ox + x * s, oy - y * s];
  };
  const c2w = (cx: number, cy: number): [number, number] => {
    const [ox, oy] = originRef.current;
    const s = scaleRef.current;
    return [(cx - ox) / s, (oy - cy) / s];
  };

  const draw = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    const W = canvas.width, H = canvas.height;
    const n = points.length;

    // Background — clean textbook white paper
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, W, H);

    // Grid
    if (showGrid) {
      const s = scaleRef.current;
      const [ox, oy] = originRef.current;
      // Pick clean grid step so lines never overcrowd large shapes
      const stepUnits = s < 18 ? 5 : s < 32 ? 2 : 1;
      const stepPx = s * stepUnits;
      ctx.strokeStyle = "#edf2f7";
      ctx.lineWidth = 1;
      const startX = ((ox % stepPx) + stepPx) % stepPx;
      const startY = ((oy % stepPx) + stepPx) % stepPx;
      ctx.beginPath();
      for (let x = startX; x < W; x += stepPx) {
        ctx.moveTo(x, 0);
        ctx.lineTo(x, H);
      }
      for (let y = startY; y < H; y += stepPx) {
        ctx.moveTo(0, y);
        ctx.lineTo(W, y);
      }
      ctx.stroke();
      // Axes
      ctx.strokeStyle = "#cbd5e1";
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(ox, 0);
      ctx.lineTo(ox, H);
      ctx.moveTo(0, oy);
      ctx.lineTo(W, oy);
      ctx.stroke();
      // Axis labels
      ctx.fillStyle = "#64748b";
      ctx.font = "bold 12px 'Space Grotesk', sans-serif";
      ctx.textAlign = "right"; ctx.textBaseline = "bottom";
      ctx.fillText("x", W - 6, Math.max(18, Math.min(H - 6, oy - 4)));
      ctx.textAlign = "left"; ctx.textBaseline = "top";
      ctx.fillText("y", Math.max(6, Math.min(W - 18, ox + 5)), 6);
      // Tick values
      ctx.font = "10px 'JetBrains Mono', monospace";
      ctx.fillStyle = "#94a3b8";
      ctx.textAlign = "center"; ctx.textBaseline = "top";
      for (let x = startX; x < W; x += stepPx) {
        const wx = Math.round((x - ox) / s);
        if (wx !== 0) ctx.fillText(String(wx), x, oy + 4);
      }
      ctx.textAlign = "right"; ctx.textBaseline = "middle";
      for (let y = startY; y < H; y += stepPx) {
        const wy = Math.round((oy - y) / s);
        if (wy !== 0) ctx.fillText(String(wy), ox - 4, y);
      }
    }

    if (n < 2) return;

    // Optional ghost polygon (SSA alternate branch comparison!)
    if (ghostPoints && ghostPoints.length >= 3) {
      ctx.save();
      ctx.beginPath();
      const [gx0, gy0] = w2c(ghostPoints[0].x, ghostPoints[0].y);
      ctx.moveTo(gx0, gy0);
      for (let i = 1; i < ghostPoints.length; i++) {
        const [gx, gy] = w2c(ghostPoints[i].x, ghostPoints[i].y);
        ctx.lineTo(gx, gy);
      }
      ctx.closePath();
      ctx.fillStyle = "rgba(225, 29, 72, 0.05)";
      ctx.fill();
      ctx.strokeStyle = "rgba(225, 29, 72, 0.55)";
      ctx.lineWidth = 2;
      ctx.setLineDash([7, 5]);
      ctx.stroke();
      ctx.setLineDash([]);
      if (ghostLabel) {
        const gcx = ghostPoints.reduce((acc, p) => acc + w2c(p.x, p.y)[0], 0) / ghostPoints.length;
        const gcy = ghostPoints.reduce((acc, p) => acc + w2c(p.x, p.y)[1], 0) / ghostPoints.length;
        ctx.font = "600 11px 'Space Grotesk', sans-serif";
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.strokeStyle = "rgba(255,255,255,0.92)";
        ctx.lineWidth = 3;
        ctx.strokeText(ghostLabel, gcx, gcy);
        ctx.fillStyle = "#e11d48";
        ctx.fillText(ghostLabel, gcx, gcy);
      }
      ctx.restore();
    }

    // Circumcircle
    if (centerVisibility?.circumcircle && centers?.circumcenter && centers.circumradius) {
      const [ccx, ccy] = w2c(centers.circumcenter.x, centers.circumcenter.y);
      const r = centers.circumradius * scaleRef.current;
      ctx.beginPath(); ctx.arc(ccx, ccy, r, 0, Math.PI * 2);
      ctx.strokeStyle = CENTER_COLORS.circumcenter + "77";
      ctx.lineWidth = 1.6; ctx.setLineDash([6, 4]); ctx.stroke(); ctx.setLineDash([]);
    }

    // Incircle
    if (centerVisibility?.incircle && centers?.incenter && centers.inradius) {
      const [icx, icy] = w2c(centers.incenter.x, centers.incenter.y);
      const r = centers.inradius * scaleRef.current;
      ctx.beginPath(); ctx.arc(icx, icy, r, 0, Math.PI * 2);
      ctx.strokeStyle = CENTER_COLORS.incenter + "77";
      ctx.lineWidth = 1.6; ctx.setLineDash([4, 3]); ctx.stroke(); ctx.setLineDash([]);
    }

    // Polygon fill
    ctx.beginPath();
    const [fx, fy] = w2c(points[0].x, points[0].y);
    ctx.moveTo(fx, fy);
    for (let i = 1; i < n; i++) {
      const [px, py] = w2c(points[i].x, points[i].y);
      ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.fillStyle = "rgba(37, 99, 235, 0.07)";
    ctx.fill();

    // Polygon canvas centroid (for outward label placement)
    const polyCenterX = points.reduce((sum, pt) => sum + w2c(pt.x, pt.y)[0], 0) / n;
    const polyCenterY = points.reduce((sum, pt) => sum + w2c(pt.x, pt.y)[1], 0) / n;

    // Edges + side-length labels (placed outward from polygon center)
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n;
      const [ax, ay] = w2c(points[i].x, points[i].y);
      const [bx, by] = w2c(points[j].x, points[j].y);
      ctx.strokeStyle = "#1d4ed8";
      ctx.lineWidth = 2.2;
      ctx.beginPath(); ctx.moveTo(ax, ay); ctx.lineTo(bx, by); ctx.stroke();

      const mx = (ax + bx) / 2, my = (ay + by) / 2;
      const dx = bx - ax, dy = by - ay;
      const lenPx = Math.hypot(dx, dy) || 1;
      let nx = -dy / lenPx, ny = dx / lenPx;
      // Orient edge label outward from polygon center
      if (nx * (mx - polyCenterX) + ny * (my - polyCenterY) < 0) {
        nx = -nx; ny = -ny;
      }
      const edgeLen = dist2D(points[i], points[j]);
      const edgeText = `${points[i].label}${points[j].label} = ${formatCleanNumber(edgeLen, 2)}`;
      const lx = mx + nx * 16;
      const ly = my + ny * 16;
      ctx.font = "700 11px 'JetBrains Mono', monospace";
      ctx.textAlign = "center"; ctx.textBaseline = "middle";
      ctx.strokeStyle = "rgba(255,255,255,0.95)";
      ctx.lineWidth = 4;
      ctx.strokeText(edgeText, lx, ly);
      ctx.fillStyle = "#1e40af";
      ctx.fillText(edgeText, lx, ly);
    }

    // Interior angle arcs + right-angle square markers + degree values
    for (let i = 0; i < n; i++) {
      const prev = points[(i - 1 + n) % n];
      const curr = points[i];
      const next = points[(i + 1) % n];
      const angDeg = interiorAngle(prev, curr, next);
      const [cx2, cy2] = w2c(curr.x, curr.y);
      const [px2, py2] = w2c(prev.x, prev.y);
      const [nx2, ny2] = w2c(next.x, next.y);
      const d1 = Math.hypot(px2 - cx2, py2 - cy2) || 1;
      const d2 = Math.hypot(nx2 - cx2, ny2 - cy2) || 1;
      const u1x = (px2 - cx2) / d1, u1y = (py2 - cy2) / d1;
      const u2x = (nx2 - cx2) / d2, u2y = (ny2 - cy2) / d2;

      if (Math.abs(angDeg - 90) < 0.25 && Math.min(d1, d2) > 22) {
        // Right-angle square marker
        const sz = 11;
        ctx.strokeStyle = "#d97706";
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.moveTo(cx2 + u1x * sz, cy2 + u1y * sz);
        ctx.lineTo(cx2 + (u1x + u2x) * sz, cy2 + (u1y + u2y) * sz);
        ctx.lineTo(cx2 + u2x * sz, cy2 + u2y * sz);
        ctx.stroke();
      } else {
        const a1 = Math.atan2(u1y, u1x);
        const a2 = Math.atan2(u2y, u2x);
        let diff = a2 - a1;
        while (diff > Math.PI) diff -= 2 * Math.PI;
        while (diff < -Math.PI) diff += 2 * Math.PI;
        ctx.strokeStyle = "rgba(217, 119, 6, 0.72)";
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.arc(cx2, cy2, 16, a1, a1 + diff, diff < 0);
        ctx.stroke();
      }

      // Degree badge tucked cleanly inside the corner
      const bx = u1x + u2x, by = u1y + u2y;
      const bLen = Math.hypot(bx, by);
      if (bLen > 0.15 && Math.min(d1, d2) > 42) {
        const tx = cx2 + (bx / bLen) * 30;
        const ty = cy2 + (by / bLen) * 30;
        ctx.font = "600 10px 'JetBrains Mono', monospace";
        ctx.textAlign = "center"; ctx.textBaseline = "middle";
        ctx.strokeStyle = "rgba(255,255,255,0.92)";
        ctx.lineWidth = 3;
        const degText = `${formatCleanNumber(angDeg, 1)}°`;
        ctx.strokeText(degText, tx, ty);
        ctx.fillStyle = "#b45309";
        ctx.fillText(degText, tx, ty);
      }
    }

    // Euler line: for any non-equilateral triangle, O, G, H are collinear
    const showEuler = centerVisibility?.eulerLine && centers?.eulerLine;
    if (showEuler && centers?.circumcenter && centers.orthocenter && centers.eulerLine?.ninePointCenter) {
      const O = centers.circumcenter;
      const H = centers.orthocenter;
      const N = centers.eulerLine.ninePointCenter;
      const [ox, oy] = w2c(O.x, O.y);
      const [hx, hy] = w2c(H.x, H.y);
      const lineLength = Math.hypot(hx - ox, hy - oy);
      if (!centers.eulerLine.isEquilateral && lineLength > 1e-4) {
        const dx = (hx - ox) / lineLength;
        const dy = (hy - oy) / lineLength;
        const extension = Math.min(32, lineLength * 0.25);
        ctx.save();
        ctx.strokeStyle = "#0f766e";
        ctx.lineWidth = 2.2;
        ctx.setLineDash([8, 5]);
        ctx.beginPath();
        ctx.moveTo(ox - dx * extension, oy - dy * extension);
        ctx.lineTo(hx + dx * extension, hy + dy * extension);
        ctx.stroke();
        ctx.setLineDash([]);
        ctx.font = "bold 11px 'Space Grotesk', sans-serif";
        ctx.fillStyle = "#0f766e";
        ctx.textAlign = "center"; ctx.textBaseline = "bottom";
        const labelX = (ox + hx) / 2 + dy * 13;
        const labelY = (oy + hy) / 2 - dx * 13;
        ctx.strokeStyle = "rgba(255,255,255,0.94)"; ctx.lineWidth = 3;
        ctx.strokeText("Euler line", labelX, labelY);
        ctx.fillText("Euler line", labelX, labelY);
        ctx.restore();
      }
      const [nx, ny] = w2c(N.x, N.y);
      ctx.beginPath(); ctx.arc(nx, ny, 4.5, 0, Math.PI * 2);
      ctx.fillStyle = "#b45309"; ctx.fill();
      ctx.strokeStyle = "#ffffff"; ctx.lineWidth = 1.5; ctx.stroke();
      ctx.font = "bold 11px 'Space Grotesk', sans-serif";
      ctx.fillStyle = "#b45309"; ctx.textAlign = "left"; ctx.textBaseline = "bottom";
      ctx.strokeStyle = "rgba(255,255,255,0.94)"; ctx.lineWidth = 3;
      const nLabel = centers.eulerLine.isEquilateral ? "O=G=H=N" : "N";
      ctx.strokeText(nLabel, nx + 8, ny - 2);
      ctx.fillText(nLabel, nx + 8, ny - 2);
    }

    // Centers
    const drawCenter = (pt: Point2D | null | undefined, label: string, color: string, visible: boolean) => {
      if (!visible || !pt) return;
      const [cx2, cy2] = w2c(pt.x, pt.y);
      const grad = ctx.createRadialGradient(cx2, cy2, 2, cx2, cy2, 14);
      grad.addColorStop(0, color + "aa"); grad.addColorStop(1, "transparent");
      ctx.beginPath(); ctx.arc(cx2, cy2, 14, 0, Math.PI * 2);
      ctx.fillStyle = grad; ctx.fill();
      ctx.strokeStyle = color; ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.moveTo(cx2 - 7, cy2); ctx.lineTo(cx2 + 7, cy2);
      ctx.moveTo(cx2, cy2 - 7); ctx.lineTo(cx2, cy2 + 7); ctx.stroke();
      ctx.beginPath(); ctx.arc(cx2, cy2, 3.5, 0, Math.PI * 2);
      ctx.fillStyle = color; ctx.fill();
      ctx.font = "bold 11px 'Space Grotesk', sans-serif";
      ctx.fillStyle = color; ctx.textAlign = "left"; ctx.textBaseline = "bottom";
      ctx.strokeStyle = "rgba(255,255,255,0.92)"; ctx.lineWidth = 3;
      ctx.strokeText(label, cx2 + 8, cy2 - 2);
      ctx.fillText(label, cx2 + 8, cy2 - 2);
      if (showCoordinates) {
        ctx.font = "10px 'JetBrains Mono', monospace";
        ctx.fillStyle = color; ctx.textBaseline = "top";
        const coordStr = `(${formatCleanNumber(pt.x, 2)}, ${formatCleanNumber(pt.y, 2)})`;
        ctx.strokeText(coordStr, cx2 + 8, cy2 + 2);
        ctx.fillText(coordStr, cx2 + 8, cy2 + 2);
      }
    };

    if (centers) {
      drawCenter(centers.centroid, "G", CENTER_COLORS.centroid, (centerVisibility?.centroid ?? false) || !!showEuler);
      drawCenter(centers.circumcenter, "O", CENTER_COLORS.circumcenter, (centerVisibility?.circumcenter ?? false) || !!showEuler);
      drawCenter(centers.incenter, "I", CENTER_COLORS.incenter, centerVisibility?.incenter ?? false);
      drawCenter(centers.orthocenter, "H", CENTER_COLORS.orthocenter, (centerVisibility?.orthocenter ?? false) || !!showEuler);
    }

    // Vertices
    for (let i = 0; i < n; i++) {
      const [vx, vy] = w2c(points[i].x, points[i].y);
      const color = getFaceColor(i + 2);
      const grd = ctx.createRadialGradient(vx, vy, 0, vx, vy, 16);
      grd.addColorStop(0, color + "55"); grd.addColorStop(1, "transparent");
      ctx.beginPath(); ctx.arc(vx, vy, 16, 0, Math.PI * 2);
      ctx.fillStyle = grd; ctx.fill();
      ctx.beginPath(); ctx.arc(vx, vy, VERTEX_RADIUS, 0, Math.PI * 2);
      ctx.fillStyle = color; ctx.fill();
      ctx.strokeStyle = "#ffffff"; ctx.lineWidth = 2; ctx.stroke();

      let outX = vx - polyCenterX;
      let outY = vy - polyCenterY;
      const outLen = Math.hypot(outX, outY) || 1;
      outX /= outLen; outY /= outLen;
      const nameX = vx + outX * (VERTEX_RADIUS + 14);
      const nameY = vy + outY * (VERTEX_RADIUS + 14);
      ctx.font = "bold 14px 'Space Grotesk', sans-serif";
      ctx.textAlign = "center"; ctx.textBaseline = "middle";
      ctx.strokeStyle = "rgba(255,255,255,0.96)"; ctx.lineWidth = 4;
      ctx.strokeText(points[i].label, nameX, nameY);
      ctx.fillStyle = color;
      ctx.fillText(points[i].label, nameX, nameY);
      if (showCoordinates) {
        const coordX = vx + outX * (VERTEX_RADIUS + 33);
        const coordY = vy + outY * (VERTEX_RADIUS + 33);
        ctx.font = "10px 'JetBrains Mono', monospace";
        ctx.strokeStyle = "rgba(255,255,255,0.92)"; ctx.lineWidth = 3;
        const cStr = `(${formatCleanNumber(points[i].x, 1)}, ${formatCleanNumber(points[i].y, 1)})`;
        ctx.strokeText(cStr, coordX, coordY);
        ctx.fillStyle = "#475569";
        ctx.fillText(cStr, coordX, coordY);
      }
    }
  }, [points, ghostPoints, ghostLabel, showGrid, showCoordinates, centers, centerVisibility]);

  const computeTransformRef = useRef(computeTransform);
  computeTransformRef.current = computeTransform;
  const drawRef = useRef(draw);
  drawRef.current = draw;

  // Mount-only ResizeObserver: NEVER recreate or reallocate canvas buffer on drag ticks
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const syncSizeAndDraw = () => {
      const nw = canvas.offsetWidth || 600;
      const nh = canvas.offsetHeight || 480;
      if (nw === 0 || nh === 0) return;
      if (canvas.width !== nw || canvas.height !== nh) {
        canvas.width = nw;
        canvas.height = nh;
      }
      if (dragIdx.current < 0) computeTransformRef.current();
      drawRef.current();
    };
    const ro = new ResizeObserver(syncSizeAndDraw);
    ro.observe(canvas);
    syncSizeAndDraw();
    return () => {
      ro.disconnect();
      if (dragRafRef.current) {
        cancelAnimationFrame(dragRafRef.current);
        dragRafRef.current = 0;
      }
    };
  }, []);

  // Lightweight repaint whenever polygon/overlay props change (zero buffer reallocation)
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || canvas.width === 0 || canvas.height === 0) return;
    if (dragIdx.current < 0) computeTransform();
    draw();
  }, [computeTransform, draw]);

  const dragRectRef = useRef<DOMRect | null>(null);

  const getPos = (e: React.PointerEvent<HTMLCanvasElement>, useCachedRect = false): [number, number] => {
    const canvas = canvasRef.current!;
    const rect = (useCachedRect && dragRectRef.current) ? dragRectRef.current : canvas.getBoundingClientRect();
    const sx = canvas.width / rect.width;
    const sy = canvas.height / rect.height;
    return [(e.clientX - rect.left) * sx, (e.clientY - rect.top) * sy];
  };

  const hitTest = (cx: number, cy: number): number => {
    for (let i = 0; i < points.length; i++) {
      const [vx, vy] = w2c(points[i].x, points[i].y);
      if (Math.hypot(cx - vx, cy - vy) <= DRAG_HIT) return i;
    }
    return -1;
  };

  const snap = (v: number) => Math.round(v * 10) / 10;

  const flushPendingMove = () => {
    if (dragRafRef.current) {
      cancelAnimationFrame(dragRafRef.current);
      dragRafRef.current = 0;
    }
    const pending = pendingMoveRef.current;
    pendingMoveRef.current = null;
    if (!pending) return;
    const last = lastSnappedRef.current;
    if (last && last.idx === pending.idx && last.wx === pending.wx && last.wy === pending.wy) return;
    lastSnappedRef.current = pending;
    onPointMoveRef.current?.(pending.idx, pending.wx, pending.wy);
  };

  return (
    <canvas
      ref={canvasRef}
      style={{ width: "100%", height: "100%", display: "block", cursor: "crosshair", touchAction: "none" }}
      onPointerDown={(e) => {
        dragRectRef.current = e.currentTarget.getBoundingClientRect();
        const idx = hitTest(...getPos(e, true));
        dragIdx.current = idx;
        lastSnappedRef.current = idx >= 0 && points[idx] ? { idx, wx: snap(points[idx].x), wy: snap(points[idx].y) } : null;
        pendingMoveRef.current = null;
        if (idx >= 0) {
          e.currentTarget.setPointerCapture(e.pointerId);
          e.preventDefault();
        } else {
          dragRectRef.current = null;
        }
      }}
      onPointerMove={(e) => {
        if (dragIdx.current < 0 || !onPointMoveRef.current) return;
        const [cx, cy] = getPos(e, true);
        const [wx, wy] = c2w(cx, cy);
        const sx = snap(wx);
        const sy = snap(wy);
        const last = lastSnappedRef.current;
        if (last && last.idx === dragIdx.current && last.wx === sx && last.wy === sy) {
          e.preventDefault();
          return;
        }
        pendingMoveRef.current = { idx: dragIdx.current, wx: sx, wy: sy };
        if (!dragRafRef.current) {
          dragRafRef.current = requestAnimationFrame(() => {
            dragRafRef.current = 0;
            const pending = pendingMoveRef.current;
            pendingMoveRef.current = null;
            if (!pending) return;
            const prev = lastSnappedRef.current;
            if (prev && prev.idx === pending.idx && prev.wx === pending.wx && prev.wy === pending.wy) return;
            lastSnappedRef.current = pending;
            onPointMoveRef.current?.(pending.idx, pending.wx, pending.wy);
          });
        }
        e.preventDefault();
      }}
      onPointerUp={(e) => {
        if (e.currentTarget.hasPointerCapture(e.pointerId)) e.currentTarget.releasePointerCapture(e.pointerId);
        dragRectRef.current = null;
        if (dragIdx.current >= 0) {
          flushPendingMove();
          dragIdx.current = -1;
          lastSnappedRef.current = null;
          computeTransform();
          draw();
        }
      }}
      onPointerCancel={() => {
        if (dragRafRef.current) {
          cancelAnimationFrame(dragRafRef.current);
          dragRafRef.current = 0;
        }
        pendingMoveRef.current = null;
        lastSnappedRef.current = null;
        dragRectRef.current = null;
        dragIdx.current = -1;
      }}
      onPointerLeave={(e) => {
        if (!e.currentTarget.hasPointerCapture(e.pointerId)) {
          flushPendingMove();
          dragIdx.current = -1;
          lastSnappedRef.current = null;
          dragRectRef.current = null;
        }
      }}
    />
  );
});

export default memo(BaseCanvas2D);
