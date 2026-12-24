import katex, { type KatexOptions } from "katex";

export const SAFE_KATEX_OPTIONS: KatexOptions = {
  throwOnError: false,
  trust: false,
  strict: false,
  macros: {
    "\\deg": "^\\circ",
  },
};

/**
 * Strip HTML tags FIRST, then decode HTML named & numeric/hex entities.
 * Ordering is critical: stripping HTML tags BEFORE decoding &lt;/&gt; guarantees
 * mathematical inequalities like "<p>a &lt; b &gt; c</p>" never get eaten as HTML tags.
 */
export function stripHtmlThenDecodeEntities(raw: string, forMath = false): string {
  if (!raw) return "";
  let s = raw;

  // 1. Convert structural HTML line-break / block tags to newlines BEFORE stripping tags
  s = s.replace(/<br\s*\/?>/gi, "\n");
  s = s.replace(/<\/(?:p|div|li|tr|h[1-6])>/gi, "\n");

  // 2. Strip HTML tags ONLY (real tags starting with <letter or </letter or <!--)
  s = s.replace(/<!--[\s\S]*?-->/g, "");
  s = s.replace(/<\/?[a-zA-Z][a-zA-Z0-9-]*(?:\s[^<>]*)?\/?>/g, "");

  // 3. Decode named HTML entities AFTER tags are stripped
  s = s.replace(/&nbsp;/gi, " ");
  s = s.replace(/&amp;/gi, "&");
  s = s.replace(/&lt;/gi, "<");
  s = s.replace(/&gt;/gi, ">");
  s = s.replace(/&quot;/gi, '"');
  s = s.replace(/&apos;/gi, "'");
  s = s.replace(/&minus;/gi, "-");
  s = s.replace(/&ndash;/gi, forMath ? "-" : "–");
  s = s.replace(/&mdash;/gi, "—");
  s = s.replace(/&hellip;/gi, forMath ? "\\ldots " : "…");
  s = s.replace(/&times;/gi, forMath ? "\\times " : "×");
  s = s.replace(/&divide;/gi, forMath ? "\\div " : "÷");
  s = s.replace(/&le;|&leq;/gi, forMath ? "\\le " : "≤");
  s = s.replace(/&ge;|&geq;/gi, forMath ? "\\ge " : "≥");
  s = s.replace(/&ne;|&neq;/gi, forMath ? "\\ne " : "≠");
  s = s.replace(/&plusmn;/gi, forMath ? "\\pm " : "±");
  s = s.replace(/&deg;/gi, forMath ? "^\\circ" : "°");

  // 4. Decode generic decimal &#NNN; and hex &#xHHH; entities
  s = s.replace(/&#(\d+);/g, (match, dec) => {
    const code = parseInt(dec, 10);
    if (!Number.isFinite(code) || code < 0 || code > 0x10ffff) return match;
    return String.fromCodePoint(code);
  });
  s = s.replace(/&#x([0-9a-fA-F]+);/g, (match, hex) => {
    const code = parseInt(hex, 16);
    if (!Number.isFinite(code) || code < 0 || code > 0x10ffff) return match;
    return String.fromCodePoint(code);
  });

  // 5. Normalize non-breaking spaces
  s = s.replace(/\u00a0/g, " ");

  return s;
}

const MATH_ENV_REGEX =
  /(\\begin\{(?:align\*?|aligned|array|cases|matrix|pmatrix|bmatrix|vmatrix|gather\*?|gathered|split|eqnarray\*?)\})([\s\S]*?)(\\end\{(?:align\*?|aligned|array|cases|matrix|pmatrix|bmatrix|vmatrix|gather\*?|gathered|split|eqnarray\*?)\})/g;

/**
 * Clean a LaTeX math string for safe KaTeX rendering (`trust: false`):
 * - Strips HTML tags BEFORE decoding entities (preserving < and > math operators)
 * - Decodes &#8230;, &#8211;, &#8212;, &nbsp;, &amp;, &minus;, &times;, &divide;, &le;, &ge;, &#NNN;, &#xHHH;
 * - Removes stray blank lines (\n\n) inside align* / aligned / array / cases environments
 * - Escapes literal currency $ (e.g. $100 -> \$100)
 * - Normalizes full-width math symbols ＋ ＝ － （ ） inside math mode
 */
