import React, { Component, useCallback, useEffect, useLayoutEffect, useMemo, useRef } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { ballColor, type BallColor } from '../lib/mark-six-balls';
import { CAPTURE_DURATION, LIFT_DURATION, ROLL_DURATION } from '../lib/draw-mixing';
import { createFastPhysicalDrawMachine } from '../lib/physical-draw-fast';
import {
  PHYSICAL_BALL_RADIUS,
  PHYSICAL_DRUM_RADIUS,
  PHYSICAL_INTAKE,
  PHYSICAL_STEP_SECONDS,
  type PhysicalBallPose,
  type PhysicalDrawMachine,
} from '../lib/physical-draw-types';
import type { MachinePhase } from './DrawMachine';
import './DrawMachine3D.css';

type Props = {
  posesRef: React.RefObject<PhysicalBallPose[]>;
  labels: readonly number[];
  drawn: readonly number[];
  activePose: PhysicalBallPose | null;
  activeBall: number | null;
  activeIndex: number | null;
  phase: MachinePhase;
  phaseStartedAt: number;
  captureDuration?: number;
  liftDuration?: number;
  rollDuration?: number;
  selectedNumbers?: readonly number[];
  lang: 'zh' | 'en';
  reducedMotion: boolean;
  active?: boolean;
  onFailure: () => void;
};

type SceneProps = Omit<Props, 'lang' | 'onFailure'> & { reportFailure: () => void };
type BallResources = {
  sphere: THREE.SphereGeometry;
  face: THREE.BufferGeometry;
  colors: Record<BallColor, THREE.MeshStandardMaterial>;
  faces: THREE.MeshStandardMaterial[];
  textures: THREE.CanvasTexture[];
};

const COUNT = 49;
const R = PHYSICAL_BALL_RADIUS;
const INTAKE = new THREE.Vector3(PHYSICAL_INTAKE.x, PHYSICAL_INTAKE.y, PHYSICAL_INTAKE.z);
const LIFT_TOP = new THREE.Vector3(0, 1.82, 0);
const MAIN_X = -2.52;
const TRACK_X = -2.04;
const TRACK_Z = 0.72;
const SLOT_Y = [1.02, 0.56, 0.10, -0.36, -0.82, -1.28];
const BONUS = new THREE.Vector3(2.52, 0.10, TRACK_Z);
const MAIN_START = new THREE.Vector3(TRACK_X, SLOT_Y[0], TRACK_Z);
const BONUS_BRANCH = new THREE.Vector3(2.04, 0.10, TRACK_Z);

const MAIN_FEED = new THREE.CatmullRomCurve3([
  LIFT_TOP,
  new THREE.Vector3(-0.56, 1.92, 0.16),
  new THREE.Vector3(-1.46, 1.66, 0.46),
  MAIN_START,
], false, 'centripetal');

const BONUS_FEED = new THREE.CatmullRomCurve3([
  LIFT_TOP,
  new THREE.Vector3(0.62, 1.90, 0.16),
  new THREE.Vector3(1.58, 1.48, 0.48),
  BONUS_BRANCH,
], false, 'centripetal');

const MAIN_FEED_LENGTH = MAIN_FEED.getLength();
const BONUS_FEED_LENGTH = BONUS_FEED.getLength();

const BALL_HEX: Record<BallColor, { main: string; ring: string }> = {
  red: { main: '#dc2626', ring: '#991b1b' },
  blue: { main: '#0284c7', ring: '#075985' },
  green: { main: '#16a34a', ring: '#166534' },
};

function validBall(value: number | null | undefined): value is number {
  return typeof value === 'number' && Number.isInteger(value) && value >= 1 && value <= COUNT;
}
function validIndex(value: number | null): value is number {
  return value !== null && Number.isInteger(value) && value >= 0 && value < 7;
}
function validPose(pose: PhysicalBallPose): boolean {
  return Number.isInteger(pose.id) && pose.id >= 0 && pose.id < COUNT &&
    [pose.x, pose.y, pose.z, pose.qx, pose.qy, pose.qz, pose.qw].every(Number.isFinite);
}
function smooth(value: number): number {
  const t = THREE.MathUtils.clamp(value, 0, 1);
  return t * t * (3 - 2 * t);
}
function progress(startedAt: number, seconds: number): number {
  if (!Number.isFinite(startedAt) || seconds <= 0) return 1;
  return THREE.MathUtils.clamp((performance.now() - startedAt) / (seconds * 1000), 0, 1);
}
function formatBall(number: number): string { return String(number).padStart(2, '0'); }

/**
 * Deterministic resting pile inside the lower acrylic bowl before physics starts.
 * Depends only on body ID, never on its lottery number.
 */
const PLACEHOLDERS: PhysicalBallPose[] = (() => {
  const result: PhysicalBallPose[] = [];
  const layers = [
    { y: -1.46, radii: [0.68, 1.12] },
    { y: -1.10, radii: [0.58, 1.02, 1.44] },
    { y: -0.74, radii: [0.64, 1.10, 1.52] },
    { y: -0.38, radii: [0.76, 1.24] },
  ];
  const spots: Array<{ x: number; y: number; z: number }> = [];
  for (let l = 0; l < layers.length; l++) {
    const layer = layers[l];
    for (let rIdx = 0; rIdx < layer.radii.length; rIdx++) {
      const rad = layer.radii[rIdx];
      const count = Math.max(5, Math.floor((2 * Math.PI * rad) / 0.435));
      const offset = l * 0.61 + rIdx * 0.37;
      for (let k = 0; k < count; k++) {
        const theta = offset + (2 * Math.PI * k) / count;
        const x = rad * Math.cos(theta);
        const z = rad * Math.sin(theta);
        const y = layer.y + 0.04 * Math.sin(theta * 3 + l);
        if (Math.hypot(x, y, z) <= PHYSICAL_DRUM_RADIUS - R - 0.04) {
          spots.push({ x, y, z });
        }
      }
    }
  }
  const euler = new THREE.Euler();
  const quat = new THREE.Quaternion();
  for (let id = 0; id < COUNT; id++) {
    const spot = spots[id] ?? { x: ((id % 7) - 3) * 0.35, y: -1.2, z: (Math.floor(id / 7) - 3) * 0.35 };
    // Subtle natural tilt so medallions face varied realistic directions while still clearly legible
    const ax = (((id * 37) % 19) - 9) * 0.055;
    const ay = (((id * 53) % 23) - 11) * 0.07;
    const az = (((id * 29) % 17) - 8) * 0.045;
    euler.set(ax, ay, az);
    quat.setFromEuler(euler);
    result.push({
      id,
      x: spot.x,
      y: spot.y,
      z: spot.z,
      qx: quat.x,
      qy: quat.y,
      qz: quat.z,
      qw: quat.w,
    });
  }
  return result;
})();

/**
 * Six spherical-cap number medallions (+Z, -Z, +X, -X, +Y, -Y) merged into one
 * BufferGeometry, matching authentic HKJC Mark Six balls readable from any angle.
 */
