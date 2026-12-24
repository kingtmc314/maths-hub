import { ArrowRight, Check, SlidersHorizontal, X } from "lucide-react";
import MathExpression from "./MathExpression";
import { parameterCopy } from "@/lib/parameter-copy";
import type { Locale } from "@/lib/locale";
import {
  addRational, compareRational, divideRational, equalRational, formatRational, latexRational, multiplyRational,
  parseRational, pointLatex, rational, rationalToNumber, subtractRational, variableLatex,
  type Optimisation, type Rational, type SolveResult,
} from "@/lib/linear-programming";
import {
  evaluateParametricAtPoint, latexAffine,
  type InverseResult, type ParametricObjective,
} from "@/lib/parametric-objective";

export function exactDraft(value: string) {
  return parseRational(value.replace(/\s+/g, "").replace(/−/g, "-"));
}

interface ParameterInputsProps {
  locale: Locale;
  parameter: string;
  onParameter: (value: string) => void;
  value: string;
  onValue: (value: string) => void;
  target: string;
  onTarget: (value: string) => void;
  onExample: () => void;
}

export function ParameterInputs({ locale, parameter, onParameter, value, onValue, target, onTarget, onExample }: ParameterInputsProps) {
  const copy = parameterCopy(locale);
  const parsed = exactDraft(value);
  const parsedTarget = exactDraft(target);
  const outside = parsed && (compareRational(parsed, rational(-10n)) < 0 || compareRational(parsed, rational(10n)) > 0);
  const sliderValue = parsed ? Math.max(0, Math.min(200, Math.round(rationalToNumber(parsed) * 10 + 100))) : 100;
  return <section className="parameter-inputs" aria-label={copy.parametric}>
    <div className="parameter-lead"><SlidersHorizontal size={15} /><strong>{copy.parametric}</strong><button onClick={onExample}>{copy.example}</button></div>
    <p className="parameter-scope">{copy.scope}</p>
    <label className="parameter-field"><span>{copy.parameter}</span><input value={parameter} onChange={event => onParameter(event.target.value)} aria-label={copy.parameter} autoComplete="off" spellCheck={false} /><small>{copy.parameterHelp}</small></label>
    <label className="parameter-field"><span>{copy.fixedValue}</span><input value={target} onChange={event => onTarget(event.target.value)} aria-label={copy.fixedValue} aria-invalid={!parsedTarget} spellCheck={false} autoComplete="off" /><small>{parsedTarget ? copy.fixedHelp : copy.targetError}</small></label>
    <label className="parameter-field"><span>{copy.parameterValue} <MathExpression latex={variableLatex(parameter || "a")} /></span><input value={value} onChange={event => onValue(event.target.value)} aria-label={copy.parameterValue} aria-invalid={!parsed} autoComplete="off" spellCheck={false} /><small>{!parsed ? copy.valueError : outside ? copy.outside : copy.sliderNote}</small></label>
    <label className="parameter-slider"><span>{copy.slider}</span><input type="range" min="0" max="200" step="1" value={sliderValue} onChange={event => onValue(formatRational(rational(BigInt(Number(event.target.value) - 100), 10n)))} aria-label={copy.slider} aria-valuetext={`${parameter} = ${parsed ? formatRational(parsed) : "—"}`} /></label>
    <div className="parameter-slider-limits"><span>−10</span><span>10</span></div>
  </section>;
}

interface ParameterAnalysisProps {
  locale: Locale;
  model: ParametricObjective | null;
  inverse: InverseResult | null;
  geometry: SolveResult;
  target: Rational | null;
  optimisation: Optimisation;
  currentValue: Rational | null;
  onValue: (value: string) => void;
}

function solutionLatex(inverse: InverseResult, parameter: string) {
  const name = variableLatex(parameter);
  if (inverse.status === "all") return `${name}\\in\\mathbb{R}`;
  if (inverse.status === "points") return `${name}\\in\\left\\{${inverse.values.map(latexRational).join(",\\,")}\\right\\}`;
  if (inverse.status !== "interval") return "\\varnothing";
  if (inverse.lower && inverse.upper) return `${latexRational(inverse.lower)}\\le ${name}\\le ${latexRational(inverse.upper)}`;
  if (inverse.lower) return `${name}\\ge ${latexRational(inverse.lower)}`;
  if (inverse.upper) return `${name}\\le ${latexRational(inverse.upper)}`;
  return `${name}\\in\\mathbb{R}`;
}