export function cleanLatex(raw: string): string {
  if (!raw) return "";
  let s = stripHtmlThenDecodeEntities(raw, true);

  // Normalize full-width math symbols & typographic math dashes/ellipses
  s = s
    .replace(/＋/g, "+")
    .replace(/＝/g, "=")
    .replace(/－/g, "-")
    .replace(/（/g, "(")
    .replace(/）/g, ")")
    .replace(/[–−]/g, "-")
    .replace(/…/g, "\\ldots ");

  // Clean stray blank lines inside LaTeX math environments that crash KaTeX
  s = s.replace(MATH_ENV_REGEX, (_match, start: string, body: string, end: string) => {
    const compactedBody = body
      .replace(/\r\n?/g, "\n")
      .replace(/\n[ \t]*\n+/g, "\n");
    return `${start}${compactedBody}${end}`;
  });

  // Escape unescaped currency $ followed by digits (e.g. $100, $25.5 -> \$100, \$25.5)
  s = s.replace(/(^|[^\\])\$(\d)/g, (_m, prefix: string, digit: string) => `${prefix}\\$${digit}`);

  return s.trim();
}

/**
 * Clean prose text (preserving readable typography like – and … while stripping HTML tags first).
 */
export function cleanProseText(raw: string): string {
  return stripHtmlThenDecodeEntities(raw, false).trim();
}

export interface InlineToken {
  type: "text" | "inline-latex";
  content: string;
}

export type MixedContentPart =
  | { type: "latex"; content: string }
  | { type: "text"; content: string; tokens: InlineToken[] };

const RAW_LATEX_COMMAND_REGEX =
  /(?:\\(?:log|ln|gt|lt|Big|big|Bigg|bigg|frac|dfrac|tfrac|sqrt|sin|cos|tan|csc|sec|cot|arcsin|arccos|arctan|color|times|div|le|ge|leq|geq|ne|neq|pm|mp|equiv|therefore|because|angle|triangle|cdot|approx|infty|theta|alpha|beta|gamma|delta|pi|sigma|sum|int|lim|vec|overline|underline|widehat|binom|choose|left|right|quad|qquad|implies|iff)(?![A-Za-z])|\\\\)/;

/**
 * Detect whether a standalone line contains unrendered raw LaTeX (even without $ delimiters).
 */
export function isRawLatexLine(line: string): boolean {
  const trimmed = line.trim();
  if (!trimmed) return false;
  // Lines with explicit ##...## or $...$ inline delimiters are tokenized inline instead
  if (/##[^#]+##/.test(trimmed)) return false;

  if (!RAW_LATEX_COMMAND_REGEX.test(trimmed)) return false;

  // Strip \text{...} content when checking whether the line is actually prose
  const withoutTextCmd = trimmed.replace(/\\text\{[^}]*\}/g, "");
  const cjkCount = (withoutTextCmd.match(/[\u4e00-\u9fff]/g) || []).length;
  if (cjkCount > 4) return false;

  // Avoid misclassifying long English prose sentences
  const englishWords = (withoutTextCmd.match(/\b[A-Za-z]{4,}\b/g) || []).filter(
    w =>
      ![
        "frac", "dfrac", "tfrac", "sqrt", "color", "times", "equiv", "therefore",
        "because", "angle", "triangle", "cdot", "approx", "infty", "theta",
        "alpha", "beta", "gamma", "delta", "sigma", "overline", "underline",
        "left", "right", "quad", "qquad", "implies", "begin", "end", "align",
        "aligned", "array", "cases", "matrix", "text", "mathrm", "mathbf",
        "arcsin", "arccos", "arctan", "Bigg", "bigg", "ldots", "cdots", "vdots",
      ].includes(w)
  );
  if (englishWords.length > 4) return false;

  return true;
}

/**
 * Tokenize a prose line containing inline math delimited by `##...##` or non-currency `$...$`.
 * Currency like `$100` or `$50.5` is preserved as literal text!
 */
