import assert from "node:assert/strict";
import {
  assertDMSConversionRange,
  assertNativeFunctionSupported,
  D,
  defaultDisplay,
  dmsToDecimal,
  formatDMS,
  formatReal,
  NATIVE_3650_FUNCTION_PAGES,
  nCr,
} from "../client/src/engine/numeric";
import { evaluate } from "../client/src/engine/evaluator";
import { parseExpression } from "../client/src/engine/parser";
import { tokenize } from "../client/src/engine/tokenizer";
import { Calculator } from "../client/src/engine/calculator";
import {
  CalcError,
  real,
  type CalculatorMode,
  type EvalContext,
  type Expr,
  type ModelId,
  type Scalar,
} from "../client/src/engine/types";

// Official exact-model source: fx-3650PII_EN.pdf, RJA527880-001V01.
// Page labels below are PRINTED E-pages (PDF physical page = E-page + 1).
// Native syntax/domain assertions and software safety invariants are NOT a
// Casio ROM oracle. Generic/50FH controls assert compatibility, not hardware.
let passed = 0;
let failed = 0;
function test(name: string, source: string, run: () => void): void {
  try {
    run();
    passed++;
    console.log(`PASS ${name} [${source}]`);
  } catch (error) {
    failed++;
    console.error(`FAIL ${name} [${source}]: ${String(error)}`);
  }
}
function context(overrides: Partial<EvalContext> = {}): EvalContext {
  return {
    variables: { X: real(7), Y: real(8), A: real(42) },
    ans: real(9),
    model: "fx-3650PII",
    mode: "COMP",
    angle: "DEG",
    base: "DEC",
    random: () => 0.375,
    ...overrides,
  };
}
function ast(text: string): Expr {
  // Generic lexing intentionally constructs ASTs even for unsupported exact
  // functions, proving the evaluator cannot be bypassed through caller ASTs.
  return parseExpression(tokenize(text));
}
function expr(text: string, ctx = context()): Scalar {
  return evaluate(ast(text), ctx);
}
function number(value: Scalar): string {
  assert.equal(value.kind, "real");
  return value.kind === "real" ? value.value.toString() : "complex";
}
function equal(text: string, expected: string, ctx = context()): void {
  assert.equal(number(expr(text, ctx)), expected);
}
function close(text: string, expected: string, ctx = context(), tolerance = "1e-10"): void {
  assert.ok(D(number(expr(text, ctx))).minus(expected).abs().lte(tolerance));
}
function error(run: () => unknown, code = "Syntax ERROR"): void {
  assert.throws(run, (err: unknown) => err instanceof CalcError && err.code === code);
}
function functionExpr(name: string, args: Expr[] = []): Expr {
  return { type: "function", name, args };
}
const literal = (value: string): Expr => ({ type: "number", value: D(value), text: value });

