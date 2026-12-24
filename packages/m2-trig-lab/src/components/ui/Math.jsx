import katex from 'katex';
import { useMemo } from 'react';

export function Tex({ tex, display = false, className = '', blockClassName = '' }) {
  const html = useMemo(() => {
    try {
      return katex.renderToString(tex, {
        displayMode: display,
        throwOnError: false,
        strict: 'ignore',
        output: 'html',
        trust: false,
      });
    } catch (err) {
      console.warn('[katex]', tex, err);
      return `<code>${String(tex)}</code>`;
    }
  }, [tex, display]);

  if (display) {
    return (
      <div
        className={`katex-block ${blockClassName}`}
        // KaTeX output is generated locally from a trusted string.
        dangerouslySetInnerHTML={{ __html: html }}
      />
    );
  }
  return <span className={className} dangerouslySetInnerHTML={{ __html: html }} />;
}

export function Formula({ tex, note, className = '' }) {
  return (
    <div className={`formula-block ${className}`}>
      <Tex tex={tex} display />
      {note ? <div className="mt-1 text-[11.5px] leading-relaxed text-graphite">{note}</div> : null}
    </div>
  );
}
