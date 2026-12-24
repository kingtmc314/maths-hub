import assert from "node:assert/strict";
import {
  D,
  defaultDisplay,
  decodeBaseLiteral,
  factorial,
  formatBase,
  formatReal,
  parseBaseNumberToken,
  round15,
  roundToDisplay,
} from "../client/src/engine/numeric";
import { cPow } from "../client/src/engine/complex";
import { evaluate, validateResult } from "../client/src/engine/evaluator";
import { parseExpression } from "../client/src/engine/parser";
import { tokenize } from "../client/src/engine/tokenizer";
import {
  CalcError,
  complex,
  real,
  type EvalContext,
  type Scalar,
  type Token,
} from "../client/src/engine/types";

// Software/manual-supported regressions, not a physical Casio ROM oracle.
let passed = 0;
let failed = 0;
function test(name: string, run: () => void) {
  try {
    run();
    passed++;
    console.log(`PASS ${name}`);
  } catch (error) {
    failed++;
    console.error(`FAIL ${name}: ${String(error)}`);
  }
}
function context(overrides: Partial<EvalContext> = {}): EvalContext {
  return {
    variables: { X: real(7), Y: real(8), A: real(42) },
    ans: real(9),
    model: "fx-3650PII",
    angle: "RAD",
    mode: "COMP",
    base: "DEC",
    random: () => 0.999,
    ...overrides,
  };
}
function expr(text: string, ctx = context()): Scalar {
  const options = {
    model: ctx.model,
    mode: ctx.mode,
    ...(ctx.mode === "BASE" ? { base: ctx.base } : {}),
  };
  return evaluate(
    parseExpression(tokenize(text, options), { model: ctx.model }),
    ctx
  );
}
function actual(value: Scalar): string {
  assert.equal(value.kind, "real");
  return value.kind === "real" ? value.value.toString() : "complex";
}
function equal(text: string, expected: string, ctx = context()) {
  assert.equal(actual(expr(text, ctx)), expected);
}
function close(
  text: string,
  expected: string,
  tolerance: string,
  ctx = context()
) {
  const value = expr(text, ctx);
  assert.equal(value.kind, "real");
  assert.ok(
    value.kind === "real" && value.value.minus(expected).abs().lte(tolerance),
    `${text}: ${actual(value)}`
  );
}
function error(run: () => unknown, code = "Math ERROR") {
  assert.throws(
    run,
    (err: unknown) => err instanceof CalcError && err.code === code
  );
}

for (const [text, expected] of [
  ["1≤2", "1"],
  ["2≤1", "0"],
  ["2≥1", "1"],
  ["1≥2", "0"],
  ["1≠2", "1"],
  ["2≠2", "0"],
  ["1<=2", "1"],
  ["2>=1", "1"],
  ["1!=2", "1"],
  ["1<>2", "1"],
] as const) {
  test(`comparison token ${text}`, () => equal(text, expected));
}
test("Unicode comparisons preserve following program tokens", () => {
  const tokens = tokenize("A≤1⇒Goto 9:A≥2⇒Goto 8:A≠3⇒Goto 7", {
    program: true,
  });
  assert.deepEqual(
    tokens.filter(t => t.type === "op").map(t => t.id),
    ["≤", "⇒", "≥", "⇒", "≠", "⇒"]
  );
  assert.equal(
    tokens.filter(t => t.type === "cmd" && t.id === "Goto").length,
    3
  );
});

for (const text of [
  "1e100",
  "1e99×10",
  "(1e99×10)÷10",
  "(1e99×10)<1",
  "0^0",
  "0^-1",
  "70!",
  "sinh(231)",
  "(-2)^0.5",
  "(-8)^(1/2)",
  "sqrt(-1)",
]) {
  test(`real error ${text}`, () => error(() => expr(text)));
}
test("nonfinite literal AST is CalcError", () =>
  error(() =>
    evaluate(
      { type: "number", value: D(Infinity), text: "Infinity" },
      context()
    )
  ));
