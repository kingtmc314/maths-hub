import {
  AlertCircle,
  ArrowRight,
  BookOpen,
  Check,
  CheckCircle2,
  ChevronRight,
  Clock3,
  Crosshair,
  FlaskConical,
  Grid2X2,
  Languages,
  LayoutGrid,
  Lightbulb,
  ListOrdered,
  Maximize2,
  Play,
  Plus,
  RotateCcw,
  Sparkles,
  Target,
  TimerReset,
  Trash2,
  X,
} from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import CoordinateGraph, { vertexNameLatex } from "@/components/CoordinateGraph";
import MathExpression, { MathExpressionList } from "@/components/MathExpression";
import TemplateLibrary, { TemplateContext } from "@/components/TemplateLibrary";
import { ParameterAnalysis, ParameterInputs, exactDraft } from "@/components/ParametricPanel";
import { parameterCopy } from "@/lib/parameter-copy";
import { inverseExtremum, numericObjectiveInput, parseParametricObjective } from "@/lib/parametric-objective";
import { getCopy } from "@/lib/copy";
import { classicPreset, problemTemplates, type WorkspacePreset, type ProblemTemplate } from "@/lib/problem-templates";
import {
  constraintsEquivalent,
  equalRational,
  evaluateExpression,
  formatRational,
  latexForExpression,
  latexForInput,
  latexRational,
  objectiveLabel,
  parseConstraint,
  parseConstraints,
  parseObjective,
  pointLatex,
  rational,
  rationalToNumber,
  solveLinearProgram,
  type Optimisation,
  variableLatex,
} from "@/lib/linear-programming";
import type { Locale } from "@/lib/locale";

type Mode = "explore" | "guide" | "challenge";
type RightTab = "optimum" | "parametric" | "steps";
type DrawerKind = null | "templates" | "dse";
type InputTarget = { kind: "objective" } | { kind: "constraint"; index: number };

const formulaKeys = ["x", "y", "α", "β", "+", "−", "(", ")", "≤", "≥", "<", ">", "="];

function initialLocale(): Locale {
  if (typeof window === "undefined") return "zh-HK";
  const requested = new URLSearchParams(window.location.search).get("lang");
  if (requested === "en") return "en";
  try {
    return window.localStorage.getItem("linspace-locale") === "en" ? "en" : "zh-HK";
  } catch {
    return "zh-HK";
  }
}

function normaliseForCheck(value: string) {
  return value.replace(/\s+/g, "").replace(/−/g, "-").replace(/≤/g, "<=").replace(/≥/g, ">=").toLowerCase();
}

function tokenAriaLabel(token: string, locale: Locale) {
  const labels: Record<string, [string, string]> = {
    x: ["插入 x", "Insert x"],
    y: ["插入 y", "Insert y"],
    α: ["插入 α", "Insert α"],
    β: ["插入 β", "Insert β"],
    "+": ["插入加號", "Insert plus"],
    "−": ["插入減號", "Insert minus"],
    "≤": ["插入小於或等於", "Insert ≤"],
    "≥": ["插入大於或等於", "Insert ≥"],
    "<": ["插入嚴格小於", "Insert <"],
    ">": ["插入嚴格大於", "Insert >"],
    "=": ["插入等號", "Insert ="],
    "(": ["插入左括號", "Insert ("],
    ")": ["插入右括號", "Insert )"],
  };
  return labels[token]?.[locale === "en" ? 1 : 0] ?? (locale === "en" ? `Insert ${token}` : `插入 ${token}`);
}

/** Canonical constraint equivalence verification for GuidedPractice */
export function checkGuidedConstraints(input: string, locale: Locale): boolean {
  const expectedRaw = ["x + y <= 8", "2x + y <= 12", "x >= 0", "y >= 0"];
  const expected = expectedRaw.map(item => {
    const parsed = parseConstraint(item, locale);
    if ("error" in parsed) throw new Error(parsed.error);
    return parsed;
  });
  const submitted = input
    .split(/[;\n]/)
    .map(value => value.trim())
    .filter(Boolean)
    .flatMap(value => {
      const parsed = parseConstraints(value, locale);
      return "error" in parsed ? [] : parsed;
    });
  return expected.every(req =>
    submitted.some(candidate => constraintsEquivalent(candidate, req, ["x", "y"]))
  );
}

