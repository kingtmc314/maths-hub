import {
  useCallback,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent,
  type PointerEvent,
} from "react";
import AnimatedKnowledgeLesson, {
  type KnowledgeDiagramProps,
  type KnowledgeFrame,
} from "./AnimatedKnowledgeLesson";
import KatexRenderer from "@/components/KatexRenderer";
import type { DerivationStep } from "@/lib/derivationPlayback";
import { add, div, mul, rat, ratToLatex, type Rational } from "@/lib/rational";
import { exactVectorDerivation } from "@/lib/vectorExact";

export type DotVector2 = readonly [number, number];
export type DotPresetId =
  | "positive"
  | "orthogonal"
  | "negative"
  | "parallel"
  | "opposite"
  | "zero-a"
  | "zero-b";

type Endpoint = "a" | "b";
interface DotInputs {
  a: DotVector2;
  b: DotVector2;
}

export const DOT_PRODUCT_CARD_LATEX = String.raw`(1,2,3)\cdot(4,5,6)=4+10+18=32`;
export const DOT_PRODUCT_STEP_COUNT = 5;
export const DOT_PRODUCT_PRESETS: readonly {
  id: DotPresetId;
  a: DotVector2;
  b: DotVector2;
  zh: string;
  en: string;
}[] = [
  {
    id: "positive",
    a: [1, 0],
    b: [1, 1],
    zh: "正投影 · 45°",
    en: "Positive · 45°",
  },
  {
    id: "orthogonal",
    a: [1, 0],
    b: [0, 1],
    zh: "垂直 · 90°",
    en: "Orthogonal · 90°",
  },
  {
    id: "negative",
    a: [1, 0],
    b: [-1, 1],
    zh: "負投影 · 135°",
    en: "Negative · 135°",
  },
  {
    id: "parallel",
    a: [1, 0],
    b: [1, 0],
    zh: "同向 · 0°",
    en: "Same direction · 0°",
  },
  {
    id: "opposite",
    a: [1, 0],
    b: [-1, 0],
    zh: "反向 · 180°",
    en: "Opposite · 180°",
  },
  { id: "zero-a", a: [0, 0], b: [1, 1], zh: "a 為零向量", en: "Zero vector a" },
  { id: "zero-b", a: [1, 0], b: [0, 0], zh: "b 為零向量", en: "Zero vector b" },
];

/** Reject invalid input instead of allowing NaN/Infinity into SVG attributes. */
export function dotProduct(a: readonly number[], b: readonly number[]): number {
  if (!a.length || a.length !== b.length) {
    throw new RangeError("Dot products require equal, nonempty dimensions.");
  }
  if (![...a, ...b].every(Number.isFinite)) {
    throw new RangeError("Vector components must be finite.");
  }
  const result = a.reduce((sum, value, index) => sum + value * b[index], 0);
  if (!Number.isFinite(result))
    throw new RangeError("Dot product exceeds the finite numeric range.");
  return result === 0 ? 0 : result;
}

export interface DotGeometry {
  a: DotVector2;
  b: DotVector2;
  dot: number;
  magnitudeA: number;
  magnitudeB: number;
  cosine: number | null;
  angle: number | null;
  signedProjection: number | null;
  projection: DotVector2 | null;
  perpendicular: DotVector2 | null;
  sign: "positive" | "zero" | "negative" | "undefined";
}

/** Project b onto a; a zero vector has no direction, so its projection is undefined. */
export function dotGeometry(a: DotVector2, b: DotVector2): DotGeometry {
  const dot = dotProduct(a, b);
  const magnitudeA = Math.hypot(...a);
  const magnitudeB = Math.hypot(...b);
  if (![magnitudeA, magnitudeB].every(Number.isFinite)) {
    throw new RangeError("Vector magnitude exceeds the finite numeric range.");
  }
  const signedProjection = magnitudeA === 0 ? null : dot / magnitudeA;
  const projection: DotVector2 | null =
    signedProjection === null
      ? null
      : [
          (a[0] / magnitudeA) * signedProjection,
          (a[1] / magnitudeA) * signedProjection,
        ];
  // Divide in stages, avoiding overflow in the product of the two magnitudes.
  const cosine =
    magnitudeA === 0 || magnitudeB === 0
      ? null
      : Math.max(-1, Math.min(1, dot / magnitudeA / magnitudeB));
  return {
    a,
    b,
    dot,
    magnitudeA,
    magnitudeB,
    cosine,
    angle:
      cosine === null
        ? null
        : Math.atan2(
            Math.abs(
              (a[0] / magnitudeA) * (b[1] / magnitudeB) -
                (a[1] / magnitudeA) * (b[0] / magnitudeB)
            ),
            cosine
          ),
    signedProjection,
    projection,
    perpendicular:
      projection === null ? null : [b[0] - projection[0], b[1] - projection[1]],
    sign:
      signedProjection === null
        ? "undefined"
        : signedProjection > 0
          ? "positive"
          : signedProjection < 0
            ? "negative"
            : "zero",
  };
}

function clampProgress(value: number): number {
  return Number.isFinite(value) ? Math.max(0, Math.min(1, value)) : 0;
}

export interface DotVisualFrame {
  vectorA: DotVector2;
  vectorB: DotVector2;
  foot: DotVector2;
  dropStart: DotVector2;
  dropEnd: DotVector2;
  projectionEnd: DotVector2;
  arcAngle: number;
  arcRadius: number;
  arcOpacity: number;
  dropOpacity: number;
  projectionOpacity: number;
  resultOpacity: number;
}

