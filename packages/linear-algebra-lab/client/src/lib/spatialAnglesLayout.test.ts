import { readFileSync } from "node:fs";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import ts from "typescript";
import { afterEach, describe, expect, it, vi } from "vitest";
import SpatialAnglesPanel from "../components/SpatialAnglesPanel";

// SSR has no clicks. Override only the workspace's initial mode/draft to inspect
// the real JSX for line–plane, large point pools and incomplete coordinate edits.
const scenario = vi.hoisted(() => ({
  mode: "plane-plane" as "plane-plane" | "line-plane",
  invalid: false,
  pointCount: 4,
}));

vi.mock("react", async importOriginal => {
  const react = await importOriginal<typeof import("react")>();
  return {
    ...react,
    useState: (initial: unknown) => {
      if (initial === "plane-plane") return react.useState(scenario.mode);
      if (typeof initial !== "function") return react.useState(initial);
      return react.useState(() => {
        const value = initial();
        if (!value?.points || !value?.plane1) return value;
        if (scenario.invalid) value.points[0].coordinates[0] = "";
        while (value.points.length < scenario.pointCount) {
          const index = value.points.length;
          value.points.push({
            id: `layout-extra-${index}`,
            label: String.fromCharCode(65 + index),
            coordinates: [String(index), "0", "0"],
          });
        }
        return value;
      });
    },
  };
});

const source = readFileSync(
  new URL("../components/SpatialAnglesPanel.tsx", import.meta.url),
  "utf8"
);
const file = ts.createSourceFile(
  "SpatialAnglesPanel.tsx",
  source,
  ts.ScriptTarget.Latest,
  true,
  ts.ScriptKind.TSX
);

function elements(node: ts.Node, tag?: string): ts.Node[] {
  const found: ts.Node[] = [];
  const visit = (child: ts.Node) => {
    if (ts.isJsxElement(child) || ts.isJsxSelfClosingElement(child)) {
      const opening = ts.isJsxElement(child) ? child.openingElement : child;
      if (!tag || opening.tagName.getText(file) === tag) found.push(child);
    }
    ts.forEachChild(child, visit);
  };
  visit(node);
  return found;
}

function attribute(node: ts.Node, name: string): string | undefined {
  if (!ts.isJsxElement(node) && !ts.isJsxSelfClosingElement(node)) return;
  const opening = ts.isJsxElement(node) ? node.openingElement : node;
  const attr = opening.attributes.properties.find(
    property =>
      ts.isJsxAttribute(property) && property.name.getText(file) === name
  );
  if (attr && ts.isJsxAttribute(attr) && attr.initializer) {
    return ts.isStringLiteral(attr.initializer)
      ? attr.initializer.text
      : attr.initializer.getText(file);
  }
}

function byTestId(id: string): ts.JsxElement {
  const matches = elements(file).filter(
    node => attribute(node, "data-testid") === id
  );
  expect(matches).toHaveLength(1);
  expect(ts.isJsxElement(matches[0])).toBe(true);
  return matches[0] as ts.JsxElement;
}

const layout = byTestId("spatial-input-animation-layout");
const input = byTestId("spatial-input-column");
const animation = byTestId("spatial-animation-column");

function renderColumns() {
  const html = renderToStaticMarkup(createElement(SpatialAnglesPanel));
  const inputIndex = html.indexOf('data-testid="spatial-input-column"');
  const animationIndex = html.indexOf('data-testid="spatial-animation-column"');
  expect(inputIndex).toBeGreaterThan(-1);
  expect(animationIndex).toBeGreaterThan(inputIndex);
  return {
    html,
    input: html.slice(inputIndex, animationIndex),
    animation: html.slice(animationIndex),
  };
}

afterEach(() => {
  scenario.mode = "plane-plane";
  scenario.invalid = false;
  scenario.pointCount = 4;
});

