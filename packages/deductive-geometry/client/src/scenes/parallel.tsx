import { P, intersect, mid, rad, type Pt } from "@/lib/geo";
import type { Scene, SceneValues } from "@/lib/scenes";
import { DragPoint } from "@/components/geo/DragPoint";
import {
  AngleArc,
  Arc,
  Label,
  Morph,
  Par,
  Point,
  RA,
  Seg,
  Ticks,
} from "@/components/geo/primitives";
import { arcPath } from "@/lib/geo";

const A = P(90, 170);
const B = P(670, 170);
const C = P(90, 350);
const D = P(670, 350);
const E0 = P(300, 55);
const F = P(525, 465);
const clampN = (n: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, n));

function angleAt(v: readonly [number, number], p: readonly [number, number], q: readonly [number, number]) {
  const a1 = Math.atan2(p[1] - v[1], p[0] - v[0]);
  const a2 = Math.atan2(q[1] - v[1], q[0] - v[0]);
  let d = (Math.abs(a1 - a2) * 180) / Math.PI;
  if (d > 180) d = 360 - d;
  return Math.round(d);
}

const E = E0;
const Pt = intersect(A, B, E, F);
const Q = intersect(C, D, E, F);

/** Transversal through a fixed P on AB, tilted theta below the horizontal. */
function transversal(theta: number) {
  const cot = Math.cos(rad(theta)) / Math.sin(rad(theta));
  const PP: Pt = P(300, 170);
  return {
    E: P(PP[0] - 115 * cot, 55) as Pt,
    PP,
    QQ: P(PP[0] + 180 * cot, 350) as Pt,
    F: P(PP[0] + 295 * cot, 465) as Pt,
  };
}

/* ------------------------------------------------------------------ 1. corresponding */
function Corresponding({ values, onChange }: { values?: SceneValues; onChange?: (p: SceneValues) => void }) {
  const ex = clampN(values?.ex ?? E0[0], 160, 600);
  const E: [number, number] = [ex, 55];
  const PP = intersect(A, B, E, F);
  const QQ = intersect(C, D, E, F);
  const dx = QQ[0] - PP[0];
  const dy = QQ[1] - PP[1];
  const deg = angleAt(PP, B, F);
  return (
    <>
      <Seg a={A} b={B} />
      <Seg a={C} b={D} />
      <Seg a={E} b={F} />
      <Par a={A} b={PP} at={0} n={1} />
      <Par a={C} b={QQ} at={0} n={1} />
      <AngleArc v={PP} a={B} b={F} r={46} at={1} tone="coral" label="a" />
      <AngleArc v={QQ} a={D} b={F} r={46} at={2} tone="blue" label="b" />
      <Morph at={3} to={`translate(${dx}px, ${dy}px)`} dur={1.05} opacity={0.85}>
        <AngleArc v={PP} a={B} b={F} r={46} at={0} tone="amber" w={3.4} showLabel={false} />
      </Morph>
      <Label p={P(300, 268)} at={3} size={11} mono italic={false} tone="amber">
        平移 translate
      </Label>
      <Label p={P(380, 478)} at={4} size={24} tone="ink">
        {`∠BPF = ∠DQF = ${deg}°`}
      </Label>
      <Label p={P(ex + 16, 44)} at={0} size={10} mono tone="ink" anchor="start">
        拖動
      </Label>
      <Point p={A} label="A" at={0} dx={-8} dy={8} anchor="end" />
      <Point p={B} label="B" at={0} dx={8} dy={8} />
      <Point p={C} label="C" at={0} dx={-8} dy={10} anchor="end" />
      <Point p={D} label="D" at={0} dx={8} dy={10} />
      <Point p={PP} label="P" at={0} dx={-12} dy={-10} anchor="end" />
      <Point p={QQ} label="Q" at={0} dx={-12} dy={14} anchor="end" />
      <DragPoint
        p={E}
        label="E"
        dy={-16}
        onDrag={(x) => onChange?.({ ex: clampN(x, 160, 600) })}
      />
    </>
  );
}

