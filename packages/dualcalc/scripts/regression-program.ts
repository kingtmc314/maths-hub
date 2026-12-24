import assert from "node:assert/strict";
import { Calculator } from "../client/src/engine/calculator";
import { tokenize } from "../client/src/engine/tokenizer";
import { D, defaultDisplay } from "../client/src/engine/numeric";
import {
  CalcError,
  real,
  type CalculatorMode,
  type EvalContext,
  type Scalar,
  type ProgramStatement,
} from "../client/src/engine/types";
import {
  parseProgramTokens,
  type ProgramParseOptions,
} from "../client/src/engine/program/parser";
import {
  runProgram,
  type ProgramEvent,
} from "../client/src/engine/program/runner";
import {
  estimateTokenBytes,
  countPrompts,
} from "../client/src/engine/program/bytecode";

// Run with tsx scripts/regression-program.ts; --engine-only skips Calculator integration.
// Software contract regressions, not physical-device/complete machine parity certification.
let passed = 0;
let failed = 0;
function test(name: string, fn: () => void): void {
  try {
    fn();
    passed++;
    console.log(`PASS ${name}`);
  } catch (error) {
    failed++;
    console.error(
      `FAIL ${name}: ${error instanceof Error ? error.stack : error}`
    );
  }
}
function text(value: Scalar | undefined): string | undefined {
  return !value
    ? undefined
    : value.kind === "real"
      ? value.value.toString()
      : `${value.re}+${value.im}i`;
}
function context(mode: CalculatorMode = "COMP", exact = true): EvalContext {
  return {
    variables: Object.fromEntries(
      ["A", "B", "C", "D", "E", "F", "X", "Y", "M"].map(name => [name, real(0)])
    ),
    ans: real(0),
    model: exact ? "fx-3650PII" : undefined,
    angle: "DEG",
    mode,
    base: "DEC",
    display: defaultDisplay(),
    random: () => 0.5,
    program: true,
  };
}
function parse(
  code: string,
  options: ProgramParseOptions = { model: "fx-3650PII" }
): ProgramStatement[] {
  return parseProgramTokens(
    tokenize(code, { program: true, mode: options.mode }),
    options
  );
}
function collect(
  statements: ProgramStatement[],
  ctx: EvalContext,
  inputs: Scalar[] = []
): ProgramEvent[] {
  const events: ProgramEvent[] = [];
  const gen = runProgram(statements, ctx);
  let step = gen.next();
  let index = 0;
  while (!step.done) {
    events.push(step.value);
    if (events.length > 1000)
      throw new Error("Regression collector exceeded event safety limit");
    if (step.value.type === "prompt") {
      assert.ok(index < inputs.length, "Missing fixture prompt input");
      step = gen.next(inputs[index++]);
    } else step = gen.next();
  }
  return events;
}
function run(
  code: string,
  inputs: number[] = [],
  ctx = context()
): {
  events: ProgramEvent[];
  ctx: EvalContext;
  done: Extract<ProgramEvent, { type: "done" }> | undefined;
  prints: Array<string | undefined>;
  error: string | undefined;
} {
  const events = collect(
    parse(code, { model: ctx.model, mode: ctx.mode }),
    ctx,
    inputs.map(real)
  );
  return {
    events,
    ctx,
    done: events.find(
      (event): event is Extract<ProgramEvent, { type: "done" }> =>
        event.type === "done"
    ),
    prints: events
      .filter(
        (event): event is Extract<ProgramEvent, { type: "print" }> =>
          event.type === "print"
      )
      .map(event => text(event.value)),
    error: events.find(event => event.type === "error")?.message,
  };
}
function syntaxError(code: string): void {
  assert.throws(
    () => parse(code),
    (error: unknown) =>
      error instanceof CalcError && error.code === "Syntax ERROR"
  );
}