const legal = [
  ["sin(0)", "0", "E-17–18"], ["cos(0)", "1", "E-17–18"],
  ["tan(0)", "0", "E-17–18"], ["asin(0)", "0", "E-17–18"],
  ["acos(1)", "0", "E-17–18"], ["atan(0)", "0", "E-17–18"],
  ["sinh(0)", "0", "E-18"], ["cosh(0)", "1", "E-18"],
  ["tanh(0)", "0", "E-18"], ["asinh(0)", "0", "E-18"],
  ["acosh(1)", "0", "E-18"], ["atanh(0)", "0", "E-18"],
  ["log(2,16)", "4", "E-18–19"], ["ln(1)", "0", "E-18–19"],
  ["sqrt(9)", "3", "E-19"], ["cbrt(-8)", "-2", "E-19,55"],
  ["nroot(3,-8)", "-2", "E-19,55"], ["(-8)^(1/3)", "-2", "E-55"],
  ["abs(-3)", "3", "E-23"], ["Ran#", "0.375", "E-23"],
  ["10nPr4", "5040", "E-23–24"], ["10nCr4", "210", "E-23–24"],
  ["8!", "40320", "E-23,55"], ["Rnd(2.555)", "2.555", "E-24"],
  ["2EXP3", "2000", "E-8–9"],
] as const;
for (const mode of ["COMP", "CMPLX", "SD", "REG"] as const) {
  for (const [text, expected, source] of legal) {
    test(`legal real native function ${mode}/${text}`, source, () => {
      equal(text, expected, context({ mode }));
      // Exact-model, mode-aware lexing must also keep these legal functions.
      tokenize(text, { model: "fx-3650PII", mode, program: true });
    });
  }
}
for (const [text, expected, source] of [
  ["sin(30)", "0.5", "E-17–18"],
  ["asinh(1)", "0.881373587019543", "E-18"],
  ["ln(90)", "4.49980967033027", "E-19"],
] as const) {
  test(`CMPLX nonzero real argument stays legal ${text}`, source, () => close(text, expected, context({ mode: "CMPLX" })));
}
test("CMPLX i multiplied by real trig is legal", "E-18 explicit example", () => {
  const value = expr("i×sin(30)", context({ mode: "CMPLX" }));
  assert.equal(value.kind, "complex");
  if (value.kind === "complex") {
    assert.ok(value.re.isZero());
    assert.ok(value.im.minus("0.5").abs().lte("1e-14"));
  }
});
for (const text of [
  "sin(1+i)", "cos(1+i)", "tan(1+i)", "asin(i)", "acos(i)", "atan(i)",
  "sinh(i)", "cosh(i)", "tanh(i)", "asinh(i)", "acosh(i)", "atanh(i)",
  "log(i)", "ln(i)", "sqrt(i)", "cbrt(i)", "nroot(3,i)", "(1+i)^2",
  "2^i", "(1+i)!", "nPr(3,i)", "nCr(3,i)", "Rnd(i)",
]) {
  test(`CMPLX rejects complex argument ${text}`, "E-17–19,23–24; real-domain safety", () => error(() => expr(text, context({ mode: "CMPLX" })), "Math ERROR"));
}
for (const [text, re, im] of [
  ["(1+i)²", "0", "2"], ["(1+i)³", "-2", "2"],
  ["(1+i)⁻¹", "0.5", "-0.5"], ["Conjg(2+3i)", "2", "-3"],
] as const) {
  test(`legal complex-native operation ${text}`, "E-19,27", () => {
    const value = expr(text, context({ mode: "CMPLX" }));
    assert.equal(value.kind, "complex");
    if (value.kind === "complex") {
      assert.equal(value.re.toString(), re);
      assert.equal(value.im.toString(), im);
    }
  });
}
test("legal CMPLX Abs", "E-23,28", () => close("Abs(2+2i)", D(8).sqrt().toString(), context({ mode: "CMPLX" })));
test("legal CMPLX arg", "E-28", () => close("arg(2+2i)", "45", context({ mode: "CMPLX" })));
test("legal CMPLX polar literal", "E-26–28", () => {
  const value = expr("sqrt(2)∠45", context({ mode: "CMPLX" }));
  assert.equal(value.kind, "complex");
  if (value.kind === "complex") {
    assert.ok(value.re.minus(1).abs().lte("1e-14"));
    assert.ok(value.im.minus(1).abs().lte("1e-14"));
  }
});

