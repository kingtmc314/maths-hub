import * as React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import katex from "katex";
import { afterEach, describe, expect, it, vi } from "vitest";
import DotProductDiagram, {
  DOT_COORDINATE_STEP,
  DOT_PRODUCT_PRESETS,
  DOT_VIEWPORT,
  dotAngleArc,
  dotDraggedVector,
  dotEndpointHitRadius,
  dotExactValues,
  dotGeometry,
  dotKeyboardVector,
  dotOrientedAngle,
  dotProduct,
  dotProductVectorSteps,
  dotRightAnglePoints,
  dotSvgClientPoint,
  snapDotCoordinate,
  type DotDragSnapshot,
  type DotVector2,
} from "./DotProductDiagram";

// A deliberately small hook/event harness: no browser/DOM package is required.
// We invoke the actual component handlers against a stable SVG capture node.
const hooks = vi.hoisted(() => ({
  active: false,
  cursor: 0,
  cells: [] as any[],
  effects: [] as (() => void | (() => void))[],
}));
vi.mock("react", async importOriginal => {
  const actual = await importOriginal<typeof React>();
  return {
    ...actual,
    useState: (initial: any) => {
      if (!hooks.active) return actual.useState(initial);
      const index = hooks.cursor++;
      if (!(index in hooks.cells))
        hooks.cells[index] =
          typeof initial === "function" ? initial() : initial;
      return [
        hooks.cells[index],
        (update: any) => {
          hooks.cells[index] =
            typeof update === "function" ? update(hooks.cells[index]) : update;
        },
      ];
    },
    useRef: (initial: any) => {
      if (!hooks.active) return actual.useRef(initial);
      const index = hooks.cursor++;
      if (!(index in hooks.cells)) hooks.cells[index] = { current: initial };
      return hooks.cells[index];
    },
    useId: () => (hooks.active ? "drag-test" : actual.useId()),
    useMemo: (factory: any, deps: any) =>
      hooks.active ? factory() : actual.useMemo(factory, deps),
    useCallback: (callback: any, deps: any) =>
      hooks.active ? callback : actual.useCallback(callback, deps),
    useEffect: (effect: any, deps: any) => {
      if (hooks.active) hooks.effects.push(effect);
      else actual.useEffect(effect, deps);
    },
  };
});

afterEach(() => {
  hooks.active = false;
  hooks.cells = [];
  hooks.effects = [];
  vi.unstubAllGlobals();
});

function nodes(element: any): any[] {
  if (!element || typeof element !== "object") return [];
  return [
    element,
    ...React.Children.toArray(element.props?.children).flatMap(nodes),
  ];
}
function scene(lesson: any) {
  return lesson.props.children({ stage: 4, progress: 1, playing: false });
}
function find(element: any, testId: string) {
  return nodes(element).find(node => node.props?.["data-testid"] === testId)!;
}
function harness() {
  hooks.active = true;
  hooks.cells = [];
  hooks.effects = [];
  const captured = new Set<number>();
  const root = {
    getBoundingClientRect: () => ({ width: 280 }),
    getScreenCTM: () => ({ inverse: () => ({ scale: 2 }) }),
    createSVGPoint: () => ({
      x: 0,
      y: 0,
      matrixTransform(matrix: { scale: number }) {
        return { x: this.x * matrix.scale, y: this.y * matrix.scale };
      },
    }),
    setPointerCapture: vi.fn((id: number) => {
      captured.add(id);
    }),
    hasPointerCapture: (id: number) => captured.has(id),
    releasePointerCapture: vi.fn((id: number) => {
      captured.delete(id);
    }),
  };
  let lesson: any, view: any;
  const render = () => {
    hooks.cursor = 0;
    lesson = DotProductDiagram({ lang: "en", variant: "vec-angle" });
    view = scene(lesson);
    find(view, "dot-product-svg").props.ref.current = root;
    return lesson;
  };
  render();
  const event = (extras: Record<string, any> = {}) => ({
    pointerId: 1,
    isPrimary: true,
    pointerType: "mouse",
    button: 0,
    // a=(1,0) => (324,280) SVG units => (162,140) CSS px.
    clientX: 162,
    clientY: 140,
    currentTarget: { focus: vi.fn() },
    preventDefault: vi.fn(),
    ...extras,
  });
  return {
    root,
    render,
    event,
    get lesson() {
      return lesson;
    },
    get view() {
      return view;
    },
    handle: (vector: "a" | "b") => find(view, `dot-endpoint-${vector}`).props,
    svg: () => find(view, "dot-product-svg").props,
    button: (label: string) =>
      nodes(lesson.props.controls).find(
        node => node.props?.["aria-label"] === label
      )!.props,
    preset: (id: string) =>
      nodes(lesson.props.controls).find(
        node => node.key === id || node.key?.endsWith(`$${id}`)
      )!.props,
  };
}

