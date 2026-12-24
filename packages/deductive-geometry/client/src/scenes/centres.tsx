import { P, add, dist, footOfPerp, intersect, mid, mul, perp, unit, type Pt } from "@/lib/geo";
import type { Scene, SceneValues } from "@/lib/scenes";
import { DragPoint } from "@/components/geo/DragPoint";
import {
  AngleArc,
  Aux,
  Circle,
  Label,
  Point,
  Poly,
  RA,
  Seg,
  Ticks,
} from "@/components/geo/primitives";

const VIEWBOX = "0 0 760 620";
const clampN = (n: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, n));

function bisector(a: Pt, b: Pt, len = 420): [Pt, Pt] {
  const m = mid(a, b);
  const n = perp(unit(a, b));
  return [add(m, mul(n, len)), add(m, mul(n, -len))];
}

/** Everything the five centre scenes need, recomputed from three vertices. */
function solveTri(A: Pt, B: Pt, C: Pt) {
  const D = mid(B, C);
  const E = mid(C, A);
  const F = mid(A, B);
  const G: Pt = [(A[0] + B[0] + C[0]) / 3, (A[1] + B[1] + C[1]) / 3];

  const pbBC = bisector(B, C);
  const pbCA = bisector(C, A);
  const O = intersect(pbBC[0], pbBC[1], pbCA[0], pbCA[1]);
  const R = dist(O, A);

  const a = dist(B, C);
  const b = dist(C, A);
  const c = dist(A, B);
  const per = a + b + c;
  const I: Pt = [
    (a * A[0] + b * B[0] + c * C[0]) / per,
    (a * A[1] + b * B[1] + c * C[1]) / per,
  ];
  const IR =
    Math.abs((B[0] - I[0]) * (C[1] - I[1]) - (B[1] - I[1]) * (C[0] - I[0])) / a;

  const H: Pt = [A[0] + B[0] + C[0] - 2 * O[0], A[1] + B[1] + C[1] - 2 * O[1]];

  return {
    A,
    B,
    C,
    D,
    E,
    F,
    G,
    O,
    R,
    I,
    IR,
    H,
    PA: footOfPerp(A, B, C),
    PB: footOfPerp(B, C, A),
    PC: footOfPerp(C, A, B),
    FA: intersect(A, I, B, C),
    FB: intersect(B, I, C, A),
    FC: intersect(C, I, A, B),
  };
}

function triVerts(values?: SceneValues) {
  const w = clampN(values?.w ?? 440, 300, 560);
  const h = clampN(values?.h ?? 290, 100, 300);
  const ax = clampN(values?.ax ?? 380, 130, 630);
  return {
    w,
    h,
    ax,
    A: P(ax, 420 - h),
    B: P(380 - w / 2, 420),
    C: P(380 + w / 2, 420),
  };
}

const baseParams = [
  { id: "w", label: "底邊 BC", min: 300, max: 560, value: 440 },
  { id: "h", label: "A 的高度", min: 100, max: 300, value: 290 },
  { id: "ax", label: "A 的 x", min: 130, max: 630, value: 380, hidden: true },
];

function VertexHandles({
  A,
  B,
  C,
  onChange,
}: {
  A: Pt;
  B: Pt;
  C: Pt;
  onChange?: (p: SceneValues) => void;
}) {
  return (
    <>
      <DragPoint
        p={A}
        label=""
        r={12}
        onDrag={(x, y) =>
          onChange?.({
            ax: clampN(Math.round(x), 130, 630),
            h: clampN(Math.round(420 - y), 100, 300),
          })
        }
      />
      <DragPoint p={B} label="" r={11} onDrag={(x) => onChange?.({ w: clampN(Math.round(2 * (380 - x)), 300, 560) })} />
      <DragPoint p={C} label="" r={11} onDrag={(x) => onChange?.({ w: clampN(Math.round(2 * (x - 380)), 300, 560) })} />
    </>
  );
}

/* ------------------------------------------------------------------ centroid */

