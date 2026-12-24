import {
  addRational,
  compareRational,
  divideRational,
  findRecessionDirections,
  formatRational,
  latexRational,
  multiplyRational,
  negateRational,
  parseRational,
  rational,
  subtractRational,
  variableLatex,
  type ExactDirection,
  type Optimisation,
  type Point,
  type Rational,
  type SolveResult,
} from "./linear-programming";
import type { Locale } from "./locale";

export interface AffineValue {
  slope: Rational;
  intercept: Rational;
}

export interface ParametricObjective {
  coefficients: Record<string, AffineValue>;
  constant: AffineValue;
  variables: string[];
  parameter: string;
  name: string;
}

export interface InverseResult {
  status:
    | "points"
    | "interval"
    | "all"
    | "none"
    | "unsupported"
    | "invalid"
    | "infeasible";
  values: Rational[];
  lower: Rational | null;
  upper: Rational | null;
  vertexValues: AffineValue[];
}

const ZERO = rational(0n);
const ONE = rational(1n);
const GREEK = "αβγδεζηθικλμνξοπρστυφχψω";
// Match the numeric solver's axis order; textual term order never changes axes.
const ALPHABET = `abcdefghijklmnopqrstuvwxyz${GREEK}`;
const SYMBOL = new RegExp(`^[${ALPHABET}]$`, "u");
const GREEK_COMMANDS = Object.fromEntries(
  [...GREEK]
    .map(symbol => [variableLatex(symbol), symbol])
    .filter(([command]) => command.startsWith("\\"))
);

function normalise(input: string): string {
  return input
    .toLowerCase()
    .replace(/−/g, "-")
    .replace(/×/g, "*")
    .replace(/(?<=\d),(?=\d{3}(?!\d))/g, "")
    .replace(/,/g, ".")
    .replace(/\\[a-z]+/g, command => GREEK_COMMANDS[command] ?? command);
}

function messages(locale: Locale) {
  return locale === "en"
    ? {
        format: "Use a linear objective such as P = (a + 1)x + (2 - a)y + 3a.",
        parameter:
          "Choose one lowercase Latin or Greek letter for the parameter, separate from both decision variables.",
        variables:
          "Use at most two decision variables in the objective, separate from the single chosen parameter. Complete the two-variable model in the constraints. Multiple parameters are not supported.",
        nonlinear:
          "Decision-variable products and nonlinear parameter terms are not supported.",
        denominator:
          "Denominators must be nonzero numeric constants, not parameters or decision variables.",
        size: "The expression is too long or too deeply nested.",
      }
    : {
        format: "請輸入線性目標函數，例如 P = (a + 1)x + (2 - a)y + 3a。",
        parameter:
          "參數請使用一個小寫英文字母或希臘字母，並與兩個決策變數分開。",
        variables:
          "目標函數最多使用兩個決策變數，可由限制補足兩變數模型；須與唯一指定的參數分開，不支援多個參數。",
        nonlinear: "不支援決策變數相乘或參數的非線性項。",
        denominator: "分母必須是非零數值常數，不能包含參數或決策變數。",
        size: "算式過長或括號層數過多。",
      };
}

type Messages = ReturnType<typeof messages>;
type Token = { kind: "number" | "symbol" | "operator" | "end"; text: string };

function tokenize(input: string, copy: Messages): Token[] {
  const tokens: Token[] = [];
  let position = 0;
  while (position < input.length) {
    const character = input[position];
    if (/\s/u.test(character)) {
      position += 1;
      continue;
    }
    const number = input.slice(position).match(/^(?:\d+(?:\.\d+)?|\.\d+)/);
    if (number) {
      tokens.push({ kind: "number", text: number[0] });
      position += number[0].length;
    } else if (SYMBOL.test(character)) {
      // Letters are individual mathematical symbols: ax means a times x.
      tokens.push({ kind: "symbol", text: character });
      position += 1;
    } else if ("+-*/()".includes(character)) {
      tokens.push({ kind: "operator", text: character });
      position += 1;
    } else {
      throw new Error(copy.format);
    }
    if (tokens.length > 2048) throw new Error(copy.size);
  }
  tokens.push({ kind: "end", text: "" });
  return tokens;
}

/** Keys are sorted monomials ("", "a", "x", "ax", ...), not executable code. */
interface Polynomial {
  terms: Map<string, Rational>;
  symbols: Set<string>;
}

function polynomial(key: string, value: Rational): Polynomial {
  return { terms: new Map([[key, value]]), symbols: new Set([...key]) };
}

function sum(
  first: Polynomial,
  second: Polynomial,
  negative = false
): Polynomial {
  const terms = new Map(first.terms);
  for (const [key, value] of second.terms) {
    terms.set(
      key,
      addRational(
        terms.get(key) ?? ZERO,
        negative ? negateRational(value) : value
      )
    );
  }
  return { terms, symbols: new Set([...first.symbols, ...second.symbols]) };
}

