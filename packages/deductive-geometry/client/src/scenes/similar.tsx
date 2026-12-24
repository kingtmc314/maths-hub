import { P, dist, mid, type Pt } from "@/lib/geo";
import { rationalizeScale } from "@/lib/geometryMath";
import { DragPoint } from "@/components/geo/DragPoint";
import type { Scene, SceneValues } from "@/lib/scenes";
import {
  AngleArc,
  Label,
  Par,
  Point,
  Poly,
  RA,
  Seg,
  Ticks,
} from "@/components/geo/primitives";

const clampN = (n: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, n));

/* ------------------------------------------------------------------ 1. AAA */

const A = P(380, 72);
const B = P(280, 260);
const C = P(480, 260);
const K0 = 1.4;

function AAA({ values, onChange }: { values?: SceneValues; onChange?: (p: SceneValues) => void }) {
  const k = clampN(values?.k ?? K0, 0.4, 2.0);
  const ratio = rationalizeScale(k);
  const D: Pt = [A[0] + k * (B[0] - A[0]), A[1] + k * (B[1] - A[1])];
  const E: Pt = [A[0] + k * (C[0] - A[0]), A[1] + k * (C[1] - A[1])];
  const modeLabel =
    ratio.relation === "reduction"
      ? `縮小 reduction (k = ${ratio.kPlain})`
      : ratio.relation === "congruent"
        ? "全等特例 congruent (k = 1)"
        : `放大 enlargement (k = ${ratio.kPlain})`;
  return (
    <>
      <Poly points={[A, B, C]} />
      <Poly points={[A, D, E]} tone="coral" w={2.2} fill="rgba(244,85,61,0.06)" />
      <Seg a={B} b={C} tone="ink" w={2.4} />
      <Par a={B} b={C} at={0} n={1} />
      <Par a={D} b={E} at={0} n={1} tone="coral" />
      <AngleArc v={A} a={B} b={C} r={46} at={1} tone="amber" label="a" />
      <AngleArc v={B} a={A} b={C} r={34} at={2} tone="coral" label="b" />
      <AngleArc v={D} a={A} b={E} r={34} at={2} tone="coral" label="b" />
      <AngleArc v={C} a={A} b={B} r={34} at={3} tone="mint" label="c" />
      <AngleArc v={E} a={A} b={D} r={34} at={3} tone="mint" label="c" />
      <Label p={P(34, 42)} at={0} size={13} anchor="start" mono italic={false} tone="coral">
        {modeLabel}
      </Label>
      <Label p={P(34, 66)} at={4} size={14} anchor="start" mono italic={false} tone="ink">
        {`AB : AD = AC : AE = ${ratio.ratioABtoDE}  (AB/AD = ${ratio.invKPlain})`}
      </Label>
      <Label p={P(380, 496)} at={4} size={22} tone="coral">
        △ABC ~ △ADE
      </Label>
      <Point p={A} label="A" at={0} dx={0} dy={-16} anchor="middle" />
      <Point p={B} label="B" at={0} dx={-14} dy={4} anchor="end" />
      <Point p={C} label="C" at={0} dx={14} dy={4} />
      <Point p={D} label="D" at={0} dx={-14} dy={10} anchor="end" tone="coral" />
      <Point p={E} label="E" at={0} dx={14} dy={10} tone="coral" />
      <Label p={P(E[0] + 18, E[1] + 22)} at={0} size={10} mono italic={false} tone="blue" anchor="start">
        拖動 E
      </Label>
      <DragPoint
        p={E}
        label=""
        r={11}
        onDrag={(x, y) => {
          const next = dist(A, [x, y]) / dist(A, C);
          onChange?.({ k: clampN(Math.round(next * 10) / 10, 0.4, 2.0) });
        }}
      />
    </>
  );
}

