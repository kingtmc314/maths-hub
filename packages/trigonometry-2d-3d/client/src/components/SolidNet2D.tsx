/**
 * SolidNet2D — 2D net (unfolded surface) of a prism or pyramid
 *
 * Algorithm:
 * 1. Start with the base face, placed flat in 2D
 * 2. For each lateral face sharing an edge with an already-placed face,
 *    unfold it by rotating around the shared edge
 * 3. For prism: also unfold the top face
 *
 * Each face is drawn in its own colour with vertex labels.
 */
import { memo, useEffect, useRef } from "react";
import type { Face3D } from "@/lib/geometry";
import { getFaceColor } from "@/lib/geometry";

interface SolidNet2DProps {
  faces: Face3D[];
  width?: number;
  height?: number;
}

interface Vec2 { x: number; y: number; }

function add2(a: Vec2, b: Vec2): Vec2 { return { x: a.x + b.x, y: a.y + b.y }; }
function sub2(a: Vec2, b: Vec2): Vec2 { return { x: a.x - b.x, y: a.y - b.y }; }
function len2(v: Vec2): number { return Math.sqrt(v.x * v.x + v.y * v.y); }
function norm2(v: Vec2): Vec2 { const l = len2(v); return l < 1e-12 ? { x: 1, y: 0 } : { x: v.x / l, y: v.y / l }; }
function perp2(v: Vec2): Vec2 { return { x: -v.y, y: v.x }; }
function dot2(a: Vec2, b: Vec2): number { return a.x * b.x + a.y * b.y; }

function dist3(a: { x: number; y: number; z: number }, b: { x: number; y: number; z: number }): number {
  return Math.sqrt((a.x - b.x) ** 2 + (a.y - b.y) ** 2 + (a.z - b.z) ** 2);
}

function approxEq3(
  a: { x: number; y: number; z: number },
  b: { x: number; y: number; z: number },
  eps = 1e-6
): boolean {
  return Math.abs(a.x - b.x) < eps && Math.abs(a.y - b.y) < eps && Math.abs(a.z - b.z) < eps;
}

/** Find shared 3D vertices between two faces */
function sharedVerts3D(
  fA: Face3D,
  fB: Face3D
): { ai: number; bi: number }[] {
  const pairs: { ai: number; bi: number }[] = [];
  fA.vertices.forEach((va, ai) => {
    fB.vertices.forEach((vb, bi) => {
      if (approxEq3(va, vb)) pairs.push({ ai, bi });
    });
  });
  return pairs;
}

/**
 * Project a 3D face into 2D, given that the shared edge maps to a known 2D segment.
 * The face is "unfolded" to the opposite side of the shared edge from the reference direction.
 */
function unfoldFace(
  face3D: { x: number; y: number; z: number }[],
  sharedIdx3D: [number, number], // indices in face3D of the shared vertices
  sharedIdx2D: [Vec2, Vec2],     // 2D positions of those shared vertices
  flipDir: Vec2                  // direction away from already-placed face
): Vec2[] {
  const sv0_3d = face3D[sharedIdx3D[0]];
  const sv1_3d = face3D[sharedIdx3D[1]];

  // 3D edge vector
  const e3d = {
    x: sv1_3d.x - sv0_3d.x,
    y: sv1_3d.y - sv0_3d.y,
    z: sv1_3d.z - sv0_3d.z,
  };
  const e3dLen = Math.sqrt(e3d.x ** 2 + e3d.y ** 2 + e3d.z ** 2);
  const e3dN = { x: e3d.x / e3dLen, y: e3d.y / e3dLen, z: e3d.z / e3dLen };

  // Find a non-edge vertex to define the face plane's "up" direction
  let offIdx = -1;
  for (let i = 0; i < face3D.length; i++) {
    if (i !== sharedIdx3D[0] && i !== sharedIdx3D[1]) {
      offIdx = i;
      break;
    }
  }
  if (offIdx < 0) offIdx = 0;

  const offV = face3D[offIdx];
  const d3 = {
    x: offV.x - sv0_3d.x,
    y: offV.y - sv0_3d.y,
    z: offV.z - sv0_3d.z,
  };
  const proj = d3.x * e3dN.x + d3.y * e3dN.y + d3.z * e3dN.z;
  const perp3 = {
    x: d3.x - proj * e3dN.x,
    y: d3.y - proj * e3dN.y,
    z: d3.z - proj * e3dN.z,
  };
  const perp3Len = Math.sqrt(perp3.x ** 2 + perp3.y ** 2 + perp3.z ** 2);
  const perp3N = perp3Len > 1e-12
    ? { x: perp3.x / perp3Len, y: perp3.y / perp3Len, z: perp3.z / perp3Len }
    : { x: 0, y: 0, z: 1 };

  // 2D coordinate system: e2d_x along shared edge, e2d_y = flipDir (away from parent face)
  const e2d_x = norm2(sub2(sharedIdx2D[1], sharedIdx2D[0]));
  const e2d_y = norm2(flipDir);

  // Project all 3D vertices
  return face3D.map((v) => {
    const dv = {
      x: v.x - sv0_3d.x,
      y: v.y - sv0_3d.y,
      z: v.z - sv0_3d.z,
    };
    const u = dv.x * e3dN.x + dv.y * e3dN.y + dv.z * e3dN.z; // along edge
    const w = dv.x * perp3N.x + dv.y * perp3N.y + dv.z * perp3N.z; // perp to edge in face
    return {
      x: sharedIdx2D[0].x + u * e2d_x.x + w * e2d_y.x,
      y: sharedIdx2D[0].y + u * e2d_x.y + w * e2d_y.y,
    };
  });
}