function product(
  first: Polynomial,
  second: Polynomial,
  parameter: string,
  copy: Messages
): Polynomial {
  const terms = new Map<string, Rational>();
  for (const [firstKey, firstValue] of first.terms) {
    for (const [secondKey, secondValue] of second.terms) {
      const symbols = [...firstKey, ...secondKey];
      const parameterCount = symbols.filter(
        symbol => symbol === parameter
      ).length;
      if (parameterCount > 1 || symbols.length - parameterCount > 1) {
        throw new Error(copy.nonlinear);
      }
      const key = symbols.sort().join("");
      terms.set(
        key,
        addRational(
          terms.get(key) ?? ZERO,
          multiplyRational(firstValue, secondValue)
        )
      );
    }
  }
  // Keep zero monomials and syntactic symbols: cancellation must not disguise
  // nonlinear products or parameter denominators, nor erase decision variables.
  return { terms, symbols: new Set([...first.symbols, ...second.symbols]) };
}

class ObjectiveParser {
  private position = 0;
  private depth = 0;

  constructor(
    private readonly tokens: Token[],
    private readonly parameter: string,
    private readonly copy: Messages
  ) {}

  private peek(): Token {
    return this.tokens[this.position];
  }

  private take(text: string): boolean {
    if (this.peek().text !== text || this.peek().kind === "end") return false;
    this.position += 1;
    return true;
  }

  parse(): Polynomial {
    const expression = this.parseSum();
    if (this.peek().kind !== "end") throw new Error(this.copy.format);
    return expression;
  }

  private parseSum(): Polynomial {
    let expression = this.parseProduct();
    while (this.peek().text === "+" || this.peek().text === "-") {
      const negative = this.take("-");
      if (!negative) this.take("+");
      expression = sum(expression, this.parseProduct(), negative);
    }
    return expression;
  }

  private parseProduct(): Polynomial {
    let expression = this.parseUnary();
    while (true) {
      if (this.take("/")) {
        const denominator = this.parseUnary();
        const value = denominator.terms.get("") ?? ZERO;
        if (denominator.symbols.size || value.numerator === 0n)
          throw new Error(this.copy.denominator);
        expression = {
          terms: new Map(
            [...expression.terms].map(([key, coefficient]) => [
              key,
              divideRational(coefficient, value),
            ])
          ),
          symbols: expression.symbols,
        };
      } else if (this.take("*")) {
        expression = product(
          expression,
          this.parseUnary(),
          this.parameter,
          this.copy
        );
      } else if (this.peek().kind === "symbol" || this.peek().text === "(") {
        expression = product(
          expression,
          this.parseUnary(),
          this.parameter,
          this.copy
        );
      } else {
        return expression;
      }
    }
  }

  private parseUnary(): Polynomial {
    let negative = false;
    while (this.peek().text === "+" || this.peek().text === "-") {
      if (this.take("-")) negative = !negative;
      else this.take("+");
    }
    const expression = this.parsePrimary();
    return negative
      ? product(
          polynomial("", negateRational(ONE)),
          expression,
          this.parameter,
          this.copy
        )
      : expression;
  }

  private parsePrimary(): Polynomial {
    const token = this.peek();
    if (token.kind === "number") {
      this.position += 1;
      const value = parseRational(token.text);
      if (!value) throw new Error(this.copy.format);
      return polynomial("", value);
    }
    if (token.kind === "symbol") {
      this.position += 1;
      return polynomial(token.text, ONE);
    }
    if (this.take("(")) {
      this.depth += 1;
      if (this.depth > 64) throw new Error(this.copy.size);
      const expression = this.parseSum();
      if (!this.take(")")) throw new Error(this.copy.format);
      this.depth -= 1;
      return expression;
    }
    throw new Error(this.copy.format);
  }
}

