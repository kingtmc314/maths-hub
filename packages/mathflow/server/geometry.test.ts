import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import katex from "katex";
import { describe, expect, it } from "vitest";
import TriangleScene, { initialVertices, type TriangleVertices } from "../client/src/components/TriangleScene";
import SimsonScene from "../client/src/components/SimsonScene";
import InscribedAngleScene from "../client/src/components/InscribedAngleScene";
import MathScene from "../client/src/components/MathScene";
import {
  INITIAL_INSCRIBED_ANGLES,
  INSCRIBED_CENTER,
  INSCRIBED_RADIUS,
  TRIANGLE_PRESETS,
  classifyTriangle,
  computeInscribedAngleGeometry,
  computeOddSumMetrics,
  computePythagorasMetrics,
  computeSimsonGeometry,
  computeSumOfSquaresMetrics,
  computeTriangleGeometry,
  formatRadical,
  isTriangleCollinear,
  isValidTriangle,
  resolveDraggedCircleAngle,
  svgToMath,
  verticesMathToSvg,
} from "../client/src/lib/mathGeometry";
import { TOPICS, getDynamicSteps, getProofBlock } from "../client/src/lib/lessonContent";

type Point = { x: number; y: number };

const triangles: TriangleVertices[] = [
  initialVertices,
  ...TRIANGLE_PRESETS.slice(1).map(p => p.vertices),
  { A: { x: 100, y: 100 }, B: { x: 350, y: 100 }, C: { x: 225, y: 102 } },
];

const dist = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y);
const cross = (a: Point, b: Point, c: Point) =>
  (b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x);

const attr = (tag: string, key: string) => {
  const match = tag.match(new RegExp(`(?:^|\\s)${key}="([^"]+)"`));
  if (!match) throw new Error(`Missing ${key} in ${tag}`);
  return match[1];
};
const pointFromTag = (tag: string): Point => ({
  x: Number(attr(tag, "cx")),
  y: Number(attr(tag, "cy")),
});
const circleTags = (markup: string) =>
  [...markup.matchAll(/<circle\s+([^>]+)>/g)].map(match => match[1]);
const markedPoint = (markup: string, key: string, value: string) => {
  const tag = circleTags(markup).find(item => item.includes(`${key}="${value}"`));
  if (!tag) throw new Error(`Missing ${key}=${value}`);
  return pointFromTag(tag);
};
const base = (vertices: TriangleVertices, step = 3) => ({
  vertices,
  step,
  onVerticesChange: () => {},
});
const nineMarkup = (vertices: TriangleVertices, step = 3) =>
  renderToStaticMarkup(React.createElement(TriangleScene, { ...base(vertices, step), mode: "nine" }));
const simsonMarkup = (vertices: TriangleVertices, angleDegrees: number, step = 3) =>
  renderToStaticMarkup(
    React.createElement(SimsonScene, { ...base(vertices, step), angleDegrees, onAngleChange: () => {} })
  );

function projection(p: Point, a: Point, b: Point): Point {
  const x = b.x - a.x;
  const y = b.y - a.y;
  const t = ((p.x - a.x) * x + (p.y - a.y) * y) / (x * x + y * y);
  return { x: a.x + t * x, y: a.y + t * y };
}

function close(a: number, b: number, scale = 1) {
  expect(Math.abs(a - b)).toBeLessThan(1e-7 * Math.max(1, scale));
}

describe("Euler line & four triangle centers", () => {
  it("computes exact integer centers for the default acute triangle A(-1,7), B(-6,0), C(6,0)", () => {
    const g = computeTriangleGeometry(initialVertices);
    const O = svgToMath(g.O);
    const H = svgToMath(g.H);
    const G = svgToMath(g.G);
    const N = svgToMath(g.N);
    close(O.x, 0);
    close(O.y, 1);
    close(H.x, -1);
    close(H.y, 5);
    close(G.x, -1 / 3);
    close(G.y, 7 / 3);
    close(N.x, -0.5);
    close(N.y, 3);
    close(g.eulerRatio!, 2);
  });

  it.each(triangles)("verifies O, G, H collinearity and GH/OG = 2 for triangle %#", vertices => {
    const g = computeTriangleGeometry(vertices);
    const kind = classifyTriangle(vertices);
    close(g.centroidRatio, 2);
    if (kind === "equilateral") {
      expect(g.coincident).toBe(true);
      expect(g.eulerRatio).toBeNull();
      close(dist(g.O, g.G), 0, g.circumradius);
      close(dist(g.G, g.H), 0, g.circumradius);
      close(dist(g.G, g.I), 0, g.circumradius);
    } else {
      expect(g.coincident).toBe(false);
      close(g.eulerRatio!, 2);
      close(cross(g.O, g.G, g.H), 0, g.circumradius * g.circumradius);
      // Exact vector identity: GH = 2 * OG
      close(g.H.x - g.G.x, 2 * (g.G.x - g.O.x), g.circumradius);
      close(g.H.y - g.G.y, 2 * (g.G.y - g.O.y), g.circumradius);
    }
  });

  it("detects collinear and coincident triangles cleanly without NaN", () => {
    const collinear = verticesMathToSvg({
      A: { x: -4, y: 0 },
      B: { x: 0, y: 0 },
      C: { x: 4, y: 0 },
    });
    const diagonalCollinear = verticesMathToSvg({
      A: { x: 0, y: 0 },
      B: { x: 2, y: 2 },
      C: { x: 5, y: 5 },
    });
    const coincident = verticesMathToSvg({
      A: { x: 1, y: 1 },
      B: { x: 1, y: 1 },
      C: { x: 5, y: 3 },
    });
    expect(isTriangleCollinear(collinear)).toBe(true);
    expect(isValidTriangle(collinear)).toBe(false);
    expect(isTriangleCollinear(diagonalCollinear)).toBe(true);
    expect(isValidTriangle(coincident)).toBe(false);
    expect(computeSimsonGeometry(collinear, 30)).toBeNull();
    expect(isTriangleCollinear(initialVertices)).toBe(false);
    expect(isValidTriangle(initialVertices)).toBe(true);
  });
});

