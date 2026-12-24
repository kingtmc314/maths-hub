import type { ComponentType } from "react";
import { P, add, intersect, mid, mul, regularPolygon, unit } from "@/lib/geo";
import { StepContext } from "@/components/geo/StepContext";
import {
  AngleArc,
  Circle,
  Label,
  Par,
  Point,
  Poly,
  RA,
  Seg,
  Ticks,
} from "@/components/geo/primitives";

export type Quiz = {
  id: string;
  prompt: string;
  options: string[];
  answer: number;
  explanation: string;
  Figure: ComponentType;
};

function QFrame({ children }: { children: React.ReactNode }) {
  return (
    <svg
      className="geo-svg"
      viewBox="0 0 340 200"
      style={{ maxHeight: 240 }}
      role="img"
      aria-label="題目附圖"
    >
      <StepContext.Provider value={99}>{children}</StepContext.Provider>
    </svg>
  );
}

/* ------------------------------------------------------------------ angles */

function QAngles1() {
  const A = P(24, 148);
  const O = P(170, 148);
  const B = P(316, 148);
  const C = P(252, 50);
  return (
    <QFrame>
      <Seg a={A} b={B} />
      <Seg a={O} b={C} />
      <AngleArc v={O} a={A} b={C} r={44} tone="coral" label="3x" />
      <AngleArc v={O} a={C} b={B} r={44} tone="blue" label="2x+10°" labelR={70} />
      <Point p={A} label="A" dx={-6} dy={10} anchor="end" />
      <Point p={B} label="B" dx={6} dy={10} />
      <Point p={O} label="O" dx={0} dy={16} anchor="middle" />
      <Point p={C} label="C" dx={8} dy={-8} />
    </QFrame>
  );
}

function QAngles2() {
  const O = P(170, 100);
  return (
    <QFrame>
      <Seg a={P(36, 36)} b={P(304, 164)} />
      <Seg a={P(36, 164)} b={P(304, 36)} />
      <AngleArc v={O} a={P(36, 36)} b={P(36, 164)} r={40} tone="coral" label="62°" />
      <AngleArc v={O} a={P(304, 164)} b={P(304, 36)} r={40} tone="blue" label="?" />
      <Point p={O} label="O" dx={8} dy={16} />
      <Point p={P(36, 36)} label="A" dx={-6} dy={-8} anchor="end" />
      <Point p={P(304, 164)} label="B" dx={6} dy={10} />
      <Point p={P(36, 164)} label="C" dx={-6} dy={10} anchor="end" />
      <Point p={P(304, 36)} label="D" dx={6} dy={-8} />
    </QFrame>
  );
}

/* ------------------------------------------------------------------ parallel */

const PA = P(16, 52);
const PB = P(324, 52);
const PC = P(16, 150);
const PD = P(324, 150);
function QParallel1() {
  // transversal at 68° to the horizontal, so the drawn angles match the labels
  const E = P(96, 16);
  const F = P(164.7, 186);
  const X = intersect(PA, PB, E, F);
  const Y = intersect(PC, PD, E, F);
  return (
    <QFrame>
      <Seg a={PA} b={PB} />
      <Seg a={PC} b={PD} />
      <Seg a={E} b={F} />
      <Par a={P(30, 52)} b={P(70, 52)} n={1} size={7} />
      <Par a={P(30, 150)} b={P(70, 150)} n={1} size={7} />
      <AngleArc v={X} a={PB} b={Y} r={30} tone="coral" label="68°" />
      <AngleArc v={Y} a={PD} b={X} r={30} tone="blue" label="?" />
      <Point p={PA} label="A" dx={-6} dy={10} anchor="end" />
      <Point p={PB} label="B" dx={6} dy={10} />
      <Point p={PC} label="C" dx={-6} dy={12} anchor="end" />
      <Point p={PD} label="D" dx={6} dy={12} />
      <Point p={X} label="X" dx={-8} dy={-8} anchor="end" />
      <Point p={Y} label="Y" dx={-8} dy={12} anchor="end" />
    </QFrame>
  );
}
function QParallel2() {
  // corresponding angles of 80°, matching 3x−10 = 2x+20 = 80
  const E = P(244, 16);
  const F = P(214, 186);
  const X = intersect(PA, PB, E, F);
  const Y = intersect(PC, PD, E, F);
  return (
    <QFrame>
      <Seg a={PA} b={PB} />
      <Seg a={PC} b={PD} />
      <Seg a={E} b={F} />
      <Par a={P(30, 52)} b={P(70, 52)} n={1} size={7} />
      <Par a={P(30, 150)} b={P(70, 150)} n={1} size={7} />
      <AngleArc v={X} a={E} b={PB} r={26} tone="coral" label="3x−10°" labelR={58} />
      <AngleArc v={Y} a={X} b={PD} r={26} tone="blue" label="2x+20°" labelR={58} />
      <Point p={PA} label="A" dx={-6} dy={10} anchor="end" />
      <Point p={PB} label="B" dx={6} dy={10} />
      <Point p={PC} label="C" dx={-6} dy={12} anchor="end" />
      <Point p={PD} label="D" dx={6} dy={12} />
      <Point p={X} label="X" dx={-10} dy={-4} anchor="end" />
      <Point p={Y} label="Y" dx={-8} dy={12} anchor="end" />
    </QFrame>
  );
}
/* ------------------------------------------------------------------ triangle */

