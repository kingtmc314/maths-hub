import {
  CalcError,
  type CalculatorMode,
  type Expr,
  type ModelId,
  type ProgramStatement,
  type Token,
} from "../types";
import { parseExpressionPrefix, type ParseOptions } from "../parser";

/** No exact model means the existing virtual/extension grammar, not machine parity. */
export interface ProgramParseOptions extends ParseOptions {
  model?: ModelId;
  mode?: CalculatorMode;
  /** Explicitly opt out of exact-3650 grammar for virtual extension tooling. */
  strict?: boolean;
}

const BLOCK_STOPS = new Set(["IfEnd", "Else", "WhileEnd", "Next"]);
const EXTENSION_COMMANDS = new Set([
  "Stop",
  "Rtn",
  "Isz",
  "Dsz",
  "ClrAll",
  "Eng",
]);
const STORE_VARIABLES = new Set(["A", "B", "C", "D", "E", "F", "X", "Y", "M"]);

class ProgramParser {
  pos = 0;
  constructor(
    private tokens: Token[],
    private options: ProgramParseOptions = {}
  ) {}

  private get strict3650(): boolean {
    return this.options.model === "fx-3650PII" && this.options.strict !== false;
  }

  peek(offset = 0): Token | undefined {
    return this.tokens[this.pos + offset];
  }

  next(): Token | undefined {
    return this.tokens[this.pos++];
  }

  atEnd(): boolean {
    return this.pos >= this.tokens.length;
  }

  private isCmd(id: string): boolean {
    const t = this.peek();
    return !!t && t.type === "cmd" && t.id === id;
  }

  private requireCmd(id: string): void {
    if (!this.isCmd(id)) throw new CalcError("Syntax ERROR", `Expected ${id}`);
    this.next();
  }

  private skipSeparators(): void {
    while (this.peek()?.type === "colon" || this.peek()?.type === "newline")
      this.next();
  }

  private parseLabel(): string {
    const t = this.next();
    if (!t || (t.type !== "num" && t.type !== "var" && t.type !== "cmd")) {
      throw new CalcError("Syntax ERROR", "Lbl/Goto needs a label");
    }
    if (this.strict3650 && (t.type !== "num" || !/^[0-9]$/.test(t.text))) {
      throw new CalcError("Syntax ERROR", "fx-3650P II labels must be 0–9");
    }
    return t.text;
  }

  private storeTarget(t: Token | undefined): string {
    if (t?.type !== "var" || !STORE_VARIABLES.has(t.id ?? "")) {
      throw new CalcError("Syntax ERROR", "Store needs a variable");
    }
    if (this.strict3650 && (t.id === "E" || t.id === "F")) {
      throw new CalcError(
        "Syntax ERROR",
        "Variable is not available on fx-3650P II"
      );
    }
    return t.id!;
  }

  private parseExpression(): { expr: Expr; consumed: number } {
    const result = parseExpressionPrefix(
      this.tokens.slice(this.pos),
      this.options
    );
    if (!result.consumed) throw new CalcError("Syntax ERROR");
    this.pos += result.consumed;
    return result;
  }

  private parseCondition(): Expr {
    return this.parseExpression().expr;
  }

  private outputModifier(): boolean {
    if (this.peek()?.type !== "triangle") return false;
    this.next();
    return true;
  }

  private setupArgument(id: string): number | undefined {
    const t = this.peek();
    const value = t?.type === "num" ? Number(this.next()!.text) : undefined;
    if (this.strict3650) {
      const valid =
        value !== undefined &&
        Number.isInteger(value) &&
        (id === "Norm" ? value === 1 || value === 2 : value >= 0 && value <= 9);
      if (!valid)
        throw new CalcError("Syntax ERROR", `Invalid ${id} parameter`);
    }
    return value;
  }

  parseBlock(stops: Set<string> = BLOCK_STOPS): ProgramStatement[] {
    const statements: ProgramStatement[] = [];
    while (!this.atEnd()) {
      this.skipSeparators();
      if (this.atEnd()) break;
      const t = this.peek();
      if (t?.type === "cmd" && stops.has(t.id!)) break;
      const stmt = this.parseStatement();
      if (stmt) statements.push(stmt);
      this.skipSeparators();
    }
    return statements;
  }

