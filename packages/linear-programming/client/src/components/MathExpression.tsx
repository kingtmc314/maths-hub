import katex from "katex";
import "katex/dist/katex.min.css";
import { useMemo } from "react";

interface MathExpressionProps {
  latex: string;
  display?: boolean;
  className?: string;
  ariaLabel?: string;
}

interface MathExpressionListProps {
  expressions: string[];
  className?: string;
}

export function MathExpressionList({
  expressions,
  className = "",
}: MathExpressionListProps) {
  return (
    <span className={["math-expression-list", className].filter(Boolean).join(" ")}>
      {expressions.map((latex, index) => (
        <span className="math-expression-list-item" key={`${index}-${latex}`}>
          <MathExpression latex={latex} className="math-expression-list-formula" />
          {index < expressions.length - 1 && (
            <span className="math-expression-list-separator" aria-hidden={true}>,</span>
          )}
        </span>
      ))}
    </span>
  );
}

export default function MathExpression({
  latex,
  display = false,
  className = "",
  ariaLabel,
}: MathExpressionProps) {
  const html = useMemo(
    () =>
      katex.renderToString(latex || "\\text{—}", {
        throwOnError: false,
        displayMode: display,
        strict: "ignore",
      }),
    [display, latex],
  );

  return (
    <span
      aria-label={ariaLabel}
      className={["math-expression", className].filter(Boolean).join(" ")}
      dangerouslySetInnerHTML={{ __html: html }}
    />
  );
}