for (const [name, code, inputs, expected] of [
  ["expression Ans boundary", "3:Ans+1", [], "4"],
  ["assignment Ans boundary", "3→A:Ans+1", [], "4"],
  ["prompt Ans boundary", "?→A:Ans+1", [3], "4"],
  ["manual sequential square", "?→A:A²:Ans²", [3], "81"],
  ["same-expression Ans remains atomic", "3:Ans+Ans", [], "6"],
  ["true conditional commits before body", "1=1⇒Ans+1→A:A", [], "2"],
  ["false conditional commits relation", "1=2⇒9→A:Ans", [], "0"],
  ["If condition commits before body", "If 1=1:Then Ans+2:IfEnd", [], "3"],
  ["While false condition commits", "7:While 0:9:WhileEnd:Ans", [], "0"],
] as Array<[string, string, number[], string]>) {
  test(name, () => {
    const result = run(code, inputs);
    assert.equal(result.error, undefined);
    assert.equal(text(result.done?.value), expected);
    assert.equal(text(result.ctx.ans), expected);
  });
}

test("onAns gets only successful statement boundaries", () => {
  const ctx = context();
  const commits: Array<string | undefined> = [];
  ctx.onAns = value => commits.push(text(value));
  const result = run("3:(Ans+1)×(Ans+2)→A:1÷0", [], ctx);
  assert.deepEqual(commits, ["3", "20"]);
  assert.equal(text(ctx.ans), "20");
  assert.equal(result.error, "Math ERROR");
  assert.equal(result.done, undefined);
});
test("manual explicit output then terminal answer remains explicit", () => {
  const result = run("?→A:A²◢:Ans²", [3]);
  assert.deepEqual(result.prints, ["9"]);
  assert.equal(text(result.done?.value), "9");
  assert.equal(text(result.done?.lastValue), "81");
  assert.equal(text(result.ctx.ans), "81");
});
test("assignment ◢ is an output modifier", () => {
  const result = run("2→A◢:3→B");
  assert.deepEqual(result.prints, ["2"]);
  assert.equal(text(result.ctx.variables.A), "2");
  assert.equal(text(result.done?.value), "2");
  assert.equal(text(result.ctx.ans), "3");
});
test("plain terminal expression does not require a print resume", () => {
  const gen = runProgram(parse("3:Ans+1"), context());
  const terminal = gen.next();
  assert.equal(terminal.done, false);
  assert.equal(terminal.value?.type, "done");
  if (terminal.value?.type === "done")
    assert.equal(text(terminal.value.value), "4");
  assert.equal(gen.next().done, true);
});
test("one explicit pause then done, no implicit print", () => {
  const result = run("123◢:9→A");
  assert.deepEqual(
    result.events.map(event => event.type),
    ["print", "done"]
  );
  assert.equal(text(result.done?.value), "123");
  assert.equal(text(result.ctx.ans), "9");
});
test("factor-like hidden assignment preserves last declared output", () => {
  const result = run("2◢:3◢:7◢:1→A");
  assert.equal(text(result.done?.value), "7");
  assert.equal(text(result.ctx.ans), "1");
});
test("fibonacci-like loop preserves last output, not later update", () => {
  const result = run("1→A:1→B:For 1→X To 6:A◢:A+B→Y:B→A:Y→B:Next");
  assert.deepEqual(result.prints, ["1", "1", "2", "3", "5", "8"]);
  assert.equal(text(result.done?.value), "8");
  assert.notEqual(text(result.ctx.ans), "8");
});
test("structured If/For/While/Break remain supported", () => {
  const result = run(
    "For 1→A To 3:A◢:Next:While 1:If 1:Then Break:IfEnd:WhileEnd"
  );
  assert.equal(result.error, undefined);
  assert.deepEqual(result.prints, ["1", "2", "3"]);
});
test("negative For step", () => {
  assert.deepEqual(run("For 3→A To 1 Step -1:A◢:Next").prints, ["3", "2", "1"]);
});
for (const code of [
  "If 1:2",
  "For 1→A To 2:A◢",
  "For 1→A 2:A◢:Next",
  "While 1:Break",
  "?",
  "?→",
  "?→Ans",
  "Goto A:Lbl A:2",
  "Lbl 10:2",
  "Lbl 1.5:2",
  "Fix 10:1",
  "Fix 1.5:1",
  "Sci -1:1",
  "Norm 3:1",
  "Norm:1",
]) {
  test(`strict 3650 rejects ${code}`, () => syntaxError(code));
}
test("IfEnd omission stays permitted", () => {
  assert.equal(text(run("If 1:Then 2").done?.value), "2");
});
test("strict labels allow every digit", () => {
  for (let label = 0; label <= 9; label++)
    assert.equal(text(run(`Goto ${label}:99:Lbl ${label}:2`).done?.value), "2");
});
test("missing label is Syntax ERROR, never Goto ERROR", () => {
  assert.equal(run("Goto 9").error, "Syntax ERROR");
});
test("generic extension behavior stays scoped", () => {
  assert.doesNotThrow(() => parse("If 1:2", {}));
  assert.doesNotThrow(() => parse("Goto A:Lbl A:2", {}));
  assert.doesNotThrow(() => parse("Stop", {}));
  syntaxError("Stop");
  assert.doesNotThrow(() => parse("Stop", { model: "fx-50FHII" }));
});
test("virtual increment skip agrees at top-level and inside block", () => {
  const top = run("2→A:Isz A:7→B:B", [], context("COMP", false));
  const nested = run(
    "If 1:Then 2→A:Isz A:7→B:B:IfEnd",
    [],
    context("COMP", false)
  );
  assert.equal(text(top.ctx.variables.B), "0");
  assert.equal(text(nested.ctx.variables.B), "0");
});
test("M assignment, input and clear invoke canonical memory callback", () => {
  const ctx = context();
  const memory: Array<string | undefined> = [];
  ctx.onMemory = value => memory.push(text(value));
  run("5→M:?→M:ClrMemory:7→M:M", [3], ctx);
  assert.deepEqual(memory, ["5", "3", "0", "7"]);
  assert.equal(text(ctx.variables.M), "7");
});
test("ClrMemory preserves original shared variable object", () => {
  const ctx = context();
  const external = ctx.variables;
  ctx.onClear = what => {
    assert.equal(what, "memory");
    assert.equal(ctx.variables, external);
    assert.equal(text(external.A), "0");
  };
  const result = run("2→A:ClrMemory:5→A:A", [], ctx);
  assert.equal(ctx.variables, external);
  assert.equal(text(external.A), "5");
  assert.equal(text(result.done?.value), "5");
});
test("failed prompt does not store or commit", () => {
  const ctx = context();
  ctx.ans = real(7);
  ctx.variables.A = real(2);
  let commits = 0;
  ctx.onAns = () => commits++;
  const events = collect(parse("?→A"), ctx, [real(NaN)]);
  assert.equal(events.at(-1)?.type, "error");
  assert.equal(text(ctx.ans), "7");
  assert.equal(text(ctx.variables.A), "2");
  assert.equal(commits, 0);
});
test("angle and formatting setup synchronize context/display/callback", () => {
  const ctx = context();
  const calls: Array<[string, string | number | undefined]> = [];
  ctx.onSetup = (what, value) => {
    calls.push([what, value]);
    if (what === "angle") assert.equal(ctx.display?.angle, value);
  };
  const result = run("Rad:Fix 2:Rnd(1÷3)→A:A×3", [], ctx);
  assert.equal(result.error, undefined);
  assert.equal(ctx.angle, "RAD");
  assert.equal(ctx.display?.angle, "RAD");
  assert.equal(ctx.display?.display, "FIX");
  assert.equal(ctx.display?.digits, 2);
  assert.equal(text(result.done?.value), "0.99");
  assert.deepEqual(calls, [
    ["angle", "RAD"],
    ["fix", 2],
  ]);
});
test("Norm2 and Sci0 preserve documented parameters", () => {
  const ctx = context();
  run("Norm 2:1", [], ctx);
  assert.equal(ctx.display?.display, "NORM2");
  run("Sci 0:1", [], ctx);
  assert.equal(ctx.display?.display, "SCI");
  assert.equal(ctx.display?.digits, 0);
});
test("base setup affects later literal and synchronizes display", () => {
  const ctx = context("BASE");
  const calls: Array<[string, string | number | undefined]> = [];
  ctx.onSetup = (what, value) => calls.push([what, value]);
  const result = run("Hex:10◢:Bin:10◢:Oct:10◢:Dec:10", [], ctx);
  assert.deepEqual(result.prints, ["16", "2", "8"]);
  assert.equal(text(ctx.ans), "10");
  assert.equal(ctx.display?.base, "DEC");
  assert.deepEqual(calls, [
    ["base", "HEX"],
    ["base", "BIN"],
    ["base", "OCT"],
    ["base", "DEC"],
  ]);
});
test("setup illegal 3650 run mode fails", () => {
  assert.equal(run("Hex:10").error, "Syntax ERROR");
  assert.equal(run("FreqOn:1").error, "Syntax ERROR");
});
test("frequency commands use existing setup callback", () => {
  const ctx = context("SD");
  const calls: Array<[string, string | number | undefined]> = [];
  ctx.onSetup = (what, value) => calls.push([what, value]);
  assert.equal(run("FreqOn:FreqOff:1", [], ctx).error, undefined);
  assert.deepEqual(calls, [
    ["freq", 1],
    ["freq", 0],
  ]);
});
test("memory AST commits operand Ans and canonical total M", () => {
  const ctx = context();
  ctx.variables.M = real(5);
  let memory: Scalar | undefined;
  ctx.onMemory = value => {
    memory = value;
  };
  const events = collect(
    [
      {
        type: "memory",
        expr: { type: "number", value: D(2), text: "2" },
        subtract: false,
        line: 0,
      },
    ],
    ctx
  );
  assert.equal(events.at(-1)?.type, "done");
  assert.equal(text(ctx.ans), "2");
  assert.equal(text(memory), "7");
  assert.equal(text(ctx.variables.M), "7");
});
test("memory AST rejects overflow without changing M or Ans", () => {
  const ctx = context();
  ctx.variables.M = real("9e99");
  ctx.ans = real(7);
  let callbacks = 0;
  ctx.onMemory = () => callbacks++;
  const events = collect(
    [
      {
        type: "memory",
        expr: { type: "number", value: D("9e99"), text: "9e99" },
        subtract: false,
        line: 0,
      },
    ],
    ctx
  );
  assert.equal(events.at(-1)?.type, "error");
  assert.equal(text(ctx.variables.M), "9e+99");
  assert.equal(text(ctx.ans), "7");
  assert.equal(callbacks, 0);
});
test("stat AST stores fields and commits only x", () => {
  const ctx = context("REG");
  let row: Array<string | undefined> = [];
  ctx.onStat = (x, y, freq) => {
    row = [text(x), text(y), text(freq)];
  };
  const events = collect(
    [
      {
        type: "stat",
        x: { type: "number", value: D(1), text: "1" },
        y: { type: "number", value: D(2), text: "2" },
        freq: { type: "number", value: D(0.5), text: "0.5" },
        line: 0,
      },
    ],
    ctx
  );
  assert.equal(events.at(-1)?.type, "done");
  assert.deepEqual(row, ["1", "2", "0.5"]);
  assert.equal(text(ctx.ans), "1");
});
test("parser accepts canonical DT and memory command token AST", () => {
  const memory = parseProgramTokens(
    [...tokenize("2"), { type: "cmd", id: "M+", text: "M+" }],
    { model: "fx-3650PII" }
  );
  const stats = parseProgramTokens(
    [...tokenize("1;2"), { type: "cmd", id: "DT", text: "DT" }],
    { model: "fx-3650PII" }
  );
  assert.equal(memory[0].type, "memory");
  assert.equal(stats[0].type, "stat");
});
test("M+/M- parse and update independent memory", () => {
  const ctx = context();
  const memory: Array<string | undefined> = [];
  ctx.onMemory = value => memory.push(text(value));
  const result = run("5→M:2M+:1M-:M", [], ctx);
  assert.equal(result.error, undefined);
  assert.equal(text(result.done?.value), "6");
  assert.deepEqual(memory, ["5", "7", "6"]);
});
test("DT parses SD frequency and REG coordinates", () => {
  const sd = context("SD");
  const reg = context("REG");
  const rows: Array<Array<string | undefined>> = [];
  sd.onStat = reg.onStat = (x, y, freq) =>
    rows.push([text(x), text(y), text(freq)]);
  assert.equal(run("1;2DT:3", [], sd).error, undefined);
  assert.equal(run("1,2;3DT:4", [], reg).error, undefined);
  assert.deepEqual(rows, [
    ["1", undefined, "2"],
    ["1", "2", "3"],
  ]);
});
test("DT fields evaluate atomically with old Ans", () => {
  const ctx = context("REG");
  ctx.ans = real(5);
  let row: Array<string | undefined> = [];
  ctx.onStat = (x, y, freq) => {
    row = [text(x), text(y), text(freq)];
  };
  run("1,Ans;AnsDT", [], ctx);
  assert.deepEqual(row, ["1", "5", "5"]);
  assert.equal(text(ctx.ans), "1");
});
test("DT failed field/callback never commits Ans", () => {
  const ctx = context("REG");
  ctx.ans = real(5);
  let calls = 0;
  ctx.onStat = () => calls++;
  assert.equal(run("1,1÷0DT", [], ctx).error, "Math ERROR");
  assert.equal(calls, 0);
  assert.equal(text(ctx.ans), "5");
  ctx.onStat = () => {
    throw new CalcError("Math ERROR");
  };
  assert.equal(run("1,2DT", [], ctx).error, "Math ERROR");
  assert.equal(text(ctx.ans), "5");
});
test("ClrStat supports getter-based contexts without replacing descriptor", () => {
  const ctx = context("SD");
  let clears = 0;
  Object.defineProperty(ctx, "stats", { get: () => undefined });
  ctx.onClear = () => clears++;
  assert.equal(run("ClrStat:2", [], ctx).error, undefined);
  assert.equal(clears, 1);
  assert.equal(
    typeof Object.getOwnPropertyDescriptor(ctx, "stats")?.get,
    "function"
  );
});
test("official decimal capacity fixture counts 010", () => {
  assert.equal(
    estimateTokenBytes(tokenize("?→A:A×2.54", { program: true })),
    10
  );
});
test("prompts are counted through nested control AST", () => {
  assert.equal(
    countPrompts(parse("?→A:If 1:Then ?→B:Else While 0:?→C:WhileEnd:IfEnd")),
    3
  );
});
test("watchdog is Simulator Limit with cancellable batch ticks", () => {
  const result = run("While 1:WhileEnd");
  assert.equal(result.error, "Simulator Limit");
  assert.equal(result.done, undefined);
  assert.ok(
    result.events.some(event => event.type === "tick" && event.steps === 2000)
  );
  const gen = runProgram(parse("While 1:WhileEnd"), context());
  assert.equal(gen.next().value?.type, "tick");
  assert.equal(gen.return().done, true);
});

