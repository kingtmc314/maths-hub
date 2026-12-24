import { P, angleOf, arcPath, rad } from "@/lib/geo";
import type { Scene, SceneValues } from "@/lib/scenes";
import { DragPoint } from "@/components/geo/DragPoint";
import { AngleArc, Arc, Circle, Label, Point, Seg } from "@/components/geo/primitives";

const clampN = (n: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, n));
const mod360 = (deg: number) => ((deg % 360) + 360) % 360;
const ray = (o: readonly [number, number], degrees: number, len: number): [number, number] => [
  o[0] + len * Math.cos(rad(degrees)),
  o[1] + len * Math.sin(rad(degrees)),
];

/* ------------------------------------------------------------------ 1. at a point */

const O1 = P(380, 266);

function AtAPoint({ values, onChange }: { values?: SceneValues; onChange?: (p: SceneValues) => void }) {
  const a = clampN(values?.a ?? 120, 30, 170);
  const b = clampN(values?.b ?? 130, 30, 170);
  const c = 360 - a - b;
  const R = 182;
  const A1 = ray(O1, 90, R);
  const B1 = ray(O1, 90 - a, R);
  const C1 = ray(O1, 90 - a - b, R);
  const cIsReflex = c > 180;
  return (
    <>
      <Seg a={O1} b={A1} />
      <Seg a={O1} b={B1} />
      <Seg a={O1} b={C1} />

      <AngleArc v={O1} a={A1} b={B1} r={58} at={1} tone="coral" label={`a = ${a}°`} labelR={92} reflex={a >= 180} />
      <AngleArc v={O1} a={B1} b={C1} r={58} at={2} tone="blue" label={`b = ${b}°`} labelR={92} reflex={b >= 180} />
      <AngleArc
        v={O1}
        a={C1}
        b={A1}
        r={58}
        at={3}
        tone="mint"
        label={`c = ${c}°`}
        labelR={94}
        reflex={c >= 180}
      />

      <Circle c={O1} r={116} at={4} tone="blue" w={1.8} dash="4 7" opacity={0.65} />
      <Label p={P(380, 34)} at={4} size={22} weight={700} tone="ink" anchor="middle">
        {`${a}° + ${b}° + ${c}° = 360°`}
      </Label>
      {cIsReflex ? (
        <Label p={P(380, 62)} at={3} size={12} weight={700} mono italic={false} tone="mint" anchor="middle">
          {`c = ${c}° > 180°（優角 reflex angle）`}
        </Label>
      ) : null}

      <Label p={P(B1[0] + 24, B1[1] - 18)} at={0} size={10.5} weight={700} mono italic={false} tone="blue" anchor="start">
        拖動 B
      </Label>
      <Label p={P(C1[0] - 24, C1[1] - 18)} at={0} size={10.5} weight={700} mono italic={false} tone="blue" anchor="end">
        拖動 C
      </Label>
      <Point p={O1} label="O" at={0} dx={18} dy={20} />
      <Point p={A1} label="A" at={0} dx={0} dy={22} anchor="middle" />
      <Point p={B1} label="B" at={0} dx={22} dy={10} />
      <Point p={C1} label="C" at={0} dx={-22} dy={10} anchor="end" />
      <DragPoint
        p={B1}
        label=""
        r={12}
        onDrag={(x, y) => {
          const raw = mod360(90 - angleOf(O1, [x, y]));
          onChange?.({ a: clampN(Math.round(raw > 260 ? 30 : raw), 30, 170) });
        }}
      />
      <DragPoint
        p={C1}
        label=""
        r={12}
        onDrag={(x, y) => {
          const raw = mod360(90 - a - angleOf(O1, [x, y]));
          onChange?.({ b: clampN(Math.round(raw > 260 ? 30 : raw), 30, 170) });
        }}
      />
    </>
  );
}

