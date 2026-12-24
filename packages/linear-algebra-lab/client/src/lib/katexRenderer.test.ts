import { describe, expect, it } from "vitest";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import KatexRenderer from "@/components/KatexRenderer";
import {
  buildKnowledgeLesson,
  spatialKnowledgeItems,
} from "./Phase20knowledge";
import {
  computePointSpatialAngle,
  pointSpatialSteps,
} from "./pointSpatialAngles";

const render = (latex: string) =>
  renderToStaticMarkup(
    createElement(KatexRenderer, { latex, displayMode: true })
  );
function expectMath(latex: string) {
  const html = render(latex);
  expect(html, latex).toContain('class="katex-display"');
  expect(html, latex).not.toContain("katex-error");
  const withoutAnnotation = html.replace(
    /<annotation[\s\S]*?<\/annotation>/g,
    ""
  );
  expect(withoutAnnotation).not.toContain("\\begin");
  expect(withoutAnnotation).not.toContain("\\mathbf");
}

describe("KaTeX delimiter classification", () => {
  it("renders the screenshot's Gram cases step as math, not raw source", () => {
    const item = spatialKnowledgeItems.find(
      item => item.id === "vec-line-plane-angle"
    )!;
    for (const lang of ["zh", "en"] as const) {
      const step = buildKnowledgeLesson(item, lang).exampleSteps[2];
      expect(step.latex).toContain(String.raw`\mathbf a\\(\mathbf a`);
      expectMath(step.latex!);
    }
  });
  it.each([
    String.raw`\begin{cases}(a\cdot a)\alpha=0\\(b\cdot b)\beta=4\end{cases}`,
    String.raw`\begin{pmatrix}(1)\\(2)\end{pmatrix}`,
    String.raw`\begin{pmatrix}1\\[2pt]2\end{pmatrix}`,
    String.raw`\begin{aligned}x&=1\\(y+1)&=2\end{aligned}`,
  ])(
    "does not mistake row breaks for inline/display delimiters: %s",
    expectMath
  );
  it("continues rendering actual inline/display delimiters in mixed text", () => {
    const html = render(
      String.raw`Angle \(\theta=\pi/4\), projection \[q=(0,2,0)\].`
    );
    expect(html).toContain("Angle ");
    expect(html).toContain(", projection ");
    expect((html.match(/class="katex"/g) ?? []).length).toBe(2);
    expect(html).not.toContain("katex-error");
  });
  it("escapes plain text surrounding mixed math", () => {
    const html = render(String.raw`<script>alert(1)</script> \(x=1\)`);
    expect(html).toContain("&lt;script&gt;");
    expect(html).not.toContain("<script>");
  });
  it.each(["en", "zh"] as const)(
    "renders every line/plane knowledge example formula in %s",
    lang => {
      for (const item of spatialKnowledgeItems)
        for (const step of buildKnowledgeLesson(item, lang).exampleSteps)
          if (step.latex) expectMath(step.latex);
    }
  );
  it.each(["en", "zh"] as const)(
    "renders all six live line-plane stages in %s",
    lang => {
      const result = computePointSpatialAngle({
        mode: "line-plane",
        plane1: ["A", "B", "C"],
        line: ["A", "D"],
        points: [
          { id: "A", label: "A", coordinates: [0, 0, 0] },
          { id: "B", label: "B", coordinates: [2, 0, 0] },
          { id: "C", label: "C", coordinates: [0, 2, 0] },
          { id: "D", label: "D", coordinates: [0, 2, 2] },
        ],
      });
      const steps = pointSpatialSteps(result, lang);
      expect(steps).toHaveLength(6);
      for (const step of steps) expectMath(step.latex);
    }
  );
});