const aaa: Scene = {
  id: "aaa",
  title: "AAA / equiangular",
  zh: "三個角相等（放大／縮小）",
  caption: "同一個角，兩條平行線——支援 k < 1 縮小與 k > 1 放大",
  captionEn: "Shared angle + parallel lines — works for both reduction (k < 1) and enlargement (k > 1)",
  intuitionZh: "就像用手機雙指縮放照片：放大 (k > 1) 或縮小 (k < 1) 都不會改變任何一個角的大小，所有邊都乘上同一個分數比例！",
  intuitionEn: "Pinch-zooming a photo changes every length by the same exact factor k (enlargement k > 1 or reduction k < 1) while leaving all angles untouched.",
  presets: [
    { id: "red-half", labelZh: "縮小 k = 1/2", labelEn: "Reduce k = 1/2", values: { k: 0.5 }, step: 4 },
    { id: "red-3-5", labelZh: "縮小 k = 3/5", labelEn: "Reduce k = 3/5", values: { k: 0.6 }, step: 4 },
    { id: "enl-7-5", labelZh: "放大 k = 7/5", labelEn: "Enlarge k = 7/5", values: { k: 1.4 }, step: 4 },
    { id: "enl-2", labelZh: "放大 k = 2", labelEn: "Enlarge k = 2", values: { k: 2.0 }, step: 4 },
  ],
  params: [{ id: "k", label: "相似比 k", labelEn: "Scale k", min: 0.4, max: 2.0, step: 0.1, value: K0 }],
  steps: [
    {
      title: "給定圖形",
      titleEn: "Given figure",
      statement: (v) => {
        const r = rationalizeScale(clampN(v.k ?? K0, 0.4, 2.0));
        const pos =
          r.relation === "reduction"
            ? "$D$ 在線段 $AB$ 上、$E$ 在線段 $AC$ 上（**縮小**）"
            : r.relation === "congruent"
              ? "$D$ 與 $B$ 重合、$E$ 與 $C$ 重合（**全等特例**）"
              : "$D$ 在 $AB$ 延長線上、$E$ 在 $AC$ 延長線上（**放大**）";
        return `${pos}，$AD = ${r.kTex}\\,AB$，且 $BC \\parallel DE$。`;
      },
      statementEn: (v) => {
        const r = rationalizeScale(clampN(v.k ?? K0, 0.4, 2.0));
        const kind = r.relation === "reduction" ? "reduction" : r.relation === "congruent" ? "congruence" : "enlargement";
        return `$AD = ${r.kTex}\\,AB$ (${kind}) and $BC \\parallel DE$.`;
      },
      note: "» 記號表示 $BC \\parallel DE$。試試把 $k$ 拉到小於 1（例如 $0.5$）觀察縮小！",
    },
    {
      title: "公共角",
      titleEn: "Common angle",
      statement: "$\\angle BAC = \\angle DAE$（公共角）。",
      statementEn: "$\\angle BAC = \\angle DAE$ (common angle).",
      reason: "common angle",
    },
    {
      title: "一對同位角",
      titleEn: "First corresponding pair",
      statement: "$\\angle ABC = \\angle ADE$，因 $BC \\parallel DE$（$AB$ 為截線）。",
      statementEn: "$\\angle ABC = \\angle ADE$ since $BC \\parallel DE$.",
      reason: "corr. ∠s, BC ∥ DE",
    },
    {
      title: "另一對同位角",
      titleEn: "Second corresponding pair",
      statement: "$\\angle ACB = \\angle AED$，同理（$AC$ 為截線）。",
      statementEn: "$\\angle ACB = \\angle AED$ similarly.",
      reason: "corr. ∠s, BC ∥ DE",
    },
    {
      title: "結論（最簡分數比）",
      titleEn: "Conclusion (exact ratio)",
      statement: (v) => {
        const r = rationalizeScale(clampN(v.k ?? K0, 0.4, 2.0));
        return `三角相等，故 $\\triangle ABC \\sim \\triangle ADE$（AAA），對應邊比 $\\dfrac{AB}{AD} = \\dfrac{AC}{AE} = \\dfrac{BC}{DE} = \\textcolor{#2f4bf0}{${r.invKTex}}$（即 $${r.ratioABtoDE}$）。`;
      },
      statementEn: (v) => {
        const r = rationalizeScale(clampN(v.k ?? K0, 0.4, 2.0));
        return `Hence $\\triangle ABC \\sim \\triangle ADE$ (AAA) with exact ratio $\\dfrac{AB}{AD} = ${r.invKTex}$ ($${r.ratioABtoDE}$).`;
      },
      reason: "AAA",
      note: "相似比可用最簡整數分數表示，比小數更精準、更符合 DSE 寫法。",
    },
  ],
  Figure: AAA,
};

