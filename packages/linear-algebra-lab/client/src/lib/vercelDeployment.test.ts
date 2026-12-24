import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

type Rewrite = { source: string; destination: string };
const config = JSON.parse(
  readFileSync(new URL("../../../vercel.json", import.meta.url), "utf8")
) as {
  framework: string;
  buildCommand: string;
  installCommand: string;
  outputDirectory: string;
  rewrites: Rewrite[];
  routes?: unknown;
};
const ids = ["systems-of-equations", "matrices", "vector"];

// Model only the explicit exact-root and :path* fallback rules in this file.
// Existing-file priority belongs to Vercel and is checked on the live deployment.
function fallbackFor(pathname: string): string | undefined {
  return config.rewrites.find(rule => {
    if (!rule.source.endsWith("/:path*")) return rule.source === pathname;
    const prefix = rule.source.slice(0, -"/:path*".length);
    return prefix === "" || pathname === prefix || pathname.startsWith(`${prefix}/`);
  })?.destination;
}

describe("Vercel four-entry static deployment", () => {
  it("builds all four clients with root base rather than the Pages prefix", () => {
    expect(config.framework).toBe("vite");
    expect(config.buildCommand).toBe("GITHUB_PAGES=false pnpm build:client");
    expect(config.outputDirectory).toBe("dist/public");
    expect(config.installCommand).toBe("pnpm install --frozen-lockfile");
    expect(config.routes).toBeUndefined();
  });

  it.each(ids)("keeps %s roots and deep URLs at its independent entry", id => {
    const destination = `/apps/${id}/index.html`;
    for (const pathname of [`/apps/${id}`, `/apps/${id}/`, `/apps/${id}/knowledge`, `/apps/${id}/unknown/deep`]) {
      expect(fallbackFor(pathname)).toBe(destination);
    }
    expect(config.rewrites).toContainEqual({ source: `/apps/${id}`, destination });
    expect(config.rewrites).toContainEqual({ source: `/apps/${id}/:path*`, destination });
    expect(readFileSync(new URL(`../../../apps/${id}/index.html`, import.meta.url), "utf8")).toContain("main.tsx");
  });

  it("preserves integrated routes and does not capture similar app names", () => {
    for (const pathname of ["/", "/knowledge", "/linear-programming", "/matrix", "/vector", "/apps/vector-fake/knowledge"]) {
      expect(fallbackFor(pathname)).toBe("/index.html");
    }
  });

  it("places the integrated fallback after all three independent roots", () => {
    expect(config.rewrites).toHaveLength(7);
    expect(config.rewrites.at(-1)).toEqual({ source: "/:path*", destination: "/index.html" });
    expect(config.rewrites.every(rule => rule.destination.startsWith("/") && !rule.destination.includes("?"))).toBe(true);
    expect(config.rewrites.every(rule => !rule.destination.includes("linear-algebra-lab/"))).toBe(true);
  });
});