function createSixFaceGeometry(): THREE.BufferGeometry {
  const sectors = 20;
  const rings = 4;
  const capAngle = 0.50;
  const radius = R + 0.0026;

  type Vec3 = [number, number, number];
  const faces: Array<{ right: Vec3; up: Vec3; fwd: Vec3 }> = [
    { right: [1, 0, 0], up: [0, 1, 0], fwd: [0, 0, 1] },
    { right: [-1, 0, 0], up: [0, 1, 0], fwd: [0, 0, -1] },
    { right: [0, 0, -1], up: [0, 1, 0], fwd: [1, 0, 0] },
    { right: [0, 0, 1], up: [0, 1, 0], fwd: [-1, 0, 0] },
    { right: [1, 0, 0], up: [0, 0, -1], fwd: [0, 1, 0] },
    { right: [1, 0, 0], up: [0, 0, 1], fwd: [0, -1, 0] },
  ];

  const vertices: number[] = [];
  const normals: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];
  let vertexOffset = 0;

  for (const { right, up, fwd } of faces) {
    for (let ring = 0; ring <= rings; ring++) {
      const theta = (capAngle * ring) / rings;
      const radial = Math.sin(theta);
      const depth = Math.cos(theta);
      for (let sector = 0; sector <= sectors; sector++) {
        const phi = (Math.PI * 2 * sector) / sectors;
        const c = Math.cos(phi);
        const s = Math.sin(phi);
        const nx = radial * (c * right[0] + s * up[0]) + depth * fwd[0];
        const ny = radial * (c * right[1] + s * up[1]) + depth * fwd[1];
        const nz = radial * (c * right[2] + s * up[2]) + depth * fwd[2];
        vertices.push(radius * nx, radius * ny, radius * nz);
        normals.push(nx, ny, nz);
        const uvR = radial / Math.sin(capAngle);
        uvs.push(0.5 + 0.5 * uvR * c, 0.5 + 0.5 * uvR * s);
      }
    }
    for (let ring = 0; ring < rings; ring++) {
      for (let sector = 0; sector < sectors; sector++) {
        const a = vertexOffset + ring * (sectors + 1) + sector;
        const b = a + sectors + 1;
        indices.push(a, b, b + 1, a, b + 1, a + 1);
      }
    }
    vertexOffset += (rings + 1) * (sectors + 1);
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(vertices, 3));
  geometry.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geometry.setIndex(indices);
  return geometry;
}

function createBallResources(): BallResources {
  const textures: THREE.CanvasTexture[] = [];
  const faces: THREE.MeshStandardMaterial[] = [];

  for (let n = 1; n <= COUNT; n++) {
    const colorKey = ballColor(n);
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = 192;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Number texture canvas unavailable');
    ctx.clearRect(0, 0, 192, 192);

    // Crisp ivory-white medallion disc with subtle rim shadow
    const grad = ctx.createRadialGradient(84, 78, 12, 96, 96, 92);
    grad.addColorStop(0, '#ffffff');
    grad.addColorStop(0.84, '#f8fafc');
    grad.addColorStop(1, '#dce3ea');
    ctx.beginPath();
    ctx.arc(96, 96, 92, 0, Math.PI * 2);
    ctx.fillStyle = grad;
    ctx.fill();

    // Subtle colored hairline border ring
    ctx.beginPath();
    ctx.arc(96, 96, 86, 0, Math.PI * 2);
    ctx.strokeStyle = BALL_HEX[colorKey].ring;
    ctx.globalAlpha = 0.22;
    ctx.lineWidth = 4;
    ctx.stroke();
    ctx.globalAlpha = 1;

    // Bold high-contrast numeral
    ctx.fillStyle = '#0f172a';
    ctx.font = '800 94px "DM Sans", Arial, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const hasUnderline = n === 6 || n === 9;
    ctx.fillText(formatBall(n), 96, hasUnderline ? 92 : 99);

    // Authentic HKJC underline beneath 06 and 09
    if (hasUnderline) {
      ctx.fillStyle = '#0f172a';
      ctx.fillRect(54, 138, 84, 8);
    }

    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.anisotropy = 4;
    textures.push(texture);
    faces.push(new THREE.MeshStandardMaterial({
      map: texture,
      alphaTest: 0.42,
      roughness: 0.24,
      metalness: 0.02,
      emissive: '#ffffff',
      emissiveMap: texture,
      emissiveIntensity: 0.14,
    }));
  }

  return {
    sphere: new THREE.SphereGeometry(R, 24, 16),
    face: createSixFaceGeometry(),
    colors: {
      red: new THREE.MeshStandardMaterial({
        color: BALL_HEX.red.main,
        roughness: 0.14,
        metalness: 0.08,
        envMapIntensity: 1.55,
      }),
      blue: new THREE.MeshStandardMaterial({
        color: BALL_HEX.blue.main,
        roughness: 0.14,
        metalness: 0.08,
        envMapIntensity: 1.55,
      }),
      green: new THREE.MeshStandardMaterial({
        color: BALL_HEX.green.main,
        roughness: 0.14,
        metalness: 0.08,
        envMapIntensity: 1.55,
      }),
    },
    textures,
    faces,
  };
}

function useBallResources(): BallResources {
  const resources = useMemo(createBallResources, []);
  useEffect(() => () => {
    resources.sphere.dispose();
    resources.face.dispose();
    Object.values(resources.colors).forEach(material => material.dispose());
    resources.faces.forEach(material => material.dispose());
    resources.textures.forEach(texture => texture.dispose());
  }, [resources]);
  return resources;
}

function BallMeshes({ number, resources }: { number: number; resources: BallResources }) {
  return <>
    <mesh geometry={resources.sphere} material={resources.colors[ballColor(number)]} />
    <mesh geometry={resources.face} material={resources.faces[number - 1]} />
  </>;
}

/** Procedural TV-studio softbox reflections without external HDR fetches. */
function StudioEnvironment() {
  const { gl, scene, invalidate } = useThree();
  useEffect(() => {
    let envRT: THREE.WebGLRenderTarget | null = null;
    try {
      const pmrem = new THREE.PMREMGenerator(gl);
      pmrem.compileEquirectangularShader();
      const envScene = new THREE.Scene();
      envScene.background = new THREE.Color('#091927');

      const panels: Array<{ pos: [number, number, number]; rot: [number, number, number]; size: [number, number]; color: string }> = [
        { pos: [0, 8, 2], rot: [Math.PI / 2, 0, 0], size: [12, 8], color: '#fff7e6' },
        { pos: [-7, 4, 5], rot: [0, Math.PI / 3, 0], size: [7, 6], color: '#dff4ff' },
        { pos: [7, 3, 4], rot: [0, -Math.PI / 3, 0], size: [6, 5], color: '#ffe5a3' },
        { pos: [0, 2, -8], rot: [0, 0, 0], size: [10, 6], color: '#1b6b63' },
        { pos: [0, -6, 2], rot: [-Math.PI / 2, 0, 0], size: [12, 10], color: '#132838' },
      ];
      const geoms: THREE.BufferGeometry[] = [];
      const mats: THREE.Material[] = [];
      for (const p of panels) {
        const g = new THREE.PlaneGeometry(p.size[0], p.size[1]);
        const m = new THREE.MeshBasicMaterial({ color: p.color, side: THREE.DoubleSide });
        const mesh = new THREE.Mesh(g, m);
        mesh.position.set(...p.pos);
        mesh.rotation.set(...p.rot);
        envScene.add(mesh);
        geoms.push(g);
        mats.push(m);
      }

      envRT = pmrem.fromScene(envScene, 0.045);
      scene.environment = envRT.texture;
      geoms.forEach(g => g.dispose());
      mats.forEach(m => m.dispose());
      pmrem.dispose();
      invalidate();
    } catch {
      // Fall back gracefully to direct studio lights if PMREM is unavailable.
    }
    return () => {
      scene.environment = null;
      envRT?.dispose();
    };
  }, [gl, scene, invalidate]);
  return null;
}