const corresponding: Scene = {
  id: "corresponding",
  title: "Corresponding angles",
  zh: "同位角",
  caption: "把上方的角平移到下方，完全重合",
  captionEn: "Slide the upper angle down the transversal — it lands identically",
  intuitionZh: "口訣「F 字形 = 同位角相等」：想像截線是電梯軌道，把 P 點的角搭電梯直落 Q 點，形狀絲毫不變！",
  intuitionEn: "Think of the letter F: slide the upper angle down the transversal like an elevator — it coincides identically!",
  presets: [
    { id: "acute", labelZh: "銳角 62°", labelEn: "Acute 62°", values: { ex: 300 }, step: 4 },
    { id: "right", labelZh: "垂直 90°", labelEn: "Perp 90°", values: { ex: 525 }, step: 4 },
    { id: "obtuse", labelZh: "鈍角 108°", labelEn: "Obtuse 108°", values: { ex: 590 }, step: 4 },
  ],
  params: [{ id: "ex", label: "截線位置", min: 160, max: 600, value: 300 }],
  steps: [
    {
      title: "給定圖形",
      statement: "AB ∥ CD，截線 EF 分別與兩條平行線交於 P、Q。拖動 E 可轉動截線。",
      note: "圖中的 » 記號表示 AB 與 CD 平行。",
    },
    {
      title: "上方的一個角",
      statement: (v) => {
        const ex = clampN(v.ex ?? 300, 160, 600);
        const E: [number, number] = [ex, 55];
        const PP = intersect(A, B, E, F);
        return `在 P 點，∠BPF = a = ${angleAt(PP, B, F)}°，位於截線右側、AB 下方。`;
      },
    },
    {
      title: "下方對應位置",
      statement: (v) => {
        const ex = clampN(v.ex ?? 300, 160, 600);
        const E: [number, number] = [ex, 55];
        const QQ = intersect(C, D, E, F);
        return `在 Q 點，∠DQF = b = ${angleAt(QQ, D, F)}°，與 ∠BPF 位置相同。`;
      },
    },
    {
      title: "平移比較",
      statement: "把 ∠BPF 沿截線平移到 Q，兩條邊分別與 QD、QF 重合，角亦完全重合。",
      note: "平移不改變角的大小，所以 a = b。",
    },
    {
      title: "結論",
      statement: "兩平行線被截線所截，同位角相等。",
      reason: "corr. ∠s, AB ∥ CD",
      note: "逆定理：若同位角相等，則 AB ∥ CD（corr. ∠s equal ⇒ ∥）。",
    },
  ],
  Figure: Corresponding,
};
/* ------------------------------------------------------------------ 2. alternate */

const M = mid(Pt, Q);

function Alternate({ values, onChange }: { values?: SceneValues; onChange?: (p: SceneValues) => void }) {
  const ang = clampN(values?.ang ?? 55, 40, 120);
  const { E, PP, QQ, F } = transversal(ang);
  return (
    <>
      <Seg a={A} b={B} />
      <Seg a={C} b={D} />
      <Seg a={E} b={F} />
      <Par a={A} b={PP} at={0} n={1} />
      <Par a={C} b={QQ} at={0} n={1} />

      <AngleArc v={PP} a={B} b={QQ} r={50} at={1} tone="coral" label="a" />
      <AngleArc v={QQ} a={C} b={PP} r={50} at={2} tone="blue" label="b" />

      <Morph
        at={3}
        from="rotate(0deg)"
        to="rotate(180deg)"
        origin={`${mid(PP, QQ)[0]}px ${mid(PP, QQ)[1]}px`}
        dur={1.15}
        opacity={0.85}
      >
        <AngleArc v={PP} a={B} b={QQ} r={50} at={0} tone="amber" w={3.4} showLabel={false} />
      </Morph>
      <Point p={mid(PP, QQ)} at={3} r={2.6} tone="amber" />
      <Label p={P(mid(PP, QQ)[0] + 12, mid(PP, QQ)[1] - 12)} at={3} size={11} mono italic={false} tone="amber">
        旋轉 180°
      </Label>

      <Label p={P(372, 500)} at={4} size={21} tone="ink">
        {`∠BPQ = ∠CQP = ${ang}°`}
      </Label>

      <Point p={A} label="A" at={0} dx={-8} dy={8} anchor="end" />
      <Point p={B} label="B" at={0} dx={8} dy={8} />
      <Point p={C} label="C" at={0} dx={-8} dy={10} anchor="end" />
      <Point p={D} label="D" at={0} dx={8} dy={10} />
      <Point p={E} label="E" at={0} dx={0} dy={-14} anchor="middle" />
      <Point p={F} label="F" at={0} dx={12} dy={10} anchor="start" />
      <Point p={PP} label="P" at={0} dx={-12} dy={-10} anchor="end" />
      <Point p={QQ} label="Q" at={0} dx={-12} dy={14} anchor="end" />
      <Label p={P(E[0] + 16, 44)} at={0} size={10} mono tone="ink" anchor="start">
        拖動
      </Label>
      <DragPoint
        p={E}
        label=""
        r={11}
        onDrag={(x) => {
          const next = (Math.atan2(115, 300 - x) * 180) / Math.PI;
          onChange?.({ ang: clampN(Math.round(next), 40, 120) });
        }}
      />
    </>
  );
}

