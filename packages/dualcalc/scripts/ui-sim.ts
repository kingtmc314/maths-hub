import { Calculator } from "../client/src/engine/calculator";
import { explainTokens } from "../client/src/engine/explain";
import { hasGlyph } from "../client/src/components/calculator/lcd-font";

let failures = 0;

function pressAll(calc: Calculator, keys: string[]) {
  for (const key of keys) calc.press(key);
}

function text(calc: Calculator): string {
  const r = calc.state.resultText;
  if (!r) return calc.state.error ?? "(none)";
  return `${r.main}${r.scientific ? `e${r.exponent}` : ""}`;
}

function check(name: string, calc: Calculator, expected: string) {
  const got = text(calc);
  const ok = got === expected;
  if (!ok) failures++;
  console.log(`${ok ? "ok  " : "FAIL"} ${name}: ${got}${ok ? "" : ` (want ${expected})`}`);
}

// 1. fx-50FH II treats omitted × exactly like ×: 2 ÷ 2(2+2) = 4
{
  const calc = new Calculator("fx-50FHII");
  pressAll(calc, ["2", "div", "2", "lparen", "2", "add", "2", "rparen", "exe"]);
  check("50FH 2÷2(2+2)", calc, "4");
}
// 1b. fx-3650P II gives omitted × higher priority: 2 ÷ 2(2+2) = 0.25
{
  const calc = new Calculator("fx-3650PII");
  pressAll(calc, ["2", "div", "2", "lparen", "2", "add", "2", "rparen", "exe"]);
  check("3650 2÷2(2+2)", calc, "0.25");
}
// 2. Explicit multiplication: 2 ÷ 2 × (2+2) = 4
{
  const calc = new Calculator("fx-50FHII");
  pressAll(calc, ["2", "div", "2", "mul", "lparen", "2", "add", "2", "rparen", "exe"]);
  check("2÷2×(2+2)", calc, "4");
}
// 3. sin 30 = 0.5
{
  const calc = new Calculator();
  pressAll(calc, ["sin", "3", "0", "rparen", "exe"]);
  check("sin 30", calc, "0.5");
}
// 4. 1/2 + 1/2 = 1
{
  const calc = new Calculator();
  pressAll(calc, ["1", "frac", "2", "add", "1", "frac", "2", "exe"]);
  check("1/2 + 1/2", calc, "1");
}
// 5. 5! = 120
{
  const calc = new Calculator();
  pressAll(calc, ["5", "shift", "xinv", "exe"]);
  check("5!", calc, "120");
}
// 6. sqrt 9 = 3
{
  const calc = new Calculator();
  pressAll(calc, ["sqrt", "9", "rparen", "exe"]);
  check("√9", calc, "3");
}
// 7. 10^3 = 1000
{
  const calc = new Calculator();
  pressAll(calc, ["shift", "log", "3", "exe"]);
  check("10^3", calc, "1000");
}
// 8. Main fraction key converts decimal/fraction; SHIFT switches mixed/improper.
{
  const calc = new Calculator();
  pressAll(calc, ["1", "frac", "3", "exe"]);
  check("1/3 as fraction", calc, "1┘3");
  calc.press("frac");
  check("1/3 decimal", calc, "0.3333333333");
  calc.press("frac");
  check("1/3 fraction again", calc, "1┘3");
}
// 9. Division by zero
{
  const calc = new Calculator();
  pressAll(calc, ["1", "div", "0", "exe"]);
  const ok = calc.state.error === "Math ERROR";
  if (!ok) failures++;
  console.log(`${ok ? "ok  " : "FAIL"} 1÷0 error: ${calc.state.error}`);
}
// 10. SD mode mean
{
  const calc = new Calculator();
  pressAll(calc, ["mode"]);
  calc.selectMenu(3);
  pressAll(calc, ["1", "mplus", "2", "mplus", "3", "mplus"]);
  calc.press("shift");
  calc.press("2");
  calc.selectMenu(0);
  calc.press("exe");
  check("SD mean 1,2,3", calc, "2");
}
// 11. 3650 FMLA key inserts integral
{
  const calc = new Calculator("fx-3650PII");
  calc.press("fmla");
  const ok = calc.state.tokens.map((t) => t.text).join("") === "∫(";
  if (!ok) failures++;
  console.log(`${ok ? "ok  " : "FAIL"} 3650 ∫dx key: ${calc.state.tokens.map((t) => t.text).join("")}`);
  calc.press("shift");
  calc.press("fmla");
  const ok2 = calc.state.tokens.map((t) => t.text).join("").includes("d/dx(");
  if (!ok2) failures++;
  console.log(`${ok2 ? "ok  " : "FAIL"} 3650 d/dx key: ${calc.state.tokens.map((t) => t.text).join("")}`);
}
{
  const ok = hasGlyph("∫");
  if (!ok) failures++;
  console.log(`${ok ? "ok  " : "FAIL"} LCD integral glyph exists`);
}
// 12. Formula menu quadratic
{
  const calc = new Calculator();
  calc.press("fmla");
  calc.selectMenu(0);
  pressAll(calc, ["1", "exe", "sub", "3", "exe", "2", "exe"]);
  check("FMLA quadratic", calc, "2");
  console.log("   aux:", calc.state.auxText);
}
// 12b. Real Formula No.? entry: FMLA → 0 → 1 loads quadratic 01.
{
  const calc = new Calculator();
  calc.press("fmla");
  pressAll(calc, ["0", "1"]);
  const loaded = calc.state.menu === null && calc.state.formulaRun?.formula.id === 1;
  if (!loaded) failures++;
  console.log(`${loaded ? "ok  " : "FAIL"} FMLA Formula No. 01 loads quadratic`);
  pressAll(calc, ["1", "exe", "sub", "3", "exe", "2", "exe"]);
  check("FMLA 01 typed values", calc, "2");
}
// 12c. Formula No.? accepts arrow preview + EXE.
{
  const calc = new Calculator();
  calc.press("fmla");
  calc.press("down");
  calc.press("exe");
  const loaded = calc.state.formulaRun?.formula.id === 2;
  if (!loaded) failures++;
  console.log(`${loaded ? "ok  " : "FAIL"} FMLA preview down + EXE loads formula 02`);
}
// 13. Constant menu: ten real 4-item pages, starting with proton mass.
{
  const calc = new Calculator();
  calc.press("shift");
  calc.press("7");
  const pageOk = calc.state.menu?.pages?.length === 10;
  if (!pageOk) failures++;
  console.log(`${pageOk ? "ok  " : "FAIL"} CONST has 10 pages (${calc.state.menu?.pages?.length})`);
  calc.selectMenu(0);
  const first = calc.state.tokens[0];
  const firstOk = !!first && first.type === "const" && Math.abs(first.value!.toNumber() - 1.67262171e-27) < 1e-35;
  if (!firstOk) failures++;
  console.log(`${firstOk ? "ok  " : "FAIL"} CONST 1-1 proton mass: ${first?.text}`);
}
{
  const calc = new Calculator();
  calc.press("shift");
  calc.press("7");
  calc.press("right");
  calc.press("1");
  const first = calc.state.tokens[0];
  const ok = !!first && first.type === "const" && Math.abs(first.value!.toNumber() - 5.291772108e-11) < 1e-22;
  if (!ok) failures++;
  console.log(`${ok ? "ok  " : "FAIL"} CONST 2-1 Bohr radius after ▶ + 1: ${first?.text}`);
}
// 14. Program run with prompts
{
  const calc = new Calculator();
  const saved = calc.saveProgram("P1", "?→A:?→B:A+B", "COMP", "sum");
  console.log("   save:", saved);
  calc.runProgram("P1");
  calc.setExpression("3");
  calc.press("exe");
  calc.setExpression("4");
  calc.press("exe");
  check("P1 3+4", calc, "7");
  console.log("   output:", calc.state.running?.output.map((o) => o.text));
}
// 15. Ans chaining
{
  const calc = new Calculator();
  pressAll(calc, ["2", "add", "3", "exe"]);
  pressAll(calc, ["mul", "4", "exe"]);
  check("Ans×4", calc, "20");
}
// 16. 3650P II calculus: optional tol argument must not raise Argument ERROR
{
  const calc = new Calculator("fx-3650PII");
  calc.setExpression("∫(X,0,1)");
  calc.press("exe");
  check("3650 ∫(X,0,1)", calc, "0.5");
}
{
  const calc = new Calculator("fx-3650PII");
  calc.setExpression("∫(X,0,1,1e-5)");
  calc.press("exe");
  check("3650 ∫(X,0,1,1e-5)", calc, "0.5");
}
{
  const calc = new Calculator("fx-3650PII");
  calc.setExpression("d/dx(X^2,1)");
  calc.press("exe");
  check("3650 d/dx(X^2,1)", calc, "2");
}
{
  const calc = new Calculator("fx-3650PII");
  calc.setExpression("d/dx(X^2,1,1e-8)");
  calc.press("exe");
  check("3650 d/dx(X^2,1,1e-8)", calc, "2");
}
{
  const calc = new Calculator("fx-3650PII");
  calc.press("fmla");
  calc.press("alpha");
  calc.press("rparen");
  let ok = false;
  try {
    explainTokens(calc);
    ok = true;
  } catch {
    ok = false;
  }
  if (!ok) failures++;
  console.log(`${ok ? "ok  " : "FAIL"} incomplete ∫ explanation does not throw`);
}
// 17. Digit 0 must select the tenth menu entry and 0:Back.
{
  const calc = new Calculator();
  calc.press("shift");
  calc.press("mode");
  calc.press("right");
  calc.press("1");
  calc.press("0");
  const ok = calc.state.display.display === "FIX" && calc.state.display.digits === 0;
  if (!ok) failures++;
  console.log(`${ok ? "ok  " : "FAIL"} FIX 0 selected by key 0`);
}
{
  const calc = new Calculator();
  calc.press("mode");
  calc.press("6");
  const ok = calc.state.menu?.kind === "prgm";
  if (!ok) failures++;
  console.log(`${ok ? "ok  " : "FAIL"} MODE 6 opens EDIT/RUN/DEL`);
}