function Centroid({ values, onChange }: { values?: SceneValues; onChange?: (p: SceneValues) => void }) {
  const { A, B, C } = triVerts(values);
  const { D, E, F, G } = solveTri(A, B, C);
  return (
    <>
      <Poly points={[A, B, C]} />
      <Ticks a={B} b={D} at={0} n={1} size={6} />
      <Ticks a={D} b={C} at={0} n={1} size={6} />
      <Ticks a={C} b={E} at={0} n={2} size={6} />
      <Ticks a={E} b={A} at={0} n={2} size={6} />
      <Ticks a={A} b={F} at={0} n={3} size={6} />
      <Ticks a={F} b={B} at={0} n={3} size={6} />

      <Seg a={A} b={D} at={1} tone="blue" w={2.2} />
      <Seg a={B} b={E} at={2} tone="blue" w={2.2} />
      <Seg a={C} b={F} at={3} tone="blue" w={2.2} />

      <Point p={G} at={4} tone="coral" r={5} pulse label="G" dx={16} dy={8} />

      <Ticks a={A} b={G} at={5} n={2} tone="coral" size={8} />
      <Ticks a={G} b={D} at={5} n={1} tone="coral" size={8} />
      <Label p={P(G[0] - 20, G[1] - 46)} at={5} size={15} mono italic={false} tone="coral">
        2
      </Label>
      <Label p={P((G[0] + D[0]) / 2 + 12, (G[1] + D[1]) / 2)} at={5} size={15} mono italic={false} tone="coral">
        1
      </Label>
      <Label p={P(380, 596)} at={5} size={21} tone="ink">
        AG : GD = 2 : 1
      </Label>

      <Label p={P(A[0] + 16, A[1] + 4)} at={0} size={10} mono tone="ink" anchor="start">
        拖動
      </Label>
      <Point p={A} label="A" at={0} dx={0} dy={-16} anchor="middle" />
      <Point p={B} label="B" at={0} dx={-12} dy={8} anchor="end" />
      <Point p={C} label="C" at={0} dx={12} dy={8} />
      <Point p={D} label="D" at={0} dx={0} dy={20} anchor="middle" />
      <Point p={E} label="E" at={0} dx={14} dy={-2} />
      <Point p={F} label="F" at={0} dx={-14} dy={-2} anchor="end" />
      <VertexHandles A={A} B={B} C={C} onChange={onChange} />
    </>
  );
}

const centroid: Scene = {
  id: "centroid",
  title: "Centroid",
  zh: "重心",
  caption: "三條中線交於一點，把中線分成 2 : 1",
  viewBox: VIEWBOX,
  params: baseParams,
  steps: [
    {
      title: "三邊中點",
      statement: "D、E、F 分別是 BC、CA、AB 的中點，以刻度標示每一對相等的半邊。",
    },
    {
      title: "第一條中線",
      statement: "連接 A 與 D，得中線 AD。",
      note: "中線由頂點連到對邊的中點。拖動 A、B、C，三條中線會即時重算。",
    },
    { title: "第二條中線", statement: "連接 B 與 E，得中線 BE。" },
    { title: "第三條中線", statement: "連接 C 與 F，得中線 CF。" },
    {
      title: "三線共點",
      statement: "三條中線交於一點 G，稱為三角形的重心（centroid）。",
      reason: "centroid",
    },
    {
      title: "2 : 1 的比例",
      statement: "重心把每條中線分成 2 : 1：AG : GD = BG : GE = CG : GF = 2 : 1。",
      reason: "prop. of centroid",
      note: "換句話說，由頂點到重心的長度是整條中線的 2/3。無論怎樣拖動頂點，比例都不變。",
    },
  ],
  Figure: Centroid,
};

/* ------------------------------------------------------------------ circumcentre */