/** All visual construction uses the shared stage/progress clock, never its own timer. */
export function dotVisualFrame(
  model: DotGeometry,
  frame: Pick<KnowledgeFrame, "stage" | "progress">
): DotVisualFrame {
  const stage = Number.isFinite(frame.stage)
    ? Math.max(0, Math.min(4, Math.floor(frame.stage)))
    : 0;
  const progress = clampProgress(frame.progress);
  const reveal = (step: number) =>
    stage > step ? 1 : stage < step ? 0 : progress;
  const vectorReveal = reveal(0);
  const foot = model.projection ?? [0, 0];
  const dropReveal = model.projection === null ? 0 : reveal(2);
  const projectionReveal = model.projection === null ? 0 : reveal(3);
  return {
    vectorA: [model.a[0] * vectorReveal, model.a[1] * vectorReveal],
    vectorB: [model.b[0] * vectorReveal, model.b[1] * vectorReveal],
    foot,
    dropStart: model.b,
    dropEnd: [
      model.b[0] + (foot[0] - model.b[0]) * dropReveal,
      model.b[1] + (foot[1] - model.b[1]) * dropReveal,
    ],
    projectionEnd: [foot[0] * projectionReveal, foot[1] * projectionReveal],
    arcAngle: (model.angle ?? 0) * reveal(1),
    arcRadius: 34 + 8 * reveal(4),
    arcOpacity: model.angle === null ? 0 : reveal(1),
    dropOpacity: dropReveal,
    projectionOpacity: projectionReveal,
    resultOpacity: reveal(4),
  };
}

/** Mathematical angles use y-up; SVG's clockwise sweep therefore has flag 1. */
export function dotAngleArc(
  angle: number,
  radius: number,
  startAngle = 0,
  direction: 1 | -1 = 1
): string {
  const theta = Number.isFinite(angle)
    ? Math.max(0, Math.min(Math.PI, angle))
    : 0;
  const r = Number.isFinite(radius) ? Math.max(0, Math.min(100, radius)) : 0;
  const start = Number.isFinite(startAngle) ? startAngle : 0;
  if (theta === 0 || r === 0) return "";
  const end = start + direction * theta;
  return `M ${r * Math.cos(start)} ${-r * Math.sin(start)} A ${r} ${r} 0 0 ${direction === -1 ? 1 : 0} ${r * Math.cos(end)} ${-r * Math.sin(end)}`;
}

/** Signed smaller angle, including clockwise and branch-cut/axis crossings. */
export function dotOrientedAngle(
  a: DotVector2,
  b: DotVector2
): { startAngle: number; signedAngle: number } | null {
  const model = dotGeometry(a, b);
  if (model.angle === null) return null;
  const cross = a[0] * b[1] - a[1] * b[0];
  return {
    startAngle: Math.atan2(a[1], a[0]),
    signedAngle: Math.atan2(cross, model.dot),
  };
}

/** Three corners at p in the orthonormal basis of a and b-p, never horizontal-only. */
export function dotRightAnglePoints(
  model: DotGeometry,
  size = 0.22
): readonly DotVector2[] {
  if (!model.projection || !model.perpendicular || model.magnitudeA === 0)
    return [];
  const residualLength = Math.hypot(...model.perpendicular);
  if (residualLength < 1e-10 || !Number.isFinite(size) || size <= 0) return [];
  const s = Math.min(size, residualLength / 3);
  const towardOrigin = model.dot < 0 ? 1 : -1;
  const u = model.a.map(value => (towardOrigin * value) / model.magnitudeA);
  const v = model.perpendicular.map(value => value / residualLength);
  const p = model.projection;
  return [
    [p[0] + u[0] * s, p[1] + u[1] * s],
    [p[0] + (u[0] + v[0]) * s, p[1] + (u[1] + v[1]) * s],
    [p[0] + v[0] * s, p[1] + v[1] * s],
  ];
}

// The interaction state is always a rational quarter grid. The exported exact
// helper also accepts finite decimals without rounding them to that grid.
function coordinateRational(value: number): Rational {
  if (!Number.isFinite(value))
    throw new RangeError("Vector components must be finite.");
  const parts = /^(-?)(\d+)(?:\.(\d+))?(?:e([+-]?\d+))?$/i.exec(String(value))!;
  const exponent = Number(parts[4] ?? 0) - (parts[3]?.length ?? 0);
  const numerator = BigInt(`${parts[1]}${parts[2]}${parts[3] ?? ""}`);
  return exponent >= 0
    ? rat(numerator * 10n ** BigInt(exponent))
    : rat(numerator, 10n ** BigInt(-exponent));
}
const rationalDot = (a: Rational[], b: Rational[]) =>
  a.reduce((sum, cell, i) => add(sum, mul(cell, b[i])), rat(0));
const rationalVector = (v: Rational[]) => `(${v.map(ratToLatex).join(",")})`;
const UNDEFINED = String.raw`\text{undefined}`;
const DEGREE_ANGLES: Readonly<Record<string, string>> = {
  "0": "0",
  "\\frac{\\pi}{6}": "30",
  "\\frac{\\pi}{4}": "45",
  "\\frac{\\pi}{3}": "60",
  "\\frac{\\pi}{2}": "90",
  "\\frac{2\\pi}{3}": "120",
  "\\frac{3\\pi}{4}": "135",
  "\\frac{5\\pi}{6}": "150",
  "\\pi": "180",
};

export interface DotExactValues {
  a: string;
  b: string;
  dot: string;
  lengthA: string;
  lengthB: string;
  projection: string;
  signedProjection: string;
  cosine: string;
  angle: string;
  angleRadians: string;
  angleSupplement: string;
  degreesLabel: string;
}

