import { Lightbulb } from 'lucide-react';
import type { EvalStep, Lang } from '../lib/mathEngine';
import KatexRenderer from './KatexRenderer';

export function IntuitionTip({
  title,
  body,
  formula,
  lang,
}: {
  title?: string;
  body: string;
  formula?: string;
  lang: Lang;
}) {
  return (
    <aside className="intuition-card" aria-label={lang === 'zh' ? '直覺提示' : 'Intuition Tip'}>
      <div className="intuition-head">
        <span className="intuition-icon" aria-hidden="true">
          <Lightbulb size={15} />
        </span>
        <strong>{title ?? (lang === 'zh' ? '直覺提示' : 'Intuition Tip')}</strong>
      </div>
      <p className="intuition-body">{body}</p>
      {formula && (
        <div className="intuition-formula">
          <KatexRenderer latex={formula} />
        </div>
      )}
    </aside>
  );
}

export function StepDerivationList({
  steps,
  heading,
  lang,
}: {
  steps: EvalStep[];
  heading?: string;
  lang: Lang;
}) {
  if (!steps.length) return null;
  return (
    <section className="steps-card">
      <div className="steps-card-head">
        <span>{heading ?? (lang === 'zh' ? '分步推導（精確運算）' : 'Step-by-Step Exact Derivation')}</span>
        <small>{steps.length} {lang === 'zh' ? '步' : 'steps'}</small>
      </div>
      <ol className="steps-ol">
        {steps.map((s, idx) => (
          <li key={idx} className={`step-row step-accent-${s.accent}`}>
            <span className="step-idx">{idx + 1}</span>
            <div className="step-body">
              <div className="step-title">{s.title}</div>
              <div className="step-math">
                <KatexRenderer display latex={s.latex} />
              </div>
              <p className="step-note">{s.note}</p>
            </div>
          </li>
        ))}
      </ol>
    </section>
  );
}