export function tokenizeInlineMath(line: string): InlineToken[] {
  const tokens: InlineToken[] = [];
  if (!line) return tokens;

  // Match either ##...## OR single $...$ (not starting with a digit+currency pattern like "$100 to $200")
  const inlinePattern = /##([^#\n]+?)##|(?<!\\)\$(?!\s)(?!\d+(?:,\d{3})*(?:\.\d+)?(?:\s|$|[,.，。；;、)）]))([^$\n]+?)(?<!\s)(?<!\\)\$/g;

  let lastIndex = 0;
  let match: RegExpExecArray | null;
  while ((match = inlinePattern.exec(line)) !== null) {
    if (match.index > lastIndex) {
      tokens.push({
        type: "text",
        content: cleanProseText(line.slice(lastIndex, match.index)),
      });
    }
    const mathBody = (match[1] ?? match[2] ?? "").trim();
    if (mathBody) {
      tokens.push({
        type: "inline-latex",
        content: cleanLatex(mathBody),
      });
    }
    lastIndex = match.index + match[0].length;
  }

  if (lastIndex < line.length) {
    tokens.push({
      type: "text",
      content: cleanProseText(line.slice(lastIndex)),
    });
  }

  return tokens.filter(t => t.content.length > 0);
}

/**
 * Parse mixed solution text containing $$...$$ display blocks, \begin{...} environments,
 * raw unrendered LaTeX lines (\log, \gt, \lt, \Big, \\, \frac, \sqrt, \sin, \cos, \tan),
 * and inline ##...## or $...$ math expressions.
 */
export function parseMixedContent(rawText: string): MixedContentPart[] {
  const parts: MixedContentPart[] = [];
  if (!rawText) return parts;

  // Normalize line endings and strip structural tags outside math safely
  const normalized = rawText.replace(/\r\n?/g, "\n");
  const dollarSplit = normalized.split(/\$\$/);

  for (let i = 0; i < dollarSplit.length; i++) {
    const segment = dollarSplit[i];
    if (!segment.trim()) continue;

    if (i % 2 === 1) {
      parts.push({ type: "latex", content: cleanLatex(segment) });
    } else {
      parseTextSegment(segment, parts);
    }
  }

  return parts;
}

function parseTextSegment(text: string, parts: MixedContentPart[]) {
  const lines = text.split("\n");
  let currentLatex = "";
  let currentTextLines: string[] = [];
  let inEnvironment = false;

  const flushText = () => {
    const joined = currentTextLines.join("\n").trim();
    currentTextLines = [];
    if (!joined) return;
    // Process line by line so inline math tokens preserve paragraph flow
    const subLines = joined.split("\n").map(l => l.trim()).filter(Boolean);
    for (const sub of subLines) {
      const tokens = tokenizeInlineMath(sub);
      if (tokens.length > 0) {
        parts.push({
          type: "text",
          content: cleanProseText(sub),
          tokens,
        });
      }
    }
  };

  const flushLatex = () => {
    if (currentLatex.trim()) {
      parts.push({ type: "latex", content: cleanLatex(currentLatex) });
      currentLatex = "";
    }
  };

  for (const line of lines) {
    const trimmed = line.trim();

    if (!trimmed) {
      if (!inEnvironment) {
        flushLatex();
        flushText();
      }
      continue;
    }

    if (/^\\begin\{/.test(trimmed)) {
      flushText();
      flushLatex();
      inEnvironment = true;
      currentLatex = trimmed;
      if (/\\end\{/.test(trimmed)) {
        inEnvironment = false;
        flushLatex();
      }
    } else if (inEnvironment) {
      currentLatex += "\n" + trimmed;
      if (/\\end\{/.test(trimmed)) {
        inEnvironment = false;
        flushLatex();
      }
    } else if (isRawLatexLine(trimmed)) {
      flushText();
      // Group consecutive raw LaTeX lines if the previous line ended with \\
      if (currentLatex && /\\\\\s*$/.test(currentLatex)) {
        currentLatex += "\n" + trimmed;
      } else {
        flushLatex();
        currentLatex = trimmed;
      }
    } else {
      flushLatex();
      currentTextLines.push(line);
    }
  }

  flushLatex();
  flushText();
}

/**
 * Render LaTeX cleanly to HTML string using KaTeX with `trust: false`.
 */
export function renderLatexToHtml(
  rawLatex: string,
  displayMode = true,
  throwOnError = false
): string {
  const cleaned = cleanLatex(rawLatex);
  if (!cleaned) return "";
  return katex.renderToString(cleaned, {
    ...SAFE_KATEX_OPTIONS,
    displayMode,
    throwOnError,
    trust: false,
  });
}