/** Exact entered coordinates, not a lookup based on the last selected preset. */
export function dotExactValues(
  inputA: DotVector2,
  inputB: DotVector2
): DotExactValues {
  const model = dotGeometry(inputA, inputB);
  const a = inputA.map(coordinateRational),
    b = inputB.map(coordinateRational);
  const aa = rationalDot(a, a),
    ab = rationalDot(a, b);
  // These public derivations contain simplified radicals and exact arccos.
  const magnitude = (v: DotVector2) =>
    exactVectorDerivation("mag", [...v], [...v])
      .latex.split("=")
      .pop()!;
  const lengthA = magnitude(inputA),
    lengthB = magnitude(inputB);
  const angleDerivation =
    model.angle === null
      ? null
      : exactVectorDerivation("angle", [...inputA], [...inputB]);
  const cosine = angleDerivation
    ? angleDerivation.steps[angleDerivation.steps.length - 2]
        .latex!.split("=")
        .pop()!
    : UNDEFINED;
  const rawAngle = angleDerivation
    ? angleDerivation.latex.slice(String.raw`\theta=`.length)
    : UNDEFINED;
  const angleRadians = rawAngle.split(/\s*(?:=|\\approx)\s*/)[0].trim();
  const degrees = DEGREE_ANGLES[angleRadians];
  const approximation =
    model.angle === null ? "" : ((model.angle * 180) / Math.PI).toFixed(2);
  const angle = degrees === undefined ? angleRadians : `${degrees}^\\circ`;
  return {
    a: rationalVector(a),
    b: rationalVector(b),
    dot: ratToLatex(ab),
    lengthA,
    lengthB,
    projection:
      aa.n === 0n
        ? UNDEFINED
        : rationalVector(a.map(cell => mul(div(ab, aa), cell))),
    signedProjection:
      aa.n === 0n
        ? UNDEFINED
        : ab.n === 0n
          ? "0"
          : lengthA === "1"
            ? ratToLatex(ab)
            : String.raw`\frac{${ratToLatex(ab)}}{${lengthA}}`,
    cosine,
    angle,
    angleRadians,
    angleSupplement:
      model.angle !== null && degrees === undefined
        ? String.raw`,\quad\theta\approx ${approximation}^\circ`
        : "",
    degreesLabel:
      model.angle === null
        ? "undefined"
        : degrees === undefined
          ? `≈ ${approximation}°`
          : `${degrees}°`,
  };
}

export function dotProductVectorSteps(
  a: DotVector2,
  b: DotVector2,
  lang: "zh" | "en",
  variant = "vec-dot"
): DerivationStep[] {
  const model = dotGeometry(a, b),
    exact = dotExactValues(a, b);
  const text = (cn: string, en: string) => (lang === "zh" ? cn : en);
  const validAngle = model.angle !== null;
  const angleEquation = String.raw`\theta=${exact.angle}${exact.angleSupplement}`;
  const finalLatex = !validAngle
    ? String.raw`\mathbf a\cdot\mathbf b=0,\qquad \theta=\text{undefined}`
    : variant === "vec-angle"
      ? String.raw`\cos\theta=\frac{\mathbf a\cdot\mathbf b}{|\mathbf a||\mathbf b|}=\frac{${exact.dot}}{\left(${exact.lengthA}\right)\left(${exact.lengthB}\right)}=${exact.cosine},\quad ${angleEquation}`
      : String.raw`\mathbf a\cdot\mathbf b=|\mathbf a||\mathbf b|\cos\theta=\left(${exact.lengthA}\right)\left(${exact.lengthB}\right)\left(${exact.cosine}\right)=${exact.dot},\quad ${angleEquation}`;
  const componentsA = a.map(value => ratToLatex(coordinateRational(value)));
  const componentsB = b.map(value => ratToLatex(coordinateRational(value)));
  return [
    {
      description: text(
        "定義本圖的二維示範向量；這不是上方三維算術例子的投影。",
        "Define this separate 2D demonstration; it is not a projection of the card's 3D arithmetic example."
      ),
      latex: String.raw`\mathbf a=${exact.a},\qquad \mathbf b=${exact.b}`,
    },
    {
      description: validAngle
        ? text(
            "量度兩個向量的精確長度，弧線標示較小夾角 θ；近似角度以 ≈ 標示。",
            "Measure both exact lengths; the arc marks the smaller angle θ. Approximate degrees are marked ≈."
          )
        : text(
            "零向量沒有方向，因此夾角未定義，不能使用反餘弦公式。",
            "A zero vector has no direction: its angle is undefined, so the arccosine formula cannot be used."
          ),
      latex: String.raw`|\mathbf a|=${exact.lengthA},\quad |\mathbf b|=${exact.lengthB},\quad ${angleEquation}`,
    },
    {
      description:
        model.projection === null
          ? text(
              "不能投影到零向量的方向；此時投影未定義。",
              "Projection onto a zero vector is undefined because it has no direction."
            )
          : text(
              "從 b 的終點落垂線到 a 所在的直線，得到投影足 p。",
              "Drop a perpendicular from the tip of b to the line through a, locating the projection foot p."
            ),
      latex:
        model.projection === null
          ? String.raw`\operatorname{proj}_{\mathbf a}\mathbf b=\text{undefined}`
          : String.raw`\mathbf p=\operatorname{proj}_{\mathbf a}\mathbf b=\frac{\mathbf a\cdot\mathbf b}{|\mathbf a|^2}\mathbf a=${exact.projection}`,
    },
    {
      description:
        model.signedProjection === null
          ? text(
              "雖然投影未定義，分量乘積之和仍為零。",
              "Although projection is undefined, the sum of component products is still zero."
            )
          : text(
              "橙色箭頭沿 a 的方向量度有號投影：同向為正、反向為負、垂直為零。",
              "The orange arrow measures signed projection along a: positive forward, negative backward, zero when orthogonal."
            ),
      latex: String.raw`${model.signedProjection === null ? "" : `s=\\frac{\\mathbf a\\cdot\\mathbf b}{|\\mathbf a|}=${exact.signedProjection},\\qquad `}\mathbf a\cdot\mathbf b=\left(${componentsA[0]}\right)\left(${componentsB[0]}\right)+\left(${componentsA[1]}\right)\left(${componentsB[1]}\right)=${exact.dot}`,
    },
    {
      description: !validAngle
        ? text(
            "精確結果：點積為零，但不能把零向量說成與另一向量形成 90°。",
            "Exact result: the dot product is zero, but a zero vector does not form a 90° angle with the other vector."
          )
        : variant === "vec-angle"
          ? text(
              "把有號點積除以兩個非零長度，得到精確餘弦值及夾角。",
              "Divide the signed dot product by the two nonzero lengths to obtain the exact cosine and angle."
            )
          : text(
              "點積等於 a 的長度乘以 b 的有號投影；這也就是長度乘積乘以 cos θ。",
              "The dot product is the length of a times the signed projection of b, equivalently the length product times cos θ."
            ),
      latex: finalLatex,
    },
  ];
}