function GuidedPractice({ onLoad, locale }: { onLoad: () => void; locale: Locale }) {
  const [answers, setAnswers] = useState({
    objective: "",
    inequalities: "",
    vertices: "",
    conclusion: "",
  });
  const [checked, setChecked] = useState(false);
  const copy = getCopy(locale).guide;

  const checks = useMemo(() => {
    const objective = parseObjective(answers.objective);
    const targetOk = Boolean(
      objective &&
      rationalToNumber(objective.coefficients.x ?? { numerator: 0n, denominator: 1n }) === 5 &&
      rationalToNumber(objective.coefficients.y ?? { numerator: 0n, denominator: 1n }) === 3 &&
      objective.constant.numerator === 0n,
    );
    const constraintOk = checkGuidedConstraints(answers.inequalities, locale);
    const vertexOk = ["(0,0)", "(6,0)", "(4,4)", "(0,8)"].every(point => normaliseForCheck(answers.vertices).includes(point));
    const conclusionText = normaliseForCheck(answers.conclusion);
    const conclusionOk = /32/.test(conclusionText) && /\(?4,4\)?/.test(conclusionText);
    return [targetOk, constraintOk, vertexOk, conclusionOk];
  }, [answers, locale]);

  const complete = checks.filter(Boolean).length;

  const field = (key: keyof typeof answers, index: number) => {
    const definition = copy.fields[index];
    return (
      <label className={`practice-field ${checked ? (checks[index] ? "is-correct" : "is-review") : ""}`}>
        <span className="practice-label"><b>{index + 1}</b>{definition.label}</span>
        <input
          value={answers[key]}
          onChange={event => setAnswers(current => ({ ...current, [key]: event.target.value }))}
          placeholder={definition.placeholder}
        />
        <small>{checked && !checks[index] ? `${copy.hintPrefix}${definition.hint}` : definition.hint}</small>
        {checked && (
          <span className="field-status">
            {checks[index] ? <><Check size={14} /> {copy.correct}</> : <><AlertCircle size={14} /> {copy.tryAgain}</>}
          </span>
        )}
      </label>
    );
  };

  return (
    <div className="lp-single-pane-wrap">
      <section className="practice-card elevated-card">
        <div className="section-lead compact-lead">
          <div>
            <p className="eyebrow">{copy.kicker}</p>
            <h2>{copy.title}</h2>
            <p>{copy.description}</p>
          </div>
          <button type="button" className="secondary-button" onClick={onLoad}><Crosshair size={16} /> {copy.load}</button>
        </div>
        <div className="practice-grid">
          {field("objective", 0)}
          {field("inequalities", 1)}
          {field("vertices", 2)}
          {field("conclusion", 3)}
        </div>
        <div className="practice-footer">
          <div className="progress-note"><span style={{ width: `${complete * 25}%` }} /> {copy.progress(complete)}</div>
          <button type="button" className="primary-button" onClick={() => setChecked(true)}><CheckCircle2 size={17} /> {copy.check}</button>
        </div>
        {checked && (
          <div className="model-solution">
            <span className="solution-check"><Sparkles size={16} /> {copy.modelSolution}</span>
            <p>
              {copy.solutionBefore} <MathExpression latex="x" />{locale === "zh-HK" ? "、" : " and "}<MathExpression latex="y" /> {copy.solutionMiddle} <MathExpression latex="P=5x+3y" /> {copy.solutionAfter} <MathExpressionList expressions={["x+y\\le8", "2x+y\\le12", "x\\ge0", "y\\ge0"]} />{copy.solutionTail} <MathExpressionList expressions={["(0,0)", "(6,0)", "(4,4)", "(0,8)"]} />{locale === "zh-HK" ? "，" : ". "}<MathExpression latex="P(4,4)=32" />{locale === "zh-HK" ? " 最大" : " is the largest value"}{copy.solutionEnd}
            </p>
          </div>
        )}
      </section>
    </div>
  );
}