/** Dynamic perspective framing so top arch, pedestal, and both racks NEVER clip. */
function CameraRig() {
  const { camera, size, invalidate } = useThree();
  useEffect(() => {
    const c = camera as THREE.PerspectiveCamera;
    const aspect = Math.max(0.35, size.width / Math.max(size.height, 1));
    c.fov = 30;
    c.aspect = aspect;
    c.near = 0.2;
    c.far = 80;

    const tanHalf = Math.tan(THREE.MathUtils.degToRad(c.fov / 2));
    // Machine bounds with generous studio framing: X ∈ [-3.08, 3.08], Y ∈ [-3.02, 2.38], center Y = -0.32
    const halfH = 2.86;
    const halfW = 3.24;
    const frontZ = 0.92;
    const distV = halfH / tanHalf + frontZ;
    const distH = halfW / (tanHalf * aspect) + frontZ;
    const dist = Math.max(distV, distH);

    c.position.set(0, 0.14, dist);
    c.lookAt(0, -0.30, 0);
    c.updateProjectionMatrix();
    invalidate();
  }, [camera, size.width, size.height, invalidate]);
  return null;
}

/** React boundaries do not catch rAF/render-loop exceptions. Intercept those too. */
function RendererGuard({ reportFailure }: { reportFailure: () => void }) {
  const gl = useThree(state => state.gl);
  useLayoutEffect(() => {
    const canvas = gl.domElement;
    const lost = (event: Event) => { event.preventDefault(); reportFailure(); };
    canvas.addEventListener('webglcontextlost', lost);
    const original = gl.render;
    const guarded: typeof gl.render = (scene, camera) => {
      try { original.call(gl, scene, camera); } catch { reportFailure(); }
    };
    gl.render = guarded;
    return () => {
      canvas.removeEventListener('webglcontextlost', lost);
      if (gl.render === guarded) gl.render = original;
    };
  }, [gl, reportFailure]);
  return null;
}

function StudioBackdrop() {
  const texture = useMemo(() => {
    const canvas = document.createElement('canvas');
    canvas.width = 512;
    canvas.height = 512;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      // Deep midnight navy-emerald HKJC TV broadcast cyclorama
      const bg = ctx.createRadialGradient(256, 175, 25, 256, 260, 340);
      bg.addColorStop(0, '#13384c');
      bg.addColorStop(0.42, '#0a2133');
      bg.addColorStop(0.82, '#071521');
      bg.addColorStop(1, '#040d15');
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, 512, 512);

      // Overhead warm golden spotlight cone
      const cone = ctx.createRadialGradient(256, 52, 8, 256, 220, 240);
      cone.addColorStop(0, 'rgba(255, 219, 138, 0.24)');
      cone.addColorStop(0.45, 'rgba(38, 178, 148, 0.10)');
      cone.addColorStop(1, 'rgba(7, 21, 33, 0)');
      ctx.fillStyle = cone;
      ctx.fillRect(0, 0, 512, 512);

      // Subtle broadcast studio bokeh arcs
      ctx.strokeStyle = 'rgba(232, 201, 122, 0.08)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(256, 240, 168, 0, Math.PI * 2);
      ctx.stroke();
      ctx.strokeStyle = 'rgba(56, 189, 248, 0.06)';
      ctx.beginPath();
      ctx.arc(256, 240, 215, 0, Math.PI * 2);
      ctx.stroke();
    }
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }, []);

  useEffect(() => () => texture.dispose(), [texture]);

  return (
    <mesh position={[0, -0.2, -4.6]}>
      <planeGeometry args={[18, 13]} />
      <meshBasicMaterial map={texture} depthWrite={false} />
    </mesh>
  );
}

function Pipe({ curve, bonus = false }: { curve: THREE.Curve<THREE.Vector3>; bonus?: boolean }) {
  return (
    <mesh>
      <tubeGeometry args={[curve, 36, 0.245, 14, false]} />
      <meshStandardMaterial
        color={bonus ? '#fff3d1' : '#d8f3ff'}
        roughness={0.14}
        metalness={0.08}
        envMapIntensity={1.55}
        transparent
        opacity={bonus ? 0.24 : 0.20}
        depthWrite={false}
        side={THREE.DoubleSide}
      />
    </mesh>
  );
}

function branchCurve(a: THREE.Vector3, b: THREE.Vector3) {
  return new THREE.LineCurve3(a, b);
}

const SETTLE_DURATION = 1.4;

/** Dual counter-rotating mechanical mixing paddles + animated pedestal status LEDs. */
function MechanicalAnimators({ phase, drawnCount }: { phase: MachinePhase; drawnCount: number }) {
  const lowerRotor = useRef<THREE.Group>(null);
  const upperPaddles = useRef<THREE.Group>(null);
  const ledRefs = useRef<Array<THREE.MeshStandardMaterial | null>>([]);
  const clockRef = useRef(0);
  const prevPhaseRef = useRef<MachinePhase>(phase);
  const spindownRef = useRef(0); // remaining seconds of smooth post-draw deceleration

  const ledPositions = useMemo(() => {
    const count = 16;
    return Array.from({ length: count }, (_, i) => {
      const a = (i / count) * Math.PI * 2;
      return { x: Math.cos(a) * 1.54, z: Math.sin(a) * 1.54, angle: a };
    });
  }, []);

  useFrame((_, delta) => {
    const dt = Math.min(delta, 0.05);
    clockRef.current += dt;
    const isDrawing = phase !== 'ready';

    if (prevPhaseRef.current !== 'ready' && phase === 'ready' && drawnCount > 0) {
      spindownRef.current = SETTLE_DURATION;
    } else if (isDrawing) {
      spindownRef.current = 0;
    }
    prevPhaseRef.current = phase;

    let lowerRate = 0;
    let upperRate = 0;
    if (isDrawing) {
      lowerRate = 5.4;
      upperRate = -3.8;
    } else if (spindownRef.current > 0) {
      spindownRef.current = Math.max(0, spindownRef.current - dt);
      const frac = spindownRef.current / SETTLE_DURATION;
      const ease = frac * frac;
      lowerRate = 5.4 * ease;
      upperRate = -3.8 * ease;
    } else if (drawnCount === 0) {
      // Gentle standby rotation before first draw so the machine feels immediately alive
      lowerRate = 0.52;
      upperRate = -0.18;
    }

    if (lowerRotor.current && lowerRate !== 0) lowerRotor.current.rotation.y += dt * lowerRate;
    if (upperPaddles.current && upperRate !== 0) upperPaddles.current.rotation.y += dt * upperRate;

    const t = clockRef.current;
    for (let i = 0; i < ledRefs.current.length; i++) {
      const mat = ledRefs.current[i];
      if (!mat) continue;
      if (isDrawing) {
        const wave = 0.5 + 0.5 * Math.sin(t * 9.5 - i * 0.85);
        mat.emissiveIntensity = 0.75 + wave * 1.95;
      } else if (drawnCount === 0) {
        const breathe = 0.5 + 0.5 * Math.sin(t * 2.2 + i * 0.4);
        mat.emissiveIntensity = 0.6 + breathe * 0.55;
      } else {
        mat.emissiveIntensity = 0.85;
      }
    }
  });

  return (
    <>
      {/* Lower perforated agitator plate + 4 brushed steel impeller fins */}
      <group ref={lowerRotor} position={[0, -1.61, 0]}>
        <mesh>
          <cylinderGeometry args={[0.92, 0.96, 0.04, 32]} />
          <meshStandardMaterial color="#8fa5b5" metalness={0.85} roughness={0.22} />
        </mesh>
        <mesh position={[0, 0.025, 0]} rotation={[Math.PI / 2, 0, 0]}>
          <torusGeometry args={[0.72, 0.02, 8, 36]} />
          <meshStandardMaterial color="#e0be70" metalness={0.88} roughness={0.22} />
        </mesh>
        {[0, 1, 2, 3].map(i => (
          <group key={i} rotation={[0, (i * Math.PI) / 2, 0]}>
            <mesh position={[0.58, 0.10, 0]} rotation={[0.35, 0, 0.14]}>
              <boxGeometry args={[0.52, 0.16, 0.045]} />
              <meshStandardMaterial color="#d9b462" metalness={0.88} roughness={0.20} />
            </mesh>
          </group>
        ))}
      </group>

      {/* Upper counter-rotating curved mixing paddle arms */}
      <group ref={upperPaddles} position={[0, -0.78, 0]}>
        {[0, Math.PI].map((rot, i) => (
          <group key={i} rotation={[0, rot, 0]}>
            {/* Hub collar clearing central lift tube */}
            <mesh position={[0, -0.58, 0]} rotation={[Math.PI / 2, 0, 0]}>
              <torusGeometry args={[0.32, 0.026, 10, 28]} />
              <meshStandardMaterial color="#e2c275" metalness={0.9} roughness={0.2} />
            </mesh>
            {/* Angled strut arm */}
            <mesh position={[0.76, -0.22, 0]} rotation={[0, 0, 0.56]}>
              <cylinderGeometry args={[0.028, 0.028, 1.18, 12]} />
              <meshStandardMaterial color="#cbd5e1" metalness={0.9} roughness={0.18} />
            </mesh>
            {/* Curved scoop blade */}
            <mesh position={[1.24, 0.18, 0.06]} rotation={[0.25, -0.35, 0.28]}>
              <boxGeometry args={[0.14, 0.72, 0.05]} />
              <meshStandardMaterial
                color="#f1d282"
                metalness={0.82}
                roughness={0.16}
                envMapIntensity={1.55}
              />
            </mesh>
          </group>
        ))}
      </group>

      {/* Glowing HKJC-style pedestal status LED ring */}
      <group position={[0, -2.14, 0]}>
        {ledPositions.map((p, i) => (
          <mesh key={i} position={[p.x, 0, p.z]}>
            <sphereGeometry args={[0.036, 10, 8]} />
            <meshStandardMaterial
              ref={node => { ledRefs.current[i] = node; }}
              color={i % 2 === 0 ? '#fde68a' : '#34d399'}
              emissive={i % 2 === 0 ? '#f59e0b' : '#10b981'}
              emissiveIntensity={0.85}
              roughness={0.2}
            />
          </mesh>
        ))}
      </group>
    </>
  );
}

