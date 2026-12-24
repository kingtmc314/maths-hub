import {
  P,
  add,
  angleOf,
  mul,
  norm180,
  regularPolygon,
  unit,
  type Pt,
} from "@/lib/geo";
import { computePolygonMetrics } from "@/lib/geometryMath";
import type { Scene, SceneValues } from "@/lib/scenes";
import { DragPoint } from "@/components/geo/DragPoint";
import {
  AngleArc,
  Label,
  Point,
  Poly,
  Sector,
  Seg,
} from "@/components/geo/primitives";

const clampN = (n: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, n));
const TONES = ["blue", "coral", "mint", "amber", "violet"] as const;

/* ------------------------------------------------------------------ 1. interior sum */

const C1: Pt = [380, 268];

function InteriorSum({ values, onChange }: { values?: SceneValues; onChange?: (p: SceneValues) => void }) {
  const n = Math.round(clampN(values?.n ?? 6, 3, 36));
  const rot = values?.rot ?? 0;
  const pts = regularPolygon(n, C1[0], C1[1], 188, -90 + rot);
  const total = (n - 2) * 180;
  return (
    <>
      <Poly points={pts} />
      {pts.map((_, i) => {
        if (i < 2 || i > n - 1) return null;
        return (
          <g key={`tri-${i}`}>
            <Poly
              points={[pts[0], pts[i - 1], pts[i]]}
              at={2}
              fill={`rgba(${i % 2 ? "244,85,61" : "47,75,240"},0.08)`}
              tone={TONES[i % TONES.length]}
              w={n > 16 ? 0.9 : 1.4}
            />
            {i <= n - 2 ? (
              <Seg a={pts[0]} b={pts[i]} at={1} tone="violet" w={n > 16 ? 1.0 : 1.7} />
            ) : null}
          </g>
        );
      })}
      {n === 3 ? <Seg a={pts[0]} b={pts[2]} at={1} tone="violet" w={1.8} /> : null}

      <Label p={P(380, 496)} at={3} size={16} mono italic={false} tone="ink">
        {`${n} 邊形 → ${n - 3} 條對角線 → ${n - 2} 個三角形`}
      </Label>
      <Label p={P(380, 528)} at={4} size={22} tone="ink">
        {`(${n} − 2) × 180° = ${total}°`}
      </Label>

      {pts.map((p, i) => {
        if (n > 14 && i !== 0 && i % Math.ceil(n / 12) !== 0) {
          return <Point key={i} p={p} at={0} r={2.2} />;
        }
        const dir = angleOf(C1, p);
        const label = n <= 26 ? String.fromCharCode(65 + i) : `V${i + 1}`;
        return (
          <Point
            key={i}
            p={p}
            label={label}
            at={0}
            r={n > 14 ? 2.6 : 3.4}
            dx={20 * Math.cos((dir * Math.PI) / 180)}
            dy={20 * Math.sin((dir * Math.PI) / 180) + 4}
            anchor="middle"
          />
        );
      })}
      <DragPoint
        p={pts[0]}
        label=""
        r={12}
        onDrag={(x, y) => onChange?.({ rot: Math.round(angleOf(C1, [x, y]) + 90) })}
      />
    </>
  );
}

