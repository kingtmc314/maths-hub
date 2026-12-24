import { P, add, angleOf, rad, rotate, sub, type Pt } from "@/lib/geo";
import { classifySSA } from "@/lib/geometryMath";
import type { Scene, SceneValues } from "@/lib/scenes";
import { DragPoint } from "@/components/geo/DragPoint";
import {
  AngleArc,
  Aux,
  Circle,
  Label,
  Morph,
  Point,
  Poly,
  RA,
  Seg,
  Ticks,
} from "@/components/geo/primitives";

const clampN = (n: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, n));

/* ------------------------------------------------------------------ 1. SSS */

const A = P(170, 160);
const B = P(110, 390);
const AC_SSS = 200;
const SHIFT_SSS: Pt = [330, 20];

function SSS({ values, onChange }: { values?: SceneValues; onChange?: (p: SceneValues) => void }) {
  const a = clampN(values?.a ?? 65, 30, 120);
  const dir = angleOf(A, B) - a;
  const C: Pt = [A[0] + AC_SSS * Math.cos(rad(dir)), A[1] + AC_SSS * Math.sin(rad(dir))];
  const D = add(A, SHIFT_SSS);
  const E = add(B, SHIFT_SSS);
  const F = add(C, SHIFT_SSS);
  return (
    <>
      <Poly points={[A, B, C]} />
      <Poly points={[D, E, F]} tone="muted" />

      <Ticks a={A} b={B} at={0} n={1} tone="blue" />
      <Ticks a={D} b={E} at={0} n={1} tone="blue" />
      <Ticks a={B} b={C} at={0} n={2} tone="coral" />
      <Ticks a={E} b={F} at={0} n={2} tone="coral" />
      <Ticks a={A} b={C} at={0} n={3} tone="mint" />
      <Ticks a={D} b={F} at={0} n={3} tone="mint" />

      <Morph at={1} to="translate(-330px, -20px)" dur={1.15} opacity={0.9}>
        <Poly points={[D, E, F]} tone="coral" w={2.2} fill="rgba(244,85,61,0.10)" />
      </Morph>
      <Label p={P(560, 470)} at={1} size={11} mono italic={false} tone="coral">
        平移 slide
      </Label>

      <Label p={P(380, 56)} at={2} size={19} tone="ink">
        {`AB = DE, BC = EF, AC = DF（∠A = ${a}°）`}
      </Label>
      <Label p={P(380, 492)} at={3} size={24} tone="coral">
        △ABC ≅ △DEF
      </Label>

      <Point p={A} label="A" at={0} dx={-12} dy={-6} anchor="end" />
      <Point p={B} label="B" at={0} dx={-12} dy={8} anchor="end" />
      <Point p={C} label="C" at={0} dx={8} dy={16} />
      <Point p={D} label="D" at={0} dx={-4} dy={-14} anchor="middle" />
      <Point p={E} label="E" at={0} dx={-8} dy={18} anchor="middle" />
      <Point p={F} label="F" at={0} dx={12} dy={10} />
      <Label p={P(C[0] + 18, C[1] - 2)} at={0} size={10} mono italic={false} tone="blue" anchor="start">
        拖動 C
      </Label>
      <DragPoint
        p={C}
        label=""
        r={11}
        onDrag={(x, y) => {
          const raw = angleOf(A, B) - angleOf(A, [x, y]);
          const next = ((raw % 360) + 360) % 360;
          onChange?.({ a: clampN(Math.round(next), 30, 120) });
        }}
      />
    </>
  );
}

const sss: Scene = {
  id: "sss",
  title: "SSS",
  zh: "三邊相等",
  caption: "三條邊定死了整個三角形",
  captionEn: "Three fixed side lengths lock the triangle rigidly",
  intuitionZh: "三支木條用螺絲釘成三角形，完全不會變形（這就是橋樑用三角形結構的原因），所以三邊定死，形狀就唯一確定。",
  intuitionEn: "Three rods pinned into a triangle cannot flex—fixing all three side lengths locks every angle uniquely.",
  params: [{ id: "a", label: "∠BAC", labelEn: "∠BAC", min: 30, max: 120, value: 65, unit: "°" }],
  steps: [
    {
      title: "給定條件",
      titleEn: "Given sides",
      statement: "在 $\\triangle ABC$ 與 $\\triangle DEF$ 中，$AB = DE$、$BC = EF$、$AC = DF$（相同刻度表示等長）。拖動 $C$ 改變形狀，兩邊依然全等。",
      statementEn: "In $\\triangle ABC$ and $\\triangle DEF$, $AB = DE$, $BC = EF$, $AC = DF$ (matching ticks).",
      note: "三組對應邊分別相等；$\\triangle DEF$ 是 $\\triangle ABC$ 的平移副本。",
      noteEn: "All three pairs of corresponding sides are equal.",
    },
    {
      title: "平移貼合",
      titleEn: "Translate to align",
      statement: "把 $\\triangle DEF$ 平移，使頂點 $D$ 與 $A$ 重合。",
      statementEn: "Translate $\\triangle DEF$ so vertex $D$ coincides with $A$.",
      reason: "translation",
    },
    {
      title: "三邊重合",
      titleEn: "Exact overlap",
      statement: "因三組對應邊分別等長，$E$ 必與 $B$ 重合、$F$ 必與 $C$ 重合，兩個三角形完全疊合。",
      statementEn: "With equal side lengths, $E$ lands on $B$ and $F$ lands on $C$ exactly.",
    },
    {
      title: "結論",
      titleEn: "Conclusion",
      statement: "三邊分別相等的兩個三角形全等：$\\triangle ABC \\cong \\triangle DEF$。",
      statementEn: "Hence $\\triangle ABC \\cong \\triangle DEF$.",
      reason: "SSS",
      note: "全等後，對應邊與對應角都相等（corr. sides / corr. ∠s, ≅Δs）。",
      noteEn: "Corresponding sides and angles of congruent triangles are equal.",
    },
  ],
  Figure: SSS,
};