test("nonfinite variable is CalcError", () =>
  error(() => expr("A", context({ variables: { A: real(NaN) } }))));
test("nonfinite random is CalcError", () =>
  error(() => expr("Ran#", context({ random: () => NaN }))));
test("boundary 1e99 remains legal", () => equal("1e99", "1e+99"));
test("factorial69 remains legal", () =>
  assert.ok(D(actual(expr("69!"))).lt("1e100")));
test("generic factorial70 preserves legacy profile", () =>
  equal(
    "70!",
    round15(factorial(D(70))!).toString(),
    context({ model: undefined })
  ));
test("generic magnitude preserves compatibility", () =>
  equal("1e100", "1e+100", context({ model: undefined })));
test("50FH numeric range is not invented from PLUS", () =>
  equal("1e100", "1e+100", context({ model: "fx-50FHII" })));
for (const [text, expected] of [
  ["1e50^1", "1e+50"],
  ["1e30^3", "1e+90"],
  ["1e90^-2", "1e-180"],
  ["(-8)^(1/3)", "-2"],
  ["(-8)^(2/3)", "4"],
  ["(-8)^(-1/3)", "-0.5"],
  ["(-32)^0.2", "-2"],
  ["(-8)^(2/6)", "-2"],
  ["(-8)^(1┘1┘3)", "16"],
  ["(-8)^2", "64"],
  ["3x√(-8)", "-2"],
  ["1.5x√(-8)", "4"],
  ["nroot(3,-8)", "-2"],
  ["2+nroot(3,-8)", "0"],
  ["log(2,16)", "4"],
  ["ln(1)", "0"],
  ["pi-3.14159265358980", "0"],
  ["e-2.71828182845904", "0"],
  ["10nCr2(2+1)", "210"],
  ["2×10nCr2(2+1)", "420"],
  ["2(2+1)nCr2", "15"],
  ["1 or 10 and 0", "1"],
  ["1 xor 10 and 0", "1"],
] as const)
  test(`real value ${text}`, () => equal(text, expected));
test("private cPow unused square removed", () =>
  assert.equal(actual(cPow(real("1e50"), real(1))), "1e+50"));
test("negative fractional variable is not guessed into 1/3", () =>
  error(() =>
    expr("(-8)^A", context({ variables: { A: real("0.333333333333333") } }))
  ));
test("near-one logarithm keeps Decimal input", () =>
  close(
    "ln(1.00000000000001)",
    D("1.00000000000001").ln().toString(),
    "1e-28"
  ));
test("near-one log quotient stays accurate", () =>
  close(
    "log(1.000000001,10)",
    D(10).ln().div(D("1.000000001").ln()).toString(),
    "0.00001"
  ));
for (const text of ["log(1,2)", "log(0,2)", "log(2,0)", "ln(0)", "nroot(2,-1)"])
  test(`function domain ${text}`, () => error(() => expr(text)));
for (const angle of ["DEG", "RAD", "GRA"] as const)
  test(`3650 trig range ${angle}`, () =>
    error(() => expr("sin(1e11)", context({ angle }))));
for (const text of ["E", "F"])
  test(`3650 rejects memory ${text}`, () =>
    error(() => expr(text), "Syntax ERROR"));
test("generic E/F variables remain supported", () =>
  equal(
    "E+F",
    "5",
    context({ model: undefined, variables: { E: real(2), F: real(3) } })
  ));

for (const text of [
  "(1+i)^2",
  "(1+i)^0.5",
  "2^i",
  "sqrt(1+i)",
  "sqrt(-1)",
  "(-1)^0.5",
  "nroot(2,-1)",
]) {
  test(`CMPLX restricted ${text}`, () =>
    error(() => expr(text, context({ mode: "CMPLX" }))));
}
for (const [text, re, im] of [
  ["(1+i)²", "0", "2"],
  ["(1+i)³", "-2", "2"],
  ["(1+i)⁻¹", "0.5", "-0.5"],
] as const) {
  test(`CMPLX postfix ${text}`, () => {
    const value = expr(text, context({ mode: "CMPLX" }));
    assert.equal(value.kind, "complex");
    if (value.kind === "complex") {
      assert.equal(value.re.toString(), re);
      assert.equal(value.im.toString(), im);
    }
  });
}
test("complex component overflow is CalcError", () =>
  error(() => expr("(1e99+i)×10", context({ mode: "CMPLX" }))));
