/**
 * KaTeXRenderer — renders LaTeX math using KaTeX.
 * Splits top-level \\ line breaks ONLY outside \begin{...}...\end{...} environments
 * and {...} groups, so aligned, cases, matrices, and substack remain intact.
 */
import { memo, useMemo } from "react";
import katex from "katex";

interface Props {
  latex: string;
  block?: boolean;
  className?: string;
}

const KATEX_CACHE_MAX = 600;
const katexHtmlCache = new Map<string, string>();

function getCachedKatexHtml(key: string): string | undefined {
  const hit = katexHtmlCache.get(key);
  if (hit !== undefined) {
    katexHtmlCache.delete(key);
    katexHtmlCache.set(key, hit);
  }
  return hit;
}

function setCachedKatexHtml(key: string, html: string) {
  if (katexHtmlCache.size >= KATEX_CACHE_MAX) {
    const oldest = katexHtmlCache.keys().next().value;
    if (oldest !== undefined) katexHtmlCache.delete(oldest);
  }
  katexHtmlCache.set(key, html);
}

/**
 * Split a LaTeX string on top-level `\\` separators only, preserving all `\\`
 * inside `\begin{...}...\end{...}` environments or `{...}` groups.
 */
export function splitTopLevelLatexLines(latex: string): string[] {
  const lines: string[] = [];
  let buf = "";
  let envDepth = 0;
  let braceDepth = 0;
  let i = 0;

  while (i < latex.length) {
    // Track \begin{...} and \end{...}
    if (latex.startsWith("\\begin{", i)) {
      const close = latex.indexOf("}", i + 7);
      if (close !== -1) {
        envDepth++;
        buf += latex.slice(i, close + 1);
        i = close + 1;
        continue;
      }
    }
    if (latex.startsWith("\\end{", i)) {
      const close = latex.indexOf("}", i + 5);
      if (close !== -1) {
        envDepth = Math.max(0, envDepth - 1);
        buf += latex.slice(i, close + 1);
        i = close + 1;
        continue;
      }
    }

    // Handle backslash sequences
    if (latex[i] === "\\") {
      const next = latex[i + 1];
      // Escaped braces \{ and \} do not affect brace depth
      if (next === "{" || next === "}") {
        buf += latex.slice(i, i + 2);
        i += 2;
        continue;
      }
      // Top-level \\ line break (outside environments and braces)
      if (next === "\\" && envDepth === 0 && braceDepth === 0) {
        const trimmed = buf.trim();
        if (trimmed) lines.push(trimmed);
        buf = "";
        i += 2;
        // Skip optional spacing argument like \\[4pt]
        if (latex[i] === "[") {
          const closeBracket = latex.indexOf("]", i + 1);
          if (closeBracket !== -1) i = closeBracket + 1;
        }
        continue;
      }
      // Keep any other escaped pair intact (including \\ inside environments)
      if (next !== undefined) {
        buf += latex.slice(i, i + 2);
        i += 2;
        continue;
      }
    }

    if (latex[i] === "{") {
      braceDepth++;
    } else if (latex[i] === "}") {
      braceDepth = Math.max(0, braceDepth - 1);
    }

    buf += latex[i];
    i++;
  }

  const tail = buf.trim();
  if (tail) lines.push(tail);
  return lines.length > 0 ? lines : [latex.trim()];
}

function renderLatexCached(latex: string, block: boolean): string {
  const cacheKey = `${block ? "B" : "I"}|${latex}`;
  const cached = getCachedKatexHtml(cacheKey);
  if (cached !== undefined) return cached;

  let html: string;
  try {
    if (block) {
      const lines = splitTopLevelLatexLines(latex);
      if (lines.length > 1) {
        html = lines
          .map((line) => {
            try {
              return katex.renderToString(line, {
                throwOnError: false,
                strict: "ignore",
                displayMode: true,
                output: "html",
              });
            } catch {
              return `<span style="color:#fb7185;font-size:12px">${line}</span>`;
            }
          })
          .join("");
        setCachedKatexHtml(cacheKey, html);
        return html;
      }
    }
    html = katex.renderToString(latex, {
      throwOnError: false,
      strict: "ignore",
      displayMode: block,
      output: "html",
    });
  } catch {
    html = `<span style="color:#fb7185;font-size:12px">${latex}</span>`;
  }
  setCachedKatexHtml(cacheKey, html);
  return html;
}

function KaTeXRenderer({ latex, block = false, className = "" }: Props) {
  const html = useMemo(() => renderLatexCached(latex, block), [latex, block]);

  return (
    <span
      className={className}
      dangerouslySetInnerHTML={{ __html: html }}
      style={{ lineHeight: block ? 1.75 : undefined }}
    />
  );
}

export default memo(KaTeXRenderer);
