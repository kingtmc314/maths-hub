import { P, mid, rad, type Pt } from "@/lib/geo";
import type { Scene, SceneValues } from "@/lib/scenes";
import { DragPoint } from "@/components/geo/DragPoint";
import {
  AngleArc,
  Label,
  Par,
  Point,
  Poly,
  Seg,
  Ticks,
} from "@/components/geo/primitives";

const A = P(180, 140);
const B = P(520, 140);
const C = P(620, 390);
const D = P(280, 390);
const M = P(400, 265);

/* ------------------------------------------------------------------ 1. properties */
const clampN = (n: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, n));

function angleAt(v: readonly [number, number], p: readonly [number, number], q: readonly [number, number]) {
  const a1 = Math.atan2(p[1] - v[1], p[0] - v[0]);
  const a2 = Math.atan2(q[1] - v[1], q[0] - v[0]);
  let d = (Math.abs(a1 - a2) * 180) / Math.PI;
  if (d > 180) d = 360 - d;
  return Math.round(d);
}

function Properties({ values, onChange }: { values?: SceneValues; onChange?: (p: SceneValues) => void }) {
  const dx = clampN(values?.dx ?? D[0], 180, 400);
  const dy = clampN(values?.dy ?? D[1], 250, 420);
  const DD: [number, number] = [dx, dy];
  const CC: [number, number] = [B[0] + dx - A[0], B[1] + dy - A[1]];
  return (
    <>
      <Poly points={[A, B, CC, DD]} />
      <Par a={A} b={B} at={0} n={1} />
      <Par a={DD} b={CC} at={0} n={1} />
      <Par a={A} b={DD} at={0} n={2} />
      <Par a={B} b={CC} at={0} n={2} />
      <Seg a={A} b={CC} at={1} tone="violet" w={2.2} />
      <AngleArc v={A} a={B} b={CC} r={44} at={2} tone="coral" label="a" />
      <AngleArc v={CC} a={DD} b={A} r={44} at={2} tone="coral" label="a" />
      <AngleArc v={CC} a={B} b={A} r={40} at={3} tone="mint" label="b" />
      <AngleArc v={A} a={DD} b={CC} r={40} at={3} tone="mint" label="b" />
      <Ticks a={A} b={mid(A, B)} at={5} n={1} tone="blue" />
      <Ticks a={DD} b={mid(DD, CC)} at={5} n={1} tone="blue" />
      <Ticks a={B} b={mid(B, CC)} at={5} n={2} tone="amber" />
      <Ticks a={A} b={mid(A, DD)} at={5} n={2} tone="amber" />
      <AngleArc v={B} a={A} b={CC} r={40} at={5} tone="violet" double showLabel={false} />
      <AngleArc v={DD} a={A} b={CC} r={40} at={5} tone="violet" double showLabel={false} />
      <Label p={P(380, 470)} at={4} size={22} tone="coral">
        △ABC ≅ △CDA
      </Label>
      <Label p={P(380, 500)} at={5} size={16} anchor="middle" mono italic={false} tone="ink">
        {`AB = DC，BC = AD，∠A = ∠C = ${angleAt(A, B, DD)}°`}
      </Label>
      <Label p={P(dx - 14, dy + 30)} at={0} size={10} mono tone="ink" anchor="end">
        拖動
      </Label>
      <Point p={A} label="A" at={0} dx={-10} dy={-8} anchor="end" />
      <Point p={B} label="B" at={0} dx={10} dy={-8} />
      <Point p={CC} label="C" at={0} dx={12} dy={10} />
      <DragPoint
        p={DD}
        label="D"
        dx={-16}
        dy={6}
        onDrag={(x, y) =>
          onChange?.({ dx: clampN(x, 180, 400), dy: clampN(y, 250, 420) })
        }
      />
    </>
  );
}