function QTriangle1() {
  return (
    <QFrame>
      <Poly points={[P(170, 24), P(40, 168), P(300, 168)]} />
      <AngleArc v={P(170, 24)} a={P(40, 168)} b={P(300, 168)} r={30} tone="coral" label="2x" />
      <AngleArc v={P(40, 168)} a={P(170, 24)} b={P(300, 168)} r={26} tone="blue" label="3x" />
      <AngleArc v={P(300, 168)} a={P(40, 168)} b={P(170, 24)} r={26} tone="mint" label="4x" />
      <Point p={P(170, 24)} label="A" dx={0} dy={-10} anchor="middle" />
      <Point p={P(40, 168)} label="B" dx={-6} dy={12} anchor="end" />
      <Point p={P(300, 168)} label="C" dx={6} dy={12} />
    </QFrame>
  );
}

function QTriangle2() {
  return (
    <QFrame>
      <Poly points={[P(60, 150), P(230, 150), P(140, 48)]} />
      <Seg a={P(230, 150)} b={P(322, 150)} />
      <AngleArc v={P(60, 150)} a={P(230, 150)} b={P(140, 48)} r={34} tone="coral" label="68°" />
      <AngleArc v={P(230, 150)} a={P(140, 48)} b={P(322, 150)} r={36} tone="amber" label="125°" labelR={62} />
      <AngleArc v={P(140, 48)} a={P(60, 150)} b={P(230, 150)} r={30} tone="blue" label="?" />
      <Point p={P(60, 150)} label="A" dx={-6} dy={12} anchor="end" />
      <Point p={P(230, 150)} label="B" dx={-4} dy={18} anchor="middle" />
      <Point p={P(140, 48)} label="C" dx={0} dy={-10} anchor="middle" />
      <Point p={P(322, 150)} label="D" dx={6} dy={12} />
    </QFrame>
  );
}

/* ------------------------------------------------------------------ congruent */

function QCongruent1() {
  return (
    <QFrame>
      <Poly points={[P(40, 30), P(24, 160), P(128, 148)]} />
      <Poly points={[P(210, 34), P(194, 164), P(298, 152)]} tone="coral" />
      <Ticks a={P(40, 30)} b={P(24, 160)} n={1} tone="blue" size={6} />
      <Ticks a={P(210, 34)} b={P(194, 164)} n={1} tone="coral" size={6} />
      <Ticks a={P(24, 160)} b={P(128, 148)} n={2} tone="blue" size={6} />
      <Ticks a={P(194, 164)} b={P(298, 152)} n={2} tone="coral" size={6} />
      <AngleArc v={P(24, 160)} a={P(40, 30)} b={P(128, 148)} r={26} tone="blue" double showLabel={false} />
      <AngleArc v={P(194, 164)} a={P(210, 34)} b={P(298, 152)} r={26} tone="coral" double showLabel={false} />
      <Point p={P(40, 30)} label="A" dx={-4} dy={-8} anchor="end" />
      <Point p={P(24, 160)} label="B" dx={-6} dy={10} anchor="end" />
      <Point p={P(128, 148)} label="C" dx={6} dy={12} />
      <Point p={P(210, 34)} label="D" dx={-4} dy={-8} anchor="end" />
      <Point p={P(194, 164)} label="E" dx={-6} dy={12} anchor="end" />
      <Point p={P(298, 152)} label="F" dx={6} dy={12} />
    </QFrame>
  );
}