describe("nine-point circle", () => {
  it("reveals the three groups in the intended order", () => {
    for (const [step, count] of [
      [0, 3],
      [1, 6],
      [2, 9],
      [3, 9],
    ]) {
      expect(
        circleTags(nineMarkup(initialVertices, step)).filter(tag =>
          tag.includes("data-nine-group=")
        )
      ).toHaveLength(count);
    }
  });

  it.each(triangles)("places every constructed point on the circle for triangle %#", vertices => {
    const g = computeTriangleGeometry(vertices);
    close(g.nineRadiusRatio, 0.5);
    close(g.maxNineResidual, 0, g.circumradius);

    const markup = nineMarkup(vertices);
    const o = markedPoint(markup, "data-center", "O");
    const h = markedPoint(markup, "data-center", "H");
    const n = markedPoint(markup, "data-center", "N");
    close(n.x, (o.x + h.x) / 2);
    close(n.y, (o.y + h.y) / 2);
    const radius = dist(o, vertices.A) / 2;
    const tags = circleTags(markup).filter(tag => tag.includes("data-nine-group="));
    expect(tags).toHaveLength(9);
    for (const group of ["M", "D", "X"]) {
      for (const vertex of ["A", "B", "C"]) {
        expect(markup).toContain(`data-nine-visible-label="${group}_${vertex}"`);
      }
    }
    for (const tag of tags) close(dist(pointFromTag(tag), n), radius, radius);
    const aFoot = markedPoint(markup, "data-nine-label", "D_A");
    const expectedFoot = projection(vertices.A, vertices.B, vertices.C);
    close(aFoot.x, expectedFoot.x, radius);
    close(aFoot.y, expectedFoot.y, radius);
  });
});

describe("Simson line", () => {
  it("reveals D first, then E and F", () => {
    for (const [step, count] of [
      [0, 0],
      [1, 1],
      [2, 3],
      [3, 3],
    ]) {
      expect(
        circleTags(simsonMarkup(initialVertices, 35, step)).filter(tag =>
          tag.includes("data-simson-foot=")
        )
      ).toHaveLength(count);
    }
  });

  it.each(triangles)("keeps the feet collinear, including at the vertices, for triangle %#", vertices => {
    const o = markedPoint(simsonMarkup(vertices, 0), "data-center", "O");
    const radius = dist(o, vertices.A);
    const vertexAngles = [vertices.A, vertices.B, vertices.C].map(
      p => (Math.atan2(p.y - o.y, p.x - o.x) * 180) / Math.PI
    );
    for (const angle of [0, 35, 90, 145, 270, ...vertexAngles]) {
      const sim = computeSimsonGeometry(vertices, angle)!;
      expect(sim).not.toBeNull();
      close(sim.collinearityAreaMath, 0, radius);
      close(sim.maxLineDeviationMath, 0, radius);

      const markup = simsonMarkup(vertices, angle);
      const group = markup.match(/<g data-simson-point="P"[\s\S]*?<\/g>/)?.[0];
      if (!group) throw new Error("Missing P");
      const pointCircles = circleTags(group);
      const p = pointFromTag(pointCircles[pointCircles.length - 1]);
      close(dist(o, p), radius, radius);
      const feet = ["D", "E", "F"].map(name => markedPoint(markup, "data-simson-foot", name));
      const expected = [
        projection(p, vertices.B, vertices.C),
        projection(p, vertices.C, vertices.A),
        projection(p, vertices.A, vertices.B),
      ];
      feet.forEach((foot, index) => {
        close(foot.x, expected[index].x, radius);
        close(foot.y, expected[index].y, radius);
      });
      close(cross(feet[0], feet[1], feet[2]), 0, radius * radius);
      expect(markup).toContain('data-simson-line="true"');
    }
  });
});