function strict(latex: string) {
  expect(() =>
    katex.renderToString(latex, { throwOnError: true, strict: "error" })
  ).not.toThrow();
}

describe("custom dot-product exact calculations", () => {
  it("recomputes non-horizontal projection and rational quarter coordinates exactly", () => {
    const exact = dotExactValues([0.75, 1], [1.25, -0.5]);
    expect(exact.a).toBe(String.raw`(\frac{3}{4},1)`);
    expect(exact.b).toBe(String.raw`(\frac{5}{4},-\frac{1}{2})`);
    expect(exact.dot).toBe(String.raw`\frac{7}{16}`);
    expect(exact.lengthA).toBe(String.raw`\frac{5}{4}`);
    expect(exact.lengthB).toBe(String.raw`\frac{\sqrt{29}}{4}`);
    expect(exact.projection).toBe(String.raw`(\frac{21}{100},\frac{7}{25})`);
    expect(exact.cosine).toBe(String.raw`\frac{7\sqrt{29}}{145}`);
    expect(exact.angle).toContain(String.raw`\arccos`);
    expect(exact.angleSupplement).toContain(String.raw`\approx`);
    expect(exact.angle).not.toContain(String.raw`45^\circ`);
    const model = dotGeometry([0.75, 1], [1.25, -0.5]);
    expect(model.projection![0]).toBeCloseTo(0.21);
    expect(model.projection![1]).toBeCloseTo(0.28);
    expect(dotProduct(model.a, model.perpendicular!)).toBeCloseTo(0);
  });

  it("keeps arbitrary exact decimal helper input instead of silently snapping it", () => {
    expect(dotExactValues([0.1, 0.2], [0.3, 0.4]).dot).toBe(
      String.raw`\frac{11}{100}`
    );
  });

  it("handles signed, orthogonal, coincident and opposite non-horizontal pairs", () => {
    expect(dotExactValues([1, 1], [-1, 0]).dot).toBe("-1");
    expect(dotExactValues([1, 1], [-1, 0]).angle).toBe(String.raw`135^\circ`);
    const orthogonal = dotExactValues([3, 4], [4, -3]);
    expect(orthogonal.projection).toBe("(0,0)");
    expect(orthogonal.signedProjection).toBe("0");
    expect(orthogonal.angle).toBe(String.raw`90^\circ`);
    expect(dotGeometry([1.25, 1.75], [1.25, 1.75]).angle).toBe(0);
    expect(dotExactValues([1.25, 1.75], [1.25, 1.75]).angle).toBe(
      String.raw`0^\circ`
    );
    expect(dotGeometry([1.25, 1.75], [-1.25, -1.75]).angle).toBe(Math.PI);
    expect(dotExactValues([1.25, 1.75], [-1.25, -1.75]).angle).toBe(
      String.raw`180^\circ`
    );
  });

  it("guards zero direction, but keeps zero b projection and dot defined", () => {
    const zeroA = dotExactValues([0, 0], [0.75, -1.25]);
    expect(zeroA.dot).toBe("0");
    expect(zeroA.projection).toContain("undefined");
    expect(zeroA.signedProjection).toContain("undefined");
    expect(zeroA.cosine).toContain("undefined");
    expect(zeroA.angle).toContain("undefined");
    const zeroB = dotExactValues([0.75, -1.25], [0, 0]);
    expect(zeroB.dot).toBe("0");
    expect(zeroB.projection).toBe("(0,0)");
    expect(zeroB.signedProjection).toBe("0");
    expect(zeroB.angle).toContain("undefined");
    expect(zeroB.angleSupplement).toBe("");
  });

  it("renders five strict KaTeX formulas for all custom cases, variants and languages", () => {
    const examples: [DotVector2, DotVector2][] = [
      [
        [0.75, 1],
        [1.25, -0.5],
      ],
      [
        [1, 1],
        [-1, 0],
      ],
      [
        [3, 4],
        [4, -3],
      ],
      [
        [0, 0],
        [0.25, -1.5],
      ],
      [
        [2, -0.75],
        [0, 0],
      ],
      [
        [0, 0],
        [0, 0],
      ],
      [
        [1.25, 1.75],
        [1.25, 1.75],
      ],
      [
        [-4, -4],
        [4, 4],
      ],
    ];
    for (const [a, b] of examples) {
      for (const lang of ["en", "zh"] as const) {
        for (const variant of ["vec-dot", "vec-angle"]) {
          const steps = dotProductVectorSteps(a, b, lang, variant);
          expect(steps).toHaveLength(5);
          for (const step of steps) strict(step.latex!);
          const exact = dotExactValues(a, b);
          for (const value of [
            exact.a,
            exact.b,
            exact.dot,
            exact.lengthA,
            exact.lengthB,
            exact.projection,
            exact.signedProjection,
            exact.cosine,
            exact.angle + exact.angleSupplement,
          ])
            strict(value);
        }
      }
    }
  });
});