const alternate: Scene = {
  id: "alternate",
  title: "Alternate angles",
  zh: "內錯角",
  caption: "繞 PQ 中點旋轉 180°，兩角重合",
  captionEn: "Rotate 180° around the midpoint of PQ — the Z-angles coincide",
  intuitionZh: "口訣「Z 字形 = 內錯角相等」：在兩條平行線中間、截線左右兩側，繞中點反轉 180° 剛好重疊。",
  intuitionEn: "Look for a Z-shape between the parallels: a 180° half-turn around PQ's midpoint maps one angle straight onto the other.",
  presets: [
    { id: "a55", labelZh: "55°", labelEn: "55°", values: { ang: 55 }, step: 4 },
    { id: "a90", labelZh: "90°", labelEn: "90°", values: { ang: 90 }, step: 4 },
    { id: "a120", labelZh: "120°", labelEn: "120°", values: { ang: 120 }, step: 4 },
  ],
  params: [{ id: "ang", label: "截線角度", min: 40, max: 120, value: 55, unit: "°" }],
  steps: [
    {
      title: "給定圖形",
      statement: "AB ∥ CD，截線 EF 交兩線於 P、Q，形成 Z 字形的內錯角。拖動 E 或滑桿可轉動截線。",
    },
    {
      title: "左上方的內角",
      statement: (v) => `∠BPQ = a = ${Math.round(v.ang ?? 55)}°，在兩平行線之間、截線的右側。`,
    },
    {
      title: "右下方的內角",
      statement: (v) => `∠CQP = b = ${Math.round(v.ang ?? 55)}°，在兩平行線之間、截線的左側，與 ∠BPQ 在截線的兩側。`,
    },
    {
      title: "半轉比較",
      statement: "以 PQ 的中點為中心，把 ∠BPQ 旋轉 180°，兩條邊分別與 QC、QP 重合。",
      note: "半轉（旋轉 180°）保持角的大小不變。",
    },
    {
      title: "結論",
      statement: "兩平行線被截線所截，內錯角相等。",
      reason: "alt. ∠s, AB ∥ CD",
      note: "逆定理：若內錯角相等，則 AB ∥ CD（alt. ∠s equal ⇒ ∥）。",
    },
  ],
  Figure: Alternate,
};

/* ------------------------------------------------------------------ 3. interior */