// 17b. Direct BASE entry: hex letters, binary/octal digits and hex arithmetic.
{
  const calc = new Calculator();
  calc.press("mode"); calc.selectMenu(2);
  calc.press("alpha"); calc.press("pow");
  for (const key of ["tan", "tan"]) calc.press(key);
  calc.press("exe");
  const ok = text(calc) === "FF" && calc.state.resultText?.suffix === "h";
  if (!ok) failures++;
  console.log(`${ok ? "ok  " : "FAIL"} HEX FF: ${text(calc)}`);
}
{
  const calc = new Calculator();
  calc.press("mode"); calc.selectMenu(2);
  calc.press("alpha"); calc.press("pow");
  for (const key of ["tan", "add", "1"]) calc.press(key);
  calc.press("exe");
  const ok = text(calc) === "10" && calc.state.resultText?.suffix === "h";
  if (!ok) failures++;
  console.log(`${ok ? "ok  " : "FAIL"} HEX F+1: ${text(calc)}`);
}
{
  const calc = new Calculator();
  calc.press("mode"); calc.selectMenu(2);
  calc.press("alpha"); calc.press("log"); // BIN
  for (const key of ["1", "0", "1", "0"]) calc.press(key);
  calc.press("exe");
  const ok = text(calc) === "1010" && calc.state.resultText?.suffix === "b";
  if (!ok) failures++;
  console.log(`${ok ? "ok  " : "FAIL"} BIN 1010: ${text(calc)}`);
}
{
  const calc = new Calculator();
  calc.press("mode"); calc.selectMenu(2);
  calc.press("alpha"); calc.press("ln"); // OCT
  for (const key of ["1", "7"]) calc.press(key);
  calc.press("exe");
  const ok = text(calc) === "17" && calc.state.resultText?.suffix === "o";
  if (!ok) failures++;
  console.log(`${ok ? "ok  " : "FAIL"} OCT 17: ${text(calc)}`);
}
{
  const calc = new Calculator();
  calc.press("mode"); calc.selectMenu(2);
  for (const key of ["2", "5", "5", "exe", "alpha", "pow"]) calc.press(key);
  const ok = text(calc) === "FF" && calc.state.display.base === "HEX" && calc.getIndicators().base === "HEX";
  if (!ok) failures++;
  console.log(`${ok ? "ok  " : "FAIL"} BASE 255 DEC -> HEX: ${text(calc)} (${calc.state.display.base})`);
}

