import { useMemo } from "react";
import katex from "katex";
import "katex/dist/katex.min.css";

export function renderKatexHtml(tex: string, displayMode = false): string {
  try {
    return katex.renderToString(tex, {
      displayMode,
      throwOnError: false,
      strict: false,
      trust: false,
    });
  } catch {
    return tex;
  }
}

export function MathTex({
  tex,
  displayMode = false,
  className,
}: {
  tex: string;
  displayMode?: boolean;
  className?: string;
}) {
  const html = useMemo(() => renderKatexHtml(tex, displayMode), [tex, displayMode]);
  return (
    <span
      className={className}
      dangerouslySetInnerHTML={{ __html: html }}
    />
  );
}