/** Retained preset API; custom inputs use the same five-step exact calculation. */
export function dotProductSteps(
  id: DotPresetId,
  lang: "zh" | "en",
  variant = "vec-dot"
): DerivationStep[] {
  const preset =
    DOT_PRODUCT_PRESETS.find(item => item.id === id) ?? DOT_PRODUCT_PRESETS[0];
  return dotProductVectorSteps(preset.a, preset.b, lang, variant);
}

export const DOT_COORDINATE_STEP = 0.25;
export const DOT_COORDINATE_BOUND = 4;
// Fixed equal-scale bounds cover the entire interaction square AND |p| <= |b| <= sqrt(32).
// No coordinate edit or playback frame changes this viewport.
export const DOT_VIEWPORT = Object.freeze({
  origin: [280, 280] as DotVector2,
  scale: 44,
  size: 560,
});
const BLUE = "#2563eb",
  PURPLE = "#a855f7",
  ORANGE = "#d97706";
const screen = (v: DotVector2): DotVector2 => [
  DOT_VIEWPORT.origin[0] + DOT_VIEWPORT.scale * v[0],
  DOT_VIEWPORT.origin[1] - DOT_VIEWPORT.scale * v[1],
];

export function snapDotCoordinate(value: number): number {
  if (!Number.isFinite(value))
    throw new RangeError("Coordinate must be finite.");
  const result = Math.max(
    -DOT_COORDINATE_BOUND,
    Math.min(
      DOT_COORDINATE_BOUND,
      Math.round(value / DOT_COORDINATE_STEP) * DOT_COORDINATE_STEP
    )
  );
  return result === 0 ? 0 : result;
}

export function dotKeyboardVector(
  input: DotVector2,
  key: string,
  shift = false
): DotVector2 | null {
  const delta = shift ? 1 : DOT_COORDINATE_STEP;
  const offsets: Record<string, DotVector2> = {
    ArrowLeft: [-delta, 0],
    ArrowRight: [delta, 0],
    ArrowUp: [0, delta],
    ArrowDown: [0, -delta],
  };
  const offset = offsets[key];
  return offset
    ? [
        snapDotCoordinate(input[0] + offset[0]),
        snapDotCoordinate(input[1] + offset[1]),
      ]
    : null;
}

export interface DotDragSnapshot {
  pointerId: number;
  vector: Endpoint;
  input: DotVector2;
  inputs: DotInputs;
  viewport: { origin: DotVector2; scale: number };
  offset: DotVector2;
}

/** Offset is frozen at pointer-down so touching the edge of a target never jumps. */
export function dotDraggedVector(
  snapshot: DotDragSnapshot,
  svgPoint: DotVector2
): DotVector2 {
  return [
    snapDotCoordinate(
      (svgPoint[0] + snapshot.offset[0] - snapshot.viewport.origin[0]) /
        snapshot.viewport.scale
    ),
    snapDotCoordinate(
      (snapshot.viewport.origin[1] - svgPoint[1] - snapshot.offset[1]) /
        snapshot.viewport.scale
    ),
  ];
}

/** Convert CSS client coordinates using the actual SVG transform, not its bounding box. */
export function dotSvgClientPoint(
  svg: Pick<SVGSVGElement, "getScreenCTM" | "createSVGPoint">,
  clientX: number,
  clientY: number
): DotVector2 | null {
  try {
    const matrix = svg.getScreenCTM();
    if (!matrix) return null;
    const point = svg.createSVGPoint();
    point.x = clientX;
    point.y = clientY;
    const transformed = point.matrixTransform(matrix.inverse());
    return Number.isFinite(transformed.x) && Number.isFinite(transformed.y)
      ? [transformed.x, transformed.y]
      : null;
  } catch {
    // Detached/hidden SVG or a non-invertible transform cannot initiate a drag.
    return null;
  }
}

export function dotEndpointHitRadius(displayWidth: number): number {
  return Number.isFinite(displayWidth) && displayWidth > 0
    ? Math.max(12, (22 * DOT_VIEWPORT.size) / displayWidth)
    : 56;
}

