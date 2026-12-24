/**
 * SolidViewer — Three.js 3D rendering
 *
 * Features:
 * - High-contrast face colours (vivid, easily distinguishable)
 * - Click a face to select it (first click = face A, second = face B)
 * - Dihedral helper: shared edge + arc + arms drawn INSIDE the faces
 * - Draggable 3D vertices (drag to adjust height/position)
 * - Line-plane angle: select an edge + a face
 * - White background
 */
import { memo, useEffect, useRef, useCallback, forwardRef, useImperativeHandle } from "react";
import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import type { Face3D, NamedPoint, SolidType } from "@/lib/geometry";
import { dihedralArcInfo } from "@/lib/geometry";
import { getDisplayNormals, type analyzePlanePair, type VectorAngleChoice } from "@/lib/vectorGeometry";

export interface SolidViewerProps {
  points: NamedPoint[];
  solidType: SolidType;
  height: number;
  apexLabel: string;
  topLabels?: string[];
  /** Fit a new/imported solid into narrow viewports without refitting during drag. */
  fitToModel?: boolean;
  fitKey?: string;
  faces: Face3D[];
  highlightFaceIndices: number[];
  onFaceClick?: (faceIndex: number) => void;
  // Vertex drag: called with vertex label + new x/y/z
  onVertexDrag?: (label: string, newX: number, newY: number, newZ: number) => void;
  // Line-plane angle: highlighted edge (two vertex labels)
  highlightEdge?: [string, string] | null;
  // Line-plane angle result
  linePlaneAngle?: number | null;
  // Line-plane angle: the face (plane) for correct projection
  linePlaneFace?: Face3D | null;
  // Optional free position for a pyramid apex; preserves the selected height in the calculator.
  apexPosition?: { x: number; y: number; z: number } | null;
  showGeometricHelpers?: boolean;
  vectorAnalysis?: ReturnType<typeof analyzePlanePair>;
  vectorAngleChoice?: VectorAngleChoice;
  showNormalVectors?: boolean;
}

export interface SolidViewerHandle {
  getCanvas: () => HTMLCanvasElement | null;
  zoom: (factor: number) => void;
  resetView: () => void;
}

interface CachedSpriteEntry {
  tex: THREE.CanvasTexture;
  mat: THREE.SpriteMaterial;
  width: number;
  height: number;
  fontSize: number;
}

interface DynamicSpriteSlot {
  canvas: HTMLCanvasElement;
  ctx: CanvasRenderingContext2D;
  tex: THREE.CanvasTexture;
  mat: THREE.SpriteMaterial;
  lastKey: string;
  width: number;
  height: number;
  fontSize: number;
}

interface SharedResources {
  unitCylinderGeo: THREE.CylinderGeometry;
  vertexSphereGeo: THREE.SphereGeometry;
  footDotGeo: THREE.SphereGeometry;
  unitConeGeo: THREE.ConeGeometry;
  vertexMat: THREE.MeshBasicMaterial;
  meshMatCache: Map<string, THREE.MeshBasicMaterial>;
  lineMatCache: Map<number, THREE.LineBasicMaterial>;
  spriteCache: Map<string, CachedSpriteEntry>;
  dynamicSprites: Map<string, DynamicSpriteSlot>;
  measureCtx: CanvasRenderingContext2D | null;
}

const UP_Y = new THREE.Vector3(0, 1, 0);
const SPRITE_CACHE_LIMIT = 300;

function createSharedResources(): SharedResources {
  const unitCylinderGeo = new THREE.CylinderGeometry(1, 1, 1, 6, 1);
  unitCylinderGeo.userData.__shared = true;
  const vertexSphereGeo = new THREE.SphereGeometry(0.13, 12, 12);
  vertexSphereGeo.userData.__shared = true;
  const footDotGeo = new THREE.SphereGeometry(0.08, 10, 10);
  footDotGeo.userData.__shared = true;
  const unitConeGeo = new THREE.ConeGeometry(0.35, 1, 12);
  unitConeGeo.userData.__shared = true;
  const vertexMat = new THREE.MeshBasicMaterial({ color: 0x111111 });
  vertexMat.userData.__shared = true;
  const measureCanvas = typeof document !== "undefined" ? document.createElement("canvas") : null;
  return {
    unitCylinderGeo,
    vertexSphereGeo,
    footDotGeo,
    unitConeGeo,
    vertexMat,
    meshMatCache: new Map(),
    lineMatCache: new Map(),
    spriteCache: new Map(),
    dynamicSprites: new Map(),
    measureCtx: measureCanvas?.getContext("2d") ?? null,
  };
}

function getMeshMat(
  res: SharedResources,
  color: number | string,
  opacity = 1,
  doubleSide = false
): THREE.MeshBasicMaterial {
  const key = `${color}|${opacity}|${doubleSide ? 1 : 0}`;
  let mat = res.meshMatCache.get(key);
  if (!mat) {
    mat = new THREE.MeshBasicMaterial({
      color: new THREE.Color(color),
      transparent: opacity < 1,
      opacity,
      side: doubleSide ? THREE.DoubleSide : THREE.FrontSide,
    });
    mat.userData.__shared = true;
    res.meshMatCache.set(key, mat);
  }
  return mat;
}

function getLineMat(res: SharedResources, opacity: number): THREE.LineBasicMaterial {
  let mat = res.lineMatCache.get(opacity);
  if (!mat) {
    mat = new THREE.LineBasicMaterial({
      color: 0x111111,
      linewidth: 1,
      transparent: opacity < 1,
      opacity,
    });
    mat.userData.__shared = true;
    res.lineMatCache.set(opacity, mat);
  }
  return mat;
}

function disposeSharedResources(res: SharedResources) {
  res.unitCylinderGeo.dispose();
  res.vertexSphereGeo.dispose();
  res.footDotGeo.dispose();
  res.unitConeGeo.dispose();
  res.vertexMat.dispose();
  res.meshMatCache.forEach((m) => m.dispose());
  res.meshMatCache.clear();
  res.lineMatCache.forEach((m) => m.dispose());
  res.lineMatCache.clear();
  res.spriteCache.forEach((entry) => {
    entry.mat.dispose();
    entry.tex.dispose();
  });
  res.spriteCache.clear();
  res.dynamicSprites.forEach((slot) => {
    slot.mat.dispose();
    slot.tex.dispose();
  });
  res.dynamicSprites.clear();
}

// Our coord system → Three.js: (x, y, z) → (x, z, -y)
function toThree(p: { x: number; y: number; z: number }): THREE.Vector3 {
  return new THREE.Vector3(p.x, p.z, -p.y);
}

