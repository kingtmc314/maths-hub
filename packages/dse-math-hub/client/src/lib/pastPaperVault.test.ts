import { describe, expect, it } from "vitest";
import {
  buildCoverageMatrix,
  getCachedDocumentKey,
  type PaperDocument,
} from "./pastPaperVault";

function makeDoc(overrides: Partial<PaperDocument>): PaperDocument {
  return {
    id: "doc-1",
    subject: "compulsory",
    language: "en",
    year: "2024",
    kind: "paper1",
    label: "Test",
    url: "https://example.com",
    source: "https://example.com",
    status: "saved",
    ...overrides,
  };
}

describe("pastPaperVault helpers", () => {
  it("uses sha256 when available for cache keys and falls back to id", () => {
    expect(getCachedDocumentKey(makeDoc({ id: "a", sha256: "deadbeef" }))).toBe(
      "sha256:deadbeef"
    );
    expect(getCachedDocumentKey(makeDoc({ id: "a", sha256: undefined }))).toBe(
      "id:a"
    );
  });

  it("builds compulsory coverage matrix with combined paper fallback and shared language cell", () => {
    const docs: PaperDocument[] = [
      makeDoc({ id: "1", year: "PP", kind: "paper", language: "zh", sourceLanguage: "zh", status: "saved" }),
      makeDoc({ id: "2", year: "PP", kind: "paper2", language: "zh", sourceLanguage: "zh", status: "external" }),
      makeDoc({ id: "3", year: "2022", kind: "marking", language: "en", sourceLanguage: "shared", status: "saved" }),
      makeDoc({ id: "4", year: "2022", kind: "marking", language: "en", sourceLanguage: "en", status: "restricted" }),
      makeDoc({ id: "5", year: "TOPIC", kind: "topic", language: "en", sourceLanguage: "en", status: "saved" }),
    ];

    const matrix = buildCoverageMatrix(docs, "compulsory");
    expect(matrix.kinds).toEqual(["paper1", "paper2", "marking", "performance"]);
    expect(matrix.rows.map(r => r.year)).toEqual(["2022", "PP"]);

    const row2022 = matrix.rows[0];
    expect(row2022.cells.marking.en.state).toBe("restricted");
    expect(row2022.cells.marking.shared?.state).toBe("saved");
    expect(row2022.cells.marking.shared?.doc?.id).toBe("3");

    const rowPP = matrix.rows[1];
    expect(rowPP.cells.paper2.zh.state).toBe("saved");
    expect(rowPP.cells.paper2.zh.combined).toBe(true);
    expect(rowPP.cells.paper2.zh.doc?.id).toBe("1");
  });

  it("builds m2 coverage matrix sorted with numeric years descending before PP/SP", () => {
    const docs: PaperDocument[] = [
      makeDoc({ id: "m1", subject: "m2", year: "SP", kind: "paper", status: "saved" }),
      makeDoc({ id: "m2", subject: "m2", year: "2025", kind: "paper", status: "saved" }),
      makeDoc({ id: "m3", subject: "m2", year: "2023", kind: "marking", sourceLanguage: "shared", status: "saved" }),
    ];

    const matrix = buildCoverageMatrix(docs, "m2");
    expect(matrix.kinds).toEqual(["paper", "marking", "performance"]);
    expect(matrix.rows.map(r => r.year)).toEqual(["2025", "2023", "SP"]);
    expect(matrix.rows[1].cells.marking.shared?.state).toBe("saved");
  });
});