/* ------------------------------------------------------------------ 2. SSS~ / SAS~ */

const A2 = P(90, 450);
const B2 = P(240, 450);
const C2 = P(90, 250);
const D2 = P(400, 466);

function Tests({ values, onChange }: { values?: SceneValues; onChange?: (p: SceneValues) => void }) {
  const k = clampN(values?.k ?? 1.4, 0.4, 2.0);
  const ratio = rationalizeScale(k);
  const de = Math.round(150 * k);
  const df = Math.round(200 * k);
  const ef = Math.round(250 * k);
  const E2: Pt = [D2[0] + de, D2[1]];
  const F2: Pt = [D2[0], D2[1] - df];
  return (
    <>
      <Poly points={[A2, B2, C2]} />
      <Poly points={[D2, E2, F2]} tone="coral" fill="rgba(244,85,61,0.06)" />

      <RA v={A2} a={B2} b={C2} at={3} size={14} tone="coral" />
      <RA v={D2} a={E2} b={F2} at={3} size={14} tone="coral" />

      <Label p={P(165, 474)} at={1} size={15} tone="blue">
        150
      </Label>
      <Label p={P(66, 350)} at={1} size={15} tone="blue">
        200
      </Label>
      <Label p={P(188, 322)} at={1} size={15} tone="blue">
        250
      </Label>
      <Label p={P((D2[0] + E2[0]) / 2, D2[1] + 22)} at={1} size={15} tone="coral">
        {de}
      </Label>
      <Label p={P(D2[0] - 26, (D2[1] + F2[1]) / 2)} at={1} size={15} tone="coral">
        {df}
      </Label>
      <Label p={P((E2[0] + F2[0]) / 2 + 22, (E2[1] + F2[1]) / 2)} at={1} size={15} tone="coral">
        {ef}
      </Label>

      <Ticks a={A2} b={B2} at={2} n={1} tone="blue" />
      <Ticks a={D2} b={E2} at={2} n={1} tone="coral" />
      <Ticks a={A2} b={C2} at={2} n={2} tone="blue" />
      <Ticks a={D2} b={F2} at={2} n={2} tone="coral" />
      <Ticks a={B2} b={C2} at={2} n={3} tone="blue" />
      <Ticks a={E2} b={F2} at={2} n={3} tone="coral" />

      <Label p={P(32, 42)} at={2} size={13.5} anchor="start" mono italic={false} tone="blue">
        {`AB/DE = 150/${de} = 200/${df} = 250/${ef} = ${ratio.invKPlain}`}
      </Label>
      <Label p={P(32, 68)} at={3} size={13.5} anchor="start" mono italic={false} tone="coral">
        {`三組邊成同一比例 (${ratio.ratioABtoDE}) ⇒ △ABC ~ △DEF（${ratio.relation === "reduction" ? "縮小" : ratio.relation === "congruent" ? "全等" : "放大"} k = ${ratio.kPlain}）`}
      </Label>

      <Point p={A2} label="A" at={0} dx={-10} dy={10} anchor="end" />
      <Point p={B2} label="B" at={0} dx={10} dy={12} />
      <Point p={C2} label="C" at={0} dx={-10} dy={-8} anchor="end" />
      <Point p={D2} label="D" at={0} dx={-10} dy={10} anchor="end" />
      <Point p={E2} label="E" at={0} dx={10} dy={12} />
      <Point p={F2} label="F" at={0} dx={-10} dy={-8} anchor="end" />
      <Label p={P(F2[0] + 18, F2[1] + 2)} at={0} size={10} mono italic={false} tone="blue" anchor="start">
        拖動 F
      </Label>
      <DragPoint
        p={F2}
        label=""
        r={11}
        onDrag={(_x, y) => onChange?.({ k: clampN(Math.round(((D2[1] - y) / 200) * 10) / 10, 0.4, 2.0) })}
      />
    </>
  );
}

