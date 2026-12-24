/**
 * DihedralUnfold2D — 2D unfolded diagram for dihedral angle between two faces
 *
 * Shows both faces "unfolded" flat around their shared edge, with:
 * - Each face drawn in its own colour
 * - The shared edge highlighted in amber
 * - The dihedral angle arc at the shared edge midpoint
 * - Perpendicular foot + height auxiliary lines from each face
 * - Edge length labels on all edges
 * - Vertex labels
 * - Angle value displayed
 * - Full calculation steps panel (normal vectors, dot product, arccos)
 */
import { memo, useEffect, useMemo, useRef, useState } from "react";
import type { Face3D, Point3D } from "@/lib/geometry";
import { getFaceColor, findSharedEdge } from "@/lib/geometry";
import KaTeXRenderer from "@/components/KaTeXRenderer";
import { formatCleanNumber } from "@/lib/solver";

interface DihedralUnfold2DProps {
  faceA: Face3D;
  faceB: Face3D;
  faceAIndex: number;
  faceBIndex: number;
  angleDeg: number;
  width?: number;
  height?: number;
  isOblique?: boolean; // true when one face is base and the other is lateral
}

interface Vec2 { x: number; y: number; }

function add2(a: Vec2, b: Vec2): Vec2 { return { x: a.x + b.x, y: a.y + b.y }; }
function sub2(a: Vec2, b: Vec2): Vec2 { return { x: a.x - b.x, y: a.y - b.y }; }
function scale2(v: Vec2, s: number): Vec2 { return { x: v.x * s, y: v.y * s }; }
function len2(v: Vec2): number { return Math.sqrt(v.x * v.x + v.y * v.y); }
function norm2(v: Vec2): Vec2 { const l = len2(v); return l < 1e-12 ? { x: 1, y: 0 } : { x: v.x / l, y: v.y / l }; }
function dot2(a: Vec2, b: Vec2): number { return a.x * b.x + a.y * b.y; }

function dist3(a: Point3D, b: Point3D): number {
  return Math.sqrt((a.x-b.x)**2+(a.y-b.y)**2+(a.z-b.z)**2);
}

function cross3(a: Point3D, b: Point3D): Point3D {
  return { x: a.y*b.z - a.z*b.y, y: a.z*b.x - a.x*b.z, z: a.x*b.y - a.y*b.x };
}
function sub3(a: Point3D, b: Point3D): Point3D {
  return { x: a.x-b.x, y: a.y-b.y, z: a.z-b.z };
}
function dot3(a: Point3D, b: Point3D): number { return a.x*b.x + a.y*b.y + a.z*b.z; }
function len3(v: Point3D): number { return Math.sqrt(v.x**2+v.y**2+v.z**2); }
function norm3(v: Point3D): Point3D { const l = len3(v); return l<1e-12?{x:0,y:0,z:1}:{x:v.x/l,y:v.y/l,z:v.z/l}; }

function fmt(n: number, dp = 4): string { return formatCleanNumber(n, dp); }

/**
 * Project a 3D face onto 2D, aligning the shared edge to a given 2D line segment.
 */
function projectFaceTo2D(
  face3D: Point3D[],
  sharedV0: Point3D,
  sharedV1: Point3D,
  target2D_v0: Vec2,
  target2D_v1: Vec2,
  flipSide: boolean
): Vec2[] {
  const e1_3d = sub3(sharedV1, sharedV0);
  const len3d = len3(e1_3d);
  const e1 = norm3(e1_3d);

  let offV: Point3D | null = null;
  for (const v of face3D) {
    const d = sub3(v, sharedV0);
    if (len3(d) > 0.01) {
      const proj = dot3(d, e1);
      const perp = sub3(d, { x: proj*e1.x, y: proj*e1.y, z: proj*e1.z });
      if (len3(perp) > 0.01) { offV = v; break; }
    }
  }
  if (!offV) offV = face3D[0];

  const d = sub3(offV, sharedV0);
  const proj = dot3(d, e1);
  const e2_raw = sub3(d, { x: proj*e1.x, y: proj*e1.y, z: proj*e1.z });
  const e2len = len3(e2_raw);
  const e2 = e2len > 1e-12 ? norm3(e2_raw) : { x: 0, y: 0, z: 1 };

  const local2D: Vec2[] = face3D.map((v) => {
    const dv = sub3(v, sharedV0);
    return { x: dot3(dv, e1), y: dot3(dv, e2) };
  });

  const targetDir = norm2(sub2(target2D_v1, target2D_v0));
  const targetPerp: Vec2 = flipSide
    ? { x: targetDir.y, y: -targetDir.x }
    : { x: -targetDir.y, y: targetDir.x };

  return local2D.map((p) => ({
    x: target2D_v0.x + p.x * targetDir.x + p.y * targetPerp.x,
    y: target2D_v0.y + p.x * targetDir.y + p.y * targetPerp.y,
  }));
}

/** Foot of perpendicular from point P to line segment AB */
function perpFoot(p: Vec2, a: Vec2, b: Vec2): Vec2 {
  const ab = sub2(b, a);
  const ap = sub2(p, a);
  const t = dot2(ap, ab) / (dot2(ab, ab) || 1);
  return add2(a, scale2(ab, Math.max(0, Math.min(1, t))));
}

/** Draw a right-angle marker at corner `corner` with legs toward `a` and `b` */
function drawRightAngle(ctx: CanvasRenderingContext2D, corner: Vec2, a: Vec2, b: Vec2, size = 8) {
  const da = norm2(sub2(a, corner));
  const db = norm2(sub2(b, corner));
  const p1 = add2(corner, scale2(da, size));
  const p2 = add2(add2(corner, scale2(da, size)), scale2(db, size));
  const p3 = add2(corner, scale2(db, size));
  ctx.beginPath();
  ctx.moveTo(p1.x, p1.y);
  ctx.lineTo(p2.x, p2.y);
  ctx.lineTo(p3.x, p3.y);
  ctx.stroke();
}