/** Parse only affine dependence on one selected parameter; never use eval. */
export function parseParametricObjective(
  input: string,
  parameter: string = "a",
  locale: Locale = "zh-HK"
): ParametricObjective | { error: string } {
  const copy = messages(locale);
  const selectedParameter = normalise(parameter).trim();
  if (!SYMBOL.test(selectedParameter)) return { error: copy.parameter };
  if (input.length > 10000) return { error: copy.size };
  try {
    const normalised = normalise(input).trim();
    const parts = normalised.split("=");
    if (
      parts.length > 2 ||
      (parts.length === 2 && !SYMBOL.test(parts[0].trim()))
    ) {
      return { error: copy.format };
    }
    const name = parts.length === 2 ? parts[0].trim().toUpperCase() : "P";
    const tokens = tokenize(parts[parts.length - 1], copy);
    const variables = [
      ...new Set(
        tokens
          .filter(
            token => token.kind === "symbol" && token.text !== selectedParameter
          )
          .map(token => token.text)
      ),
    ].sort(
      (first, second) => ALPHABET.indexOf(first) - ALPHABET.indexOf(second)
    );
    if (variables.length > 2) return { error: copy.variables };
    const expression = new ObjectiveParser(
      tokens,
      selectedParameter,
      copy
    ).parse();
    const coefficient = (variable: string): AffineValue => ({
      slope:
        expression.terms.get(
          [...selectedParameter, ...variable].sort().join("")
        ) ?? ZERO,
      intercept: expression.terms.get(variable) ?? ZERO,
    });
    return {
      coefficients: Object.fromEntries(
        variables.map(variable => [variable, coefficient(variable)])
      ),
      constant: coefficient(""),
      variables,
      parameter: selectedParameter,
      name,
    };
  } catch (error) {
    return { error: error instanceof Error ? error.message : copy.format };
  }
}

export function evaluateAffine(
  value: AffineValue,
  parameterValue: Rational
): Rational {
  return addRational(
    multiplyRational(value.slope, parameterValue),
    value.intercept
  );
}

/** Include explicit 0x/0y so the existing numeric parser retains both axes. */
export function numericObjectiveInput(
  model: ParametricObjective,
  value: Rational
): string {
  const terms = model.variables.map(variable => ({
    coefficient: evaluateAffine(model.coefficients[variable], value),
    variable,
  }));
  const constant = evaluateAffine(model.constant, value);
  if (constant.numerator !== 0n)
    terms.push({ coefficient: constant, variable: "" });
  const expression = terms
    .map(({ coefficient, variable }, index) => {
      const negative = coefficient.numerator < 0n;
      const magnitude = negative ? negateRational(coefficient) : coefficient;
      const body = `${formatRational(magnitude)}${variable}`;
      return index === 0
        ? `${negative ? "-" : ""}${body}`
        : `${negative ? " - " : " + "}${body}`;
    })
    .join("");
  return `${model.name} = ${expression || "0"}`;
}

/** Map exact point coordinates using supplied axis names, not textual order. */
export function evaluateParametricAtPoint(
  model: ParametricObjective,
  point: Point,
  variables: [string, string]
): AffineValue {
  let slope = model.constant.slope;
  let intercept = model.constant.intercept;
  for (const [index, variable] of variables.entries()) {
    const coefficient = model.coefficients[variable];
    if (!coefficient) continue;
    const coordinate = index === 0 ? point.exactX : point.exactY;
    slope = addRational(slope, multiplyRational(coefficient.slope, coordinate));
    intercept = addRational(
      intercept,
      multiplyRational(coefficient.intercept, coordinate)
    );
  }
  return { slope, intercept };
}

export function latexAffine(value: AffineValue, parameter: string): string {
  if (value.slope.numerator === 0n) return latexRational(value.intercept);
  const negative = value.slope.numerator < 0n;
  const magnitude = negative ? negateRational(value.slope) : value.slope;
  const coefficient =
    compareRational(magnitude, ONE) === 0 ? "" : latexRational(magnitude);
  const term = `${negative ? "-" : ""}${coefficient}${variableLatex(parameter)}`;
  if (value.intercept.numerator === 0n) return term;
  return value.intercept.numerator < 0n
    ? `${term} - ${latexRational(negateRational(value.intercept))}`
    : `${term} + ${latexRational(value.intercept)}`;
}

function validRational(value: Rational): boolean {
  return Boolean(
    value &&
      typeof value.numerator === "bigint" &&
      typeof value.denominator === "bigint" &&
      value.denominator > 0n
  );
}

function validAffine(value: AffineValue): boolean {
  return Boolean(
    value && validRational(value.slope) && validRational(value.intercept)
  );
}

function validGeometry(
  model: ParametricObjective,
  geometry: SolveResult,
  target: Rational
): boolean {
  return (
    geometry.isReady &&
    geometry.errors.length === 0 &&
    geometry.objective !== null &&
    validRational(target) &&
    SYMBOL.test(model.parameter) &&
    model.variables.length <= 2 &&
    new Set(model.variables).size === model.variables.length &&
    model.variables.every(
      variable =>
        SYMBOL.test(variable) &&
        variable !== model.parameter &&
        geometry.variables.includes(variable) &&
        validAffine(model.coefficients[variable])
    ) &&
    Object.keys(model.coefficients).every(variable =>
      model.variables.includes(variable)
    ) &&
    validAffine(model.constant) &&
    geometry.variables.length === 2 &&
    new Set(geometry.variables).size === 2 &&
    geometry.variables.every(variable => SYMBOL.test(variable) && variable !== model.parameter) &&
    geometry.constraints.every(constraint =>
      [...constraint.variables, ...Object.keys(constraint.coefficients)].every(
        variable =>
          variable !== model.parameter && geometry.variables.includes(variable)
      )
    ) &&
    geometry.vertices.every(
      point => validRational(point.exactX) && validRational(point.exactY)
    )
  );
}