function QCongruent2() {
  return (
    <QFrame>
      <Poly points={[P(40, 36), P(20, 160), P(140, 150)]} />
      <Poly points={[P(210, 40), P(190, 164), P(310, 154)]} tone="coral" />
      <Label p={P(24, 96)} size={13} mono italic={false} tone="ink">
        7
      </Label>
      <Label p={P(80, 162)} size={13} mono italic={false} tone="ink">
        9
      </Label>
      <Label p={P(44, 62)} size={13} mono italic={false} tone="coral">
        50°
      </Label>
      <Label p={P(256, 172)} size={13} mono italic={false} tone="coral">
        ?
      </Label>
      <Point p={P(40, 36)} label="A" dx={-4} dy={-8} anchor="end" />
      <Point p={P(20, 160)} label="B" dx={-6} dy={10} anchor="end" />
      <Point p={P(140, 150)} label="C" dx={6} dy={12} />
      <Point p={P(210, 40)} label="P" dx={-4} dy={-8} anchor="end" />
      <Point p={P(190, 164)} label="Q" dx={-6} dy={12} anchor="end" />
      <Point p={P(310, 154)} label="R" dx={6} dy={12} />
    </QFrame>
  );
}

/* ------------------------------------------------------------------ similar */

function QSimilar1() {
  return (
    <QFrame>
      <Poly points={[P(34, 44), P(20, 160), P(120, 152)]} />
      <Poly points={[P(206, 30), P(186, 172), P(314, 160)]} tone="coral" />
      <Label p={P(22, 100)} size={13} mono italic={false} tone="ink">
        4
      </Label>
      <Label p={P(66, 164)} size={13} mono italic={false} tone="ink">
        6
      </Label>
      <Label p={P(186, 96)} size={13} mono italic={false} tone="coral">
        6
      </Label>
      <Label p={P(246, 176)} size={13} mono italic={false} tone="coral">
        x
      </Label>
      <Point p={P(34, 44)} label="A" dx={-4} dy={-8} anchor="end" />
      <Point p={P(20, 160)} label="B" dx={-6} dy={10} anchor="end" />
      <Point p={P(120, 152)} label="C" dx={6} dy={12} />
      <Point p={P(206, 30)} label="D" dx={-4} dy={-8} anchor="end" />
      <Point p={P(186, 172)} label="E" dx={-6} dy={12} anchor="end" />
      <Point p={P(314, 160)} label="F" dx={6} dy={12} />
    </QFrame>
  );
}

function QSimilar2() {
  return (
    <QFrame>
      <Poly points={[P(50, 54), P(24, 160), P(136, 150)]} fill="rgba(47,75,240,0.10)" tone="blue" />
      <Poly points={[P(240, 34), P(196, 174), P(324, 158)]} fill="rgba(244,85,61,0.10)" tone="coral" />
      <Label p={P(78, 118)} size={15} mono italic={false} tone="blue">
        9 cm²
      </Label>
      <Label p={P(258, 112)} size={15} mono italic={false} tone="coral">
        25 cm²
      </Label>
    </QFrame>
  );
}

/* ------------------------------------------------------------------ centres */

function QCentres1() {
  const A = P(170, 20);
  const B = P(50, 172);
  const C = P(290, 172);
  const D = P(170, 172);
  const G = P(170, 121);
  return (
    <QFrame>
      <Poly points={[A, B, C]} />
      <Seg a={A} b={D} tone="blue" w={1.6} />
      <Point p={G} tone="coral" r={4} label="G" dx={10} dy={0} />
      <Label p={P(184, 76)} size={13} mono italic={false} tone="blue">
        8
      </Label>
      <Label p={P(184, 148)} size={13} mono italic={false} tone="coral">
        ?
      </Label>
      <Point p={A} label="A" dx={0} dy={-10} anchor="middle" />
      <Point p={B} label="B" dx={-6} dy={12} anchor="end" />
      <Point p={C} label="C" dx={6} dy={12} />
      <Point p={D} label="D" dx={0} dy={14} anchor="middle" />
    </QFrame>
  );
}

function QCentres2() {
  const O = P(170, 112);
  return (
    <QFrame>
      <Circle c={O} r={78} tone="blue" w={1.4} />
      <Poly points={[P(170, 34), P(96, 140), P(244, 140)]} />
      <Point p={O} tone="coral" r={4} label="O" dx={8} dy={12} />
      <Seg a={O} b={P(170, 34)} tone="coral" w={1.4} dash="5 4" />
      <Label p={P(182, 70)} size={13} mono italic={false} tone="coral">
        5
      </Label>
      <Label p={P(182, 128)} size={13} mono italic={false} tone="blue">
        ?
      </Label>
      <Point p={P(170, 34)} label="A" dx={0} dy={-10} anchor="middle" />
      <Point p={P(96, 140)} label="B" dx={-6} dy={12} anchor="end" />
      <Point p={P(244, 140)} label="C" dx={6} dy={12} />
    </QFrame>
  );
}