const tests: Scene = {
  id: "tests",
  title: "3 sides prop. · 2 sides & inc. ∠",
  zh: "三邊成比例 · 兩邊成比例且夾角相等",
  caption: "自動約簡為最簡分數（如 5/7，告別小數分母），支援縮小與放大",
  captionEn: "Exact simplified fractions (e.g. 5/7) for both reduction and enlargement",
  intuitionZh: "驗算三組對應邊的比值：必須「最短配最短、最長配最長」，約簡成最簡分數後全部相等，便立即可判相似。",
  intuitionEn: "Match shortest-to-shortest and longest-to-longest sides, simplify each fraction—if all three equal the same rational ratio, the triangles are similar.",
  presets: [
    { id: "red-half", labelZh: "縮小 k = 1/2", labelEn: "Reduce k = 1/2", values: { k: 0.5 }, step: 2 },
    { id: "red-4-5", labelZh: "縮小 k = 4/5", labelEn: "Reduce k = 4/5", values: { k: 0.8 }, step: 2 },
    { id: "enl-7-5", labelZh: "放大 k = 7/5", labelEn: "Enlarge k = 7/5", values: { k: 1.4 }, step: 2 },
    { id: "enl-2", labelZh: "放大 k = 2", labelEn: "Enlarge k = 2", values: { k: 2.0 }, step: 2 },
  ],
  params: [{ id: "k", label: "相似比 k", labelEn: "Scale k", min: 0.4, max: 2.0, step: 0.1, value: 1.4 }],
  steps: [
    {
      title: "給定兩個三角形",
      titleEn: "Given triangles",
      statement: (v) => {
        const k = clampN(v.k ?? 1.4, 0.4, 2.0);
        const r = rationalizeScale(k);
        return `$\\triangle ABC$ 三邊為 $150, 200, 250$；$\\triangle DEF$ 三邊為 $${Math.round(150 * k)}, ${Math.round(200 * k)}, ${Math.round(250 * k)}$（${r.relation === "reduction" ? "縮小" : r.relation === "congruent" ? "等大" : "放大"}因子 $k = ${r.kTex}$）。`;
      },
      statementEn: (v) => {
        const k = clampN(v.k ?? 1.4, 0.4, 2.0);
        const r = rationalizeScale(k);
        return `$\\triangle ABC$ has sides $150, 200, 250$; $\\triangle DEF$ has sides $${Math.round(150 * k)}, ${Math.round(200 * k)}, ${Math.round(250 * k)}$ ($k = ${r.kTex}$).`;
      },
      note: "拖動 $F$ 或拉動滑桿，試試 $k < 1$（縮小）及 $k > 1$（放大）。",
    },
    {
      title: "約簡三組比值",
      titleEn: "Simplify all three ratios",
      statement: (v) => {
        const k = clampN(v.k ?? 1.4, 0.4, 2.0);
        const r = rationalizeScale(k);
        return `$\\dfrac{AB}{DE} = \\dfrac{150}{${Math.round(150 * k)}} = \\textcolor{#2f4bf0}{${r.invKTex}}$、$\\dfrac{AC}{DF} = \\dfrac{200}{${Math.round(200 * k)}} = \\textcolor{#2f4bf0}{${r.invKTex}}$、$\\dfrac{BC}{EF} = \\dfrac{250}{${Math.round(250 * k)}} = \\textcolor{#2f4bf0}{${r.invKTex}}$。`;
      },
      statementEn: (v) => {
        const k = clampN(v.k ?? 1.4, 0.4, 2.0);
        const r = rationalizeScale(k);
        return `$\\dfrac{AB}{DE} = \\dfrac{150}{${Math.round(150 * k)}} = \\dfrac{AC}{DF} = \\dfrac{200}{${Math.round(200 * k)}} = \\dfrac{BC}{EF} = \\dfrac{250}{${Math.round(250 * k)}} = \\textcolor{#2f4bf0}{${r.invKTex}}$.`;
      },
    },
    {
      title: "三邊成比例",
      titleEn: "3 sides proportional",
      statement: "三組對應邊成同一精簡比例，故 $\\triangle ABC \\sim \\triangle DEF$。",
      statementEn: "All three pairs of sides share the exact same ratio, so $\\triangle ABC \\sim \\triangle DEF$.",
      reason: "3 sides proportional",
      note: "這個判定不需要任何角度資訊。",
    },
    {
      title: "另一個判定",
      titleEn: "Alternative test",
      statement: "若只知 $\\dfrac{AB}{DE} = \\dfrac{AC}{DF}$ 且**夾角** $\\angle A = \\angle D$，亦足以判定相似。",
      statementEn: "Knowing $\\dfrac{AB}{DE} = \\dfrac{AC}{DF}$ with equal included angle $\\angle A = \\angle D$ also proves similarity.",
      reason: "2 sides prop. & inc. ∠",
      note: "角必須是兩條成比例邊的夾角，與 SAS 全等邏輯一致。",
    },
    {
      title: "結論",
      titleEn: "Conclusion",
      statement: (v) => {
        const r = rationalizeScale(clampN(v.k ?? 1.4, 0.4, 2.0));
        return `相似三角形的對應角相等、邊長比 $${r.ratioABtoDE}$、面積比 $${r.areaRatioABtoDE}$。`;
      },
      statementEn: (v) => {
        const r = rationalizeScale(clampN(v.k ?? 1.4, 0.4, 2.0));
        return `Corresponding angles are equal, side ratio is $${r.ratioABtoDE}$, and area ratio is $${r.areaRatioABtoDE}$.`;
      },
    },
  ],
  Figure: Tests,
};