describe("triangle midsegment", () => {
  it.each(triangles)("preserves midpoint, parallel and half-length relations for triangle %#", vertices => {
    const g = computeTriangleGeometry(vertices);
    close(g.midlineRatio, 0.5);
    close(g.midlineAreaRatio, 0.25);

    const markup = renderToStaticMarkup(
      React.createElement(TriangleScene, { ...base(vertices), mode: "midline" })
    );
    const d = markedPoint(markup, "data-midline-point", "D");
    const e = markedPoint(markup, "data-midline-point", "E");
    const radius = Math.max(
      dist(vertices.A, vertices.B),
      dist(vertices.A, vertices.C),
      dist(vertices.B, vertices.C)
    );
    close(d.x, (vertices.A.x + vertices.B.x) / 2, radius);
    close(d.y, (vertices.A.y + vertices.B.y) / 2, radius);
    close(e.x, (vertices.A.x + vertices.C.x) / 2, radius);
    close(e.y, (vertices.A.y + vertices.C.y) / 2, radius);
    close(
      (e.x - d.x) * (vertices.C.y - vertices.B.y) - (e.y - d.y) * (vertices.C.x - vertices.B.x),
      0,
      radius * radius
    );
    close(dist(d, e), dist(vertices.B, vertices.C) / 2, radius);
    expect(markup).toContain('data-midline="true"');
  });
});

describe("inscribed-angle theorem (full 360° major & minor arc)", () => {
  const angleAt = (a: Point, o: Point, b: Point) => {
    const u = { x: a.x - o.x, y: a.y - o.y };
    const v = { x: b.x - o.x, y: b.y - o.y };
    return (Math.atan2(Math.abs(u.x * v.y - u.y * v.x), u.x * v.x + u.y * v.y) * 180) / Math.PI;
  };

  it("verifies θ = 2φ on major arc AND reflex θ = 2φ with cyclic supplementary rule on minor arc", () => {
    // Major arc: A=145°, B=35°, C=270° -> minor intercepted arc 110°, φ = 55°
    const major = computeInscribedAngleGeometry({ angleA: 145, angleB: 35, angleC: 270 });
    expect(major.cOnMinorArc).toBe(false);
    close(major.centralAngle, 110);
    close(major.inscribedAngle, 55);
    close(major.centralAngle, 2 * major.inscribedAngle);

    // Minor arc: A=145°, B=35°, C=90° -> major intercepted arc 250°, φ = 125° = 180° - 55°
    const minor = computeInscribedAngleGeometry({ angleA: 145, angleB: 35, angleC: 90 });
    expect(minor.cOnMinorArc).toBe(true);
    close(minor.centralAngle, 250);
    close(minor.inscribedAngle, 125);
    close(minor.centralAngle, 2 * minor.inscribedAngle);
    close(minor.inscribedAngle + major.inscribedAngle, 180);

    // Thales Semicircle: A=180°, B=0°, C=245° -> θ = 180°, φ = 90°
    const semi = computeInscribedAngleGeometry({ angleA: 180, angleB: 0, angleC: 245 });
    expect(semi.isSemicircle).toBe(true);
    close(semi.centralAngle, 180);
    close(semi.inscribedAngle, 90);
  });

  it("allows C to cross smoothly onto the minor arc via resolveDraggedCircleAngle", () => {
    const crossed = resolveDraggedCircleAngle("C", 90, INITIAL_INSCRIBED_ANGLES);
    expect(crossed.angleC).toBe(90);
    const geo = computeInscribedAngleGeometry(crossed);
    expect(geo.cOnMinorArc).toBe(true);
    close(geo.inscribedAngle, 125);
  });

  it.each([
    { angleA: 145, angleB: 35, angleC: 270, expectedCentral: 110, expectedInscribed: 55, minor: false },
    { angleA: 145, angleB: 35, angleC: 90, expectedCentral: 250, expectedInscribed: 125, minor: true },
    { angleA: 130, angleB: 50, angleC: 290, expectedCentral: 80, expectedInscribed: 40, minor: false },
    { angleA: 130, angleB: 50, angleC: 85, expectedCentral: 280, expectedInscribed: 140, minor: true },
  ])("renders live dynamic InscribedAngleScene accurately for %j", cfg => {
    const markup = renderToStaticMarkup(
      React.createElement(InscribedAngleScene, {
        step: 3,
        angles: { angleA: cfg.angleA, angleB: cfg.angleB, angleC: cfg.angleC },
        onAnglesChange: () => {},
      })
    );
    const a = markedPoint(markup, "data-circle-point", "A");
    const b = markedPoint(markup, "data-circle-point", "B");
    const c = markedPoint(markup, "data-circle-point", "C");
    close(dist(INSCRIBED_CENTER, a), INSCRIBED_RADIUS, INSCRIBED_RADIUS);
    close(dist(INSCRIBED_CENTER, b), INSCRIBED_RADIUS, INSCRIBED_RADIUS);
    close(dist(INSCRIBED_CENTER, c), INSCRIBED_RADIUS, INSCRIBED_RADIUS);
    close(angleAt(a, c, b), cfg.expectedInscribed, 180);
    expect(markup).toContain(`data-central-angle="${cfg.expectedCentral}"`);
    expect(markup).toContain(`data-inscribed-angle="${cfg.expectedInscribed}"`);
    expect(markup).toContain(`φ = ${cfg.expectedInscribed}°`);
    expect(markup).toContain(cfg.minor ? 'data-cyclic-quad="true"' : 'data-arc-mode="major"');
  });
});