// 18. SD mode exposes only the x statistics entries, not y/regression.
{
  const calc = new Calculator();
  pressAll(calc, ["mode"]);
  calc.selectMenu(3);
  pressAll(calc, ["1", "mplus", "2", "mplus", "3", "mplus"]);
  calc.press("shift");
  calc.press("1");
  const sumOk = calc.state.menu?.items.length === 3;
  if (!sumOk) failures++;
  console.log(`${sumOk ? "ok  " : "FAIL"} SD S-SUM has 3 entries (${calc.state.menu?.items.length})`);
  calc.press("ac");
  calc.press("shift");
  calc.press("2");
  const varOk = calc.state.menu?.items.length === 5;
  if (!varOk) failures++;
  console.log(`${varOk ? "ok  " : "FAIL"} SD S-VAR has 5 entries (${calc.state.menu?.items.length})`);
  calc.press("ac");
  calc.press("shift");
  calc.press("1");
  calc.selectMenu(2);
  calc.press("exe");
  const nOk = text(calc) === "3";
  if (!nOk) failures++;
  console.log(`${nOk ? "ok  " : "FAIL"} SD S-SUM n: ${text(calc)}`);
}
{
  const calc = new Calculator();
  calc.setMode("SD");
  pressAll(calc, ["1", "mplus", "2", "mplus", "3", "mplus"]);
  calc.setMode("REG");
  calc.selectMenu(0); // Lin
  for (const [x, y] of [["1", "2"], ["2", "4"], ["3", "6"]]) {
    pressAll(calc, [x, "comma", y, "mplus"]);
  }
  calc.press("shift");
  calc.press("2");
  calc.press("1"); // enter VAR submenu
  calc.press("right");
  calc.press("right");
  calc.press("2"); // b on the regression page
  calc.press("exe");
  const ok = text(calc) === "2";
  if (!ok) failures++;
  console.log(`${ok ? "ok  " : "FAIL"} REG after SD has clean data, b=${text(calc)}`);
}