const atAPoint: Scene = {
  id: "at-a-point",
  title: "Angles at a point",
  zh: "同頂角之和",
  caption: "三條射線把一周鋪滿（含優角自動顯示大弧）",
  captionEn: "Three rays around one vertex always complete a full 360° turn",
  intuitionZh: "想像你站在 O 點原地轉一圈看回起點：無論把圓分成幾份、其中一隻角是不是大於 180° 的優角，全部加起來必定剛好 360°。",
  intuitionEn: "Stand at O and turn a full circle back to where you started: whether one sector is a reflex angle (>180°) or not, all angles around O sum to 360°.",
  presets: [
    { id: "default", labelZh: "標準 120°/130°", labelEn: "Standard 120°/130°", values: { a: 120, b: 130 }, step: 4 },
    { id: "reflex", labelZh: "含優角 c=250°", labelEn: "Reflex c=250°", values: { a: 50, b: 60 }, step: 4 },
    { id: "straight", labelZh: "180° 界線", labelEn: "180° boundary", values: { a: 90, b: 90 }, step: 4 },
    { id: "equal", labelZh: "三等分 120°", labelEn: "Equal 120°", values: { a: 120, b: 120 }, step: 4 },
  ],
  params: [
    { id: "a", label: "∠AOB", labelEn: "∠AOB", min: 30, max: 170, value: 120, unit: "°" },
    { id: "b", label: "∠BOC", labelEn: "∠BOC", min: 30, max: 170, value: 130, unit: "°" },
  ],
  steps: [
    {
      title: "給定圖形",
      titleEn: "Given figure",
      statement: "三條射線 $OA$、$OB$、$OC$ 由同一點 $O$ 引出，把 $O$ 點四周分成三個角。拖動 $B$ 或 $C$（或點上方預設）可觀察包含優角（$>180^\\circ$）的情況。",
      statementEn: "Three rays $OA$, $OB$, $OC$ meet at vertex $O$, partitioning the full turn into three angles. Drag $B$ or $C$ to test reflex angles ($>180^\\circ$).",
    },
    {
      title: "第一個角",
      titleEn: "First angle",
      statement: (v) => `設 $\\angle AOB = \\textcolor{#f4553d}{a = ${Math.round(v.a ?? 120)}^\\circ}$。`,
      statementEn: (v) => `Let $\\angle AOB = \\textcolor{#f4553d}{a = ${Math.round(v.a ?? 120)}^\\circ}$.`,
      note: "角的大小與射線長短無關，只取決於張開的程度。",
      noteEn: "An angle's measure depends only on rotation, never on ray length.",
    },
    {
      title: "第二個角",
      titleEn: "Second angle",
      statement: (v) => `設 $\\angle BOC = \\textcolor{#2f4bf0}{b = ${Math.round(v.b ?? 130)}^\\circ}$。`,
      statementEn: (v) => `Let $\\angle BOC = \\textcolor{#2f4bf0}{b = ${Math.round(v.b ?? 130)}^\\circ}$.`,
    },
    {
      title: "第三個角",
      titleEn: "Third angle",
      statement: (v) => {
        const c = 360 - Math.round(v.a ?? 120) - Math.round(v.b ?? 130);
        return `設 $\\angle COA = \\textcolor{#0f9f7f}{c = ${c}^\\circ}$${c > 180 ? "（大於 $180^\\circ$，為優角 reflex angle，圖中繪出大圓弧）" : ""}。`;
      },
      statementEn: (v) => {
        const c = 360 - Math.round(v.a ?? 120) - Math.round(v.b ?? 130);
        return `Let $\\angle COA = \\textcolor{#0f9f7f}{c = ${c}^\\circ}$${c > 180 ? " (a reflex angle $> 180^\\circ$, drawn with the major arc)" : ""}.`;
      },
    },
    {
      title: "鋪滿一周",
      titleEn: "Complete turn",
      statement: (v) => {
        const a = Math.round(v.a ?? 120);
        const b = Math.round(v.b ?? 130);
        const c = 360 - a - b;
        return `三個角首尾相接鋪滿一周：$\\textcolor{#f4553d}{${a}^\\circ} + \\textcolor{#2f4bf0}{${b}^\\circ} + \\textcolor{#0f9f7f}{${c}^\\circ} = 360^\\circ$。`;
      },
      statementEn: (v) => {
        const a = Math.round(v.a ?? 120);
        const b = Math.round(v.b ?? 130);
        const c = 360 - a - b;
        return `The three angles complete a full revolution: $\\textcolor{#f4553d}{${a}^\\circ} + \\textcolor{#2f4bf0}{${b}^\\circ} + \\textcolor{#0f9f7f}{${c}^\\circ} = 360^\\circ$.`;
      },
      reason: "∠s at a pt.",
    },
  ],
  Figure: AtAPoint,
};