/* ------------------------------------------------------------------ 3. area ratio */

const BASE3 = 500;

function AreaRatio({ values, onChange }: { values?: SceneValues; onChange?: (p: SceneValues) => void }) {
  const base = clampN(values?.base ?? BASE3, 360, 560);
  const fx = clampN(values?.fx ?? 400, 260, 540);
  const fy = clampN(values?.fy ?? 90, 90, 330);
  const D3: Pt = [400 - base / 2, 440];
  const E3: Pt = [400 + base / 2, 440];
  const F3: Pt = [fx, fy];
  const M3 = mid(D3, E3);
  const N3 = mid(D3, F3);
  const P3 = mid(E3, F3);
  const T1: Pt = [(D3[0] + N3[0] + M3[0]) / 3, (D3[1] + N3[1] + M3[1]) / 3];
  const T2: Pt = [(M3[0] + E3[0] + P3[0]) / 3, (M3[1] + E3[1] + P3[1]) / 3];
  const T3: Pt = [(N3[0] + F3[0] + P3[0]) / 3, (N3[1] + F3[1] + P3[1]) / 3];
  const T4: Pt = [(N3[0] + M3[0] + P3[0]) / 3, (N3[1] + M3[1] + P3[1]) / 3];
  return (
    <>
      <Poly points={[D3, E3, F3]} />
      <Ticks a={D3} b={N3} at={1} n={1} tone="amber" size={6} />
      <Ticks a={N3} b={F3} at={1} n={1} tone="amber" size={6} />
      <Ticks a={E3} b={M3} at={1} n={2} tone="amber" size={6} />
      <Ticks a={M3} b={D3} at={1} n={2} tone="amber" size={6} />
      <Ticks a={F3} b={P3} at={1} n={3} tone="amber" size={6} />
      <Ticks a={P3} b={E3} at={1} n={3} tone="amber" size={6} />

      <Poly points={[D3, N3, M3]} at={2} fill="rgba(47,75,240,0.10)" tone="blue" w={1.6} />
      <Poly points={[M3, E3, P3]} at={2} fill="rgba(244,85,61,0.10)" tone="coral" w={1.6} />
      <Poly points={[N3, F3, P3]} at={2} fill="rgba(15,159,127,0.10)" tone="mint" w={1.6} />
      <Poly points={[N3, M3, P3]} at={2} fill="rgba(224,154,45,0.14)" tone="amber" w={1.6} />

      <Label p={T1} at={2} size={14} mono italic={false} tone="blue">
        1
      </Label>
      <Label p={T2} at={2} size={14} mono italic={false} tone="coral">
        2
      </Label>
      <Label p={T3} at={2} size={14} mono italic={false} tone="mint">
        3
      </Label>
      <Label p={T4} at={2} size={14} mono italic={false} tone="amber">
        4
      </Label>

      <Label p={P(380, 492)} at={4} size={22} tone="ink">
        面積比 = k² = 2² = 4
      </Label>

      <Point p={D3} label="D" at={0} dx={-10} dy={12} anchor="end" />
      <Point p={E3} label="E" at={0} dx={10} dy={12} />
      <Point p={F3} label="F" at={0} dx={0} dy={-16} anchor="middle" />
      <Point p={M3} label="M" at={1} dx={0} dy={20} anchor="middle" />
      <Point p={N3} label="N" at={1} dx={-12} dy={-4} anchor="end" />
      <Point p={P3} label="P" at={1} dx={12} dy={-4} />
      <Label p={P(F3[0] + 18, F3[1] + 2)} at={0} size={10} mono italic={false} tone="blue" anchor="start">
        拖動 F
      </Label>
      <DragPoint
        p={F3}
        label=""
        r={11}
        onDrag={(x, y) =>
          onChange?.({ fx: clampN(Math.round(x), 260, 540), fy: clampN(Math.round(y), 90, 330) })
        }
      />
    </>
  );
}