/* ------------------------------------------------------------------ 2. SAS */

const A2 = P(200, 180);
const B2 = P(120, 390);
const ROT = -25;
const SHIFT: Pt = [270, 10];
const AC_LEN = 250;

function SAS({ values, onChange }: { values?: SceneValues; onChange?: (p: SceneValues) => void }) {
  const theta = Math.min(110, Math.max(35, values?.theta ?? 60));
  const alpha = Math.atan2(B2[1] - A2[1], B2[0] - A2[0]);
  const dir = alpha - (theta * Math.PI) / 180;
  const C2: Pt = [A2[0] + AC_LEN * Math.cos(dir), A2[1] + AC_LEN * Math.sin(dir)];
  const D2 = add(A2, SHIFT);
  const E2 = add(D2, rotate(sub(B2, A2), [0, 0], ROT));
  const F2 = add(D2, rotate(sub(C2, A2), [0, 0], ROT));
  return (
    <>
      <Poly points={[A2, B2, C2]} />
      <Poly points={[D2, E2, F2]} tone="muted" />
      <Ticks a={A2} b={B2} at={0} n={1} tone="blue" />
      <Ticks a={D2} b={E2} at={0} n={1} tone="blue" />
      <Ticks a={A2} b={C2} at={0} n={2} tone="coral" />
      <Ticks a={D2} b={F2} at={0} n={2} tone="coral" />
      <AngleArc v={A2} a={B2} b={C2} r={46} at={0} tone="mint" double showLabel={false} />
      <AngleArc v={D2} a={E2} b={F2} r={46} at={0} tone="mint" double showLabel={false} />
      <Label p={P(A2[0] + 62, A2[1] + 44)} at={0} size={16} tone="mint">
        a
      </Label>
      <Label p={P(D2[0] + 34, D2[1] + 62)} at={0} size={16} tone="mint">
        a
      </Label>
      <Morph
        at={2}
        to={`translate(${SHIFT[0]}px, ${SHIFT[1]}px) rotate(${ROT}deg)`}
        origin={`${A2[0]}px ${A2[1]}px`}
        dur={1.2}
        opacity={0.9}
      >
        <Poly points={[A2, B2, C2]} tone="coral" w={2.2} fill="rgba(244,85,61,0.10)" />
      </Morph>
      <Label p={P(380, 56)} at={1} size={19} tone="ink">
        {`AB = DE, AC = DF, ∠A = ∠D = ${theta}°`}
      </Label>
      <Label p={P(380, 492)} at={3} size={24} tone="coral">
        △ABC ≅ △DEF
      </Label>
      <Point p={A2} label="A" at={0} dx={-12} dy={-6} anchor="end" />
      <Point p={B2} label="B" at={0} dx={-12} dy={8} anchor="end" />
      <Point p={C2} label="C" at={0} dx={4} dy={18} anchor="middle" />
      <Point p={D2} label="D" at={0} dx={-2} dy={-14} anchor="middle" />
      <Point p={E2} label="E" at={0} dx={-10} dy={16} anchor="middle" />
      <Point p={F2} label="F" at={0} dx={10} dy={16} />
      <Label p={P(C2[0] + 16, C2[1] + 4)} at={0} size={10} mono italic={false} tone="blue" anchor="start">
        拖動 C
      </Label>
      <DragPoint
        p={C2}
        label=""
        r={11}
        onDrag={(x, y) => {
          let raw = angleOf(A2, B2) - angleOf(A2, [x, y]);
          raw = ((raw % 360) + 360) % 360;
          if (raw > 180) raw = 360 - raw;
          onChange?.({ theta: clampN(Math.round(raw), 35, 110) });
        }}
      />
    </>
  );
}

const sas: Scene = {
  id: "sas",
  title: "SAS",
  zh: "兩邊及其夾角",
  caption: "兩邊夾住的那個角，是關鍵",
  captionEn: "Two sides and the included angle between them determine the third side uniquely",
  intuitionZh: "固定圓規兩隻腳的長度和張開角度，兩腳尖的距離就唯一確定——所以角必須被兩條已知邊「夾在中間」！",
  intuitionEn: "Fix two compass legs and the angle between them: the gap between their tips is locked—so the angle MUST be included.",
  params: [{ id: "theta", label: "夾角 ∠A", labelEn: "Inc. ∠A", min: 35, max: 110, value: 60, unit: "°" }],
  steps: [
    {
      title: "給定條件",
      titleEn: "Given conditions",
      statement: (v) => `$AB = DE$、$AC = DF$，且夾角 $\\angle A = \\angle D = \\textcolor{#0f9f7f}{${Math.round(v.theta ?? 60)}^\\circ}$。`,
      statementEn: (v) => `$AB = DE$, $AC = DF$, and included angle $\\angle A = \\angle D = \\textcolor{#0f9f7f}{${Math.round(v.theta ?? 60)}^\\circ}$.`,
      note: "「夾角」必須由這兩條邊圍成，不能是其他角（否則變成 SSA）。",
      noteEn: "The angle must lie directly between the two known sides.",
    },
    {
      title: "記錄條件",
      titleEn: "Verify pair-by-pair",
      statement: "兩組對應邊及其夾角分別相等。",
      statementEn: "Two pairs of corresponding sides and their included angle match.",
    },
    {
      title: "旋轉加平移",
      titleEn: "Rotate & translate",
      statement: "把 $\\triangle ABC$ 旋轉再平移，使 $A$ 與 $D$ 重合、$AB$ 落在 $DE$ 上。因夾角相等，$AC$ 亦落在 $DF$ 上。",
      statementEn: "Rotate and translate $\\triangle ABC$ so $AB$ aligns with $DE$; equal included angles force $AC$ onto $DF$.",
    },
    {
      title: "結論",
      titleEn: "Conclusion",
      statement: (v) =>
        `$B$ 與 $E$、$C$ 與 $F$ 分別重合，故 $\\triangle ABC \\cong \\triangle DEF$（SAS，夾角 $${Math.round(v.theta ?? 60)}^\\circ$）。`,
      statementEn: (v) =>
        `Therefore $\\triangle ABC \\cong \\triangle DEF$ (SAS with included angle $${Math.round(v.theta ?? 60)}^\\circ$).`,
      reason: "SAS",
    },
  ],
  Figure: SAS,
};