const unsupported = [
  ["Int(2.5)", "int"], ["Intg(-2.5)", "intg"], ["RanInt#(1,2)", "ranint"],
  ["GCD(6,4)", "gcd"], ["LCM(6,4)", "lcm"], ["Min(2,3)", "min"],
  ["Max(2,3)", "max"], ["Mean(2,3)", "mean"], ["Sum(2,3)", "sum"],
  ["Det(1,2,3,4)", "det"], ["ReP(2)", "rep"], ["ImP(2)", "imp"],
  ["Trn(2)", "trn"],
] as const;
const catalogueSource = "E-8 native syntax list; E-17–24,25–28,31–36,40–43 complete native catalogue";
for (const [text, id] of unsupported) {
  test(`exact3650 mode-aware lexer rejects extra ${text}`, catalogueSource, () => error(() => tokenize(text, { model: "fx-3650PII", mode: "COMP" })));
  test(`exact3650 Studio/program preparation rejects extra ${text}`, catalogueSource, () => {
    const calc = new Calculator("fx-3650PII");
    error(() => calc.prepareProgram(`${text}◢`, "COMP"));
  });
  test(`exact3650 AST rejects extra before its arguments ${id}`, `${catalogueSource}; safety invariant`, () => {
    let randomCalls = 0;
    const ctx = context({ random: () => { randomCalls++; return 0.5; } });
    error(() => evaluate(functionExpr(id, [functionExpr("ran")]), ctx));
    assert.equal(randomCalls, 0);
    assert.equal(number(ctx.ans), "9");
    assert.equal(number(ctx.variables.X), "7");
    assert.equal(ctx.polar, undefined);
  });
}
for (const text of ["Mean(2,3)", "Sum(2,3)", "GCD(6,4)", "LCM(6,4)", "Min(2,3)", "Max(2,3)"]) {
  test(`exact3650 calculator error preserves Ans/history ${text}`, "E-14,56; catalogue exclusion", () => {
    const calc = new Calculator("fx-3650PII");
    calc.setExpression("7"); calc.evaluate();
    const historyLength = calc.state.history.length;
    calc.setExpression(text); calc.evaluate();
    assert.equal(calc.state.error, "Syntax ERROR");
    assert.equal(number(calc.state.ans), "7");
    assert.equal(calc.state.history.length, historyLength);
  });
}
for (const model of [undefined, "fx-50FHII"] as const) {
  for (const [text, expected] of [
    ["Int(2.5)", "2"], ["Intg(-2.5)", "-3"], ["RanInt#(1,1)", "1"],
    ["GCD(6,4)", "2"], ["LCM(6,4)", "12"], ["Min(2,3)", "2"],
    ["Max(2,3)", "3"], ["Mean(2,3)", "2.5"], ["Sum(2,3)", "5"],
    ["Det(1,2,3,4)", "-2"], ["ReP(2)", "2"], ["ImP(2)", "0"],
  ] as const) {
    test(`${model ?? "generic"} extra catalogue is not silently 3650-banned ${text}`, "legacy software compatibility; no hardware certification", () => {
      equal(text, expected, context({ model }));
      tokenize(text, { model, mode: "COMP", program: true });
    });
  }
}
test("whole AST preflight prevents earlier random and coordinate side effects", "capability safety invariant", () => {
  let calls = 0;
  const ctx = context({ random: () => { calls++; return 0.5; } });
  error(() => expr("Ran#+Pol(1,1)+Mean(2,3)", ctx));
  assert.equal(calls, 0);
  assert.equal(ctx.polar, undefined);
  assert.equal(number(ctx.ans), "9");
});
test("whole AST preflight prevents prediction and commit callbacks", "E-35 native prediction; capability safety invariant", () => {
  const calls: string[] = [];
  const ctx = context({
    mode: "REG",
    statsPredict: () => { calls.push("predict"); return real(1); },
    onAns: () => calls.push("Ans"), onMemory: () => calls.push("M"),
    onStat: () => calls.push("stat"),
  });
  error(() => expr("ŷ(4)+Mean(2,3)", ctx));
  assert.deepEqual(calls, []);
  assert.equal(number(ctx.ans), "9");
});
for (const type of ["unary", "postfix", "fraction", "dms"] as const) {
  test(`unsupported nested function is traversed inside ${type}`, "recursive AST safety invariant", () => {
    const extra = functionExpr("mean", [functionExpr("ran")]);
    const node: Expr = type === "unary" ? { type, operator: "-", operand: extra }
      : type === "postfix" ? { type, operator: "square", operand: extra }
      : type === "fraction" ? { type, numerator: literal("1"), denominator: extra }
      : { type, degrees: literal("1"), minutes: literal("2"), seconds: extra };
    let calls = 0;
    const ctx = context({ random: () => { calls++; return 0.5; } });
    error(() => evaluate(node, ctx));
    assert.equal(calls, 0);
  });
}