describe("oriented SVG construction", () => {
  it("takes the clockwise smaller arc from a non-horizontal a", () => {
    const oriented = dotOrientedAngle([0, 1], [1, 0])!;
    expect(oriented.startAngle).toBe(Math.PI / 2);
    expect(oriented.signedAngle).toBe(-Math.PI / 2);
    const arc = dotAngleArc(
      Math.abs(oriented.signedAngle),
      40,
      oriented.startAngle,
      -1
    );
    expect(arc).toContain("A 40 40 0 0 1 40 0");
  });

  it("crosses the negative x axis without drawing the reflex angle", () => {
    const ccw = dotOrientedAngle([-1, 0.25], [-1, -0.25])!;
    const clockwise = dotOrientedAngle([-1, -0.25], [-1, 0.25])!;
    expect(ccw.signedAngle).toBeGreaterThan(0);
    expect(ccw.signedAngle).toBeLessThan(Math.PI / 2);
    expect(clockwise.signedAngle).toBeCloseTo(-ccw.signedAngle);
    const arc = dotAngleArc(
      Math.abs(clockwise.signedAngle),
      40,
      clockwise.startAngle,
      -1
    );
    expect(arc).toContain("A 40 40 0 0 1");
    expect(arc).not.toMatch(/NaN|Infinity/);
    expect(dotOrientedAngle([0, 0], [1, 0])).toBeNull();
  });

  it("rotates the right angle into the a/perpendicular orthonormal basis", () => {
    for (const b of [
      [1, 0],
      [-1, 0],
    ] as DotVector2[]) {
      const model = dotGeometry([3, 4], b);
      const points = dotRightAnglePoints(model);
      expect(points).toHaveLength(3);
      const first: DotVector2 = [
        points[1][0] - points[0][0],
        points[1][1] - points[0][1],
      ];
      const second: DotVector2 = [
        points[2][0] - points[1][0],
        points[2][1] - points[1][1],
      ];
      expect(dotProduct(first, second)).toBeCloseTo(0);
      expect(dotProduct(first, model.a)).toBeCloseTo(0);
      expect(first[0]).not.toBe(0);
      expect(first[1]).not.toBe(0);
      expect(second[0]).not.toBe(0);
      expect(second[1]).not.toBe(0);
    }
    expect(dotRightAnglePoints(dotGeometry([1, 1], [1, 1]))).toEqual([]);
    expect(dotRightAnglePoints(dotGeometry([0, 0], [1, 1]))).toEqual([]);
    expect(dotRightAnglePoints(dotGeometry([1, 1], [0, 0]))).toEqual([]);
  });

  it("fits endpoints and projection throughout the symmetric fixed viewport", () => {
    const bound = (DOT_VIEWPORT.size / 2 - 22) / DOT_VIEWPORT.scale;
    for (const a of [
      [0.25, 1],
      [1, 1],
      [-4, 3],
      [4, 4],
    ] as DotVector2[]) {
      for (const b of [
        [4, 4],
        [-4, -4],
        [4, -4],
        [-4, 4],
      ] as DotVector2[]) {
        const model = dotGeometry(a, b);
        for (const value of [...a, ...b, ...model.projection!])
          expect(Math.abs(value)).toBeLessThan(bound);
        expect(Math.hypot(...model.projection!)).toBeLessThanOrEqual(
          Math.hypot(...b) + 1e-10
        );
      }
    }
  });
});