/* ------------------------------------------------------------------ 3. ASA / AAS */

const B3 = P(70, 410);
const C3 = P(370, 410);
const SHIFT_ASA: Pt = [360, 20];

function ASA({ values, onChange }: { values?: SceneValues; onChange?: (p: SceneValues) => void }) {
  const b = clampN(values?.b ?? 55, 30, 70);
  const c = clampN(values?.c ?? 55, 30, 70);
  const base = C3[0] - B3[0];
  const t = (base * Math.sin(rad(c))) / Math.sin(rad(b + c));
  const A3: Pt = [B3[0] + t * Math.cos(rad(b)), B3[1] - t * Math.sin(rad(b))];
  const D3 = add(A3, SHIFT_ASA);
  const E3 = add(B3, SHIFT_ASA);
  const F3 = add(C3, SHIFT_ASA);
  const aAngle = 180 - b - c;
  return (
    <>
      <Poly points={[A3, B3, C3]} />
      <Poly points={[D3, E3, F3]} tone="muted" />

      <Ticks a={B3} b={C3} at={0} n={1} tone="blue" />
      <Ticks a={E3} b={F3} at={0} n={1} tone="blue" />

      <AngleArc v={B3} a={A3} b={C3} r={40} at={0} tone="coral" double showLabel={false} />
      <AngleArc v={E3} a={D3} b={F3} r={40} at={0} tone="coral" double showLabel={false} />
      <AngleArc v={C3} a={A3} b={B3} r={40} at={0} tone="mint" showLabel={false} />
      <AngleArc v={F3} a={D3} b={E3} r={40} at={0} tone="mint" showLabel={false} />

      <Label p={P(B3[0] + 40, B3[1] - 42)} at={0} size={16} tone="coral">
        {`b=${b}°`}
      </Label>
      <Label p={P(E3[0] + 40, E3[1] - 42)} at={0} size={16} tone="coral">
        {`b=${b}°`}
      </Label>
      <Label p={P(C3[0] - 50, C3[1] - 40)} at={0} size={16} tone="mint">
        {`c=${c}°`}
      </Label>
      <Label p={P(F3[0] - 50, F3[1] - 40)} at={0} size={16} tone="mint">
        {`c=${c}°`}
      </Label>

      <AngleArc v={A3} a={B3} b={C3} r={52} at={1} tone="violet" label="a" />
      <AngleArc v={D3} a={E3} b={F3} r={52} at={1} tone="violet" label="a" />

      <Morph at={3} to="translate(-360px, -20px)" dur={1.15} opacity={0.9}>
        <Poly points={[D3, E3, F3]} tone="coral" w={2.2} fill="rgba(244,85,61,0.10)" />
      </Morph>

      <Label p={P(372, 56)} at={1} size={16} tone="violet" mono italic={false}>
        {`∠A = 180° − ${b}° − ${c}° = ${aAngle}° = ∠D`}
      </Label>
      <Label p={P(380, 492)} at={4} size={23} tone="coral">
        △ABC ≅ △DEF
      </Label>

      <Point p={A3} label="A" at={0} dx={-10} dy={-10} anchor="end" />
      <Point p={B3} label="B" at={0} dx={-12} dy={8} anchor="end" />
      <Point p={C3} label="C" at={0} dx={6} dy={18} anchor="middle" />
      <Point p={D3} label="D" at={0} dx={-2} dy={-14} anchor="middle" />
      <Point p={E3} label="E" at={0} dx={-10} dy={16} anchor="middle" />
      <Point p={F3} label="F" at={0} dx={10} dy={14} />
      <Label p={P(A3[0] + 18, A3[1] - 2)} at={0} size={10} mono italic={false} tone="blue" anchor="start">
        拖動 A
      </Label>
      <DragPoint
        p={A3}
        label=""
        r={11}
        onDrag={(x, y) => {
          const nb = Math.round((Math.atan2(B3[1] - y, x - B3[0]) * 180) / Math.PI);
          const nc = Math.round((Math.atan2(C3[1] - y, C3[0] - x) * 180) / Math.PI);
          onChange?.({ b: clampN(nb, 30, 70), c: clampN(nc, 30, 70) });
        }}
      />
    </>
  );
}

