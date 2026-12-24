import { describe, it, expect } from "vitest";
import katex from "katex";
import { derivationSteps, triangleFrame, TOPICS, type DerivationTopic } from "./derivations";
import { dist2D, type NamedPoint } from "./geometry";
const triangle: NamedPoint[]=[{label:"P",x:7,y:9},{label:"Q",x:10,y:9},{label:"R",x:10,y:13}];
describe("animated derivations",()=>{
  it("rigidly orients actual model and retains opposite-side labels",()=>{
    const t=triangleFrame(triangle)!;
    expect(t.c).toBe(3);expect(t.a).toBe(4);expect(t.b).toBe(5);expect(t.area).toBe(6);
    expect(t.B).toBeCloseTo(90,8);
    expect(dist2D(t.vertices[1],t.vertices[2])).toBeCloseTo(4,8);
  });
  it("handles obtuse triangles with negative signed projections",()=>{
    const t=triangleFrame([{label:"A",x:0,y:0},{label:"B",x:4,y:0},{label:"C",x:-2,y:3}])!;
    expect(t.x).toBe(-2);expect(t.A).toBeGreaterThan(90);expect(t.area).toBe(6);
    expect(t.a**2).toBeCloseTo(t.b**2+t.c**2-2*t.b*t.c*Math.cos(t.A*Math.PI/180),9);
  });
  it("rejects degenerate triangles",()=>expect(triangleFrame([{label:"A",x:0,y:0},{label:"B",x:4,y:0},{label:"C",x:2,y:0}])).toBeNull());
  it("renders every math step without malformed LaTeX",()=>{
    (Object.keys(TOPICS) as DerivationTopic[]).forEach(topic=>{
      const steps=derivationSteps(topic,triangle,"pyramid",5);
      expect(steps.length).toBeGreaterThanOrEqual(4);
      steps.forEach(step=>step.latex.split("\\\\").forEach(line=>expect(()=>katex.renderToString(line,{throwOnError:true})).not.toThrow()));
    });
  });
  it("distinguishes equal-base equal-height prism/pyramid volumes",()=>{
    const prism=derivationSteps("volume",triangle,"prism",5).at(-1)!;
    const pyramid=derivationSteps("volume",triangle,"pyramid",5).at(-1)!;
    expect(prism.latex).toContain("=30");expect(pyramid.latex).toContain("=10");
  });
  it("explains the equilateral Euler-line exception",()=>{
    const equilateral=[{label:"A",x:0,y:0},{label:"B",x:2,y:0},{label:"C",x:1,y:Math.sqrt(3)}];
    expect(derivationSteps("euler",equilateral,"prism",5)[3].latex).toBe("O=G=H");
  });
});