function Interior({ values, onChange }: { values?: SceneValues; onChange?: (p: SceneValues) => void }) {
  const ang = clampN(values?.ang ?? 55, 40, 120);
  const { E, PP, QQ, F } = transversal(ang);
  return (
    <>
      <Seg a={A} b={B} />
      <Seg a={C} b={D} />
      <Seg a={E} b={F} />
      <Par a={A} b={PP} at={0} n={1} />
      <Par a={C} b={QQ} at={0} n={1} />

      <AngleArc v={PP} a={B} b={QQ} r={44} at={1} tone="coral" label="a" />
      <AngleArc v={QQ} a={D} b={PP} r={58} at={2} tone="blue" label="b" />
      <AngleArc v={QQ} a={C} b={PP} r={36} at={3} tone="coral" label="a" labelR={52} />
      <Arc d={arcPath(QQ, 78, 180, 180)} at={4} tone="mint" w={1.5} />
      <Label p={P(380, 478)} at={5} size={24} tone="ink">
        {`${ang}° + ${180 - ang}° = 180°`}
      </Label>

      <Point p={A} label="A" at={0} dx={-8} dy={8} anchor="end" />
      <Point p={B} label="B" at={0} dx={8} dy={8} />
      <Point p={C} label="C" at={0} dx={-8} dy={10} anchor="end" />
      <Point p={D} label="D" at={0} dx={8} dy={10} />
      <Point p={E} label="E" at={0} dx={0} dy={-14} anchor="middle" />
      <Point p={F} label="F" at={0} dx={0} dy={16} anchor="middle" />
      <Point p={PP} label="P" at={0} dx={-12} dy={-10} anchor="end" />
      <Point p={QQ} label="Q" at={0} dx={-12} dy={14} anchor="end" />
      <Label p={P(E[0] + 16, 44)} at={0} size={10} mono tone="ink" anchor="start">
        拖動
      </Label>
      <DragPoint
        p={E}
        label=""
        r={11}
        onDrag={(x) => {
          const next = (Math.atan2(115, 300 - x) * 180) / Math.PI;
          onChange?.({ ang: clampN(Math.round(next), 40, 120) });
        }}
      />
    </>
  );
}

const interior: Scene = {
  id: "interior",
  title: "Interior angles on the same side",
  zh: "同旁內角",
  caption: "C 字形的兩個內角互補",
  captionEn: "C-shape interior angles on the same side always sum to 180°",
  intuitionZh: "口訣「C 字形 / U 字形 = 同旁內角互補（加埋 180°）」：不要和 F/Z 搞亂，C 字形兩角通常一銳一鈍，相加才是 180°！",
  intuitionEn: "Look for a C-shape on one side of the transversal: they are NOT equal in general—they add up to 180°!",
  presets: [
    { id: "a55", labelZh: "55° + 125°", labelEn: "55° + 125°", values: { ang: 55 }, step: 5 },
    { id: "a90", labelZh: "90° + 90°", labelEn: "90° + 90°", values: { ang: 90 }, step: 5 },
    { id: "a120", labelZh: "120° + 60°", labelEn: "120° + 60°", values: { ang: 120 }, step: 5 },
  ],
  params: [{ id: "ang", label: "截線角度", min: 40, max: 120, value: 55, unit: "°" }],
  steps: [
    {
      title: "給定圖形",
      statement: "AB ∥ CD，截線 PQ 與兩線交於 P、Q，形成 C 字形的同旁內角。拖動 E 或滑桿可轉動截線。",
    },
    {
      title: "上方內角",
      statement: (v) => `設 ∠BPQ = a = ${Math.round(v.ang ?? 55)}°。`,
    },
    {
      title: "下方內角",
      statement: (v) => `設 ∠DQP = b = ${180 - Math.round(v.ang ?? 55)}°。這兩個角都在截線的同一側。`,
    },
    {
      title: "借用內錯角",
      statement: (v) => `由內錯角可知 ∠CQP = a = ${Math.round(v.ang ?? 55)}°。`,
      reason: "alt. ∠s, AB ∥ CD",
      note: "把 a 搬到 Q 點，就能與 b 直接相加。",
    },
    {
      title: "直線上的鄰角",
      statement: (v) => {
        const ang = Math.round(v.ang ?? 55);
        return `∠CQP 與 ∠DQP 是直線 CD 上的鄰角，所以 ${ang}° + ${180 - ang}° = 180°。`;
      },
      reason: "adj. ∠s on st. line",
    },
    {
      title: "結論",
      statement: (v) => {
        const ang = Math.round(v.ang ?? 55);
        return `代入得 a + b = ${ang}° + ${180 - ang}° = 180°：同旁內角互補。`;
      },
      reason: "int. ∠s, AB ∥ CD",
      note: "逆定理：若同旁內角互補，則 AB ∥ CD（int. ∠s supp. ⇒ ∥）。",
    },
  ],
  Figure: Interior,
};