const asa: Scene = {
  id: "asa",
  title: "ASA & AAS",
  zh: "兩角及一邊",
  caption: "第三個角由內角和自動確定",
  captionEn: "Knowing two angles fixes the third angle, so AAS reduces to ASA",
  intuitionZh: "知道兩隻角就等於知道全部三隻角（180° 減去兩角）。只要再配上一條對應邊定出大小，整個三角形就完全確定。",
  intuitionEn: "Two angles automatically give the third (via 180°). One matching side then fixes the scale uniquely.",
  params: [
    { id: "b", label: "∠B", labelEn: "∠B", min: 30, max: 70, value: 55, unit: "°" },
    { id: "c", label: "∠C", labelEn: "∠C", min: 30, max: 70, value: 55, unit: "°" },
  ],
  steps: [
    {
      title: "給定條件",
      titleEn: "Given conditions",
      statement: (v) => `$\\angle B = \\angle E = \\textcolor{#f4553d}{${Math.round(v.b ?? 55)}^\\circ}$、$\\angle C = \\angle F = \\textcolor{#0f9f7f}{${Math.round(v.c ?? 55)}^\\circ}$，且夾邊 $BC = EF$。`,
      statementEn: (v) => `$\\angle B = \\angle E = ${Math.round(v.b ?? 55)}^\\circ$, $\\angle C = \\angle F = ${Math.round(v.c ?? 55)}^\\circ$, and included side $BC = EF$.`,
      note: "這是 ASA：兩角及其夾邊。拖動 $A$ 或拉動滑桿，兩邊依然全等。",
    },
    {
      title: "第三個角也相等",
      titleEn: "Third angle deduced",
      statement: (v) => {
        const b = Math.round(v.b ?? 55);
        const c = Math.round(v.c ?? 55);
        return `由三角形內角和，$\\angle A = 180^\\circ - ${b}^\\circ - ${c}^\\circ = \\textcolor{#7c3aed}{${180 - b - c}^\\circ} = \\angle D$。`;
      },
      statementEn: (v) => {
        const b = Math.round(v.b ?? 55);
        const c = Math.round(v.c ?? 55);
        return `By angle sum of a triangle, $\\angle A = 180^\\circ - ${b}^\\circ - ${c}^\\circ = ${180 - b - c}^\\circ = \\angle D$.`;
      },
      reason: "∠ sum of Δ",
    },
    {
      title: "AAS 化為 ASA",
      titleEn: "AAS becomes ASA",
      statement: "若原本已知的是兩角及其中一角的對邊（AAS），先用內角和求出第三角，便同樣有「兩角及夾邊」。",
      statementEn: "If given AAS instead, deducing the third angle immediately turns it into ASA.",
      reason: "AAS",
    },
    {
      title: "貼合",
      titleEn: "Align & overlap",
      statement: "把 $\\triangle DEF$ 平移，使 $E$ 與 $B$、$F$ 與 $C$ 重合；因三角皆等，$D$ 必與 $A$ 重合。",
      statementEn: "Translate $\\triangle DEF$ so $EF$ matches $BC$; equal rays force $D$ onto $A$.",
    },
    {
      title: "結論",
      titleEn: "Conclusion",
      statement: "兩角及夾邊（ASA）或兩角及對邊（AAS）相等，故 $\\triangle ABC \\cong \\triangle DEF$。",
      statementEn: "Therefore $\\triangle ABC \\cong \\triangle DEF$ by ASA / AAS.",
      reason: "ASA / AAS",
    },
  ],
  Figure: ASA,
};

/* ------------------------------------------------------------------ 4. RHS */

const C4 = P(200, 380);
const HYP = 300;
const SHIFT_RHS: Pt = [270, 10];

function RHS({ values, onChange }: { values?: SceneValues; onChange?: (p: SceneValues) => void }) {
  const leg = clampN(values?.leg ?? 180, 120, 250);
  const A4: Pt = [C4[0], C4[1] - leg];
  const bc = Math.sqrt(HYP * HYP - leg * leg);
  const B4: Pt = [C4[0] + bc, C4[1]];
  const D4 = add(A4, SHIFT_RHS);
  const E4 = add(B4, SHIFT_RHS);
  const F4 = add(C4, SHIFT_RHS);
  return (
    <>
      <Poly points={[A4, B4, C4]} />
      <Poly points={[D4, E4, F4]} tone="muted" />

      <RA v={C4} a={A4} b={B4} at={0} size={15} tone="coral" />
      <RA v={F4} a={D4} b={E4} at={0} size={15} tone="coral" />

      <Ticks a={A4} b={B4} at={1} n={3} tone="violet" />
      <Ticks a={D4} b={E4} at={1} n={3} tone="violet" />
      <Ticks a={A4} b={C4} at={2} n={1} tone="blue" />
      <Ticks a={D4} b={F4} at={2} n={1} tone="blue" />

      <Morph at={3} to={`translate(${-SHIFT_RHS[0]}px, ${-SHIFT_RHS[1]}px)`} dur={1.15} opacity={0.9}>
        <Poly points={[D4, E4, F4]} tone="coral" w={2.2} fill="rgba(244,85,61,0.10)" />
      </Morph>

      <Label p={P(380, 56)} at={1} size={17} tone="violet" mono italic={false}>
        {`AB = DE = ${HYP}（斜邊）· AC = DF = ${leg}`}
      </Label>
      <Label p={P(380, 84)} at={1} size={14} tone="ink" mono italic={false}>
        {`BC = EF = √(${HYP}² − ${leg}²) = ${bc.toFixed(1)}`}
      </Label>
      <Label p={P(380, 492)} at={4} size={24} tone="coral">
        △ABC ≅ △DEF
      </Label>

      <Point p={A4} label="A" at={0} dx={-10} dy={-8} anchor="end" />
      <Point p={B4} label="B" at={0} dx={10} dy={14} />
      <Point p={C4} label="C" at={0} dx={-10} dy={14} anchor="end" />
      <Point p={D4} label="D" at={0} dx={-10} dy={-8} anchor="end" />
      <Point p={E4} label="E" at={0} dx={10} dy={14} />
      <Point p={F4} label="F" at={0} dx={-10} dy={14} anchor="end" />
      <Label p={P(A4[0] - 18, A4[1] + 4)} at={0} size={10} mono italic={false} tone="blue" anchor="end">
        拖動 A
      </Label>
      <DragPoint
        p={A4}
        label=""
        r={11}
        onDrag={(_x, y) => onChange?.({ leg: clampN(Math.round(C4[1] - y), 120, 250) })}
      />
    </>
  );
}