function ChallengePanel({ onLoad, locale }: { onLoad: () => void; locale: Locale }) {
  const [seconds, setSeconds] = useState(300);
  const [running, setRunning] = useState(false);
  const [formulaChoice, setFormulaChoice] = useState("");
  const [answerChoice, setAnswerChoice] = useState("");
  const [marked, setMarked] = useState(false);
  const [showSolution, setShowSolution] = useState(false);
  const copy = getCopy(locale).challenge;

  useEffect(() => {
    if (seconds === 0 && running) {
      setRunning(false);
      setMarked(true);
      return;
    }
    if (!running || seconds === 0) return;
    const timer = window.setInterval(() => setSeconds(current => Math.max(0, current - 1)), 1000);
    return () => window.clearInterval(timer);
  }, [running, seconds]);

  const reset = () => {
    setSeconds(300);
    setRunning(false);
    setFormulaChoice("");
    setAnswerChoice("");
    setMarked(false);
    setShowSolution(false);
  };
  const score = (formulaChoice === "a" ? 3 : 0) + (answerChoice === "b" ? 3 : 0);
  const time = `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;
  const choicesLocked = !running || marked || seconds === 0;

  return (
    <div className="lp-single-pane-wrap">
      <section className="challenge-card elevated-card">
        <div className="challenge-title-row">
          <div>
            <p className="eyebrow">{copy.kicker}</p>
            <h2>{copy.title}</h2>
          </div>
          <div className={`timer-chip ${seconds < 60 ? "is-urgent" : ""}`} role="timer" aria-label={locale === "zh-HK" ? `剩餘時間：${time}` : `Time remaining: ${time}`}><Clock3 size={16} /> {time}</div>
        </div>
        <p className="challenge-prompt">{copy.promptBefore} <em>x</em>{locale === "zh-HK" ? "、" : " and "}<em>y</em>{copy.promptMiddle} <MathExpression latex="R=4x+3y" />{copy.promptEnd}</p>
        {!running && !marked && (
          <button type="button" className="primary-button start-button" onClick={() => setRunning(true)}><Play size={16} /> {copy.start}</button>
        )}
        <div className="challenge-questions">
          <div className="challenge-question">
            <div className="question-number">01 <span>{copy.modelMarks}</span></div>
            <p>{copy.modelQuestion}</p>
            <div className="choice-row">
              <button type="button" className={`choice ${formulaChoice === "a" ? "is-selected" : ""}`} aria-pressed={formulaChoice === "a"} onClick={() => setFormulaChoice("a")} disabled={choicesLocked}>A. <MathExpressionList expressions={["x+y\\le7", "2x+y\\le10", "x\\ge0", "y\\ge0"]} /></button>
              <button type="button" className={`choice ${formulaChoice === "b" ? "is-selected" : ""}`} aria-pressed={formulaChoice === "b"} onClick={() => setFormulaChoice("b")} disabled={choicesLocked}>B. <MathExpressionList expressions={["x+y\\le10", "2x+y\\le7", "x\\ge0", "y\\ge0"]} /></button>
            </div>
          </div>
          <div className="challenge-question">
            <div className="question-number">02 <span>{copy.vertexMarks}</span></div>
            <p>{copy.vertexQuestion}</p>
            <div className="choice-row">
              <button type="button" className={`choice ${answerChoice === "a" ? "is-selected" : ""}`} aria-pressed={answerChoice === "a"} onClick={() => setAnswerChoice("a")} disabled={choicesLocked}>A. <MathExpressionList expressions={["(5,0)", "R=20"]} /></button>
              <button type="button" className={`choice ${answerChoice === "b" ? "is-selected" : ""}`} aria-pressed={answerChoice === "b"} onClick={() => setAnswerChoice("b")} disabled={choicesLocked}>B. <MathExpressionList expressions={["(3,4)", "R=24"]} /></button>
              <button type="button" className={`choice ${answerChoice === "c" ? "is-selected" : ""}`} aria-pressed={answerChoice === "c"} onClick={() => setAnswerChoice("c")} disabled={choicesLocked}>C. <MathExpressionList expressions={["(0,7)", "R=21"]} /></button>
            </div>
          </div>
        </div>
        <div className="challenge-footer">
          <button type="button" className="text-button" onClick={reset}><TimerReset size={16} /> {copy.reset}</button>
          <div className="challenge-actions">
            <button type="button" className="secondary-button" onClick={onLoad}><Crosshair size={16} /> {copy.verify}</button>
            <button type="button" className="primary-button" onClick={() => { setRunning(false); setMarked(true); }} disabled={!running || !formulaChoice || !answerChoice}>{copy.submit} <ArrowRight size={16} /></button>
          </div>
        </div>
        {marked && (
          <div className="challenge-result">
            <div><span className="result-score">{score}</span><span>/6</span><p>{score === 6 ? copy.perfect : copy.review}</p></div>
            <button type="button" className="text-button" aria-expanded={showSolution} aria-controls="challenge-model-solution" onClick={() => setShowSolution(current => !current)}>{showSolution ? copy.hideSolution : copy.showSolution} <ChevronRight size={16} /></button>
          </div>
        )}
        {showSolution && <p id="challenge-model-solution" className="challenge-solution">{copy.solutionBefore} <MathExpressionList expressions={["x\\ge0", "y\\ge0"]} />{copy.solutionMiddle} <MathExpressionList expressions={["(0,0)", "(5,0)", "(3,4)", "(0,7)"]} />{copy.solutionAfter} <MathExpression latex="R=4x+3y" /> {copy.solutionEnd} <MathExpressionList expressions={["x=3", "y=4"]} />{copy.solutionFinal}</p>}
      </section>
    </div>
  );
}

export default function Home() {
  const [locale, setLocale] = useState<Locale>(initialLocale);
  const [mode, setMode] = useState<Mode>("explore");
  const [rightTab, setRightTab] = useState<RightTab>("optimum");
  const [drawer, setDrawer] = useState<DrawerKind>(null);
  const [integerMode, setIntegerMode] = useState(false);

  const [objective, setObjective] = useState(classicPreset.objective);
  const [optimisation, setOptimisation] = useState<Optimisation>(classicPreset.optimisation);
  const [constraints, setConstraints] = useState(classicPreset.constraints);
  const [activeTarget, setActiveTarget] = useState<InputTarget>({ kind: "objective" });
  const [activeStep, setActiveStep] = useState(0);
  const [selectedTemplateId, setSelectedTemplateId] = useState<string | null>(null);
  const [workspaceRevision, setWorkspaceRevision] = useState(0);
  const [objectiveType, setObjectiveType] = useState<"numeric" | "parameter">("numeric");
  const [parameterObjective, setParameterObjective] = useState("P = ax + 2y");
  const [parameter, setParameter] = useState("a");
  const [parameterValue, setParameterValue] = useState("3");
  const [fixedTarget, setFixedTarget] = useState("20");

  // Input refs for cursor-aware Formula Pad insertion at exact selectionStart!
  const objectiveInputRef = useRef<HTMLInputElement>(null);
  const constraintInputRefs = useRef<Array<HTMLInputElement | null>>([]);

  const copy = getCopy(locale);
  const paramCopy = parameterCopy(locale);
  const zh = locale === "zh-HK";
  const isParameter = objectiveType === "parameter";

  const parameterModel = useMemo(() => parseParametricObjective(parameterObjective, parameter, locale), [parameterObjective, parameter, locale]);
  const model = "error" in parameterModel ? null : parameterModel;
  const currentParameter = exactDraft(parameterValue);
  const targetValue = exactDraft(fixedTarget);
  const parameterGeometry = useMemo(
    () => solveLinearProgram(model ? numericObjectiveInput(model, rational(0n)) : "?", optimisation, constraints, locale, { integerMode }),
    [model, constraints, optimisation, locale, integerMode]
  );
  const parameterInConstraints = Boolean(model && parameterGeometry.constraints.some(item => item.variables.includes(model.parameter)));
  const inverse = useMemo(
    () => (model && targetValue ? inverseExtremum(model, parameterGeometry, targetValue, optimisation) : null),
    [model, parameterGeometry, targetValue, optimisation]
  );

  const result = useMemo(() => {
    if (!isParameter) return solveLinearProgram(objective, optimisation, constraints, locale, { integerMode });
    const solved = solveLinearProgram(
      model ? numericObjectiveInput(model, currentParameter ?? rational(0n)) : "?",
      optimisation,
      constraints,
      locale,
      { integerMode }
    );
    const error = !model
      ? ("error" in parameterModel ? parameterModel.error : paramCopy.invalid)
      : parameterInConstraints
        ? paramCopy.constraintParameter
        : !currentParameter
          ? paramCopy.valueError
          : null;
    return error ? { ...solved, objective: null, optimum: null, isReady: false, errors: [error, ...solved.errors] } : solved;
  }, [isParameter, objective, optimisation, constraints, locale, integerMode, model, currentParameter?.numerator, currentParameter?.denominator, parameterModel, parameterInConstraints, paramCopy.invalid, paramCopy.constraintParameter, paramCopy.valueError]);

  useEffect(() => {
    if (typeof window === "undefined") return;
    try {
      window.localStorage.setItem("linspace-locale", locale);
    } catch {
      // ignore storage errors
    }
    document.documentElement.lang = locale === "zh-HK" ? "zh-Hant-HK" : "en";
    document.title = locale === "zh-HK" ? "線域 · DSE 線性規劃工作室" : "Linear Lab · HKDSE Linear Programming Studio";
    const url = new URL(window.location.href);
    if (locale === "en") url.searchParams.set("lang", "en");
    else url.searchParams.delete("lang");
    window.history.replaceState({}, "", `${url.pathname}${url.search}${url.hash}`);
  }, [locale]);

  const objectiveName = objectiveLabel(isParameter ? parameterObjective : objective);
  const objectiveLatex = `${objectiveName} = ${latexForExpression(result.objective)}`;
  const variablePairLatex = `${variableLatex(result.variables[0])},\\ ${variableLatex(result.variables[1])}`;
  const extremumLabel = optimisation === "max" ? copy.solution.maximum : copy.solution.minimum;
  const optimumLabel = !result.isReady
    ? copy.solution.incomplete
    : !result.isFeasible
      ? copy.solution.empty
      : result.objectiveUnbounded
        ? copy.solution.objectiveUnbounded
        : result.optimum
          ? extremumLabel
          : copy.solution.waitingInput;

  const selectedTemplate = problemTemplates.find(template => template.id === selectedTemplateId);
  const templateEdited = Boolean(selectedTemplate && (
    isParameter || objective !== selectedTemplate.objective || optimisation !== selectedTemplate.optimisation ||
    constraints.length !== selectedTemplate.constraints.length || constraints.some((value, index) => value !== selectedTemplate.constraints[index])
  ));

  const loadPreset = (preset: WorkspacePreset, templateId: string | null = null) => {
    setObjectiveType("numeric");
    setObjective(preset.objective);
    setConstraints([...preset.constraints]);
    setOptimisation(preset.optimisation);
    setActiveStep(0);
    setActiveTarget({ kind: "objective" });
    setSelectedTemplateId(templateId);
    setWorkspaceRevision(current => current + 1);
    setMode("explore");
    setDrawer(null);
  };
  const loadTemplate = (template: ProblemTemplate) => loadPreset(template, template.id);
  const resetWorkspace = () => loadPreset(classicPreset);

  // Cursor-aware insertion using selectionStart / selectionEnd!
  const insertToken = (token: string) => {
    const inputEl =
      activeTarget.kind === "objective"
        ? objectiveInputRef.current
        : constraintInputRefs.current[activeTarget.index] ?? null;

    const applyInsert = (current: string) => {
      if (inputEl && typeof inputEl.selectionStart === "number") {
        const start = inputEl.selectionStart;
        const end = inputEl.selectionEnd ?? start;
        const nextVal = current.slice(0, start) + token + current.slice(end);
        const nextPos = start + token.length;
        requestAnimationFrame(() => {
          inputEl.focus();
          inputEl.setSelectionRange(nextPos, nextPos);
        });
        return nextVal;
      }
      return `${current}${token}`;
    };

    if (activeTarget.kind === "objective") {
      const setter = isParameter ? setParameterObjective : setObjective;
      setter(applyInsert);
      return;
    }
    setConstraints(current =>
      current.map((value, index) => (index === activeTarget.index ? applyInsert(value) : value))
    );
  };

  const updateConstraint = (index: number, value: string) =>
    setConstraints(current => current.map((item, itemIndex) => (itemIndex === index ? value : item)));

  const dseSteps = [
    { number: "01", title: copy.dse.define, text: copy.dse.defineText(result.variables[0], result.variables[1]), expressions: [variablePairLatex] },
    { number: "02", title: copy.dse.inequalities, text: copy.dse.inequalitiesText(result.constraints.length || 0), expressions: result.constraints.length ? result.constraints.map(item => latexForInput(item.raw)) : [`\\text{${copy.dse.addConstraints}}`] },
    { number: "03", title: copy.dse.graph, text: copy.dse.graphText, expressions: [`a${variableLatex(result.variables[0])}+b${variableLatex(result.variables[1])}\\le c\\Rightarrow${zh ? "\\text{箭號指向 }" : "\\text{arrow toward }"}(-a,-b)`] },
    { number: "04", title: copy.dse.vertices, text: copy.dse.verticesText(result.vertices.length), expressions: result.vertices.length ? result.vertices.map((point, index) => `${vertexNameLatex(index)}${pointLatex(point)}`) : ["\\text{—}"] },
    { number: "05", title: copy.dse.compare, text: copy.dse.compareText, expressions: [objectiveLatex] },
    { number: "06", title: copy.dse.conclude, text: result.optimum ? copy.dse.conclusionText(objectiveName, extremumLabel, formatRational(result.optimum.value)) : copy.dse.exceptionalConclusion, expressions: [result.optimum ? `${objectiveName}_{${optimisation === "max" ? "\\max" : "\\min"}}=${latexForExpression({ coefficients: {}, constant: result.optimum.value, variables: [] })}` : "\\text{—}"] },
  ];

  return (
    <div className="lp-studio-shell">
      {/* Compact 48px Studio Topbar — ZERO pre-workspace Hero bloat! */}
      <header className="lp-topbar">
        <div className="lp-topbar-left">
          <a className="lp-brand" href="#workspace" onClick={e => { e.preventDefault(); setMode("explore"); }}>
            <span className="brand-mark"><i /><i /><i /></span>
            <span className="lp-brand-name">
              {copy.brand.title}
            </span>
          </a>

          <nav className="lp-mode-pills" aria-label={copy.mode.aria}>
            {([
              { key: "explore" as Mode, label: copy.mode.explore.label, icon: FlaskConical },
              { key: "guide" as Mode, label: copy.mode.guide.label, icon: BookOpen },
              { key: "challenge" as Mode, label: copy.mode.challenge.label, icon: Target },
            ]).map(item => {
              const Icon = item.icon;
              return (
                <button
                  key={item.key}
                  type="button"
                  className={`lp-nav-pill ${mode === item.key ? "is-active" : ""}`}
                  aria-pressed={mode === item.key}
                  onClick={() => setMode(item.key)}
                >
                  <Icon size={14} />
                  <span>{item.label}</span>
                </button>
              );
            })}
          </nav>
        </div>

        <div className="lp-topbar-right">
          <button
            type="button"
            className={`lp-drawer-trigger ${drawer === "templates" ? "is-active" : ""}`}
            onClick={() => setDrawer(d => (d === "templates" ? null : "templates"))}
          >
            <LayoutGrid size={14} />
            <span>{zh ? "題庫範本" : "Templates"}</span>
          </button>
          <button
            type="button"
            className={`lp-drawer-trigger ${drawer === "dse" ? "is-active" : ""}`}
            onClick={() => setDrawer(d => (d === "dse" ? null : "dse"))}
          >
            <ListOrdered size={14} />
            <span>{zh ? "DSE 6 步" : "DSE 6-Steps"}</span>
          </button>
          <div className="locale-switch" role="group" aria-label={copy.language.label}>
            <Languages size={13} aria-hidden="true" />
            <button type="button" className={locale === "zh-HK" ? "is-active" : ""} aria-pressed={locale === "zh-HK"} onClick={() => setLocale("zh-HK")}>{copy.language.zh}</button>
            <button type="button" className={locale === "en" ? "is-active" : ""} aria-pressed={locale === "en"} onClick={() => setLocale("en")}>{copy.language.en}</button>
          </div>
          <button type="button" className="lp-reset-btn" onClick={resetWorkspace} title={copy.header.reset} aria-label={copy.header.reset}>
            <RotateCcw size={14} />
          </button>
        </div>
      </header>

      {/* Main Locked 1-Page Studio Area (height: calc(100dvh - 48px)) */}
      <main id="workspace" className="lp-studio-main">
        {mode === "guide" && (
          <GuidedPractice
            locale={locale}
            onLoad={() => loadPreset({ ...classicPreset, objective: "P = 5x + 3y" })}
          />
        )}

        {mode === "challenge" && (
          <ChallengePanel
            locale={locale}
            onLoad={() => loadPreset(problemTemplates.find(template => template.id === "seating")!)}
          />
        )}

        {mode === "explore" && (
          <div className="lp-studio-grid">
            {/* LEFT PANE: Objective + Constraints + Integer Toggle + Formula Pad */}
            <section className="input-panel lp-studio-pane">
              <div className="lp-pane-header">
                <strong>{copy.workspace.inputTitle}</strong>
                <div className="lp-header-badges">
                  <button
                    type="button"
                    className={`lp-int-toggle ${integerMode ? "is-on" : ""}`}
                    aria-pressed={integerMode}
                    onClick={() => setIntegerMode(v => !v)}
                    title={zh ? "限制 x, y 為整數格點 (Integer Programming)" : "Restrict x, y to integer lattice points"}
                  >
                    <Grid2X2 size={13} />
                    <span>{zh ? "整數解 ℤ" : "Integer ℤ"}</span>
                  </button>
                </div>
              </div>

              <div className="lp-pane-scroll">
                {selectedTemplate && <TemplateContext template={selectedTemplate} locale={locale} edited={templateEdited} />}

                {/* Numeric vs Parametric + Max vs Min compact switches */}
                <div className="lp-control-row">
                  <div className="objective-type-switch" role="group" aria-label={paramCopy.switchLabel}>
                    <button
                      type="button"
                      aria-pressed={!isParameter}
                      className={!isParameter ? "is-active" : ""}
                      onClick={() => { setObjectiveType("numeric"); setRightTab("optimum"); }}
                    >
                      {paramCopy.numeric}
                    </button>
                    <button
                      type="button"
                      aria-pressed={isParameter}
                      className={isParameter ? "is-active" : ""}
                      onClick={() => { setObjectiveType("parameter"); setRightTab("parametric"); }}
                    >
                      {paramCopy.parametric}
                    </button>
                  </div>
                  <div className="optimisation-switch" role="group" aria-label={copy.workspace.optimisationAria}>
                    <button type="button" className={optimisation === "max" ? "is-active" : ""} aria-pressed={optimisation === "max"} onClick={() => setOptimisation("max")}><Maximize2 size={13} /> {copy.workspace.maximise}</button>
                    <button type="button" className={optimisation === "min" ? "is-active" : ""} aria-pressed={optimisation === "min"} onClick={() => setOptimisation("min")}><Target size={13} /> {copy.workspace.minimise}</button>
                  </div>
                </div>

                {/* Objective input */}
                <label className="formula-field objective-field">
                  <span>{copy.workspace.objective} <small>{isParameter ? "P = ax + 2y" : copy.workspace.objectiveExample}</small></span>
                  <input
                    ref={objectiveInputRef}
                    value={isParameter ? parameterObjective : objective}
                    onFocus={() => setActiveTarget({ kind: "objective" })}
                    onChange={event => (isParameter ? setParameterObjective : setObjective)(event.target.value)}
                    aria-label={copy.workspace.objectiveAria}
                  />
                  <div className="latex-preview">
                    <MathExpression
                      latex={isParameter ? (model ? latexForInput(parameterObjective) : "\\text{—}") : objectiveLatex}
                      ariaLabel={copy.workspace.objectivePreviewAria}
                    />
                  </div>
                </label>

                {isParameter && (
                  <ParameterInputs
                    locale={locale}
                    parameter={parameter}
                    onParameter={setParameter}
                    value={parameterValue}
                    onValue={setParameterValue}
                    target={fixedTarget}
                    onTarget={setFixedTarget}
                    onExample={() => {
                      setParameter("a");
                      setParameterObjective("P = ax + 2y");
                      setParameterValue("3");
                      setFixedTarget("20");
                      setConstraints([...classicPreset.constraints]);
                      setOptimisation("max");
                      setSelectedTemplateId(null);
                      setActiveStep(0);
                      setWorkspaceRevision(current => current + 1);
                    }}
                  />
                )}

                {/* Constraints */}
                <div className="constraint-header">
                  <span>{copy.workspace.constraints}</span>
                  <small>{zh ? "支援 2(x+y)≤10、0≤x≤10、<、=" : "Supports 2(x+y)≤10, 0≤x≤10, <, ="}</small>
                </div>
                <div className="constraints-list">
                  {constraints.map((constraint, index) => {
                    const parsed = constraint.trim() ? parseConstraints(constraint, locale) : null;
                    const invalid = parsed && "error" in parsed;
                    return (
                      <div className={`constraint-row ${invalid ? "has-error" : ""}`} key={`constraint-${index}`}>
                        <span className="constraint-index">{index + 1}</span>
                        <div>
                          <input
                            ref={el => { constraintInputRefs.current[index] = el; }}
                            value={constraint}
                            onFocus={() => setActiveTarget({ kind: "constraint", index })}
                            onChange={event => updateConstraint(index, event.target.value)}
                            placeholder={copy.workspace.constraintPlaceholder}
                            aria-label={copy.workspace.constraintAria(index + 1)}
                          />
                          {constraint.trim() && !invalid && (
                            <div className="constraint-preview"><MathExpression latex={latexForInput(constraint)} /></div>
                          )}
                          {invalid && <small className="input-error"><AlertCircle size={12} /> {parsed.error}</small>}
                        </div>
                        <button
                          type="button"
                          className="delete-constraint"
                          aria-label={copy.workspace.deleteConstraint(index + 1)}
                          onClick={() => setConstraints(current => current.filter((_, itemIndex) => itemIndex !== index))}
                          disabled={constraints.length === 1}
                        >
                          <Trash2 size={14} />
                        </button>
                      </div>
                    );
                  })}
                </div>
                <button
                  type="button"
                  className="add-constraint"
                  onClick={() => {
                    setConstraints(current => [...current, ""]);
                    setActiveTarget({ kind: "constraint", index: constraints.length });
                  }}
                >
                  <Plus size={14} /> {copy.workspace.addConstraint}
                </button>

                {/* Cursor-Aware Formula Pad */}
                <div className="formula-pad" aria-label={copy.workspace.quickInput}>
                  <span>{copy.workspace.quickInput}</span>
                  <div>
                    {[...formulaKeys, ...(isParameter && /^[a-zα-ω]$/u.test(parameter) ? [parameter] : [])]
                      .filter((key, index, keys) => keys.indexOf(key) === index)
                      .map(key => (
                        <button
                          type="button"
                          key={key}
                          onMouseDown={e => e.preventDefault()}
                          aria-label={tokenAriaLabel(key, locale)}
                          onClick={() => insertToken(key)}
                        >
                          {key}
                        </button>
                      ))}
                  </div>
                </div>

                {result.errors.length > 0 && (
                  <div className="validation-note"><AlertCircle size={15} /><span>{result.errors[0]}</span></div>
                )}
              </div>
            </section>

            {/* CENTER PANE: 1:1 Interactive Graph + Level-Line Dock */}
            <CoordinateGraph
              key={workspaceRevision}
              result={result}
              locale={locale}
              objectiveName={objectiveName}
              optimisation={optimisation}
              fixedObjective={isParameter ? { level: targetValue } : undefined}
              integerMode={integerMode}
            />

            {/* RIGHT PANE: Tabbed Vertices & Optimum / Parametric / Steps */}
            <aside className="solution-panel lp-studio-pane">
              <div className="lp-pane-header lp-right-tabs-header">
                <div className="lp-right-tabs" role="tablist">
                  <button
                    type="button"
                    role="tab"
                    aria-selected={rightTab === "optimum"}
                    className={rightTab === "optimum" ? "is-active" : ""}
                    onClick={() => setRightTab("optimum")}
                  >
                    {zh ? "頂點與最優" : "Optimum"}
                  </button>
                  <button
                    type="button"
                    role="tab"
                    aria-selected={rightTab === "parametric"}
                    className={rightTab === "parametric" ? "is-active" : ""}
                    onClick={() => {
                      setRightTab("parametric");
                      if (!isParameter) setObjectiveType("parameter");
                    }}
                  >
                    {zh ? "參數反推" : "Parametric"}
                  </button>
                  <button
                    type="button"
                    role="tab"
                    aria-selected={rightTab === "steps"}
                    className={rightTab === "steps" ? "is-active" : ""}
                    onClick={() => setRightTab("steps")}
                  >
                    {zh ? "步驟" : "Steps"}
                  </button>
                </div>
                <span className={`answer-chip ${result.optimum ? "is-ready" : ""}`} role="status" aria-live="polite">
                  {!result.isReady ? copy.solution.needsRevision : !result.isFeasible ? copy.solution.noFeasible : result.objectiveUnbounded ? copy.solution.unbounded : result.optimum ? copy.solution.solved : copy.solution.waiting}
                </span>
              </div>

              <div className="lp-pane-scroll">
                {rightTab === "optimum" && (
                  <>
                    <div className="solution-summary">
                      <span>{optimisation === "max" ? copy.solution.maximise : copy.solution.minimise} ({zh ? "連續實數解" : "Continuous ℝ"})</span>
                      <strong>
                        {result.optimum ? <>{optimumLabel} <MathExpression latex={latexRational(result.optimum.value)} /></> : optimumLabel}
                      </strong>
                      {result.optimum && (
                        <p>
                          {copy.solution.attainedAt} <b><MathExpression latex={pointLatex(result.optimum.point)} /></b>
                          {copy.solution.attainedSuffix}{result.optimum.multiple ? copy.solution.multiple : ""}
                        </p>
                      )}
                    </div>

                    {/* Integer Programming Optimum Card */}
                    {integerMode && result.isReady && result.isFeasible && (
                      <div className="lp-integer-summary">
                        <span>{zh ? "整數線性規劃最優解（x, y ∈ ℤ）" : "Integer Programming Optimum (x, y ∈ ℤ)"}</span>
                        {result.integerOptimum ? (
                          <>
                            <strong>
                              {extremumLabel} <MathExpression latex={latexRational(result.integerOptimum.value)} />
                            </strong>
                            <p>
                              {zh ? "於整數格點 " : "At lattice point "}
                              <b><MathExpression latex={pointLatex(result.integerOptimum.point)} /></b>
                              {result.integerOptimum.multiple
                                ? zh ? `（共 ${result.integerOptimum.optimalPoints.length} 個最優整數點）` : ` (${result.integerOptimum.optimalPoints.length} optimal integer points)`
                                : ""}
                            </p>
                          </>
                        ) : (
                          <p>{zh ? "可行區域內沒有符合所有限制的整數格點（或目標無界）。" : "No feasible integer lattice point found (or objective unbounded)."}</p>
                        )}
                      </div>
                    )}

                    {result.objectiveUnbounded && <div className="unbounded-note"><AlertCircle size={15} /> {copy.solution.unboundedNote(objectiveName, optimisation === "max" ? (zh ? "增加" : "increasing") : (zh ? "減少" : "decreasing"), extremumLabel)}</div>}
                    {!result.isReady && <div className="unbounded-note"><AlertCircle size={15} /> {copy.solution.reviseNote}</div>}
                    {result.isReady && !result.isFeasible && <div className="unbounded-note"><AlertCircle size={15} /> {copy.solution.infeasibleNote}</div>}
                    {!result.objectiveUnbounded && result.hasRecessionDirection && result.optimum && <div className="unbounded-note"><AlertCircle size={15} /> {copy.solution.finiteOnUnbounded(extremumLabel)}</div>}

                    <div className="vertex-table" aria-label={copy.solution.tableAria}>
                      <div className="vertex-head">
                        <span>{copy.solution.vertex}</span>
                        <span>{copy.solution.coordinate} <MathExpression latex={`(${variableLatex(result.variables[0])},\\,${variableLatex(result.variables[1])})`} /></span>
                        <span><MathExpression latex={objectiveName} /></span>
                      </div>
                      {result.vertices.length ? result.vertices.map((point, index) => {
                        const value = result.objective ? evaluateExpression(result.objective, point, result.variables) : null;
                        const selected = result.optimum?.optimalPoints.some(optimalPoint =>
                          equalRational(optimalPoint.exactX, point.exactX) && equalRational(optimalPoint.exactY, point.exactY),
                        );
                        return (
                          <div className={`vertex-row ${selected ? "is-best" : ""}`} key={`${point.exactX.numerator}/${point.exactX.denominator}-${point.exactY.numerator}/${point.exactY.denominator}`}>
                            <span><MathExpression latex={vertexNameLatex(index)} /></span>
                            <span><MathExpression latex={pointLatex(point)} /></span>
                            <span>{value === null ? "—" : <MathExpression latex={latexForExpression({ coefficients: {}, constant: value, variables: [] })} />}</span>
                          </div>
                        );
                      }) : <div className="empty-vertices">{copy.solution.emptyVertices}</div>}
                    </div>
                    <div className="solution-footnote"><Lightbulb size={15} /> {copy.solution.footnote}</div>
                  </>
                )}

                {rightTab === "parametric" && (
                  <ParameterAnalysis
                    locale={locale}
                    model={model}
                    inverse={inverse}
                    geometry={parameterGeometry}
                    target={targetValue}
                    optimisation={optimisation}
                    currentValue={currentParameter}
                    onValue={setParameterValue}
                  />
                )}

                {rightTab === "steps" && (
                  <div className="method-steps">
                    {dseSteps.map((step, index) => (
                      <button
                        type="button"
                        key={step.number}
                        className={`method-step ${activeStep === index ? "is-open" : ""}`}
                        onClick={() => setActiveStep(index)}
                      >
                        <span className="step-index">{step.number}</span>
                        <span className="step-copy">
                          <strong>{step.title}</strong>
                          <small>{step.text}</small>
                          {step.expressions.length > 1
                            ? <MathExpressionList expressions={step.expressions} className="step-math" />
                            : <MathExpression latex={step.expressions[0]} className="step-math" />}
                        </span>
                      </button>
                    ))}
                  </div>
                )}
              </div>
            </aside>
          </div>
        )}
      </main>

      {/* On-Demand Slide-Over Drawers for Templates & DSE 6-Steps */}
      {drawer && (
        <div className="lp-drawer-backdrop" onClick={() => setDrawer(null)}>
          <div className="lp-drawer-sheet" onClick={e => e.stopPropagation()} role="dialog" aria-modal="true">
            <div className="lp-drawer-head">
              <strong>{drawer === "templates" ? (zh ? "DSE 精選題庫範本" : "HKDSE Problem Templates") : copy.dse.title}</strong>
              <button type="button" className="icon-button" onClick={() => setDrawer(null)} aria-label="Close"><X size={16} /></button>
            </div>
            <div className="lp-drawer-body">
              {drawer === "templates" ? (
                <TemplateLibrary locale={locale} selectedId={selectedTemplateId} onLoad={loadTemplate} />
              ) : (
                <div className="method-steps">
                  {dseSteps.map((step, index) => (
                    <button
                      type="button"
                      key={step.number}
                      className={`method-step ${activeStep === index ? "is-open" : ""}`}
                      onClick={() => setActiveStep(index)}
                    >
                      <span className="step-index">{step.number}</span>
                      <span className="step-copy">
                        <strong>{step.title}</strong>
                        <small>{step.text}</small>
                        {step.expressions.length > 1
                          ? <MathExpressionList expressions={step.expressions} className="step-math" />
                          : <MathExpression latex={step.expressions[0]} className="step-math" />}
                      </span>
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
