import { describe, expect, it } from "vitest";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import AnimatedKnowledgeLesson, {
  knowledgePlayerIdentity,
} from "./AnimatedKnowledgeLesson";
import type { DerivationStep } from "@/lib/derivationPlayback";

const steps: DerivationStep[] = [
  { descriptionEn: "Vectors", descriptionZh: "向量", latex: "a=(1,0)" },
  { descriptionEn: "Final", descriptionZh: "結果", latex: "a\\cdot b=1" },
];

describe("knowledge diagram interaction lifetime", () => {
  it("retains the captured SVG player identity through live equation changes", () => {
    const changed = [{ ...steps[0], latex: "a=(2,1)" }, steps[1]];
    expect(
      knowledgePlayerIdentity({ lang: "en", steps, interactionKey: "dot" })
    ).toBe(
      knowledgePlayerIdentity({
        lang: "en",
        steps: changed,
        interactionKey: "dot",
      })
    );
  });
  it("keeps the legacy equation-reset behavior for non-interactive engines", () => {
    expect(knowledgePlayerIdentity({ lang: "en", steps })).not.toBe(
      knowledgePlayerIdentity({
        lang: "en",
        steps: [{ ...steps[0], latex: "a=0" }],
      })
    );
  });
  it("resets on a deliberate preset identity or language change", () => {
    const key = knowledgePlayerIdentity({
      lang: "en",
      steps,
      interactionKey: 0,
    });
    expect(key).not.toBe(
      knowledgePlayerIdentity({ lang: "en", steps, interactionKey: 1 })
    );
    expect(key).not.toBe(
      knowledgePlayerIdentity({ lang: "zh", steps, interactionKey: 0 })
    );
  });
  it.each(["en", "zh"] as const)(
    "renders complete paused geometry and locks playback during gestures in %s",
    lang => {
      const html = renderToStaticMarkup(
        createElement(AnimatedKnowledgeLesson, {
          lang,
          title: "Diagram",
          steps,
          testId: "interactive-player",
          interactionKey: "dot",
          interactionActive: true,
          interactionRevision: 1,
          children: frame =>
            createElement("svg", {
              "data-final":
                frame.stage === 1 && frame.progress === 1 && !frame.playing,
            }),
        })
      );
      expect(html).toContain('data-stage="1"');
      expect(html).toContain('data-progress="1.000"');
      expect(html).toContain('data-playing="false"');
      expect(html).toContain('data-interacting="true"');
      expect(html).toContain('data-final="true"');
      expect((html.match(/disabled=""/g) ?? []).length).toBe(5);
      expect(html).not.toContain("katex-error");
    }
  );
  it("leaves ordinary playback controls enabled", () => {
    const html = renderToStaticMarkup(
      createElement(AnimatedKnowledgeLesson, {
        lang: "en",
        title: "Diagram",
        steps,
        testId: "ordinary-player",
        children: () => createElement("svg"),
      })
    );
    expect(html).toContain('data-interacting="false"');
    expect((html.match(/disabled=""/g) ?? []).length).toBe(1);
  });
});