for (const mode of ["COMP", "SD", "REG"] as const) {
  test(`native Pol/Rec legal in ${mode}`, "E-20", () => {
    close("Pol(1,1)", D(2).sqrt().toString(), context({ mode }));
    close("Rec(2,30)", "1.73205080756888", context({ mode }));
  });
}
for (const mode of ["CMPLX", "BASE", "PROG"] as const) {
  for (const name of ["pol", "rec"] as const) {
    test(`${name} static and AST mode rejection ${mode}`, "E-20", () => {
      error(() => assertNativeFunctionSupported(name, "fx-3650PII", mode));
      let calls = 0;
      error(() => evaluate(functionExpr(name, [functionExpr("ran"), literal("1")]), context({ mode, random: () => { calls++; return 0; } })));
      assert.equal(calls, 0);
    });
  }
}
for (const mode of ["CMPLX", "SD", "REG", "BASE", "PROG"] as const) {
  for (const name of ["integral", "derivative"] as const) {
    test(`native calculus rejects ${mode}/${name} before arguments`, "E-21–22", () => {
      let calls = 0;
      error(() => evaluate(functionExpr(name, [functionExpr("ran"), literal("0"), literal("1")]), context({ mode, random: () => { calls++; return 0; } })));
      assert.equal(calls, 0);
      error(() => assertNativeFunctionSupported(name, "fx-3650PII", mode));
    });
  }
}
test("COMP calculus remains legal", "E-21–22", () => close("d/dx(X²,3)", "6"));
for (const name of ["not", "neg"] as const) {
  test(`BASE-only native ${name} is legal`, "E-42–43", () => {
    equal(`${name}(1)`, name === "not" ? "-2" : "-1", context({ mode: "BASE" }));
    tokenize(`${name}(1)`, { model: "fx-3650PII", mode: "BASE", program: true });
  });
  for (const mode of ["COMP", "CMPLX", "SD", "REG"] as const) {
    test(`native ${name} unavailable in ${mode}`, "E-42–43", () => error(() => expr(`${name}(1)`, context({ mode }))));
  }
}
const sdKeys = new Set(["n", "sumX", "sumX2", "meanX", "sx", "sigmaX", "minX", "maxX"]);
for (const name of Object.keys(NATIVE_3650_FUNCTION_PAGES).filter(name => name.startsWith("stat."))) {
  test(`native statistical retrieval ID ${name}`, NATIVE_3650_FUNCTION_PAGES[name], () => {
    assertNativeFunctionSupported(name, "fx-3650PII", "REG");
    if (sdKeys.has(name.slice(5))) assertNativeFunctionSupported(name, "fx-3650PII", "SD");
    else error(() => assertNativeFunctionSupported(name, "fx-3650PII", "SD"));
    error(() => assertNativeFunctionSupported(name, "fx-3650PII", "COMP"));
  });
}
for (const key of ["q1", "median", "q3", "madeUp"]) {
  test(`extra statistical retrieval ${key} is not native`, "E-31,33–36 native command reference", () => error(() => evaluate(functionExpr(`stat.${key}`), context({ mode: "SD" }))));
}

for (const [angle, bound] of [["DEG", "9e9"], ["RAD", "157079632.7"], ["GRA", "1e10"]] as const) {
  test(`strict trig limit ${angle}`, "E-54 visually verified strict <", () => {
    const ctx = context({ angle });
    error(() => expr(`sin(${bound})`, ctx), "Math ERROR");
    error(() => expr(`cos(-${bound})`, ctx), "Math ERROR");
    error(() => expr(`Rec(1,${bound})`, ctx), "Math ERROR");
    assert.equal(ctx.rectangular, undefined);
  });
}
for (const [name, bound, above] of [
  ["sinh", "230.2585092", "230.25850921"], ["cosh", "230.2585092", "230.25850921"],
  ["asinh", "4.999999999e99", "5e99"], ["acosh", "4.999999999e99", "5e99"],
  ["atanh", "0.9999999999", "0.99999999995"],
] as const) {
  test(`inclusive native domain ${name}`, "E-54 visually verified ≤", () => {
    assert.ok(D(number(expr(`${name}(${bound})`))).isFinite());
    error(() => expr(`${name}(${above})`), "Math ERROR");
    if (name !== "acosh") error(() => expr(`${name}(-${above})`), "Math ERROR");
  });
  for (const model of [undefined, "fx-50FHII"] as const) {
    test(`${model ?? "generic"} does not inherit ${name} native limit`, "legacy compatibility, not hardware evidence", () => assert.ok(D(number(expr(`${name}(${above})`, context({ model })))).isFinite()));
  }
}
for (const text of ["nPr(10000000000,1)", "nCr(10000000000,1)", "nPr(1000,1000)", "nCr(200,100)"]) {
  test(`native permutation/combination domain ${text}`, "E-55 n<1e10 and factorial-ratio range", () => error(() => expr(text), "Math ERROR"));
}
test("large legal native combination", "E-55 factorial-ratio range", () => close("nCr(100,50)", nCr(D(100), D(50))!.toString(), context(), "1e15"));
test("combination generic profile keeps finite larger ratio case", "legacy compatibility, not hardware evidence", () => assert.ok(D(number(expr("nCr(200,100)", context({ model: undefined })))).lt("1e100")));
test("native coordinate domain rejects negative radius", "E-55 r≥0", () => error(() => expr("Rec(-1,30)"), "Math ERROR"));
test("native coordinate magnitude validated before Pol side effect", "E-55 coordinate magnitude", () => {
  const ctx = context();
  error(() => expr("Pol(9.9999999999e99,0)", ctx), "Math ERROR");
  assert.equal(ctx.polar, undefined);
});