const properties: Scene = {
  id: "properties",
  title: "Opposite sides & angles",
  zh: "對邊與對角",
  caption: "一條對角線，兩個全等三角形",
  params: [
    { id: "dx", label: "D 水平位置", min: 180, max: 400, value: 280 },
    { id: "dy", label: "D 高度", min: 250, max: 420, value: 390 },
  ],
  steps: [
    {
      title: "給定平行四邊形",
      statement: "ABCD 是平行四邊形：AB ∥ DC（» 記號），AD ∥ BC（»» 記號）。拖動 D 可改變形狀。",
      note: "平行四邊形的定義是「兩組對邊分別平行」。",
    },
    {
      title: "作對角線",
      statement: "連接 AC，把平行四邊形分成兩個三角形。",
      reason: "construction",
    },
    {
      title: "第一對內錯角",
      statement: (v) => {
        const dd: [number, number] = [clampN(v.dx ?? 280, 180, 400), clampN(v.dy ?? 390, 250, 420)];
        const cc: [number, number] = [B[0] + dd[0] - A[0], B[1] + dd[1] - A[1]];
        return `∠BAC = ∠DCA = ${angleAt(A, B, cc)}°，因為 AB ∥ DC，AC 是截線。`;
      },
      reason: "alt. ∠s, AB ∥ DC",
    },
    {
      title: "第二對內錯角",
      statement: (v) => {
        const dd: [number, number] = [clampN(v.dx ?? 280, 180, 400), clampN(v.dy ?? 390, 250, 420)];
        const cc: [number, number] = [B[0] + dd[0] - A[0], B[1] + dd[1] - A[1]];
        return `∠BCA = ∠DAC = ${angleAt(cc, B, A)}°，因為 AD ∥ BC，AC 是截線。`;
      },
      reason: "alt. ∠s, AD ∥ BC",
    },
    {
      title: "全等",
      statement: "在 △ABC 與 △CDA 中：∠BAC = ∠DCA、AC = CA（公共邊）、∠BCA = ∠DAC，所以兩三角形全等。",
      reason: "ASA",
    },
    {
      title: "對應部分相等",
      statement: "由全等，AB = CD、BC = DA、∠B = ∠D：平行四邊形的對邊相等、對角相等。",
      reason: "corr. sides / corr. ∠s, ≅Δs",
      note: "DSE 亦可直接引用 opp. sides of ∥gram 及 opp. ∠s of ∥gram。",
    },
  ],
  Figure: Properties,
};
/* ------------------------------------------------------------------ 2. diagonals */

const L2 = 270;

function Diagonals({ values, onChange }: { values?: SceneValues; onChange?: (p: SceneValues) => void }) {
  const theta = clampN(values?.theta ?? 68, 50, 130);
  const DD: Pt = [A[0] + L2 * Math.cos(rad(theta)), A[1] + L2 * Math.sin(rad(theta))];
  const CC: Pt = [B[0] + DD[0] - A[0], B[1] + DD[1] - A[1]];
  const M = mid(A, CC);
  return (
    <>
      <Poly points={[A, B, CC, DD]} />
      <Par a={A} b={B} at={0} n={1} />
      <Par a={DD} b={CC} at={0} n={1} />

      <Seg a={A} b={CC} at={1} tone="violet" w={2} />
      <Seg a={B} b={DD} at={2} tone="violet" w={2} />
      <Point p={M} at={2} tone="coral" r={4} label="M" dx={12} dy={-10} />

      <AngleArc v={A} a={B} b={M} r={40} at={3} tone="coral" label="a" />
      <AngleArc v={CC} a={DD} b={M} r={40} at={3} tone="coral" label="a" />
      <Ticks a={A} b={mid(A, B)} at={4} n={1} tone="blue" />
      <Ticks a={DD} b={mid(DD, CC)} at={4} n={1} tone="blue" />

      <AngleArc v={B} a={A} b={M} r={36} at={5} tone="mint" label="b" />
      <AngleArc v={DD} a={M} b={CC} r={36} at={5} tone="mint" label="b" />

      <Ticks a={A} b={M} at={6} n={1} tone="coral" size={8} />
      <Ticks a={M} b={CC} at={6} n={1} tone="coral" size={8} />
      <Ticks a={B} b={M} at={6} n={2} tone="amber" size={8} />
      <Ticks a={M} b={DD} at={6} n={2} tone="amber" size={8} />

      <Label p={P(380, 470)} at={6} size={20} tone="ink">
        AM = MC, BM = MD
      </Label>

      <Point p={A} label="A" at={0} dx={-10} dy={-8} anchor="end" />
      <Point p={B} label="B" at={0} dx={10} dy={-8} />
      <Point p={CC} label="C" at={0} dx={12} dy={10} />
      <Point p={DD} label="D" at={0} dx={-12} dy={10} anchor="end" />
      <Label p={P(DD[0] - 16, DD[1] + 28)} at={0} size={10} mono tone="ink" anchor="end">
        拖動
      </Label>
      <DragPoint
        p={DD}
        label=""
        r={11}
        onDrag={(x, y) =>
          onChange?.({ theta: clampN(Math.round((Math.atan2(y - A[1], x - A[0]) * 180) / Math.PI), 50, 110) })
        }
      />
    </>
  );
}

const diagonals: Scene = {
  id: "diagonals",
  title: "Diagonals bisect each other",
  zh: "對角線互相平分",
  caption: "又是 ASA，這次在對角線上交手",
  params: [{ id: "theta", label: "∠DAB", min: 50, max: 110, value: 68, unit: "°" }],
  steps: [
    {
      title: "給定平行四邊形",
      statement: (v) => `ABCD 是平行四邊形，AB ∥ DC 且 AD ∥ BC，∠DAB = ${Math.round(v.theta ?? 68)}°。拖動 D 可改變形狀。`,
    },
    { title: "第一條對角線", statement: "連接 AC。", reason: "construction" },
    {
      title: "第二條對角線",
      statement: "連接 BD，兩條對角線交於 M。",
      reason: "construction",
    },
    {
      title: "一對內錯角",
      statement: "∠MAB = ∠MCD，因為 AB ∥ DC，AC 是截線。",
      reason: "alt. ∠s, AB ∥ DC",
    },
    {
      title: "一組對邊",
      statement: "AB = DC，因為平行四邊形的對邊相等。",
      reason: "opp. sides of ∥gram",
    },
    {
      title: "另一對內錯角",
      statement: "∠MBA = ∠MDC，因為 AD ∥ BC，BD 是截線。",
      reason: "alt. ∠s, AD ∥ BC",
    },
    {
      title: "全等與結論",
      statement: "△AMB ≅ △CMD（ASA），所以 AM = MC、BM = MD：對角線互相平分。",
      reason: "diag. of ∥gram bisect",
      note: "反過來，若四邊形的對角線互相平分，它就是平行四邊形。",
    },
  ],
  Figure: Diagonals,
};