  parseStatement(): ProgramStatement | null {
    this.skipSeparators();
    const t = this.peek();
    if (!t) return null;
    if (t.type === "cmd") {
      const id = t.id!;
      this.next();
      if (this.strict3650 && EXTENSION_COMMANDS.has(id)) {
        throw new CalcError(
          "Syntax ERROR",
          `${id} is a virtual extension, not a documented fx-3650P II command`
        );
      }
      switch (id) {
        case "Lbl":
          return { type: "lbl", label: this.parseLabel(), line: 0 };
        case "Goto":
          return { type: "goto", label: this.parseLabel(), line: 0 };
        case "If": {
          const condition = this.parseCondition();
          this.skipSeparators();
          if (this.isCmd("Then")) {
            this.next();
            const thenBlock = this.parseBlock(new Set(["Else", "IfEnd"]));
            let elseBlock: ProgramStatement[] | undefined;
            if (this.isCmd("Else")) {
              this.next();
              elseBlock = this.parseBlock(new Set(["IfEnd"]));
            }
            // E-48 permits omission of IfEnd. Do not turn it into a mandatory token.
            if (this.isCmd("IfEnd")) this.next();
            return {
              type: "if",
              condition,
              then: thenBlock,
              else: elseBlock,
              line: 0,
            };
          }
          if (this.strict3650)
            throw new CalcError("Syntax ERROR", "If needs Then");
          const thenStmt = this.parseStatement();
          return {
            type: "if",
            condition,
            then: thenStmt ? [thenStmt] : [],
            line: 0,
          };
        }
        case "While": {
          const condition = this.parseCondition();
          const body = this.parseBlock(new Set(["WhileEnd"]));
          if (this.strict3650) this.requireCmd("WhileEnd");
          else if (this.isCmd("WhileEnd")) this.next();
          return { type: "while", condition, body, line: 0 };
        }
        case "For": {
          const init = this.parseStatement();
          if (!init || init.type !== "assign" || init.print)
            throw new CalcError("Syntax ERROR", "For needs an assignment");
          if (this.strict3650) this.requireCmd("To");
          else if (this.isCmd("To")) this.next();
          const to = this.parseCondition();
          let step: Expr | undefined;
          if (this.isCmd("Step")) {
            this.next();
            step = this.parseCondition();
          }
          const body = this.parseBlock(new Set(["Next"]));
          if (this.strict3650) this.requireCmd("Next");
          else if (this.isCmd("Next")) this.next();
          return { type: "for", init, to, step, body, line: 0 };
        }
        case "Break":
          return { type: "break", line: 0 };
        case "Stop":
        case "Rtn":
          return { type: "stop", line: 0 };
        case "ClrMemory":
          return { type: "clr", what: "memory", line: 0 };
        case "ClrStat":
          return { type: "clr", what: "stat", line: 0 };
        case "ClrAll":
          return { type: "clr", what: "all", line: 0 };
        case "Deg":
        case "Rad":
        case "Gra":
          return {
            type: "setup",
            what: "angle",
            value: id.toUpperCase(),
            line: 0,
          };
        case "Fix":
        case "Sci":
        case "Norm":
          return {
            type: "setup",
            what: id.toLowerCase(),
            value: this.setupArgument(id),
            line: 0,
          };
        case "Eng":
          return { type: "setup", what: "eng", line: 0 };
        case "Dec":
        case "Hex":
        case "Bin":
        case "Oct":
          return {
            type: "setup",
            what: "base",
            value: id.toUpperCase(),
            line: 0,
          };
        case "FreqOn":
        case "FreqOff":
          return {
            type: "setup",
            what: "freq",
            value: id === "FreqOn" ? 1 : 0,
            line: 0,
          };
        case "M+":
        case "M-":
          return { type: "memory", subtract: id === "M-", line: 0 };
        case "Isz":
        case "Dsz": {
          const target = this.storeTarget(this.next());
          return { type: "setup", what: id, value: target, line: 0 };
        }
        default:
          throw new CalcError("Syntax ERROR", `Unknown program command ${id}`);
      }
    }
    if (t.type === "question") {
      this.next();
      let target: string | undefined;
      if (this.peek()?.type === "store") {
        this.next();
        target = this.storeTarget(this.next());
      } else if (this.strict3650) {
        throw new CalcError("Syntax ERROR", "Prompt needs →variable");
      }
      return { type: "prompt", target, line: 0 };
    }

    const { expr } = this.parseExpression();
    const after = this.peek();
    if (after?.type === "store") {
      this.next();
      const target = this.storeTarget(this.next());
      const print = this.outputModifier();
      return {
        type: "assign",
        target,
        expr,
        line: 0,
        ...(print ? { print: true } : {}),
      };
    }
    if (after?.type === "triangle") {
      this.next();
      return { type: "print", expr, line: 0 };
    }
    if (after?.type === "cmd" && (after.id === "M+" || after.id === "M-")) {
      this.next();
      return { type: "memory", expr, subtract: after.id === "M-", line: 0 };
    }
    if (
      after?.type === "comma" ||
      after?.type === "semicolon" ||
      this.isCmd("DT")
    ) {
      let y: Expr | undefined;
      let freq: Expr | undefined;
      if (this.peek()?.type === "comma") {
        this.next();
        y = this.parseCondition();
      }
      if (this.peek()?.type === "semicolon") {
        this.next();
        freq = this.parseCondition();
      }
      this.requireCmd("DT");
      return { type: "stat", x: expr, y, freq, line: 0 };
    }
    if (after?.type === "op" && after.id === "⇒") {
      this.next();
      const stmt = this.parseStatement();
      if (!stmt) throw new CalcError("Syntax ERROR", "⇒ needs a statement");
      return { type: "conditional", condition: expr, statement: stmt, line: 0 };
    }
    return { type: "expr", expr, line: 0 };
  }
}

export function parseProgramTokens(
  tokens: Token[],
  options: ProgramParseOptions = {}
): ProgramStatement[] {
  return new ProgramParser(tokens, options).parseBlock(new Set());
}