describe("drag coordinate helpers", () => {
  it("snaps to exact quarter coordinates with bounds and canonical zero", () => {
    expect(DOT_COORDINATE_STEP).toBe(0.25);
    expect(snapDotCoordinate(0.36)).toBe(0.25);
    expect(snapDotCoordinate(0.38)).toBe(0.5);
    expect(snapDotCoordinate(-100)).toBe(-4);
    expect(snapDotCoordinate(100)).toBe(4);
    expect(Object.is(snapDotCoordinate(-0.01), -0)).toBe(false);
    expect(() => snapDotCoordinate(NaN)).toThrow(RangeError);
    expect(dotKeyboardVector([3.75, -4], "ArrowRight")).toEqual([4, -4]);
    expect(dotKeyboardVector([0.25, 0.25], "ArrowUp", true)).toEqual([
      0.25, 1.25,
    ]);
    expect(dotKeyboardVector([0, 0], "Enter")).toBeNull();
  });

  it("freezes viewport/offset and preserves the endpoint at initial contact", () => {
    const snapshot: DotDragSnapshot = {
      pointerId: 2,
      vector: "b",
      input: [1, 1],
      inputs: { a: [1, 0], b: [1, 1] },
      viewport: { origin: [280, 280], scale: 44 },
      offset: [8, -6],
    };
    expect(dotDraggedVector(snapshot, [316, 242])).toEqual([1, 1]);
    expect(dotDraggedVector(snapshot, [338, 253])).toEqual([1.5, 0.75]);
    expect(dotDraggedVector(snapshot, [-1000, 1000])).toEqual([-4, -4]);
    expect(snapshot.input).toEqual([1, 1]);
  });

  it("uses the inverse CTM for CSS coordinates and rejects detached/singular SVG", () => {
    const inverse = vi.fn(() => ({ scale: 3 }));
    const svg = {
      getScreenCTM: () => ({ inverse }),
      createSVGPoint: () => ({
        x: 0,
        y: 0,
        matrixTransform(matrix: { scale: number }) {
          return {
            x: this.x * matrix.scale - 12,
            y: this.y * matrix.scale + 8,
          };
        },
      }),
    };
    expect(dotSvgClientPoint(svg as any, 100, 50)).toEqual([288, 158]);
    expect(inverse).toHaveBeenCalledOnce();
    expect(
      dotSvgClientPoint({ ...svg, getScreenCTM: () => null } as any, 1, 2)
    ).toBeNull();
    expect(
      dotSvgClientPoint(
        {
          ...svg,
          getScreenCTM: () => ({
            inverse: () => {
              throw new Error("Singular");
            },
          }),
        } as any,
        1,
        2
      )
    ).toBeNull();
  });

  it("maintains at least a 44 CSS-pixel diameter at mobile and desktop scales", () => {
    for (const width of [200, 280, 375, 560, 900]) {
      expect(
        (2 * dotEndpointHitRadius(width) * width) / DOT_VIEWPORT.size
      ).toBeGreaterThanOrEqual(44);
    }
  });
});

