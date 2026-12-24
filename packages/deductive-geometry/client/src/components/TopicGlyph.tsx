import { P } from "@/lib/geo";
import { StepContext } from "./geo/StepContext";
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
} from "./geo/primitives";

const VB = "0 0 240 132";

function Frame({ children }: { children: React.ReactNode }) {
  return (
    <svg
      className="geo-svg"
      viewBox={VB}
      preserveAspectRatio="xMidYMid meet"
      style={{ position: "absolute", inset: 0, width: "100%", height: "100%" }}
      aria-hidden
    >
      <StepContext.Provider value={99}>{children}</StepContext.Provider>
    </svg>
  );
}

function AnglesGlyph() {
  const O = P(120, 74);
  return (
    <Frame>
      <Seg a={O} b={P(120, 22)} />
      <Seg a={O} b={P(198, 98)} />
      <Seg a={O} b={P(42, 102)} />
      <AngleArc v={O} a={P(120, 22)} b={P(198, 98)} r={30} tone="coral" label="a" />
      <AngleArc v={O} a={P(198, 98)} b={P(42, 102)} r={30} tone="blue" label="b" />
      <AngleArc v={O} a={P(42, 102)} b={P(120, 22)} r={30} tone="mint" label="c" />
      <Circle c={O} r={46} tone="blue" w={1} dash="2 5" opacity={0.7} />
      <Point p={O} at={0} r={2.6} />
    </Frame>
  );
}

function ParallelGlyph() {
  return (
    <Frame>
      <Seg a={P(18, 44)} b={P(222, 44)} />
      <Seg a={P(18, 96)} b={P(222, 96)} />
      <Seg a={P(74, 12)} b={P(150, 124)} />
      <Par a={P(30, 44)} b={P(66, 44)} n={1} size={8} />
      <Par a={P(30, 96)} b={P(66, 96)} n={1} size={8} />
      <AngleArc v={P(101, 44)} a={P(160, 44)} b={P(128, 74)} r={24} tone="coral" label="a" />
      <AngleArc v={P(128, 96)} a={P(80, 96)} b={P(101, 44)} r={24} tone="blue" label="a" />
    </Frame>
  );
}

function TriangleGlyph() {
  return (
    <Frame>
      <Poly points={[P(120, 18), P(38, 112), P(204, 112)]} />
      <AngleArc v={P(120, 18)} a={P(38, 112)} b={P(204, 112)} r={26} tone="coral" label="a" />
      <AngleArc v={P(38, 112)} a={P(120, 18)} b={P(204, 112)} r={22} tone="blue" label="b" />
      <AngleArc v={P(204, 112)} a={P(38, 112)} b={P(120, 18)} r={22} tone="mint" label="c" />
    </Frame>
  );
}

function CongruentGlyph() {
  return (
    <Frame>
      <Poly points={[P(56, 26), P(26, 104), P(100, 96)]} tone="blue" />
      <Poly points={[P(176, 30), P(146, 108), P(220, 100)]} tone="coral" />
      <Ticks a={P(56, 26)} b={P(26, 104)} n={1} tone="blue" size={5} />
      <Ticks a={P(176, 30)} b={P(146, 108)} n={1} tone="coral" size={5} />
      <Ticks a={P(26, 104)} b={P(100, 96)} n={2} tone="blue" size={5} />
      <Ticks a={P(146, 108)} b={P(220, 100)} n={2} tone="coral" size={5} />
      <Label p={P(120, 70)} size={13} tone="ink" mono italic={false}>
        ≅
      </Label>
    </Frame>
  );
}

function SimilarGlyph() {
  return (
    <Frame>
      <Poly points={[P(120, 16), P(28, 118), P(212, 118)]} tone="muted" />
      <Poly points={[P(120, 16), P(74, 70), P(166, 70)]} tone="coral" />
      <Par a={P(74, 70)} b={P(166, 70)} n={1} size={7} tone="coral" />
      <Par a={P(28, 118)} b={P(212, 118)} n={1} size={7} />
      <AngleArc v={P(120, 16)} a={P(74, 70)} b={P(166, 70)} r={22} tone="amber" label="a" />
    </Frame>
  );
}

function CentresGlyph() {
  const A = P(120, 16);
  const B = P(36, 114);
  const C = P(204, 114);
  const G = P(120, 81);
  return (
    <Frame>
      <Poly points={[A, B, C]} />
      <Seg a={A} b={P(120, 114)} tone="blue" w={1.6} />
      <Seg a={B} b={P(162, 65)} tone="blue" w={1.6} />
      <Seg a={C} b={P(78, 65)} tone="blue" w={1.6} />
      <Point p={G} tone="coral" r={4} />
      <Label p={P(138, 92)} size={13} tone="coral">
        G
      </Label>
    </Frame>
  );
}

function ParallelogramGlyph() {
  return (
    <Frame>
      <Poly points={[P(64, 30), P(186, 30), P(212, 104), P(90, 104)]} />
      <Par a={P(64, 30)} b={P(186, 30)} n={1} size={7} />
      <Par a={P(90, 104)} b={P(212, 104)} n={1} size={7} />
      <Seg a={P(64, 30)} b={P(212, 104)} tone="violet" w={1.4} />
      <Seg a={P(186, 30)} b={P(90, 104)} tone="violet" w={1.4} />
      <Point p={P(138, 67)} tone="coral" r={3} />
    </Frame>
  );
}

function QuadrilateralGlyph() {
  const A = P(120, 18);
  const B = P(48, 66);
  const C = P(120, 114);
  const D = P(192, 66);
  return (
    <Frame>
      <Poly points={[A, B, C, D]} tone="violet" />
      <Seg a={A} b={C} tone="muted" w={1.4} />
      <Seg a={B} b={D} tone="muted" w={1.4} />
      <RA v={P(120, 66)} a={A} b={B} size={9} tone="coral" />
      <Ticks a={A} b={B} n={1} tone="violet" size={5} />
      <Ticks a={B} b={C} n={1} tone="violet" size={5} />
      <Ticks a={C} b={D} n={1} tone="violet" size={5} />
      <Ticks a={D} b={A} n={1} tone="violet" size={5} />
    </Frame>
  );
}

function PolygonGlyph() {
  const pts = [P(120, 12), P(198, 57), P(198, 105), P(120, 124), P(42, 105), P(42, 57)];
  return (
    <Frame>
      <Poly points={pts} tone="blue" />
      <Seg a={pts[0]} b={pts[2]} tone="coral" w={1.4} />
      <Seg a={pts[0]} b={pts[3]} tone="coral" w={1.4} />
      <Seg a={pts[0]} b={pts[4]} tone="coral" w={1.4} />
      <AngleArc v={pts[0]} a={pts[5]} b={pts[1]} r={20} tone="coral" label="θ" />
    </Frame>
  );
}

const GLYPHS: Record<string, () => React.JSX.Element> = {
  angles: AnglesGlyph,
  parallel: ParallelGlyph,
  triangle: TriangleGlyph,
  congruent: CongruentGlyph,
  similar: SimilarGlyph,
  centres: CentresGlyph,
  parallelogram: ParallelogramGlyph,
  quadrilaterals: QuadrilateralGlyph,
  polygon: PolygonGlyph,
};

export function TopicGlyph({ slug }: { slug: string }) {
  const Glyph = GLYPHS[slug] ?? AnglesGlyph;
  return <Glyph />;
}
