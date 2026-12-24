import { ArrowRight, CheckCircle2, Sparkles } from "lucide-react";
import { useState } from "react";
import { getCopy } from "@/lib/copy";
import type { Locale } from "@/lib/locale";
import { latexForInput } from "@/lib/linear-programming";
import { problemTemplates, type ProblemTemplate, type TemplateCategory } from "@/lib/problem-templates";
import MathExpression from "./MathExpression";

interface LibraryProps {
  locale: Locale;
  selectedId: string | null;
  onLoad: (template: ProblemTemplate) => void;
}

export default function TemplateLibrary({ locale, selectedId, onLoad }: LibraryProps) {
  const [category, setCategory] = useState<TemplateCategory | "all">("all");
  const copy = getCopy(locale);
  const filtered = problemTemplates.filter(template => category === "all" || template.category === category);
  return (
    <section className="preset-section template-library" id="templates" aria-label={copy.presets.title}>
      <p className="eyebrow">{copy.presets.kicker}</p>
      <h2>{copy.presets.title}</h2>
      <p className="template-library-lead">{copy.presets.description}</p>
      <div className="template-filters" role="group" aria-label={copy.presets.kicker}>
        {(["all", "profit", "cost", "allocation"] as const).map(key => <button key={key} className={key === category ? "is-active" : ""} aria-pressed={key === category} onClick={() => setCategory(key)}>{copy.presets[key]}</button>)}
      </div>
      <div className="preset-row">
        {filtered.map(template => {
          const text = template.copy[locale];
          const selected = template.id === selectedId;
          return <button className={`preset-card template-card ${selected ? "is-selected" : ""}`} key={template.id} data-template-id={template.id} onClick={() => onLoad(template)} aria-label={`${copy.presets.load}: ${text.title}`}>
            <span><Sparkles size={14} />{template.optimisation === "max" ? copy.solution.maximise : copy.solution.minimise} · {copy.presets.constraints(template.constraints.length)}</span>
            <strong>{text.title}</strong>
            <small>{text.subtitle}</small>
            <MathExpression latex={latexForInput(template.objective)} className="template-objective-preview" />
            <span className="template-load-label">{selected ? <CheckCircle2 size={14} /> : <ArrowRight size={14} />}{selected ? copy.presets.loaded : copy.presets.load}</span>
          </button>;
        })}
      </div>
      <p className="template-replace-note">{copy.presets.replace}</p>
    </section>
  );
}

export function TemplateContext({ template, locale, edited }: { template: ProblemTemplate; locale: Locale; edited: boolean }) {
  const copy = getCopy(locale).presets;
  const text = template.copy[locale];
  return (
    <details className="template-context" key={template.id} open>
      <summary>{copy.current} · {text.title}<span>{copy.context}</span></summary>
      {edited && <p className="template-edited-note" role="status">{copy.edited}</p>}
      <p className="template-scenario">{text.scenario}</p>
      <div className="template-variable-definitions"><span><MathExpression latex="x" />: {text.variables[0]}</span><span><MathExpression latex="y" />: {text.variables[1]}</span></div>
      <ul className="template-reasons">
        {template.constraints.map((constraint, index) => <li key={`${constraint}-${index}`}><MathExpression latex={latexForInput(constraint)} /><span>{text.constraintReasons[index]}</span></li>)}
      </ul>
      <p className="template-teaching-note">{text.teachingNote}</p>
      <p className="template-domain-note">{template.discrete ? copy.discrete : copy.continuous}</p>
    </details>
  );
}
