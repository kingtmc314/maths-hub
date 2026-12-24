import type { Locale } from "@/lib/locale";
import type { Optimisation, Rational, SolveResult } from "@/lib/linear-programming";
import { latexForExpression, latexRational } from "@/lib/linear-programming";
import { getCopy } from "@/lib/copy";
import { objectiveIntercepts } from "@/lib/objective-level";
import { fixedObjectiveState } from "./fixed-objective";
import MathExpression from "./MathExpression";

export function getFixedObjectiveCopy(locale: Locale) {
  return locale === "en" ? {
    title: "Fixed target",
    equation: "Known fixed target equation",
    show: "Show fixed target",
    help: "The target value stays fixed. Adjust the objective coefficients / parameters in the main input panel, not on this graph.",
    lineTitle: "Fixed target line. Adjust coefficients / parameters in the main input panel; the target value stays fixed.",
    graphHint: "Pan / zoom · Fixed P; adjust coefficients in the main input panel.",
    direction: "The arrow shows the direction in which the objective value increases for the current coefficients. The fixed target does not change.",
    actualMax: "Currently computed maximum (not the known target)",
    actualMin: "Currently computed minimum (not the known target)",
    noActual: "No finite extremum is currently available.",
    entirePlane: "Both variable coefficients are zero and the fixed target equals the constant: the level set is the entire plane, not a line. There is no increasing direction or unique axis intercept; only feasible points are admissible.",
    emptySet: "Both variable coefficients are zero but the fixed target differs from the constant: the level set is empty. There is no target line, increasing direction or axis intercept.",
    offscreen: "The fixed target line is outside the current graph window. The target has not changed; zoom out / reset the view, or adjust coefficients / parameters in the main input panel.",
    status: {
      "invalid-target": "Invalid fixed target. Enter a valid integer, decimal or fraction in the main input panel; no target line is drawn.",
      "invalid-model": "The current model is incomplete or invalid. Correct the main inputs before checking the fixed target.",
      infeasible: "Infeasible: the constraints have no common solution, so the fixed-target condition is not satisfied.",
      unbounded: "Unbounded: the selected objective has no finite extremum, so the fixed-target condition is not satisfied.",
      matched: "Satisfied: the current actual extremum equals the known fixed target exactly.",
      "not-matched": "Not satisfied: the current actual extremum differs from the known fixed target.",
      pending: "The actual extremum is not ready; the fixed-target condition has not been verified.",
    },
  } : {
    title: "固定目標 · Fixed target",
    equation: "已知固定目標方程",
    show: "顯示固定目標",
    help: "P 值固定不變；請在主輸入面板調整目標函數的係數／參數，不是在圖中改動 P。",
    lineTitle: "固定目標等值線：請在主輸入面板調整係數／參數，P 值保持固定。",
    graphHint: "平移／縮放圖面 · 固定 P，請在主輸入面板調整係數。",
    direction: "箭號表示目前係數下目標函數值的增加方向；已知固定 P 值不會改變。",
    actualMax: "目前計算的實際最大值（並非已知目標）",
    actualMin: "目前計算的實際最小值（並非已知目標）",
    noActual: "目前沒有可顯示的有限極值。",
    entirePlane: "兩個變數的係數均為 0，且固定 P 等於常數：等值集合是整個平面，並非一條直線；沒有增加方向或唯一軸截距，只有可行域內的點才符合限制。",
    emptySet: "兩個變數的係數均為 0，但固定 P 不等於常數：等值集合是空集合；沒有目標直線、增加方向或軸截距。",
    offscreen: "固定目標直線在目前圖窗以外；P 值沒有改變。可縮小／重設視野，或在主輸入面板調整係數／參數。",
    status: {
      "invalid-target": "固定目標輸入無效。請在主輸入面板輸入有效整數、小數或分數；目前不繪製目標等值線。",
      "invalid-model": "目前模型尚未完整或輸入無效；修正主輸入面板後才可核對固定目標。",
      infeasible: "不可行：限制條件沒有共同解，因此不符合固定目標條件。",
      unbounded: "無界：所選目標函數沒有有限極值，因此不符合固定目標條件。",
      matched: "符合：目前實際極值與已知固定目標完全相等。",
      "not-matched": "未符合：目前實際極值與已知固定目標不相等。",
      pending: "實際極值尚未就緒，目前未能確認是否符合固定目標條件。",
    },
  };
}

interface FixedObjectiveControlsProps {
  result: SolveResult;
  locale: Locale;
  objectiveName: string;
  optimisation: Optimisation;
  level: Rational | null;
  visible: boolean;
  offscreen: boolean;
  onVisible: (visible: boolean) => void;
}

export default function FixedObjectiveControls({
  result, locale, objectiveName, optimisation, level, visible, offscreen, onVisible,
}: FixedObjectiveControlsProps) {
  const copy = getFixedObjectiveCopy(locale);
  const graphCopy = getCopy(locale).graph;
  const state = fixedObjectiveState(result, level);
  const intercepts = state.geometry === "line" && result.objective && level !== null
    ? objectiveIntercepts(result.objective, result.variables, level) : [];

  return (
    <section className="objective-controls" aria-label={copy.title}>
      <div className="objective-control-heading">
        <strong><i />{copy.title}</strong>
        <label className="objective-visibility">
          <input type="checkbox" checked={visible} onChange={event => onVisible(event.target.checked)} />
          {copy.show}
        </label>
      </div>
      {level !== null && <>
        <p className="objective-step-help">{copy.equation}</p>
        <div className="objective-equation">
          <MathExpression latex={result.objective
            ? `${objectiveName} = ${latexForExpression(result.objective)} = ${latexRational(level)}`
            : `${objectiveName} = ${latexRational(level)}`} />
        </div>
      </>}
      <p className="objective-instruction">{copy.help}</p>
      <p className="objective-step-help">{optimisation === "max" ? copy.actualMax : copy.actualMin}</p>
      {state.actualExtremum !== null
        ? <div className="objective-equation"><MathExpression latex={`${objectiveName}_{\\${optimisation}} = ${latexRational(state.actualExtremum)}`} /></div>
        : <p className="objective-step-help">{copy.noActual}</p>}
      {state.geometry === "entire-plane" && <p className="objective-instruction">{copy.entirePlane}</p>}
      {state.geometry === "empty-set" && <p className="objective-instruction">{copy.emptySet}</p>}
      {intercepts.length > 0 && <div className="objective-intercepts" aria-label={graphCopy.intercepts}>
        <strong>{graphCopy.intercepts}</strong>
        {intercepts.map(({ axis, point }) => <span key={axis}>
          <MathExpression latex={`${axis === "x" ? "I_1" : "I_2"}=\\left(${latexRational(point.exactX)},\\,${latexRational(point.exactY)}\\right)`} />
        </span>)}
      </div>}
      <p className={`objective-status ${state.status === "matched" ? "is-optimal" : ""}`} role="status">{copy.status[state.status]}</p>
      {level === null && (!result.isReady || !result.objective) && <p className="objective-step-help">{copy.status["invalid-model"]}</p>}
      {visible && state.geometry === "line" && offscreen && <p className="objective-offscreen">{copy.offscreen}</p>}
    </section>
  );
}