function MachineStructure({ selectedSet, drawn }: { selectedSet: ReadonlySet<number>; drawn: readonly number[] }) {
  const mainTubes = useMemo(() => {
    const result: THREE.Curve<THREE.Vector3>[] = [
      MAIN_FEED,
      branchCurve(MAIN_START, new THREE.Vector3(TRACK_X, SLOT_Y[5], TRACK_Z)),
    ];
    SLOT_Y.forEach(y => result.push(branchCurve(new THREE.Vector3(TRACK_X, y, TRACK_Z), new THREE.Vector3(MAIN_X, y, TRACK_Z))));
    return result;
  }, []);

  const bonusTubes = useMemo(() => [
    BONUS_FEED,
    branchCurve(BONUS_BRANCH, BONUS),
  ], []);

  return <>
    <color attach="background" args={['#071521']} />
    <StudioBackdrop />

    {/* Broadcast studio lighting rig */}
    <ambientLight color="#b9d6ea" intensity={0.55} />
    <hemisphereLight args={['#fff6e3', '#0b2234', 0.85]} />
    <directionalLight position={[-4.8, 7.6, 8.8]} color="#fff5df" intensity={2.25} />
    <directionalLight position={[6.2, 4.4, -3.6]} color="#7dd3fc" intensity={1.35} />
    <pointLight position={[0, 3.8, 3.0]} color="#ffffff" intensity={1.65} distance={11} decay={1.6} />
    <pointLight position={[0, -1.7, 1.8]} color="#fbbf24" intensity={1.35} distance={7.5} decay={1.8} />

    {/* Reflective broadcast stage platform */}
    <group position={[0, -2.84, 0]}>
      <mesh rotation={[-Math.PI / 2, 0, 0]}>
        <circleGeometry args={[3.45, 64]} />
        <meshStandardMaterial color="#0b1d2c" metalness={0.72} roughness={0.28} />
      </mesh>
      <mesh position={[0, 0.008, 0]} rotation={[Math.PI / 2, 0, 0]}>
        <torusGeometry args={[2.12, 0.022, 10, 72]} />
        <meshStandardMaterial color="#d4af37" emissive="#854d0e" emissiveIntensity={0.35} metalness={0.9} roughness={0.22} />
      </mesh>
      <mesh position={[0, 0.005, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <circleGeometry args={[1.76, 48]} />
        <meshBasicMaterial color="#03090f" transparent opacity={0.62} />
      </mesh>
    </group>

    {/* Brushed champagne-gold & stainless steel structural hoops cradling the acrylic drum */}
    <mesh position={[0, 0, -0.46]}>
      <torusGeometry args={[2.11, 0.072, 16, 96]} />
      <meshStandardMaterial color="#cbd5e1" roughness={0.22} metalness={0.86} />
    </mesh>
    <mesh position={[0, 0, -0.48]}>
      <torusGeometry args={[2.20, 0.024, 12, 96]} />
      <meshStandardMaterial color="#e0be70" roughness={0.2} metalness={0.9} />
    </mesh>
    {/* Subtle front chamfered bezel ring around the acrylic equator */}
    <mesh position={[0, 0, 0.04]}>
      <torusGeometry args={[PHYSICAL_DRUM_RADIUS + 0.015, 0.018, 12, 96]} />
      <meshStandardMaterial color="#94b8c8" transparent opacity={0.55} roughness={0.14} metalness={0.75} />
    </mesh>

    {/* Crystal-clear acrylic spherical drum with specular studio highlights */}
    <mesh>
      <sphereGeometry args={[PHYSICAL_DRUM_RADIUS, 48, 32]} />
      <meshStandardMaterial
        color="#d8f2ff"
        roughness={0.10}
        metalness={0.10}
        envMapIntensity={1.65}
        transparent
        opacity={0.14}
        depthWrite={false}
        side={THREE.FrontSide}
      />
    </mesh>
    {/* Organic curved specular glass highlight arcs hugging the acrylic dome */}
    <mesh position={[0, 0, 0.06]} rotation={[0.18, -0.32, 0.72]}>
      <torusGeometry args={[PHYSICAL_DRUM_RADIUS - 0.02, 0.022, 10, 48, 0.95]} />
      <meshBasicMaterial color="#ffffff" transparent opacity={0.22} depthWrite={false} />
    </mesh>
    <mesh position={[0, 0, 0.06]} rotation={[-0.12, 0.35, -0.52]}>
      <torusGeometry args={[PHYSICAL_DRUM_RADIUS - 0.02, 0.012, 8, 40, 0.72]} />
      <meshBasicMaterial color="#bae6fd" transparent opacity={0.18} depthWrite={false} />
    </mesh>

    {/* Heavy stepped HKJC metallic pedestal */}
    <mesh position={[0, -2.74, 0]}>
      <cylinderGeometry args={[1.56, 1.72, 0.20, 48]} />
      <meshStandardMaterial color="#1b2b38" roughness={0.28} metalness={0.82} />
    </mesh>
    <mesh position={[0, -2.38, 0]}>
      <cylinderGeometry args={[1.34, 1.52, 0.58, 48]} />
      <meshStandardMaterial color="#13222e" roughness={0.32} metalness={0.74} />
    </mesh>
    {/* Brushed champagne-gold lower trim ring */}
    <mesh position={[0, -2.63, 0]} rotation={[Math.PI / 2, 0, 0]}>
      <torusGeometry args={[1.56, 0.032, 12, 64]} />
      <meshStandardMaterial color="#e0be70" roughness={0.2} metalness={0.92} />
    </mesh>
    {/* Upper champagne-gold collar bevel */}
    <mesh position={[0, -2.06, 0]}>
      <cylinderGeometry args={[1.62, 1.52, 0.14, 56]} />
      <meshStandardMaterial color="#dfb968" roughness={0.22} metalness={0.9} />
    </mesh>
    {/* Glowing emerald accent strip beneath the gold collar */}
    <mesh position={[0, -2.14, 0]}>
      <cylinderGeometry args={[1.51, 1.51, 0.04, 56]} />
      <meshStandardMaterial color="#0f766e" emissive="#10b981" emissiveIntensity={0.45} roughness={0.25} metalness={0.6} />
    </mesh>
    {/* Inner drum metallic seating flange */}
    <mesh position={[0, -1.72, 0]}>
      <cylinderGeometry args={[1.00, 1.24, 0.10, 40]} />
      <meshStandardMaterial color="#334857" roughness={0.28} metalness={0.78} />
    </mesh>

    {/* Precision golden intake funnel nozzle at PHYSICAL_INTAKE */}
    <mesh position={[PHYSICAL_INTAKE.x, PHYSICAL_INTAKE.y - 0.14, PHYSICAL_INTAKE.z]} rotation={[Math.PI / 2, 0, 0]}>
      <torusGeometry args={[0.29, 0.028, 12, 32]} />
      <meshStandardMaterial color="#eab308" emissive="#a16207" emissiveIntensity={0.35} metalness={0.88} roughness={0.2} />
    </mesh>

    {/* Central gleaming transparent acrylic lift tube */}
    <mesh position={[0, 0.16, 0]}>
      <cylinderGeometry args={[0.255, 0.255, 3.46, 28, 1, true]} />
      <meshStandardMaterial
        color="#e0f6ff"
        roughness={0.14}
        metalness={0.08}
        envMapIntensity={1.55}
        transparent
        opacity={0.20}
        depthWrite={false}
        side={THREE.DoubleSide}
      />
    </mesh>
    {/* Metallic collar flanges along central lift tube */}
    <mesh position={[0, -0.85, 0]} rotation={[Math.PI / 2, 0, 0]}>
      <torusGeometry args={[0.265, 0.022, 10, 32]} />
      <meshStandardMaterial color="#e0be70" metalness={0.9} roughness={0.2} />
    </mesh>
    {/* Top machined brass & stainless extractor crown */}
    <mesh position={[0, 1.94, 0]}>
      <cylinderGeometry args={[0.42, 0.30, 0.18, 36]} />
      <meshStandardMaterial color="#dfb968" roughness={0.2} metalness={0.9} />
    </mesh>
    <mesh position={[0, 2.07, 0]}>
      <cylinderGeometry args={[0.28, 0.34, 0.10, 32]} />
      <meshStandardMaterial color="#cbd5e1" roughness={0.22} metalness={0.88} />
    </mesh>

    {/* Curved translucent delivery tubes with metallic coupling flanges */}
    {mainTubes.map((curve, i) => <Pipe key={`m-${i}`} curve={curve} />)}
    {bonusTubes.map((curve, i) => <Pipe key={`b-${i}`} curve={curve} bonus />)}

    {/* Left vertical rail mounting spine & snug brass collar flanges */}
    <mesh position={[MAIN_X - 0.28, -0.13, TRACK_Z - 0.16]}>
      <boxGeometry args={[0.06, 2.75, 0.08]} />
      <meshStandardMaterial color="#94a3b8" metalness={0.86} roughness={0.24} />
    </mesh>
    <mesh position={[TRACK_X, SLOT_Y[0] + 0.04, TRACK_Z]} rotation={[Math.PI / 2, 0, 0]}>
      <torusGeometry args={[0.25, 0.022, 10, 28]} />
      <meshStandardMaterial color="#e0be70" metalness={0.9} roughness={0.22} />
    </mesh>
    <mesh position={[BONUS_BRANCH.x - 0.02, BONUS_BRANCH.y + 0.04, BONUS_BRANCH.z]} rotation={[Math.PI / 2, 0, 0.28]}>
      <torusGeometry args={[0.25, 0.024, 10, 28]} />
      <meshStandardMaterial color="#eab308" metalness={0.92} roughness={0.18} />
    </mesh>

    {/* Left 6 main ball display cradles */}
    {SLOT_Y.map((y, i) => {
      const landedNum = drawn[i];
      const matched = validBall(landedNum) && selectedSet.has(landedNum);
      return (
        <group key={i} position={[MAIN_X, y, TRACK_Z]}>
          <mesh position={[0, 0, -0.22]}>
            <circleGeometry args={[0.245, 32]} />
            <meshStandardMaterial color="#0d1e2c" roughness={0.35} metalness={0.5} />
          </mesh>
          <mesh position={[0, 0, -0.19]}>
            <torusGeometry args={[0.245, matched ? 0.034 : 0.026, 12, 36]} />
            <meshStandardMaterial
              color={matched ? '#facc15' : '#cbd5e1'}
              emissive={matched ? '#eab308' : '#38bdf8'}
              emissiveIntensity={matched ? 0.9 : 0.18}
              roughness={0.22}
              metalness={0.85}
            />
          </mesh>
        </group>
      );
    })}

    {/* Right gold-rimmed Bonus ball cradle */}
    <group position={BONUS}>
      <mesh position={[0, 0, -0.22]}>
        <circleGeometry args={[0.27, 36]} />
        <meshStandardMaterial color="#1c1910" roughness={0.35} metalness={0.55} />
      </mesh>
      <mesh position={[0, 0, -0.19]}>
        <torusGeometry args={[0.27, 0.036, 14, 40]} />
        <meshStandardMaterial
          color="#facc15"
          emissive="#ca8a04"
          emissiveIntensity={validBall(drawn[6]) && selectedSet.has(drawn[6]) ? 1.0 : 0.45}
          roughness={0.18}
          metalness={0.92}
        />
      </mesh>
      <mesh position={[0, 0, -0.21]}>
        <torusGeometry args={[0.34, 0.012, 8, 40]} />
        <meshBasicMaterial color="#fde047" transparent opacity={0.42} />
      </mesh>
    </group>
  </>;
}

/** Path after sensor capture is presentation only; it never selects or simulates a ball. */
function guidedPosition(index: number, amount: number, out: THREE.Vector3): void {
  const t = smooth(amount);
  if (index === 6) {
    const branchLength = BONUS.distanceTo(BONUS_BRANCH);
    const distance = t * (BONUS_FEED_LENGTH + branchLength);
    if (distance <= BONUS_FEED_LENGTH) BONUS_FEED.getPointAt(distance / BONUS_FEED_LENGTH, out);
    else out.lerpVectors(BONUS_BRANCH, BONUS, (distance - BONUS_FEED_LENGTH) / branchLength);
    return;
  }
  const y = SLOT_Y[index];
  const down = SLOT_Y[0] - y;
  const branch = Math.abs(MAIN_X - TRACK_X);
  const distance = t * (MAIN_FEED_LENGTH + down + branch);
  if (distance <= MAIN_FEED_LENGTH) MAIN_FEED.getPointAt(distance / MAIN_FEED_LENGTH, out);
  else if (distance <= MAIN_FEED_LENGTH + down) out.set(TRACK_X, SLOT_Y[0] - (distance - MAIN_FEED_LENGTH), TRACK_Z);
  else out.set(TRACK_X - (distance - MAIN_FEED_LENGTH - down), y, TRACK_Z);
}

type SettleBody = {
  id: number;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  qx: number;
  qy: number;
  qz: number;
  qw: number;
};

type SettleState = {
  active: boolean;
  elapsed: number;
  bodies: SettleBody[];
};

const SETTLE_GRAVITY = -16.8;
const SETTLE_DRUM_LIMIT = PHYSICAL_DRUM_RADIUS - R;
const SETTLE_DRUM_LIMIT_SQ = SETTLE_DRUM_LIMIT * SETTLE_DRUM_LIMIT;
const SETTLE_DIAMETER = 2 * R;
const SETTLE_DIAMETER_SQ = SETTLE_DIAMETER * SETTLE_DIAMETER;
const SETTLE_PLATE_Y = -1.68 + R; // -1.48
const SETTLE_PLATE_R_SQ = 0.96 * 0.96;
const SETTLE_TUBE_MIN_Y = -0.85;
const SETTLE_TUBE_CLEARANCE = 0.255 + R;
const SETTLE_TUBE_CLEARANCE_SQ = SETTLE_TUBE_CLEARANCE * SETTLE_TUBE_CLEARANCE;

/** Real 3D gravity-settle pass so remaining balls fall, bounce, and pack at the bottom bowl. */
function stepGravitySettle(bodies: SettleBody[], dt: number, progressFraction: number): void {
  const substeps = 2;
  const subDt = dt / substeps;
  // Progressive damping brings all 42 spheres cleanly to rest by t = 1.4s
  const damp = progressFraction < 0.55 ? 0.988 : progressFraction < 0.82 ? 0.94 : 0.84;

  for (let s = 0; s < substeps; s++) {
    for (let i = 0; i < bodies.length; i++) {
      const b = bodies[i];
      b.vy += SETTLE_GRAVITY * subDt;
      // Gentle inward bowl drift while falling so balls gather naturally above the pedestal
      b.vx *= damp;
      b.vy *= damp;
      b.vz *= damp;
      b.x += b.vx * subDt;
      b.y += b.vy * subDt;
      b.z += b.vz * subDt;
    }

    // Pairwise non-overlapping sphere-to-sphere collisions
    for (let i = 0; i < bodies.length; i++) {
      const a = bodies[i];
      for (let j = i + 1; j < bodies.length; j++) {
        const b = bodies[j];
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const dz = b.z - a.z;
        const distSq = dx * dx + dy * dy + dz * dz;
        if (distSq >= SETTLE_DIAMETER_SQ) continue;
        let nx = 1, ny = 0, nz = 0, dist = 0;
        if (distSq > 1e-12) {
          dist = Math.sqrt(distSq);
          nx = dx / dist;
          ny = dy / dist;
          nz = dz / dist;
        }
        const halfPen = 0.5 * (SETTLE_DIAMETER - dist);
        a.x -= nx * halfPen;
        a.y -= ny * halfPen;
        a.z -= nz * halfPen;
        b.x += nx * halfPen;
        b.y += ny * halfPen;
        b.z += nz * halfPen;

        const vn = (b.vx - a.vx) * nx + (b.vy - a.vy) * ny + (b.vz - a.vz) * nz;
        if (vn < 0) {
          const imp = -0.5 * 1.24 * vn;
          a.vx -= imp * nx;
          a.vy -= imp * ny;
          a.vz -= imp * nz;
          b.vx += imp * nx;
          b.vy += imp * ny;
          b.vz += imp * nz;
        }
      }
    }

    // Drum, plate & central tube constraints + rolling rotation
    for (let i = 0; i < bodies.length; i++) {
      const b = bodies[i];
      const rHorizSq = b.x * b.x + b.z * b.z;

      if (rHorizSq < SETTLE_PLATE_R_SQ && b.y < SETTLE_PLATE_Y) {
        b.y = SETTLE_PLATE_Y;
        if (b.vy < 0) b.vy = -b.vy * 0.24;
      }

      if (b.y > SETTLE_TUBE_MIN_Y && rHorizSq < SETTLE_TUBE_CLEARANCE_SQ) {
        const rHoriz = Math.sqrt(rHorizSq);
        const nx = rHoriz > 1e-6 ? b.x / rHoriz : 1;
        const nz = rHoriz > 1e-6 ? b.z / rHoriz : 0;
        b.x = nx * SETTLE_TUBE_CLEARANCE;
        b.z = nz * SETTLE_TUBE_CLEARANCE;
        const vn = b.vx * nx + b.vz * nz;
        if (vn < 0) {
          b.vx -= 1.25 * vn * nx;
          b.vz -= 1.25 * vn * nz;
        }
      }

      const distSq = b.x * b.x + b.y * b.y + b.z * b.z;
      if (distSq > SETTLE_DRUM_LIMIT_SQ) {
        const dist = Math.sqrt(distSq);
        const nx = b.x / dist;
        const ny = b.y / dist;
        const nz = b.z / dist;
        b.x = nx * SETTLE_DRUM_LIMIT;
        b.y = ny * SETTLE_DRUM_LIMIT;
        b.z = nz * SETTLE_DRUM_LIMIT;
        const vn = b.vx * nx + b.vy * ny + b.vz * nz;
        if (vn > 0) {
          b.vx -= 1.26 * vn * nx;
          b.vy -= 1.26 * vn * ny;
          b.vz -= 1.26 * vn * nz;
        }
      }

      // Roll ball orientation proportionally to horizontal motion
      const wx = b.vz / R;
      const wz = -b.vx / R;
      const halfDt = 0.5 * subDt;
      const qx = b.qx, qy = b.qy, qz = b.qz, qw = b.qw;
      const nqx = qx + (wx * qw - wz * qy) * halfDt;
      const nqy = qy + (wz * qx - wx * qz) * halfDt;
      const nqz = qz + (wz * qw + wx * qy) * halfDt;
      const nqw = qw + (-wx * qx - wz * qz) * halfDt;
      const qLen = Math.hypot(nqx, nqy, nqz, nqw) || 1;
      b.qx = nqx / qLen;
      b.qy = nqy / qLen;
      b.qz = nqz / qLen;
      b.qw = nqw / qLen;
    }
  }
}

function MovingBalls({
  posesRef,
  labels,
  drawn,
  activePose,
  activeBall,
  activeIndex,
  phase,
  phaseStartedAt,
  captureDuration = CAPTURE_DURATION,
  liftDuration = LIFT_DURATION,
  rollDuration = ROLL_DURATION,
  reportFailure,
  resources,
}: SceneProps & { resources: BallResources }) {
  const groups = useRef<Array<THREE.Group | null>>([]);
  const active = useRef<THREE.Group>(null);
  const liftCup = useRef<THREE.Group>(null);
  const liftRod = useRef<THREE.Mesh>(null);
  const captureEntry = useRef({ startedAt: Number.NaN, id: -1, progress: 0 });
  const prevPhaseRef = useRef<MachinePhase>(phase);
  const idleClockRef = useRef(0);
  const loadingPreviewRef = useRef<PhysicalDrawMachine | null>(null);
  const previewAccumRef = useRef(0);
  const lastRenderedRef = useRef<Map<number, PhysicalBallPose>>(new Map());
  const handoffBlendRef = useRef<{ active: boolean; elapsed: number; from: Map<number, PhysicalBallPose> }>({
    active: false,
    elapsed: 0,
    from: new Map(),
  });
  const settleRef = useRef<SettleState | null>(null);
  const lastSettledSourceRef = useRef<PhysicalBallPose[] | null>(null);

  const point = useMemo(() => new THREE.Vector3(), []);
  const poseQuaternion = useMemo(() => new THREE.Quaternion(), []);
  const swayQuaternion = useMemo(() => new THREE.Quaternion(), []);
  const swayEuler = useMemo(() => new THREE.Euler(), []);
  const identityQuaternion = useMemo(() => new THREE.Quaternion(), []);
  const rollingQuaternion = useMemo(() => new THREE.Quaternion(), []);
  const axis = useMemo(() => new THREE.Vector3(0, 0, 1), []);
  const removed = new Set(drawn);
  const showActive = (phase === 'capturing' || phase === 'lifting' || phase === 'rolling') &&
    validBall(activeBall) && validIndex(activeIndex) && activePose !== null && validPose(activePose) && !removed.has(activeBall);

  useEffect(() => () => {
    loadingPreviewRef.current?.dispose();
    loadingPreviewRef.current = null;
  }, []);

  useFrame((_, delta) => {
    try {
      const dt = Math.min(delta, 0.05);
      idleClockRef.current += dt;
      if (phase !== 'capturing') captureEntry.current.id = -1;

      const live = posesRef.current ?? [];
      const wasReady = prevPhaseRef.current === 'ready';
      const isDrawing = phase !== 'ready';

      // Clear post-draw settle state when a fresh draw starts or machine resets before draw 1
      if (isDrawing || drawn.length === 0) {
        settleRef.current = null;
        lastSettledSourceRef.current = null;
      }

      // Start smooth takeoff blend when transitioning from ready -> drawing
      if (wasReady && isDrawing && lastRenderedRef.current.size > 0) {
        handoffBlendRef.current = {
          active: true,
          elapsed: 0,
          from: new Map(lastRenderedRef.current),
        };
      }

      // Trigger 1.4-second gravity settle when draw completes (including Skip / Instant draws!)
      if (!isDrawing && drawn.length > 0) {
        const shouldStartSettle =
          !wasReady ||
          (live.length > 0 && lastSettledSourceRef.current !== live) ||
          (!settleRef.current && lastRenderedRef.current.size > 0);
        if (shouldStartSettle) {
          const sourcePoses = live.length > 0 ? live : Array.from(lastRenderedRef.current.values());
          const bodies: SettleBody[] = [];
          for (const p of sourcePoses) {
            if (!validPose(p)) continue;
            const num = labels[p.id] ?? p.id + 1;
            if (!validBall(num) || removed.has(num)) continue;
            bodies.push({
              id: p.id,
              x: p.x,
              y: p.y,
              z: p.z,
              // Subtle residual swirl momentum as paddles spin down and gravity takes over
              vx: 0.45 * p.z,
              vy: -0.35,
              vz: -0.45 * p.x,
              qx: p.qx,
              qy: p.qy,
              qz: p.qz,
              qw: p.qw,
            });
          }
          settleRef.current = { active: true, elapsed: 0, bodies };
          lastSettledSourceRef.current = live.length > 0 ? live : null;
        }
      }

      prevPhaseRef.current = phase;

      // Determine the 49/42 drum ball poses for this frame
      let poses: Iterable<PhysicalBallPose>;
      let isStandbyIdle = false;

      if (isDrawing) {
        if (live.length > 0) {
          // Real physics engine is active: dispose any loading preview and blend seamlessly
          if (loadingPreviewRef.current) {
            loadingPreviewRef.current.dispose();
            loadingPreviewRef.current = null;
            previewAccumRef.current = 0;
            handoffBlendRef.current = {
              active: true,
              elapsed: 0,
              from: new Map(lastRenderedRef.current),
            };
          }
          poses = live;
        } else {
          // Instant zero-latency pure-TS tumbling while Rapier WASM initializes (0ms freeze!)
          if (!loadingPreviewRef.current) {
            loadingPreviewRef.current = createFastPhysicalDrawMachine(1337);
            previewAccumRef.current = 0;
          }
          previewAccumRef.current += dt;
          let stepped = 0;
          while (previewAccumRef.current >= PHYSICAL_STEP_SECONDS && stepped < 4) {
            previewAccumRef.current -= PHYSICAL_STEP_SECONDS;
            loadingPreviewRef.current.step();
            stepped++;
          }
          poses = loadingPreviewRef.current.getPoses();
        }
      } else {
        if (loadingPreviewRef.current) {
          loadingPreviewRef.current.dispose();
          loadingPreviewRef.current = null;
          previewAccumRef.current = 0;
        }
        handoffBlendRef.current.active = false;
        if (drawn.length > 0 && settleRef.current) {
          const settle = settleRef.current;
          if (settle.active) {
            settle.elapsed += dt;
            const frac = Math.min(1, settle.elapsed / SETTLE_DURATION);
            stepGravitySettle(settle.bodies, dt, frac);
            if (settle.elapsed >= SETTLE_DURATION) settle.active = false;
          }
          poses = settle.bodies;
        } else {
          isStandbyIdle = true;
          poses = PLACEHOLDERS;
        }
      }

      // Advance optional 0.18s smooth handoff/takeoff blend
      let blendAlpha = 1;
      if (handoffBlendRef.current.active) {
        handoffBlendRef.current.elapsed += dt;
        const raw = Math.min(1, handoffBlendRef.current.elapsed / 0.18);
        blendAlpha = 1 - Math.pow(1 - raw, 3);
        if (raw >= 1) handoffBlendRef.current.active = false;
      }

      for (const group of groups.current) if (group) group.visible = false;
      const idleT = idleClockRef.current;

      for (const pose of poses) {
        if (!validPose(pose)) continue;
        const number = labels[pose.id] ?? pose.id + 1;
        if (!validBall(number) || removed.has(number) || (showActive && activePose?.id === pose.id)) continue;
        const group = groups.current[pose.id];
        if (!group) continue;

        let x = pose.x;
        let y = pose.y;
        let z = pose.z;

        if (isStandbyIdle) {
          // Subtle living shimmer on pre-draw resting pile so balls catch studio reflections
          y += 0.013 * Math.sin(idleT * 1.9 + pose.id * 0.53);
          swayEuler.set(
            0.04 * Math.sin(idleT * 1.3 + pose.id * 0.71),
            0.06 * Math.cos(idleT * 1.1 + pose.id * 0.43),
            0.03 * Math.sin(idleT * 1.5 + pose.id * 0.29),
          );
          swayQuaternion.setFromEuler(swayEuler);
          poseQuaternion.set(pose.qx, pose.qy, pose.qz, pose.qw);
          if (poseQuaternion.lengthSq() < 1e-12) poseQuaternion.identity();
          else poseQuaternion.normalize();
          group.quaternion.copy(poseQuaternion).multiply(swayQuaternion);
        } else {
          if (blendAlpha < 1) {
            const prev = handoffBlendRef.current.from.get(pose.id);
            if (prev) {
              x = prev.x + (x - prev.x) * blendAlpha;
              y = prev.y + (y - prev.y) * blendAlpha;
              z = prev.z + (z - prev.z) * blendAlpha;
            }
          }
          group.quaternion.set(pose.qx, pose.qy, pose.qz, pose.qw);
          if (group.quaternion.lengthSq() < 1e-12) group.quaternion.identity();
          else group.quaternion.normalize();
        }

        group.position.set(x, y, z);
        group.visible = true;
        lastRenderedRef.current.set(pose.id, {
          id: pose.id,
          x,
          y,
          z,
          qx: group.quaternion.x,
          qy: group.quaternion.y,
          qz: group.quaternion.z,
          qw: group.quaternion.w,
        });
      }

      if (liftCup.current) liftCup.current.position.y = INTAKE.y - R;
      if (active.current) {
        active.current.visible = Boolean(showActive);
        if (showActive && activePose && activeIndex !== null) {
          const q = poseQuaternion.set(activePose.qx, activePose.qy, activePose.qz, activePose.qw);
          if (q.lengthSq() < 1e-12) q.identity(); else q.normalize();
          if (phase === 'capturing') {
            const currentProgress = progress(phaseStartedAt, captureDuration);
            if (captureEntry.current.id !== activePose.id) {
              captureEntry.current = { startedAt: phaseStartedAt, id: activePose.id, progress: currentProgress };
            }
            const entry = captureEntry.current.progress;
            const relative = entry >= 1 ? 1 : (currentProgress - entry) / (1 - entry);
            const p = smooth(relative);
            point.set(activePose.x, activePose.y, activePose.z).lerp(INTAKE, p);
            active.current.position.copy(point);
            active.current.quaternion.copy(q);
          } else if (phase === 'lifting') {
            const p = smooth(progress(phaseStartedAt, liftDuration));
            active.current.position.lerpVectors(INTAKE, LIFT_TOP, p);
            active.current.quaternion.copy(q).slerp(identityQuaternion, p);
            if (liftCup.current) liftCup.current.position.y = active.current.position.y - R;
          } else if (phase === 'rolling') {
            const p = progress(phaseStartedAt, rollDuration);
            guidedPosition(activeIndex, p, point);
            active.current.position.copy(point);
            active.current.quaternion.copy(rollingQuaternion.setFromAxisAngle(axis, Math.PI * 2 * smooth(p)));
            if (liftCup.current) {
              // Retract the plunger smoothly down once the ball enters the curved delivery arch
              const retract = smooth((p - 0.22) / 0.72);
              liftCup.current.position.y = THREE.MathUtils.lerp(LIFT_TOP.y - R, INTAKE.y - R, retract);
            }
          }
        }
      }
      if (liftRod.current && liftCup.current) {
        const base = INTAKE.y - R - 0.03;
        const length = Math.max(0.01, liftCup.current.position.y - base);
        liftRod.current.position.y = base + length / 2;
        liftRod.current.scale.y = length;
      }
    } catch { reportFailure(); }
  });

  return <>
    {Array.from({ length: COUNT }, (_, id) => {
      const number = labels[id] ?? id + 1;
      return <group key={id} visible={false} ref={node => { groups.current[id] = node; }}>
        {validBall(number) && <BallMeshes number={number} resources={resources} />}
      </group>;
    })}
    {showActive && validBall(activeBall) && <group ref={active} visible={false}>
      <BallMeshes number={activeBall} resources={resources} />
    </group>}
    {/* Brushed-steel central rising lift plunger & gold cradle cup */}
    <mesh ref={liftRod} position={[0, INTAKE.y - R, 0]}>
      <cylinderGeometry args={[0.04, 0.04, 1, 16]} />
      <meshStandardMaterial color="#e2e8f0" metalness={0.92} roughness={0.18} />
    </mesh>
    <group ref={liftCup} position={[0, INTAKE.y - R, 0]}>
      <mesh>
        <cylinderGeometry args={[0.235, 0.175, 0.075, 28]} />
        <meshStandardMaterial color="#e0be70" metalness={0.9} roughness={0.2} />
      </mesh>
    </group>
    {drawn.slice(0, 7).map((number, i) => validBall(number) && (
      <group key={i} position={i === 6 ? BONUS : [MAIN_X, SLOT_Y[i], TRACK_Z]}>
        <BallMeshes number={number} resources={resources} />
      </group>
    ))}
  </>;
}

/** Explicitly wakes R3F rendering on phase or tab visibility transitions (Safari/iframe safety). */
function FrameWake({ phase, active }: { phase: MachinePhase; active?: boolean }) {
  const invalidate = useThree(state => state.invalidate);
  useEffect(() => {
    if (active !== false) invalidate();
  }, [phase, active, invalidate]);
  return null;
}

function Scene(props: SceneProps) {
  const resources = useBallResources();
  const selectedSet = useMemo(() => new Set(props.selectedNumbers ?? []), [props.selectedNumbers]);
  return <>
    <StudioEnvironment />
    <CameraRig />
    <FrameWake phase={props.phase} active={props.active} />
    <RendererGuard reportFailure={props.reportFailure} />
    <MachineStructure selectedSet={selectedSet} drawn={props.drawn} />
    <MechanicalAnimators phase={props.phase} drawnCount={props.drawn.length} />
    <MovingBalls {...props} resources={resources} />
  </>;
}

class SceneErrorBoundary extends Component<{ onError: () => void; children: React.ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() { return { failed: true }; }
  componentDidCatch() { this.props.onError(); }
  render() { return this.state.failed ? null : this.props.children; }
}

export default function DrawMachine3D(props: Props) {
  const { onFailure, phase, drawn, lang } = props;
  const failureCallback = useRef(onFailure);
  const reported = useRef(false);
  failureCallback.current = onFailure;
  const reportFailure = useCallback(() => {
    if (reported.current) return;
    reported.current = true;
    // Report outside a renderer callback or React commit; never restart the draw.
    queueMicrotask(() => failureCallback.current());
  }, []);
  const zh = lang === 'zh';
  const status = {
    ready: zh ? '準備就緒' : 'READY',
    mixing: zh ? '高速攪珠中' : 'MIXING',
    capturing: zh ? '球體入管' : 'CAPTURING',
    lifting: zh ? '升降棒升起' : 'LIFTING',
    rolling: zh ? '落槽展示' : 'ROLLING',
  }[phase];
  const main = drawn.slice(0, 6).filter(validBall).map(formatBall).join(' · ');
  const bonus = validBall(drawn[6]) ? formatBall(drawn[6]) : '—';
  const latest = drawn.length > 0 ? drawn[drawn.length - 1] : undefined;
  const announcement = validBall(latest)
    ? drawn.length === 7
      ? zh ? `特別號 ${formatBall(latest)}，全部七球已落槽。` : `Bonus ball ${formatBall(latest)}. All seven balls are in their slots.`
      : zh ? `第 ${drawn.length} 個正選號碼 ${formatBall(latest)} 已落槽。` : `Main ball ${drawn.length}, number ${formatBall(latest)}, is in its slot.`
    : '';
  const isLive = phase !== 'ready';

  return <div className={`dm3d-root ${isLive ? 'dm3d-live' : ''}`}>
    <div className="dm3d-stage">
      <div className="dm3d-caption" aria-hidden="true">
        <span className="dm3d-live-badge"><i />{isLive ? (zh ? '攪珠直播模擬' : 'LIVE DRAW SIM') : (zh ? '6/49 物理攪珠機' : '6/49 DRAW MACHINE')}</span>
        <span className="dm3d-unofficial">{zh ? '物理模擬 · 非官方' : 'SIMULATION · UNOFFICIAL'}</span>
      </div>
      <SceneErrorBoundary onError={reportFailure}>
        <Canvas
          aria-hidden="true"
          frameloop={props.active === false ? 'never' : 'always'}
          dpr={[1, 1.5]}
          gl={{
            antialias: true,
            alpha: false,
            powerPreference: 'high-performance',
            toneMapping: THREE.ACESFilmicToneMapping,
            toneMappingExposure: 1.12,
          }}
        >
          <Scene {...props} reportFailure={reportFailure} />
        </Canvas>
      </SceneErrorBoundary>
      <span className="dm3d-bonus-label" aria-hidden="true">{zh ? '特別號' : 'BONUS'}</span>
      <span className="dm3d-pedestal-label" aria-hidden="true">MARK SIX · 6 / 49</span>
    </div>
    <div className="dm3d-readout">
      <span className="dm3d-state"><span className={`dm3d-dot ${isLive ? 'dm3d-dot-live' : ''}`} aria-hidden="true" />{status}</span>
      <span className="dm3d-results">
        <span>{zh ? '正選' : 'MAIN'}</span> <b>{main || '—'}</b>
        <i aria-hidden="true" />
        <span className="dm3d-bonus-tag">{zh ? '特別號' : 'BONUS'}</span> <b className="dm3d-bonus-val">{bonus}</b>
      </span>
    </div>
    <span className="dm3d-sr-only" role="status" aria-live="polite" aria-atomic="true">{announcement}</span>
  </div>;
}