function Circumcentre({ values, onChange }: { values?: SceneValues; onChange?: (p: SceneValues) => void }) {
  const { A, B, C } = triVerts(values);
  const { D, E, F, O, R } = solveTri(A, B, C);
  const pbBC = bisector(B, C);
  const pbCA = bisector(C, A);
  const pbAB = bisector(A, B);
  return (
    <>
      <Poly points={[A, B, C]} />
      <Ticks a={B} b={D} at={0} n={1} size={6} />
      <Ticks a={D} b={C} at={0} n={1} size={6} />
      <Ticks a={C} b={E} at={0} n={2} size={6} />
      <Ticks a={E} b={A} at={0} n={2} size={6} />
      <Ticks a={A} b={F} at={0} n={3} size={6} />
      <Ticks a={F} b={B} at={0} n={3} size={6} />

      <Aux a={pbBC[0]} b={pbBC[1]} at={1} tone="amber" w={2.2} extend={0} />
      <RA v={D} a={C} b={pbBC[0]} at={1} tone="amber" size={11} />
      <Aux a={pbCA[0]} b={pbCA[1]} at={2} tone="amber" w={2.2} extend={0} />
      <RA v={E} a={C} b={pbCA[0]} at={2} tone="amber" size={11} />
      <Aux a={pbAB[0]} b={pbAB[1]} at={3} tone="amber" w={2.2} extend={0} />
      <RA v={F} a={A} b={pbAB[0]} at={3} tone="amber" size={11} />

      <Point p={O} at={4} tone="coral" r={5} pulse label="O" dx={16} dy={10} />
      <Circle c={O} r={R} at={5} tone="blue" w={1.8} />
      <Seg a={O} b={A} at={5} tone="coral" w={1.6} dash="6 5" />
      <Seg a={O} b={B} at={5} tone="coral" w={1.6} dash="6 5" />
      <Seg a={O} b={C} at={5} tone="coral" w={1.6} dash="6 5" />
      <Label p={P(40, 578)} at={5} size={16} tone="ink" anchor="start">
        OA = OB = OC
      </Label>
      <Label p={P(40, 602)} at={5} size={16} tone="coral" anchor="start">
        {`= ${R.toFixed(1)}`}
      </Label>

      <Label p={P(A[0] + 16, A[1] + 4)} at={0} size={10} mono tone="ink" anchor="start">
        拖動
      </Label>
      <Point p={A} label="A" at={0} dx={0} dy={-16} anchor="middle" />
      <Point p={B} label="B" at={0} dx={-12} dy={8} anchor="end" />
      <Point p={C} label="C" at={0} dx={12} dy={8} />
      <Point p={D} label="D" at={0} dx={0} dy={20} anchor="middle" />
      <Point p={E} label="E" at={0} dx={14} dy={-2} />
      <Point p={F} label="F" at={0} dx={-14} dy={-2} anchor="end" />
      <VertexHandles A={A} B={B} C={C} onChange={onChange} />
    </>
  );
}

const circumcentre: Scene = {
  id: "circumcentre",
  title: "Circumcentre",
  zh: "外心",
  caption: "三條垂直平分線交於一點，到三頂點等距",
  captionEn: "Perpendicular bisectors meet at O, equidistant from A, B, C",
  intuitionZh: "外心 = 外接圓圓心，記「外頂」：垂直平分線上的點到線段兩端（頂點）等距，所以 OA = OB = OC = R。",
  intuitionEn: "Circumcentre = centre of the circumcircle: perpendicular bisectors keep O equidistant from all 3 vertices (OA = OB = OC).",
  presets: [
    { id: "acute", labelZh: "銳角 △ (O在內)", labelEn: "Acute (O inside)", values: { w: 420, h: 280, ax: 380 }, step: 5 },
    { id: "obtuse", labelZh: "鈍角 △ (O在外!)", labelEn: "Obtuse (O outside!)", values: { w: 480, h: 220, ax: 380 }, step: 5 },
  ],
  viewBox: VIEWBOX,
  params: baseParams.map((p) =>
    p.id === "w" ? { ...p, max: 480 } : p.id === "h" ? { ...p, min: 220 } : p,
  ),
  steps: [
    {
      title: "三邊中點",
      statement: "D、E、F 分別是 BC、CA、AB 的中點。",
    },
    {
      title: "BC 的垂直平分線",
      statement: "過 D 作 BC 的垂直平分線（粗虛線）。",
      reason: "construction",
      note: "垂直平分線上的任一點，到 B 與 C 的距離相等。拖動頂點，三條垂直平分線會即時更新。",
    },
    {
      title: "CA 的垂直平分線",
      statement: "過 E 作 CA 的垂直平分線。",
      reason: "construction",
    },
    {
      title: "AB 的垂直平分線",
      statement: "過 F 作 AB 的垂直平分線。",
      reason: "construction",
    },
    {
      title: "三線共點",
      statement: "三條垂直平分線交於一點 O，稱為外心（circumcentre）。",
      reason: "circumcentre",
    },
    {
      title: "外接圓",
      statement: (v) => {
        const { A, B, C } = triVerts(v);
        const { R } = solveTri(A, B, C);
        return `因為 O 在每條垂直平分線上，OA = OB = OC = ${R.toFixed(1)}；以 O 為圓心、OA 為半徑作圓，必過三個頂點。`;
      },
      reason: "⊥ bisector: equidistant",
      note: "這個圓稱為外接圓（circumcircle）；鈍角三角形的外心會落在三角形外。",
    },
  ],
  Figure: Circumcentre,
};