function buildFaceGeometry(
  verts: { x: number; y: number; z: number }[]
): THREE.BufferGeometry {
  const positions = new Float32Array(verts.length * 3);
  const indices: number[] = [];
  for (let i = 0; i < verts.length; i++) {
    const v = verts[i];
    positions[i * 3] = v.x;
    positions[i * 3 + 1] = v.z;
    positions[i * 3 + 2] = -v.y;
  }
  for (let i = 1; i < verts.length - 1; i++) {
    indices.push(0, i, i + 1);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.BufferAttribute(positions, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/** Direct polygon boundary LineSegments geometry (skips EdgesGeometry hash-map overhead). */
function buildPolygonEdgesGeometry(
  verts: { x: number; y: number; z: number }[]
): THREE.BufferGeometry {
  const n = verts.length;
  const positions = new Float32Array(n * 2 * 3);
  for (let i = 0; i < n; i++) {
    const a = verts[i];
    const b = verts[(i + 1) % n];
    const o = i * 6;
    positions[o] = a.x;
    positions[o + 1] = a.z;
    positions[o + 2] = -a.y;
    positions[o + 3] = b.x;
    positions[o + 4] = b.z;
    positions[o + 5] = -b.y;
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.BufferAttribute(positions, 3));
  return geo;
}

function drawLabelToCanvas(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  text: string,
  color: string,
  fontSize: number
) {
  ctx.clearRect(0, 0, width, height);
  ctx.font = `bold ${fontSize}px 'Space Grotesk', sans-serif`;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  const x = width / 2;
  const y = height / 2;
  ctx.strokeStyle = "rgba(255,255,255,0.94)";
  ctx.lineWidth = Math.max(3, fontSize * 0.18);
  ctx.lineJoin = "round";
  ctx.strokeText(text, x, y);
  ctx.fillStyle = color;
  ctx.fillText(text, x, y);
}

function makeTextSprite(
  res: SharedResources,
  text: string,
  color: string,
  fontSize = 24,
  _bgAlpha = 0 // kept for API compatibility; labels remain transparent
): THREE.Sprite {
  const key = `${text}|${color}|${fontSize}`;
  let entry = res.spriteCache.get(key);
  if (entry) {
    // Refresh LRU order without re-creating canvas, material, or WebGL texture
    res.spriteCache.delete(key);
    res.spriteCache.set(key, entry);
  } else {
    const font = `bold ${fontSize}px 'Space Grotesk', sans-serif`;
    const measureCtx = res.measureCtx;
    let textWidth = text.length * fontSize * 0.65;
    if (measureCtx) {
      measureCtx.font = font;
      textWidth = Math.ceil(measureCtx.measureText(text).width);
    }
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(112, textWidth + 36);
    canvas.height = Math.max(56, fontSize + 30);
    const draw = canvas.getContext("2d")!;
    drawLabelToCanvas(draw, canvas.width, canvas.height, text, color, fontSize);
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.userData.__cached = true;
    const mat = new THREE.SpriteMaterial({
      map: tex,
      transparent: true,
      depthTest: false,
      depthWrite: false,
    });
    mat.userData.__shared = true;
    entry = { tex, mat, width: canvas.width, height: canvas.height, fontSize };
    res.spriteCache.set(key, entry);
  }

  const sprite = new THREE.Sprite(entry.mat);
  sprite.userData.textMetrics = {
    width: entry.width,
    height: entry.height,
    fontSize: entry.fontSize,
  };
  return sprite;
}

/**
 * Reusable dynamic label slot for live numeric readouts (h₁, h₂, θ, edge length).
 * Reuses a single canvas, CanvasTexture, and SpriteMaterial in place (zero DOM/material/shader churn).
 */
function makeDynamicTextSprite(
  res: SharedResources,
  slotKey: string,
  text: string,
  color: string,
  fontSize = 18
): THREE.Sprite {
  let slot = res.dynamicSprites.get(slotKey);
  const contentKey = `${text}|${color}|${fontSize}`;
  if (!slot) {
    const canvas = document.createElement("canvas");
    canvas.width = 192;
    canvas.height = 56;
    const ctx = canvas.getContext("2d")!;
    drawLabelToCanvas(ctx, canvas.width, canvas.height, text, color, fontSize);
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.userData.__cached = true;
    const mat = new THREE.SpriteMaterial({
      map: tex,
      transparent: true,
      depthTest: false,
      depthWrite: false,
    });
    mat.userData.__shared = true;
    slot = {
      canvas,
      ctx,
      tex,
      mat,
      lastKey: contentKey,
      width: canvas.width,
      height: canvas.height,
      fontSize,
    };
    res.dynamicSprites.set(slotKey, slot);
  } else if (slot.lastKey !== contentKey) {
    drawLabelToCanvas(slot.ctx, slot.width, slot.height, text, color, fontSize);
    slot.tex.needsUpdate = true;
    slot.lastKey = contentKey;
    slot.fontSize = fontSize;
  }

  const sprite = new THREE.Sprite(slot.mat);
  sprite.userData.textMetrics = {
    width: slot.width,
    height: slot.height,
    fontSize: slot.fontSize,
  };
  return sprite;
}

function pruneSpriteCache(res: SharedResources, scene: THREE.Scene) {
  if (res.spriteCache.size <= SPRITE_CACHE_LIMIT) return;
  const activeTextures = new Set<THREE.Texture>();
  scene.traverse((obj) => {
    if (obj instanceof THREE.Sprite && obj.material.map) {
      activeTextures.add(obj.material.map);
    }
  });
  for (const [key, entry] of Array.from(res.spriteCache.entries())) {
    if (res.spriteCache.size <= SPRITE_CACHE_LIMIT * 0.75) break;
    if (!activeTextures.has(entry.tex)) {
      entry.mat.dispose();
      entry.tex.dispose();
      res.spriteCache.delete(key);
    }
  }
}

/** Clamp a point to be inside a face polygon (project onto face plane and clamp) */
function faceCentroid(verts: { x: number; y: number; z: number }[]): THREE.Vector3 {
  const n = verts.length;
  let cx = 0;
  let cy = 0;
  let cz = 0;
  for (let i = 0; i < n; i++) {
    cx += verts[i].x;
    cy += verts[i].y;
    cz += verts[i].z;
  }
  return toThree({ x: cx / n, y: cy / n, z: cz / n });
}

/**
 * Find how far a ray from `origin` in direction `dir` travels before hitting
 * the boundary of a convex polygon (face). Returns the distance, or fallback
 * if no intersection is found within maxDist.
 */
function rayFaceBoundaryDist(
  origin: THREE.Vector3,
  dir: THREE.Vector3,
  faceVerts: { x: number; y: number; z: number }[],
  fallback: number
): number {
  const n = faceVerts.length;
  let minT = Infinity;
  for (let i = 0; i < n; i++) {
    const a = toThree(faceVerts[i]);
    const b = toThree(faceVerts[(i + 1) % n]);
    const abx = b.x - a.x;
    const aby = b.y - a.y;
    const abz = b.z - a.z;
    const aox = origin.x - a.x;
    const aoy = origin.y - a.y;
    const aoz = origin.z - a.z;

    const denom = dir.x * abz - dir.z * abx;
    if (Math.abs(denom) > 1e-8) {
      const t = (aox * abz - aoz * abx) / denom;
      const s = (aox * dir.z - aoz * dir.x) / denom;
      if (t > 0.01 && s >= -0.01 && s <= 1.01 && t < minT) minT = t;
    }
    const denom2 = dir.x * aby - dir.y * abx;
    if (Math.abs(denom2) > 1e-8) {
      const t2 = (aox * aby - aoy * abx) / denom2;
      const s2 = (aox * dir.y - aoy * dir.x) / denom2;
      if (t2 > 0.01 && s2 >= -0.01 && s2 <= 1.01 && t2 < minT) minT = t2;
    }
    const denom3 = dir.y * abz - dir.z * aby;
    if (Math.abs(denom3) > 1e-8) {
      const t3 = (aoy * abz - aoz * aby) / denom3;
      const s3 = (aoy * dir.z - aoz * dir.y) / denom3;
      if (t3 > 0.01 && s3 >= -0.01 && s3 <= 1.01 && t3 < minT) minT = t3;
    }
  }
  return isFinite(minT) ? minT : fallback;
}

/**
 * Draw a thick straight line segment using a shared unit CylinderGeometry
 * and pooled material (zero per-segment geometry/material allocation).
 */
function makeThickLine(
  res: SharedResources,
  from: THREE.Vector3,
  to: THREE.Vector3,
  tubeRadius: number,
  color: number | string
): THREE.Mesh {
  const mat = getMeshMat(res, color, 1, false);
  const mesh = new THREE.Mesh(res.unitCylinderGeo, mat);
  const diff = new THREE.Vector3().subVectors(to, from);
  const len = diff.length();
  mesh.position.addVectors(from, to).multiplyScalar(0.5);
  if (len > 1e-6) {
    diff.divideScalar(len);
    if (diff.y < -0.99999) {
      mesh.quaternion.set(1, 0, 0, 0);
    } else {
      mesh.quaternion.setFromUnitVectors(UP_Y, diff);
    }
    mesh.scale.set(tubeRadius, len, tubeRadius);
  } else {
    mesh.scale.set(0, 0, 0);
  }
  return mesh;
}

/**
 * Draw a right-angle square marker at `corner` using shared unit cylinder meshes.
 * dirA and dirB are the two arm directions (unit vectors), size controls the square size.
 */
function makeRightAngleMarker(
  res: SharedResources,
  corner: THREE.Vector3,
  dirA: THREE.Vector3,
  dirB: THREE.Vector3,
  size: number,
  color: number | string
): THREE.Group {
  const g = new THREE.Group();
  const tubeR = size * 0.045;
  const pA = corner.clone().addScaledVector(dirA, size);
  const pCorner = pA.clone().addScaledVector(dirB, size);
  const pB = corner.clone().addScaledVector(dirB, size);
  g.add(makeThickLine(res, corner, pA, tubeR, color));
  g.add(makeThickLine(res, pA, pCorner, tubeR, color));
  g.add(makeThickLine(res, pCorner, pB, tubeR, color));
  g.add(makeThickLine(res, pB, corner, tubeR, color));
  return g;
}

/**
 * Draw a thick arc using TubeGeometry with pooled material for cross-browser compatibility.
 */
function makeThickArc(
  res: SharedResources,
  center: THREE.Vector3,
  startDir: THREE.Vector3,
  rotAxis: THREE.Vector3,
  angleRad: number,
  radius: number,
  tubeRadius: number,
  color: number | string,
  steps = 20
): THREE.Mesh {
  const pts: THREE.Vector3[] = [];
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const v = startDir.clone().applyAxisAngle(rotAxis, t * angleRad);
    pts.push(center.clone().addScaledVector(v, radius));
  }
  const curve = new THREE.CatmullRomCurve3(pts);
  const geo = new THREE.TubeGeometry(curve, steps, tubeRadius, 4, false);
  return new THREE.Mesh(geo, getMeshMat(res, color, 1, false));
}

/** Cross-browser dashed helper made from shared unit cylinder segments. */
function makeDashedThickLine(
  res: SharedResources,
  from: THREE.Vector3,
  to: THREE.Vector3,
  tubeRadius: number,
  color: number | string,
  dash = 0.20,
  gap = 0.12
): THREE.Group {
  const group = new THREE.Group();
  const vector = to.clone().sub(from);
  const length = vector.length();
  if (length < 1e-5) return group;
  const direction = vector.normalize();
  const segStart = new THREE.Vector3();
  const segEnd = new THREE.Vector3();
  for (let travelled = 0; travelled < length; travelled += dash + gap) {
    const end = Math.min(length, travelled + dash);
    if (end - travelled > 0.015) {
      segStart.copy(from).addScaledVector(direction, travelled);
      segEnd.copy(from).addScaledVector(direction, end);
      group.add(makeThickLine(res, segStart, segEnd, tubeRadius, color));
    }
  }
  return group;
}

/** Dispose removed dynamic helpers, preserving shared geometries/materials and cached label textures. */
function disposeGroup(group: THREE.Object3D) {
  const geometries = new Set<THREE.BufferGeometry>();
  const materials = new Set<THREE.Material>();
  const textures = new Set<THREE.Texture>();
  group.traverse((object) => {
    const drawable = object as THREE.Mesh;
    if (drawable.geometry && !drawable.geometry.userData?.__shared) {
      geometries.add(drawable.geometry);
    }
    if (drawable.material) {
      const matList = Array.isArray(drawable.material)
        ? drawable.material
        : [drawable.material];
      for (let i = 0; i < matList.length; i++) {
        const material = matList[i];
        if (!material.userData?.__shared) {
          materials.add(material);
        }
        const map = (material as THREE.SpriteMaterial).map;
        if (map && !map.userData?.__cached) {
          textures.add(map);
        }
      }
    }
  });
  geometries.forEach((value) => value.dispose());
  materials.forEach((value) => value.dispose());
  textures.forEach((value) => value.dispose());
}

function fitSolidCamera(
  camera: THREE.PerspectiveCamera,
  controls: OrbitControls,
  faces: Face3D[],
  normalPadding = 0
) {
  const vertices = faces.flatMap((face) => face.vertices.map(toThree));
  if (!vertices.length) return;
  const sphere = new THREE.Box3().setFromPoints(vertices).getBoundingSphere(new THREE.Sphere());
  if (!Number.isFinite(sphere.radius) || sphere.radius <= 0) return;
  const vertical = THREE.MathUtils.degToRad(camera.fov);
  const horizontal = 2 * Math.atan(Math.tan(vertical / 2) * camera.aspect);
  const distance =
    ((sphere.radius * (1 + normalPadding) + 0.5) / Math.sin(Math.min(vertical, horizontal) / 2)) *
    1.15;
  controls.target.copy(sphere.center);
  camera.position
    .copy(sphere.center)
    .add(new THREE.Vector3(12, 9, 12).normalize().multiplyScalar(distance));
  camera.lookAt(sphere.center);
  controls.update();
}

const SolidViewer = forwardRef<SolidViewerHandle, SolidViewerProps>(function SolidViewer(
  {
    points,
    solidType,
    height,
    apexLabel,
    topLabels,
    fitToModel = false,
    fitKey,
    faces,
    highlightFaceIndices,
    onFaceClick,
    onVertexDrag,
    highlightEdge,
    linePlaneAngle,
    linePlaneFace,
    apexPosition,
    showGeometricHelpers = true,
    vectorAnalysis,
    vectorAngleChoice = "acute",
    showNormalVectors = false,
  },
  ref
) {
  const mountRef = useRef<HTMLDivElement>(null);
  const rendererRef = useRef<THREE.WebGLRenderer | null>(null);
  const sceneRef = useRef<THREE.Scene | null>(null);
  const cameraRef = useRef<THREE.PerspectiveCamera | null>(null);
  const controlsRef = useRef<OrbitControls | null>(null);
  const frameRef = useRef<number>(0);
  const requestRenderRef = useRef<() => void>(() => {});
  const renderNowRef = useRef<() => void>(() => {});

  // Per-instance shared geometries/materials and text sprite texture cache
  const resourcesRef = useRef<SharedResources | null>(null);

  // Direct mesh & sprite registries (eliminates scene.traverse() on render, click, and drag!)
  const meshMapRef = useRef<Map<string, number>>(new Map());
  const faceMeshesRef = useRef<THREE.Mesh[]>([]);
  const vertexMeshesRef = useRef<THREE.Mesh[]>([]);
  const solidSpritesRef = useRef<THREE.Sprite[]>([]);
  const normalSpritesRef = useRef<THREE.Sprite[]>([]);

  // Latest callback refs so event listeners never detach/re-attach during drags
  const onFaceClickRef = useRef(onFaceClick);
  onFaceClickRef.current = onFaceClick;
  const onVertexDragRef = useRef(onVertexDrag);
  onVertexDragRef.current = onVertexDrag;

  // Vertex drag state
  const isDraggingRef = useRef(false);
  const dragVertexRef = useRef<{
    label: string;
    startX: number;
    startY: number;
    startZ: number;
    startPosX: number;
    startPosY: number;
  } | null>(null);

  const fitData = useRef({
    enabled: fitToModel,
    faces,
    normalPadding: showNormalVectors ? 0.35 : 0,
  });
  fitData.current = {
    enabled: fitToModel,
    faces,
    normalPadding: showNormalVectors ? 0.35 : 0,
  };

  useImperativeHandle(ref, () => ({
    getCanvas: () => {
      // Render synchronously so toDataURL() captures an up-to-date WebGL frame even when idle
      renderNowRef.current();
      return rendererRef.current?.domElement ?? null;
    },
    zoom: (factor: number) => {
      const camera = cameraRef.current;
      const controls = controlsRef.current;
      if (!camera || !controls) return;
      const dir = camera.position.clone().sub(controls.target).normalize();
      const dist = camera.position.distanceTo(controls.target);
      const newDist = Math.max(0.35, Math.min(500, dist * factor));
      camera.position.copy(controls.target).addScaledVector(dir, newDist);
      controls.update();
      requestRenderRef.current();
    },
    resetView: () => {
      const camera = cameraRef.current;
      const controls = controlsRef.current;
      if (!camera || !controls) return;
      if (fitData.current.enabled) {
        fitSolidCamera(camera, controls, fitData.current.faces, fitData.current.normalPadding);
        requestRenderRef.current();
        return;
      }
      controls.target.set(0, 0, 0);
      camera.position.set(12, 9, 12);
      camera.lookAt(controls.target);
      controls.update();
      requestRenderRef.current();
    },
  }));

  // ── Init scene once (demand-driven rendering: 0% idle GPU!) ──────────────
  useEffect(() => {
    const mount = mountRef.current;
    if (!mount) return;

    const resources = createSharedResources();
    resourcesRef.current = resources;

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0xffffff);
    sceneRef.current = scene;

    const w = mount.clientWidth || 600;
    const h = mount.clientHeight || 450;
    const camera = new THREE.PerspectiveCamera(42, w / h, 0.1, 1000);
    camera.position.set(12, 9, 12);
    camera.lookAt(0, 0, 0);
    cameraRef.current = camera;

    const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: "high-performance" });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
    renderer.setSize(w, h);
    mount.appendChild(renderer.domElement);
    renderer.domElement.style.touchAction = "none";
    rendererRef.current = renderer;

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.dampingFactor = 0.12;
    controls.minDistance = 0.35;
    controls.maxDistance = 500;
    controlsRef.current = controls;

    scene.add(new THREE.AmbientLight(0xffffff, 1.4));
    const dir1 = new THREE.DirectionalLight(0xffffff, 0.9);
    dir1.position.set(15, 20, 10);
    scene.add(dir1);
    const dir2 = new THREE.DirectionalLight(0xddeeff, 0.5);
    dir2.position.set(-10, 5, -8);
    scene.add(dir2);

    // Pre-allocated scratch vectors (zero per-frame allocations)
    const prevCamPos = new THREE.Vector3();
    const prevTarget = new THREE.Vector3();
    const scratchDir = new THREE.Vector3();
    const scratchDelta = new THREE.Vector3();
    const scratchToCam = new THREE.Vector3();
    const scratchUp = new THREE.Vector3();
    const scratchSide = new THREE.Vector3();

    let rafId = 0;
    let renderRequested = false;
    let insideRender = false;
    let lastW = w;
    let lastH = h;

    const updateSprites = () => {
      const fitEnabled = fitData.current.enabled;
      const clientH = Math.max(1, mount.clientHeight);
      const tanHalfFov = Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2);
      if (fitEnabled) {
        camera.getWorldDirection(scratchDir);
      }
      const lists = [solidSpritesRef.current, normalSpritesRef.current];
      for (let l = 0; l < lists.length; l++) {
        const sprites = lists[l];
        for (let i = 0; i < sprites.length; i++) {
          const obj = sprites[i];
          if (obj.userData.followAnchor) {
            const anchor = obj.userData.followAnchor as THREE.Vector3;
            scratchToCam.copy(camera.position).sub(anchor).normalize();
            scratchUp.copy(camera.up).normalize();
            scratchSide.crossVectors(scratchToCam, scratchUp);
            if (scratchSide.lengthSq() < 1e-5) scratchSide.set(1, 0, 0);
            scratchSide.normalize();
            obj.position
              .copy(anchor)
              .addScaledVector(scratchToCam, 0.12)
              .addScaledVector(
                scratchUp,
                fitEnabled ? 0.45 : (obj.userData.labelLift ?? 0.26)
              )
              .addScaledVector(scratchSide, obj.userData.labelSide ?? 0.10);
          }
          if (fitEnabled && obj.userData.textMetrics) {
            const metrics = obj.userData.textMetrics;
            const depth = Math.max(
              0.1,
              scratchDelta.copy(obj.position).sub(camera.position).dot(scratchDir)
            );
            const unitsPerPixel = (2 * depth * tanHalfFov) / clientH;
            const labelHeight =
              (unitsPerPixel * (obj.userData.followAnchor ? 12 : 10) * metrics.height) /
              metrics.fontSize;
            obj.scale.set((labelHeight * metrics.width) / metrics.height, labelHeight, 1);
          }
        }
      }
    };

    const renderNow = () => {
      insideRender = true;
      controls.update();
      insideRender = false;
      updateSprites();
      renderer.render(scene, camera);
    };
    renderNowRef.current = renderNow;

    const renderFrame = () => {
      rafId = 0;
      frameRef.current = 0;
      renderRequested = false;

      prevCamPos.copy(camera.position);
      prevTarget.copy(controls.target);

      insideRender = true;
      controls.update();
      insideRender = false;

      updateSprites();
      renderer.render(scene, camera);

      // Keep ticking ONLY while OrbitControls damping delta > 5e-4, then STOP completely
      const posDelta = prevCamPos.distanceTo(camera.position);
      const targetDelta = prevTarget.distanceTo(controls.target);
      if (posDelta > 5e-4 || targetDelta > 5e-4 || renderRequested) {
        if (!rafId) {
          rafId = requestAnimationFrame(renderFrame);
          frameRef.current = rafId;
        }
      }
    };

    const requestRender = () => {
      if (insideRender) return;
      renderRequested = true;
      if (!rafId) {
        rafId = requestAnimationFrame(renderFrame);
        frameRef.current = rafId;
      }
    };
    requestRenderRef.current = requestRender;

    controls.addEventListener("change", requestRender);
    requestRender();

    const ro = new ResizeObserver(() => {
      if (!mount) return;
      const nw = mount.clientWidth;
      const nh = mount.clientHeight;
      if (nw === 0 || nh === 0) return;
      if (nw === lastW && nh === lastH) return;
      lastW = nw;
      lastH = nh;
      camera.aspect = nw / nh;
      camera.updateProjectionMatrix();
      renderer.setSize(nw, nh);
      if (fitData.current.enabled && !isDraggingRef.current) {
        fitSolidCamera(camera, controls, fitData.current.faces, fitData.current.normalPadding);
      }
      requestRender();
    });
    ro.observe(mount);

    return () => {
      if (rafId) cancelAnimationFrame(rafId);
      cancelAnimationFrame(frameRef.current);
      controls.removeEventListener("change", requestRender);
      ro.disconnect();
      controls.dispose();
      renderer.dispose();
      disposeSharedResources(resources);
      resourcesRef.current = null;
      requestRenderRef.current = () => {};
      renderNowRef.current = () => {};
      if (mount.contains(renderer.domElement)) mount.removeChild(renderer.domElement);
    };
  }, []);

  useEffect(() => {
    const camera = cameraRef.current;
    const controls = controlsRef.current;
    if (fitToModel && camera && controls) {
      fitSolidCamera(camera, controls, fitData.current.faces, fitData.current.normalPadding);
      requestRenderRef.current();
    }
  }, [fitToModel, fitKey, showNormalVectors]);

  // ── Click handler (reusable raycaster, zero scene.traverse) ──────────────
  const handleClick = useCallback((e: MouseEvent) => {
    const onClick = onFaceClickRef.current;
    if (!onClick || isDraggingRef.current) return;
    const mount = mountRef.current;
    const camera = cameraRef.current;
    const meshes = faceMeshesRef.current;
    if (!mount || !camera || meshes.length === 0) return;

    const rect = mount.getBoundingClientRect();
    const x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    const y = -((e.clientY - rect.top) / rect.height) * 2 + 1;

    const raycaster = new THREE.Raycaster();
    raycaster.setFromCamera(new THREE.Vector2(x, y), camera);
    const hits = raycaster.intersectObjects(meshes, false);
    if (hits.length > 0) {
      const faceIdx = meshMapRef.current.get(hits[0].object.uuid);
      if (faceIdx !== undefined) onClick(faceIdx);
    }
  }, []);

  useEffect(() => {
    const mount = mountRef.current;
    if (!mount) return;
    mount.addEventListener("click", handleClick);
    return () => mount.removeEventListener("click", handleClick);
  }, [handleClick]);

  // ── rAF-throttled Vertex drag handlers (reusable raycaster/plane/vectors) ─
  const hasVertexDrag = Boolean(onVertexDrag);
  useEffect(() => {
    if (!hasVertexDrag) return;
    const renderer = rendererRef.current;
    if (!renderer) return;

    const raycaster = new THREE.Raycaster();
    const pointerNDC = new THREE.Vector2();
    const dragPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
    const hitPoint = new THREE.Vector3();

    let dragRafId = 0;
    let pendingEvent: { clientX: number; clientY: number; shiftKey: boolean } | null = null;
    let lastEmitted: { label: string; x: number; y: number; z: number } | null = null;
    let dragRect: DOMRect | null = null;

    const roundStep = (v: number) => Math.round(v * 20) / 20;

    const getVertexAt = (e: PointerEvent) => {
      const camera = cameraRef.current;
      const spheres = vertexMeshesRef.current;
      if (!camera || spheres.length === 0) return null;
      const rect = renderer.domElement.getBoundingClientRect();
      dragRect = rect;
      pointerNDC.set(
        ((e.clientX - rect.left) / rect.width) * 2 - 1,
        -((e.clientY - rect.top) / rect.height) * 2 + 1
      );
      raycaster.setFromCamera(pointerNDC, camera);
      const hits = raycaster.intersectObjects(spheres, false);
      if (!hits.length) return null;
      const obj = hits[0].object as THREE.Mesh;
      return {
        label: obj.userData.label as string,
        startZ: obj.userData.z as number,
        startPosX: obj.userData.posX as number,
        startPosY: obj.userData.posY as number,
      };
    };

    const emitDrag = (ev: { clientX: number; clientY: number; shiftKey: boolean }) => {
      const drag = dragVertexRef.current;
      const cb = onVertexDragRef.current;
      if (!drag || !cb) return;
      let nextX = drag.startPosX;
      let nextY = drag.startPosY;
      let nextZ = drag.startZ;
      if (ev.shiftKey) {
        const dy = drag.startY - ev.clientY;
        nextZ = roundStep(drag.startZ + dy * 0.035);
      } else {
        const camera = cameraRef.current;
        if (camera) {
          const rect = dragRect ?? renderer.domElement.getBoundingClientRect();
          pointerNDC.set(
            ((ev.clientX - rect.left) / rect.width) * 2 - 1,
            -((ev.clientY - rect.top) / rect.height) * 2 + 1
          );
          raycaster.setFromCamera(pointerNDC, camera);
          // Our geometry elevation z maps to Three.js y, so this is a horizontal
          // editing plane at the selected vertex's current height.
          dragPlane.constant = -drag.startZ;
          const hit = raycaster.ray.intersectPlane(dragPlane, hitPoint);
          if (hit) {
            nextX = roundStep(hit.x);
            nextY = roundStep(-hit.z);
          }
        }
      }
      if (
        lastEmitted &&
        lastEmitted.label === drag.label &&
        lastEmitted.x === nextX &&
        lastEmitted.y === nextY &&
        lastEmitted.z === nextZ
      ) {
        return;
      }
      lastEmitted = { label: drag.label, x: nextX, y: nextY, z: nextZ };
      cb(drag.label, nextX, nextY, nextZ);
    };

    const flushDrag = () => {
      if (dragRafId) {
        cancelAnimationFrame(dragRafId);
        dragRafId = 0;
      }
      if (pendingEvent) {
        const ev = pendingEvent;
        pendingEvent = null;
        emitDrag(ev);
      }
    };

    const onPointerDown = (e: PointerEvent) => {
      if (e.button !== 0) return;
      const vertex = getVertexAt(e);
      if (!vertex) return;
      dragVertexRef.current = {
        label: vertex.label,
        startX: e.clientX,
        startY: e.clientY,
        startZ: vertex.startZ,
        startPosX: vertex.startPosX,
        startPosY: vertex.startPosY,
      };
      lastEmitted = {
        label: vertex.label,
        x: vertex.startPosX,
        y: vertex.startPosY,
        z: vertex.startZ,
      };
      pendingEvent = null;
      isDraggingRef.current = false;
      const controls = controlsRef.current;
      if (controls) controls.enabled = false;
      renderer.domElement.setPointerCapture?.(e.pointerId);
      e.preventDefault();
      e.stopPropagation();
    };

    const onPointerMove = (e: PointerEvent) => {
      const drag = dragVertexRef.current;
      if (!drag) return;
      const dx = e.clientX - drag.startX;
      const dy = drag.startY - e.clientY;
      if (Math.abs(dx) > 2 || Math.abs(dy) > 2) isDraggingRef.current = true;
      if (!isDraggingRef.current) return;
      pendingEvent = { clientX: e.clientX, clientY: e.clientY, shiftKey: e.shiftKey };
      if (!dragRafId) {
        dragRafId = requestAnimationFrame(() => {
          dragRafId = 0;
          const ev = pendingEvent;
          pendingEvent = null;
          if (ev) emitDrag(ev);
        });
      }
      e.preventDefault();
    };

    const finishDrag = (e: PointerEvent) => {
      if (!dragVertexRef.current) return;
      flushDrag();
      renderer.domElement.releasePointerCapture?.(e.pointerId);
      dragVertexRef.current = null;
      lastEmitted = null;
      dragRect = null;
      if (controlsRef.current) controlsRef.current.enabled = true;
      window.setTimeout(() => {
        isDraggingRef.current = false;
      }, 40);
    };

    // Capture phase gets vertex intent before OrbitControls receives the event.
    renderer.domElement.addEventListener("pointerdown", onPointerDown, true);
    renderer.domElement.addEventListener("pointermove", onPointerMove, true);
    renderer.domElement.addEventListener("pointerup", finishDrag, true);
    renderer.domElement.addEventListener("pointercancel", finishDrag, true);
    return () => {
      if (dragRafId) cancelAnimationFrame(dragRafId);
      renderer.domElement.removeEventListener("pointerdown", onPointerDown, true);
      renderer.domElement.removeEventListener("pointermove", onPointerMove, true);
      renderer.domElement.removeEventListener("pointerup", finishDrag, true);
      renderer.domElement.removeEventListener("pointercancel", finishDrag, true);
    };
  }, [hasVertexDrag]);

  // ── Rebuild solid mesh ───────────────────────────────────────────────────
  useEffect(() => {
    const scene = sceneRef.current;
    const res = resourcesRef.current;
    if (!scene || !res || faces.length === 0 || points.length < 3) return;

    const old = scene.getObjectByName("solidGroup");
    if (old) {
      scene.remove(old);
      disposeGroup(old);
    }
    meshMapRef.current.clear();
    const faceMeshes: THREE.Mesh[] = [];
    const vertexMeshes: THREE.Mesh[] = [];
    const sprites: THREE.Sprite[] = [];

    const group = new THREE.Group();
    group.name = "solidGroup";

    const isHL = (i: number) => highlightFaceIndices.includes(i);
    const anyHL = highlightFaceIndices.length > 0;

    // ── Face meshes — gmath style (pooled materials -> 0 shader recompilations) ─
    const gmathHL = ["#b8c8f0", "#f5ddb8", "#c8e8c0", "#f0e0b8", "#d8c8f0", "#b8e8f0"];
    const gmathAll = ["#d0dcf4", "#faebd0", "#d8f0d4", "#f8ecd4", "#e8d8f4", "#d0ecf8"];
    faces.forEach((face, fi) => {
      const highlighted = isHL(fi);
      const hlIdx = highlightFaceIndices.indexOf(fi);
      let fillColor: string;
      let fillOpacity: number;
      if (highlighted) {
        fillColor = gmathHL[hlIdx % gmathHL.length];
        fillOpacity = 0.60;
      } else if (!anyHL) {
        fillColor = gmathAll[fi % gmathAll.length];
        fillOpacity = 0.45;
      } else {
        fillColor = "#eeeeee";
        fillOpacity = 0.08;
      }
      const geo = buildFaceGeometry(face.vertices);
      const mat = getMeshMat(res, fillColor, fillOpacity, true);
      const mesh = new THREE.Mesh(geo, mat);
      meshMapRef.current.set(mesh.uuid, fi);
      faceMeshes.push(mesh);
      group.add(mesh);

      // Black edges — direct polygon boundary geometry + pooled LineBasicMaterial
      const edges = buildPolygonEdgesGeometry(face.vertices);
      const edgeOpacity = anyHL ? (highlighted ? 1.0 : 0.15) : 0.80;
      const lineMat = getLineMat(res, edgeOpacity);
      group.add(new THREE.LineSegments(edges, lineMat));
    });

    // ── Vertex spheres + labels — gmath style ──────────────────────────────
    const allVerts: Array<{ pos: { x: number; y: number; z: number }; label: string }> = [];
    const n = points.length;
    points.forEach((p) => allVerts.push({ pos: { x: p.x, y: p.y, z: p.z ?? 0 }, label: p.label }));
    if (solidType === "prism") {
      points.forEach((p, i) =>
        allVerts.push({
          pos: { x: p.x, y: p.y, z: (p.z ?? 0) + height },
          label: topLabels?.[i] || `${p.label}'`,
        })
      );
    } else {
      const cx = points.reduce((s, p) => s + p.x, 0) / n;
      const cy = points.reduce((s, p) => s + p.y, 0) / n;
      const baseZ = points.reduce((s, p) => s + (p.z ?? 0), 0) / n;
      allVerts.push({
        pos: apexPosition ?? { x: cx, y: cy, z: baseZ + height },
        label: apexLabel,
      });
    }

    allVerts.forEach(({ pos, label }) => {
      const tp = toThree(pos);
      const sphere = new THREE.Mesh(res.vertexSphereGeo, res.vertexMat);
      sphere.position.copy(tp);
      sphere.userData = { label, z: pos.z, posX: pos.x, posY: pos.y };
      group.add(sphere);
      vertexMeshes.push(sphere);

      const sprite = makeTextSprite(res, label, "#111111", 18);
      sprite.userData.followAnchor = tp.clone();
      sprite.userData.labelLift = 0.26;
      sprite.userData.labelSide = 0.10;
      sprite.position.copy(tp).add(new THREE.Vector3(0.12, 0.34, 0.10));
      sprite.scale.set(1.0, 0.62, 1);
      group.add(sprite);
      sprites.push(sprite);
    });

    // ── Highlighted edge for line-plane angle ──────────────────────────────
    if (highlightEdge && highlightEdge.length === 2) {
      const [labelA, labelB] = highlightEdge;
      const vA = allVerts.find((v) => v.label === labelA);
      const vB = allVerts.find((v) => v.label === labelB);
      if (vA && vB) {
        const pA3 = toThree(vA.pos);
        const pB3 = toThree(vB.pos);
        const edgeLen = pA3.distanceTo(pB3);

        // Draw the highlighted edge PA in black (thick)
        group.add(makeThickLine(res, pA3, pB3, 0.045, 0x111111));

        if (linePlaneAngle !== null && linePlaneAngle !== undefined && linePlaneFace) {
          const faceNorm = linePlaneFace.normal;
          const faceVert0 = linePlaneFace.vertices[0];
          const faceN = new THREE.Vector3(faceNorm.x, faceNorm.z, -faceNorm.y).normalize();
          const faceP0 = toThree(faceVert0);

          const distA = pA3.clone().sub(faceP0).dot(faceN);
          const distB = pB3.clone().sub(faceP0).dot(faceN);

          let ptP: THREE.Vector3;
          let ptA: THREE.Vector3;
          if (Math.abs(distA) >= Math.abs(distB)) {
            ptP = pA3;
            ptA = pB3;
          } else {
            ptP = pB3;
            ptA = pA3;
          }

          // O = projection of P onto the face plane
          const ptO = ptP.clone().addScaledVector(faceN, -ptP.clone().sub(faceP0).dot(faceN));

          // OA = projection line in the plane (dashed dark blue)
          const oaLen = ptO.distanceTo(ptA);
          if (oaLen > 0.05) {
            group.add(makeDashedThickLine(res, ptO, ptA, 0.022, 0x1d4ed8));
          }

          // PO = perpendicular from P to plane (dashed dark red)
          const poLen = ptP.distanceTo(ptO);
          if (poLen > 0.05) {
            group.add(makeDashedThickLine(res, ptP, ptO, 0.022, 0xdc2626));
          }

          // Right-angle marker at O (PO ⊥ OA)
          if (oaLen > 0.05 && poLen > 0.05) {
            const dirOA = ptA.clone().sub(ptO).normalize();
            const dirOP = ptP.clone().sub(ptO).normalize();
            const sqSize = Math.min(oaLen, poLen) * 0.18;
            group.add(makeRightAngleMarker(res, ptO, dirOA, dirOP, sqSize, 0x111111));
          }

          // O dot (black)
          const oDot = new THREE.Mesh(res.footDotGeo, res.vertexMat);
          oDot.position.copy(ptO);
          group.add(oDot);

          const oLbl = makeTextSprite(res, "O", "#dc2626", 18, 0);
          oLbl.position.set(ptO.x - 0.22, ptO.y + 0.28, ptO.z - 0.1);
          oLbl.scale.set(1.0, 1.0, 1);
          group.add(oLbl);
          sprites.push(oLbl);

          // Angle arc at A between OA and PA
          const angleRad = (linePlaneAngle * Math.PI) / 180;
          const arcR = Math.min(edgeLen * 0.35, 0.8);
          const dirAO = ptO.clone().sub(ptA).normalize();
          const dirAP = ptP.clone().sub(ptA).normalize();
          const rotAxisArc = new THREE.Vector3().crossVectors(dirAO, dirAP).normalize();
          if (rotAxisArc.length() > 0.01 && angleRad > 0.01) {
            group.add(makeThickArc(res, ptA, dirAO, rotAxisArc, angleRad, arcR, 0.030, 0xb45309));
          }

          // Angle label near A
          const arcMidDir = dirAO.clone().applyAxisAngle(rotAxisArc, angleRad * 0.5);
          const lblPos = ptA.clone().addScaledVector(arcMidDir, arcR + 0.35);
          const lbl = makeDynamicTextSprite(
            res,
            "linePlaneAngle",
            `θ=${linePlaneAngle.toFixed(1)}°`,
            "#b45309",
            18
          );
          lbl.position.copy(lblPos);
          lbl.scale.set(1.6, 0.8, 1);
          group.add(lbl);
          sprites.push(lbl);
        } else if (linePlaneAngle !== null && linePlaneAngle !== undefined) {
          const edgeMid = pA3.clone().add(pB3).multiplyScalar(0.5);
          const lbl = makeDynamicTextSprite(
            res,
            "linePlaneAngle",
            `θ=${linePlaneAngle.toFixed(1)}°`,
            "#b45309",
            18
          );
          lbl.position.set(edgeMid.x + 0.1, edgeMid.y + 0.32, edgeMid.z + 0.1);
          lbl.scale.set(1.6, 0.8, 1);
          group.add(lbl);
          sprites.push(lbl);
        }
      }
    }

    // ── Dihedral helper — drawn INSIDE the faces ───────────────────────────
    if (
      showGeometricHelpers &&
      highlightFaceIndices.length === 2 &&
      highlightFaceIndices[0] !== highlightFaceIndices[1]
    ) {
      const fA = faces[highlightFaceIndices[0]];
      const fB = faces[highlightFaceIndices[1]];
      const arcInfo = dihedralArcInfo(fA, fB);

      if (arcInfo) {
        const { arcCenter, armA, armB, sharedVerts, angleDeg } = arcInfo;

        if (sharedVerts.length >= 2) {
          const sv0 = toThree(sharedVerts[0]);
          const sv1 = toThree(sharedVerts[1]);
          group.add(makeThickLine(res, sv0, sv1, 0.04, 0x111111));
          const edgeLen = sv0.distanceTo(sv1);
          const edgeMid = sv0.clone().add(sv1).multiplyScalar(0.5);
          const edgeLenLbl = makeDynamicTextSprite(res, "edgeLen", `${edgeLen.toFixed(2)}`, "#b45309", 14);
          edgeLenLbl.position.set(edgeMid.x + 0.04, edgeMid.y + 0.28, edgeMid.z + 0.04);
          edgeLenLbl.scale.set(1.2, 0.6, 1);
          group.add(edgeLenLbl);
          sprites.push(edgeLenLbl);

          const findLabel = (pt: { x: number; y: number; z: number }) =>
            allVerts.find(
              (v) =>
                Math.abs(v.pos.x - pt.x) < 0.01 &&
                Math.abs(v.pos.y - pt.y) < 0.01 &&
                Math.abs(v.pos.z - pt.z) < 0.01
            )?.label ?? "";

          const lbl0 = findLabel(sharedVerts[0]);
          const lbl1 = findLabel(sharedVerts[1]);
          if (lbl0) {
            const s0 = makeTextSprite(res, lbl0, "#92400e", 16, 0);
            s0.position.set(sv0.x - 0.3, sv0.y + 0.4, sv0.z);
            s0.scale.set(0.9, 0.9, 1);
            group.add(s0);
            sprites.push(s0);
          }
          if (lbl1) {
            const s1 = makeTextSprite(res, lbl1, "#92400e", 16, 0);
            s1.position.set(sv1.x + 0.08, sv1.y + 0.25, sv1.z);
            s1.scale.set(0.7, 0.7, 1);
            group.add(s1);
            sprites.push(s1);
          }
        }

        const arcCenterV3 = toThree(arcCenter);
        const fACentroid = faceCentroid(fA.vertices);
        const fBCentroid = faceCentroid(fB.vertices);

        let edgeDirV3 = new THREE.Vector3(1, 0, 0);
        if (sharedVerts.length >= 2) {
          const sv0t = toThree(sharedVerts[0]);
          const sv1t = toThree(sharedVerts[1]);
          edgeDirV3 = sv1t.clone().sub(sv0t).normalize();
        }

        const armADir = toThree(armA).normalize();
        const armBDir = toThree(armB).normalize();

        const squareSize = 0.20;
        group.add(makeRightAngleMarker(res, arcCenterV3, armADir, edgeDirV3, squareSize, 0x1e40af));
        group.add(makeRightAngleMarker(res, arcCenterV3, armBDir, edgeDirV3, squareSize, 0x92400e));

        // h₁ arm: extend to face boundary
        const fallbackA = Math.max(1.2, arcCenterV3.distanceTo(fACentroid) * 1.8);
        const armLenAFull = rayFaceBoundaryDist(arcCenterV3, armADir, fA.vertices, fallbackA);
        const armAEnd = arcCenterV3.clone().addScaledVector(armADir, armLenAFull);
        group.add(makeThickLine(res, arcCenterV3, armAEnd, 0.035, 0x1e40af));
        const armAMid = arcCenterV3.clone().addScaledVector(armADir, armLenAFull * 0.55);
        const armALenLbl = makeDynamicTextSprite(res, "armA", `h₁=${armLenAFull.toFixed(2)}`, "#1e40af", 18);
        armALenLbl.position.set(armAMid.x + 0.12, armAMid.y + 0.22, armAMid.z + 0.1);
        armALenLbl.scale.set(1.5, 0.75, 1);
        group.add(armALenLbl);
        sprites.push(armALenLbl);

        // h₂ arm: extend to face boundary
        const fallbackB = Math.max(1.2, arcCenterV3.distanceTo(fBCentroid) * 1.8);
        const armLenBFull = rayFaceBoundaryDist(arcCenterV3, armBDir, fB.vertices, fallbackB);
        const armBEnd = arcCenterV3.clone().addScaledVector(armBDir, armLenBFull);
        group.add(makeThickLine(res, arcCenterV3, armBEnd, 0.035, 0x92400e));
        const armBMid = arcCenterV3.clone().addScaledVector(armBDir, armLenBFull * 0.55);
        const armBLenLbl = makeDynamicTextSprite(res, "armB", `h₂=${armLenBFull.toFixed(2)}`, "#92400e", 18);
        armBLenLbl.position.set(armBMid.x - 0.12, armBMid.y + 0.22, armBMid.z + 0.1);
        armBLenLbl.scale.set(1.5, 0.75, 1);
        group.add(armBLenLbl);
        sprites.push(armBLenLbl);

        // Angle arc
        const actualAngleRad = Math.acos(Math.max(-1, Math.min(1, armADir.dot(armBDir))));
        const arcRadius = Math.min(armLenAFull, armLenBFull) * 0.55;
        const rotAxis = new THREE.Vector3().crossVectors(armADir, armBDir).normalize();
        if (rotAxis.length() > 0.01) {
          group.add(
            makeThickArc(res, arcCenterV3, armADir, rotAxis, actualAngleRad, arcRadius, arcRadius * 0.055, 0xb45309, 20)
          );
          const midDir = armADir.clone().applyAxisAngle(rotAxis, actualAngleRad * 0.5);
          const midArc = arcCenterV3.clone().addScaledVector(midDir, arcRadius * 1.35);
          const lbl = makeDynamicTextSprite(res, "dihedralAngle", `θ=${angleDeg.toFixed(1)}°`, "#92400e", 20);
          lbl.position.set(midArc.x + 0.08, midArc.y + 0.15, midArc.z + 0.08);
          lbl.scale.set(1.8, 0.9, 1);
          group.add(lbl);
          sprites.push(lbl);
        }
      }
    }

    faceMeshesRef.current = faceMeshes;
    vertexMeshesRef.current = vertexMeshes;
    solidSpritesRef.current = sprites;

    scene.add(group);
    pruneSpriteCache(res, scene);
    requestRenderRef.current();

    return () => {
      scene.remove(group);
      disposeGroup(group);
      faceMeshesRef.current = [];
      vertexMeshesRef.current = [];
      solidSpritesRef.current = [];
    };
  }, [
    points,
    solidType,
    height,
    apexLabel,
    topLabels,
    apexPosition,
    faces,
    highlightFaceIndices,
    highlightEdge,
    linePlaneAngle,
    linePlaneFace,
    showGeometricHelpers,
  ]);

  // Normal directions are translated to one origin, with equal display length.
  // They are not measured edges, and flipping n₂ never changes its plane.
  useEffect(() => {
    const scene = sceneRef.current;
    const mount = mountRef.current;
    const res = resourcesRef.current;
    if (!scene || !mount || !res) return;
    mount.dataset.vectorNormalCount = "0";
    delete mount.dataset.vectorNormalAngle;
    normalSpritesRef.current = [];
    if (!showNormalVectors || !vectorAnalysis?.ok) {
      requestRenderRef.current();
      return;
    }

    const display = getDisplayNormals(vectorAnalysis, vectorAngleChoice);
    const first = toThree(display.first).normalize();
    const second = toThree(display.second).normalize();
    const fA = faces[highlightFaceIndices[0]];
    const fB = faces[highlightFaceIndices[1]];
    const shared =
      fA && fB
        ? fA.vertices.filter((a) =>
            fB.vertices.some((b) => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z) < 1e-7)
          )
        : [];
    const origin =
      shared.length >= 2
        ? toThree({
            x: (shared[0].x + shared[1].x) / 2,
            y: (shared[0].y + shared[1].y) / 2,
            z: (shared[0].z + shared[1].z) / 2,
          })
        : toThree(vectorAnalysis.planeA.origin);
    const bounds = new THREE.Box3().setFromPoints(faces.flatMap((face) => face.vertices.map(toThree)));
    const radius = bounds.getBoundingSphere(new THREE.Sphere()).radius;
    const length = Math.max(0.4, radius * 0.38);
    const group = new THREE.Group();
    group.name = "vectorNormals";
    const sprites: THREE.Sprite[] = [];

    const drawArrow = (direction: THREE.Vector3, color: string, label: string, name: string) => {
      const tip = origin.clone().addScaledVector(direction, length);
      const headLength = length * 0.14;
      const shaftEnd = tip.clone().addScaledVector(direction, -headLength * 0.8);
      const mat = getMeshMat(res, color, 1, false);
      const shaft = makeThickLine(res, origin, shaftEnd, length * 0.012, color);
      shaft.name = name;
      group.add(shaft);
      const head = new THREE.Mesh(res.unitConeGeo, mat);
      head.scale.set(headLength, headLength, headLength);
      head.position.copy(tip).addScaledVector(direction, -headLength / 2);
      if (direction.y < -0.99999) {
        head.quaternion.set(1, 0, 0, 0);
      } else {
        head.quaternion.setFromUnitVectors(UP_Y, direction);
      }
      group.add(head);
      const sprite = makeTextSprite(res, label, color, 18);
      sprite.position.copy(tip).addScaledVector(direction, length * 0.12);
      sprite.scale.set(1, 0.5, 1);
      group.add(sprite);
      sprites.push(sprite);
    };

    drawArrow(first, "#1e40af", "n̂₁", "vector-normal-1");
    drawArrow(second, "#92400e", display.secondSign === -1 ? "−n̂₂" : "n̂₂", "vector-normal-2");
    const axis = new THREE.Vector3().crossVectors(first, second);
    if (axis.lengthSq() < 1e-12) {
      axis.crossVectors(
        first,
        Math.abs(first.x) < 0.8 ? new THREE.Vector3(1, 0, 0) : new THREE.Vector3(0, 1, 0)
      );
    }
    axis.normalize();
    const angle = THREE.MathUtils.degToRad(display.angleDeg);
    const arcRadius = length * 0.38;
    if (angle > 1e-7) {
      group.add(makeThickArc(res, origin, first, axis, angle, arcRadius, length * 0.012, "#7c3aed", 20));
    }
    const midDirection = first.clone().applyAxisAngle(axis, angle / 2);
    const label = makeDynamicTextSprite(
      res,
      "vectorAngle",
      `${vectorAngleChoice === "acute" ? "α" : "β"}=${display.angleDeg.toFixed(1)}°`,
      "#6d28d9",
      18
    );
    label.position.copy(origin).addScaledVector(midDirection, arcRadius * 1.5);
    label.scale.set(1.3, 0.6, 1);
    group.add(label);
    sprites.push(label);

    normalSpritesRef.current = sprites;
    scene.add(group);
    mount.dataset.vectorNormalCount = "2";
    mount.dataset.vectorNormalAngle = String(display.angleDeg);
    requestRenderRef.current();

    return () => {
      scene.remove(group);
      disposeGroup(group);
      normalSpritesRef.current = [];
      mount.dataset.vectorNormalCount = "0";
      delete mount.dataset.vectorNormalAngle;
      requestRenderRef.current();
    };
  }, [showNormalVectors, vectorAnalysis, vectorAngleChoice, faces, highlightFaceIndices]);

  return (
    <div
      ref={mountRef}
      data-testid="solid-viewer"
      className="w-full h-full"
      style={{
        minHeight: 280,
        cursor: onFaceClick ? "pointer" : "grab",
        // Required for Three.js OrbitControls on mobile:
        // Confines touch handling to this element so it doesn't
        // block taps on header/tab bar outside this div
        touchAction: "none",
      }}
    />
  );
});

export default memo(SolidViewer);