// 18a. BASE LOGIC menu: 1010 and 1100 = 1000 (BIN).
{
  const calc = new Calculator();
  pressAll(calc, ["mode"]);
  calc.selectMenu(2);
  pressAll(calc, ["alpha", "log", "1", "0", "1", "0", "shift", "log"]);
  const logicOk = calc.state.menu?.kind === "logic" && calc.state.menu?.items.length === 10;
  if (!logicOk) failures++;
  console.log(`${logicOk ? "ok  " : "FAIL"} BASE LOGIC menu has 3 pages (${calc.state.menu?.items.length})`);
  calc.selectMenu(0);
  pressAll(calc, ["1", "1", "0", "0", "exe"]);
  check("BASE 1010 and 1100", calc, "1000");
}
// 18b. Explicit d/h prefixes: d5 + h5 = 1010 (BIN).
{
  const calc = new Calculator();
  pressAll(calc, ["mode"]);
  calc.selectMenu(2);
  pressAll(calc, ["alpha", "log", "shift", "log"]);
  calc.menuPageMove(1);
  calc.menuPageMove(1);
  calc.selectMenu(6); // d
  calc.press("5");
  calc.press("add");
  pressAll(calc, ["shift", "log"]);
  calc.menuPageMove(1);
  calc.menuPageMove(1);
  calc.selectMenu(7); // h
  pressAll(calc, ["5", "exe"]);
  check("BASE d5 + h5", calc, "1010");
}
// 18c. Negative BIN uses 10-bit twos complement.
{
  const calc = new Calculator();
  pressAll(calc, ["mode"]);
  calc.selectMenu(2);
  pressAll(calc, ["alpha", "log", "0", "sub", "1", "exe"]);
  check("BASE BIN -1 twos complement", calc, "1111111111");
}
// 18c-2. LOGIC Not/Neg in BIN (10-bit words).
{
  const calc = new Calculator();
  pressAll(calc, ["mode"]);
  calc.selectMenu(2);
  pressAll(calc, ["alpha", "log", "shift", "log"]);
  calc.menuPageMove(1);
  calc.selectMenu(4); // Not
  pressAll(calc, ["1", "0", "1", "0", "rparen", "exe"]);
  check("BASE Not(1010)", calc, "1111110101");
  pressAll(calc, ["ac", "shift", "log"]);
  calc.menuPageMove(1);
  calc.selectMenu(5); // Neg
  pressAll(calc, ["1", "0", "1", "1", "0", "1", "rparen", "exe"]);
  check("BASE Neg(101101)", calc, "1111010011");
}
// 18d. CMPLX polar display toggles r and theta with Re⇔Im.
{
  const calc = new Calculator();
  pressAll(calc, ["mode"]);
  calc.selectMenu(1);
  pressAll(calc, ["1", "add", "1", "alpha", "eng", "exe", "alpha", "add"]);
  check("CMPLX polar r", calc, "1.414213562");
  pressAll(calc, ["shift", "exe"]);
  check("CMPLX polar theta", calc, "45");
}
// 18d-2. CMPLX polar input via SHIFT+(-): 2∠30 = √3 + 1i.
{
  const calc = new Calculator();
  pressAll(calc, ["mode"]);
  calc.selectMenu(1);
  pressAll(calc, ["2", "shift", "neg", "3", "0", "exe"]);
  check("CMPLX 2∠30 real", calc, "1.732050808");
  pressAll(calc, ["shift", "exe"]);
  check("CMPLX 2∠30 imaginary", calc, "1");
}
// 18e. REG type menu selects logarithmic regression.
{
  const calc = new Calculator();
  calc.setMode("REG");
  calc.selectMenu(1);
  const ok = calc.state.regType === "LOG";
  if (!ok) failures++;
  console.log(`${ok ? "ok  " : "FAIL"} REG type menu selects Log (${calc.state.regType})`);
}

