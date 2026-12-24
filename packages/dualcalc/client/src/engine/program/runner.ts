import {
  CalcError,
  type EvalContext,
  type Expr,
  type ProgramStatement,
  type Scalar,
  real,
} from "../types";
import { evaluate, validateResult } from "../evaluator";
import { cAdd, cSub } from "../complex";
import { defaultDisplay, round15, type BaseMode } from "../numeric";

/** Only explicit ◢ produces a print pause. Terminal results are carried by done. */
export type ProgramEvent =
  | { type: "print"; value: Scalar; explicit?: boolean; line?: number }
  | { type: "prompt"; target?: string; message: string; line?: number }
  | { type: "tick"; steps: number; limit?: number }
  | {
      type: "error";
      message: string;
      detail?: string;
      line?: number;
      steps?: number;
    }
  | {
      type: "done";
      value?: Scalar;
      lastValue?: Scalar;
      lastOutput?: Scalar;
      status?: "completed";
      stopped?: boolean;
      steps?: number;
    };

type Control = "normal" | "break" | "stop";

class GotoSignal {
  constructor(public label: string) {}
}

interface RunState {
  steps: number;
  lastValue?: Scalar;
  lastOutput?: Scalar;
  line?: number;
  skipNext: boolean;
  stopped: boolean;
}

const STEP_LIMIT = 200_000;

function tick(state: RunState): ProgramEvent | null {
  state.steps++;
  if (state.steps > STEP_LIMIT)
    throw new CalcError(
      "Simulator Limit",
      "Program simulator step budget exhausted"
    );
  if (state.steps % 2000 === 0)
    return { type: "tick", steps: state.steps, limit: STEP_LIMIT };
  return null;
}

function truthy(value: Scalar): boolean {
  if (value.kind === "complex") return !value.re.isZero() || !value.im.isZero();
  return !value.value.isZero();
}

/** Prompts/callback results do not necessarily pass through the expression evaluator. */
function validScalar(value: Scalar | undefined, ctx: EvalContext): Scalar {
  if (!value || (value.kind !== "real" && value.kind !== "complex"))
    throw new CalcError("Math ERROR");
  return validateResult(value, ctx);
}

/** Commit once, after the whole expression/statement succeeds, never inside an AST subtree. */
function commit(value: Scalar, ctx: EvalContext, state: RunState): Scalar {
  value = validScalar(value, ctx);
  ctx.ans = value;
  state.lastValue = value;
  ctx.onAns?.(value);
  return value;
}

function store(target: string, value: Scalar, ctx: EvalContext): void {
  ctx.variables[target] = value;
  if (target === "M") ctx.onMemory?.(value);
}

function evalExpr(expr: Expr, ctx: EvalContext): Scalar {
  // Shared evaluator owns BASE literal decoding and exact-model numeric gates.
  return evaluate(expr, ctx);
}

function* output(
  value: Scalar,
  line: number,
  state: RunState
): Generator<ProgramEvent, void, Scalar> {
  state.lastOutput = value;
  yield { type: "print", value, explicit: true, line };
}

function* execBlock(
  block: ProgramStatement[],
  ctx: EvalContext,
  state: RunState
): Generator<ProgramEvent, Control, Scalar> {
  for (const stmt of block) {
    if (state.skipNext) {
      state.skipNext = false;
      continue;
    }
    const control = yield* execStatement(stmt, ctx, state);
    if (control !== "normal") return control;
  }
  return "normal";
}