/* ------------------------------------------------------------------ incentre */

function Incentre({ values, onChange }: { values?: SceneValues; onChange?: (p: SceneValues) => void }) {
  const { A, B, C } = triVerts(values);
  const { I, IR, FA, FB, FC, PA, PB, PC } = solveTri(A, B, C);
  return (
    <>
      <Poly points={[A, B, C]} />

      <Seg a={A} b={FA} at={1} tone="blue" w={2} />
      <Seg a={B} b={FB} at={2} tone="blue" w={2} />
      <Seg a={C} b={FC} at={3} tone="blue" w={2} />

      <AngleArc v={A} a={B} b={I} r={54} at={1} tone="coral" showLabel={false} />
      <AngleArc v={A} a={I} b={C} r={54} at={1} tone="coral" showLabel={false} />
      <AngleArc v={B} a={A} b={I} r={46} at={2} tone="mint" showLabel={false} />
      <AngleArc v={B} a={I} b={C} r={46} at={2} tone="mint" showLabel={false} />
      <AngleArc v={C} a={A} b={I} r={46} at={3} tone="violet" showLabel={false} />
      <AngleArc v={C} a={I} b={B} r={46} at={3} tone="violet" showLabel={false} />

      <Point p={I} at={4} tone="coral" r={5} pulse label="I" dx={14} dy={-10} />

      <Seg a={I} b={PA} at={5} tone="amber" w={1.8} dash="7 5" />
      <Seg a={I} b={PB} at={5} tone="amber" w={1.8} dash="7 5" />
      <Seg a={I} b={PC} at={5} tone="amber" w={1.8} dash="7 5" />
      <RA v={PA} a={B} b={I} at={5} tone="amber" size={10} />
      <RA v={PB} a={C} b={I} at={5} tone="amber" size={10} />
      <RA v={PC} a={A} b={I} at={5} tone="amber" size={10} />
      <Ticks a={I} b={PA} at={5} n={1} tone="mint" size={7} />
      <Ticks a={I} b={PB} at={5} n={1} tone="mint" size={7} />
      <Ticks a={I} b={PC} at={5} n={1} tone="mint" size={7} />

      <Circle c={I} r={IR} at={6} tone="blue" w={1.8} />
      <Label p={P(380, 596)} at={6} size={20} tone="ink">
        {`IP = IQ = IR = ${IR.toFixed(1)}（到三邊等距）`}
      </Label>
      <Point p={PA} label="P" at={5} dx={0} dy={18} anchor="middle" r={2.6} tone="amber" />
      <Point p={PB} label="Q" at={5} dx={12} dy={0} r={2.6} tone="amber" />
      <Point p={PC} label="R" at={5} dx={-12} dy={0} anchor="end" r={2.6} tone="amber" />

      <Label p={P(A[0] + 16, A[1] + 4)} at={0} size={10} mono tone="ink" anchor="start">
        拖動
      </Label>
      <Point p={A} label="A" at={0} dx={0} dy={-16} anchor="middle" />
      <Point p={B} label="B" at={0} dx={-12} dy={8} anchor="end" />
      <Point p={C} label="C" at={0} dx={12} dy={8} />
      <VertexHandles A={A} B={B} C={C} onChange={onChange} />
    </>
  );
}

const incentre: Scene = {
  id: "incentre",
  title: "Incentre",
  zh: "內心",
  caption: "三條角平分線交於一點，到三邊等距",
  viewBox: VIEWBOX,
  params: baseParams,
  steps: [
    {
      title: "給定三角形",
      statement: "在 △ABC 中，作三個內角的角平分線。",
    },
    {
      title: "∠A 的角平分線",
      statement: "把 ∠A 平分成兩個相等的角（以相同圓弧標示）。",
      reason: "construction",
      note: "角平分線上的任一點，到角的兩邊距離相等。拖動頂點，三條角平分線與內切圓會即時更新。",
    },
    {
      title: "∠B 的角平分線",
      statement: "同樣平分 ∠B。",
      reason: "construction",
    },
    {
      title: "∠C 的角平分線",
      statement: "同樣平分 ∠C。",
      reason: "construction",
    },
    {
      title: "三線共點",
      statement: "三條角平分線交於一點 I，稱為內心（incentre）。",
      reason: "incentre",
    },
    {
      title: "到三邊等距",
      statement: "由 I 向三邊作垂線，垂足分別為 P、Q、R；因為 I 在角平分線上，IP = IQ = IR。",
      reason: "∠ bisector: equidistant",
    },
    {
      title: "內切圓",
      statement: (v) => {
        const { A, B, C } = triVerts(v);
        const { IR } = solveTri(A, B, C);
        return `以 I 為圓心、IP = ${IR.toFixed(1)} 為半徑作圓，圓與三邊相切，稱為內切圓（incircle）。`;
      },
      reason: "incircle",
    },
  ],
  Figure: Incentre,
};