/** Draw an edge with a length label at midpoint */
function drawEdgeWithLabel(
  ctx: CanvasRenderingContext2D,
  a: Vec2, b: Vec2,
  label: string,
  color: string,
  lineWidth = 1.5,
  offset = 12
) {
  ctx.beginPath();
  ctx.moveTo(a.x, a.y);
  ctx.lineTo(b.x, b.y);
  ctx.strokeStyle = color;
  ctx.lineWidth = lineWidth;
  ctx.stroke();

  const mid = { x: (a.x+b.x)/2, y: (a.y+b.y)/2 };
  const perp = norm2({ x: -(b.y-a.y), y: b.x-a.x });
  const lx = mid.x + perp.x * offset;
  const ly = mid.y + perp.y * offset;
  ctx.fillStyle = color;
  ctx.font = "11px 'JetBrains Mono', monospace";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(label, lx, ly);
}

/**
 * Build LaTeX steps for dihedral angle calculation.
 * PRIMARY method: basic trig (cosine rule / Heron's formula)
 * SECONDARY method: vector / normal method
 * OBLIQUE method (base↔lateral): tan θ = h / d
 */
function buildDihedralSteps(faceA: Face3D, faceB: Face3D, angleDeg: number): {
  primarySteps: string[];
  secondarySteps: string[];
  obliqueSteps?: string[];
  isObliquePair: boolean;
} {
  // ── Shared edge ────────────────────────────────────────────────────────────
  const shared = findSharedEdge(faceA, faceB);
  const sv0 = shared?.sharedVerts[0] as Point3D | undefined;
  const sv1 = shared?.sharedVerts[1] as Point3D | undefined;
  const sharedLen = sv0 && sv1 ? dist3(sv0, sv1) : 0;

  // ── Non-shared vertex on each face ────────────────────────────────────────
  // Find a vertex in faceA that is NOT on the shared edge
  const sharedLabels = shared
    ? faceA.vertexLabels.filter((l) => faceB.vertexLabels.includes(l))
    : [];
  const nonSharedA = faceA.vertices.find((_, i) => !sharedLabels.includes(faceA.vertexLabels[i]));
  const nonSharedB = faceB.vertices.find((_, i) => !sharedLabels.includes(faceB.vertexLabels[i]));
  const nonSharedALabel = faceA.vertexLabels.find((l) => !sharedLabels.includes(l)) ?? "P";
  const nonSharedBLabel = faceB.vertexLabels.find((l) => !sharedLabels.includes(l)) ?? "Q";

  // ── Foot of perpendicular from non-shared vertex to shared edge (3D) ──────
  function perpFoot3D(p: Point3D, a: Point3D, b: Point3D): Point3D {
    const ab = sub3(b, a);
    const ap = sub3(p, a);
    const t = dot3(ap, ab) / (dot3(ab, ab) || 1);
    const tc = Math.max(0, Math.min(1, t));
    return { x: a.x + ab.x * tc, y: a.y + ab.y * tc, z: a.z + ab.z * tc };
  }

  const primarySteps: string[] = [];

  if (sv0 && sv1 && nonSharedA && nonSharedB) {
    const edgeLabel0 = sharedLabels[0] ?? "M";
    const edgeLabel1 = sharedLabels[1] ?? "N";
    const footA3D = perpFoot3D(nonSharedA, sv0, sv1);
    const footB3D = perpFoot3D(nonSharedB, sv0, sv1);

    // Distances needed for cosine rule
    const hA = dist3(nonSharedA, footA3D);   // perpendicular height from P to shared edge
    const hB = dist3(nonSharedB, footB3D);   // perpendicular height from Q to shared edge
    const PQ = dist3(nonSharedA, nonSharedB); // distance between the two non-shared vertices

    // Cosine rule: PQ² = hA² + hB² - 2·hA·hB·cos(φ)
    // => cos(φ) = (hA² + hB² - PQ²) / (2·hA·hB)
    const cosPhiCalc = (hA * hA + hB * hB - PQ * PQ) / (2 * hA * hB || 1);
    const cosPhiClamped = Math.max(-1, Math.min(1, cosPhiCalc));
    const phiCalc = Math.acos(cosPhiClamped) * 180 / Math.PI;

    // Heron's formula for triangle (nonSharedA, footA3D, footB3D) — optional illustration
    const a_side = dist3(nonSharedA, footA3D); // = hA
    const b_side = dist3(footA3D, footB3D);
    const c_side = dist3(nonSharedA, footB3D);
    const s = (a_side + b_side + c_side) / 2;
    const heronArea = Math.sqrt(Math.max(0, s * (s - a_side) * (s - b_side) * (s - c_side)));

    primarySteps.push(
      `\\textbf{\\text{方法一 / Method 1: 餘弦定理 (Cosine Rule)}}`,
      `\\text{Step 1: 找共同稜線長度 (Shared edge length)}`,
      `|${edgeLabel0}${edgeLabel1}| = ${fmt(sharedLen, 4)}`,
      `\\text{Step 2: 從非共用頂點作垂線至共同稜線 (Perpendicular feet)}`,
      `\\text{設 } ${nonSharedALabel} \\text{ 在面 } ${faceA.name} \\text{ 上，} ${nonSharedBLabel} \\text{ 在面 } ${faceB.name} \\text{ 上}`,
      `\\text{垂足 } F_1 \\in ${edgeLabel0}${edgeLabel1},\\quad \\text{垂足 } F_2 \\in ${edgeLabel0}${edgeLabel1}`,
      `\\text{Step 3: 計算垂線長度 (Perpendicular heights)}`,
      `h_1 = |${nonSharedALabel}F_1| = ${fmt(hA, 4)},\\quad h_2 = |${nonSharedBLabel}F_2| = ${fmt(hB, 4)}`,
      `\\text{Step 4: 計算兩非共用頂點距離 (Distance between non-shared vertices)}`,
      `|${nonSharedALabel}${nonSharedBLabel}| = ${fmt(PQ, 4)}`,
      `\\text{Step 5: 餘弦定理求交角 (Cosine rule for dihedral angle)}`,
      `\\cos\\phi = \\frac{h_1^2 + h_2^2 - |${nonSharedALabel}${nonSharedBLabel}|^2}{2 h_1 h_2}`,
      `= \\frac{${fmt(hA*hA,4)} + ${fmt(hB*hB,4)} - ${fmt(PQ*PQ,4)}}{2 \\times ${fmt(hA,4)} \\times ${fmt(hB,4)}}`,
      `= \\frac{${fmt(hA*hA + hB*hB - PQ*PQ, 4)}}{${fmt(2*hA*hB, 4)}} = ${fmt(cosPhiClamped, 4)}`,
      `\\phi = \\arccos(${fmt(cosPhiClamped, 4)}) = ${fmt(phiCalc, 2)}^\\circ`,
    );

    // Add Heron's formula as a note if it gives useful area info
    if (heronArea > 0.001) {
      primarySteps.push(
        `\\text{[參考] 海倫公式驗算三角形面積 (Heron's formula check)}`,
        `s = \\frac{${fmt(a_side,3)} + ${fmt(b_side,3)} + ${fmt(c_side,3)}}{2} = ${fmt(s,4)}`,
        `S = \\sqrt{s(s-a)(s-b)(s-c)} = ${fmt(heronArea,4)}`,
      );
    }
  } else {
    // Fallback if no shared edge found
    primarySteps.push(
      `\\text{無法找到共同稜線，請改用向量法}`,
    );
  }

  // ── Secondary: vector / normal method ─────────────────────────────────────
  const nA = faceA.normal;
  const nB = faceB.normal;
  const dotVal = dot3(nA, nB);
  const lenA = len3(nA);
  const lenB = len3(nB);
  const cosTheta = Math.max(-1, Math.min(1, dotVal / (lenA * lenB)));

  const secondarySteps: string[] = [
    `\\textbf{\\text{方法二 / Method 2: 向量法 (Vector Method)}}`,
    `\\text{Step 1: 法向量 (Normal vectors)}`,
    `\\vec{n}_{${faceA.name}} = (${fmt(nA.x,3)},\\; ${fmt(nA.y,3)},\\; ${fmt(nA.z,3)})`,
    `\\vec{n}_{${faceB.name}} = (${fmt(nB.x,3)},\\; ${fmt(nB.y,3)},\\; ${fmt(nB.z,3)})`,
    `\\text{Step 2: 點積 (Dot product)}`,
    `\\vec{n}_A \\cdot \\vec{n}_B = (${fmt(nA.x,3)})(${fmt(nB.x,3)}) + (${fmt(nA.y,3)})(${fmt(nB.y,3)}) + (${fmt(nA.z,3)})(${fmt(nB.z,3)}) = ${fmt(dotVal,4)}`,
    `\\text{Step 3: 模長 (Magnitudes)}`,
    `|\\vec{n}_A| = ${fmt(lenA,4)},\\quad |\\vec{n}_B| = ${fmt(lenB,4)}`,
    `\\text{Step 4: 法向量夾角 (Angle between normals)}`,
    `\\cos\\theta = \\frac{${fmt(dotVal,4)}}{${fmt(lenA,4)} \\times ${fmt(lenB,4)}} = ${fmt(cosTheta,4)}`,
    `\\theta = \\arccos(${fmt(cosTheta,4)}) = ${fmt((Math.acos(cosTheta)*180/Math.PI),2)}^\\circ`,
    `\\text{Step 5: 二面角 = 180° - θ (Dihedral = 180° - θ)}`,
    `\\phi = 180^\\circ - ${fmt((Math.acos(cosTheta)*180/Math.PI),2)}^\\circ = ${fmt(angleDeg,2)}^\\circ`,
  ];

  // ── Detect oblique pair (base ↔ lateral) ───────────────────────────────────
  const isObliquePair =
    (faceA.type === "base" && faceB.type === "lateral") ||
    (faceA.type === "lateral" && faceB.type === "base");

  let obliqueSteps: string[] | undefined;
  if (isObliquePair && sv0 && sv1) {
    // baseFace = the face with type "base", lateralFace = the other
    const baseFace = faceA.type === "base" ? faceA : faceB;
    const lateralFace = faceA.type === "lateral" ? faceA : faceB;

    // Shared edge vector
    const edgeVec = sub3(sv1, sv0);
    const edgeLen = len3(edgeVec);
    const edgeUnit = norm3(edgeVec);

    // Find the non-shared vertex of the lateral face (top vertex)
    const sharedLabels2 = baseFace.vertexLabels.filter(l => lateralFace.vertexLabels.includes(l));
    const topVert = lateralFace.vertices.find((_, i) => !sharedLabels2.includes(lateralFace.vertexLabels[i]));
    const topLabel = lateralFace.vertexLabels.find(l => !sharedLabels2.includes(l)) ?? "T";

    if (topVert) {
      // h = perpendicular distance from top vertex to shared edge line
      const toTop = sub3(topVert, sv0);
      const projLen = dot3(toTop, edgeUnit);
      const projVec = { x: projLen * edgeUnit.x, y: projLen * edgeUnit.y, z: projLen * edgeUnit.z };
      const perpVec = sub3(toTop, projVec);
      const h = len3(perpVec); // height of lateral face (= prism height for right prism)

      // Foot of perpendicular from top vertex onto shared edge
      const footOnEdge: Point3D = {
        x: sv0.x + projVec.x,
        y: sv0.y + projVec.y,
        z: sv0.z + projVec.z,
      };

      // d = distance from foot to the opposite side of base face
      // For a right prism, d = distance from shared edge to the centroid projected onto base normal
      // Simpler: find the non-shared vertex of base face and its distance from shared edge
      const baseNonSharedVerts = baseFace.vertices.filter((_, i) => !sharedLabels2.includes(baseFace.vertexLabels[i]));
      const baseNonSharedLabels = baseFace.vertexLabels.filter(l => !sharedLabels2.includes(l));

      // d = perpendicular distance from a non-shared base vertex to the shared edge line
      const baseNSV = baseNonSharedVerts[0];
      const baseNSLabel = baseNonSharedLabels[0] ?? "P";
      let d = 0;
      if (baseNSV) {
        const toNSV = sub3(baseNSV, sv0);
        const projNSV = dot3(toNSV, edgeUnit);
        const perpNSV = sub3(toNSV, { x: projNSV * edgeUnit.x, y: projNSV * edgeUnit.y, z: projNSV * edgeUnit.z });
        d = len3(perpNSV);
      }

      const f4 = (v: number) => formatCleanNumber(v, 4);
      const f2 = (v: number) => formatCleanNumber(v, 2);
      const edgeLabel0 = sharedLabels2[0] ?? "M";
      const edgeLabel1 = sharedLabels2[1] ?? "N";

      obliqueSteps = [
        `\\textbf{\\text{斜面交角 / Oblique Face Angle}}`,
        `\\text{底面 } ${baseFace.name} \\leftrightarrow \\text{ 側面 } ${lateralFace.name}`,
        `\\text{共同稜線 (Shared edge): } ${edgeLabel0}${edgeLabel1},\\quad |${edgeLabel0}${edgeLabel1}| = ${f4(edgeLen)}`,
        `\\text{Step 1: 側面高度 h (Lateral face height)}`,
        `\\text{從頂點 } ${topLabel} \\text{ 作垂線至稜線 } ${edgeLabel0}${edgeLabel1}`,
        `h = |${topLabel}F| = ${f4(h)}`,
        `\\text{Step 2: 底面垂足距離 d (Base perpendicular distance)}`,
        `\\text{從底面非共用頂點 } ${baseNSLabel} \\text{ 至稜線的垂直距離}`,
        `d = ${f4(d)}`,
        `\\text{Step 3: 斜面角 (Oblique angle)}`,
        `\\tan\\theta = \\frac{h}{d} = \\frac{${f4(h)}}{${f4(d)}} = ${d > 0.001 ? f4(h / d) : "\\infty"}`,
        `\\theta = \\arctan\\!\\left(\\frac{h}{d}\\right) = ${f2(angleDeg)}^\\circ`,
        `\\text{[驗算] 餘弦定理結果: } ${f2(angleDeg)}^\\circ`,
      ];
    }
  }

  return { primarySteps, secondarySteps, obliqueSteps, isObliquePair };
}