function setup(
  stmt: Extract<ProgramStatement, { type: "setup" }>,
  ctx: EvalContext,
  state: RunState
): void {
  const strict3650 = ctx.model === "fx-3650PII";
  if (strict3650) {
    if (
      (stmt.what === "base" && ctx.mode !== "BASE") ||
      (stmt.what === "freq" && ctx.mode !== "SD" && ctx.mode !== "REG") ||
      (["angle", "fix", "sci", "norm"].includes(stmt.what) &&
        ctx.mode === "BASE")
    ) {
      throw new CalcError(
        "Syntax ERROR",
        "Setup command is not available in this run mode"
      );
    }
  }
  switch (stmt.what) {
    case "angle": {
      if (!["DEG", "RAD", "GRA"].includes(String(stmt.value)))
        throw new CalcError("Syntax ERROR");
      ctx.angle = stmt.value as EvalContext["angle"];
      if (ctx.display) ctx.display.angle = ctx.angle;
      break;
    }
    case "base": {
      if (!["DEC", "HEX", "BIN", "OCT"].includes(String(stmt.value)))
        throw new CalcError("Syntax ERROR");
      ctx.base = stmt.value as BaseMode;
      if (ctx.display) ctx.display.base = ctx.base;
      break;
    }
    case "fix":
    case "sci": {
      const value = stmt.value;
      if (
        typeof value !== "number" ||
        !Number.isInteger(value) ||
        value < 0 ||
        value > 9
      ) {
        if (strict3650 || value !== undefined)
          throw new CalcError("Syntax ERROR");
        break;
      }
      ctx.display ??= defaultDisplay();
      ctx.display.angle = ctx.angle;
      ctx.display.base = ctx.base;
      ctx.display.display = stmt.what === "fix" ? "FIX" : "SCI";
      ctx.display.digits = value;
      ctx.display.eng = false;
      break;
    }
    case "norm": {
      const value = stmt.value ?? 1;
      if (value !== 1 && value !== 2) throw new CalcError("Syntax ERROR");
      ctx.display ??= defaultDisplay();
      ctx.display.angle = ctx.angle;
      ctx.display.base = ctx.base;
      ctx.display.display = value === 2 ? "NORM2" : "NORM1";
      ctx.display.eng = false;
      break;
    }
    case "eng":
      ctx.display ??= defaultDisplay();
      ctx.display.eng = true;
      break;
    case "freq":
      if (stmt.value !== 0 && stmt.value !== 1)
        throw new CalcError("Syntax ERROR");
      // The owning statistics context/UI applies this through the shared setup callback.
      break;
    case "Isz":
    case "Dsz": {
      const name = String(stmt.value);
      const current = ctx.variables[name] ?? real(0);
      if (current.kind !== "real") throw new CalcError("Math ERROR");
      const next = real(
        round15(current.value.plus(stmt.what === "Isz" ? 1 : -1))
      );
      validScalar(next, ctx);
      store(name, next, ctx);
      commit(next, ctx, state);
      // Retain the existing virtual extension's direction; no hardware parity claim.
      if (truthy(next)) state.skipNext = true;
      return;
    }
    default:
      throw new CalcError("Syntax ERROR", "Unknown setup command");
  }
  ctx.onSetup?.(stmt.what, stmt.value);
}