test("complex private multiplication temp may exceed range", () => {
  const v = expr("(1e60+1e60i)÷(1e60+1e60i)", context({ mode: "CMPLX" }));
  assert.equal(v.kind, "complex");
  if (v.kind === "complex") {
    assert.ok(v.re.eq(1));
    assert.ok(v.im.eq(0));
  }
});
for (const text of ["Pol(1,1)", "Rec(1,0)"])
  test(`CMPLX excludes ${text}`, () =>
    error(() => expr(text, context({ mode: "CMPLX" })), "Syntax ERROR"));

test("FIX retains trailing zeros", () =>
  assert.equal(
    formatReal(D(400), { display: "FIX", digits: 3 }).main,
    "400.000"
  ));
test("FIX formats zero", () =>
  assert.equal(formatReal(D(0), { display: "FIX", digits: 3 }).main, "0.000"));
test("FIX rounded negative zero is unsigned", () =>
  assert.equal(
    formatReal(D("-0.0001"), { display: "FIX", digits: 3 }).main,
    "0.000"
  ));
for (const [value, digits, main, exponent] of [
  ["0.142857142857143", 5, "1.4286", "−01"],
  ["0.142857142857143", 0, "1.428571429", "−01"],
  ["9.999", 3, "1.00", "01"],
  ["0", 3, "0.00", "00"],
] as const) {
  test(`SCI significant digits ${digits}/${value}`, () =>
    assert.deepEqual(formatReal(D(value), { display: "SCI", digits }), {
      main,
      exponent,
      scientific: true,
    }));
}
for (const value of [
  "0.1234567899",
  "0.2236067977",
  "0.09502547354",
  "-0.09502547354",
])
  test(`Norm no character slicing ${value}`, () =>
    assert.equal(formatReal(D(value)).main, value));
test("negative proper fraction retains sign", () =>
  assert.equal(formatReal(D("-0.5"), { fraction: "ab/c" }).main, "−1┘2"));
test("long fraction falls back to decimal", () =>
  assert.ok(
    !formatReal(D(996985).div(988027), { fraction: "ab/c" }).main.includes("┘")
  ));
test("Rnd FIX3 changes internal number", () =>
  equal(
    "Rnd(200/7)×14",
    "399.994",
    context({ display: { ...defaultDisplay(), display: "FIX", digits: 3 } })
  ));
test("Rnd SCI3 uses significant digits", () =>
  equal(
    "Rnd(200/7)",
    "28.6",
    context({ display: { ...defaultDisplay(), display: "SCI", digits: 3 } })
  ));
test("Rnd SCI0 means ten digits", () =>
  assert.equal(
    roundToDisplay(D(1).div(7), { display: "SCI", digits: 0 }).toString(),
    "0.1428571429"
  ));
test("Rnd FIX2 compound example", () =>
  equal(
    "Rnd(1/3)×3",
    "0.99",
    context({ display: { ...defaultDisplay(), display: "FIX", digits: 2 } })
  ));
for (const [text, expected] of [
  ["Ran#", "0.999"],
  ["100Ran#", "99.9"],
  ["1000Ran#", "999"],
  ["Ran#()", "0.999"],
] as const)
  test(`Ran# zero arity ${text}`, () => equal(text, expected));
test("Ran# AST has zero arguments", () =>
  assert.deepEqual(
    (parseExpression(tokenize("Ran#")) as { args: unknown[] }).args,
    []
  ));
