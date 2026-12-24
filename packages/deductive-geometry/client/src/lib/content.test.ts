import { describe, expect, it } from "vitest";
import { TOPICS, topicBySlug } from "./topics";
import { SCENES, TOTAL_SCENES } from "../scenes";
import { QUIZZES } from "./quizzes";
import { REASON_GROUPS, REASON_COUNT } from "./reasons";
import { P, angleOf, dist, footOfPerp, intersect, norm180, regularPolygon } from "./geo";

describe("topic metadata", () => {
  it("has the nine DSE topics in syllabus order", () => {
    expect(TOPICS).toHaveLength(9);
    expect(TOPICS.map((t) => t.slug)).toEqual([
      "angles",
      "parallel",
      "triangle",
      "congruent",
      "similar",
      "centres",
      "parallelogram",
      "quadrilaterals",
      "polygon",
    ]);
    expect(TOPICS.map((t) => t.num)).toEqual([
      "01",
      "02",
      "03",
      "04",
      "05",
      "06",
      "07",
      "08",
      "09",
    ]);
  });

  it("resolves every slug and rejects unknown ones", () => {
    for (const t of TOPICS) expect(topicBySlug(t.slug)?.en).toBe(t.en);
    expect(topicBySlug("nope")).toBeUndefined();
  });

  it("has bilingual copy and at least two common mistakes per topic", () => {
    for (const t of TOPICS) {
      expect(t.zh.length).toBeGreaterThan(1);
      expect(t.tagline.length).toBeGreaterThan(10);
      expect(t.theorem.body.length).toBeGreaterThan(10);
      expect(t.mistakes.length).toBeGreaterThanOrEqual(2);
    }
  });
});

describe("scene registry", () => {
  it("maps every topic to scenes and totals them", () => {
    expect(Object.keys(SCENES).sort()).toEqual(TOPICS.map((t) => t.slug).sort());
    const count = Object.values(SCENES).reduce((n, s) => n + s.length, 0);
    expect(TOTAL_SCENES).toBe(count);
    expect(TOTAL_SCENES).toBeGreaterThanOrEqual(30);
  });

  it("has unique ids, titles and at least two steps per scene", () => {
    const ids = new Set<string>();
    for (const [slug, scenes] of Object.entries(SCENES)) {
      expect(scenes.length, slug).toBeGreaterThanOrEqual(2);
      for (const s of scenes) {
        expect(ids.has(s.id), `duplicate scene id ${s.id}`).toBe(false);
        ids.add(s.id);
        expect(s.title.length).toBeGreaterThan(2);
        expect(s.steps.length).toBeGreaterThanOrEqual(2);
        const defaults = Object.fromEntries((s.params ?? []).map((p) => [p.id, p.value]));
        for (const step of s.steps) {
          const text =
            typeof step.statement === "function" ? step.statement(defaults) : step.statement;
          expect(text.trim().length).toBeGreaterThan(3);
        }
      }
    }
  });

  it("marks the Euler-line scene as extra knowledge", () => {
    const euler = SCENES.centres.find((s) => s.id === "euler");
    expect(euler).toBeTruthy();
    expect(euler?.steps.some((s) => s.extra)).toBe(true);
  });
});

describe("quizzes", () => {
  it("provides two valid questions per topic", () => {
    for (const t of TOPICS) {
      const qs = QUIZZES[t.slug];
      expect(qs, t.slug).toHaveLength(2);
      for (const q of qs) {
        expect(q.options).toHaveLength(4);
        expect(q.answer).toBeGreaterThanOrEqual(0);
        expect(q.answer).toBeLessThan(q.options.length);
        expect(q.explanation.length).toBeGreaterThan(10);
        expect(typeof q.Figure).toBe("function");
      }
    }
  });
});

describe("reason bank", () => {
  it("has nine groups and more than sixty entries with unique codes", () => {
    expect(REASON_GROUPS).toHaveLength(9);
    expect(REASON_COUNT).toBeGreaterThanOrEqual(60);
    const codes = REASON_GROUPS.flatMap((g) => g.items.map((i) => i.code));
    expect(new Set(codes).size).toBe(codes.length);
  });
});

describe("geometry helpers", () => {
  it("computes equal radii for a regular polygon", () => {
    const pts = regularPolygon(7, 300, 200, 120);
    expect(pts).toHaveLength(7);
    for (const p of pts) expect(dist(p, P(300, 200))).toBeCloseTo(120, 6);
  });

  it("measures direction in SVG coordinates", () => {
    expect(angleOf(P(0, 0), P(1, 0))).toBeCloseTo(0);
    expect(angleOf(P(0, 0), P(0, 1))).toBeCloseTo(90);
    expect(norm180(190)).toBeCloseTo(-170);
  });

  it("drops a perpendicular onto a line", () => {
    const f = footOfPerp(P(3, 5), P(0, 0), P(10, 0));
    expect(f[0]).toBeCloseTo(3);
    expect(f[1]).toBeCloseTo(0);
  });

  it("finds the intersection of two segments", () => {
    const x = intersect(P(0, 0), P(10, 10), P(0, 10), P(10, 0));
    expect(x[0]).toBeCloseTo(5);
    expect(x[1]).toBeCloseTo(5);
  });
});