describe("dynamic visual proofs (Pythagoras, Squares, Odd Sums) & KaTeX", () => {
  it("computes Pythagoras metrics and radical simplifications accurately", () => {
    expect(formatRadical(25)).toEqual({ latex: "5", plain: "5", isExactInt: true });
    expect(formatRadical(2)).toEqual({ latex: "\\sqrt{2}", plain: "√2", isExactInt: false });
    expect(formatRadical(8)).toEqual({ latex: "2\\sqrt{2}", plain: "2√2", isExactInt: false });

    for (const [a, b, cPlain] of [
      [3, 4, "5"],
      [5, 12, "13"],
      [6, 8, "10"],
      [1, 1, "√2"],
      [2, 4, "2√5"],
    ] as const) {
      const m = computePythagorasMetrics(a, b);
      expect(m.a2 + m.b2).toBe(m.c2);
      expect(m.outerArea).toBe(m.fourTrianglesArea + m.c2);
      expect(m.cPlain).toBe(cPlain);
    }

    const svg = renderToStaticMarkup(
      React.createElement(MathScene, { topic: "pythagoras", step: 3, pythA: 6, pythB: 8 })
    );
    expect(svg).toContain("a + b = 14");
    expect(svg).toContain("c = 10");
  });

  it("computes (a+b)^2 = a^2 + 2ab + b^2 for all integer pairs in 1..8", () => {
    for (let a = 1; a <= 8; a++) {
      for (let b = 1; b <= 8; b++) {
        const m = computeSumOfSquaresMetrics(a, b);
        expect(m.a2 + m.twoAb + m.b2).toBe(m.totalArea);
        expect(m.totalArea).toBe((a + b) ** 2);
      }
    }
    const svg = renderToStaticMarkup(
      React.createElement(MathScene, { topic: "squares", step: 3, sqA: 6, sqB: 4 })
    );
    expect(svg).toContain("a² = 36");
    expect(svg).toContain("ab = 24");
    expect(svg).toContain("b² = 16");
  });

  it("computes sum of first n odd numbers = n^2 for n = 1..10", () => {
    for (let n = 1; n <= 10; n++) {
      const m = computeOddSumMetrics(n);
      const summed = m.layers.reduce((acc, v) => acc + v, 0);
      expect(summed).toBe(n * n);
      expect(m.sum).toBe(n * n);
      expect(m.lastOdd).toBe(2 * n - 1);
    }
    const svg = renderToStaticMarkup(
      React.createElement(MathScene, { topic: "odd", step: 3, oddN: 7 })
    );
    expect(svg).toContain("7² = 49");
  });

  it("renders all 8 topics' KaTeX formulas cleanly in both zh and en without syntax errors", () => {
    for (const lang of ["zh", "en"] as const) {
      for (const topic of TOPICS) {
        const steps = getDynamicSteps(topic.id, {
          lang,
          vertices: initialVertices,
          simsonAngle: 35,
          inscribedAngles: INITIAL_INSCRIBED_ANGLES,
          pythA: 3,
          pythB: 4,
          sqA: 5,
          sqB: 3,
          oddN: 4,
        });
        expect(steps.length).toBe(topic.stepCount);
        for (const st of steps) {
          expect(() =>
            katex.renderToString(st.formula, { displayMode: true, throwOnError: true, strict: false })
          ).not.toThrow();
        }
        const proof = getProofBlock(topic.id, lang);
        if (proof) {
          for (const item of proof.items) {
            if (item.type === "math") {
              expect(() =>
                katex.renderToString(item.value, { displayMode: true, throwOnError: true, strict: false })
              ).not.toThrow();
            }
          }
        }
      }
    }
  });
});