describe("spatial input beside actual animated geometry", () => {
  it("uses normal-flow sibling columns, stacking on mobile and balancing desktop widths", () => {
    expect(layout.children.filter(ts.isJsxElement)).toEqual([input, animation]);
    expect(attribute(layout, "className")).toBe(
      "grid min-w-0 grid-cols-1 items-start gap-5 min-[1100px]:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)]"
    );
    for (const column of [input, animation]) {
      expect(attribute(column, "className")).toContain("min-w-0");
      expect(attribute(column, "className")).not.toMatch(
        /\b(?:absolute|fixed|sticky)\b/
      );
    }
  });

  it("keeps all known-point controls and both selector branches in the left column", () => {
    expect(input.getText(file)).toContain("draft.points.map");
    expect(input.getText(file)).toContain("onClick={addPoint}");
    expect(input.getText(file)).toContain(
      "onClick={() => removePoint(point.id)}"
    );
    expect(input.getText(file)).toContain('data-testid="normal-concept-demo"');
    expect(elements(input, "SelectedPointPlane")).toHaveLength(2);
    expect(input.getText(file)).toContain('"Line start point"');
    expect(input.getText(file)).toContain('"Line end point"');
    expect(elements(input, "Plot3DScene")).toHaveLength(0);
    expect(elements(input, "StepDisplay")).toHaveLength(0);
  });

  it("bounds only the desktop point table and retains min-width-safe native fields", () => {
    const table = elements(input, "div").find(node =>
      attribute(node, "className")?.includes("max-h-[26rem]")
    );
    expect(table).toBeDefined();
    expect(attribute(table!, "className")).toBe(
      "min-w-0 space-y-3 min-[1100px]:max-h-[26rem] min-[1100px]:overflow-y-auto min-[1100px]:pr-1"
    );
    expect(source).toContain('"min-h-11 w-full min-w-0');
    expect(input.getText(file)).toContain("grid-cols-[minmax(0,1fr)_44px]");
    expect(input.getText(file)).toContain("grid min-w-0 grid-cols-3");
  });

  it("mounts one real scene before one unchanged six-stage player in the right column", () => {
    expect(elements(file, "Plot3DScene")).toHaveLength(1);
    expect(elements(file, "StepDisplay")).toHaveLength(1);
    const [scene] = elements(animation, "Plot3DScene");
    const [player] = elements(animation, "StepDisplay");
    expect(scene.getStart(file)).toBeLessThan(player.getStart(file));
    expect(attribute(scene, "data")).toBe("{scene.data}");
    expect(attribute(scene, "boundsData")).toBe("{fullScene.data}");
    expect(attribute(scene, "uirevision")).toBe("plot3d-scene");
    expect(attribute(player, "steps")).toBe("{steps}");
    expect(attribute(player, "onStepChange")).toBe("{onStepChange}");
    expect(source).toContain("const onStepChange = useCallback(");
    expect(player.getEnd()).toBeLessThan(
      source.indexOf("{definitions.length > 0", animation.getStart(file))
    );
    expect(animation.getText(file)).toContain(
      "aria-hidden={!result || undefined}"
    );
    expect(animation.getText(file)).toContain(
      "inert={!result ? true : undefined}"
    );
    expect(animation.getText(file)).not.toMatch(
      /setInterval|setTimeout|\.latex\.replace/
    );
    expect(elements(layout, "PlaneNormalConcept")).toHaveLength(0);
    expect(elements(layout, "details")).toHaveLength(0);
  });

  it.each(["plane-plane", "line-plane"] as const)(
    "SSR places %s inputs beside actual chart, camera controls and playback controls",
    mode => {
      scenario.mode = mode;
      const columns = renderColumns();
      expect(columns.input).toContain('aria-label="A: x"');
      expect(columns.input).not.toContain('role="img"');
      if (mode === "line-plane") {
        expect(columns.input).toContain('aria-label="Line start point"');
        expect(columns.input).toContain('aria-label="Line end point"');
      }
      expect(columns.animation).toContain(
        'role="img" aria-label="空間夾角幾何"'
      );
      expect(columns.animation).toContain('aria-label="展開"');
      expect(columns.animation).toContain('aria-label="播放推導"');
      expect(columns.animation).toContain('aria-label="推導播放速度"');
      expect(
        columns.html.match(/data-testid="derivation-player"/g)
      ).toHaveLength(1);
      expect(columns.animation.indexOf('role="img"')).toBeLessThan(
        columns.animation.indexOf('data-testid="derivation-player"')
      );
      for (let step = 1; step <= 6; step++) {
        expect(columns.animation).toContain(`aria-label="前往步驟 ${step}"`);
      }
    }
  );

  it("keeps a 26-point pool in the left column without duplicating the graph/player", () => {
    scenario.mode = "line-plane";
    scenario.pointCount = 26;
    const columns = renderColumns();
    expect(columns.input.match(/aria-label="[A-Z]: x"/g)).toHaveLength(26);
    expect(columns.input).toContain('aria-label="Z: z"');
    expect(
      columns.html.match(/role="img" aria-label="空間夾角幾何"/g)
    ).toHaveLength(1);
    expect(columns.html.match(/data-testid="derivation-player"/g)).toHaveLength(
      1
    );
  });

  it("hides invalid geometry without unmounting the shared camera and suppresses stale playback", () => {
    scenario.mode = "line-plane";
    scenario.invalid = true;
    const columns = renderColumns();
    expect(columns.input).toContain('role="alert"');
    expect(columns.animation).toContain('aria-hidden="true" inert=""');
    expect(columns.animation).toContain('role="img" aria-label="空間夾角幾何"');
    expect(columns.animation).toContain("點與選擇有效後才顯示 3D 構造");
    expect(columns.animation).not.toContain('data-testid="derivation-player"');
  });
});