for (const [text, expected] of [["Rnd(2.49)", "2"], ["Rnd(2.5)", "3"], ["Rnd(-2.5)", "-3"], ["Rnd(7/4)-Rnd(7/4-0.5)", "1"]] as const) {
  test(`date-agent native Fix0/Rnd support ${text}`, "E-6,24,50–51", () => equal(text, expected, context({ display: { ...defaultDisplay(), display: "FIX", digits: 0 } })));
}
test("native negative cbrt retained for cubic-agent expressions", "E-19,55", () => equal("cbrt(-8)+cbrt(27)", "1"));
test("nested Rnd arithmetic retained", "E-24,51", () => equal("Rnd(2+Rnd(2.49))", "4", context({ display: { ...defaultDisplay(), display: "FIX", digits: 0 } })));

const fromSeconds = (degrees: string, minutes: string, seconds: string) => D(degrees).plus(D(minutes).div(60)).plus(D(seconds).div(3600));
for (const [value, expected] of [
  [D("2.255"), "2°15°18"],
  [fromSeconds("2", "15", "59.9999996"), "2°16°0"],
  [fromSeconds("1", "59", "59.9999996"), "2°0°0"],
  [fromSeconds("1", "59", "59.9999996").neg(), "−2°0°0"],
  [fromSeconds("0", "0", "59.9999994"), "0°0°59.999999"],
  [D("-1e-12"), "0°0°0"],
  [D(0), "0°0°0"],
] as const) {
  test(`DMS canonical carry/sign ${expected}`, "E-13 sexagesimal arithmetic; software invariant, six-place precision not ROM-certified", () => assert.equal(formatDMS(value, "fx-3650PII"), expected));
}
const maxDMS = fromSeconds("9999999", "59", "59");
for (const sign of [1, -1]) {
  test(`native DMS conversion inclusive endpoint sign ${sign}`, "E-55 0≤|x|≤9999999°59′59″", () => assert.equal(formatDMS(maxDMS.mul(sign), "fx-3650PII"), `${sign < 0 ? "−" : ""}9999999°59°59`));
  test(`native DMS conversion above endpoint sign ${sign}`, "E-55", () => error(() => formatDMS(maxDMS.plus("1e-9").mul(sign), "fx-3650PII"), "Math ERROR"));
}
test("model-aware formatReal raises true CalcError for DMS conversion domain", "E-55–56", () => error(() => formatReal(D(10000000), { dms: true, model: "fx-3650PII" }), "Math ERROR"));
test("DMS conversion range gate available before UI commit", "E-55–56; API safety invariant", () => error(() => assertDMSConversionRange(D(10000000), "fx-3650PII"), "Math ERROR"));
for (const model of [undefined, "fx-50FHII"] as const) {
  test(`${model ?? "generic"} DMS range is not 3650-banned`, "legacy compatibility, no hardware certification", () => assert.equal(formatDMS(D(10000000), model), "10000000°0°0"));
}
for (const [d, m, s] of [["1", "-1", "0"], ["1", "0", "-1"], ["1e100", "0", "0"], ["1", "1e100", "0"], ["1", "0", "1e100"]] as const) {
  test(`native DMS component domain ${d}/${m}/${s}`, "E-55 |a|,b,c<1e100; b,c≥0", () => error(() => dmsToDecimal(D(d), D(m), D(s), "fx-3650PII"), "Math ERROR"));
}
test("native DMS input permits over-59 minutes rather than invented ban", "E-55 separate component and conversion rows", () => equal("2°120°0°", "4"));
test("negative DMS input keeps the whole-value sign", "E-13,55", () => equal("-2°30°0°", "-2.5"));
test("DMS component input is not restricted to conversion range", "E-55 separate component and conversion rows", () => assert.equal(dmsToDecimal(D(10000000), D(0), D(0), "fx-3650PII").toString(), "10000000"));
test("DMS formatting never returns nonfinite success", "numeric safety invariant", () => error(() => formatDMS(D(Infinity)), "Math ERROR"));
test("no speculative underflow policy added", "E-54 underflow behavior not determined", () => equal("1e-120", "1e-120"));

console.log(JSON.stringify({ passed, failed, source: "fx-3650PII_EN.pdf RJA527880-001V01", physicalDeviceVerified: false, exact50FHProfileVerified: false }));
process.exitCode = failed ? 1 : 0;