/* ------------------------------------------------------------------ orthocentre */

function Orthocentre({ values, onChange }: { values?: SceneValues; onChange?: (p: SceneValues) => void }) {
  const { A, B, C } = triVerts(values);
  const { H, PA, PB, PC } = solveTri(A, B, C);
  return (
    <>
      <Poly points={[A, B, C]} />

      <Seg a={A} b={PA} at={1} tone="blue" w={2} />
      <RA v={PA} a={C} b={A} at={1} tone="blue" size={11} />
      <Seg a={B} b={PB} at={2} tone="blue" w={2} />
      <RA v={PB} a={C} b={B} at={2} tone="blue" size={11} />
      <Seg a={C} b={PC} at={3} tone="blue" w={2} />
      <RA v={PC} a={A} b={C} at={3} tone="blue" size={11} />

      <Seg a={PA} b={H} at={4} tone="coral" w={1.3} dash="5 5" opacity={0.7} />
      <Seg a={PB} b={H} at={4} tone="coral" w={1.3} dash="5 5" opacity={0.7} />
      <Seg a={PC} b={H} at={4} tone="coral" w={1.3} dash="5 5" opacity={0.7} />
      <Point p={H} at={4} tone="coral" r={5} pulse label="H" dx={-16} dy={-6} anchor="end" />
      <Point p={PA} label="D" at={1} dx={0} dy={18} anchor="middle" r={2.8} tone="blue" />
      <Point p={PB} label="E" at={2} dx={12} dy={-4} r={2.8} tone="blue" />
      <Point p={PC} label="F" at={3} dx={-12} dy={-4} anchor="end" r={2.8} tone="blue" />
      <Label p={P(380, 596)} at={4} size={20} tone="ink">
        AD ⊥ BC, BE ⊥ CA, CF ⊥ AB
      </Label>

      <Label p={P(A[0] + 16, A[1] + 4)} at={0} size={10} mono tone="ink" anchor="start">
        拖動
      </Label>
      <Point p={A} label="A" at={0} dx={0} dy={-16} anchor="middle" />
      <Point p={B} label="B" at={0} dx={-12} dy={8} anchor="end" />
      <Point p={C} label="C" at={0} dx={12} dy={8} />
      <VertexHandles A={A} B={B} C={C} onChange={onChange} />
    </>
  );
}

const orthocentre: Scene = {
  id: "orthocentre",
  title: "Orthocentre",
  zh: "垂心",
  caption: "三條高交於一點（鈍角 △ 的垂心 H 落在三角形外！）",
  captionEn: "Three altitudes concur at H (outside the triangle when obtuse!)",
  intuitionZh: "記憶口訣：重心 G（中線 2:1）與內心 I（角平分線）永遠在三角形內；外心 O 與垂心 H 在銳角 △ 內、直角 △ 邊/頂點上、鈍角 △ 外！",
  intuitionEn: "Centroid G and Incentre I are ALWAYS inside; Circumcentre O and Orthocentre H move OUTSIDE for obtuse triangles!",
  presets: [
    { id: "acute", labelZh: "銳角 △ (H在內)", labelEn: "Acute (H inside)", values: { w: 440, h: 290, ax: 380 }, step: 4 },
    { id: "obtuse", labelZh: "鈍角 △ (H在外!)", labelEn: "Obtuse (H outside!)", values: { w: 320, h: 170, ax: 150 }, step: 4 },
  ],
  viewBox: VIEWBOX,
  params: baseParams,
  steps: [
    {
      title: "給定三角形",
      statement: "在 △ABC 中，由每個頂點向對邊作垂線。拖動頂點，三條高會即時重算。",
    },
    {
      title: "由 A 作高",
      statement: "AD ⊥ BC，D 為垂足；AD 稱為由 A 作出的高（altitude）。",
      reason: "construction",
    },
    {
      title: "由 B 作高",
      statement: "BE ⊥ CA，E 為垂足。",
      reason: "construction",
    },
    {
      title: "由 C 作高",
      statement: "CF ⊥ AB，F 為垂足。",
      reason: "construction",
    },
    {
      title: "三線共點",
      statement: "三條高交於一點 H，稱為垂心（orthocentre）。",
      reason: "orthocentre",
      note: "鈍角三角形的垂心會落在三角形外；直角三角形的垂心就是直角頂點。",
    },
  ],
  Figure: Orthocentre,
};