export default function DotProductDiagram({
  lang,
  variant = "vec-dot",
}: KnowledgeDiagramProps) {
  const zh = lang === "zh";
  const [id, setId] = useState<DotPresetId | null>("positive");
  const [inputs, setInputs] = useState<DotInputs>({ a: [1, 0], b: [1, 1] });
  const [selected, setSelected] = useState<Endpoint>("b");
  const [presetRevision, setPresetRevision] = useState(0);
  const [interactionActive, setInteractionActive] = useState(false);
  const [interactionRevision, setInteractionRevision] = useState(0);
  const [hitRadius, setHitRadius] = useState(56);
  const svgRef = useRef<SVGSVGElement>(null);
  const dragRef = useRef<DotDragSnapshot | null>(null);
  const uniqueId = useId().replace(/:/g, "");
  const model = useMemo(() => dotGeometry(inputs.a, inputs.b), [inputs]);
  const exact = useMemo(() => dotExactValues(inputs.a, inputs.b), [inputs]);
  const steps = useMemo(
    () => dotProductVectorSteps(inputs.a, inputs.b, lang, variant),
    [inputs, lang, variant]
  );
  const interactionKey = `${variant}:${lang}:${presetRevision}`;

  const finishDrag = useCallback((pointerId?: number) => {
    const drag = dragRef.current;
    if (!drag || (pointerId !== undefined && pointerId !== drag.pointerId))
      return;
    dragRef.current = null;
    setInteractionActive(false);
    const svg = svgRef.current;
    try {
      if (svg?.hasPointerCapture(drag.pointerId))
        svg.releasePointerCapture(drag.pointerId);
    } catch {
      /* The browser may already have released capture on cancel. */
    }
  }, []);

  useEffect(() => {
    const svg = svgRef.current;
    if (!svg) return;
    const resize = () =>
      setHitRadius(dotEndpointHitRadius(svg.getBoundingClientRect().width));
    resize();
    const observer =
      typeof ResizeObserver === "undefined" ? null : new ResizeObserver(resize);
    observer?.observe(svg);
    window.addEventListener("resize", resize);
    return () => {
      observer?.disconnect();
      window.removeEventListener("resize", resize);
    };
  }, [interactionKey]);

  useEffect(() => {
    const blur = () => finishDrag();
    const hidden = () => {
      if (document.hidden) finishDrag();
    };
    window.addEventListener("blur", blur);
    document.addEventListener("visibilitychange", hidden);
    return () => {
      window.removeEventListener("blur", blur);
      document.removeEventListener("visibilitychange", hidden);
      const drag = dragRef.current;
      dragRef.current = null;
      try {
        if (drag && svgRef.current?.hasPointerCapture(drag.pointerId))
          svgRef.current.releasePointerCapture(drag.pointerId);
      } catch {
        /* Unmount can remove the capturing node first. */
      }
    };
  }, [finishDrag]);

  const changeVector = (vector: Endpoint, value: DotVector2) => {
    setInputs(previous =>
      previous[vector][0] === value[0] && previous[vector][1] === value[1]
        ? previous
        : { ...previous, [vector]: value }
    );
    setId(null);
  };
  const startDrag = (
    vector: Endpoint,
    event: PointerEvent<HTMLButtonElement>
  ) => {
    if (dragRef.current || event.button !== 0 || !event.isPrimary) return;
    const svg = svgRef.current;
    if (!svg) return;
    const point = dotSvgClientPoint(svg, event.clientX, event.clientY);
    if (!point) return;
    const endpoint = screen(inputs[vector]);
    const snapshot: DotDragSnapshot = {
      pointerId: event.pointerId,
      vector,
      input: [...inputs[vector]],
      inputs: { a: [...inputs.a], b: [...inputs.b] },
      viewport: { origin: [...DOT_VIEWPORT.origin], scale: DOT_VIEWPORT.scale },
      offset: [endpoint[0] - point[0], endpoint[1] - point[1]],
    };
    try {
      svg.setPointerCapture(event.pointerId);
    } catch {
      return;
    }
    event.preventDefault();
    event.currentTarget.focus({ preventScroll: true });
    dragRef.current = snapshot;
    setSelected(vector);
    setInteractionRevision(revision => revision + 1);
    setInteractionActive(true);
  };
  const moveDrag = (event: PointerEvent<SVGSVGElement>) => {
    const drag = dragRef.current;
    if (!drag || event.pointerId !== drag.pointerId || !svgRef.current) return;
    const point = dotSvgClientPoint(
      svgRef.current,
      event.clientX,
      event.clientY
    );
    if (!point) return;
    event.preventDefault();
    changeVector(drag.vector, dotDraggedVector(drag, point));
  };
  const keyboardMove = (
    vector: Endpoint,
    event: KeyboardEvent<HTMLButtonElement>
  ) => {
    if (dragRef.current) return;
    const value = dotKeyboardVector(inputs[vector], event.key, event.shiftKey);
    if (!value) return;
    event.preventDefault();
    setSelected(vector);
    setInteractionRevision(revision => revision + 1);
    changeVector(vector, value);
  };
  const signLabel =
    model.sign === "positive"
      ? zh
        ? "正投影"
        : "Positive projection"
      : model.sign === "negative"
        ? zh
          ? "負投影"
          : "Negative projection"
        : model.sign === "zero"
          ? zh
            ? "零投影"
            : "Zero projection"
          : zh
            ? "投影未定義"
            : "Projection undefined";
  const controls = (
    <>
      <p className="text-xs leading-relaxed text-muted-foreground">
        {zh
          ? "獨立二維數值示範（非一般證明）。原卡三維例子："
          : "Separate 2D numerical demo (not a general proof). Card's 3D example: "}
        <span className="font-mono">(1,2,3) · (4,5,6) = 4 + 10 + 18 = 32</span>
      </p>
      <div
        className="flex flex-wrap gap-1.5"
        role="group"
        aria-label={zh ? "點積示範預設" : "Dot product demo presets"}
      >
        {DOT_PRODUCT_PRESETS.map(item => (
          <button
            key={item.id}
            type="button"
            disabled={interactionActive}
            onClick={() => {
              finishDrag();
              setId(item.id);
              setInputs({ a: item.a, b: item.b });
              setPresetRevision(revision => revision + 1);
            }}
            aria-pressed={item.id === id}
            className={`min-h-11 rounded-lg border px-2.5 text-xs focus-visible:outline focus-visible:outline-2 focus-visible:outline-ring ${item.id === id ? "border-primary bg-primary text-primary-foreground" : "border-border bg-card text-card-foreground"}`}
          >
            {zh ? item.zh : item.en}
          </button>
        ))}
      </div>
      <p
        id={`${uniqueId}-instructions`}
        className="text-xs leading-relaxed text-muted-foreground"
      >
        {zh
          ? "拖曳 A 或 B 端點（滑鼠、觸控、筆）。坐標限於 [−4, 4]，以 0.25 吸附到精確有理數網格。聚焦端點後按方向鍵移動 0.25，Shift＋方向鍵移動 1。重疊時先選擇 A／B；端點坐標不會被偏移。拖曳時暫停於最終圖，放開後可重播目前向量。"
          : "Drag endpoint A or B with mouse, touch or pen. Coordinates are bounded to [−4, 4] and snap to the exact rational 0.25 grid. Focus a handle and use arrows for 0.25, Shift+arrow for 1. Select A/B first when targets overlap; logical endpoints are never offset. Dragging pauses at the final diagram; release to replay the current vectors."}
      </p>
      <div
        className="grid grid-cols-2 items-center gap-2"
        role="group"
        aria-label={
          zh
            ? "選擇拖曳端點（重疊時使用）"
            : "Choose endpoint to drag (for overlapping targets)"
        }
      >
        {(["a", "b"] as const).map(vector => (
          <button
            key={vector}
            type="button"
            disabled={interactionActive}
            aria-pressed={selected === vector}
            aria-label={
              zh
                ? `選擇端點 ${vector.toUpperCase()}`
                : `Select endpoint ${vector.toUpperCase()}`
            }
            onClick={() => {
              setSelected(vector);
              setInteractionRevision(revision => revision + 1);
            }}
            className={`h-16 min-w-0 rounded-lg border px-2 text-sm focus-visible:outline focus-visible:outline-2 focus-visible:outline-ring ${selected === vector ? "border-primary bg-primary/10" : "border-border"}`}
          >
            {vector.toUpperCase()}
            <span className="block whitespace-nowrap text-xs tabular-nums">
              ({inputs[vector].join(", ")})
            </span>
          </button>
        ))}
        <span className="col-span-2 text-xs leading-4 text-muted-foreground">
          {id === null
            ? zh
              ? "自訂向量"
              : "Custom vectors"
            : zh
              ? "預設向量"
              : "Preset vectors"}
        </span>
      </div>
    </>
  );

  return (
    <AnimatedKnowledgeLesson
      key={interactionKey}
      interactionKey={interactionKey}
      interactionActive={interactionActive}
      interactionRevision={interactionRevision}
      lang={lang}
      title={
        zh
          ? variant === "vec-angle"
            ? "有號投影與向量夾角"
            : "點積：長度 × 有號投影"
          : variant === "vec-angle"
            ? "Signed projection and vector angle"
            : "Dot product: length × signed projection"
      }
      steps={steps}
      controls={controls}
      testId="knowledge-dot-product"
    >
      {frame => {
        // Immediate final geometry on pointer-down, before the shared player's effect.
        const visual = dotVisualFrame(
          model,
          interactionActive ? { stage: 4, progress: 1 } : frame
        );
        const a = screen(visual.vectorA),
          b = screen(visual.vectorB);
        const foot = screen(visual.foot),
          dropStart = screen(visual.dropStart),
          dropEnd = screen(visual.dropEnd);
        const projectionEnd = screen(visual.projectionEnd);
        const oriented = dotOrientedAngle(inputs.a, inputs.b);
        const direction = oriented && oriented.signedAngle < 0 ? -1 : 1;
        const arc = dotAngleArc(
          visual.arcAngle,
          visual.arcRadius,
          oriented?.startAngle ?? 0,
          direction
        );
        const midpoint =
          (oriented?.startAngle ?? 0) + (oriented?.signedAngle ?? 0) / 2;
        const marker = dotRightAnglePoints(model).map(screen);
        const coincident =
          inputs.a[0] === inputs.b[0] && inputs.a[1] === inputs.b[1];
        // Selected target is on top even when 44px hit areas overlap, without moving either endpoint.
        const handleOrder: Endpoint[] =
          selected === "a" ? ["b", "a"] : ["a", "b"];
        return (
          <>
            <svg
              ref={svgRef}
              viewBox="0 0 560 560"
              width="100%"
              className="block h-auto text-foreground"
              role="group"
              aria-labelledby={`${uniqueId}-title`}
              aria-describedby={`${uniqueId}-desc ${uniqueId}-instructions`}
              data-testid="dot-product-svg"
              data-a={JSON.stringify(inputs.a)}
              data-b={JSON.stringify(inputs.b)}
              data-dragging={interactionActive}
              data-selected-vector={selected}
              data-viewport="fixed-equal-scale"
              onPointerMove={moveDrag}
              onPointerUp={event => finishDrag(event.pointerId)}
              onPointerCancel={event => finishDrag(event.pointerId)}
              onLostPointerCapture={event => finishDrag(event.pointerId)}
            >
              <title id={`${uniqueId}-title`}>
                {zh
                  ? "可拖曳端點的二維點積、投影及夾角"
                  : "Interactive 2D dot product, projection and angle with draggable endpoints"}
              </title>
              <desc id={`${uniqueId}-desc`}>
                {zh
                  ? `a=(${inputs.a})，b=(${inputs.b})。藍色 a、紫色 b、橙色為 b 到 a 的有號投影。點積 ${model.dot}。${model.angle === null ? "零向量的夾角未定義。" : `夾角 ${exact.degreesLabel}。`}`
                  : `a=(${inputs.a}), b=(${inputs.b}). Blue a, purple b, orange signed projection of b onto a. Dot product ${model.dot}. ${model.angle === null ? "The angle with a zero vector is undefined." : `Angle ${exact.degreesLabel}.`}`}
              </desc>
              <defs>
                {[
                  ["a", BLUE],
                  ["b", PURPLE],
                  ["p", ORANGE],
                ].map(([name, color]) => (
                  <marker
                    key={name}
                    id={`${uniqueId}-${name}`}
                    viewBox="0 0 10 10"
                    refX="9"
                    refY="5"
                    markerWidth="4"
                    markerHeight="4"
                    orient="auto-start-reverse"
                  >
                    <path d="M 0 0 L 10 5 L 0 10 z" fill={color} />
                  </marker>
                ))}
              </defs>
              <g
                stroke="currentColor"
                strokeWidth="1"
                opacity="0.09"
                aria-hidden="true"
              >
                {Array.from({ length: 33 }, (_, index) => (index - 16) / 4).map(
                  value => {
                    const position = screen([value, value]);
                    return (
                      <g
                        key={value}
                        opacity={Number.isInteger(value) ? 1 : 0.4}
                      >
                        <line
                          x1={position[0]}
                          y1={104}
                          x2={position[0]}
                          y2={456}
                        />
                        <line
                          x1={104}
                          y1={position[1]}
                          x2={456}
                          y2={position[1]}
                        />
                      </g>
                    );
                  }
                )}
              </g>
              <rect
                x="104"
                y="104"
                width="352"
                height="352"
                stroke="currentColor"
                fill="none"
                opacity="0.15"
              />
              <g
                stroke="currentColor"
                opacity="0.45"
                strokeWidth="1.5"
                aria-hidden="true"
              >
                <line x1="28" y1="280" x2="532" y2="280" />
                <line x1="280" y1="28" x2="280" y2="532" />
                {[-4, -2, 2, 4].map(value => (
                  <g key={value}>
                    <line
                      x1={screen([value, 0])[0]}
                      y1="275"
                      x2={screen([value, 0])[0]}
                      y2="285"
                    />
                    <line
                      x1="275"
                      y1={screen([0, value])[1]}
                      x2="285"
                      y2={screen([0, value])[1]}
                    />
                  </g>
                ))}
              </g>
              <g
                fill="currentColor"
                fontSize="22"
                opacity="0.8"
                aria-hidden="true"
              >
                <text x="528" y="268">
                  x
                </text>
                <text x="291" y="35">
                  y
                </text>
                <text x="258" y="305">
                  O
                </text>
                {[-4, -2, 2, 4].map(value => (
                  <g key={value}>
                    <text x={screen([value, 0])[0]} y="310" textAnchor="middle">
                      {value}
                    </text>
                    <text
                      x="267"
                      y={screen([0, value])[1] + 7}
                      textAnchor="end"
                    >
                      {value}
                    </text>
                  </g>
                ))}
              </g>
              {model.magnitudeA > 0 && (
                <line
                  x1={
                    screen([
                      (-5.65 * inputs.a[0]) / model.magnitudeA,
                      (-5.65 * inputs.a[1]) / model.magnitudeA,
                    ])[0]
                  }
                  y1={
                    screen([
                      (-5.65 * inputs.a[0]) / model.magnitudeA,
                      (-5.65 * inputs.a[1]) / model.magnitudeA,
                    ])[1]
                  }
                  x2={
                    screen([
                      (5.65 * inputs.a[0]) / model.magnitudeA,
                      (5.65 * inputs.a[1]) / model.magnitudeA,
                    ])[0]
                  }
                  y2={
                    screen([
                      (5.65 * inputs.a[0]) / model.magnitudeA,
                      (5.65 * inputs.a[1]) / model.magnitudeA,
                    ])[1]
                  }
                  stroke={BLUE}
                  strokeWidth="1.5"
                  strokeDasharray="4 6"
                  opacity="0.25"
                />
              )}
              <g opacity={visual.dropOpacity} stroke={ORANGE} fill="none">
                <line
                  x1={dropStart[0]}
                  y1={dropStart[1]}
                  x2={dropEnd[0]}
                  y2={dropEnd[1]}
                  strokeDasharray="6 5"
                  strokeWidth="2.5"
                />
                <circle cx={dropEnd[0]} cy={dropEnd[1]} r="4" fill={ORANGE} />
                {marker.length > 0 && (
                  <polyline
                    data-testid="dot-right-angle"
                    points={marker.map(point => point.join(",")).join(" ")}
                    strokeWidth="2"
                    opacity={visual.dropOpacity === 1 ? 1 : 0}
                  />
                )}
              </g>
              <line
                x1="280"
                y1="280"
                x2={a[0]}
                y2={a[1]}
                stroke={BLUE}
                strokeWidth="4"
                markerEnd={
                  model.magnitudeA > 0 ? `url(#${uniqueId}-a)` : undefined
                }
              />
              <line
                x1="280"
                y1="280"
                x2={b[0]}
                y2={b[1]}
                stroke={PURPLE}
                strokeWidth={coincident ? 2 : 4}
                strokeDasharray={coincident ? "8 5" : undefined}
                markerEnd={
                  model.magnitudeB > 0 ? `url(#${uniqueId}-b)` : undefined
                }
              />
              <line
                x1="280"
                y1="280"
                x2={projectionEnd[0]}
                y2={projectionEnd[1]}
                stroke={ORANGE}
                strokeWidth={5 + 2 * visual.resultOpacity}
                opacity={visual.projectionOpacity * 0.75}
                markerEnd={
                  model.signedProjection ? `url(#${uniqueId}-p)` : undefined
                }
              />
              <circle cx="280" cy="280" r="4" fill="currentColor" />
              <g opacity={visual.arcOpacity} aria-hidden="true">
                <path
                  data-testid="dot-angle-arc"
                  transform="translate(280 280)"
                  d={arc}
                  fill="none"
                  stroke={PURPLE}
                  strokeWidth={2 + visual.resultOpacity}
                />
                <text
                  x={280 + 62 * Math.cos(midpoint)}
                  y={280 - 62 * Math.sin(midpoint) + 7}
                  fontSize="24"
                  fill={PURPLE}
                >
                  θ
                </text>
              </g>
              {model.projection && (
                <g opacity={visual.projectionOpacity} aria-hidden="true">
                  <circle cx={foot[0]} cy={foot[1]} r="4" fill={ORANGE} />
                  <text
                    x={Math.max(32, Math.min(520, foot[0] + 12))}
                    y={Math.max(26, Math.min(534, foot[1] - 12))}
                    fontSize="22"
                    fill={ORANGE}
                  >
                    p
                  </text>
                </g>
              )}
              {handleOrder.map(vector => {
                const endpoint = screen(inputs[vector]);
                const color = vector === "a" ? BLUE : PURPLE;
                return (
                  <g key={vector}>
                    <foreignObject
                      x={endpoint[0] - hitRadius}
                      y={endpoint[1] - hitRadius}
                      width={2 * hitRadius}
                      height={2 * hitRadius}
                      style={{ overflow: "visible" }}
                    >
                      <button
                        type="button"
                        data-testid={`dot-endpoint-${vector}`}
                        data-vector={vector}
                        data-coordinates={JSON.stringify(inputs[vector])}
                        data-x={inputs[vector][0]}
                        data-y={inputs[vector][1]}
                        aria-pressed={selected === vector}
                        aria-label={
                          zh
                            ? `拖曳端點 ${vector.toUpperCase()}，坐標 (${inputs[vector].join(", ")})`
                            : `Drag endpoint ${vector.toUpperCase()}, coordinates (${inputs[vector].join(", ")})`
                        }
                        aria-describedby={`${uniqueId}-instructions`}
                        style={{
                          width: "100%",
                          height: "100%",
                          border: 0,
                          padding: 0,
                          background: "transparent",
                          touchAction: "none",
                          cursor: interactionActive ? "grabbing" : "grab",
                        }}
                        className="rounded-full focus-visible:outline focus-visible:outline-2 focus-visible:outline-ring"
                        onPointerDown={event => startDrag(vector, event)}
                        onKeyDown={event => keyboardMove(vector, event)}
                      />
                    </foreignObject>
                    <circle
                      cx={endpoint[0]}
                      cy={endpoint[1]}
                      r={vector === "a" ? 8 : 11}
                      fill="var(--card, white)"
                      stroke={color}
                      strokeWidth={selected === vector ? 4 : 2}
                      pointerEvents="none"
                    />
                    <text
                      x={endpoint[0] + 16}
                      y={
                        endpoint[1] + (coincident && vector === "b" ? 28 : -15)
                      }
                      fill={color}
                      fontSize="24"
                      fontWeight="600"
                      pointerEvents="none"
                    >
                      {vector.toUpperCase()}
                    </text>
                  </g>
                );
              })}
            </svg>
            <div
              data-testid="dot-live-values"
              data-a={JSON.stringify(inputs.a)}
              data-b={JSON.stringify(inputs.b)}
              className="grid min-w-0 grid-cols-1 gap-2 border-t border-border p-3 text-sm sm:grid-cols-2"
              role="status"
              aria-live="polite"
              aria-atomic="true"
            >
              <p className="min-w-0 overflow-x-auto">
                <KatexRenderer
                  latex={String.raw`\mathbf a=${exact.a},\quad |\mathbf a|=${exact.lengthA}`}
                />
              </p>
              <p className="min-w-0 overflow-x-auto">
                <KatexRenderer
                  latex={String.raw`\mathbf b=${exact.b},\quad |\mathbf b|=${exact.lengthB}`}
                />
              </p>
              <p className="min-w-0 overflow-x-auto">
                <KatexRenderer
                  latex={String.raw`\mathbf p=${exact.projection}`}
                />
              </p>
              <p className="min-w-0 overflow-x-auto">
                <KatexRenderer
                  latex={String.raw`s=${exact.signedProjection}`}
                />
              </p>
              <p className="min-w-0 overflow-x-auto">
                <KatexRenderer
                  latex={String.raw`\mathbf a\cdot\mathbf b=${exact.dot}`}
                />
                <span className="ml-2 text-xs text-muted-foreground">
                  {signLabel}
                </span>
              </p>
              <p className="min-w-0 overflow-x-auto">
                <KatexRenderer latex={String.raw`\cos\theta=${exact.cosine}`} />
              </p>
              <p className="min-w-0 overflow-x-auto sm:col-span-2">
                <KatexRenderer
                  latex={String.raw`\theta=${exact.angle}${exact.angleSupplement}`}
                />
              </p>
            </div>
          </>
        );
      }}
    </AnimatedKnowledgeLesson>
  );
}