test("EXP postfix applies to scientific value", () =>
  equal("2EXP3²", "4000000"));

test("DRG radian marker converts without changing setup", () => {
  const ctx = context({ angle: "DEG" });
  close("(pi/2)ʳ", "90", "1e-10", ctx);
  assert.equal(ctx.angle, "DEG");
});
test("DRG gradian marker converts without changing setup", () =>
  close("50ᵍ", "45", "1e-10", context({ angle: "DEG" })));
test("DRG explicit degree token stays distinct from DMS", () => {
  const ast = parseExpression([
    { type: "num", value: D(180), text: "180" },
    { type: "postfix", id: "toDeg", text: "°" },
  ]);
  assert.ok(
    D(actual(evaluate(ast, context())))
      .minus(D(Math.PI))
      .abs()
      .lte("1e-14")
  );
});

for (const [base, text, expected] of [
  ["BIN", "10+1", "3"],
  ["OCT", "10+1", "9"],
  ["HEX", "1F+1", "32"],
  ["DEC", "7/2", "3"],
  ["DEC", "-7/2", "-3"],
  ["DEC", "7/2×2", "6"],
  ["BIN", "1111111111", "-1"],
  ["OCT", "7777777777", "-1"],
  ["HEX", "FFFFFFFF", "-1"],
  ["DEC", "hFFFFFFFF", "-1"],
  ["BIN", "d5+h5", "10"],
  ["DEC", "d-5", "-5"],
  ["DEC", "-2147483648", "-2147483648"],
  ["DEC", "1 or 10 and 0", "1"],
] as const) {
  test(`BASE ${base}/${text}`, () =>
    equal(text, expected, context({ mode: "BASE", base })));
}
for (const [base, text, code] of [
  ["BIN", "2", "Syntax ERROR"],
  ["OCT", "8", "Syntax ERROR"],
  ["DEC", "1.5", "Syntax ERROR"],
  ["DEC", "1e3", "Syntax ERROR"],
  ["DEC", "1EXP3", "Syntax ERROR"],
  ["DEC", "1┘2", "Syntax ERROR"],
  ["DEC", "pi", "Syntax ERROR"],
  ["DEC", "sqrt(9)", "Syntax ERROR"],
  ["DEC", "1²", "Syntax ERROR"],
  ["DEC", "h", "Syntax ERROR"],
  ["DEC", "2147483647+1", "Math ERROR"],
  ["DEC", "-2147483648-1", "Math ERROR"],
  ["DEC", "4294967296 and 1", "Math ERROR"],
  ["BIN", "111111111+1", "Math ERROR"],
  ["BIN", "d512", "Math ERROR"],
] as const) {
  test(`BASE rejects ${base}/${text}`, () =>
    error(() => expr(text, context({ mode: "BASE", base })), code));
}
test("BASE memory var is not hex digit", () => {
  const ctx = context({ mode: "BASE", base: "HEX" });
  assert.equal(
    actual(
      evaluate(parseExpression([{ type: "var", text: "A", id: "A" }]), ctx)
    ),
    "42"
  );
});
test("BASE program bare A remains variable", () => {
  const ctx = context({ mode: "BASE", base: "HEX" });
  assert.equal(
    actual(
      evaluate(
        parseExpression(
          tokenize("A", { program: true, mode: "BASE", base: "HEX" })
        ),
        ctx
      )
    ),
    "42"
  );
});
test("BASE program literal uses runtime base", () => {
  const ast = parseExpression(
    tokenize("10+1", { program: true, mode: "BASE", base: "DEC" })
  );
  assert.equal(
    actual(evaluate(ast, context({ mode: "BASE", base: "BIN" }))),
    "3"
  );
});
test("BASE program alphanumeric literal uses runtime HEX", () => {
  const ast = parseExpression(
    tokenize("1F+1", { program: true, mode: "BASE", base: "DEC" })
  );
  assert.equal(
    actual(evaluate(ast, context({ mode: "BASE", base: "HEX" }))),
    "32"
  );
});
for (const [radix, text] of [
  [2, "1111111111"],
  [8, "7777777777"],
  [16, "FFFFFFFF"],
] as const)
  test(`BASE direct-token width ${radix}`, () => {
    const token = {
      type: "num",
      text,
      value: D(
        BigInt(
          (radix === 2 ? "0b" : radix === 8 ? "0o" : "0x") + text
        ).toString()
      ),
      base: radix,
    } as Token;
    assert.equal(
      actual(
        evaluate(
          parseExpression([token]),
          context({ mode: "BASE", base: "DEC" })
        )
      ),
      "-1"
    );
  });