const interiorSum: Scene = {
  id: "interior-sum",
  title: "Sum of interior angles",
  zh: "多邊形內角和",
  caption: "從一個頂點拉對角線，把任意凸 n 邊形切成 (n−2) 個三角形",
  captionEn: "Diagonals from one vertex split any convex n-gon into (n − 2) triangles",
  intuitionZh: "從同一個頂點不能連給自己和左右兩鄰點（減 3 得對角線數），切出的三角形比對角線多 1 個，即 n − 2 個！此公式適用於**所有**凸多邊形（無需正多邊形）。",
  intuitionEn: "From one vertex you can draw (n − 3) diagonals, creating (n − 2) triangles. This works for ALL convex polygons, regular or not!",
  presets: [
    { id: "n5", labelZh: "n = 5", labelEn: "n = 5", values: { n: 5 }, step: 4 },
    { id: "n6", labelZh: "n = 6", labelEn: "n = 6", values: { n: 6 }, step: 4 },
    { id: "n12", labelZh: "n = 12", labelEn: "n = 12", values: { n: 12 }, step: 4 },
    { id: "n18", labelZh: "n = 18", labelEn: "n = 18", values: { n: 18 }, step: 4 },
    { id: "n24", labelZh: "n = 24", labelEn: "n = 24", values: { n: 24 }, step: 4 },
  ],
  viewBox: "0 0 760 554",
  params: [
    { id: "n", label: "邊數 n", labelEn: "Sides n", min: 3, max: 36, value: 6 },
    { id: "rot", label: "旋轉", min: 0, max: 360, value: 0, hidden: true },
  ],
  steps: [
    {
      title: "給定多邊形",
      titleEn: "Given convex n-gon",
      statement: (v) => {
        const n = Math.round(clampN(v.n ?? 6, 3, 36));
        return `給定一個凸 $${n}$ 邊形（$n = ${n}$）。拖動頂點可旋轉圖形，滑桿支援至 $n = 36$（實驗室支援任意 $n \\ge 3$）。`;
      },
      statementEn: (v) => {
        const n = Math.round(clampN(v.n ?? 6, 3, 36));
        return `Given a convex $${n}$-gon ($n = ${n}$). Drag vertex $A$ to rotate.`;
      },
      note: "凸多邊形的所有內角都小於 $180^\\circ$。",
    },
    {
      title: "由 A 拉對角線",
      titleEn: "Draw diagonals from A",
      statement: (v) => {
        const n = Math.round(clampN(v.n ?? 6, 3, 36));
        return `由頂點 $A$ 向所有不相鄰頂點作對角線，共得 $n - 3 = ${n - 3}$ 條對角線。`;
      },
      statementEn: (v) => {
        const n = Math.round(clampN(v.n ?? 6, 3, 36));
        return `From vertex $A$, draw diagonals to all non-adjacent vertices: $n - 3 = ${n - 3}$ diagonals.`;
      },
      reason: "construction",
    },
    {
      title: "三角剖分",
      titleEn: "Triangulation",
      statement: (v) => {
        const n = Math.round(clampN(v.n ?? 6, 3, 36));
        return `這 $${n - 3}$ 條對角線把凸 $${n}$ 邊形恰好分割成 $n - 2 = ${n - 2}$ 個不重疊三角形。`;
      },
      statementEn: (v) => {
        const n = Math.round(clampN(v.n ?? 6, 3, 36));
        return `These diagonals divide the $${n}$-gon into $n - 2 = ${n - 2}$ non-overlapping triangles.`;
      },
      reason: "construction",
    },
    {
      title: "每個三角形 180°",
      titleEn: "180° per triangle",
      statement: (v) => {
        const n = Math.round(clampN(v.n ?? 6, 3, 36));
        return `每個三角形內角和為 $180^\\circ$，合起來剛好鋪滿凸 $${n}$ 邊形的全部內角。`;
      },
      statementEn: (v) => {
        const n = Math.round(clampN(v.n ?? 6, 3, 36));
        return `Each triangle contributes $180^\\circ$, summing exactly to all interior angles of the $${n}$-gon.`;
      },
      reason: "∠ sum of Δ",
    },
    {
      title: "一般公式（任意凸多邊形）",
      titleEn: "General formula (any convex polygon)",
      statement: (v) => {
        const n = Math.round(clampN(v.n ?? 6, 3, 36));
        return `凸 $${n}$ 邊形內角和 $= (${n} - 2) \\times 180^\\circ = \\textcolor{#2f4bf0}{${(n - 2) * 180}^\\circ}$；一般式：$(n - 2) \\times 180^\\circ$。`;
      },
      statementEn: (v) => {
        const n = Math.round(clampN(v.n ?? 6, 3, 36));
        return `Interior angle sum $= (${n} - 2) \\times 180^\\circ = ${(n - 2) * 180}^\\circ$; in general, $(n - 2) \\times 180^\\circ$.`;
      },
      reason: "∠ sum of polygon",
      note: "此公式對**所有凸多邊形**皆成立，不限於正多邊形！",
    },
  ],
  Figure: InteriorSum,
};

/* ------------------------------------------------------------------ 2. exterior sum */

const C2: Pt = [310, 264];
const BASE5: Pt[] = [P(240, 110), P(420, 150), P(450, 330), P(300, 430), P(140, 300)];
const FAN: Pt = [630, 170];
const R_ACC = 85;