if (!process.argv.includes("--engine-only")) {
  test("Calculator terminal has no extra EXE and preserves statement Ans", () => {
    const calc = new Calculator("fx-3650PII");
    assert.equal(calc.saveProgram("P1", "3:Ans+1").ok, true);
    calc.runProgram("P1");
    assert.equal(calc.state.running, null);
    assert.equal(calc.state.resultText?.main, "4");
    assert.equal(text(calc.state.ans), "4");
  });
  test("Calculator explicit output stays displayed after hidden assignment", () => {
    const calc = new Calculator("fx-3650PII");
    assert.equal(calc.saveProgram("P1", "123◢:9→A").ok, true);
    calc.runProgram("P1");
    assert.equal(calc.state.running?.waiting, "print");
    calc.press("exe");
    assert.equal(calc.state.running, null);
    assert.equal(calc.state.resultText?.main, "123");
    assert.equal(text(calc.state.ans), "9");
  });
  test("Calculator clear and M canonical state remain shared", () => {
    const calc = new Calculator("fx-3650PII");
    const original = calc.state.variables;
    assert.equal(calc.saveProgram("P1", "2→A:ClrMemory:5→A:7→M:M").ok, true);
    calc.runProgram("P1");
    assert.equal(calc.state.variables, original);
    assert.equal(text(calc.state.variables.A), "5");
    assert.equal(text(calc.state.memory), "7");
  });
  test("Calculator prompt to output to terminal uses exactly one output EXE", () => {
    const calc = new Calculator("fx-3650PII");
    assert.equal(calc.saveProgram("P1", "?→A:2→A◢:9→B").ok, true);
    calc.runProgram("P1");
    assert.equal(calc.state.running?.waiting, "prompt");
    calc.setExpression("4");
    calc.press("exe");
    assert.equal(calc.state.running?.waiting, "print");
    assert.equal(calc.state.resultText?.main, "2");
    calc.press("exe");
    assert.equal(calc.state.running, null);
    assert.equal(calc.state.resultText?.main, "2");
    assert.equal(text(calc.state.ans), "9");
  });
}
console.log(`Program regression: ${passed} passed, ${failed} failed`);
process.exitCode = failed ? 1 : 0;