// 18b. MODE number keys follow the real Casio order:
// 1 COMP, 2 CMPLX, 3 BASE, 4 SD, 5 REG, 6 PROG.
for (const [digit, mode] of [
  ["3", "BASE"],
  ["4", "SD"],
  ["5", "REG"],
  ["6", "PROG"],
] as const) {
  const calc = new Calculator();
  calc.press("mode");
  calc.press(digit);
  const ok = calc.state.mode === mode;
  if (!ok) failures++;
  console.log(`${ok ? "ok  " : "FAIL"} MODE ${digit} selects ${mode} (${calc.state.mode})`);
}

// 19. A unary function after a result uses Ans, including inverse sine.
for (const model of ["fx-50FHII", "fx-3650PII"] as const) {
  const calc = new Calculator(model);
  pressAll(calc, ["1", "div", "2", "exe", "shift", "sin"]);
  const cleared = calc.state.resultText === null;
  const line = calc.expressionWindow(16).text;
  pressAll(calc, ["exe"]);
  const clean = calc.state.error === null && calc.state.resultText?.main === "30";
  const ok = cleared && line === "sin⁻¹(Ans)" && clean;
  if (!ok) failures++;
  console.log(
    `${ok ? "ok  " : "FAIL"} ${model} empty sin⁻¹: error=${calc.state.error}, line=${line}, cleared=${cleared}`
  );
}
// 20. The actual inverse sine still works after the empty-entry guard.
{
  const calc = new Calculator("fx-3650PII");
  pressAll(calc, ["shift", "sin", "0", "dot", "5", "exe"]);
  check("3650 sin⁻¹ 0.5", calc, "30");
}
// 21. A second decimal point is a no-op, never an invalid Decimal crash.
{
  const calc = new Calculator();
  pressAll(calc, ["1", "dot", "dot", "5", "exe"]);
  const ok = calc.state.error === null && calc.state.resultText?.main === "1.5";
  if (!ok) failures++;
  console.log(`${ok ? "ok  " : "FAIL"} double decimal point: ${calc.state.error ?? calc.state.resultText?.main}`);
}
// 22. PROG uses P1–P4 labels but the real machine still selects them with 1–4.
for (const model of ["fx-50FHII", "fx-3650PII"] as const) {
  const calc = new Calculator(model);
  calc.press("mode"); calc.press("6"); calc.press("1");
  const slot = calc.state.menu?.kind === "prog";
  calc.press("1"); calc.press("1"); // P1, new COMP run mode
  const editor = calc.state.programEditor === "P1";
  const ok = slot && editor;
  if (!ok) failures++;
  console.log(`${ok ? "ok  " : "FAIL"} ${model} PROG 1 → P1 → editor (slot=${slot}, editor=${editor})`);
}
// 23. A digit that is not a shortcut in the open menu must not leak into the
// expression behind the menu (SETUP's angle page only has items 1–3).
{
  const calc = new Calculator();
  calc.press("shift");
  calc.press("mode");
  calc.press("4");
  const ignored = calc.state.menu?.kind === "setup" && calc.state.tokens.length === 0;
  calc.press("1");
  const selected = calc.state.display.angle === "DEG";
  const ok = ignored && selected;
  if (!ok) failures++;
  console.log(`${ok ? "ok  " : "FAIL"} invalid menu digit ignored (menu=${ignored}, Deg=${selected})`);
}

console.log(failures ? `\n${failures} failure(s)` : "\nAll UI simulations passed");
if (failures) process.exit(1);