function evaluateParametricDirection(
  model: ParametricObjective,
  direction: ExactDirection,
  variables: [string, string]
): AffineValue {
  const cx = model.coefficients[variables[0]] ?? { slope: ZERO, intercept: ZERO };
  const cy = model.coefficients[variables[1]] ?? { slope: ZERO, intercept: ZERO };
  return {
    slope: addRational(
      multiplyRational(cx.slope, direction.x),
      multiplyRational(cy.slope, direction.y)
    ),
    intercept: addRational(
      multiplyRational(cx.intercept, direction.x),
      multiplyRational(cy.intercept, direction.y)
    ),
  };
}

/**
 * Supports BOTH bounded AND unbounded nonempty feasible polyhedra with vertices:
 * - For every vertex v: f_v(a) <= K (max) or >= K (min), with at least one equality.
 * - For every recession direction d: c(a)·d <= 0 (max) or >= 0 (min) so the objective
 *   remains finite along all unbounded rays!
 */
export function inverseExtremum(
  model: ParametricObjective,
  geometry: SolveResult,
  target: Rational,
  optimisation: Optimisation
): InverseResult {
  const result = (
    status: InverseResult["status"],
    vertexValues: AffineValue[] = [],
    values: Rational[] = [],
    lower: Rational | null = null,
    upper: Rational | null = null
  ): InverseResult => ({ status, values, lower, upper, vertexValues });
  if (
    (optimisation !== "max" && optimisation !== "min") ||
    !validGeometry(model, geometry, target)
  )
    return result("invalid");
  if (!geometry.isFeasible) return result("infeasible");
  if (!geometry.vertices.length) {
    return result(geometry.hasRecessionDirection ? "unsupported" : "invalid");
  }

  const vertexValues = geometry.vertices.map(point =>
    evaluateParametricAtPoint(model, point, geometry.variables)
  );
  const recessionDirs = geometry.hasRecessionDirection
    ? (geometry.recessionDirections?.length
        ? geometry.recessionDirections
        : findRecessionDirections(geometry.constraints, geometry.variables))
    : [];
  const recessionValues = recessionDirs.map(dir =>
    evaluateParametricDirection(model, dir, geometry.variables)
  );

  let lower: Rational | null = null;
  let upper: Rational | null = null;
  let constantEquality = false;
  const candidates: Rational[] = [];

  const tightenBound = (affine: AffineValue, rhs: Rational, isVertex: boolean): boolean => {
    if (affine.slope.numerator === 0n) {
      const comparison = compareRational(affine.intercept, rhs);
      if (optimisation === "max" ? comparison > 0 : comparison < 0) return false;
      if (isVertex && comparison === 0) constantEquality = true;
      return true;
    }
    const boundary = divideRational(subtractRational(rhs, affine.intercept), affine.slope);
    if (isVertex) candidates.push(boundary);
    const isUpperBound =
      optimisation === "max"
        ? affine.slope.numerator > 0n
        : affine.slope.numerator < 0n;
    if (isUpperBound) {
      if (upper === null || compareRational(boundary, upper) < 0) upper = boundary;
    } else if (lower === null || compareRational(boundary, lower) > 0) {
      lower = boundary;
    }
    return true;
  };

  for (const value of vertexValues) {
    if (!tightenBound(value, target, true)) return result("none", vertexValues);
  }
  for (const rec of recessionValues) {
    if (!tightenBound(rec, ZERO, false)) return result("none", vertexValues);
  }

  if (lower !== null && upper !== null && compareRational(lower, upper) > 0)
    return result("none", vertexValues);
  if (constantEquality) {
    if (lower === null && upper === null) return result("all", vertexValues);
    if (lower !== null && upper !== null && compareRational(lower, upper) === 0)
      return result("points", vertexValues, [lower]);
    return result("interval", vertexValues, [], lower, upper);
  }
  const values = candidates
    .filter(candidate => {
      const verticesOk = vertexValues.every(value => {
        const comparison = compareRational(evaluateAffine(value, candidate), target);
        return optimisation === "max" ? comparison <= 0 : comparison >= 0;
      });
      if (!verticesOk) return false;
      return recessionValues.every(rec => {
        const comparison = compareRational(evaluateAffine(rec, candidate), ZERO);
        return optimisation === "max" ? comparison <= 0 : comparison >= 0;
      });
    })
    .sort(compareRational)
    .filter(
      (candidate, index, sorted) =>
        index === 0 || compareRational(candidate, sorted[index - 1]) !== 0
    );
  return result(values.length ? "points" : "none", vertexValues, values);
}