/* ------------------------------------------------------------------ 2. straight line */

const A2 = P(110, 330);
const O2 = P(380, 330);
const B2 = P(650, 330);

function StraightLine({ values, onChange }: { values?: SceneValues; onChange?: (p: SceneValues) => void }) {
  const a = Math.min(155, Math.max(25, values?.a ?? 115));
  const b = 180 - a;
  const L = 235;
  const C: [number, number] = [
    O2[0] - L * Math.cos((a * Math.PI) / 180),
    O2[1] - L * Math.sin((a * Math.PI) / 180),
  ];
  return (
    <>
      <Seg a={A2} b={B2} />
      <Seg a={O2} b={C} />
      <AngleArc v={O2} a={A2} b={C} r={62} at={1} tone="coral" label={`a = ${a}°`} labelR={96} />
      <AngleArc v={O2} a={C} b={B2} r={62} at={2} tone="blue" label={`b = ${b}°`} labelR={96} />
      <Arc d={arcPath(O2, 118, 180, 180)} at={3} tone="mint" w={1.5} />
      <Label p={P(380, 466)} at={3} size={22} tone="ink">
        {`${a}° + ${b}° = 180°`}
      </Label>
      <Label p={P(C[0] + 22, C[1] + 2)} at={0} size={10} mono italic={false} tone="blue" anchor="start">
        拖動 C
      </Label>
      <Point p={A2} label="A" at={0} dx={-12} dy={6} anchor="end" />
      <Point p={B2} label="B" at={0} dx={12} dy={6} />
      <Point p={O2} label="O" at={0} dx={-4} dy={20} anchor="middle" />
      <DragPoint
        p={C}
        label="C"
        dy={-16}
        onDrag={(x, y) => {
          const theta = (Math.atan2(O2[1] - y, x - O2[0]) * 180) / Math.PI;
          onChange?.({ a: Math.min(155, Math.max(25, Math.round(180 - theta))) });
        }}
      />
    </>
  );
}

const straightLine: Scene = {
  id: "straight-line",
  title: "Adjacent angles on a line",
  zh: "直線上的鄰角",
  caption: "兩個鄰角合成一個平角",
  captionEn: "Two adjacent angles on a straight line are supplementary (180°)",
  intuitionZh: "一條直線就是半個圓（180°）。射線 OC 就像一把剪刀把這半個圓切成兩塊，一塊變大多少，另一塊就變小多少。",
  intuitionEn: "A straight line is half a turn (180°). Ray OC splits that half-turn into two complementary pieces that always total 180°.",
  presets: [
    { id: "obtuse", labelZh: "115° + 65°", labelEn: "115° + 65°", values: { a: 115 }, step: 3 },
    { id: "right", labelZh: "垂直 90° + 90°", labelEn: "Right 90° + 90°", values: { a: 90 }, step: 3 },
    { id: "acute", labelZh: "40° + 140°", labelEn: "40° + 140°", values: { a: 40 }, step: 3 },
  ],
  params: [{ id: "a", label: "∠AOC", labelEn: "∠AOC", min: 25, max: 155, value: 115, unit: "°" }],
  steps: [
    {
      title: "給定圖形",
      titleEn: "Given figure",
      statement: "$A$、$O$、$B$ 在同一直線上，射線 $OC$ 由 $O$ 引出，形成兩個相鄰的角。",
      statementEn: "$A$, $O$, $B$ are collinear, and ray $OC$ divides the straight angle into two adjacent angles.",
      note: "「相鄰」表示兩個角共用頂點 $O$ 及公共邊 $OC$，且不重疊。拖動 $C$ 或滑桿改變角度。",
      noteEn: "Adjacent angles share vertex $O$ and common ray $OC$ without overlapping.",
    },
    {
      title: "左邊的角",
      titleEn: "Left angle",
      statement: (v) => `設 $\\angle AOC = \\textcolor{#f4553d}{a = ${Math.round(v.a ?? 115)}^\\circ}$。`,
      statementEn: (v) => `Let $\\angle AOC = \\textcolor{#f4553d}{a = ${Math.round(v.a ?? 115)}^\\circ}$.`,
    },
    {
      title: "右邊的角",
      titleEn: "Right angle",
      statement: (v) => `設 $\\angle COB = \\textcolor{#2f4bf0}{b = ${180 - Math.round(v.a ?? 115)}^\\circ}$。`,
      statementEn: (v) => `Let $\\angle COB = \\textcolor{#2f4bf0}{b = ${180 - Math.round(v.a ?? 115)}^\\circ}$.`,
    },
    {
      title: "合成平角",
      titleEn: "Straight angle",
      statement: (v) => {
        const a = Math.round(v.a ?? 115);
        return `$OA$ 與 $OB$ 成一直線，兩角合為平角：$\\textcolor{#f4553d}{${a}^\\circ} + \\textcolor{#2f4bf0}{${180 - a}^\\circ} = 180^\\circ$。`;
      },
      statementEn: (v) => {
        const a = Math.round(v.a ?? 115);
        return `Since $AOB$ is a straight line, $\\textcolor{#f4553d}{${a}^\\circ} + \\textcolor{#2f4bf0}{${180 - a}^\\circ} = 180^\\circ$.`;
      },
      reason: "adj. ∠s on st. line",
    },
  ],
  Figure: StraightLine,
};

