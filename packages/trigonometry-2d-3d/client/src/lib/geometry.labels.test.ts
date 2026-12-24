import { describe, expect, it } from "vitest";
import { computeSolid, getSolidEdges, type NamedPoint } from "./geometry";
const base: NamedPoint[] = [{ label: "A", x: 0, y: 0 }, { label: "B", x: 6, y: 0 }, { label: "C", x: 6, y: 4 }, { label: "D", x: 0, y: 4 }];
describe("diagram upper-label correspondence", () => {
  it("preserves EFGH on faces and lateral measurements", () => {
    const solid = computeSolid(base, "prism", 5, "P", null, ["E", "F", "G", "H"]);
    expect(solid.faces.map(f => f.name)).toEqual(["ABCD", "EFGH", "ABFE", "BCGF", "CDHG", "DAEH"]);
    expect(solid.lateralEdgeLabels).toEqual(["AE", "BF", "CG", "DH"]);
    expect(solid.volume).toBe(120);
    expect(solid.lateralEdgeLengths).toEqual([5, 5, 5, 5]);
  });
  it("uses explicit correspondence rather than alphabetic ordering", () => {
    const solid = computeSolid(base, "prism", 5, "P", null, ["H", "G", "F", "E"]);
    expect(solid.faces[2].vertexLabels).toEqual(["A", "B", "G", "H"]);
    expect(solid.lateralEdgeLabels).toEqual(["AH", "BG", "CF", "DE"]);
  });
  it("line-plane selectable edges retain upper labels", () => {
    const edges = getSolidEdges(base, "prism", "P", ["E", "F", "G", "H"]);
    expect(edges.map(e => e.label)).toEqual(["AB", "BC", "CD", "DA", "EF", "FG", "GH", "HE", "AE", "BF", "CG", "DH"]);
    expect(edges.find(e => e.label === "AE")).toEqual({ label: "AE", v1: "A", v2: "E" });
  });
  it("retains the previous prime-label default", () => {
    const solid = computeSolid(base, "prism", 5);
    expect(solid.faces[1].name).toBe("A'B'C'D'");
    expect(solid.lateralEdgeLabels).toEqual(["AA'", "BB'", "CC'", "DD'"]);
    expect(getSolidEdges(base, "prism", "P")[8].v2).toBe("A'");
  });
  it("does not alter metric geometry when changing labels", () => {
    const original = computeSolid(base, "prism", 5);
    const renamed = computeSolid(base, "prism", 5, "P", null, ["E", "F", "G", "H"]);
    expect(renamed.dihedralMatrix).toEqual(original.dihedralMatrix);
    expect(renamed.faceAreas).toEqual(original.faceAreas);
    expect(renamed.topVerts3D).toEqual(original.topVerts3D);
  });
  it("preserves an off-centre vertex-foot pyramid apex", () => {
    const solid = computeSolid(base, "pyramid", 5, "P", { x: 0, y: 0, z: 5 });
    expect(solid.topVerts3D[0]).toEqual({ x: 0, y: 0, z: 5 });
    expect(solid.faces[1].vertexLabels).toEqual(["A", "B", "P"]);
    expect(solid.volume).toBe(40);
    expect(solid.lateralEdgeLengths[0]).toBe(5);
  });
});
