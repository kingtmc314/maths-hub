import { useMemo } from 'react';
import katex from 'katex';

interface Props {
  latex: string;
  display?: boolean;
  className?: string;
}

export default function KatexRenderer({ latex, display = false, className = '' }: Props) {
  const html = useMemo(() => {
    const cleaned = display
      ? latex
      : latex.replace(/^\\displaystyle\s+/, '');
    try {
      return katex.renderToString(cleaned, {
        displayMode: display,
        throwOnError: false,
        strict: false,
        trust: false,
      });
    } catch {
      return '';
    }
  }, [latex, display]);

  if (!html) {
    return <span className={className}>{latex}</span>;
  }

  return (
    <span
      className={`katex-wrap ${display ? 'katex-wrap-display' : 'katex-wrap-inline'} ${className}`.trim()}
      dangerouslySetInnerHTML={{ __html: html }}
    />
  );
}