function isConvex(pts: Pt[]) {
  let sign = 0;
  for (let i = 0; i < pts.length; i++) {
    const a = pts[i];
    const b = pts[(i + 1) % pts.length];
    const c = pts[(i + 2) % pts.length];
    const cross = (b[0] - a[0]) * (c[1] - b[1]) - (b[1] - a[1]) * (c[0] - b[0]);
    if (Math.abs(cross) < 1e-6) return false;
    const s = Math.sign(cross);
    if (sign === 0) sign = s;
    else if (s !== sign) return false;
  }
  return true;
}

function roundTo360(vals: number[]): number[] {
  const out = vals.map(Math.floor);
  const rem = 360 - out.reduce((s, n) => s + n, 0);
  const order = vals
    .map((v, i) => ({ i, f: v - Math.floor(v) }))
    .sort((a, b) => b.f - a.f);
  for (let k = 0; k < rem; k++) out[order[k % order.length].i] += 1;
  return out;
}

function ExteriorSum({ values, onChange }: { values?: SceneValues; onChange?: (p: SceneValues) => void }) {
  const scale = clampN(values?.scale ?? 1, 0.8, 1.2);
  const verts: Pt[] = BASE5.map((base, i) => {
    const x = clampN(values?.[`x${i}`] ?? base[0], 100, 620);
    const y = clampN(values?.[`y${i}`] ?? base[1], 80, 470);
    return [C2[0] + (x - C2[0]) * scale, C2[1] + (y - C2[1]) * scale];
  });
  const exterior = verts.map((v, i) => {
    const prev = verts[(i + verts.length - 1) % verts.length];
    const next = verts[(i + 1) % verts.length];
    const inner = Math.abs(norm180(angleOf(v, next) - angleOf(v, prev)));
    return 180 - inner;
  });
  const shown = roundTo360(exterior);
  const extPts = verts.map((v, i) => add(v, mul(unit(verts[(i + verts.length - 1) % verts.length], v), 90)));

  let acc = -90;
  const wedges = exterior.map((e, i) => {
    const start = acc;
    acc += e;
    const a: Pt = [FAN[0] + R_ACC * Math.cos((start * Math.PI) / 180), FAN[1] + R_ACC * Math.sin((start * Math.PI) / 180)];
    const b: Pt = [FAN[0] + R_ACC * Math.cos(((start + e) * Math.PI) / 180), FAN[1] + R_ACC * Math.sin(((start + e) * Math.PI) / 180)];
    const m = start + e / 2;
    return {
      a,
      b,
      label: [FAN[0] + R_ACC * 0.68 * Math.cos((m * Math.PI) / 180), FAN[1] + R_ACC * 0.68 * Math.sin((m * Math.PI) / 180)] as Pt,
      tone: TONES[i % TONES.length],
    };
  });

  return (
    <>
      <Poly points={verts} />

      {verts.map((v, i) => (
        <Seg key={`ext-${i}`} a={v} b={extPts[i]} at={1 + i} tone="amber" w={2.4} dash="8 6" />
      ))}
      {verts.map((v, i) => (
        <AngleArc
          key={`ang-${i}`}
          v={v}
          a={extPts[i]}
          b={verts[(i + 1) % verts.length]}
          r={30}
          at={1 + i}
          tone="coral"
          label="e"
        />
      ))}

      {wedges.map((w, i) => (
        <Sector key={`w-${i}`} v={FAN} a={w.a} b={w.b} r={R_ACC} at={6} tone={w.tone} opacity={0.2} />
      ))}
      {wedges.map((w, i) => (
        <Label key={`wl-${i}`} p={w.label} at={6} size={10} mono italic={false} tone={w.tone}>
          {`${shown[i]}°`}
        </Label>
      ))}

      <Label p={P(630, 296)} at={6} size={12} anchor="middle" mono italic={false} tone="ink">
        {shown.map((e) => `${e}°`).join(" + ")}
      </Label>
      <Label p={P(630, 322)} at={7} size={18} anchor="middle" tone="ink">
        = 360°
      </Label>

      {verts.map((p, i) => (
        <Point
          key={i}
          p={p}
          label={String.fromCharCode(65 + i)}
          at={0}
          dx={i === 0 ? 0 : i === 1 ? 14 : i === 2 ? 14 : i === 3 ? 0 : -14}
          dy={i === 0 ? -16 : i === 3 ? 20 : 0}
          anchor={i === 0 || i === 3 ? "middle" : i < 3 ? "start" : "end"}
        />
      ))}
      <Label p={P(verts[0][0] + 14, verts[0][1] + 20)} at={0} size={10} mono italic={false} tone="blue" anchor="start">
        拖動頂點
      </Label>
      {verts.map((p, i) => (
        <DragPoint
          key={`drag-${i}`}
          p={p}
          label=""
          r={12}
          onDrag={(x, y) => {
            const sx = C2[0] + (x - C2[0]) / scale;
            const sy = C2[1] + (y - C2[1]) / scale;
            const stored = BASE5.map((base, j) => {
              const x0 = clampN(values?.[`x${j}`] ?? base[0], 100, 620);
              const y0 = clampN(values?.[`y${j}`] ?? base[1], 80, 470);
              return (j === i ? ([sx, sy] as Pt) : ([x0, y0] as Pt));
            });
            if (isConvex(stored)) onChange?.({ [`x${i}`]: sx, [`y${i}`]: sy });
          }}
        />
      ))}
    </>
  );
}