export function ParameterAnalysis({ locale, model, inverse, geometry, target, optimisation, currentValue, onValue }: ParameterAnalysisProps) {
  const copy = parameterCopy(locale);
  const status = !inverse ? copy.draft : inverse.status === "points" ? (inverse.values.length === 1 ? copy.unique : copy.multiple) : copy[inverse.status];
  const accepted = inverse && ["points", "interval", "all"].includes(inverse.status);
  const values = inverse?.status === "points" ? inverse.values : inverse?.status === "interval" ? [inverse.lower, inverse.upper].filter((item): item is Rational => item !== null) : inverse?.status === "all" ? [rational(0n)] : [];
  const uniqueValues = values.filter((value, index) => values.findIndex(other => equalRational(other, value)) === index);
  return <section className="parameter-analysis" aria-label={copy.inverse}>
    <p className="eyebrow">{copy.inverseKicker}</p><h3>{copy.inverse}</h3><p>{copy.live}</p>
    {model && <p className="parameter-decision-note">{copy.decisionLabel}: <MathExpression latex={geometry.variables.map(variableLatex).join(",\\,")} /> · {copy.parameter}: <MathExpression latex={variableLatex(model.parameter)} /></p>}
    {target && <div className="parameter-target-chip">{copy.target} <MathExpression latex={`K=${latexRational(target)}`} /></div>}
    <div className={`parameter-result ${accepted ? "is-solved" : ""}`} role="status"><strong>{status}</strong>{model && inverse && accepted && <MathExpression latex={solutionLatex(inverse, model.parameter)} />}</div>
    {model && uniqueValues.length > 0 && <div className="parameter-candidate-buttons">{uniqueValues.map(value => <button key={formatRational(value)} onClick={() => onValue(formatRational(value))} aria-pressed={equalRational(currentValue ?? undefined, value)}><MathExpression latex={`${variableLatex(model.parameter)}=${latexRational(value)}`} /><span>{copy.apply} <ArrowRight size={12} /></span></button>)}</div>}
    {model && target && geometry.isReady && geometry.isFeasible && geometry.vertices.length > 0 && <>
      <p className="parameter-proof">{optimisation === "max" ? copy.ruleMax : copy.ruleMin}</p>
      <details className="parameter-derivation"><summary>{copy.candidate}</summary>
        <p>{copy.affineTable}</p>
        {geometry.vertices.map((point, index) => {
          const affine = evaluateParametricAtPoint(model, point, geometry.variables);
          const candidate = affine.slope.numerator === 0n ? null : divideRational(subtractRational(target, affine.intercept), affine.slope);
          const included = Boolean(candidate && inverse?.values.some(v => equalRational(v, candidate)));
          const vLabel = index < 26 ? String.fromCharCode(65 + index) : `V_{${index + 1}}`;
          return <div className="parameter-vertex-derivation" key={index}>
            <MathExpression latex={`${vLabel}${pointLatex(point)}:\\quad ${latexAffine(affine, model.parameter)}`} />
            {candidate ? <><MathExpression latex={`${latexAffine(affine, model.parameter)}=${latexRational(target)}\\Rightarrow ${variableLatex(model.parameter)}=${latexRational(candidate)}`} /><small className={included ? "candidate-accepted" : "candidate-rejected"}>{included ? <Check size={12} /> : <X size={12} />}{locale === "en" ? (included ? "All vertex & ray bounds satisfied" : "Rejected: violates a vertex or recession bound") : (included ? "符合所有頂點及無界方向界限" : "不接納：違反頂點或無界方向界限")}</small></> : <small>{equalRational(affine.intercept, target) ? copy.identity : copy.noEquality}</small>}
          </div>;
        })}
      </details><p className="parameter-proof">{copy.verify}</p>
    </>}
  </section>;
}