const rhs: Scene = {
  id: "rhs",
  title: "RHS",
  zh: "斜邊及一股",
  caption: "直角、斜邊、一股，足夠了",
  captionEn: "Right angle + hypotenuse + one leg determines the other leg via Pythagoras",
  intuitionZh: "其實 RHS 就是「有直角的 SSA 特例」：當非夾角剛好是 90°，斜邊必大於股，勾股定理把第三邊鎖死成唯一正數！",
  intuitionEn: "RHS is the unique special case of SSA where the angle is 90°—Pythagoras locks the third side to a single value.",
  params: [{ id: "leg", label: "股 AC", labelEn: "Leg AC", min: 120, max: 250, value: 180 }],
  steps: [
    {
      title: "兩個直角三角形",
      titleEn: "Right angles",
      statement: "$\\angle C = \\angle F = 90^\\circ$（以直角記號標示）。拖動 $A$ 改變股長，兩邊仍然全等。",
      statementEn: "$\\angle C = \\angle F = 90^\\circ$. Drag $A$ to vary the leg.",
    },
    {
      title: "斜邊相等",
      titleEn: "Equal hypotenuses",
      statement: `$AB = DE = ${HYP}$，即兩三角形的斜邊（直角對邊）相等。`,
      statementEn: `$AB = DE = ${HYP}$ (hypotenuses opposite the right angles are equal).`,
    },
    {
      title: "一股相等",
      titleEn: "Equal legs",
      statement: (v) => {
        const leg = Math.round(v.leg ?? 180);
        const bc = Math.sqrt(HYP * HYP - leg * leg);
        return `$AC = DF = ${leg}$；由畢氏定理，$BC = EF = \\sqrt{${HYP}^2 - ${leg}^2} = ${bc.toFixed(1)}$。`;
      },
      statementEn: (v) => {
        const leg = Math.round(v.leg ?? 180);
        const bc = Math.sqrt(HYP * HYP - leg * leg);
        return `$AC = DF = ${leg}$; by Pythagoras' theorem, $BC = EF = \\sqrt{${HYP}^2 - ${leg}^2} = ${bc.toFixed(1)}$.`;
      },
      note: "DSE 陷阱：如果相等的是「兩股 + 夾直角」，理由應寫 SAS，而非 RHS！",
      noteEn: "DSE trap: two equal legs + included 90° is SAS, not RHS!",
    },
    {
      title: "貼合",
      titleEn: "Align & overlap",
      statement: "平移 $\\triangle DEF$ 使 $F$ 與 $C$、$D$ 與 $A$ 重合；因 $\\angle C = 90^\\circ$ 且 $EF = CB$，故 $E$ 與 $B$ 重合。",
      statementEn: "Translating $\\triangle DEF$ aligns $F$ to $C$, $D$ to $A$, and $E$ to $B$ along ray $CB$.",
    },
    {
      title: "結論",
      titleEn: "Conclusion",
      statement: "斜邊及一股分別相等的兩個直角三角形全等：$\\triangle ABC \\cong \\triangle DEF$。",
      statementEn: "Hence $\\triangle ABC \\cong \\triangle DEF$ (RHS).",
      reason: "RHS",
    },
  ],
  Figure: RHS,
};

/* ------------------------------------------------------------------ 5. SSA is not a test (0 / 1 / 2 solutions!) */

const A5 = P(130, 390);
const AC5 = 220;
const BASE_END = P(720, 390);
const SSA_EPS = 0.55;