/* ------------------------------------------------------------------ parallelogram */

function QPara1() {
  return (
    <QFrame>
      <Poly points={[P(70, 36), P(250, 36), P(292, 164), P(112, 164)]} />
      <Par a={P(70, 36)} b={P(250, 36)} n={1} size={7} />
      <Par a={P(112, 164)} b={P(292, 164)} n={1} size={7} />
      <AngleArc v={P(70, 36)} a={P(250, 36)} b={P(112, 164)} r={34} tone="coral" label="70°" />
      <AngleArc v={P(250, 36)} a={P(292, 164)} b={P(70, 36)} r={32} tone="blue" label="?" />
      <Point p={P(70, 36)} label="A" dx={-6} dy={-8} anchor="end" />
      <Point p={P(250, 36)} label="B" dx={6} dy={-8} />
      <Point p={P(292, 164)} label="C" dx={6} dy={12} />
      <Point p={P(112, 164)} label="D" dx={-6} dy={12} anchor="end" />
    </QFrame>
  );
}

function QPara2() {
  const A = P(70, 36);
  const B = P(250, 36);
  const C = P(292, 164);
  const D = P(112, 164);
  const M = mid(A, C);
  return (
    <QFrame>
      <Poly points={[A, B, C, D]} />
      <Seg a={A} b={C} tone="violet" w={1.5} />
      <Seg a={B} b={D} tone="violet" w={1.5} />
      <Point p={M} tone="coral" r={3.5} label="M" dx={10} dy={-8} />
      <Label p={P(150, 96)} size={13} mono italic={false} tone="violet">
        10
      </Label>
      <Label p={P(206, 108)} size={13} mono italic={false} tone="violet">
        14
      </Label>
      <Point p={A} label="A" dx={-6} dy={-8} anchor="end" />
      <Point p={B} label="B" dx={6} dy={-8} />
      <Point p={C} label="C" dx={6} dy={12} />
      <Point p={D} label="D" dx={-6} dy={12} anchor="end" />
    </QFrame>
  );
}

/* ------------------------------------------------------------------ quadrilaterals */

function QQuad1() {
  const A = P(170, 24);
  const B = P(70, 104);
  const C = P(170, 184);
  const D = P(270, 104);
  return (
    <QFrame>
      <Poly points={[A, B, C, D]} />
      <Seg a={B} b={D} tone="violet" w={1.5} />
      <Ticks a={A} b={B} n={1} size={5} />
      <Ticks a={B} b={C} n={1} size={5} />
      <Ticks a={C} b={D} n={1} size={5} />
      <Ticks a={D} b={A} n={1} size={5} />
      <AngleArc v={A} a={B} b={D} r={30} tone="coral" label="60°" labelR={48} />
      <AngleArc v={B} a={A} b={D} r={28} tone="blue" label="?" labelR={48} />
      <Point p={A} label="A" dx={0} dy={-10} anchor="middle" />
      <Point p={B} label="B" dx={-6} dy={0} anchor="end" />
      <Point p={C} label="C" dx={0} dy={14} anchor="middle" />
      <Point p={D} label="D" dx={6} dy={0} />
    </QFrame>
  );
}

function QQuad2() {
  const A = P(170, 22);
  const B = P(60, 100);
  const C = P(170, 178);
  const D = P(280, 100);
  return (
    <QFrame>
      <Poly points={[A, B, C, D]} />
      <AngleArc v={A} a={B} b={D} r={34} tone="coral" label="100°" labelR={52} />
      <AngleArc v={C} a={B} b={D} r={34} tone="mint" label="60°" labelR={52} />
      <AngleArc v={B} a={A} b={C} r={28} tone="blue" label="?" labelR={46} />
      <Point p={A} label="A" dx={0} dy={-10} anchor="middle" />
      <Point p={B} label="B" dx={-6} dy={0} anchor="end" />
      <Point p={C} label="C" dx={0} dy={14} anchor="middle" />
      <Point p={D} label="D" dx={6} dy={0} />
    </QFrame>
  );
}

/* ------------------------------------------------------------------ polygon */