const exteriorSum: Scene = {
  id: "exterior-sum",
  title: "Sum of exterior angles",
  zh: "多邊形外角和",
  caption: "沿邊走一圈，總共轉了 360°（任意凸多邊形皆成立）",
  captionEn: "Walking once around any convex polygon turns through exactly 360°",
  intuitionZh: "想像開小車沿多邊形圍牆繞一圈回到出發點：每個轉角轉動的角度正是外角，走完一整圈車頭轉回原方向，總轉角必為 360°！",
  intuitionEn: "Drive a car all the way around the perimeter: each turn is an exterior angle, and returning to the starting heading always takes 360°.",
  viewBox: "0 0 760 554",
  params: [
    { id: "scale", label: "大小", labelEn: "Scale", min: 0.8, max: 1.2, step: 0.05, value: 1 },
    ...BASE5.flatMap((p, i) => [
      { id: `x${i}`, label: `x${i}`, min: 100, max: 620, value: p[0], hidden: true },
      { id: `y${i}`, label: `y${i}`, min: 80, max: 470, value: p[1], hidden: true },
    ]),
  ],
  steps: [
    {
      title: "給定凸五邊形",
      titleEn: "Given convex pentagon",
      statement: "$ABCDE$ 是一個不規則凸五邊形（$n = 5$）。拖動任何頂點，它會保持凸。",
      statementEn: "$ABCDE$ is a non-regular convex pentagon. Drag any vertex to reshape it.",
    },
    {
      title: "在 A 點轉向",
      titleEn: "Turn at A",
      statement: "延長 $EA$，外角 $e_1$ 就是由 $EA$ 方向轉到 $AB$ 所需的角度。",
      statementEn: "Extend $EA$ to expose exterior angle $e_1$.",
      reason: "ext. ∠ of polygon",
    },
    { title: "在 B 點轉向", titleEn: "Turn at B", statement: "延長 $AB$，標出外角 $e_2$。", statementEn: "Extend $AB$ to mark $e_2$." },
    { title: "在 C 點轉向", titleEn: "Turn at C", statement: "延長 $BC$，標出外角 $e_3$。", statementEn: "Extend $BC$ to mark $e_3$." },
    { title: "在 D 點轉向", titleEn: "Turn at D", statement: "延長 $CD$，標出外角 $e_4$。", statementEn: "Extend $CD$ to mark $e_4$." },
    { title: "在 E 點轉向", titleEn: "Turn at E", statement: "延長 $DE$，標出外角 $e_5$。五個外角全部標出。", statementEn: "Extend $DE$ to mark all five exterior angles." },
    {
      title: "搬到同一點",
      titleEn: "Assemble at one point",
      statement: "把五個外角平移到同一點，首尾相接剛好鋪滿一整圈 $360^\\circ$。",
      statementEn: "Translating all exterior angles to a single vertex completes a full $360^\\circ$ circle.",
      note: "無論邊數 $n$ 是 5 還是 100，外角和永遠是 $360^\\circ$！",
      reason: "ext. ∠ sum of polygon",
    },
    {
      title: "結論",
      titleEn: "Conclusion",
      statement: (v) => {
        const scale = clampN(v.scale ?? 1, 0.8, 1.2);
        const verts = BASE5.map((base, i) => {
          const x = clampN(v[`x${i}`] ?? base[0], 100, 620);
          const y = clampN(v[`y${i}`] ?? base[1], 80, 470);
          return [C2[0] + (x - C2[0]) * scale, C2[1] + (y - C2[1]) * scale] as Pt;
        });
        const vals = verts.map((p, i) => {
          const prev = verts[(i + verts.length - 1) % verts.length];
          const next = verts[(i + 1) % verts.length];
          return 180 - Math.abs(norm180(angleOf(p, next) - angleOf(p, prev)));
        });
        return `任何凸多邊形的外角和恆為 $360^\\circ$（此例：$${roundTo360(vals).join("^\\circ + ")}^\\circ = 360^\\circ$）。`;
      },
      statementEn: () => `For ANY convex polygon, the sum of exterior angles is always $360^\\circ$.`,
      reason: "ext. ∠ sum of polygon",
    },
  ],
  Figure: ExteriorSum,
};