/* ------------------------------------------------------------------ 4. distance */

const U1 = P(90, 180);
const U2 = P(670, 180);
const L1 = P(90, 380);
const L2 = P(670, 380);
const X1 = 250;
const X2 = 520;

function Distance({ values, onChange }: { values?: SceneValues; onChange?: (p: SceneValues) => void }) {
  const h = clampN(values?.h ?? 200, 120, 260);
  const x1 = clampN(values?.x1 ?? X1, 150, 420);
  const p1 = P(x1, 180);
  const p2 = P(x1, 180 + h);
  const q1 = P(X2, 180);
  const q2 = P(X2, 180 + h);
  return (
    <>
      <Seg a={U1} b={U2} />
      <Seg a={P(90, 180 + h)} b={P(670, 180 + h)} />
      <Par a={P(120, 180)} b={P(240, 180)} at={0} n={1} />
      <Par a={P(120, 180 + h)} b={P(240, 180 + h)} at={0} n={1} />

      <Seg a={p1} b={p2} at={1} tone="blue" w={2.4} />
      <RA v={p1} a={P(x1 + 40, 180)} b={p2} at={1} tone="blue" />
      <RA v={p2} a={P(x1 + 40, 180 + h)} b={p1} at={1} tone="blue" />
      <Label p={P(x1 - 14, 180 + h / 2)} at={1} size={17} tone="blue">
        h
      </Label>

      <Seg a={q1} b={q2} at={2} tone="blue" w={2.4} />
      <RA v={q1} a={P(X2 + 40, 180)} b={q2} at={2} tone="blue" />
      <RA v={q2} a={P(X2 + 40, 180 + h)} b={q1} at={2} tone="blue" />
      <Label p={P(X2 - 14, 180 + h / 2)} at={2} size={17} tone="blue">
        h
      </Label>

      <Ticks a={p1} b={p2} at={3} n={1} tone="mint" size={9} w={2} />
      <Ticks a={q1} b={q2} at={3} n={1} tone="mint" size={9} w={2} />

      <Label p={P(380, 466)} at={3} size={22} tone="ink">
        {`h = ${h}`}
      </Label>
      <Label p={P(x1 + 16, 196)} at={0} size={10} mono tone="ink" anchor="start">
        拖動
      </Label>
      <DragPoint
        p={p1}
        label=""
        r={11}
        onDrag={(x) => onChange?.({ x1: clampN(Math.round(x), 150, 420) })}
      />
    </>
  );
}

const distance: Scene = {
  id: "distance",
  title: "Distance between parallels",
  zh: "平行線間的距離",
  caption: "處處等距，才是平行",
  params: [
    { id: "h", label: "平行線距離", min: 120, max: 260, value: 200 },
    { id: "x1", label: "垂足位置", min: 150, max: 420, value: X1, hidden: true },
  ],
  steps: [
    {
      title: "兩條平行線",
      statement: "AB ∥ CD，» 記號表示兩線方向相同、永不相交。",
    },
    {
      title: "作一條垂線",
      statement: (v) => `在 AB 上任取一點，向 CD 作垂線，垂足處以直角記號標示。垂線段長度 h = ${Math.round(v.h ?? 200)}。`,
      note: "拖動垂足，或拉動滑桿改變兩線距離。",
    },
    {
      title: "再作一條",
      statement: "在另一個位置重複同樣的構造，得到另一條垂線段。",
    },
    {
      title: "比較長度",
      statement: (v) => `兩條垂線段等長，都是 h = ${Math.round(v.h ?? 200)}（以相同刻度標示）。`,
      reason: "定義 · distance between ∥ lines",
      note: "嚴格證明：兩垂線同垂直於 CD，故互相平行；兩垂足所在的線段在 CD 上，與 AB 上的對應線段平行，四邊形兩組對邊平行，故為平行四邊形，對邊相等。因此平行線間的距離處處相等。",
    },
  ],
  Figure: Distance,
};

export const parallelScenes: Scene[] = [corresponding, alternate, interior, distance];