function QPolygon1() {
  const pts = regularPolygon(10, 170, 100, 82);
  return (
    <QFrame>
      <Poly points={pts} />
      <Label p={P(170, 186)} size={12} mono italic={false} tone="ink">
        n = 10 · sum = ?
      </Label>
    </QFrame>
  );
}

function QPolygon2() {
  const pts = regularPolygon(15, 170, 100, 72);
  const v = pts[0];
  const prev = pts[14];
  const ext = add(v, mul(unit(prev, v), 48));
  return (
    <QFrame>
      <Poly points={pts} />
      <Seg a={v} b={ext} tone="amber" w={2} dash="7 4" />
      <AngleArc v={v} a={ext} b={pts[1]} r={30} tone="coral" label="24°" labelR={56} />
      <Label p={P(170, 190)} size={12} mono italic={false} tone="ink">
        regular n-gon · n = ?
      </Label>
    </QFrame>
  );
}

export const QUIZZES: Record<string, Quiz[]> = {
  angles: [
    {
      id: "ang-1",
      prompt: "A、O、B 在同一直線上。若 ∠AOC = 3x，∠COB = 2x + 10°，求 x。",
      options: ["30", "34", "36", "40"],
      answer: 1,
      explanation:
        "直線上的鄰角互補：3x + (2x + 10°) = 180°，即 5x = 170°，x = 34°。（adj. ∠s on st. line）",
      Figure: QAngles1,
    },
    {
      id: "ang-2",
      prompt: "兩直線 AB 與 CD 相交於 O。若 ∠AOC = 62°，求 ∠BOD。",
      options: ["28°", "62°", "118°", "124°"],
      answer: 1,
      explanation:
        "∠AOC 與 ∠BOD 是一對對頂角，對頂角相等，所以 ∠BOD = 62°。（vert. opp. ∠s）",
      Figure: QAngles2,
    },
  ],
  parallel: [
    {
      id: "par-1",
      prompt: "AB ∥ CD，截線 XY 與兩線交於 X、Y。若 ∠BXY = 68°，求 ∠DYX。",
      options: ["68°", "102°", "112°", "122°"],
      answer: 2,
      explanation:
        "∠BXY 與 ∠DYX 是同旁內角（都在截線同一側、兩平行線之間），同旁內角互補：∠DYX = 180° − 68° = 112°。（int. ∠s, AB ∥ CD）",
      Figure: QParallel1,
    },
    {
      id: "par-2",
      prompt: "AB ∥ CD。圖中一對同位角分別為 3x − 10° 與 2x + 20°，求 x。",
      options: ["10", "20", "30", "40"],
      answer: 2,
      explanation:
        "同位角相等：3x − 10 = 2x + 20，所以 x = 30。（corr. ∠s, AB ∥ CD）",
      Figure: QParallel2,
    },
  ],
  triangle: [
    {
      id: "tri-1",
      prompt: "三角形的三個內角分別為 2x、3x、4x。求最大的內角。",
      options: ["40°", "60°", "80°", "100°"],
      answer: 2,
      explanation:
        "三角形內角和 180°：2x + 3x + 4x = 180°，x = 20°，最大角 4x = 80°。（∠ sum of Δ）",
      Figure: QTriangle1,
    },
    {
      id: "tri-2",
      prompt: "把 AB 延長至 D，外角 ∠CBD = 125°。若 ∠A = 68°，求 ∠C。",
      options: ["53°", "57°", "63°", "68°"],
      answer: 1,
      explanation:
        "外角等於兩個內對角之和：125° = 68° + ∠C，所以 ∠C = 57°。（ext. ∠ of Δ）",
      Figure: QTriangle2,
    },
  ],
  congruent: [
    {
      id: "con-1",
      prompt: "已知 AB = DE、∠B = ∠E、BC = EF。下列哪一個條件可證明 △ABC ≅ △DEF？",
      options: ["SSS", "SAS", "ASA", "RHS"],
      answer: 1,
      explanation:
        "兩條邊（AB、BC）及其夾角（∠B）分別相等，所以是 SAS。注意 ∠B 必須是 AB 與 BC 的夾角。",
      Figure: QCongruent1,
    },
    {
      id: "con-2",
      prompt: "已知 △ABC ≅ △PQR，其中 AB = 7、BC = 9、∠A = 50°。求 QR。",
      options: ["7", "9", "50°", "無法確定"],
      answer: 1,
      explanation:
        "全等三角形的對應邊相等。A↔P、B↔Q、C↔R，所以 QR 對應 BC，QR = 9。",
      Figure: QCongruent2,
    },
  ],
  similar: [
    {
      id: "sim-1",
      prompt: "△ABC ~ △DEF，AB = 4、BC = 6、DE = 6。求 EF = x。",
      options: ["8", "9", "10", "12"],
      answer: 1,
      explanation:
        "相似三角形對應邊成比例：AB/DE = BC/EF，即 4/6 = 6/x，所以 x = 9。（corr. sides, ~Δs）",
      Figure: QSimilar1,
    },
    {
      id: "sim-2",
      prompt: "兩個相似三角形的面積分別是 9 cm² 與 25 cm²。求對應邊的比。",
      options: ["3 : 5", "9 : 25", "5 : 3", "81 : 625"],
      answer: 0,
      explanation:
        "面積比 = k²，所以 k² = 9/25，k = 3/5。對應邊的比是 3 : 5。",
      Figure: QSimilar2,
    },
  ],
  centres: [
    {
      id: "cen-1",
      prompt: "G 是 △ABC 的重心，AD 是一條中線。若 AG = 8 cm，求 GD。",
      options: ["2 cm", "4 cm", "6 cm", "16 cm"],
      answer: 1,
      explanation:
        "重心把中線分成 2 : 1，AG : GD = 2 : 1。AG = 8，所以 GD = 4 cm，整條中線 AD = 12 cm。",
      Figure: QCentres1,
    },
    {
      id: "cen-2",
      prompt: "O 是 △ABC 的外心，OA = 5。求 OB。",
      options: ["2.5", "5", "10", "無法確定"],
      answer: 1,
      explanation:
        "外心是三条垂直平分線的交點，到三個頂點等距，所以 OB = OA = 5。（⊥ bisector: equidistant）",
      Figure: QCentres2,
    },
  ],
  parallelogram: [
    {
      id: "pg-1",
      prompt: "ABCD 是平行四邊形，∠A = 70°。求 ∠B。",
      options: ["70°", "110°", "120°", "140°"],
      answer: 1,
      explanation:
        "平行四邊形的鄰角互補（同旁內角）：∠A + ∠B = 180°，所以 ∠B = 110°。",
      Figure: QPara1,
    },
    {
      id: "pg-2",
      prompt: "平行四邊形 ABCD 的對角線 AC = 10、BD = 14，交於 M。求 AM + BM。",
      options: ["7", "10", "12", "24"],
      answer: 2,
      explanation:
        "平行四邊形的對角線互相平分：AM = 5、BM = 7，所以 AM + BM = 12。（diag. of ∥gram bisect）",
      Figure: QPara2,
    },
  ],
  quadrilaterals: [
    {
      id: "qd-1",
      prompt: "ABCD 是菱形，∠A = 60°。求 ∠ABD。",
      options: ["30°", "45°", "60°", "120°"],
      answer: 2,
      explanation:
        "菱形的四邊相等，所以 AB = AD，△ABD 是等腰三角形。頂角 ∠A = 60°，底角 ∠ABD = (180° − 60°) ÷ 2 = 60°（其實是等邊三角形）。",
      Figure: QQuad1,
    },
    {
      id: "qd-2",
      prompt: "ABCD 是箏形，AB = AD、CB = CD。若 ∠A = 100°、∠C = 60°，求 ∠B。",
      options: ["80°", "90°", "100°", "120°"],
      answer: 2,
      explanation:
        "箏形中 AB = AD 及 CB = CD，由 SSS 可得 ∠B = ∠D。四邊形內角和 360°：(360° − 100° − 60°) ÷ 2 = 100°。",
      Figure: QQuad2,
    },
  ],
  polygon: [
    {
      id: "poly-1",
      prompt: "十邊形的內角和是多少？",
      options: ["1260°", "1440°", "1620°", "1800°"],
      answer: 1,
      explanation: "內角和 = (n − 2) × 180° = (10 − 2) × 180° = 1440°。（∠ sum of polygon）",
      Figure: QPolygon1,
    },
    {
      id: "poly-2",
      prompt: "一個正多邊形的每個外角都是 24°。它是多少邊形？",
      options: ["12", "14", "15", "16"],
      answer: 2,
      explanation:
        "外角和 = 360°，正多邊形每個外角相等，所以 n = 360° ÷ 24° = 15。（ext. ∠ sum of polygon）",
      Figure: QPolygon2,
    },
  ],
};
