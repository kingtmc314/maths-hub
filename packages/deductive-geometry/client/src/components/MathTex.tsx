import { useEffect, useMemo, useState } from "react";

declare global {
  interface Window {
    katex?: {
      renderToString: (
        tex: string,
        options?: {
          displayMode?: boolean;
          throwOnError?: boolean;
          strict?: boolean | string;
          trust?: boolean;
        },
      ) => string;
    };
  }
}

let katexListeners: Array<() => void> = [];
let watchingKatex = false;

function subscribeKatexReady(cb: () => void): () => void {
  if (typeof window === "undefined" || window.katex) return () => {};
  katexListeners.push(cb);
  if (!watchingKatex) {
    watchingKatex = true;
    const poll = window.setInterval(() => {
      if (window.katex) {
        window.clearInterval(poll);
        const cbs = katexListeners;
        katexListeners = [];
        cbs.forEach((fn) => fn());
      }
    }, 60);
    window.setTimeout(() => window.clearInterval(poll), 8000);
  }
  return () => {
    katexListeners = katexListeners.filter((fn) => fn !== cb);
  };
}

function useKatexReady(): boolean {
  const [ready, setReady] = useState(
    () => typeof window !== "undefined" && Boolean(window.katex),
  );
  useEffect(() => {
    if (ready) return;
    if (typeof window !== "undefined" && window.katex) {
      setReady(true);
      return;
    }
    return subscribeKatexReady(() => setReady(true));
  }, [ready]);
  return ready;
}

/** Clean human-readable fallback if KaTeX CDN is unavailable. */
function cleanFallback(tex: string): string {
  return tex
    .replace(/\\textcolor\{[^}]+\}\{([^}]+)\}/g, "$1")
    .replace(/\\text\{([^}]+)\}/g, "$1")
    .replace(/\\frac\{([^}]+)\}\{([^}]+)\}/g, "($1)/($2)")
    .replace(/\\sqrt\{([^}]+)\}/g, "√($1)")
    .replace(/\^\\circ/g, "°")
    .replace(/\\times/g, "×")
    .replace(/\\div/g, "÷")
    .replace(/\\approx/g, "≈")
    .replace(/\\neq/g, "≠")
    .replace(/\\ge/g, "≥")
    .replace(/\\le/g, "≤")
    .replace(/\\angle/g, "∠")
    .replace(/\\triangle/g, "△")
    .replace(/\\parallel/g, "∥")
    .replace(/\\perp/g, "⊥")
    .replace(/\\cong/g, "≅")
    .replace(/\\sim/g, "~")
    .replace(/\\implies/g, "⇒")
    .replace(/\\iff/g, "⟺")
    .replace(/\\in/g, "∈")
    .replace(/\\notin/g, "∉")
    .replace(/\\mathbb\{Z\}/g, "ℤ")
    .replace(/\\checkmark/g, "✓")
    .replace(/\\;/g, " ")
    .replace(/\\,/g, " ")
    .replace(/[{}]/g, "");
}

export function MathTex({
  tex,
  display = false,
  className = "",
}: {
  tex: string;
  display?: boolean;
  className?: string;
}) {
  const ready = useKatexReady();
  const html = useMemo(() => {
    if (!ready || typeof window === "undefined" || !window.katex) return null;
    try {
      return window.katex.renderToString(tex, {
        displayMode: display,
        throwOnError: false,
        strict: false,
      });
    } catch {
      return null;
    }
  }, [tex, display, ready]);

  if (html) {
    if (display) {
      return (
        <div
          className={`math-tex math-tex-display ${className}`}
          dangerouslySetInnerHTML={{ __html: html }}
        />
      );
    }
    return (
      <span
        className={`math-tex ${className}`}
        dangerouslySetInnerHTML={{ __html: html }}
      />
    );
  }

  return display ? (
    <div className={`math-fallback math-tex-display ${className}`}>{cleanFallback(tex)}</div>
  ) : (
    <span className={`math-fallback ${className}`}>{cleanFallback(tex)}</span>
  );
}

/**
 * Renders mixed Chinese/English prose containing inline `$...$` or display `$$...$$` LaTeX segments.
 */
export function MathProse({
  text,
  className = "",
}: {
  text: string;
  className?: string;
}) {
  const tokens = useMemo(() => {
    const out: Array<{ kind: "text" | "inline" | "display"; value: string }> = [];
    const regex = /\$\$([\s\S]+?)\$\$|\$([^$\n]+?)\$/g;
    let last = 0;
    let match: RegExpExecArray | null;
    while ((match = regex.exec(text)) !== null) {
      if (match.index > last) {
        out.push({ kind: "text", value: text.slice(last, match.index) });
      }
      if (match[1] !== undefined) {
        out.push({ kind: "display", value: match[1] });
      } else if (match[2] !== undefined) {
        out.push({ kind: "inline", value: match[2] });
      }
      last = regex.lastIndex;
    }
    if (last < text.length) {
      out.push({ kind: "text", value: text.slice(last) });
    }
    return out;
  }, [text]);

  const renderText = (s: string, keyPrefix: number) => {
    const parts = s.split(/(\*\*[^*]+\*\*)/g);
    return parts.map((part, idx) => {
      if (part.startsWith("**") && part.endsWith("**") && part.length > 4) {
        return <strong key={`${keyPrefix}-${idx}`}>{part.slice(2, -2)}</strong>;
      }
      return <span key={`${keyPrefix}-${idx}`}>{part}</span>;
    });
  };

  return (
    <span className={className}>
      {tokens.map((tok, i) => {
        if (tok.kind === "text") return <span key={i}>{renderText(tok.value, i)}</span>;
        return <MathTex key={i} tex={tok.value} display={tok.kind === "display"} />;
      })}
    </span>
  );
}