const areaRatio: Scene = {
  id: "area-ratio",
  title: "Ratio of areas",
  zh: "相似三角形的面積比",
  caption: "邊長乘 k，面積乘 k²",
  captionEn: "Doubling sides quadruples the area: area ratio = k²",
  intuitionZh: "把底和高同時變成 2 倍，面積 $= \\frac{1}{2} \\times 2b \\times 2h$，所以塞得進整整 4 個完全一樣的小三角形！",
  intuitionEn: "Doubling both base and height multiplies area by 2 × 2 = 4 — you can literally tile 4 congruent copies inside!",
  params: [
    { id: "base", label: "底邊 DE", labelEn: "Base DE", min: 360, max: 560, value: BASE3 },
    { id: "fx", label: "F 的 x", min: 260, max: 540, value: 400, hidden: true },
    { id: "fy", label: "F 的 y", min: 90, max: 330, value: 90, hidden: true },
  ],
  steps: [
    {
      title: "給定三角形",
      titleEn: "Given triangle",
      statement: (v) => `在 $\\triangle DEF$ 中，$DE = ${Math.round(v.base ?? BASE3)}$，取三邊中點 $M, N, P$。`,
      statementEn: (v) => `In $\\triangle DEF$ with $DE = ${Math.round(v.base ?? BASE3)}$, take midpoints $M, N, P$.`,
    },
    {
      title: "中位線",
      titleEn: "Mid-segments",
      statement: "連接三邊中點得三條中位線；每條中位線長度均為對應邊的一半。",
      statementEn: "Joining the midpoints gives three mid-segments, each half the opposite side.",
      reason: "mid-point theorem",
      note: "拖動 $F$ 改變三角形形狀，四等分仍然成立。",
    },
    {
      title: "四個全等小三角形",
      titleEn: "Four congruent triangles",
      statement: "三條中位線把 $\\triangle DEF$ 分成 $4$ 個全等的小三角形（SSS）。",
      statementEn: "The mid-segments partition $\\triangle DEF$ into $4$ congruent sub-triangles (SSS).",
      reason: "SSS",
    },
    {
      title: "相似關係",
      titleEn: "Similarity ratio",
      statement: "每個小三角形與 $\\triangle DEF$ 相似，對應邊長比為 $1 : 2$。",
      statementEn: "Each small triangle is similar to $\\triangle DEF$ with side ratio $1 : 2$.",
      reason: "AAA",
    },
    {
      title: "面積比",
      titleEn: "Area ratio",
      statement: "面積比等於邊長比的平方：$\\left(\\dfrac{1}{2}\\right)^2 = \\dfrac{1}{4}$，故 $\\triangle DEF$ 面積是小三角形的 $4$ 倍。",
      statementEn: "Area ratio equals the square of the length ratio: $\\left(\\dfrac{1}{2}\\right)^2 = \\dfrac{1}{4}$.",
      reason: "~Δs: area ratio = k²",
      note: "一般地，若相似比為 $k$，則面積比為 $k^2$，相似立體體積比為 $k^3$。",
    },
  ],
  Figure: AreaRatio,
};