/* ------------------------------------------------------------------ 3. regular polygon */

function RegularPolygons({ values, onChange }: { values?: SceneValues; onChange?: (p: SceneValues) => void }) {
  const n = Math.round(clampN(values?.n ?? 6, 3, 36));
  const rot = values?.rot ?? 0;
  const cx = 380;
  const cy = 248;
  const r = 166;
  const pts = regularPolygon(n, cx, cy, r, -90 + rot);
  const m = computePolygonMetrics(n);
  const v = pts[0];
  const prev = pts[n - 1];
  const next = pts[1];
  const out = add(v, mul(unit(prev, v), 64));
  const innerLabel = m.eachInterior.isInteger
    ? m.eachInterior.plain
    : `${m.eachInterior.plain} ≈ ${m.eachInterior.decimal.toFixed(1)}°`;
  const extLabel = m.eachExterior.isInteger
    ? m.eachExterior.plain
    : `${m.eachExterior.plain} ≈ ${m.eachExterior.decimal.toFixed(1)}°`;

  return (
    <>
      <Poly points={pts} tone="blue" w={1.9} fill="rgba(47,75,240,0.05)" />
      <AngleArc v={v} a={prev} b={next} r={42} tone="blue" label={m.eachInterior.plain} labelR={68} />
      <Seg a={v} b={out} tone="amber" w={2.2} dash="7 4" />
      <AngleArc v={v} a={out} b={next} r={34} tone="coral" label={m.eachExterior.plain} labelR={58} />
      <Label p={P(cx, cy + r + 36)} size={15} mono italic={false} tone="ink">
        {`正 ${n} 邊形（僅正多邊形各角相等）`}
      </Label>
      <Label p={P(cx, cy + r + 66)} size={17} tone="ink">
        {`每個內角 ${innerLabel}  ·  每個外角 ${extLabel}`}
      </Label>
      <Label p={P(34, 28)} size={10.5} mono italic={false} tone="muted" anchor="start">
        拖動頂點旋轉 · 點「多邊形實驗室」可輸入任意 n 及反推邊數
      </Label>
      <DragPoint
        p={v}
        label=""
        r={12}
        onDrag={(x, y) => onChange?.({ rot: Math.round(angleOf([cx, cy], [x, y]) + 90) })}
      />
    </>
  );
}

