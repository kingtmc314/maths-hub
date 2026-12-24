import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { Play, Pause, RotateCcw } from 'lucide-react';
import { cn, ln, methodFor } from '../lib/solver';
import { useLanguage } from '../i18n';

export default function Solid({ input, externalSweep = null }) {
  const { t } = useLanguage();
  const host = useRef(null);
  const api = useRef(null);
  const [error, setError] = useState(false);
  const [sweep, setSweep] = useState(1);
  const [playing, setPlaying] = useState(false);
  const [speed, setSpeed] = useState(1);
  const [orbit, setOrbit] = useState(false);
  const orbitRef = useRef(false);

  useEffect(() => {
    orbitRef.current = orbit;
  }, [orbit]);

  useEffect(() => {
    let id, last;
    function frame(time) {
      if (last && playing) {
        setSweep((x) => {
          const next = x + ((time - last) / 6000) * speed;
          if (next >= 1) {
            setPlaying(false);
            return 1;
          }
          return next;
        });
      }
      last = time;
      id = requestAnimationFrame(frame);
    }
    if (playing) id = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(id);
  }, [playing, speed]);

  useEffect(() => {
    const box = host.current;
    if (!box) return;
    setError(false);
    let renderer, raf, controls, observer;
    const scene = new THREE.Scene();
    scene.background = new THREE.Color('#f4f7f5');

    try {
      renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false });
      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
      box.appendChild(renderer.domElement);

      const camera = new THREE.PerspectiveCamera(40, 1, 0.01, 1000);
      const a = cn(input.a);
      const b = cn(input.b);
      const offset = cn(input.axisValue || '0');
      const vertical = ['y-axis', 'x=h'].includes(input.axis);
      const varY = input.variable === 'y';
      const isParallel = varY ? vertical : !vertical; // disk/washer vs shell
      if (!Number.isFinite(a) || !Number.isFinite(b) || !Number.isFinite(offset) || a >= b) {
        throw new Error('invalid');
      }

      // Sample slightly inset from endpoints so convergent improper endpoints (e.g. 1/sqrt(x) at 0) still render cleanly
      const eps = (b - a) * 1e-4;
      const samples = Array.from({ length: 65 }, (_, i) => {
        const tFrac = i / 64;
        const v = a + eps + (b - a - 2 * eps) * tFrac;
        const f = ln(input.f, v, input.variable);
        const g = ln(input.g || '0', v, input.variable);
        return { v, f, g };
      });
      if (samples.some((p) => !Number.isFinite(p.f) || !Number.isFinite(p.g))) {
        throw new Error('invalid');
      }

      // Clamp extreme values for visual stability
      const clampY = (y) => Math.max(-25, Math.min(25, y));
      const cleanSamples = samples.map((p) => {
        const f = clampY(p.f);
        const g = clampY(p.g);
        if (isParallel) {
          // True disk / washer geometry: clamp inner radius to 0 when f and g straddle the rotation axis!
          const df = f - offset;
          const dg = g - offset;
          const R = Math.max(Math.abs(df), Math.abs(dg));
          const r = df * dg <= 0 ? 0 : Math.min(Math.abs(df), Math.abs(dg));
          return { v: p.v, f, g, outer: R, inner: r };
        }
        // Shell geometry: revolve vertical/horizontal segment [min(f,g), max(f,g)] around axis
        return { v: p.v, f, g, top: Math.max(f, g), bot: Math.min(f, g) };
      });

      function pointParallel(v, radius, theta) {
        if (vertical) {
          // variable === 'y', axis x = offset
          return new THREE.Vector3(offset + radius * Math.cos(theta), v, radius * Math.sin(theta));
        }
        // variable === 'x', axis y = offset
        return new THREE.Vector3(v, offset + radius * Math.cos(theta), radius * Math.sin(theta));
      }

      function pointShell(v, dep, theta) {
        const rad = v - offset;
        if (vertical) {
          // variable === 'x', axis x = offset
          return new THREE.Vector3(offset + rad * Math.cos(theta), dep, rad * Math.sin(theta));
        }
        // variable === 'y', axis y = offset
        return new THREE.Vector3(dep, offset + rad * Math.cos(theta), rad * Math.sin(theta));
      }

      const bound = new THREE.Box3();
      for (const p of cleanSamples) {
        for (let j = 0; j < 4; j++) {
          const th = (j * Math.PI) / 2;
          if (isParallel) {
            bound.expandByPoint(pointParallel(p.v, p.outer, th));
            bound.expandByPoint(pointParallel(p.v, p.inner, th));
          } else {
            bound.expandByPoint(pointShell(p.v, p.top, th));
            bound.expandByPoint(pointShell(p.v, p.bot, th));
          }
        }
      }
      const center = bound.getCenter(new THREE.Vector3());
      const size = Math.max(...bound.getSize(new THREE.Vector3()).toArray(), 1);

      camera.position.copy(center).add(new THREE.Vector3(size * 1.65, size * 1.25, size * 1.95));
      controls = new OrbitControls(camera, renderer.domElement);
      controls.target.copy(center);
      controls.enableDamping = true;
      controls.dampingFactor = 0.08;
      controls.minDistance = size * 0.45;
      controls.maxDistance = size * 8;
      controls.update();

      scene.add(new THREE.HemisphereLight(0xffffff, 0x9cb8a8, 2.7));
      const light = new THREE.DirectionalLight(0xffffff, 2.8);
      light.position.set(5, 8, 6);
      scene.add(light);

      const group = new THREE.Group();
      scene.add(group);
      const material = new THREE.MeshStandardMaterial({
        color: '#2d7a68',
        roughness: 0.34,
        metalness: 0.08,
        transparent: true,
        opacity: 0.82,
        side: THREE.DoubleSide,
      });

      function build(amount) {
        while (group.children.length) {
          const child = group.children.pop();
          child.geometry?.dispose();
        }
        const vertices = [];
        const indices = [];
        const steps = 48;
        const thetaMax = Math.max(0.002, amount) * Math.PI * 2;

        const ptA = (p, th) => (isParallel ? pointParallel(p.v, p.outer, th) : pointShell(p.v, p.top, th));
        const ptB = (p, th) => (isParallel ? pointParallel(p.v, p.inner, th) : pointShell(p.v, p.bot, th));

        function addSurface(getter) {
          const start = vertices.length / 3;
          for (let i = 0; i < cleanSamples.length; i++) {
            for (let j = 0; j <= steps; j++) {
              const q = getter(cleanSamples[i], (j / steps) * thetaMax);
              vertices.push(q.x, q.y, q.z);
            }
          }
          for (let i = 0; i < cleanSamples.length - 1; i++) {
            for (let j = 0; j < steps; j++) {
              const u = start + i * (steps + 1) + j;
              indices.push(u, u + 1, u + steps + 1, u + 1, u + steps + 2, u + steps + 1);
            }
          }
        }

        // Outer / top surface
        addSurface(ptA);
        // Inner / bottom surface (only needed if inner > 0 or shell mode)
        const hasInner = !isParallel || cleanSamples.some((p) => p.inner > 1e-6);
        if (hasInner) addSurface(ptB);

        // End caps at t = 0 and t = N
        function addCap(tIndex) {
          const p = cleanSamples[tIndex];
          const start = vertices.length / 3;
          for (let j = 0; j <= steps; j++) {
            const th = (j / steps) * thetaMax;
            const q1 = ptA(p, th);
            const q2 = ptB(p, th);
            vertices.push(q1.x, q1.y, q1.z, q2.x, q2.y, q2.z);
          }
          for (let j = 0; j < steps; j++) {
            const u = start + 2 * j;
            indices.push(u, u + 1, u + 2, u + 1, u + 3, u + 2);
          }
        }
        addCap(0);
        addCap(cleanSamples.length - 1);

        // Cutaway cross-section faces when sweep < 1
        if (amount < 0.999) {
          for (const theta of [0, thetaMax]) {
            const start = vertices.length / 3;
            for (const p of cleanSamples) {
              const q1 = ptA(p, theta);
              const q2 = ptB(p, theta);
              vertices.push(q1.x, q1.y, q1.z, q2.x, q2.y, q2.z);
            }
            for (let i = 0; i < cleanSamples.length - 1; i++) {
              const u = start + 2 * i;
              indices.push(u, u + 1, u + 2, u + 1, u + 3, u + 2);
            }
          }
        }

        const geom = new THREE.BufferGeometry();
        geom.setAttribute('position', new THREE.Float32BufferAttribute(vertices, 3));
        geom.setIndex(indices);
        geom.computeVertexNormals();
        group.add(new THREE.Mesh(geom, material));
      }

      build(externalSweep ?? sweep);

      // XYZ Axes + Rotation Axis
      const axisLength = size * 0.95;
      const axisBase = new THREE.Vector3(0, 0, 0);
      const colors = ['#0f766e', '#d97706', '#6366f1'];
      ['X', 'Y', 'Z'].forEach((label, i) => {
        const end = new THREE.Vector3();
        end.setComponent(i, axisLength);
        const geom = new THREE.BufferGeometry().setFromPoints([axisBase, end]);
        scene.add(new THREE.Line(geom, new THREE.LineBasicMaterial({ color: colors[i] })));
        const c = document.createElement('canvas');
        c.width = 128;
        c.height = 128;
        const ctx = c.getContext('2d');
        ctx.font = 'bold 70px sans-serif';
        ctx.fillStyle = colors[i];
        ctx.textAlign = 'center';
        ctx.fillText(label, 64, 88);
        const texture = new THREE.CanvasTexture(c);
        const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: texture, depthTest: false }));
        sprite.position.copy(end).addScalar(size * 0.03);
        sprite.scale.setScalar(size * 0.14);
        scene.add(sprite);
      });

      const rotStart = vertical
        ? new THREE.Vector3(offset, center.y - size * 0.75, 0)
        : new THREE.Vector3(center.x - size * 0.75, offset, 0);
      const rotEnd = vertical
        ? new THREE.Vector3(offset, center.y + size * 0.75, 0)
        : new THREE.Vector3(center.x + size * 0.75, offset, 0);
      const rotGeom = new THREE.BufferGeometry().setFromPoints([rotStart, rotEnd]);
      const line = new THREE.Line(
        rotGeom,
        new THREE.LineDashedMaterial({ color: '#dc2626', dashSize: size * 0.04, gapSize: size * 0.025 })
      );
      line.computeLineDistances();
      scene.add(line);

      api.current = { build };
      const resize = () => {
        const w = box.clientWidth || 400;
        const h = box.clientHeight || 300;
        renderer.setSize(w, h, false);
        camera.aspect = w / h;
        camera.updateProjectionMatrix();
      };
      observer = new ResizeObserver(resize);
      observer.observe(box);
      resize();

      const draw = () => {
        controls.autoRotate = orbitRef.current;
        controls.autoRotateSpeed = 1.0;
        controls.update();
        renderer.render(scene, camera);
        raf = requestAnimationFrame(draw);
      };
      draw();
    } catch {
      setError(true);
      renderer?.domElement?.remove();
    }

    return () => {
      cancelAnimationFrame(raf);
      observer?.disconnect();
      controls?.dispose();
      scene.traverse((o) => {
        o.geometry?.dispose();
        if (o.material) {
          const mats = Array.isArray(o.material) ? o.material : [o.material];
          for (const m of mats) {
            m.map?.dispose();
            m.dispose();
          }
        }
      });
      renderer?.dispose();
      renderer?.domElement?.remove();
      api.current = null;
    };
  }, [input.f, input.g, input.a, input.b, input.axis, input.axisValue, input.variable]);

  useEffect(() => {
    api.current?.build(externalSweep ?? sweep);
  }, [externalSweep, sweep]);

  return (
    <div className="solid-component">
      <div className="solid-canvas" ref={host} aria-label={t('solidTitle')}>
        {error && <p className="solid-error">{t('webglError')}</p>}
      </div>
      <div className="solid-footer">
        <div className="control-line">
          <button
            className="icon-button"
            onClick={() => {
              if (sweep >= 1) setSweep(0);
              setPlaying(!playing);
            }}
            aria-label={t(playing ? 'pause' : 'play')}
          >
            {playing ? <Pause size={15} /> : <Play size={15} />}
          </button>
          <button
            className="icon-button"
            onClick={() => {
              setSweep(0);
              setPlaying(true);
            }}
            aria-label={t('replay')}
          >
            <RotateCcw size={14} />
          </button>
          <input
            type="range"
            min="0"
            max="1"
            step="0.01"
            value={sweep}
            aria-label={t('sweep')}
            onChange={(e) => {
              setPlaying(false);
              setSweep(Number(e.target.value));
            }}
          />
          <span className="mono">{Math.round(sweep * 100)}%</span>
          <div className="sweep-buttons">
            {[0.25, 0.5, 0.75, 1].map((v) => (
              <button
                key={v}
                className={Math.abs(sweep - v) < 0.01 ? 'selected' : ''}
                onClick={() => {
                  setPlaying(false);
                  setSweep(v);
                }}
              >
                {v * 100}%
              </button>
            ))}
            <button className={orbit ? 'selected' : ''} onClick={() => setOrbit(!orbit)}>
              {t('rotate')}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