function SSA({ values, onChange }: { values?: SceneValues; onChange?: (p: SceneValues) => void }) {
  const ang = clampN(values?.ang ?? 30, 20, 55);
  const r = clampN(values?.r ?? 160, 60, 270);
  const res = classifySSA(ang, AC5, r, SSA_EPS);
  const C5: Pt = [A5[0] + AC5 * Math.cos(rad(ang)), A5[1] - AC5 * Math.sin(rad(ang))];
  const H5: Pt = [C5[0], A5[1]];

  const bPoints: Pt[] = res.solutions.map((s) => P(A5[0] + s.abLength, A5[1]));
  const radiusHandle: Pt =
    bPoints.length > 0
      ? bPoints[bPoints.length - 1]
      : P(C5[0], Math.min(485, C5[1] + r));

  // If r >= AC, behind-ray intersection lies at or left of A — show an invalid × marker, NEVER a triangle.
  const behindPt: Pt | null =
    res.behindRayOffset !== null && A5[0] + res.behindRayOffset >= 24
      ? P(A5[0] + res.behindRayOffset, A5[1])
      : null;

  const badgeTone =
    res.count === 2 ? "coral" : res.count === 1 ? "mint" : "amber";
  const badgeText =
    res.count === 0
      ? `0 解（無三角形）：r = ${r} < h = ${res.altitude.toFixed(1)}`
      : res.kind === "tangent"
        ? `1 解（唯一・直角相切）：r ≈ h = ${res.altitude.toFixed(1)}`
        : res.count === 2
          ? `2 解（SSA 反例！）：h = ${res.altitude.toFixed(1)} < r = ${r} < AC = ${AC5}`
          : `1 解（唯一・長邊）：r = ${r} ≥ AC = ${AC5}（只取射線 AB 上交點）`;

  return (
    <>
      <defs>
        <clipPath id="ssa-stage-clip">
          <rect x="8" y="8" width="744" height="504" rx="6" />
        </clipPath>
      </defs>

      {/* Ray AB (positive direction only!) with arrow tip */}
      <Seg a={A5} b={BASE_END} w={2.2} />
      <path
        d={`M ${BASE_END[0] - 10} ${BASE_END[1] - 5} L ${BASE_END[0]} ${BASE_END[1]} L ${BASE_END[0] - 10} ${BASE_END[1] + 5}`}
        fill="none"
        stroke="var(--ink)"
        strokeWidth={2}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <Label p={P(BASE_END[0] - 8, BASE_END[1] + 20)} at={0} size={11} mono italic={false} tone="muted" anchor="end">
        射線 AB (ray AB)
      </Label>

      {/* Faint backward dotted line ONLY when r >= AC to show why the other intersection is invalid */}
      {res.kind === "unique-long" ? (
        <Seg a={P(20, A5[1])} b={A5} at={1} tone="muted" w={1.2} dash="4 6" opacity={0.5} />
      ) : null}

      {/* Fixed side AC & angle A */}
      <Seg a={A5} b={C5} w={2.4} />
      <AngleArc v={A5} a={P(A5[0] + 90, A5[1])} b={C5} r={52} at={0} tone="mint" label={`${ang}°`} labelR={74} double />
      <Ticks a={A5} b={C5} at={0} n={1} tone="ink" />
      <Label
        p={P((A5[0] + C5[0]) / 2 - 22, (A5[1] + C5[1]) / 2 - 12)}
        at={0}
        size={13}
        mono
        italic={false}
        tone="ink"
      >
        {`AC = ${AC5}`}
      </Label>

      {/* Altitude h = AC sin A */}
      <Aux a={C5} b={H5} at={0} tone="mint" w={1.8} extend={0} />
      <RA v={H5} a={A5} b={C5} at={0} size={12} tone="mint" />
      <Label
        p={P(H5[0] + 8, (C5[1] + H5[1]) / 2)}
        at={0}
        size={12.5}
        mono
        italic={false}
        tone="mint"
        anchor="start"
      >
        {`h = ${res.altitude.toFixed(1)}`}
      </Label>
      <Point p={H5} label="H" at={0} tone="mint" r={2.8} dx={0} dy={18} anchor="middle" />

      {/* Circle centered at C of radius r (clipped cleanly to viewport) */}
      <g clipPath="url(#ssa-stage-clip)">
        <Circle c={C5} r={r} at={1} tone="amber" w={1.6} dash="6 5" opacity={0.95} />
      </g>

      {/* CASE 0: No intersection — show gap to ray AB */}
      {res.count === 0 ? (
        <>
          <Seg a={C5} b={P(C5[0], C5[1] + r)} at={1} tone="amber" w={2.2} />
          <Label
            p={P(C5[0] - 12, C5[1] + r / 2)}
            at={1}
            size={13}
            mono
            italic={false}
            tone="amber"
            anchor="end"
          >
            {`r = ${r}`}
          </Label>
          <Label p={P(C5[0], H5[1] - 12)} at={2} size={12} mono italic={false} tone="coral" anchor="middle">
            {`尚差 ${(res.altitude - r).toFixed(1)}，碰不到射線 AB`}
          </Label>
        </>
      ) : null}

      {/* CASE 1a: Tangent (r ≈ h) — unique right triangle */}
      {res.kind === "tangent" && bPoints[0] ? (
        <>
          <Poly points={[A5, bPoints[0], C5]} at={1} fill="rgba(15,159,127,0.10)" tone="mint" w={2.2} />
          <Seg a={C5} b={bPoints[0]} at={1} tone="mint" w={2.6} />
          <Ticks a={C5} b={bPoints[0]} at={1} n={2} tone="mint" />
          <Point p={bPoints[0]} label="B (=H)" at={1} tone="mint" r={4.5} dx={0} dy={22} anchor="middle" />
        </>
      ) : null}

      {/* CASE 2: Ambiguous (h < r < AC) — TWO valid non-congruent triangles on ray AB! */}
      {res.kind === "ambiguous" && bPoints.length === 2 ? (
        <>
          <Poly points={[A5, bPoints[0], C5]} at={2} fill="rgba(47,75,240,0.10)" tone="blue" w={1.6} />
          <Poly points={[A5, bPoints[1], C5]} at={2} fill="rgba(244,85,61,0.07)" tone="coral" w={1.6} />
          <Seg a={C5} b={bPoints[0]} at={1} tone="blue" w={2.5} />
          <Seg a={C5} b={bPoints[1]} at={1} tone="coral" w={2.5} />
          <Ticks a={C5} b={bPoints[0]} at={1} n={2} tone="blue" />
          <Ticks a={C5} b={bPoints[1]} at={1} n={2} tone="coral" />
          <AngleArc v={bPoints[0]} a={A5} b={C5} r={24} at={2} tone="blue" showLabel={false} />
          <AngleArc v={bPoints[1]} a={A5} b={C5} r={28} at={2} tone="coral" showLabel={false} />
          <Point p={bPoints[0]} label="B₁" at={1} tone="blue" r={4.5} dx={-6} dy={22} anchor="middle" />
          <Point p={bPoints[1]} label="B₂" at={1} tone="coral" r={4.5} dx={6} dy={22} anchor="middle" />
          <Label
            p={P((C5[0] + bPoints[1][0]) / 2 + 16, (C5[1] + bPoints[1][1]) / 2 - 6)}
            at={1}
            size={13}
            mono
            italic={false}
            tone="coral"
            anchor="start"
          >
            {`r = ${r}`}
          </Label>
          <Label p={P(380, 466)} at={2} size={14} mono italic={false} tone="ink">
            {`∠AB₁C = ${res.solutions[0].angleB.toFixed(1)}°（鈍角）  ≠  ∠AB₂C = ${res.solutions[1].angleB.toFixed(1)}°（銳角）`}
          </Label>
        </>
      ) : null}

      {/* CASE 1b: Unique long side (r >= AC) — ONLY B₂ on positive ray AB! */}
      {res.kind === "unique-long" && bPoints[0] ? (
        <>
          <Poly points={[A5, bPoints[0], C5]} at={1} fill="rgba(15,159,127,0.09)" tone="mint" w={1.8} />
          <Seg a={C5} b={bPoints[0]} at={1} tone="coral" w={2.5} />
          <Ticks a={C5} b={bPoints[0]} at={1} n={2} tone="coral" />
          <Point p={bPoints[0]} label="B" at={1} tone="coral" r={4.5} dx={6} dy={22} anchor="middle" />
          <Label
            p={P((C5[0] + bPoints[0][0]) / 2 + 16, (C5[1] + bPoints[0][1]) / 2 - 6)}
            at={1}
            size={13}
            mono
            italic={false}
            tone="coral"
            anchor="start"
          >
            {`r = ${r}`}
          </Label>
          {behindPt ? (
            <g className="anim-fade">
              <line
                x1={behindPt[0] - 5}
                y1={behindPt[1] - 5}
                x2={behindPt[0] + 5}
                y2={behindPt[1] + 5}
                stroke="var(--coral)"
                strokeWidth={2}
              />
              <line
                x1={behindPt[0] + 5}
                y1={behindPt[1] - 5}
                x2={behindPt[0] - 5}
                y2={behindPt[1] + 5}
                stroke="var(--coral)"
                strokeWidth={2}
              />
              <Label p={P(behindPt[0], behindPt[1] + 22)} at={1} size={10.5} mono italic={false} tone="coral">
                射線外 (無效)
              </Label>
            </g>
          ) : null}
        </>
      ) : null}

      {/* Top status banner */}
      <rect
        x={38}
        y={20}
        width={684}
        height={38}
        rx={19}
        fill="#fffdf8"
        stroke={res.count === 2 ? "var(--coral)" : res.count === 1 ? "var(--mint)" : "var(--amber)"}
        strokeWidth={1.4}
      />
      <Label p={P(380, 39)} at={0} size={14} mono italic={false} tone={badgeTone} weight={600}>
        {badgeText}
      </Label>

      <Point p={A5} label="A" at={0} dx={-12} dy={8} anchor="end" />
      <Point p={C5} label="C" at={0} dx={10} dy={-12} />
      <Label p={P(C5[0] + 18, C5[1] + 2)} at={0} size={10} mono italic={false} tone="blue" anchor="start">
        拖動 C
      </Label>
      <DragPoint
        p={C5}
        label=""
        r={12}
        onDrag={(x, y) => {
          const next = (Math.atan2(A5[1] - y, x - A5[0]) * 180) / Math.PI;
          onChange?.({ ang: clampN(Math.round(next), 20, 55) });
        }}
      />
      <DragPoint
        p={radiusHandle}
        label=""
        r={12}
        tone="var(--coral)"
        onDrag={(x, y) =>
          onChange?.({ r: clampN(Math.round(Math.hypot(x - C5[0], y - C5[1])), 60, 270) })
        }
      />
    </>
  );
}