test("radix-aware DEL helper preserves numeric meaning", () =>
  assert.equal(parseBaseNumberToken("hA", 16, true).value?.toString(), "10"));
test("base literal full word rejects excess width", () =>
  error(() => decodeBaseLiteral("10000000000", "BIN")));
test("base negative display width", () =>
  assert.equal(formatBase(D(-1), "BIN").main, "1111111111"));
test("BASE unary minus applies after signed HEX decode", () =>
  equal("-FFFFFFFF", "1", context({ mode: "BASE", base: "HEX" })));
test("BASE explicit negative prefix can be negated", () =>
  equal("-d-5", "5", context({ mode: "BASE" })));
test("forceBase DEC checks range", () =>
  assert.equal(
    formatReal(D("2147483648"), { forceBase: "DEC" }).main,
    "Math ERROR"
  ));
test("statement validation truncates BASE", () =>
  assert.equal(
    actual(validateResult(real("-3.5"), context({ mode: "BASE" }))),
    "-3"
  ));
test("added program setup command tokens", () =>
  assert.deepEqual(
    tokenize("Dec:Hex:Bin:Oct:FreqOn:FreqOff", { program: true })
      .filter(t => t.type === "cmd")
      .map(t => t.id),
    ["Dec", "Hex", "Bin", "Oct", "FreqOn", "FreqOff"]
  ));

test("native program data and memory command tokens", () =>
  assert.deepEqual(
    tokenize("DT:M+:M-:M−", { program: true })
      .filter(t => t.type === "cmd")
      .map(t => t.id),
    ["DT", "M+", "M-", "M-"]
  ));

test("M arithmetic is not a native memory command", () => {
  for (const text of ["M+1", "M-X", "M-1", "(M+B)", "Y-M+1"]) {
    assert.ok(!tokenize(text, { program: true }).some(t => t.type === "cmd"));
  }
});
test("native memory postfix accepts end and newline boundaries", () => {
  const tokens = tokenize("1M+\n2M-:M+", { program: true });
  assert.deepEqual(
    tokens.filter(t => t.type === "cmd").map(t => t.id),
    ["M+", "M-", "M+"]
  );
});

for (const [text, expected, tol] of [
  ["∫(ln(X),1,e)", "1", "1e-5"],
  ["∫(X²,0,1)", D(1).div(3).toString(), "1e-10"],
  ["∫(X²,1,0)", D(-1).div(3).toString(), "1e-10"],
  ["d/dx(sin(X),pi/2)", "0", "1e-10"],
  ["d/dx(X²,3)", "6", "1e-10"],
  ["d/dx((X-10)³+X,10,0.01)", "1", "0.01"],
  ["d/dx((X-10)³+X,10)", "1", "1e-10"],
  ["d/dx(X³,0)", "0", "1e-10"],
] as const)
  test(`calculus converges ${text}`, () => close(text, expected, tol));
for (const mode of ["CMPLX", "SD", "REG", "BASE", "PROG"] as const)
  for (const text of ["∫(X²,0,1)", "d/dx(X²,3)"])
    test(`calculus unavailable ${mode}/${text}`, () =>
      error(() => expr(text, context({ mode })), "Syntax ERROR"));