function* execStatement(
  stmt: ProgramStatement,
  ctx: EvalContext,
  state: RunState
): Generator<ProgramEvent, Control, Scalar> {
  state.line = stmt.line;
  const t = tick(state);
  if (t) yield t;

  switch (stmt.type) {
    case "assign": {
      const value = evalExpr(stmt.expr, ctx);
      store(stmt.target, value, ctx);
      commit(value, ctx, state);
      if (stmt.print) yield* output(value, stmt.line, state);
      return "normal";
    }
    case "expr":
      commit(evalExpr(stmt.expr, ctx), ctx, state);
      return "normal";
    case "print": {
      const value = commit(evalExpr(stmt.expr, ctx), ctx, state);
      yield* output(value, stmt.line, state);
      return "normal";
    }
    case "prompt": {
      const input = yield {
        type: "prompt",
        target: stmt.target,
        message: stmt.target ? `${stmt.target}?` : "?",
        line: stmt.line,
      };
      const value = validScalar(input, ctx);
      if (stmt.target) store(stmt.target, value, ctx);
      commit(value, ctx, state);
      return "normal";
    }
    case "memory": {
      if (
        ctx.model === "fx-3650PII" &&
        ctx.mode !== "COMP" &&
        ctx.mode !== "CMPLX" &&
        ctx.mode !== "BASE"
      ) {
        throw new CalcError(
          "Syntax ERROR",
          "Independent memory is not available in this run mode"
        );
      }
      const value = stmt.expr
        ? evalExpr(stmt.expr, ctx)
        : validScalar(ctx.ans, ctx);
      const current = ctx.variables.M ?? real(0);
      const next = validScalar(
        stmt.subtract ? cSub(current, value) : cAdd(current, value),
        ctx
      );
      store("M", next, ctx);
      commit(value, ctx, state);
      return "normal";
    }
    case "stat": {
      if (ctx.mode !== "SD" && ctx.mode !== "REG")
        throw new CalcError("Syntax ERROR", "DT needs SD or REG mode");
      if ((ctx.mode === "SD" && stmt.y) || (ctx.mode === "REG" && !stmt.y))
        throw new CalcError("Syntax ERROR", "Invalid DT data fields");
      // Evaluate every field with the same incoming Ans, then commit as one statement.
      const x = evalExpr(stmt.x, ctx);
      const y = stmt.y ? evalExpr(stmt.y, ctx) : undefined;
      const freq = stmt.freq ? evalExpr(stmt.freq, ctx) : undefined;
      if (
        x.kind !== "real" ||
        (y && y.kind !== "real") ||
        (freq && (freq.kind !== "real" || freq.value.lte(0)))
      ) {
        throw new CalcError("Math ERROR");
      }
      if (!ctx.onStat)
        throw new CalcError(
          "Simulator Unsupported",
          "No statistics storage callback supplied for DT"
        );
      // onStat owns storage and refreshing ctx.stats; a callback error cannot commit Ans.
      ctx.onStat(x, y, freq);
      commit(x, ctx, state);
      return "normal";
    }
    case "lbl":
      return "normal";
    case "goto":
      throw new GotoSignal(stmt.label);
    case "if": {
      const condition = commit(evalExpr(stmt.condition, ctx), ctx, state);
      if (truthy(condition)) return yield* execBlock(stmt.then, ctx, state);
      if (stmt.else) return yield* execBlock(stmt.else, ctx, state);
      return "normal";
    }
    case "while": {
      while (true) {
        const condition = commit(evalExpr(stmt.condition, ctx), ctx, state);
        if (!truthy(condition)) break;
        const control = yield* execBlock(stmt.body, ctx, state);
        if (control === "break") break;
        if (control === "stop") return control;
        const nextTick = tick(state);
        if (nextTick) yield nextTick;
      }
      return "normal";
    }
    case "for": {
      const init = stmt.init;
      if (init.type !== "assign") throw new CalcError("Syntax ERROR");
      const initValue = evalExpr(init.expr, ctx);
      if (initValue.kind !== "real") throw new CalcError("Math ERROR");
      store(init.target, initValue, ctx);
      commit(initValue, ctx, state);
      const to = evalExpr(stmt.to, ctx);
      const step = stmt.step ? evalExpr(stmt.step, ctx) : real(1);
      if (to.kind !== "real" || step.kind !== "real" || step.value.isZero())
        throw new CalcError("Math ERROR");
      while (true) {
        const current = ctx.variables[init.target] ?? real(0);
        if (current.kind !== "real") throw new CalcError("Math ERROR");
        const cmp = current.value.comparedTo(to.value);
        if (step.value.gt(0) ? cmp > 0 : cmp < 0) break;
        const control = yield* execBlock(stmt.body, ctx, state);
        if (control === "break") break;
        if (control === "stop") return control;
        const next = ctx.variables[init.target] ?? real(0);
        if (next.kind !== "real") throw new CalcError("Math ERROR");
        const nextValue = validScalar(
          real(round15(next.value.plus(step.value))),
          ctx
        );
        store(init.target, nextValue, ctx);
        const nextTick = tick(state);
        if (nextTick) yield nextTick;
      }
      return "normal";
    }
    case "conditional": {
      const condition = commit(evalExpr(stmt.condition, ctx), ctx, state);
      if (truthy(condition))
        return yield* execStatement(stmt.statement, ctx, state);
      return "normal";
    }
    case "break":
      return "break";
    case "stop":
      return "stop";
    case "clr": {
      if (stmt.what === "memory" || stmt.what === "all") {
        // Preserve the original object identity shared with the calculator owner.
        for (const name of new Set([
          ...Object.keys(ctx.variables),
          "A",
          "B",
          "C",
          "D",
          "X",
          "Y",
          "M",
        ]))
          ctx.variables[name] = real(0);
        ctx.onMemory?.(ctx.variables.M);
        commit(real(0), ctx, state);
      }
      if (stmt.what === "stat" || stmt.what === "all") {
        const descriptor = Object.getOwnPropertyDescriptor(ctx, "stats");
        // Calculator contexts may expose live stats through a read-only getter.
        if (!descriptor?.get || descriptor.set) ctx.stats = undefined;
      }
      ctx.onClear?.(stmt.what);
      return "normal";
    }
    case "setup":
      setup(stmt, ctx, state);
      return "normal";
  }
}

export function* runProgram(
  statements: ProgramStatement[],
  ctx: EvalContext
): Generator<ProgramEvent, void, Scalar> {
  const labels = new Map<string, number>();
  statements.forEach((s, i) => {
    if (s.type === "lbl") labels.set(s.label, i);
  });
  const state: RunState = { steps: 0, skipNext: false, stopped: false };
  let pc = 0;
  try {
    while (pc < statements.length) {
      const stmt = statements[pc];
      if (state.skipNext) {
        state.skipNext = false;
        pc++;
        continue;
      }
      try {
        const control = yield* execStatement(stmt, ctx, state);
        if (control === "stop") {
          state.stopped = true;
          break;
        }
        if (control === "break")
          throw new CalcError("Syntax ERROR", "Break needs a loop");
        pc++;
      } catch (error) {
        if (error instanceof GotoSignal) {
          const target = labels.get(error.label);
          if (target === undefined)
            throw new CalcError("Syntax ERROR", "Goto label does not exist");
          pc = target;
          continue;
        }
        throw error;
      }
    }
    yield {
      type: "done",
      value: state.lastOutput ?? state.lastValue,
      lastValue: state.lastValue,
      lastOutput: state.lastOutput,
      status: "completed",
      stopped: state.stopped,
      steps: state.steps,
    };
  } catch (error) {
    yield {
      type: "error",
      message:
        error instanceof CalcError
          ? error.code
          : error instanceof Error
            ? error.message
            : "ERROR",
      detail: error instanceof Error ? error.message : undefined,
      line: state.line,
      steps: state.steps,
    };
  }
}