const ssa: Scene = {
  id: "ssa",
  title: "Why not SSA?",
  zh: "為何 SSA 不行（0/1/2 解全析）",
  caption: "比較對邊 r 與垂高 h = AC sin A、鄰邊 AC，即時分辨 0 / 1 / 2 個三角形",
  captionEn: "Compare opposite side r against altitude h = AC sin A and side AC to classify 0, 1, or 2 triangles",
  intuitionZh: "以 C 為圓心、r 為半徑畫圓去切射線 AB：圓太短 (r < h) 碰不到線→0 解；剛好相切 (r = h)→1 個直角三角形；半徑介於 h 與 AC 之間→在射線上切出 B₁、B₂ 兩個點→2 個不全等三角形（反例！）；半徑 ≥ AC 時左交點跑去 A 點後面→只有 1 解。",
  intuitionEn: "Swing a compass of radius r from C toward ray AB: too short (r < h) misses (0); tangent (r = h) gives 1 right triangle; between h and AC hits twice at B₁, B₂ (2 triangles — the SSA counterexample!); r ≥ AC puts the second hit behind A (1 unique triangle).",
  presets: [
    { id: "zero", labelZh: "0 解 (r < h)", labelEn: "0 sol (r < h)", values: { ang: 30, r: 85 }, step: 3 },
    { id: "tangent", labelZh: "1 解・直角 (r = h)", labelEn: "1 sol · tangent", values: { ang: 30, r: 110 }, step: 3 },
    { id: "two", labelZh: "2 解・反例 (h < r < AC)", labelEn: "2 sol · counterexample", values: { ang: 30, r: 160 }, step: 3 },
    { id: "long", labelZh: "1 解・長邊 (r ≥ AC)", labelEn: "1 sol (r ≥ AC)", values: { ang: 30, r: 245 }, step: 3 },
  ],
  params: [
    { id: "ang", label: "∠A", labelEn: "∠A", min: 20, max: 55, value: 30, unit: "°" },
    { id: "r", label: "對邊 CB (r)", labelEn: "Side CB (r)", min: 60, max: 270, value: 160 },
  ],
  steps: [
    {
      title: "計算垂高 h",
      titleEn: "Compute altitude h",
      statement: (v) => {
        const ang = clampN(v.ang ?? 30, 20, 55);
        const r = clampN(v.r ?? 160, 60, 270);
        const res = classifySSA(ang, AC5, r, SSA_EPS);
        return `已知 $\\angle A = ${ang}^\\circ$、$AC = ${AC5}$、對邊 $r = CB = ${r}$。由 $C$ 向射線 $AB$ 作垂高 $\\textcolor{#0f9f7f}{h = AC \\sin A = ${AC5} \\sin ${ang}^\\circ = ${res.altitude.toFixed(1)}}$。`;
      },
      statementEn: (v) => {
        const ang = clampN(v.ang ?? 30, 20, 55);
        const r = clampN(v.r ?? 160, 60, 270);
        const res = classifySSA(ang, AC5, r, SSA_EPS);
        return `Given $\\angle A = ${ang}^\\circ$, $AC = ${AC5}$, opposite side $r = CB = ${r}$. The altitude to ray $AB$ is $\\textcolor{#0f9f7f}{h = AC \\sin A = ${res.altitude.toFixed(1)}}$.`;
      },
      note: "「邊-邊-角」(SSA) 的解數取決於 $r$ 與 $h$、$AC$ 的大小關係。",
    },
    {
      title: "以 C 為圓心作圓",
      titleEn: "Draw circle at C",
      statement: (v) => {
        const ang = clampN(v.ang ?? 30, 20, 55);
        const r = clampN(v.r ?? 160, 60, 270);
        const res = classifySSA(ang, AC5, r, SSA_EPS);
        if (res.count === 0) {
          return `以 $C$ 為圓心、$r = ${r}$ 作圓。因 $r = ${r} < h = ${res.altitude.toFixed(1)}$，圓完全碰不到射線 $AB$！`;
        }
        if (res.kind === "tangent") {
          return `以 $C$ 為圓心、$r = ${r} \\approx h$ 作圓，圓恰好與射線 $AB$ 相切於垂足 $H$（僅 1 個交點）。`;
        }
        if (res.count === 2) {
          return `以 $C$ 為圓心、$r = ${r}$ 作圓。因 $\\textcolor{#0f9f7f}{h = ${res.altitude.toFixed(1)}} < \\textcolor{#f4553d}{r = ${r}} < AC = ${AC5}$，圓在**正射線 $AB$ 上**交出 $\\textcolor{#2f4bf0}{B_1}$ 與 $\\textcolor{#f4553d}{B_2}$ 兩點！`;
        }
        return `以 $C$ 為圓心、$r = ${r} \\ge AC = ${AC5}$ 作圓。左邊交點落在 $A$ 點或射線 $AB$ 背後（$\\angle A$ 不再成立），正射線 $AB$ 上只有唯一交點 $B$！`;
      },
      statementEn: (v) => {
        const ang = clampN(v.ang ?? 30, 20, 55);
        const r = clampN(v.r ?? 160, 60, 270);
        const res = classifySSA(ang, AC5, r, SSA_EPS);
        if (res.count === 0) return `Circle $(C, r=${r})$ misses ray $AB$ since $r < h = ${res.altitude.toFixed(1)}$.`;
        if (res.kind === "tangent") return `Circle $(C, r=${r})$ is tangent to ray $AB$ at foot $H$.`;
        if (res.count === 2) return `Since $h < r < AC$, circle $(C, r=${r})$ meets positive ray $AB$ at TWO points $B_1, B_2$.`;
        return `Since $r \\ge AC$, the left intersection lies at or behind $A$, leaving only ONE valid intersection $B$ on ray $AB$.`;
      },
      reason: "construction",
    },
    {
      title: "即時分類結果",
      titleEn: "Live classification",
      statement: (v) => {
        const ang = clampN(v.ang ?? 30, 20, 55);
        const r = clampN(v.r ?? 160, 60, 270);
        const res = classifySSA(ang, AC5, r, SSA_EPS);
        if (res.count === 0) {
          return `**0 個三角形**：$r < h$ 時無法構成三角形。`;
        }
        if (res.kind === "tangent") {
          return `**唯一 1 個直角三角形** $\\triangle AHC$（$\\angle H = 90^\\circ$，即 RHS 情況）。`;
        }
        if (res.count === 2) {
          const [s1, s2] = res.solutions;
          return `**2 個不全等三角形**：$\\textcolor{#2f4bf0}{\\triangle AB_1C}$（鈍角 $\\angle B_1 = ${s1.angleB.toFixed(1)}^\\circ$）與 $\\textcolor{#f4553d}{\\triangle AB_2C}$（銳角 $\\angle B_2 = ${s2.angleB.toFixed(1)}^\\circ$）滿足完全相同的 SSA，但並不全等！`;
        }
        return `**唯一 1 個三角形** $\\triangle ABC$（$\\angle B = ${res.solutions[0].angleB.toFixed(1)}^\\circ$）。注意我們絕不能把射線背後的無效交點畫成三角形。`;
      },
      statementEn: (v) => {
        const ang = clampN(v.ang ?? 30, 20, 55);
        const r = clampN(v.r ?? 160, 60, 270);
        const res = classifySSA(ang, AC5, r, SSA_EPS);
        if (res.count === 0) return `0 triangles: $r < h$ cannot close a triangle.`;
        if (res.kind === "tangent") return `1 unique right triangle $\\triangle AHC$ ($\\angle H = 90^\\circ$, matching RHS).`;
        if (res.count === 2) {
          const [s1, s2] = res.solutions;
          return `2 non-congruent triangles: $\\triangle AB_1C$ ($\\angle B_1 = ${s1.angleB.toFixed(1)}^\\circ$) and $\\triangle AB_2C$ ($\\angle B_2 = ${s2.angleB.toFixed(1)}^\\circ$) share the exact same SSA!`;
        }
        return `1 unique triangle $\\triangle ABC$ ($\\angle B = ${res.solutions[0].angleB.toFixed(1)}^\\circ$) on positive ray $AB$.`;
      },
    },
    {
      title: "結論",
      titleEn: "Conclusion",
      statement: "由於 $h < r < AC$ 時會出現**兩個不全等三角形**，SSA 一般不能保證全等，因此不在 DSE 五個全等判定條件（SSS、SAS、ASA、AAS、RHS）之列。",
      statementEn: "Because $h < r < AC$ produces two non-congruent triangles, SSA is NOT a valid congruence test.",
      note: "切點 $r = h$ 時 $\\angle B = 90^\\circ$，就是有效的 RHS！",
      noteEn: "When $r = h$, $\\angle B = 90^\\circ$—which is precisely valid RHS.",
    },
  ],
  Figure: SSA,
};

export const congruentScenes: Scene[] = [sss, sas, asa, rhs, ssa];