/* ------------------------------------------------------------------ 4. midpoint theorem */

function Midpoint({ values, onChange }: { values?: SceneValues; onChange?: (p: SceneValues) => void }) {
  const base = clampN(values?.base ?? 380, 240, 520);
  const ax = clampN(values?.ax ?? 380, 220, 540);
  const ay = clampN(values?.ay ?? 120, 90, 380);
  const A4: Pt = [ax, ay];
  const B4: Pt = [380 - base / 2, 430];
  const C4: Pt = [380 + base / 2, 430];
  const M4 = mid(A4, B4);
  const N4 = mid(A4, C4);
  return (
    <>
      <Poly points={[A4, B4, C4]} />
      <Ticks a={A4} b={M4} at={0} n={1} tone="blue" />
      <Ticks a={M4} b={B4} at={0} n={1} tone="blue" />
      <Ticks a={A4} b={N4} at={0} n={2} tone="coral" />
      <Ticks a={N4} b={C4} at={0} n={2} tone="coral" />

      <AngleArc v={A4} a={B4} b={C4} r={54} at={1} tone="amber" label="a" />
      <Seg a={M4} b={N4} at={1} tone="violet" w={2.6} />

      <AngleArc v={M4} a={A4} b={N4} r={38} at={2} tone="violet" label="b" />
      <AngleArc v={B4} a={A4} b={C4} r={38} at={2} tone="violet" label="b" />

      <Par a={M4} b={N4} at={3} n={1} tone="violet" />
      <Par a={B4} b={C4} at={3} n={1} tone="ink" />

      <Label p={P(380, 486)} at={4} size={21} tone="violet">
        {`MN ∥ BC,  MN = ½ × ${base} = ${base / 2}`}
      </Label>

      <Point p={A4} label="A" at={0} dx={0} dy={-16} anchor="middle" />
      <Point p={B4} label="B" at={0} dx={-12} dy={8} anchor="end" />
      <Point p={C4} label="C" at={0} dx={12} dy={8} />
      <Point p={M4} label="M" at={0} dx={-14} dy={4} anchor="end" />
      <Point p={N4} label="N" at={0} dx={14} dy={4} />
      <Label p={P(A4[0] + 16, A4[1] + 4)} at={0} size={10} mono italic={false} tone="blue" anchor="start">
        拖動 A
      </Label>
      <DragPoint
        p={A4}
        label=""
        r={11}
        onDrag={(x, y) =>
          onChange?.({ ax: clampN(Math.round(x), 220, 540), ay: clampN(Math.round(y), 90, 380) })
        }
      />
    </>
  );
}

