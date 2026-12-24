import { afterEach, describe, expect, it, vi } from "vitest";
import * as React from "react";
import { createElement, type ReactElement, type ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import katex from "katex";
import CrossProductDiagram, {
  CROSS_PRODUCT_DRAG_PLANES,
  clientCrossProductPoint,
  createCrossProductModel,
  crossProductGeometry,
  crossProductSteps,
  dragCrossProductEndpoint,
  fitCrossProductViewport,
  inverseCrossProductPoint,
  keyboardCrossProductEndpoint,
  projectCrossProductPoint,
  snapCrossProductCoordinate,
  type CrossProductDragPlane,
  type CrossProductEndpoint,
  type CrossProductViewport,
  type Vector3,
} from "./CrossProductDiagram";

vi.mock("react", async importOriginal => ({
  ...(await importOriginal<typeof import("react")>()),
}));

const final = { stage: 4, progress: 1, playing: false };
const planes: CrossProductDragPlane[] = ["XY", "XZ", "YZ"];
const camera: CrossProductViewport = { origin: [197, 143], scale: 37.5 };

function finiteGeometry(
  model: ReturnType<typeof createCrossProductModel>,
  viewport?: CrossProductViewport
) {
  const g = crossProductGeometry(model, final, viewport);
  return [
    g.origin,
    g.aTip,
    g.bTip,
    g.normalTip,
    g.oppositeTip,
    g.translatedBStart,
    g.translatedBEnd,
    ...g.polygon,
    ...g.axes,
    ...g.curl,
  ]
    .flat()
    .every(Number.isFinite);
}

describe("cross-product selected-plane inverse and drag camera", () => {
  it.each(planes)("roundtrips the projected 2×2 basis on %s", plane => {
    for (const vector of [
      [1.25, -2.5, 0.75],
      [-4, 4, -3.25],
      [0, 0, 0],
    ] as Vector3[]) {
      const point = projectCrossProductPoint(vector, camera);
      const recovered = inverseCrossProductPoint(point, plane, vector, camera);
      recovered.forEach((coordinate, index) =>
        expect(coordinate).toBeCloseTo(vector[index], 12)
      );
      expect(dragCrossProductEndpoint(point, plane, vector, camera)).toEqual(
        vector
      );
    }
  });

  it.each(planes)(
    "edits only the two selected %s coordinates and freezes the third",
    plane => {
      const start: Vector3 = [1.25, -0.75, 2.5];
      const { axes, frozen } = CROSS_PRODUCT_DRAG_PLANES[plane];
      const moved = [...start];
      moved[axes[0]] = -2.5;
      moved[axes[1]] = 3.25;
      const result = dragCrossProductEndpoint(
        projectCrossProductPoint(moved as unknown as Vector3, camera),
        plane,
        start,
        camera
      );
      expect(result).toEqual(moved);
      expect(result[frozen]).toBe(start[frozen]);
      // A different hidden coordinate cannot be recovered from an unconstrained 2D point.
      const ambiguous = [...moved];
      ambiguous[frozen] += 1;
      expect(
        inverseCrossProductPoint(
          projectCrossProductPoint(ambiguous as unknown as Vector3, camera),
          plane,
          start,
          camera
        )[frozen]
      ).toBe(start[frozen]);
    }
  );

  it.each(planes)(
    "clamps/snaps %s coordinates but does not alter the frozen coordinate",
    plane => {
      const start: Vector3 = [0.75, -1.25, 2.25];
      const { axes, frozen } = CROSS_PRODUCT_DRAG_PLANES[plane];
      const target = [...start];
      target[axes[0]] = 8.12;
      target[axes[1]] = -9;
      const result = dragCrossProductEndpoint(
        projectCrossProductPoint(target as unknown as Vector3, camera),
        plane,
        start,
        camera
      );
      expect(result[axes[0]]).toBe(4);
      expect(result[axes[1]]).toBe(-4);
      expect(result[frozen]).toBe(start[frozen]);
    }
  );

  it("reuses the gesture camera despite a changed normal and spatial bounds", () => {
    const start = createCrossProductModel([1, 0, 0], [0, 1, 0]);
    const viewport = fitCrossProductViewport(start);
    const moved = createCrossProductModel([3.75, -3, 2], [0, 1, 0]);
    expect(fitCrossProductViewport(moved)).not.toEqual(viewport);
    const g = crossProductGeometry(moved, final, viewport);
    expect(g.viewport).toBe(viewport);
    expect(g.origin).toBe(viewport.origin);
    expect(g.aTip).toEqual(projectCrossProductPoint(moved.a, viewport));
    expect(g.bTip).toEqual(projectCrossProductPoint(start.b, viewport));
    expect(finiteGeometry(moved, viewport)).toBe(true);
    expect(dragCrossProductEndpoint(g.aTip, "XY", moved.a, viewport)).toEqual(
      moved.a
    );
  });

  it("holds a nonzero grab offset in SVG user coordinates", () => {
    const vector: Vector3 = [1, 0, 0];
    const target: Vector3 = [2.25, -0.5, 0];
    const tip = projectCrossProductPoint(vector, camera);
    const pointerDown = [tip[0] + 9, tip[1] - 7];
    const offset = [pointerDown[0] - tip[0], pointerDown[1] - tip[1]];
    const targetTip = projectCrossProductPoint(target, camera);
    const pointerMove = [targetTip[0] + offset[0], targetTip[1] + offset[1]];
    expect(
      dragCrossProductEndpoint(
        [pointerMove[0] - offset[0], pointerMove[1] - offset[1]],
        "XY",
        vector,
        camera
      )
    ).toEqual(target);
  });

  it("converts client coordinates through inverse screen CTM instead of bounding-box guesses", () => {
    const inverse = { name: "inverse" };
    const svg = {
      getScreenCTM: () => ({ inverse: () => inverse }),
      createSVGPoint: () => ({
        x: 0,
        y: 0,
        matrixTransform(matrix: unknown) {
          expect(matrix).toBe(inverse);
          return { x: (this.x - 100) / 0.5, y: (this.y - 20) / 0.5 };
        },
      }),
    } as unknown as SVGSVGElement;
    expect(clientCrossProductPoint(svg, 140, 80)).toEqual([80, 120]);
    expect(
      clientCrossProductPoint(
        { getScreenCTM: () => null } as unknown as SVGSVGElement,
        0,
        0
      )
    ).toBeNull();
    expect(
      clientCrossProductPoint(
        {
          getScreenCTM: () => ({
            inverse: () => {
              throw Error("singular");
            },
          }),
          createSVGPoint: () => ({}),
        } as unknown as SVGSVGElement,
        0,
        0
      )
    ).toBeNull();
  });

  it("rejects invalid inverse cameras and nonfinite coordinates", () => {
    expect(() =>
      inverseCrossProductPoint([NaN, 0], "XY", [0, 0, 0], camera)
    ).toThrow(RangeError);
    expect(() =>
      inverseCrossProductPoint([0, 0], "XY", [0, 0, 0], { ...camera, scale: 0 })
    ).toThrow(RangeError);
    expect(() => snapCrossProductCoordinate(Infinity)).toThrow(RangeError);
    expect(snapCrossProductCoordinate(0.13)).toBe(0.25);
    expect(snapCrossProductCoordinate(-0.01)).toBe(0);
    expect(Object.is(snapCrossProductCoordinate(-0.01), -0)).toBe(false);
  });
});

describe("cross-product quarter-grid exact model and keyboard", () => {
  it.each([
    {
      a: [0.25, 0, 0],
      b: [0, 0.25, 0],
      normal: [0, 0, 0.0625],
      latex: String.raw`\frac{1}{16}`,
      text: "1/16",
    },
    {
      a: [0.25, 0, 0.25],
      b: [0, 0.25, 0],
      normal: [-0.0625, 0, 0.0625],
      latex: String.raw`\frac{\sqrt{2}}{16}`,
      text: "√2/16",
    },
    {
      a: [0.75, 0, 0.75],
      b: [0, 0.5, 0],
      normal: [-0.375, 0, 0.375],
      latex: String.raw`\frac{3\sqrt{2}}{8}`,
      text: "3√2/8",
    },
    {
      a: [1, 0, 1],
      b: [0, 1, -1],
      normal: [-1, 1, 1],
      latex: String.raw`\sqrt{3}`,
      text: "√3",
    },
    {
      a: [4, 4, 4],
      b: [4, -4, 4],
      normal: [32, 0, -32],
      latex: String.raw`32\sqrt{2}`,
      text: "32√2",
    },
  ])(
    "reduces rational area $text and keeps the numeric normal exact",
    ({ a, b, normal, latex, text }) => {
      const model = createCrossProductModel(
        a as unknown as Vector3,
        b as unknown as Vector3
      );
      expect(model.normal).toEqual(normal);
      expect(model.areaLatex).toBe(latex);
      expect(model.areaText).toBe(text);
      expect(model.dotA).toBe(0);
      expect(model.dotB).toBe(0);
      expect(finiteGeometry(model)).toBe(true);
      for (const lang of ["zh", "en"] as const) {
        const steps = crossProductSteps(model, lang);
        expect(steps).toHaveLength(5);
        for (const step of steps)
          expect(() =>
            katex.renderToString(step.latex!, { throwOnError: true })
          ).not.toThrow();
        expect(steps[4].latex).toContain(`=S&=${latex}`);
      }
    }
  );

  it("renders fractions throughout all five derivation steps without decimal parsing", () => {
    const model = createCrossProductModel(
      [1.25, -0.75, 2.25],
      [-0.5, 1.75, 0.25]
    );
    const steps = crossProductSteps(model, "en");
    expect(steps[0].latex).toContain(String.raw`\frac{5}{4}`);
    expect(steps[2].latex).toContain(String.raw`-\frac{3}{4}`);
    expect(steps.map(step => step.latex).join(" ")).not.toMatch(/\d\.\d/);
    expect(model.dotA).toBe(0);
    expect(model.dotB).toBe(0);
  });

  it("swaps the actual edited vectors and negates n with unchanged exact area", () => {
    const original = createCrossProductModel(
      [1.25, -2.5, 0.75],
      [-0.5, 1, 2.25]
    );
    const reversed = createCrossProductModel(original.b, original.a);
    expect(reversed.a).toEqual(original.b);
    expect(reversed.b).toEqual(original.a);
    expect(reversed.normal).toEqual(original.swappedNormal);
    expect(reversed.areaLatex).toBe(original.areaLatex);
    expect(reversed.squaredArea).toBe(original.squaredArea);
    expect(reversed.dotA).toBe(0);
    expect(reversed.dotB).toBe(0);
  });

  it.each([
    [
      [0.25, 0.5, -0.75],
      [-0.5, -1, 1.5],
    ],
    [
      [0, 0, 0],
      [0.25, 0.5, -0.75],
    ],
    [
      [0, 0, 0],
      [0, 0, 0],
    ],
  ] as [Vector3, Vector3][])(
    "allows quarter-grid parallel/zero %j × %j without a normal direction",
    (a, b) => {
      const model = createCrossProductModel(a, b);
      expect(model.normal).toEqual([0, 0, 0]);
      expect(model.hasNormal).toBe(false);
      expect(model.areaLatex).toBe("0");
      expect(crossProductGeometry(model, final).curl).toEqual([]);
      expect(crossProductSteps(model, "en")[3].description).toContain(
        "cannot define a normal direction"
      );
      expect(finiteGeometry(model)).toBe(true);
    }
  );

  it.each(planes)(
    "uses arrow/Shift steps on %s while preserving the remaining coordinate",
    plane => {
      const start: Vector3 = [0.25, -0.75, 1.5];
      const { axes, frozen } = CROSS_PRODUCT_DRAG_PLANES[plane];
      const right = keyboardCrossProductEndpoint(start, plane, "ArrowRight")!;
      expect(right[axes[0]]).toBe(start[axes[0]] + 0.25);
      expect(right[axes[1]]).toBe(start[axes[1]]);
      expect(right[frozen]).toBe(start[frozen]);
      const up = keyboardCrossProductEndpoint(start, plane, "ArrowUp", true)!;
      expect(up[axes[1]]).toBe(start[axes[1]] + 1);
      expect(up[frozen]).toBe(start[frozen]);
      expect(
        keyboardCrossProductEndpoint(start, plane, "ArrowLeft")![axes[0]]
      ).toBe(start[axes[0]] - 0.25);
      expect(
        keyboardCrossProductEndpoint(start, plane, "ArrowDown", true)![axes[1]]
      ).toBe(start[axes[1]] - 1);
      expect(
        keyboardCrossProductEndpoint([4, 4, 4], plane, "ArrowRight", true)
      ).toEqual([4, 4, 4]);
      expect(keyboardCrossProductEndpoint(start, plane, "Tab")).toBeNull();
    }
  );
});

describe("cross-product accessible endpoint SSR", () => {
  it.each(["zh", "en"] as const)(
    "renders both labelled keyboard handles and live HTML coordinates in %s",
    lang => {
      const html = renderToStaticMarkup(
        createElement(CrossProductDiagram, { lang })
      );
      expect(html).toContain('data-testid="cross-product-svg"');
      for (const endpoint of ["a", "b"]) {
        expect(html).toContain(`data-testid="cross-endpoint-${endpoint}"`);
        expect(html).toContain(
          `aria-label="${lang === "en" ? `Drag ${endpoint} endpoint` : `拖曳 ${endpoint} 端點`}`
        );
      }
      expect(html.match(/touch-action:none/g)).toHaveLength(2);
      expect(html).toContain('data-testid="cross-live-values" role="status"');
      expect(html.indexOf('data-testid="cross-live-values"')).toBeGreaterThan(
        html.indexOf("<svg")
      );
      expect(html).toContain('step="0.25"');
      expect(html).toContain(
        lang === "en"
          ? "Drag a endpoint in XY at z = 0"
          : "在 XY 平面移動，固定 z = 0"
      );
      expect(html).toContain(
        lang === "en"
          ? "Projected lengths and angles are not true 3D measurements"
          : "投影長度與角度不是三維真實量測"
      );
      expect(html).toContain(lang === "en" ? "Select a" : "選 a");
      expect(html).toContain(lang === "en" ? "Select b" : "選 b");
      expect(html).toContain("Shift");
      expect(html).not.toMatch(/(?:NaN|Infinity)/);
      if (lang === "en") expect(html).not.toMatch(/[\u3400-\u9fff]/);
    }
  );
});

// Node-only hook harness: exercise the component's actual React event callbacks,
// without installing a DOM/browser emulator or replacing the production component.
type TestElement = ReactElement<Record<string, any>>;
function elements(node: ReactNode): TestElement[] {
  if (Array.isArray(node)) return node.flatMap(elements);
  if (!React.isValidElement(node)) return [];
  const element = node as TestElement;
  return [element, ...elements(element.props.children)];
}
function elementText(node: ReactNode): string {
  if (Array.isArray(node)) return node.map(elementText).join("");
  if (React.isValidElement(node))
    return elementText((node as TestElement).props.children);
  return typeof node === "string" || typeof node === "number"
    ? String(node)
    : "";
}
function componentHarness() {
  const slots: unknown[] = [];
  let cursor = 0;
  let effects: Array<() => void | (() => void)> = [];
  const cleanups: Array<() => void> = [];
  vi.spyOn(React, "useState").mockImplementation(((initial: unknown) => {
    const index = cursor++;
    if (!(index in slots))
      slots[index] = typeof initial === "function" ? initial() : initial;
    return [
      slots[index],
      (next: unknown) => {
        slots[index] = typeof next === "function" ? next(slots[index]) : next;
      },
    ];
  }) as typeof React.useState);
  vi.spyOn(React, "useRef").mockImplementation(((initial: unknown) => {
    const index = cursor++;
    if (!(index in slots)) slots[index] = { current: initial };
    return slots[index];
  }) as typeof React.useRef);
  vi.spyOn(React, "useId").mockReturnValue("cross-test");
  vi.spyOn(React, "useCallback").mockImplementation(callback => callback);
  vi.spyOn(React, "useEffect").mockImplementation(effect => {
    effects.push(effect);
  });
  const listeners = new Map<string, () => void>();
  vi.stubGlobal("window", {
    addEventListener: (type: string, callback: () => void) =>
      listeners.set(type, callback),
    removeEventListener: (type: string) => listeners.delete(type),
  });
  let captured: number | null = null;
  const svg = {
    setPointerCapture: vi.fn((id: number) => {
      captured = id;
    }),
    releasePointerCapture: vi.fn(() => {
      captured = null;
    }),
    hasPointerCapture: (id: number) => captured === id,
    getScreenCTM: () => ({ a: 0.5, b: 0, c: 0, d: 0.5, inverse: () => ({}) }),
    createSVGPoint: () => ({
      x: 0,
      y: 0,
      matrixTransform() {
        return { x: this.x, y: this.y };
      },
    }),
  };
  let lesson: TestElement;
  let scene: TestElement;
  const render = (frame = final) => {
    cursor = 0;
    effects = [];
    lesson = CrossProductDiagram({ lang: "en" }) as TestElement;
    scene = lesson.props.children(frame);
    const root = elements(scene).find(
      element => element.props["data-testid"] === "cross-product-svg"
    )!;
    root.props.ref.current = svg;
    return scene;
  };
  render();
  for (const effect of effects) {
    const cleanup = effect();
    if (cleanup) cleanups.push(cleanup);
  }
  render();
  const byId = (testId: string) =>
    elements(scene).find(element => element.props["data-testid"] === testId)!;
  const control = (label: string) =>
    elements(lesson.props.controls).find(
      element =>
        element.props["aria-label"] === label ||
        elementText(element.props.children) === label
    )!;
  const handle = (endpoint: CrossProductEndpoint) =>
    byId(`cross-endpoint-${endpoint}`);
  const vector = (endpoint: CrossProductEndpoint): Vector3 =>
    handle(endpoint)
      .props["aria-label"].match(/\(([^)]+)\)/)[1]
      .split(", ")
      .map(Number);
  const tip = (endpoint: CrossProductEndpoint): readonly [number, number] => {
    const target = elements(scene).find(
      element =>
        element.type === "foreignObject" &&
        element.props.children.props["data-testid"] ===
          `cross-endpoint-${endpoint}`
    )!;
    return [
      target.props.x + target.props.width / 2,
      target.props.y + target.props.height / 2,
    ];
  };
  const pointer = (
    point: readonly [number, number],
    extra: Record<string, unknown> = {}
  ) => ({
    pointerId: 7,
    isPrimary: true,
    button: 0,
    clientX: point[0],
    clientY: point[1],
    preventDefault: vi.fn(),
    currentTarget: { focus: vi.fn() },
    ...extra,
  });
  return {
    render,
    byId,
    control,
    handle,
    vector,
    tip,
    pointer,
    svg,
    get lesson() {
      return lesson;
    },
    blur: () => listeners.get("blur")?.(),
    cleanup: () => cleanups.forEach(cleanup => cleanup()),
  };
}

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe("cross-product actual endpoint event handlers", () => {
  it.each([0, 0.5, 1])(
    "keeps real handles at the editable endpoints during stage-zero progress %s",
    progress => {
      const h = componentHarness();
      const expected = h.tip("a");
      h.render({ stage: 0, progress, playing: true });
      expect(h.tip("a")).toEqual(expected);
      h.handle("a").props.onPointerDown(h.pointer(expected));
      h.render();
      expect(h.lesson.props.interactionActive).toBe(true);
      expect(h.tip("a")).toEqual(expected);
      expect(h.vector("a")).toEqual([1, 0, 0]);
      h.cleanup();
    }
  );

  it.each(["mouse", "touch", "pen"])(
    "drags a with %s, captures the root SVG, and updates model/formulas live",
    pointerType => {
      const h = componentHarness();
      const startKey = h.lesson.props.interactionKey;
      const viewport = fitCrossProductViewport(
        createCrossProductModel([1, 0, 0], [0, 1, 0])
      );
      const target: Vector3 = [1.75, -0.5, 0];
      const tip = h.tip("a");
      h.handle("a").props.onPointerDown(
        h.pointer([tip[0] + 6, tip[1] - 4], { pointerType })
      );
      h.render();
      expect(h.svg.setPointerCapture).toHaveBeenCalledWith(7);
      expect(h.lesson.props.interactionActive).toBe(true);
      expect(h.lesson.props.interactionRevision).toBe(1);
      const targetTip = projectCrossProductPoint(target, viewport);
      h.byId("cross-product-svg").props.onPointerMove(
        h.pointer([targetTip[0] + 6, targetTip[1] - 4], { pointerType })
      );
      h.render();
      expect(h.vector("a")).toEqual(target);
      expect(h.vector("b")).toEqual([0, 1, 0]);
      expect(h.tip("a")[0]).toBeCloseTo(targetTip[0]);
      expect(h.tip("a")[1]).toBeCloseTo(targetTip[1]);
      expect(h.lesson.props.interactionKey).toBe(startKey);
      expect(h.lesson.props.steps[4].latex).toContain(String.raw`\frac{7}{4}`);
      expect(elementText(h.byId("cross-live-values"))).toContain(
        "(0, 0, 1.75)"
      );
      h.byId("cross-product-svg").props.onPointerUp(
        h.pointer([targetTip[0] + 6, targetTip[1] - 4])
      );
      h.render();
      expect(h.lesson.props.interactionActive).toBe(false);
      expect(h.svg.releasePointerCapture).toHaveBeenCalledWith(7);
      h.cleanup();
    }
  );

  it.each(planes)("drags b in %s with the third coordinate frozen", plane => {
    const h = componentHarness();
    h.control("Cross-product demo preset").props.onChange({
      target: { value: "tilted" },
    });
    h.render();
    h.control("Drag plane").props.onChange({ target: { value: plane } });
    h.render();
    const before = h.vector("b");
    const viewport = fitCrossProductViewport(
      createCrossProductModel(h.vector("a"), before)
    );
    const target = [...before];
    const { axes, frozen } = CROSS_PRODUCT_DRAG_PLANES[plane];
    target[axes[0]] = -1.5;
    target[axes[1]] = 2.25;
    h.handle("b").props.onPointerDown(h.pointer(h.tip("b")));
    h.render();
    h.byId("cross-product-svg").props.onPointerMove(
      h.pointer(
        projectCrossProductPoint(target as unknown as Vector3, viewport)
      )
    );
    h.render();
    expect(h.vector("b")).toEqual(target);
    expect(h.vector("b")[frozen]).toBe(before[frozen]);
    h.cleanup();
  });

  it.each(["onPointerCancel", "onLostPointerCapture", "blur"])(
    "terminates %s safely, keeps the last values, and ignores late motion",
    ending => {
      const h = componentHarness();
      h.handle("a").props.onPointerDown(h.pointer(h.tip("a")));
      h.render();
      const viewport = fitCrossProductViewport(
        createCrossProductModel([1, 0, 0], [0, 1, 0])
      );
      const moved: Vector3 = [1.5, -0.25, 0];
      h.byId("cross-product-svg").props.onPointerMove(
        h.pointer(projectCrossProductPoint(moved, viewport))
      );
      h.render();
      if (ending === "blur") h.blur();
      else h.byId("cross-product-svg").props[ending](h.pointer(h.tip("a")));
      h.render();
      expect(h.lesson.props.interactionActive).toBe(false);
      h.byId("cross-product-svg").props.onPointerMove(h.pointer([450, 250]));
      h.render();
      expect(h.vector("a")).toEqual(moved);
      expect(h.svg.releasePointerCapture).toHaveBeenCalledWith(7);
      h.cleanup();
    }
  );

  it("ignores secondary buttons/pointers and unrelated pointer IDs", () => {
    const h = componentHarness();
    h.handle("a").props.onPointerDown(h.pointer(h.tip("a"), { button: 2 }));
    h.handle("a").props.onPointerDown(
      h.pointer(h.tip("a"), { isPrimary: false })
    );
    expect(h.svg.setPointerCapture).not.toHaveBeenCalled();
    h.handle("a").props.onPointerDown(h.pointer(h.tip("a")));
    h.render();
    h.handle("b").props.onPointerDown(h.pointer(h.tip("b"), { pointerId: 8 }));
    h.byId("cross-product-svg").props.onPointerMove(
      h.pointer([450, 200], { pointerId: 8 })
    );
    h.byId("cross-product-svg").props.onPointerCancel(
      h.pointer([450, 200], { pointerId: 8 })
    );
    h.render();
    expect(h.lesson.props.interactionActive).toBe(true);
    expect(h.vector("a")).toEqual([1, 0, 0]);
    expect(h.svg.setPointerCapture).toHaveBeenCalledTimes(1);
    h.cleanup();
  });

  it("interrupts animation on pointer start even with no motion and snaps all geometry final", () => {
    const h = componentHarness();
    h.render({ stage: 0, progress: 0.25, playing: true });
    const animatedTip = h.tip("a");
    h.handle("a").props.onPointerDown(h.pointer(animatedTip));
    h.render({ stage: 0, progress: 0.25, playing: true });
    const viewport = fitCrossProductViewport(
      createCrossProductModel([1, 0, 0], [0, 1, 0])
    );
    expect(h.tip("a")).toEqual(projectCrossProductPoint([1, 0, 0], viewport));
    expect(h.lesson.props.interactionRevision).toBe(1);
    expect(h.lesson.props.interactionActive).toBe(true);
    h.byId("cross-product-svg").props.onPointerMove(h.pointer(animatedTip));
    h.render();
    expect(h.vector("a")).toEqual([1, 0, 0]);
    h.cleanup();
  });

  it("swaps edited vector identities, then dragging a edits the shown a rather than the old label", () => {
    const h = componentHarness();
    h.control("a x coordinate").props.onChange({
      target: { value: "1.25", valueAsNumber: 1.25 },
    });
    h.render();
    const before = createCrossProductModel(h.vector("a"), h.vector("b"));
    h.control("Swap a, b").props.onClick();
    h.render();
    expect(h.vector("a")).toEqual(before.b);
    expect(h.vector("b")).toEqual(before.a);
    const swapped = createCrossProductModel(h.vector("a"), h.vector("b"));
    expect(swapped.normal).toEqual(before.swappedNormal);
    expect(swapped.areaLatex).toBe(before.areaLatex);
    const viewport = fitCrossProductViewport(swapped);
    const target: Vector3 = [0.5, 1.5, 0];
    h.handle("a").props.onPointerDown(h.pointer(h.tip("a")));
    h.render();
    h.byId("cross-product-svg").props.onPointerMove(
      h.pointer(projectCrossProductPoint(target, viewport))
    );
    h.render();
    expect(h.vector("a")).toEqual(target);
    expect(h.vector("b")).toEqual(before.a);
    h.cleanup();
  });

  it("keeps vectors on plane changes, resolves coincident endpoints by selection, and resets active drags", () => {
    const h = componentHarness();
    h.control("a x coordinate").props.onChange({
      target: { value: "0", valueAsNumber: 0 },
    });
    h.render();
    h.control("a y coordinate").props.onChange({
      target: { value: "1", valueAsNumber: 1 },
    });
    h.render();
    expect(h.tip("a")).toEqual(h.tip("b"));
    h.control("Select b").props.onClick();
    h.render();
    expect(
      elements(h.byId("cross-product-svg"))
        .filter(element => element.type === "foreignObject")
        .at(-1)!.props.children.props["data-testid"]
    ).toBe("cross-endpoint-b");
    const before = h.vector("a");
    h.control("Drag plane").props.onChange({ target: { value: "XZ" } });
    h.render();
    expect(h.vector("a")).toEqual(before);
    h.handle("b").props.onPointerDown(h.pointer(h.tip("b")));
    h.render();
    const oldKey = h.lesson.props.interactionKey;
    h.control("Reset vectors").props.onClick();
    h.render();
    expect(h.vector("a")).toEqual([1, 0, 0]);
    expect(h.vector("b")).toEqual([0, 1, 0]);
    expect(h.lesson.props.interactionActive).toBe(false);
    expect(h.lesson.props.interactionKey).not.toBe(oldKey);
    h.cleanup();
  });

  it("keyboard/input no-motion edits bump revision and clamp quarter coordinates without remounting", () => {
    const h = componentHarness();
    const key = h.lesson.props.interactionKey;
    h.control("a x coordinate").props.onChange({
      target: { value: "4", valueAsNumber: 4 },
    });
    h.render();
    const revision = h.lesson.props.interactionRevision;
    h.handle("a").props.onKeyDown({
      key: "ArrowRight",
      shiftKey: true,
      preventDefault: vi.fn(),
    });
    h.render();
    expect(h.vector("a")[0]).toBe(4);
    expect(h.lesson.props.interactionRevision).toBe(revision + 1);
    h.control("a x coordinate").props.onChange({
      target: { value: "", valueAsNumber: NaN },
    });
    h.render();
    expect(h.lesson.props.interactionRevision).toBe(revision + 2);
    expect(h.lesson.props.interactionKey).toBe(key);
    expect(h.lesson.props.interactionActive).toBe(false);
    const target = elements(h.byId("cross-product-svg")).find(
      element => element.type === "foreignObject"
    )!;
    expect(target.props.width * 0.5).toBeGreaterThanOrEqual(44);
    expect(target.props.height * 0.5).toBeGreaterThanOrEqual(44);
    h.cleanup();
  });
});