function SolidNet2D({ faces, width = 600, height = 400 }: SolidNet2DProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || faces.length === 0) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const W = canvas.width;
    const H = canvas.height;
    ctx.clearRect(0, 0, W, H);
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, W, H);

    // ── Step 1: Place the base face (index 0) flat in 2D ──────────────────
    const base = faces[0];
    const n = base.vertices.length;

    // Lay out base face: place first edge horizontally, then use actual edge lengths
    const base2D: Vec2[] = [];
    {
      // Place v0 at origin, v1 along x-axis
      const v0 = base.vertices[0];
      const v1 = base.vertices[1];
      const e01 = dist3(v0, v1);
      base2D.push({ x: 0, y: 0 });
      base2D.push({ x: e01, y: 0 });

      // Place remaining vertices using actual distances
      for (let i = 2; i < n; i++) {
        const vi = base.vertices[i];
        // Use distances from v0 and v(i-1)
        const d0i = dist3(v0, vi);
        const d_prev_i = dist3(base.vertices[i - 1], vi);
        const prev2D = base2D[i - 1];
        const ref2D = base2D[0];

        // Trilaterate: find point at distance d0i from ref2D and d_prev_i from prev2D
        const dx = prev2D.x - ref2D.x;
        const dy = prev2D.y - ref2D.y;
        const d = Math.sqrt(dx * dx + dy * dy);
        if (d < 1e-9) {
          base2D.push({ x: ref2D.x + d0i, y: ref2D.y });
          continue;
        }
        const a = (d0i * d0i - d_prev_i * d_prev_i + d * d) / (2 * d);
        const h2 = Math.max(0, d0i * d0i - a * a);
        const h = Math.sqrt(h2);
        const mx = ref2D.x + (a * dx) / d;
        const my = ref2D.y + (a * dy) / d;
        // Choose the point on the "correct" side (positive y for convex polygon)
        base2D.push({ x: mx + (h * dy) / d, y: my - (h * dx) / d });
      }
    }

    // ── Step 2: BFS unfold lateral faces ─────────────────────────────────
    const placed = new Map<number, Vec2[]>(); // face index → 2D vertices
    placed.set(0, base2D);

    const queue: number[] = [0];
    const visited = new Set<number>([0]);

    while (queue.length > 0) {
      const parentIdx = queue.shift()!;
      const parentFace = faces[parentIdx];
      const parent2D = placed.get(parentIdx)!;

      for (let fi = 0; fi < faces.length; fi++) {
        if (visited.has(fi)) continue;
        const childFace = faces[fi];

        const pairs = sharedVerts3D(parentFace, childFace);
        if (pairs.length < 2) continue;

        // Use first two shared vertices
        const p0 = pairs[0];
        const p1 = pairs[1];

        const sv2D_0 = parent2D[p0.ai];
        const sv2D_1 = parent2D[p1.ai];

        // Compute centroid of parent face in 2D
        const parentCent2D: Vec2 = {
          x: parent2D.reduce((s, p) => s + p.x, 0) / parent2D.length,
          y: parent2D.reduce((s, p) => s + p.y, 0) / parent2D.length,
        };

        // flipDir: perpendicular to shared edge, pointing AWAY from parent centroid
        const edgeDir2D = norm2(sub2(sv2D_1, sv2D_0));
        const perp = perp2(edgeDir2D);
        const toParent: Vec2 = {
          x: parentCent2D.x - (sv2D_0.x + sv2D_1.x) / 2,
          y: parentCent2D.y - (sv2D_0.y + sv2D_1.y) / 2,
        };
        const flipDir: Vec2 = dot2(perp, toParent) > 0
          ? { x: -perp.x, y: -perp.y }
          : perp;

        const child2D = unfoldFace(
          childFace.vertices,
          [p0.bi, p1.bi],
          [sv2D_0, sv2D_1],
          flipDir
        );

        placed.set(fi, child2D);
        visited.add(fi);
        queue.push(fi);
      }
    }

    // ── Step 3: Compute bounding box and apply transform ──────────────────
    const allPts: Vec2[] = [];
    placed.forEach((verts) => allPts.push(...verts));
    if (allPts.length === 0) return;

    const margin = 36;
    const minX = Math.min(...allPts.map((p) => p.x));
    const maxX = Math.max(...allPts.map((p) => p.x));
    const minY = Math.min(...allPts.map((p) => p.y));
    const maxY = Math.max(...allPts.map((p) => p.y));
    const bw = maxX - minX || 1;
    const bh = maxY - minY || 1;
    const fitScale = Math.min((W - margin * 2) / bw, (H - margin * 2) / bh);
    const ox = (W - bw * fitScale) / 2 - minX * fitScale;
    const oy = (H - bh * fitScale) / 2 - minY * fitScale;

    const tx = (p: Vec2): Vec2 => ({ x: p.x * fitScale + ox, y: p.y * fitScale + oy });

    // ── Step 4: Draw each face (gmath style) ─────────────────────────────
    placed.forEach((verts2D, fi) => {
      const color = getFaceColor(fi);
      const pts = verts2D.map(tx);
      if (pts.length < 3) return;

      // Fill — stronger opacity for clarity
      ctx.beginPath();
      pts.forEach((p, i) => (i === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y)));
      ctx.closePath();
      ctx.fillStyle = color + "55";
      ctx.fill();

      // Stroke — thick black outline like gmath
      ctx.beginPath();
      pts.forEach((p, i) => (i === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y)));
      ctx.closePath();
      ctx.strokeStyle = "#1a1a1a";
      ctx.lineWidth = 2.2;
      ctx.stroke();

      // Face name at centroid
      const cx = pts.reduce((s, p) => s + p.x, 0) / pts.length;
      const cy = pts.reduce((s, p) => s + p.y, 0) / pts.length;
      // White halo then colored text
      ctx.font = "bold 13px 'Space Grotesk', sans-serif";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.strokeStyle = "rgba(255,255,255,0.9)";
      ctx.lineWidth = 4;
      ctx.strokeText(faces[fi].name, cx, cy);
      ctx.fillStyle = color;
      ctx.fillText(faces[fi].name, cx, cy);

      // Vertex labels — black with white halo, outside vertices
      const face = faces[fi];
      face.vertexLabels.forEach((lbl, i) => {
        if (i >= pts.length) return;
        const p = pts[i];
        const dir = norm2({ x: p.x - cx, y: p.y - cy });
        const lx = p.x + dir.x * 14;
        const ly = p.y + dir.y * 14;
        ctx.font = "bold 12px 'Space Grotesk', sans-serif";
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.strokeStyle = "rgba(255,255,255,0.95)";
        ctx.lineWidth = 4;
        ctx.strokeText(lbl, lx, ly);
        ctx.fillStyle = "#111111";
        ctx.fillText(lbl, lx, ly);
        // Small black dot at vertex
        ctx.beginPath();
        ctx.arc(p.x, p.y, 2.5, 0, Math.PI * 2);
        ctx.fillStyle = "#111111";
        ctx.fill();
      });
    });

    // ── Step 5: Draw fold lines (shared edges) in dashed dark amber ───────
    for (let i = 0; i < faces.length; i++) {
      for (let j = i + 1; j < faces.length; j++) {
        if (!placed.has(i) || !placed.has(j)) continue;
        const pairs = sharedVerts3D(faces[i], faces[j]);
        if (pairs.length < 2) continue;
        const v2D_i = placed.get(i)!;
        const p0 = tx(v2D_i[pairs[0].ai]);
        const p1 = tx(v2D_i[pairs[1].ai]);
        ctx.beginPath();
        ctx.moveTo(p0.x, p0.y);
        ctx.lineTo(p1.x, p1.y);
        ctx.setLineDash([7, 4]);
        ctx.strokeStyle = "#b45309";
        ctx.lineWidth = 2.2;
        ctx.stroke();
        ctx.setLineDash([]);
      }
    }

  }, [faces]);

  return (
    <canvas
      ref={canvasRef}
      width={width}
      height={height}
      style={{ width: "100%", height: "auto", display: "block", borderRadius: 8, border: "1px solid #e2e8f0" }}
    />
  );
}

export default memo(SolidNet2D);