const midpoint: Scene = {
  id: "midpoint",
  title: "Mid-point theorem",
  zh: "中點定理",
  caption: "相似三角形的一個漂亮應用",
  captionEn: "Joining two side midpoints yields a segment parallel to and half the third side",
  intuitionZh: "上方小三角形 △AMN 正好是整個大三角形 △ABC 的「½ 縮小版」——所以底邊 MN 必平行於 BC，且長度剛好是一半！",
  intuitionEn: "△AMN is an exact half-scale copy of △ABC, so MN must be parallel to BC and half its length.",
  params: [
    { id: "base", label: "BC 長度", labelEn: "Length BC", min: 240, max: 520, value: 380 },
    { id: "ax", label: "A 的 x", min: 220, max: 540, value: 380, hidden: true },
    { id: "ay", label: "A 的 y", min: 90, max: 380, value: 120, hidden: true },
  ],
  steps: [
    {
      title: "給定三角形",
      titleEn: "Given midpoints",
      statement: (v) => `在 $\\triangle ABC$ 中，$M, N$ 分別是 $AB, AC$ 的中點，$BC = ${Math.round(v.base ?? 380)}$。`,
      statementEn: (v) => `In $\\triangle ABC$, $M$ and $N$ are midpoints of $AB$ and $AC$, with $BC = ${Math.round(v.base ?? 380)}$.`,
      note: "拖動 $A$ 改變形狀，$M, N$ 始終維持中點。",
    },
    {
      title: "證相似",
      titleEn: "Prove similarity",
      statement: "$\\dfrac{AM}{AB} = \\dfrac{AN}{AC} = \\dfrac{1}{2}$ 且 $\\angle A$ 為公共角，故 $\\triangle AMN \\sim \\triangle ABC$。",
      statementEn: "$\\dfrac{AM}{AB} = \\dfrac{AN}{AC} = \\dfrac{1}{2}$ with common $\\angle A$, so $\\triangle AMN \\sim \\triangle ABC$.",
      reason: "2 sides prop. & inc. ∠",
    },
    {
      title: "對應角相等",
      titleEn: "Equal corresponding angles",
      statement: "由相似得 $\\angle AMN = \\angle ABC$，是一對同位角。",
      statementEn: "By similarity, $\\angle AMN = \\angle ABC$ (a pair of corresponding angles).",
      reason: "corr. ∠s, ~Δs",
    },
    {
      title: "因此平行",
      titleEn: "Parallel lines",
      statement: "同位角相等，所以 $MN \\parallel BC$。",
      statementEn: "Equal corresponding angles imply $MN \\parallel BC$.",
      reason: "corr. ∠s equal ⇒ ∥",
    },
    {
      title: "長度關係",
      titleEn: "Half length",
      statement: (v) => {
        const base = Math.round(v.base ?? 380);
        return `由相似比 $1 : 2$，$\\dfrac{MN}{BC} = \\dfrac{1}{2}$，即 $MN = \\dfrac{${base}}{2} = ${base / 2}$。中點定理得證。`;
      },
      statementEn: (v) => {
        const base = Math.round(v.base ?? 380);
        return `From ratio $1:2$, $MN = \\dfrac{1}{2} BC = ${base / 2}$.`;
      },
      reason: "mid-point theorem",
      note: "逆定理（intercept theorem 特例）：若 $M$ 是 $AB$ 中點且 $MN \\parallel BC$，則 $N$ 必是 $AC$ 中點。",
    },
  ],
  Figure: Midpoint,
};

export const similarScenes: Scene[] = [aaa, tests, areaRatio, midpoint];
