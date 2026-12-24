import { describe, expect, it } from "vitest";
import solutionsData from "@/data/solutions.json";
import {
  cleanLatex,
  isRawLatexLine,
  parseMixedContent,
  renderLatexToHtml,
  SAFE_KATEX_OPTIONS,
  tokenizeInlineMath,
} from "@/lib/latexPreprocess";

describe("LatexRenderer preprocessing & KaTeX safety", () => {
  it("strips HTML tags BEFORE decoding &lt; / &gt; so math inequalities are never eaten", () => {
    expect(cleanLatex("<p>x &lt; 5</p>")).toBe("x < 5");
    expect(cleanLatex("<div><span>a &lt; b &gt; c</span></div>")).toBe("a < b > c");
    expect(cleanLatex("x &lt; 2<br/>y &gt; 3")).toBe("x < 2\ny > 3");
    const html = renderLatexToHtml("<p>a &lt; b &gt; c</p>", true, true);
    expect(html).toContain("katex");
  });

  it("decodes named, decimal, and hex HTML entities cleanly", () => {
    expect(cleanLatex("1 &#8230; n")).toBe("1 \\ldots  n");
    expect(cleanLatex("a &#8211; b")).toBe("a - b");
    expect(cleanLatex("a &minus; b &times; c &divide; d")).toBe("a - b \\times  c \\div  d");
    expect(cleanLatex("x &le; 5 &amp; y &ge; 2")).toBe("x \\le  5 & y \\ge  2");
    expect(cleanLatex("&#8730;2")).toBe("√2");
    expect(cleanLatex("&#x221A;3")).toBe("√3");
    expect(renderLatexToHtml("&#8730;2 + &#8230; + a &#8211; b", true, true)).toContain("katex");
  });

  it("cleans stray blank lines inside align* / aligned / array / cases environments", () => {
    const dirty = "\\begin{align*}\n\nx + 1 &= 2\\\\\n\nx &= 1\n\n\\end{align*}";
    const cleaned = cleanLatex(dirty);
    expect(cleaned).not.toContain("\n\n");
    const html = renderLatexToHtml(dirty, true, true);
    expect(html).toContain("katex");
  });

  it("normalizes full-width math symbols and escapes currency $", () => {
    expect(cleanLatex("（x ＋ 2）＝ 5 － y")).toBe("(x + 2)= 5 - y");
    expect(cleanLatex("\\text{Cost} = $100")).toBe("\\text{Cost} = \\$100");
    expect(renderLatexToHtml("（x ＋ 2）＝ 5 － y", true, true)).toContain("katex");
    expect(renderLatexToHtml("\\text{Cost} = $100", true, true)).toContain("katex");

    // Currency in prose must not be mistakenly parsed as inline math
    const tokens = tokenizeInlineMath("The price rose from $100 to $120.");
    expect(tokens.every(t => t.type === "text")).toBe(true);
  });

  it("enforces trust: false in KaTeX options", () => {
    expect(SAFE_KATEX_OPTIONS.trust).toBe(false);
    // KaTeX refuses \url / \href when trust is false (no executable href rendered)
    const rendered = renderLatexToHtml("\\href{javascript:alert(1)}{click}", false, false);
    expect(rendered).not.toContain("<a ");
    expect(rendered).not.toContain("href=");
  });

  it("detects unrendered raw-LaTeX lines (\\log, \\gt, \\lt, \\Big, \\\\, \\frac, \\sqrt, \\sin, \\cos, \\tan)", () => {
    expect(isRawLatexLine("\\log_a 1 = 0")).toBe(true);
    expect(isRawLatexLine("OQ \\gt a")).toBe(true);
    expect(isRawLatexLine("1 \\lt x")).toBe(true);
    expect(isRawLatexLine("Q=\\Big(11,\\frac{44}{3}\\Big)")).toBe(true);
    expect(isRawLatexLine("P=(1,3)\\\\")).toBe(true);
    expect(isRawLatexLine("\\sin^2\\theta + \\cos^2\\theta = 1")).toBe(true);
    expect(isRawLatexLine("\\tan 45^\\circ = \\sqrt{1}")).toBe(true);
    expect(isRawLatexLine("This is a regular English sentence about mathematics.")).toBe(false);

    // Real 2025 Q34 & Q36 mixed text must extract raw LaTeX lines as latex blocks
    const q34 = (solutionsData as any)["2025"]["34"].solution_text as string;
    const parts34 = parseMixedContent(q34);
    expect(parts34.some(p => p.type === "latex" && p.content.includes("\\log_a 1 = 0"))).toBe(true);
    expect(parts34.some(p => p.type === "latex" && p.content.includes("OQ \\gt a"))).toBe(true);

    const q36 = (solutionsData as any)["2025"]["36"].solution_text as string;
    const parts36 = parseMixedContent(q36);
    expect(parts36.some(p => p.type === "latex" && p.content.includes("\\Big(11,\\frac{44}{3}\\Big)"))).toBe(true);
  });

  it("renders ALL 790 LaTeX solution blocks in solutions.json via KaTeX with trust:false and zero throws", () => {
    let blockCount = 0;
    for (const yearMap of Object.values(solutionsData as Record<string, Record<string, { latex?: string[] }>>)) {
      for (const sol of Object.values(yearMap)) {
        for (const block of sol.latex || []) {
          blockCount++;
          const html = renderLatexToHtml(block, true, true);
          expect(html).toContain("katex");
        }
      }
    }
    expect(blockCount).toBeGreaterThan(700);
  });
});