describe("cross-product gesture edge cases", () => {
  it("does not start or edit when pointer capture fails", () => {
    const h = componentHarness();
    h.svg.setPointerCapture.mockImplementationOnce(() => {
      throw Error("capture failed");
    });
    h.handle("a").props.onPointerDown(h.pointer(h.tip("a")));
    h.render();
    expect(h.lesson.props.interactionActive).toBe(false);
    expect(h.lesson.props.interactionRevision).toBe(0);
    h.byId("cross-product-svg").props.onPointerMove(h.pointer([450, 200]));
    h.render();
    expect(h.vector("a")).toEqual([1, 0, 0]);
    h.cleanup();
  });

  it("Escape ends a gesture and preset replacement discards the old gesture/camera", () => {
    const h = componentHarness();
    h.handle("b").props.onPointerDown(h.pointer(h.tip("b")));
    h.render();
    h.handle("b").props.onKeyDown({ key: "Escape" });
    h.render();
    expect(h.lesson.props.interactionActive).toBe(false);
    h.handle("a").props.onPointerDown(h.pointer(h.tip("a")));
    h.render();
    const key = h.lesson.props.interactionKey;
    h.control("Cross-product demo preset").props.onChange({
      target: { value: "zero" },
    });
    h.render();
    expect(h.lesson.props.interactionActive).toBe(false);
    expect(h.lesson.props.interactionKey).not.toBe(key);
    expect(h.vector("a")).toEqual([0, 0, 0]);
    expect(elementText(h.byId("cross-live-values"))).toContain(
      "Normal direction undefined"
    );
    h.byId("cross-product-svg").props.onPointerMove(h.pointer([450, 200]));
    h.render();
    expect(h.vector("a")).toEqual([0, 0, 0]);
    h.cleanup();
  });

  it("keeps fractional/near-parallel/extreme geometry finite at all five stages", () => {
    for (const [a, b] of [
      [
        [0.25, 0, 0],
        [0, 0.25, 0],
      ],
      [
        [4, 4, 4],
        [4, 4, 3.75],
      ],
      [
        [4, -4, 3.75],
        [-3.75, 4, 4],
      ],
      [
        [0, 0, 0],
        [0.25, 0.5, 0.75],
      ],
    ] as [Vector3, Vector3][]) {
      const model = createCrossProductModel(a, b);
      for (let stage = 0; stage < 5; stage++) {
        for (const progress of [0, 0.25, 0.75, 1]) {
          const g = crossProductGeometry(model, {
            stage,
            progress,
            playing: false,
          });
          expect(
            [
              g.origin,
              g.aTip,
              g.bTip,
              g.normalTip,
              g.oppositeTip,
              ...g.polygon,
              ...g.axes,
              ...g.curl,
            ]
              .flat()
              .every(Number.isFinite)
          ).toBe(true);
        }
      }
      expect(model.dotA).toBe(0);
      expect(model.dotB).toBe(0);
    }
  });
});