const regular: Scene = {
  id: "regular",
  title: "Regular polygons",
  zh: "正多邊形",
  caption: "每個內角、外角以最簡分數表示（支援至 n = 36；實驗室支援任意 n ≥ 3）",
  captionEn: "Exact fractional interior & exterior angles (regular polygons only)",
  intuitionZh: "DSE 求正多邊形邊數的黃金捷徑：不要死背內角公式！先用 180° − 內角 算出外角，再用 360° ÷ 外角 一秒求出 n！",
  intuitionEn: "HKDSE speed trick: don't solve the interior-angle fraction directly—find exterior angle = 180° − interior, then n = 360° ÷ exterior!",
  presets: [
    { id: "n6", labelZh: "n = 6", labelEn: "n = 6", values: { n: 6 }, step: 3 },
    { id: "n7", labelZh: "n = 7 (分數)", labelEn: "n = 7 (fraction)", values: { n: 7 }, step: 3 },
    { id: "n15", labelZh: "n = 15", labelEn: "n = 15", values: { n: 15 }, step: 3 },
    { id: "n18", labelZh: "n = 18", labelEn: "n = 18", values: { n: 18 }, step: 3 },
    { id: "n24", labelZh: "n = 24", labelEn: "n = 24", values: { n: 24 }, step: 3 },
    { id: "n36", labelZh: "n = 36", labelEn: "n = 36", values: { n: 36 }, step: 3 },
  ],
  viewBox: "0 0 760 554",
  params: [
    { id: "n", label: "邊數 n", labelEn: "Sides n", min: 3, max: 36, value: 6 },
    { id: "rot", label: "旋轉", min: 0, max: 360, value: 0, hidden: true },
  ],
  steps: [
    {
      title: "正 n 邊形定義",
      titleEn: "Regular n-gon",
      statement: (v) => `正 $${Math.round(clampN(v.n ?? 6, 3, 36))}$ 邊形：所有邊等長，所有內角相等、所有外角相等。`,
      statementEn: (v) => `A regular $${Math.round(clampN(v.n ?? 6, 3, 36))}$-gon has all sides equal and all interior/exterior angles equal.`,
      note: "注意：只有「正多邊形」才可以把總和除以 $n$ 求單一內角或外角！",
    },
    {
      title: "每個內角（僅正多邊形）",
      titleEn: "Each interior angle (regular only)",
      statement: (v) => {
        const m = computePolygonMetrics(clampN(v.n ?? 6, 3, 36));
        const approx = m.eachInterior.isInteger ? "" : ` \\approx ${m.eachInterior.decimal.toFixed(2)}^\\circ`;
        return `$n = ${m.n}$：每個內角 $= \\dfrac{(${m.n} - 2) \\times 180^\\circ}{${m.n}} = \\textcolor{#2f4bf0}{${m.eachInterior.latex}${approx}}$。`;
      },
      statementEn: (v) => {
        const m = computePolygonMetrics(clampN(v.n ?? 6, 3, 36));
        const approx = m.eachInterior.isInteger ? "" : ` \\approx ${m.eachInterior.decimal.toFixed(2)}^\\circ`;
        return `$n = ${m.n}$: each interior angle $= \\dfrac{(${m.n} - 2) \\times 180^\\circ}{${m.n}} = \\textcolor{#2f4bf0}{${m.eachInterior.latex}${approx}}$.`;
      },
      reason: "∠ sum of polygon",
    },
    {
      title: "每個外角（僅正多邊形）",
      titleEn: "Each exterior angle (regular only)",
      statement: (v) => {
        const m = computePolygonMetrics(clampN(v.n ?? 6, 3, 36));
        const approx = m.eachExterior.isInteger ? "" : ` \\approx ${m.eachExterior.decimal.toFixed(2)}^\\circ`;
        return `每個外角 $= \\dfrac{360^\\circ}{${m.n}} = \\textcolor{#f4553d}{${m.eachExterior.latex}${approx}}$，與內角互補（合共 $180^\\circ$）。`;
      },
      statementEn: (v) => {
        const m = computePolygonMetrics(clampN(v.n ?? 6, 3, 36));
        const approx = m.eachExterior.isInteger ? "" : ` \\approx ${m.eachExterior.decimal.toFixed(2)}^\\circ`;
        return `Each exterior angle $= \\dfrac{360^\\circ}{${m.n}} = \\textcolor{#f4553d}{${m.eachExterior.latex}${approx}}$, supplementary to the interior angle.`;
      },
      reason: "ext. ∠ sum of polygon",
    },
    {
      title: "一般公式與對稱性",
      titleEn: "General formulas & symmetry",
      statement: "僅正 $n$ 邊形：每個內角 $= \\dfrac{(n - 2)\\times 180^\\circ}{n}$，每個外角 $= \\dfrac{360^\\circ}{n}$，並有 $n$ 條反射對稱軸及 $n$ 折旋轉對稱。",
      statementEn: "For regular $n$-gons only: interior $= \\dfrac{(n-2)\\times 180^\\circ}{n}$, exterior $= \\dfrac{360^\\circ}{n}$, with $n$ axes of reflectional symmetry and order-$n$ rotational symmetry.",
      reason: "regular polygon",
      note: "切換到「✦ 多邊形實驗室 & 反推」可輸入任意 $n$（如 $n = 18, 24, 36, 100$）或由角度反推 $n$！",
    },
  ],
  Figure: RegularPolygons,
};

export const polygonScenes: Scene[] = [interiorSum, exteriorSum, regular];

export { exteriorSum as EXTERIOR_SCENE };