/* ------------------------------------------------------------------ 3. vertically opposite */

const O3 = P(380, 272);

function VerticallyOpposite({ values, onChange }: { values?: SceneValues; onChange?: (p: SceneValues) => void }) {
  const a = clampN(values?.a ?? 62, 25, 155);
  const A3 = ray(O3, 160, 268);
  const B3 = ray(O3, -20, 268);
  const C3 = ray(O3, 160 + a, 250);
  const D3 = ray(O3, 340 + a, 250);
  const c = 180 - a;
  return (
    <>
      <Seg a={A3} b={B3} />
      <Seg a={C3} b={D3} />

      <AngleArc v={O3} a={A3} b={C3} r={48} at={1} tone="coral" label="a" />
      <AngleArc v={O3} a={B3} b={D3} r={48} at={2} tone="blue" label="b" />
      <AngleArc v={O3} a={A3} b={D3} r={70} at={3} tone="mint" label="c" />

      <Label p={P(46, 462)} at={3} size={15} anchor="start" tone="mint" italic={false} mono>
        {`a + c = ${a}° + ${c}° = 180°`}
      </Label>
      <Label p={P(46, 488)} at={4} size={15} anchor="start" tone="blue" italic={false} mono>
        {`b + c = ${a}° + ${c}° = 180°`}
      </Label>
      <Label p={P(706, 462)} at={5} size={22} anchor="end" tone="coral">
        {`a = b = ${a}°`}
      </Label>

      <Point p={O3} label="O" at={0} dx={8} dy={18} />
      <Point p={A3} label="A" at={0} dx={-12} dy={-6} anchor="end" />
      <Point p={B3} label="B" at={0} dx={12} dy={6} />
      <Point p={C3} label="C" at={0} dx={-12} dy={8} anchor="end" />
      <Point p={D3} label="D" at={0} dx={12} dy={-6} />
      <Label p={P(C3[0] - 18, C3[1] + 24)} at={0} size={10} mono italic={false} tone="blue" anchor="end">
        拖動 C
      </Label>
      <DragPoint
        p={C3}
        label=""
        r={11}
        onDrag={(x, y) => {
          const raw = angleOf(O3, [x, y]) - 160;
          const next = ((raw % 360) + 360) % 360;
          onChange?.({ a: clampN(Math.round(next), 25, 155) });
        }}
      />
    </>
  );
}