/* ------------------------------------------------------------------ Euler line (extra) */

function EulerLine({ values, onChange }: { values?: SceneValues; onChange?: (p: SceneValues) => void }) {
  const { A, B, C } = triVerts(values);
  const { G, O, H } = solveTri(A, B, C);
  const dir = unit(H, O);
  const E1 = add(H, mul(dir, -120));
  const E2 = add(O, mul(dir, 130));
  return (
    <>
      <Poly points={[A, B, C]} tone="muted" w={1.6} />

      <Seg a={E1} b={E2} at={1} tone="violet" w={2} dash="9 6" />
      <Point p={H} at={0} tone="coral" r={5} label="H" dx={-14} dy={-8} anchor="end" />
      <Point p={G} at={0} tone="mint" r={5} label="G" dx={16} dy={8} />
      <Point p={O} at={0} tone="blue" r={5} label="O" dx={16} dy={10} />

      <Ticks a={O} b={G} at={2} n={1} tone="violet" size={8} />
      <Ticks a={G} b={H} at={2} n={2} tone="violet" size={8} />
      <Label p={P((O[0] + G[0]) / 2 + 12, (O[1] + G[1]) / 2 + 12)} at={2} size={14} mono italic={false} tone="violet">
        1
      </Label>
      <Label p={P((G[0] + H[0]) / 2 - 18, (G[1] + H[1]) / 2 - 8)} at={2} size={14} mono italic={false} tone="violet">
        2
      </Label>
      <Label p={P(380, 596)} at={2} size={20} tone="violet">
        OG : GH = 1 : 2
      </Label>

      <Label p={P(24, 62)} at={3} size={12} mono italic={false} tone="amber" anchor="start">
        額外知識 · 非 DSE 必修
      </Label>

      <Label p={P(A[0] + 16, A[1] + 4)} at={0} size={10} mono tone="ink" anchor="start">
        拖動
      </Label>
      <Point p={A} label="A" at={0} dx={0} dy={-16} anchor="middle" />
      <Point p={B} label="B" at={0} dx={-12} dy={8} anchor="end" />
      <Point p={C} label="C" at={0} dx={12} dy={8} />
      <VertexHandles A={A} B={B} C={C} onChange={onChange} />
    </>
  );
}

const euler: Scene = {
  id: "euler",
  title: "Euler line",
  zh: "歐拉線",
  caption: "外心、重心、垂心共線，比例 1 : 2",
  viewBox: VIEWBOX,
  params: baseParams,
  steps: [
    {
      title: "同一個三角形",
      statement: "在同一個三角形上，標出外心 O、重心 G、垂心 H。拖動頂點，三點會即時移動。",
      extra: true,
    },
    {
      title: "三點共線",
      statement: "O、G、H 三點共線，這條直線稱為歐拉線（Euler line）。",
      reason: "Euler line",
      extra: true,
    },
    {
      title: "固定比例",
      statement: "而且 OG : GH = 1 : 2，重心永遠把 O 與 H 的連線分成 1 : 2。",
      reason: "OG : GH = 1 : 2",
      extra: true,
      note: "等邊三角形是唯一例外：O、G、H 重合，歐拉線不唯一。",
    },
    {
      title: "課程標示",
      statement: "歐拉線不屬於 DSE 必修課程，此頁標示為額外知識，僅供延伸欣賞。",
      extra: true,
    },
  ],
  Figure: EulerLine,
};

export const centreScenes: Scene[] = [centroid, circumcentre, incentre, orthocentre, euler];