for (const text of ["∫(X²,0,1)", "d/dx(X²,3)"])
  test(`50FH calculus unavailable ${text}`, () =>
    error(() => expr(text, context({ model: "fx-50FHII" })), "Syntax ERROR"));
test("generic COMP calculus remains available", () =>
  close("d/dx(X²,3)", "6", "1e-10", context({ model: undefined })));
for (const text of [
  "∫(Pol(X,1),0,1)",
  "d/dx(Rec(X,0),2)",
  "∫(1+∫(X,0,1),0,1)",
  "∫(X,0,d/dx(X²,1))",
  "d/dx(X²,2,∫(X,0,1))",
  "∫(1┘Pol(X,1),0,1)",
  "∫((∫(X,0,1))²,0,1)",
]) {
  test(`calculus forbidden AST ${text}`, () =>
    error(() => expr(text), "Syntax ERROR"));
}
test("invalid calculus has no coordinate side effects", () => {
  const ctx = context();
  error(() => expr("∫(Rec(X,0),0,1)", ctx), "Syntax ERROR");
  assert.equal(actual(ctx.variables.X), "7");
  assert.equal(actual(ctx.variables.Y), "8");
  assert.equal(ctx.rectangular, undefined);
});
test("divergent integral never returns partial success", () =>
  error(() => expr("∫(1/X²,0,1)"), "Time Out Error"));
test("endpoint singular integral converges or reports failure", () => {
  try {
    close("∫(1/sqrt(X),0,1)", "2", "1e-5");
  } catch (err) {
    assert.ok(
      err instanceof CalcError &&
        ["Time Out Error", "Math ERROR"].includes(err.code)
    );
  }
});
test("calculus restores absent X property", () => {
  const ctx = context({ variables: {} });
  expr("d/dx(X²,3)", ctx);
  assert.ok(!Object.prototype.hasOwnProperty.call(ctx.variables, "X"));
});
test("calculus restores X on error", () => {
  const ctx = context();
  error(() => expr("d/dx(ln(X),0)", ctx));
  assert.equal(actual(ctx.variables.X), "7");
  assert.equal(actual(ctx.ans), "9");
});

const predictionCalls: string[] = [];
const predictionContext = () =>
  context({
    mode: "REG",
    statsPredict: (name, input) => {
      predictionCalls.push(name);
      return real(input.mul(3).plus(2));
    },
  });
for (const [text, expected] of [
  ["4ŷ", "14"],
  ["4xHat", "14"],
  ["4xHat1", "14"],
  ["4xHat2", "14"],
  ["4+2ŷ", "12"],
  ["ŷ", "29"],
  ["ŷ(4)", "14"],
] as const)
  test(`prediction immediate operand ${text}`, () =>
    equal(text, expected, predictionContext()));
test("prediction callback names are unprefixed", () =>
  assert.ok(
    predictionCalls.includes("xHat2") && predictionCalls.includes("yHat")
  ));
test("postfix prediction tokens supported", () => {
  const tokens: Token[] = [
    { type: "num", text: "4", value: D(4) },
    { type: "postfix", text: "ŷ", id: "stat.yHat" },
  ];
  assert.equal(
    actual(evaluate(parseExpression(tokens), predictionContext())),
    "14"
  );
});
test("atomic const.N value survives parser", () => {
  const tokens: Token[] = [
    { type: "num", text: "2", value: D(2) },
    { type: "const", text: "c₀", id: "const.0", value: D(299792458) },
  ];
  assert.equal(
    actual(evaluate(parseExpression(tokens), context({ model: "fx-50FHII" }))),
    "599584916"
  );
});
test("validation rejects invalid callback result", () =>
  error(() =>
    expr("4ŷ", context({ mode: "REG", statsPredict: () => real(Infinity) }))
  ));
test("validation rejects complex in COMP", () =>
  error(() => validateResult(complex(2, 3), context())));

console.log(JSON.stringify({ passed, failed, physicalDeviceVerified: false }));
process.exitCode = failed ? 1 : 0;
