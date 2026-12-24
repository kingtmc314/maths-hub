import { useEffect, useMemo, useState } from 'react';
import { Check, Copy } from 'lucide-react';
import katex from 'katex';
import 'katex/dist/katex.min.css';
import './MathFormula.css';
import type { Language } from '../App';

type Props = {
  latex: string;
  lang: Language;
  label: string;
  description?: string;
  accent?: 'emerald' | 'amber' | 'indigo' | 'violet';
  compact?: boolean;
};

export function InlineMath({ latex, className = '' }: { latex: string; className?: string }) {
  const html = useMemo(
    () =>
      katex.renderToString(latex, {
        displayMode: false,
        output: 'htmlAndMathml',
        throwOnError: false,
        trust: false,
      }),
    [latex],
  );
  return <span className={`inline-math ${className}`} dangerouslySetInnerHTML={{ __html: html }} />;
}

export function BlockMath({ latex, className = '' }: { latex: string; className?: string }) {
  const html = useMemo(
    () =>
      katex.renderToString(latex, {
        displayMode: true,
        output: 'htmlAndMathml',
        throwOnError: false,
        trust: false,
      }),
    [latex],
  );
  return <div className={`math-render ${className}`} dangerouslySetInnerHTML={{ __html: html }} />;
}

export default function MathFormula({ latex, lang, label, description, accent = 'emerald', compact = false }: Props) {
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState(false);
  const html = useMemo(
    () =>
      katex.renderToString(latex, {
        displayMode: true,
        output: 'htmlAndMathml',
        throwOnError: false,
        trust: false,
      }),
    [latex],
  );
  useEffect(() => {
    setCopied(false);
    setError(false);
  }, [latex]);
  const zh = lang === 'zh';

  async function copyLatex() {
    try {
      if (!navigator.clipboard?.writeText) throw new Error('Clipboard unavailable');
      await navigator.clipboard.writeText(latex);
      setCopied(true);
      setError(false);
    } catch {
      setError(true);
      setCopied(false);
    }
  }

  return (
    <div className={`math-formula math-accent-${accent}${compact ? ' math-formula-compact' : ''}`}>
      <div className="math-formula-top">
        <strong>{label}</strong>
        <button
          type="button"
          className="math-copy"
          onClick={copyLatex}
          aria-label={`${zh ? '複製 LaTeX 公式' : 'Copy LaTeX formula'}: ${label}`}
        >
          {copied ? <Check size={11} /> : <Copy size={11} />}{' '}
          {copied ? (zh ? '已複製' : 'Copied') : zh ? '複製 LaTeX' : 'Copy LaTeX'}
        </button>
      </div>
      {description && <p>{description}</p>}
      <div className="math-render" dangerouslySetInnerHTML={{ __html: html }} />
      <details className="math-source">
        <summary>{zh ? '查看 LaTeX 原碼' : 'View LaTeX source'}</summary>
        <pre>
          <code>{latex}</code>
        </pre>
      </details>
      {error && (
        <span className="math-copy-error" role="status">
          {zh ? '無法自動複製，請展開原碼並手動複製。' : 'Could not access the clipboard. Open the source and copy it manually.'}
        </span>
      )}
    </div>
  );
}