describe("actual component drag/keyboard handlers on a stable SVG", () => {
  it.each(["mouse", "touch", "pen"])(
    "drags a using %s without remounting or moving b",
    pointerType => {
      const h = harness();
      const key = h.lesson.props.interactionKey;
      h.handle("a").onPointerDown(
        h.event({ pointerType, clientX: 164, clientY: 142 })
      );
      expect(h.root.setPointerCapture).toHaveBeenCalledWith(1);
      h.render();
      expect(h.lesson.props.interactionActive).toBe(true);
      expect(h.lesson.props.interactionRevision).toBe(1);
      // Contact offset is (-4,-4): +44 SVG x and -44 SVG y means +1,+1.
      h.svg().onPointerMove(
        h.event({ pointerType, clientX: 186, clientY: 120 })
      );
      h.render();
      expect(h.svg()["data-a"]).toBe("[2,1]");
      expect(h.svg()["data-b"]).toBe("[1,1]");
      expect(h.lesson.props.interactionKey).toBe(key);
      expect(h.svg().ref.current).toBe(h.root);
      expect(h.lesson.props.steps[0].latex).toContain("(2,1)");
      expect(h.lesson.props.steps[4].latex).not.toContain(String.raw`45^\circ`);
      h.svg().onPointerUp(h.event());
      h.render();
      expect(h.lesson.props.interactionActive).toBe(false);
      expect(h.root.releasePointerCapture).toHaveBeenCalledWith(1);
      expect(h.svg()["data-a"]).toBe("[2,1]");
    }
  );

  it("drags b, rejects extra pointers and secondary mouse buttons", () => {
    const h = harness();
    h.handle("a").onPointerDown(h.event({ button: 2 }));
    h.handle("a").onPointerDown(h.event({ isPrimary: false }));
    expect(h.root.setPointerCapture).not.toHaveBeenCalled();
    h.handle("b").onPointerDown(h.event({ clientX: 162, clientY: 118 }));
    h.render();
    h.handle("a").onPointerDown(h.event({ pointerId: 2 }));
    h.svg().onPointerMove(
      h.event({ pointerId: 2, clientX: 100, clientY: 100 })
    );
    h.svg().onPointerUp(h.event({ pointerId: 2 }));
    h.render();
    expect(h.lesson.props.interactionActive).toBe(true);
    expect(h.root.setPointerCapture).toHaveBeenCalledTimes(1);
    h.svg().onPointerMove(h.event({ clientX: 96, clientY: 129 }));
    h.render();
    expect(h.svg()["data-a"]).toBe("[1,0]");
    expect(h.svg()["data-b"]).toBe("[-2,0.5]");
    h.svg().onPointerCancel(h.event());
    h.render();
    expect(h.lesson.props.interactionActive).toBe(false);
    h.svg().onPointerMove(h.event({ clientX: 100, clientY: 100 }));
    h.render();
    expect(h.svg()["data-b"]).toBe("[-2,0.5]");
  });

  it("cleans up on lost capture and allows a fresh drag even without a coordinate move", () => {
    const h = harness();
    h.handle("a").onPointerDown(h.event());
    h.render();
    h.svg().onLostPointerCapture(h.event());
    h.render();
    expect(h.lesson.props.interactionActive).toBe(false);
    h.handle("a").onPointerDown(h.event({ pointerId: 3 }));
    h.render();
    expect(h.lesson.props.interactionActive).toBe(true);
    expect(h.lesson.props.interactionRevision).toBe(2);
    expect(h.svg()["data-a"]).toBe("[1,0]");
  });

  it("cleans up on window blur and unmount without accepting later moves", () => {
    const windowEvents = new Map<string, () => void>();
    vi.stubGlobal("window", {
      addEventListener: (name: string, callback: () => void) =>
        windowEvents.set(name, callback),
      removeEventListener: (name: string) => windowEvents.delete(name),
    });
    vi.stubGlobal("document", {
      hidden: false,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    });
    const h = harness();
    const cleanups = hooks.effects
      .map(effect => effect())
      .filter(Boolean) as (() => void)[];
    h.handle("a").onPointerDown(h.event());
    h.render();
    windowEvents.get("blur")!();
    h.render();
    expect(h.lesson.props.interactionActive).toBe(false);
    h.handle("a").onPointerDown(h.event({ pointerId: 4 }));
    for (const cleanup of cleanups) cleanup();
    expect(h.root.releasePointerCapture).toHaveBeenCalledWith(4);
    expect(windowEvents.size).toBe(0);
  });

  it("moves keyboard handles by quarters or Shift units and revises at an unchanged boundary", () => {
    const h = harness();
    const key = h.lesson.props.interactionKey;
    const keyEvent = h.event({ key: "ArrowUp", shiftKey: false });
    h.handle("a").onKeyDown(keyEvent);
    h.render();
    expect(keyEvent.preventDefault).toHaveBeenCalledOnce();
    expect(h.svg()["data-a"]).toBe("[1,0.25]");
    h.handle("a").onKeyDown(h.event({ key: "ArrowRight", shiftKey: true }));
    h.render();
    expect(h.svg()["data-a"]).toBe("[2,0.25]");
    for (let i = 0; i < 3; i++) {
      h.handle("a").onKeyDown(h.event({ key: "ArrowRight", shiftKey: true }));
      h.render();
    }
    expect(h.svg()["data-a"]).toBe("[4,0.25]");
    expect(h.lesson.props.interactionRevision).toBe(5);
    expect(h.lesson.props.interactionActive).toBe(false);
    expect(h.lesson.props.interactionKey).toBe(key);
  });

  it("selects and drags either coincident endpoint without offsetting logical coordinates", () => {
    const h = harness();
    h.preset("parallel").onClick();
    h.render();
    expect(h.svg()["data-a"]).toBe("[1,0]");
    expect(h.svg()["data-b"]).toBe("[1,0]");
    h.button("Select endpoint A").onClick();
    h.render();
    const circles = nodes(h.view).filter(node => node.props?.["data-vector"]);
    expect(circles.at(-1).props["data-vector"]).toBe("a");
    expect(h.handle("a").cx).toBe(h.handle("b").cx);
    expect(h.handle("a").cy).toBe(h.handle("b").cy);
    h.handle("a").onPointerDown(h.event());
    h.render();
    h.svg().onPointerMove(h.event({ clientX: 162, clientY: 118 }));
    h.render();
    expect(h.svg()["data-a"]).toBe("[1,1]");
    expect(h.svg()["data-b"]).toBe("[1,0]");
    h.svg().onPointerUp(h.event());
    h.render();
    h.button("Select endpoint B").onClick();
    h.render();
    expect(
      nodes(h.view)
        .filter(node => node.props?.["data-vector"])
        .at(-1).props["data-vector"]
    ).toBe("b");
  });

  it("retains every preset after custom edits with a stable key only until preset selection", () => {
    const h = harness();
    const key = h.lesson.props.interactionKey;
    h.handle("a").onKeyDown(h.event({ key: "ArrowUp" }));
    h.render();
    expect(h.lesson.props.interactionKey).toBe(key);
    for (const preset of DOT_PRODUCT_PRESETS) {
      h.preset(preset.id).onClick();
      h.render();
      expect(h.svg()["data-a"]).toBe(JSON.stringify(preset.a));
      expect(h.svg()["data-b"]).toBe(JSON.stringify(preset.b));
      expect(h.lesson.props.interactionKey).not.toBe(key);
    }
  });
});