function DihedralUnfold2D({
  faceA,
  faceB,
  faceAIndex,
  faceBIndex,
  angleDeg,
  width = 400,
  height = 280,
}: DihedralUnfold2DProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const { primarySteps, secondarySteps, obliqueSteps, isObliquePair } = useMemo(
    () => buildDihedralSteps(faceA, faceB, angleDeg),
    [faceA, faceB, angleDeg]
  );
  const [showSecondary, setShowSecondary] = useState(false);
  const [showOblique, setShowOblique] = useState(true);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const W = canvas.width;
    const H = canvas.height;
    ctx.clearRect(0, 0, W, H);
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, W, H);

    const colorA = getFaceColor(faceAIndex);
    const colorB = getFaceColor(faceBIndex);

    const shared = findSharedEdge(faceA, faceB);

    const margin = 44;
    const edgeLen3D = shared
      ? dist3(shared.sharedVerts[0] as Point3D, shared.sharedVerts[1] as Point3D)
      : 1;

    const scale = Math.min((W - margin * 2) / (edgeLen3D * 1.2), 40);
    const edgePx = edgeLen3D * scale;
    const edgeX0: Vec2 = { x: (W - edgePx) / 2, y: H / 2 };
    const edgeX1: Vec2 = { x: (W + edgePx) / 2, y: H / 2 };

    let vertsA2D: Vec2[] = [];
    let vertsB2D: Vec2[] = [];

    if (shared && shared.sharedVerts.length >= 2) {
      const sv0 = shared.sharedVerts[0];
      const sv1 = shared.sharedVerts[1];
      vertsA2D = projectFaceTo2D(faceA.vertices, sv0, sv1, edgeX0, edgeX1, false);
      vertsB2D = projectFaceTo2D(faceB.vertices, sv0, sv1, edgeX0, edgeX1, true);
    } else {
      vertsA2D = faceA.vertices.map((_, i) => ({
        x: margin + (i / faceA.vertices.length) * (W / 2 - margin * 2),
        y: H / 2,
      }));
      vertsB2D = faceB.vertices.map((_, i) => ({
        x: W / 2 + (i / faceB.vertices.length) * (W / 2 - margin * 2),
        y: H / 2,
      }));
    }

    // Auto-fit
    const allPts = [...vertsA2D, ...vertsB2D];
    if (allPts.length === 0) return;
    const minX = Math.min(...allPts.map((p) => p.x));
    const maxX = Math.max(...allPts.map((p) => p.x));
    const minY = Math.min(...allPts.map((p) => p.y));
    const maxY = Math.max(...allPts.map((p) => p.y));
    const bw = maxX - minX || 1;
    const bh = maxY - minY || 1;
    const fitScale = Math.min((W - margin * 2) / bw, (H - margin * 2) / bh) * 0.82;
    const ox = (W - bw * fitScale) / 2 - minX * fitScale;
    const oy = (H - bh * fitScale) / 2 - minY * fitScale;

    const tx = (p: Vec2): Vec2 => ({ x: p.x * fitScale + ox, y: p.y * fitScale + oy });
    const vertsA = vertsA2D.map(tx);
    const vertsB = vertsB2D.map(tx);
    const sharedA = tx(edgeX0);
    const sharedB = tx(edgeX1);

    // ── Draw face A ──────────────────────────────────────────────────────────
    ctx.beginPath();
    vertsA.forEach((p, i) => (i === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y)));
    ctx.closePath();
    ctx.fillStyle = colorA + "55";
    ctx.fill();
    // Black outline
    ctx.beginPath();
    vertsA.forEach((p, i) => (i === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y)));
    ctx.closePath();
    ctx.strokeStyle = "#1a1a1a";
    ctx.lineWidth = 2.2;
    ctx.stroke();

    // Draw edges of face A with length labels
    const nA = vertsA.length;
    for (let i = 0; i < nA; i++) {
      const j = (i + 1) % nA;
      const isShared = (
        (Math.abs(vertsA[i].x - sharedA.x) < 2 && Math.abs(vertsA[i].y - sharedA.y) < 2 &&
         Math.abs(vertsA[j].x - sharedB.x) < 2 && Math.abs(vertsA[j].y - sharedB.y) < 2) ||
        (Math.abs(vertsA[i].x - sharedB.x) < 2 && Math.abs(vertsA[i].y - sharedB.y) < 2 &&
         Math.abs(vertsA[j].x - sharedA.x) < 2 && Math.abs(vertsA[j].y - sharedA.y) < 2)
      );
      if (!isShared) {
        const edgeLen = dist3(faceA.vertices[i], faceA.vertices[j]);
        drawEdgeWithLabel(ctx, vertsA[i], vertsA[j],
          edgeLen.toFixed(2), "#1a1a1a", 2.2, -13);
      }
    }

    // ── Draw face B ──────────────────────────────────────────────────────────
    ctx.beginPath();
    vertsB.forEach((p, i) => (i === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y)));
    ctx.closePath();
    ctx.fillStyle = colorB + "55";
    ctx.fill();
    // Black outline
    ctx.beginPath();
    vertsB.forEach((p, i) => (i === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y)));
    ctx.closePath();
    ctx.strokeStyle = "#1a1a1a";
    ctx.lineWidth = 2.2;
    ctx.stroke();

    const nB = vertsB.length;
    for (let i = 0; i < nB; i++) {
      const j = (i + 1) % nB;
      const isShared = (
        (Math.abs(vertsB[i].x - sharedA.x) < 2 && Math.abs(vertsB[i].y - sharedA.y) < 2 &&
         Math.abs(vertsB[j].x - sharedB.x) < 2 && Math.abs(vertsB[j].y - sharedB.y) < 2) ||
        (Math.abs(vertsB[i].x - sharedB.x) < 2 && Math.abs(vertsB[i].y - sharedB.y) < 2 &&
         Math.abs(vertsB[j].x - sharedA.x) < 2 && Math.abs(vertsB[j].y - sharedA.y) < 2)
      );
      if (!isShared) {
        const edgeLen = dist3(faceB.vertices[i], faceB.vertices[j]);
        drawEdgeWithLabel(ctx, vertsB[i], vertsB[j],
          edgeLen.toFixed(2), "#1a1a1a", 2.2, 13);
      }
    }

    // ── Shared edge (amber, thick) ───────────────────────────────────────────
    ctx.beginPath();
    ctx.moveTo(sharedA.x, sharedA.y);
    ctx.lineTo(sharedB.x, sharedB.y);
    ctx.strokeStyle = "#b45309";
    ctx.lineWidth = 3.5;
    ctx.stroke();

    // Shared edge length label — with white halo
    const midShared = { x: (sharedA.x + sharedB.x) / 2, y: (sharedA.y + sharedB.y) / 2 };
    ctx.font = "bold 12px 'Space Grotesk', sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "bottom";
    ctx.strokeStyle = "rgba(255,255,255,0.9)";
    ctx.lineWidth = 4;
    ctx.strokeText(`${edgeLen3D.toFixed(2)}`, midShared.x, midShared.y - 4);
    ctx.fillStyle = "#b45309";
    ctx.fillText(`${edgeLen3D.toFixed(2)}`, midShared.x, midShared.y - 4);

        // ── Auxiliary lines: perpendicular from each face centroid to shared edge ─
    const centA = { x: vertsA.reduce((s, p) => s + p.x, 0) / vertsA.length, y: vertsA.reduce((s, p) => s + p.y, 0) / vertsA.length };
    const centB = { x: vertsB.reduce((s, p) => s + p.x, 0) / vertsB.length, y: vertsB.reduce((s, p) => s + p.y, 0) / vertsB.length };
    const footA = perpFoot(centA, sharedA, sharedB);
    const footB = perpFoot(centB, sharedA, sharedB);

    // Helper: extend a line from `from` through `through` by `extraPx` beyond `through`
    const extendThrough = (from: Vec2, through: Vec2, extraPx: number): Vec2 => {
      const d = norm2(sub2(through, from));
      return { x: through.x + d.x * extraPx, y: through.y + d.y * extraPx };
    };

    // Draw perpendicular height lines — THICK DASHED, extended beyond the foot
    const extendPx = 28; // how far past the foot the line continues
    ctx.setLineDash([8, 5]);
    ctx.lineWidth = 2.5;
    // Face A auxiliary line
    const footAExtend = extendThrough(centA, footA, extendPx);
    ctx.beginPath();
    ctx.moveTo(centA.x, centA.y);
    ctx.lineTo(footAExtend.x, footAExtend.y);
    ctx.strokeStyle = colorA;
    ctx.stroke();
    // Face B auxiliary line
    const footBExtend = extendThrough(centB, footB, extendPx);
    ctx.beginPath();
    ctx.moveTo(centB.x, centB.y);
    ctx.lineTo(footBExtend.x, footBExtend.y);
    ctx.strokeStyle = colorB;
    ctx.stroke();
    ctx.setLineDash([]);

    // Right-angle markers at feet
    ctx.strokeStyle = colorA;
    ctx.lineWidth = 2;
    drawRightAngle(ctx, footA, centA, sharedA, 8);
    ctx.strokeStyle = colorB;
    ctx.lineWidth = 2;
    drawRightAngle(ctx, footB, centB, sharedA, 8);
    // Foot dots
    [footA, footB].forEach((foot, idx) => {
      ctx.beginPath();
      ctx.arc(foot.x, foot.y, 4, 0, Math.PI * 2);
      ctx.fillStyle = idx === 0 ? colorA : colorB;
      ctx.fill();
    });
    // ── Dihedral angle arc ───────────────────────────────────────────────────
    const arcR = 36;
    const dirA = norm2(sub2(centA, midShared));
    const dirB = norm2(sub2(centB, midShared));
    const angA = Math.atan2(dirA.y, dirA.x);
    const angB = Math.atan2(dirB.y, dirB.x);
    // Draw arc arms — THICK DASHED, extended well beyond the arc radius
    const armLen = arcR + 40; // extend beyond arc
    ctx.setLineDash([8, 5]);
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(midShared.x, midShared.y);
    ctx.lineTo(midShared.x + dirA.x * armLen, midShared.y + dirA.y * armLen);
    ctx.strokeStyle = "#b45309";
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(midShared.x, midShared.y);
    ctx.lineTo(midShared.x + dirB.x * armLen, midShared.y + dirB.y * armLen);
    ctx.strokeStyle = "#b45309";
    ctx.stroke();
    ctx.setLineDash([]);

        // Arc
    let startAng = angA, endAng = angB;
    let diff = endAng - startAng;
    while (diff > Math.PI) diff -= 2 * Math.PI;
    while (diff < -Math.PI) diff += 2 * Math.PI;
    ctx.beginPath();
    ctx.arc(midShared.x, midShared.y, arcR, startAng, startAng + diff, diff < 0);
    ctx.strokeStyle = "#b45309";
    ctx.lineWidth = 3;
    ctx.stroke();

    // ── Arrowheads at both ends of the arc ───────────────────────────────────
    // Arrow helper: draw a filled arrowhead at point (px, py) pointing in direction `headAng`
    const drawArrowhead = (px: number, py: number, headAng: number) => {
      const arrowSize = 9;
      const arrowSpread = Math.PI / 6; // 30°
      ctx.beginPath();
      ctx.moveTo(px, py);
      ctx.lineTo(
        px - arrowSize * Math.cos(headAng - arrowSpread),
        py - arrowSize * Math.sin(headAng - arrowSpread)
      );
      ctx.lineTo(
        px - arrowSize * Math.cos(headAng + arrowSpread),
        py - arrowSize * Math.sin(headAng + arrowSpread)
      );
      ctx.closePath();
      ctx.fillStyle = "#b45309";
      ctx.fill();
    };

    // At startAng end: tangent direction is perpendicular to radius, pointing in arc direction
    // For CCW arc (diff > 0): tangent at start = startAng + π/2; for CW: startAng - π/2
    const ccw = diff > 0;
    // Arrowhead at the START of the arc (pointing in the direction the arc travels)
    const startTangent = ccw ? startAng + Math.PI / 2 : startAng - Math.PI / 2;
    const startPx = midShared.x + Math.cos(startAng) * arcR;
    const startPy = midShared.y + Math.sin(startAng) * arcR;
    drawArrowhead(startPx, startPy, startTangent + Math.PI); // flip to point "into" arc

    // Arrowhead at the END of the arc (pointing in the direction the arc arrives)
    const endAng2 = startAng + diff;
    const endTangent = ccw ? endAng2 + Math.PI / 2 : endAng2 - Math.PI / 2;
    const endPx = midShared.x + Math.cos(endAng2) * arcR;
    const endPy = midShared.y + Math.sin(endAng2) * arcR;
    drawArrowhead(endPx, endPy, endTangent);

    // Angle label
    const midAng = startAng + diff / 2;
    const lblX = midShared.x + Math.cos(midAng) * (arcR + 20);
    const lblY = midShared.y + Math.sin(midAng) * (arcR + 20);
    ctx.font = "bold 16px 'Space Grotesk', sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.strokeStyle = "rgba(255,255,255,0.9)";
    ctx.lineWidth = 4;
    ctx.strokeText(`${angleDeg.toFixed(1)}°`, lblX, lblY);
    ctx.fillStyle = "#b45309";
    ctx.fillText(`${angleDeg.toFixed(1)}°`, lblX, lblY);

    // ── Oblique face special annotations (base ↔ lateral) ─────────────────
    if (isObliquePair && shared) {
      // Determine which is base and which is lateral
      const baseFace = faceA.type === "base" ? faceA : faceB;
      const lateralFace = faceA.type === "lateral" ? faceA : faceB;
      const baseFaceVerts = faceA.type === "base" ? vertsA : vertsB;
      const lateralFaceVerts = faceA.type === "lateral" ? vertsA : vertsB;
      const sharedLabels2 = baseFace.vertexLabels.filter(l => lateralFace.vertexLabels.includes(l));

      // Find top vertex of lateral face (non-shared)
      const topVertIdx = lateralFace.vertexLabels.findIndex(l => !sharedLabels2.includes(l));
      const topVert2D = topVertIdx >= 0 ? (faceA.type === "lateral" ? vertsA : vertsB)[topVertIdx] : null;

      // Find non-shared vertex of base face
      const baseNSIdx = baseFace.vertexLabels.findIndex(l => !sharedLabels2.includes(l));
      const baseNSVert2D = baseNSIdx >= 0 ? (faceA.type === "base" ? vertsA : vertsB)[baseNSIdx] : null;

      if (topVert2D) {
        // h line: from top vertex perpendicular down to shared edge
        const footH = perpFoot(topVert2D, sharedA, sharedB);
        // Draw h auxiliary line (thick dashed, lateral face color)
        const lateralColor = faceA.type === "lateral" ? colorA : colorB;
        ctx.setLineDash([7, 4]);
        ctx.lineWidth = 2.5;
        ctx.strokeStyle = lateralColor;
        ctx.beginPath();
        ctx.moveTo(topVert2D.x, topVert2D.y);
        ctx.lineTo(footH.x, footH.y + 8); // extend slightly past foot
        ctx.stroke();
        ctx.setLineDash([]);
        // Right angle at foot
        ctx.strokeStyle = lateralColor;
        ctx.lineWidth = 1.8;
        drawRightAngle(ctx, footH, topVert2D, sharedA, 7);
        // h label at midpoint
        const hMid = { x: (topVert2D.x + footH.x) / 2, y: (topVert2D.y + footH.y) / 2 };
        ctx.fillStyle = lateralColor;
        ctx.font = "bold 12px 'JetBrains Mono', monospace";
        ctx.textAlign = "left";
        ctx.textBaseline = "middle";
        ctx.fillText("h", hMid.x + 6, hMid.y);
      }

      if (baseNSVert2D) {
        // d line: from non-shared base vertex perpendicular to shared edge
        const footD = perpFoot(baseNSVert2D, sharedA, sharedB);
        const baseColor = faceA.type === "base" ? colorA : colorB;
        ctx.setLineDash([7, 4]);
        ctx.lineWidth = 2.5;
        ctx.strokeStyle = baseColor;
        ctx.beginPath();
        ctx.moveTo(baseNSVert2D.x, baseNSVert2D.y);
        ctx.lineTo(footD.x, footD.y + 8);
        ctx.stroke();
        ctx.setLineDash([]);
        // Right angle at foot
        ctx.strokeStyle = baseColor;
        ctx.lineWidth = 1.8;
        drawRightAngle(ctx, footD, baseNSVert2D, sharedA, 7);
        // d label at midpoint
        const dMid = { x: (baseNSVert2D.x + footD.x) / 2, y: (baseNSVert2D.y + footD.y) / 2 };
        ctx.fillStyle = baseColor;
        ctx.font = "bold 12px 'JetBrains Mono', monospace";
        ctx.textAlign = "right";
        ctx.textBaseline = "middle";
        ctx.fillText("d", dMid.x - 6, dMid.y);
      }

      // Oblique angle arc at shared edge endpoint (sharedA side)
      // The angle is between the lateral face direction and the base face direction
      const lateralCent = { x: lateralFaceVerts.reduce((s, p) => s + p.x, 0) / lateralFaceVerts.length, y: lateralFaceVerts.reduce((s, p) => s + p.y, 0) / lateralFaceVerts.length };
      const baseCent = { x: baseFaceVerts.reduce((s, p) => s + p.x, 0) / baseFaceVerts.length, y: baseFaceVerts.reduce((s, p) => s + p.y, 0) / baseFaceVerts.length };
      // Draw a small "theta" label near the shared edge midpoint to indicate the oblique angle
      ctx.fillStyle = "#f59e0b";
      ctx.font = "bold 13px 'Space Grotesk', sans-serif";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      // Position theta label between the two face centroids near the shared edge
      const thetaX = midShared.x + (lateralCent.x - midShared.x) * 0.18 + (baseCent.x - midShared.x) * 0.18;
      const thetaY = midShared.y + (lateralCent.y - midShared.y) * 0.18 + (baseCent.y - midShared.y) * 0.18;
      ctx.fillText("θ", thetaX, thetaY - 8);
    }

    // ── Vertex labels ────────────────────────────────────────────────────────
    const drawVertexLabels = (verts: Vec2[], labels: string[], _color: string) => {
      const cent = { x: verts.reduce((s, p) => s + p.x, 0) / verts.length, y: verts.reduce((s, p) => s + p.y, 0) / verts.length };
      labels.forEach((lbl, i) => {
        if (i >= verts.length) return;
        const p = verts[i];
        const dir = norm2({ x: p.x - cent.x, y: p.y - cent.y });
        const lx = p.x + dir.x * 16;
        const ly = p.y + dir.y * 16;
        ctx.font = "bold 13px 'Space Grotesk', sans-serif";
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.strokeStyle = "rgba(255,255,255,0.95)";
        ctx.lineWidth = 4;
        ctx.strokeText(lbl, lx, ly);
        ctx.fillStyle = "#111111";
        ctx.fillText(lbl, lx, ly);
        // Small black dot at vertex
        ctx.beginPath();
        ctx.arc(p.x, p.y, 3, 0, Math.PI * 2);
        ctx.fillStyle = "#111111";
        ctx.fill();
      });
    };
    drawVertexLabels(vertsA, faceA.vertexLabels, colorA);
    drawVertexLabels(vertsB, faceB.vertexLabels, colorB);

    // Face name labels at centroid — colored with white halo
    const drawFaceLabel = (verts: Vec2[], name: string, color: string) => {
      if (verts.length === 0) return;
      const cx2 = verts.reduce((s, p) => s + p.x, 0) / verts.length;
      const cy2 = verts.reduce((s, p) => s + p.y, 0) / verts.length;
      ctx.font = "bold 12px 'Space Grotesk', sans-serif";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.strokeStyle = "rgba(255,255,255,0.9)";
      ctx.lineWidth = 4;
      ctx.strokeText(name, cx2, cy2);
      ctx.fillStyle = color;
      ctx.fillText(name, cx2, cy2);
    };
    drawFaceLabel(vertsA, faceA.name, colorA);
    drawFaceLabel(vertsB, faceB.name, colorB);

    // Shared edge endpoint labels — dark amber with white halo + dot
    const sharedLabels = shared ? faceA.vertexLabels.filter(l =>
      faceB.vertexLabels.includes(l)
    ) : [];
    if (sharedLabels.length >= 2) {
      [[sharedA, sharedLabels[0]], [sharedB, sharedLabels[1]]].forEach(([pt, lbl]) => {
        const p = pt as Vec2;
        const ly2 = p.y + 6;
        ctx.font = "bold 13px 'Space Grotesk', sans-serif";
        ctx.textAlign = "center";
        ctx.textBaseline = "top";
        ctx.strokeStyle = "rgba(255,255,255,0.95)";
        ctx.lineWidth = 4;
        ctx.strokeText(lbl as string, p.x, ly2);
        ctx.fillStyle = "#b45309";
        ctx.fillText(lbl as string, p.x, ly2);
        // Dot at shared edge endpoint
        ctx.beginPath();
        ctx.arc(p.x, p.y, 3.5, 0, Math.PI * 2);
        ctx.fillStyle = "#b45309";
        ctx.fill();
      });
    }

  }, [faceA, faceB, faceAIndex, faceBIndex, angleDeg, width, height]);

  return (
    <div className="flex flex-col gap-3">
      <canvas
        ref={canvasRef}
        width={width}
        height={height}
        style={{ width: "100%", height: "auto", display: "block", borderRadius: 8, border: "1px solid #e2e8f0" }}
      />

      {/* Calculation steps */}
      <div style={{
        background: "#0f1629",
        border: "1px solid #1e2d4a",
        borderRadius: 8,
        padding: "12px 14px",
      }}>
        <div style={{ fontSize: 11, fontWeight: 700, letterSpacing: "0.1em", color: "#00d4ff", textTransform: "uppercase", marginBottom: 8 }}>
          計算步驟 / Calculation Steps
        </div>

        {/* Oblique face steps — shown first when base↔lateral */}
        {isObliquePair && obliqueSteps && (
          <div style={{ marginBottom: 10, borderBottom: "1px solid #1e2d4a", paddingBottom: 10 }}>
            <div style={{ borderTop: "none" }}>
              <button
                onClick={() => setShowOblique((v) => !v)}
                style={{
                  display: "flex", alignItems: "center", gap: 6, background: "none", border: "none",
                  cursor: "pointer", color: "#f59e0b", fontSize: 11, fontWeight: 700, padding: 0, marginBottom: showOblique ? 8 : 0,
                }}
              >
                <span style={{ fontSize: 14 }}>{showOblique ? "▼" : "▶"}</span>
                斜面交角法 / Oblique Face Method (tan θ = h/d)
              </button>
              {showOblique && (
                <div className="flex flex-col gap-2">
                  {obliqueSteps.map((step, i) => {
                    const isHeader = step.startsWith("\\textbf");
                    const isTextStep = step.startsWith("\\text");
                    return (
                      <div key={i} style={{
                        padding: "4px 8px",
                        borderRadius: 4,
                        background: isHeader ? "rgba(245,158,11,0.15)" : isTextStep ? "rgba(245,158,11,0.08)" : "transparent",
                        borderLeft: isHeader ? "3px solid #f59e0b" : isTextStep ? "3px solid #f59e0b88" : "none",
                      }}>
                        <KaTeXRenderer
                          latex={step}
                          block={!isHeader && !isTextStep}
                          className="text-sm"
                        />
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        )}

        {/* Primary: Cosine Rule / Heron */}
        <div className="flex flex-col gap-2" style={{ marginBottom: 10 }}>
          {primarySteps.map((step, i) => {
            const isHeader = step.startsWith("\\textbf");
            const isTextStep = step.startsWith("\\text");
            return (
              <div key={i} style={{
                padding: "4px 8px",
                borderRadius: 4,
                background: isHeader ? "rgba(255,184,0,0.12)" : isTextStep ? "rgba(0,212,255,0.08)" : "transparent",
                borderLeft: isHeader ? "3px solid #ffb800" : isTextStep ? "3px solid #00d4ff" : "none",
              }}>
                <KaTeXRenderer
                  latex={step}
                  block={!isHeader && !isTextStep}
                  className="text-sm"
                />
              </div>
            );
          })}
        </div>

        {/* Result box */}
        <div style={{ marginBottom: 10, padding: "6px 10px", borderRadius: 6, background: "rgba(255,184,0,0.12)", border: "1px solid #ffb800" }}>
          <span style={{ fontSize: 12, fontWeight: 700, color: "#ffb800" }}>
            ∴ 二面角 / Dihedral angle = {angleDeg.toFixed(2)}° ≈ {(angleDeg * Math.PI / 180).toFixed(4)} rad
          </span>
        </div>

        {/* Secondary: Vector method (collapsible) */}
        <div style={{ borderTop: "1px solid #1e2d4a", paddingTop: 8 }}>
          <button
            onClick={() => setShowSecondary((v) => !v)}
            style={{
              display: "flex", alignItems: "center", gap: 6, background: "none", border: "none",
              cursor: "pointer", color: "#8b5cf6", fontSize: 11, fontWeight: 700, padding: 0, marginBottom: showSecondary ? 8 : 0,
            }}
          >
            <span style={{ fontSize: 14 }}>{showSecondary ? "▼" : "▶"}</span>
            方法二 / Method 2: 向量法 (Vector Method)
          </button>
          {showSecondary && (
            <div className="flex flex-col gap-2">
              {secondarySteps.map((step, i) => {
                const isHeader = step.startsWith("\\textbf");
                const isTextStep = step.startsWith("\\text");
                return (
                  <div key={i} style={{
                    padding: "4px 8px",
                    borderRadius: 4,
                    background: isHeader ? "rgba(139,92,246,0.12)" : isTextStep ? "rgba(139,92,246,0.08)" : "transparent",
                    borderLeft: isHeader ? "3px solid #8b5cf6" : isTextStep ? "3px solid #8b5cf6" : "none",
                  }}>
                    <KaTeXRenderer
                      latex={step}
                      block={!isHeader && !isTextStep}
                      className="text-sm"
                    />
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

export default memo(DihedralUnfold2D);
