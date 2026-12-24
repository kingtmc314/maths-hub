import { Crosshair, RotateCcw } from "lucide-react";
import { useEffect, useId, useState } from "react";
import MathExpression from "./MathExpression";
import { getCopy } from "@/lib/copy";
import type { Locale } from "@/lib/locale";
import type { Rational, SolveResult } from "@/lib/linear-programming";
import { equalRational, evaluateExpression, formatRational, latexForExpression, latexRational, parseRational } from "@/lib/linear-programming";
import { interpolateLevel, levelPosition, objectiveIntercepts } from "@/lib/objective-level";

interface ObjectiveLevelControlsProps {
  result: SolveResult;
  locale: Locale;
  objectiveName: string;
  level: Rational;
  range: { min: Rational; max: Rational };
  visible: boolean;
  movable: boolean;
  offscreen: boolean;
  modelKey: string;
  onVisible: (visible: boolean) => void;
  onChange: (value: Rational) => void;
  onReset: () => void;
}

export default function ObjectiveLevelControls({
  result, locale, objectiveName, level, range, visible, movable, offscreen, modelKey,
  onVisible, onChange, onReset,
}: ObjectiveLevelControlsProps) {
  const copy = getCopy(locale).graph;
  const [draft, setDraft] = useState(formatRational(level));
  const [error, setError] = useState(false);
  const inputId = useId();
  useEffect(() => {
    setDraft(formatRational(level));
    setError(false);
  }, [level.numerator, level.denominator, modelKey]);

  const atOptimum = equalRational(level, result.optimum?.value);
  const valid = result.isReady && Boolean(result.objective);
  const status = !valid ? copy.invalid
    : !result.isFeasible ? (movable ? copy.infeasible : copy.constantInfeasible)
    : !movable ? copy.constant
    : result.objectiveUnbounded ? copy.unbounded
    : atOptimum ? (result.optimum?.multiple ? copy.multipleOptimum : copy.atOptimum)
    : copy.notOptimum;
  const intercepts = movable && result.objective
    ? objectiveIntercepts(result.objective, result.variables, level) : [];
  const selectLevel = (value: Rational) => {
    setDraft(formatRational(value));
    setError(false);
    onChange(value);
  };

  return (
    <section className="objective-controls" aria-label={copy.objective}>
      <div className="objective-control-heading">
        <strong><i />{copy.objective}</strong>
        <label className="objective-visibility"><input type="checkbox" checked={visible} onChange={event => onVisible(event.target.checked)} disabled={!valid || !movable} />{copy.showObjective}</label>
      </div>
      {result.objective && <div className="objective-equation"><MathExpression latex={`${objectiveName} = ${latexForExpression(result.objective)}${movable ? ` = ${latexRational(level)}` : ""}`} /></div>}
      <p className="objective-instruction">{!valid ? copy.invalid : movable ? copy.levelHelp : copy.constant}</p>
      <div className="objective-value-form">
        <label htmlFor={inputId}><MathExpression latex={objectiveName} /> · {copy.level}</label>
        <form onSubmit={event => {
          event.preventDefault();
          const parsed = parseRational(draft.replace(/\s+/g, "").replace(/−/g, "-"));
          if (!parsed) { setError(true); return; }
          selectLevel(parsed);
        }}>
          <input id={inputId} value={draft} onChange={event => { setDraft(event.target.value); setError(false); }} aria-label={copy.exactInput} aria-invalid={error} aria-describedby={error ? `${inputId}-error` : undefined} disabled={!valid || !movable} spellCheck={false} autoComplete="off" />
          <button type="submit" disabled={!valid || !movable}>{copy.apply}</button>
        </form>
        {error && <small className="objective-input-error" id={`${inputId}-error`} role="alert">{copy.inputError}</small>}
      </div>
      <label className="objective-slider-label">
        <span>{copy.level}</span>
        <input type="range" min="0" max="1000" step="1" value={levelPosition(level, range.min, range.max)} onChange={event => selectLevel(interpolateLevel(range.min, range.max, Number(event.target.value)))} aria-label={copy.levelAria} aria-valuetext={`${objectiveName} = ${formatRational(level)}`} disabled={!valid || !movable} />
      </label>
      <div className="objective-slider-limits"><MathExpression latex={latexRational(range.min)} /><MathExpression latex={latexRational(range.max)} /></div>
      <div className="objective-buttons">
        <button onClick={() => { setDraft(formatRational(level)); setError(false); onReset(); }} disabled={!valid || !movable}><RotateCcw size={13} />{copy.resetLevel}</button>
        <button onClick={() => result.optimum && selectLevel(result.optimum.value)} disabled={!valid || !movable || !result.optimum}><Crosshair size={13} />{copy.toOptimum}</button>
      </div>
      {result.objective && result.vertices.length > 0 && <div className="objective-vertex-levels" role="group" aria-label={copy.vertexLevels}>
        {result.vertices.map((point, index) => {
          const value = evaluateExpression(result.objective!, point, result.variables);
          return <button key={`${point.exactX.numerator}/${point.exactX.denominator}:${point.exactY.numerator}/${point.exactY.denominator}`} className={equalRational(value, level) ? "is-current" : ""} aria-pressed={equalRational(value, level)} disabled={!movable} onClick={() => selectLevel(value)}><MathExpression latex={`${String.fromCharCode(65 + index)}:\\;${objectiveName}=${latexRational(value)}`} /></button>;
        })}
      </div>}
      {intercepts.length > 0 && <div className="objective-intercepts" aria-label={copy.intercepts}>
        <strong>{copy.intercepts}</strong>
        {intercepts.map(({ axis, point }) => <span key={axis}><MathExpression latex={`${axis === "x" ? "I_1" : "I_2"}=\\left(${latexRational(point.exactX)},\\,${latexRational(point.exactY)}\\right)`} /></span>)}
      </div>}
      <p className={`objective-status ${atOptimum && valid && movable ? "is-optimal" : ""}`} role="status">{status}</p>
      {visible && movable && offscreen && <p className="objective-offscreen">{copy.offscreen}</p>}
      {movable && <p className="objective-step-help">{copy.stepHelp}</p>}
    </section>
  );
}