const verticallyOpposite: Scene = {
  id: "vertically-opposite",
  title: "Vertically opposite angles",
  zh: "對頂角",
  caption: "兩條直線相交，對面的角相等",
  captionEn: "Two intersecting straight lines form equal opposite angles",
  intuitionZh: "就像剪刀開合：前面剪刀口張開多少度，後面手柄也必然張開完全相同的度數，因為兩邊都跟同一個角 c 湊成 180°。",
  intuitionEn: "Think of a pair of scissors: however wide the blades open, the handles open by the exact same angle because both supplement the same angle c.",
  presets: [
    { id: "acute", labelZh: "銳角 62°", labelEn: "Acute 62°", values: { a: 62 }, step: 5 },
    { id: "right", labelZh: "垂直 90°", labelEn: "Right 90°", values: { a: 90 }, step: 5 },
    { id: "obtuse", labelZh: "鈍角 130°", labelEn: "Obtuse 130°", values: { a: 130 }, step: 5 },
  ],
  params: [{ id: "a", label: "∠AOC", labelEn: "∠AOC", min: 25, max: 155, value: 62, unit: "°" }],
  steps: [
    {
      title: "給定圖形",
      titleEn: "Given lines",
      statement: "直線 $AB$ 與 $CD$ 相交於 $O$，形成四個角。拖動 $C$，兩條直線的夾角會即時改變。",
      statementEn: "Straight lines $AB$ and $CD$ intersect at $O$. Drag $C$ to rotate line $CD$.",
    },
    {
      title: "一對對頂角",
      titleEn: "First angle",
      statement: (v) => `設 $\\angle AOC = \\textcolor{#f4553d}{a = ${Math.round(v.a ?? 62)}^\\circ}$，它與 $\\angle BOD$ 位於 $O$ 的對面。`,
      statementEn: (v) => `Let $\\angle AOC = \\textcolor{#f4553d}{a = ${Math.round(v.a ?? 62)}^\\circ}$, opposite to $\\angle BOD$.`,
    },
    {
      title: "對面的角",
      titleEn: "Opposite angle",
      statement: (v) => `設 $\\angle BOD = \\textcolor{#2f4bf0}{b = ${Math.round(v.a ?? 62)}^\\circ}$。`,
      statementEn: (v) => `Let $\\angle BOD = \\textcolor{#2f4bf0}{b = ${Math.round(v.a ?? 62)}^\\circ}$.`,
    },
    {
      title: "用平角連結",
      titleEn: "First straight line",
      statement: (v) => {
        const a = Math.round(v.a ?? 62);
        return `設 $\\angle AOD = \\textcolor{#0f9f7f}{c = ${180 - a}^\\circ}$。因 $CD$ 是直線，$\\textcolor{#f4553d}{a} + \\textcolor{#0f9f7f}{c} = ${a}^\\circ + ${180 - a}^\\circ = 180^\\circ$。`;
      },
      statementEn: (v) => {
        const a = Math.round(v.a ?? 62);
        return `Let $\\angle AOD = \\textcolor{#0f9f7f}{c = ${180 - a}^\\circ}$. Along straight line $CD$, $\\textcolor{#f4553d}{a} + \\textcolor{#0f9f7f}{c} = 180^\\circ$.`;
      },
      reason: "adj. ∠s on st. line",
    },
    {
      title: "再數一次",
      titleEn: "Second straight line",
      statement: (v) => {
        const a = Math.round(v.a ?? 62);
        return `因 $AB$ 是直線，$\\textcolor{#2f4bf0}{b} + \\textcolor{#0f9f7f}{c} = ${a}^\\circ + ${180 - a}^\\circ = 180^\\circ$。`;
      },
      statementEn: (v) => {
        const a = Math.round(v.a ?? 62);
        return `Along straight line $AB$, $\\textcolor{#2f4bf0}{b} + \\textcolor{#0f9f7f}{c} = ${a}^\\circ + ${180 - a}^\\circ = 180^\\circ$.`;
      },
      reason: "adj. ∠s on st. line",
    },
    {
      title: "比較兩式",
      titleEn: "Conclusion",
      statement: (v) =>
        `兩式同為 $180^\\circ$，消去 $\\textcolor{#0f9f7f}{c}$ 得 $\\textcolor{#f4553d}{a} = \\textcolor{#2f4bf0}{b} = ${Math.round(v.a ?? 62)}^\\circ$。對頂角相等。`,
      statementEn: (v) =>
        `Subtracting gives $\\textcolor{#f4553d}{a} = \\textcolor{#2f4bf0}{b} = ${Math.round(v.a ?? 62)}^\\circ$. Vertically opposite angles are equal.`,
      reason: "vert. opp. ∠s",
      note: "「同一個補角」技巧：$a$ 與 $b$ 都是 $c$ 的補角，所以必相等。",
      noteEn: "Both $a$ and $b$ are supplements of the same angle $c$.",
    },
  ],
  Figure: VerticallyOpposite,
};

export const angleScenes: Scene[] = [atAPoint, straightLine, verticallyOpposite];