describe("accessible responsive live values SSR", () => {
  it("exposes independent named keyboard handles, stable coordinates and scrolling outside handles", () => {
    const html = renderToStaticMarkup(
      React.createElement(DotProductDiagram, {
        lang: "en",
        variant: "vec-angle",
      })
    );
    expect(html).toContain('data-testid="dot-product-svg"');
    expect(html).toContain('data-testid="dot-live-values"');
    expect(html).toContain('data-a="[1,0]"');
    expect(html).toContain('data-b="[1,1]"');
    expect(html).toContain('role="status" aria-live="polite"');
    for (const vector of ["a", "b"]) {
      const handle = html.match(
        new RegExp(`<button[^>]*data-testid="dot-endpoint-${vector}"[^>]*>`)
      )![0];
      expect(handle).toContain(`data-vector="${vector}"`);
      expect(handle).toContain('type="button"');
      expect(handle).toContain(
        `aria-label="Drag endpoint ${vector.toUpperCase()}`
      );
      expect(handle).toContain("touch-action:none");
    }
    expect((html.match(/touch-action:none/g) ?? []).length).toBe(2);
    expect(html).toContain("0.25 grid");
    expect(html).toContain("Shift+arrow for 1");
    expect(html).toContain("overlapping targets");
    expect(html).toContain(">O</text>");
    expect(html).toContain(">x</text>");
    expect(html).toContain(">y</text>");
    expect(html).not.toContain("katex-error");
    expect(html).not.toMatch(/NaN|Infinity/);
  });
});