/* ------------------------------------------------------------------ 3. test */

function Test({ values, onChange }: { values?: SceneValues; onChange?: (p: SceneValues) => void }) {
  const theta = clampN(values?.theta ?? 68, 50, 130);
  const DD: Pt = [A[0] + L2 * Math.cos(rad(theta)), A[1] + L2 * Math.sin(rad(theta))];
  const CC: Pt = [B[0] + DD[0] - A[0], B[1] + DD[1] - A[1]];
  return (
    <>
      <Poly points={[A, B, CC, DD]} />
      <Par a={A} b={B} at={0} n={1} />
      <Par a={DD} b={CC} at={0} n={1} />
      <Ticks a={A} b={mid(A, B)} at={0} n={1} tone="blue" />
      <Ticks a={DD} b={mid(DD, CC)} at={0} n={1} tone="blue" />

      <Seg a={A} b={CC} at={1} tone="violet" w={2.2} />

      <AngleArc v={A} a={B} b={CC} r={42} at={2} tone="coral" label="a" />
      <AngleArc v={CC} a={DD} b={A} r={42} at={2} tone="coral" label="a" />

      <AngleArc v={CC} a={B} b={A} r={38} at={4} tone="mint" label="b" />
      <AngleArc v={A} a={DD} b={CC} r={38} at={4} tone="mint" label="b" />

      <Par a={A} b={DD} at={5} n={2} tone="mint" />
      <Par a={B} b={CC} at={5} n={2} tone="mint" />

      <Label p={P(380, 470)} at={3} size={22} tone="coral">
        △ABC ≅ △CDA
      </Label>
      <Label p={P(380, 500)} at={5} size={18} tone="ink">
        AD ∥ BC
      </Label>

      <Point p={A} label="A" at={0} dx={-10} dy={-8} anchor="end" />
      <Point p={B} label="B" at={0} dx={10} dy={-8} />
      <Point p={CC} label="C" at={0} dx={12} dy={10} />
      <Point p={DD} label="D" at={0} dx={-12} dy={10} anchor="end" />
      <Label p={P(DD[0] - 16, DD[1] + 28)} at={0} size={10} mono tone="ink" anchor="end">
        拖動
      </Label>
      <DragPoint
        p={DD}
        label=""
        r={11}
        onDrag={(x, y) =>
          onChange?.({ theta: clampN(Math.round((Math.atan2(y - A[1], x - A[0]) * 180) / Math.PI), 50, 110) })
        }
      />
    </>
  );
}

const test: Scene = {
  id: "test",
  title: "Test for a parallelogram",
  zh: "平行四邊形的判定",
  caption: "一組對邊相等且平行，已經足夠",
  params: [{ id: "theta", label: "∠DAB", min: 50, max: 110, value: 68, unit: "°" }],
  steps: [
    {
      title: "給定條件",
      statement: (v) => `四邊形 ABCD 中，AB ∥ DC，且 AB = DC，∠DAB = ${Math.round(v.theta ?? 68)}°。`,
      note: "只有「一組」對邊，不是兩組。拖動 D 可改變形狀。",
    },
    { title: "作對角線", statement: "連接 AC。", reason: "construction" },
    {
      title: "內錯角",
      statement: "∠BAC = ∠DCA，因為 AB ∥ DC。",
      reason: "alt. ∠s, AB ∥ DC",
    },
    {
      title: "全等",
      statement: "在 △ABC 與 △CDA 中：AB = CD、∠BAC = ∠DCA、AC = CA，所以 △ABC ≅ △CDA。",
      reason: "SAS",
    },
    {
      title: "對應角",
      statement: "由全等，∠BCA = ∠DAC。",
      reason: "corr. ∠s, ≅Δs",
    },
    {
      title: "判定平行",
      statement: "∠BCA 與 ∠DAC 是一對內錯角；內錯角相等，所以 AD ∥ BC。",
      reason: "alt. ∠s equal ⇒ ∥",
    },
    {
      title: "結論",
      statement: "兩組對邊分別平行，ABCD 是平行四邊形。",
      reason: "one pair opp. sides equal & ∥",
    },
  ],
  Figure: Test,
};

export const parallelogramScenes: Scene[] = [properties, diagonals, test];
