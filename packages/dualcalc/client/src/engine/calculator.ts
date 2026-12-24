import Decimal from "decimal.js";
import { D, defaultDisplay, formatReal, formattedNumberText, toFraction, assertNativeFunctionSupported, assertDMSConversionRange, type DisplaySettings, type FormattedNumber } from "./numeric";
import {
  CalcError,
  MODELS,
  asComplex,
  complex,
  real,
  type CalculatorMode,
  type EvalContext,
  type ModelId,
  type ProgramSlot,
  type RegressionType,
  type Scalar,
  type StatsValues,
  type Token,
} from "./types";
import { evaluate } from "./evaluator";
import { computeStatistics, predictStatistics } from "./statistics";
import { parseExpression, type ParseOptions } from "./parser";
import { tokenize, tokensToText } from "./tokenizer";
import { estimateTokenBytes, countPrompts } from "./program/bytecode";
import { parseProgramTokens } from "./program/parser";
import { runProgram, type ProgramEvent } from "./program/runner";
import { CONSTANTS } from "@/data/constants";
import { CONVERSIONS } from "@/data/conversions";
import { FORMULAS, type BuiltinFormula } from "@/data/formulas";
import { KEY_BY_ID, type KeyAction, type KeyDef } from "@/data/keypad";

export interface StoredProgram {
  code: string;
  mode: CalculatorMode;
  name?: string;
  updatedAt?: number;
}

export interface HistoryEntry {
  expression: string;
  result: string;
  mode: CalculatorMode;
  at: number;
}

export interface MenuItem {
  label: string;
  hint?: string;
  action: string;
  /** Optional numeric shortcut when the visible label is not "1:...". */
  shortcut?: string;
}

export interface MenuPage {
  title?: string;
  items: MenuItem[];
  photoLayout?: { upper: number[]; lower: number[] };
}

export interface MenuState {
  kind: string;
  title: string;
  items: MenuItem[];
  index: number;
  pages?: MenuPage[];
  page?: number;
  /** Typed digits for the Formula No.? prompt. */
  buffer?: string;
}

export interface RunningState {
  generator: Generator<ProgramEvent, void, Scalar>;
  waiting: "print" | "prompt" | "tick" | null;
  promptTarget?: string;
  output: { label: string; value: Scalar; text: string }[];
  slot: ProgramSlot;
  savedMode: CalculatorMode;
  scheduled: boolean;
}

export interface FormulaRunState {
  formula: BuiltinFormula;
  values: Record<string, number>;
  index: number;
  outputs?: { label: string; value: string; scalar: Scalar }[];
  completed?: boolean;
  outputIndex?: number;
  lookOffset?: number;
}

export interface CalculatorState {
  model: ModelId;
  mode: CalculatorMode;
  powered: boolean;
  tokens: Token[];
  cursor: number;
  result: Scalar | null;
  resultText: FormattedNumber | null;
  auxText: string | null;
  error: string | null;
  shift: boolean;
  alpha: boolean;
  hyp: boolean;
  pendingStore: boolean;
  pendingRecall: boolean;
  variables: Record<string, Scalar>;
  ans: Scalar;
  memory: Scalar;
  display: DisplaySettings;
  history: HistoryEntry[];
  menu: MenuState | null;
  programSlots: Record<ProgramSlot, StoredProgram>;
  programEditor: ProgramSlot | null;
  running: RunningState | null;
  formulaRun: FormulaRunState | null;
  formulaMemory: Record<string, number>;
  statsData: { x: Decimal; y?: Decimal; freq: number }[];
  statFreq: boolean;
  regType: RegressionType;
  justEvaluated: boolean;
  complexPart: "both" | "re" | "im";
  contrast: number;
  baseRemainder: Decimal | null;
  navigation: string | null;
  sound: boolean;
  unlimitedBytes: boolean;
  programStatus: "idle" | "running" | "completed" | "failed" | "aborted";
  programDraft: string;
  programDraftCursor: number;
  programDraftMode: CalculatorMode;
  cursorWithin: number | null;
  overwrite: boolean;
  replayIndex: number;
  statReview: { row: number; field: "x" | "y" | "freq" } | null;
}

const STORAGE_KEY = "dualcalc:v2";
const emptySlots = (): Record<ProgramSlot, StoredProgram> => ({
  P1: { code: "", mode: "COMP" },
  P2: { code: "", mode: "COMP" },
  P3: { code: "", mode: "COMP" },
  P4: { code: "", mode: "COMP" },
});

const zeroVars = (): Record<string, Scalar> => ({
  A: real(0),
  B: real(0),
  C: real(0),
  D: real(0),
  E: real(0),
  F: real(0),
  X: real(0),
  Y: real(0),
  M: real(0),
});

export function formatScalar(value: Scalar, settings: DisplaySettings, model?: ModelId): FormattedNumber {
  if (value.kind === "real") return formatReal(value.value, { ...settings, model });
  if (settings.complex === "r∠θ") {
    const r = value.re.mul(value.re).plus(value.im.mul(value.im)).sqrt();
    const theta = D(Math.atan2(value.im.toNumber(), value.re.toNumber()));
    const angle =
      settings.angle === "DEG"
        ? theta.mul(180).div(Math.PI)
        : settings.angle === "GRA"
          ? theta.mul(200).div(Math.PI)
          : theta;
    return {
      main: `${formattedNumberText(formatReal(r, { ...settings, model, fraction: "dec", noFraction: true }))}∠${formattedNumberText(formatReal(angle, { ...settings, model, fraction: "dec", noFraction: true }))}`,
      scientific: false,
    };
  }
  const plain = { ...settings, model, fraction: "dec" as const, noFraction: true };
  const reText = formattedNumberText(formatReal(value.re, plain));
  const imText = formattedNumberText(formatReal(value.im.abs(), plain));
  if (value.im.isZero()) return { main: reText, scientific: false };
  const imPart = imText === "1" ? "i" : `${imText}i`;
  if (value.re.isZero()) return { main: `${value.im.isNegative() ? "−" : ""}${imPart}`, scientific: false };
  return {
    main: `${reText}${value.im.isNegative() ? "−" : "+"}${imPart}`,
    scientific: false,
  };
}

function formatComplexPart(value: Scalar, settings: DisplaySettings, part: "both" | "re" | "im", model?: ModelId): FormattedNumber {
  if (value.kind !== "complex" || part === "both") return formatScalar(value, settings, model);
  if (settings.complex === "r∠θ") {
    const r = value.re.mul(value.re).plus(value.im.mul(value.im)).sqrt();
    const theta = D(Math.atan2(value.im.toNumber(), value.re.toNumber()));
    const angle =
      settings.angle === "DEG"
        ? theta.mul(180).div(Math.PI)
        : settings.angle === "GRA"
          ? theta.mul(200).div(Math.PI)
          : theta;
    return formatScalar(real(part === "im" ? angle : r), settings, model);
  }
  return formatScalar(real(part === "im" ? value.im : value.re), settings, model);
}

function statNumber(value: number | Decimal | undefined): string {
  if (value === undefined) return "—";
  return formattedNumberText(formatReal(D(value), { display: "NORM1" }));
}

export class Calculator {
  state: CalculatorState;
  private listeners = new Set<() => void>();
  private hypInverse = false;
  version = 0;

  constructor(model: ModelId = "fx-50FHII") {
    this.state = this.initialState(model);
    this.load();
  }

  private initialState(model: ModelId): CalculatorState {
    return {
      model,
      mode: "COMP",
      powered: true,
      tokens: [],
      cursor: 0,
      result: real(0),
      resultText: null,
      auxText: null,
      error: null,
      shift: false,
      alpha: false,
      hyp: false,
      pendingStore: false,
      pendingRecall: false,
      variables: zeroVars(),
      ans: real(0),
      memory: real(0),
      display: defaultDisplay(),
      history: [],
      menu: null,
      programSlots: emptySlots(),
      programEditor: null,
      running: null,
      formulaRun: null,
      formulaMemory: {},
      statsData: [],
      statFreq: true,
      regType: "LIN",
      justEvaluated: false,
      complexPart: "both",
      contrast: 3,
      baseRemainder: null,
      navigation: null,
      sound: true,
      unlimitedBytes: false,
      programStatus: "idle",
      programDraft: "",
      programDraftCursor: 0,
      programDraftMode: "COMP",
      cursorWithin: null,
      overwrite: false,
      replayIndex: -1,
      statReview: null,
    };
  }

  subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  };

  emit(): void {
    this.version++;
    for (const listener of this.listeners) listener();
  }

  // -------------------------------------------------------------------------
  // Persistence
  // -------------------------------------------------------------------------

  private load(): void {
    if (typeof localStorage === "undefined") return;
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return;
      const data = JSON.parse(raw);
      if (data.model === "fx-50FHII" || data.model === "fx-3650PII") this.state.model = data.model;
      if (data.display) this.state.display = { ...this.state.display, ...data.display };
      if (data.programSlots) {
        for (const slot of ["P1", "P2", "P3", "P4"] as ProgramSlot[]) {
          const saved = data.programSlots[slot];
          if (saved && typeof saved.code === "string") {
            this.state.programSlots[slot] = {
              code: saved.code,
              mode: saved.mode ?? "COMP",
              name: saved.name,
              updatedAt: saved.updatedAt,
            };
          }
        }
      }
      if (typeof data.contrast === "number") this.state.contrast = data.contrast;
      if (typeof data.sound === "boolean") this.state.sound = data.sound;
      if (typeof data.unlimitedBytes === "boolean") this.state.unlimitedBytes = data.unlimitedBytes;
      if (Array.isArray(data.history)) this.state.history = data.history.slice(0, 30);
    } catch {
      // Ignore corrupt local storage.
    }
  }

  save(): void {
    if (typeof localStorage === "undefined") return;
    try {
      localStorage.setItem(
        STORAGE_KEY,
        JSON.stringify({
          model: this.state.model,
          display: this.state.display,
          programSlots: this.state.programSlots,
          contrast: this.state.contrast,
          sound: this.state.sound,
          unlimitedBytes: this.state.unlimitedBytes,
          history: this.state.history.slice(0, 30),
        })
      );
    } catch {
      // Storage may be unavailable in private mode.
    }
  }

  setUnlimitedBytes(enabled: boolean): void {
    this.state.unlimitedBytes = enabled;
    this.save();
    this.emit();
  }

  setVariable(name: string, value: Scalar): void {
    this.state.variables[name] = value;
    if (name === "M") this.state.memory = value;
    this.save();
    this.emit();
  }

  // -------------------------------------------------------------------------
  // Key handling
  // -------------------------------------------------------------------------

  press(keyId: string): void {
    const key = KEY_BY_ID.get(keyId);
    if (!key) return;
    if (!this.state.powered && keyId !== "on") return;

    if (keyId === "shift") {
      this.state.shift = !this.state.shift;
      this.state.alpha = false;
      this.emit();
      return;
    }
    if (keyId === "alpha") {
      this.state.alpha = !this.state.alpha;
      this.state.shift = false;
      this.emit();
      return;
    }

    let action: KeyAction | undefined;
    if (this.state.shift) action = key.shiftAction;
    else if (this.state.alpha) action = key.alphaAction;
    else action = key.mainAction;
    const usedShift = this.state.shift;
    const usedAlpha = this.state.alpha;
    this.state.shift = false;
    this.state.alpha = false;

    // Resolve the physical faceplate first: red memory labels remain memory
    // labels after STO/RCL, independently of the ordinary key function.
    const memoryKeys: Record<string, string> = { neg: "A", dms: "B", hyp: "C", sin: "D", cos: "E", tan: "F", rparen: "X", comma: "Y", mplus: "M", "0": "X" };
    const memoryName = memoryKeys[keyId];
    if (!this.state.menu && !this.state.programEditor && (this.state.pendingStore || this.state.pendingRecall) && memoryName) {
      this.commitMemoryKey(memoryName);
      this.save();
      this.emit();
      return;
    }
    if (usedAlpha && keyId === "ln" && this.state.mode !== "BASE") action = { kind: "token", token: { type: "const", text: "e", id: "e" } };
    if (usedAlpha && keyId === "0") action = { kind: "token", token: { type: "var", text: "X", id: "X" } };
    if (!usedShift && !usedAlpha && !this.state.programEditor && !this.state.menu) {
      if (this.state.mode === "CMPLX" && keyId === "eng") action = { kind: "token", token: { type: "const", text: "i", id: "i" } };
      if (this.state.mode === "BASE") {
        const radices: Record<string, string> = { square: "DEC", pow: "HEX", log: "BIN", ln: "OCT" };
        if (radices[keyId]) action = { kind: "special", name: `base:${radices[keyId]}` };
        else if (keyId === "xinv") action = { kind: "special", name: "logic" };
        else if (/^[A-F]$/.test(memoryName ?? "")) {
          this.insertBaseDigit(memoryName);
          this.save(); this.emit(); return;
        }
      }
    }
    if (this.state.programEditor && !this.state.menu && this.applyEditorKey(keyId, action, usedShift)) {
      this.save(); this.emit(); return;
    }
    if (this.state.justEvaluated && !this.state.menu && !usedAlpha && keyId === "frac") {
      this.convertFraction(usedShift); this.emit(); return;
    }
    if (this.state.justEvaluated && !this.state.menu && !usedAlpha && !usedShift && keyId === "dms") {
      try {
        const value = this.state.result ?? this.state.ans;
        const next = { ...this.state.display, dms: !this.state.display.dms };
        if (next.dms && value.kind === "real") assertDMSConversionRange(value.value, this.state.model);
        const formatted = formatComplexPart(value, next, this.state.complexPart, this.state.model);
        this.state.display.dms = next.dms;
        this.state.resultText = formatted;
      } catch (error) { this.state.error = error instanceof CalcError ? error.code : "Math ERROR"; }
      this.emit(); return;
    }
    if (usedShift && this.state.mode === "CMPLX" && (keyId === "add" || keyId === "sub")) action = { kind: "special", name: keyId === "add" ? "toPolar" : "toRect" };

    if (!action) {
      this.emit();
      return;
    }

    // LOOK is a read-only view: keep the prompt and partially typed input intact.
    const formula = this.state.formulaRun;
    if (formula?.lookOffset !== undefined) {
      if (action.kind === "special" && ["replayLeft", "replayRight"].includes(action.name)) {
        const text = `${String(formula.formula.id).padStart(2, "0")}:${formula.formula.expression}`;
        formula.lookOffset = Math.max(0, Math.min(Math.max(0, text.length - 16), formula.lookOffset + (action.name === "replayLeft" ? -1 : 1)));
        this.emit(); return;
      }
      if (action.kind === "special" && ["exit", "ac", "derivative"].includes(action.name)) {
        delete formula.lookOffset; this.emit(); return;
      }
      if (action.kind !== "special" || !["mode", "on", "off", "fmla"].includes(action.name)) { this.emit(); return; }
      delete formula.lookOffset;
    }
    // A new ordinary expression leaves the completed formula; EXE alone restarts it.
    if (formula?.completed && action.kind !== "special") this.state.formulaRun = null;

    // Formula No.? is a real two-digit prompt, not a menu of shortcuts.
    if (this.state.menu?.kind === "fmlaNo") {
      if (action.kind === "digit") {
        this.formulaNumberDigit(action.digit);
        return;
      }
      if (action.kind === "special") {
        if (action.name === "replayUp" || action.name === "replayDown" || action.name === "replayLeft" || action.name === "replayRight") {
          this.formulaNumberMove(action.name === "replayUp" || action.name === "replayLeft" ? -1 : 1);
          return;
        }
        if (action.name === "backspace") {
          const menu = this.state.menu;
          menu.buffer = (menu.buffer ?? "").slice(0, -1);
          this.state.auxText = this.formulaPreviewText();
          this.save();
          this.emit();
          return;
        }
      }
    }

    // Menus consume digit keys as item shortcuts.
    if (this.state.menu && action.kind === "digit") {
      const menu = this.state.menu;
      const pageItems = menu.pages?.[menu.page ?? 0]?.items ?? menu.items;
      // The real Casio accepts any MODE number (1–6) from either menu page.
      // Other menus (notably SETUP) repeat 1/2/3 labels, so they stay page-local.
      const candidates = menu.kind === "mode" ? menu.items : pageItems;
      const labelIndex = candidates.findIndex(
        (item) =>
          item.shortcut === action.digit ||
          item.label === action.digit ||
          item.label.startsWith(`${action.digit}:`)
      );
      const pageItem = candidates[labelIndex];
      if (pageItem) {
        this.selectMenu(menu.items.indexOf(pageItem));
        return;
      }
      // The real machine ignores a number that is not a menu shortcut; it
      // must not leak into the expression behind the open menu.
      return;
    }

    // STO / RCL followed by a variable.
    if ((this.state.pendingStore || this.state.pendingRecall) && action.kind === "token" && action.token.type === "var") {
      this.commitMemoryKey(action.token.id!);
      this.save();
      this.emit();
      return;
    }
    if (this.state.pendingStore || this.state.pendingRecall) {
      this.state.pendingStore = false;
      this.state.pendingRecall = false;
    }

    try {
      this.applyAction(action, usedShift, usedAlpha);
    } catch (error) {
      this.state.error = error instanceof CalcError ? error.code : "Syntax ERROR";
    }
    this.save();
    this.emit();
  }

  private commitMemoryKey(name: string): void {
    if (this.state.model === "fx-3650PII" && /^[EF]$/.test(name)) {
      this.state.error = "Syntax ERROR";
      this.state.pendingStore = false; this.state.pendingRecall = false;
      return;
    }
    try {
      if (this.state.pendingStore) {
        const hadExpr = this.state.tokens.length > 0 && !this.state.justEvaluated;
        const exprTokens = hadExpr ? [...this.state.tokens] : [{ type: "var" as const, text: "Ans", id: "Ans" }];
        if (hadExpr) {
          this.evaluate();
          if (this.state.error) {
            this.state.pendingStore = false;
            this.state.pendingRecall = false;
            return;
          }
        }
        const value = this.state.result ?? this.state.ans;
        const formatted = formatScalar(value, this.state.display, this.state.model);
        this.state.variables[name] = value;
        if (name === "M") this.state.memory = value;
        this.state.ans = value;
        this.state.result = value;
        this.state.resultText = formatted;
        this.state.tokens = [
          ...exprTokens,
          { type: "store", text: "→" },
          { type: "var", text: name, id: name },
        ];
        this.state.cursor = this.state.tokens.length;
        this.state.justEvaluated = true;
        this.state.auxText = `→${name} = ${formattedNumberText(formatted)}`;
      } else {
        const value = this.state.variables[name] ?? real(0);
        const formatted = formatScalar(value, this.state.display, this.state.model);
        this.state.ans = value;
        this.state.result = value;
        this.state.resultText = formatted;
        this.state.tokens = [{ type: "var", text: name, id: name }];
        this.state.cursor = 1;
        this.state.justEvaluated = true;
        this.state.auxText = `RCL ${name} = ${formattedNumberText(formatted)}`;
      }
      this.state.pendingStore = false;
      this.state.pendingRecall = false;
    } catch (error) {
      this.state.error = error instanceof CalcError ? error.code : "Math ERROR";
      this.state.pendingStore = false; this.state.pendingRecall = false;
    }
  }

  private convertFraction(improperToggle: boolean): void {
    const value = this.state.result ?? this.state.ans;
    const main = this.state.resultText?.main ?? "";
    const parts = main.split("┘").length;
    const hasFraction = parts >= 2;
    let fraction: DisplaySettings["fraction"];
    if (improperToggle) {
      // SHIFT a b/c (d/c): toggle mixed (3 parts) <-> improper (2 parts), or decimal -> improper d/c
      fraction = parts === 3 ? "d/c" : parts === 2 ? "ab/c" : "d/c";
    } else {
      // a b/c: toggle fraction <-> decimal
      fraction = hasFraction ? "dec" : this.state.display.fraction === "d/c" ? "d/c" : "ab/c";
    }
    this.state.resultText = formatScalar(value, { ...this.state.display, fraction, dms: false }, this.state.model);
  }

  setProgramDraft(code: string): void {
    this.state.programDraft = code;
    this.state.programDraftCursor = code.length;
    this.emit();
  }

  setProgramDraftMode(mode: CalculatorMode): void {
    const slot = this.state.programEditor;
    if (!slot || this.state.programSlots[slot].code || mode === "PROG") return;
    this.state.programDraftMode = mode;
    this.emit();
  }

  private applyEditorKey(keyId: string, action: KeyAction | undefined, shifted: boolean): boolean {
    const insert = (text: string) => {
      const pos = this.state.programDraftCursor;
      this.state.programDraft = this.state.programDraft.slice(0, pos) + text + this.state.programDraft.slice(pos);
      this.state.programDraftCursor += text.length;
    };
    if (keyId === "exe" && !shifted) { insert(":"); return true; }
    if (keyId === "prog" && !shifted) { insert("◢"); return true; }
    if (keyId === "rcl" && shifted) { insert("→"); return true; }
    if (keyId === "del" && !shifted) {
      const pos = this.state.programDraftCursor;
      if (pos > 0) { this.state.programDraft = this.state.programDraft.slice(0, pos - 1) + this.state.programDraft.slice(pos); this.state.programDraftCursor--; }
      return true;
    }
    if (keyId === "left" || keyId === "right") {
      this.state.programDraftCursor = Math.max(0, Math.min(this.state.programDraft.length, this.state.programDraftCursor + (keyId === "left" ? -1 : 1)));
      return true;
    }
    if (keyId === "ac" && !shifted) {
      const result = this.saveProgram(this.state.programEditor!, this.state.programDraft, this.state.programDraftMode);
      if (result.ok) this.closeProgramEditor(); else this.state.error = result.error ?? "Syntax ERROR";
      return true;
    }
    if (!action) return false;
    if (action.kind === "digit") insert(action.digit);
    else if (action.kind === "dot") insert(".");
    else if (action.kind === "exp") insert("ᴇ");
    else if (action.kind === "text") insert(action.text);
    else if (action.kind === "token") insert(action.token.text);
    else return false;
    this.state.error = null;
    return true;
  }

  private shiftEngineering(delta:number): void {
    const value=this.state.result;
    if(value?.kind!=="real") return;
    const current=this.state.resultText?.exponent ? Number(this.state.resultText.exponent.replace("−","-")) : 0;
    const exponent=current+delta;
    if(Math.abs(exponent)>99) return;
    this.state.resultText={main:value.value.div(D(10).pow(exponent)).toSignificantDigits(10).toFixed(),exponent:`${exponent<0?"−":""}${Math.abs(exponent).toString().padStart(2,"0")}`,scientific:true};
  }

  private isStatMode(): boolean { return this.state.mode === "SD" || this.state.mode === "REG"; }

  private applyAction(action: KeyAction, usedShift = false, usedAlpha = false): void {
    if (this.state.menu && action.kind !== "special") return;
    switch (action.kind) {
      case "digit":
        this.insertDigit(action.digit);
        return;
      case "dot":
        this.insertDot();
        return;
      case "exp":
        this.insertToken({ type: "op", text: "ᴇ", id: "ᴇ" });
        return;
      case "text":
        this.insertText(action.text);
        return;
      case "token":
        if (
          this.state.hyp &&
          action.token.type === "func" &&
          (action.token.id === "sin" || action.token.id === "cos" || action.token.id === "tan")
        ) {
          const id = `${this.hypInverse ? "a" : ""}${action.token.id}h`;
          assertNativeFunctionSupported(id, this.state.model, this.state.mode);
          this.insertToken({ type: "func", text: `${id}(`, id, paren: action.token.paren });
          this.state.hyp = false;
          return;
        }
        if (action.token.type === "func" && action.token.id) assertNativeFunctionSupported(action.token.id, this.state.model, this.state.mode);
        this.insertToken(action.token);
        return;
      case "special":
        this.applySpecial(action.name, usedShift, usedAlpha);
        return;
    }
  }

  private applySpecial(name: string, usedShift = false, usedAlpha = false): void {
    if (name.startsWith("base:")) {
      const base = name.slice(5) as DisplaySettings["base"];
      const value = this.state.result;
      const hadResult = this.state.resultText !== null && value !== null;
      if (this.state.mode !== "BASE") this.setMode("BASE");
      this.state.display.base = base;
      if (hadResult) {
        this.state.tokens = [];
        this.state.cursor = 0;
        this.state.error = null;
        this.state.justEvaluated = true;
        this.state.resultText = formatScalar(value, this.state.display, this.state.model);
        this.state.auxText = `BASE ${base}`;
      }
      this.emit();
      return;
    }
    switch (name) {
      case "mode":
        if (this.state.menu?.kind === "mode" || this.state.menu?.kind === "setup") {
          const pages = this.state.menu.pages ?? [];
          const next = (this.state.menu.page ?? 0) + 1;
          if (next >= pages.length) {
            this.state.menu = null;
          } else {
            this.menuPageMove(1);
          }
          return;
        }
        this.openModeMenu();
        return;
      case "setup":
        this.openSetupMenu();
        return;
      case "prog":
        this.openRunSlots();
        return;
      case "exit":
        if (this.state.formulaRun) { this.clearEntry(); return; }
        if (this.state.running) this.stopRun();
        else if (this.state.menu) this.state.menu = null;
        else {
          this.state.tokens = [];
          this.state.cursor = 0;
        }
        return;
      case "on":
        this.state.powered = true;
        this.state.formulaRun = null;
        this.state.error = null;
        this.state.tokens = [];
        this.state.cursor = 0;
        this.state.menu = null;
        return;
      case "off":
        this.state.powered = false;
        this.state.formulaRun = null;
        this.state.menu = null;
        return;
      case "fmla":
        if (this.state.model === "fx-3650PII") {
          this.insertText("∫(");
        } else if (this.state.mode !== "COMP") {
          this.state.error = "Not available";
        } else {
          this.openFormulaMenu();
        }
        return;
      case "logic":
        if (this.state.mode === "BASE") this.openLogicMenu();
        else this.insertText("10^(");
        return;
      case "angleInput":
        if (this.state.mode === "CMPLX") this.insertToken({ type: "op", text: "∠", id: "angle" });
        else this.state.error = "Not available";
        return;
      case "derivative":
        if (this.state.model === "fx-3650PII") {
          this.insertText("d/dx(");
        } else if (this.state.formulaRun && !this.state.formulaRun.completed) {
          this.state.formulaRun.lookOffset = 0;
        } else {
          this.state.error = "Not available";
        }
        return;
      case "integral":
        this.insertText("∫(");
        return;
      case "hyp":
        this.state.hyp = true;
        this.hypInverse = usedShift;
        return;
      case "sto":
        this.state.pendingStore = true;
        this.state.pendingRecall = false;
        return;
      case "rcl":
        this.state.pendingRecall = true;
        this.state.pendingStore = false;
        return;
      case "mplus":
        if (this.state.mode === "SD" || this.state.mode === "REG") this.addStatData();
        else this.memoryAdd(false);
        return;
      case "mminus":
        if (this.state.mode === "SD" || this.state.mode === "REG") this.deleteStatRow();
        else this.memoryAdd(true);
        return;
      case "insertModeToggle":
        this.state.overwrite = !this.state.overwrite;
        this.state.auxText = this.state.overwrite ? "Overwrite" : "Insert";
        return;
      case "backspace":
        this.backspace();
        return;
      case "ac":
        this.clearEntry();
        return;
      case "exe":
        this.handleExe();
        return;
      case "clr":
        this.openMenu({
          kind: "clr",
          title: "CLR",
          items: [
            { label: this.isStatMode() ? "1:Stat" : "1:Memory", action: this.isStatMode() ? "clr:stat" : "clr:memory" },
            { label: "2:Setup", action: "clr:setup" },
            { label: "3:All", action: "clr:all" },
          ],
          index: 0,
        });
        return;
      case "const":
        if (this.state.model === "fx-3650PII" || this.state.mode === "BASE") {
          this.state.error = "Not available";
        } else {
          this.openConstantMenu();
        }
        return;
      case "conv":
        if (this.state.model === "fx-3650PII" || this.state.mode === "BASE") {
          this.state.error = "Not available";
        } else {
          this.openConvMenu();
        }
        return;
      case "statSum":
        if (this.state.mode === "SD" || this.state.mode === "REG") this.openStatSumMenu();
        else this.state.error = "Not available";
        return;
      case "statVar":
        if (this.state.mode === "SD" || this.state.mode === "REG") this.openStatVarMenu();
        else this.state.error = "Not available";
        return;
      case "pcmd":
        if (this.state.programEditor) this.openPcmdMenu();
        else this.state.error = "Not available";
        return;
      case "fracToggle":
        if (this.state.resultText && /[┘⌐]/.test(this.state.resultText.main)) {
          this.state.resultText = formatScalar(this.state.result ?? this.state.ans, {
            ...this.state.display,
            fraction: "dec",
            dms: false,
          });
        } else {
          this.state.display.fraction =
            this.state.display.fraction === "dec"
              ? "ab/c"
              : this.state.display.fraction === "ab/c"
                ? "d/c"
                : "dec";
          this.reformatResult();
        }
        return;
      case "eng":
        this.shiftEngineering(-3);
        return;
      case "engBack":
        this.shiftEngineering(3);
        return;
      case "shiftLparen":
        if (this.state.mode === "CMPLX") this.insertText("arg(");
        else this.insertText("%");
        return;
      case "shiftComma":
        if (this.state.mode === "CMPLX") this.insertText("Conjg(");
        else this.insertText(";");
        return;
      case "shiftExe":
        if (this.state.mode === "CMPLX" && this.state.result?.kind === "complex") {
          this.state.complexPart =
            this.state.complexPart === "both" ? "re" : this.state.complexPart === "re" ? "im" : "both";
          this.reformatResult();
        }
        return;
      case "drg":
        this.openMenu({
          kind: "drg",
          title: "DRG▶",
          items: [
            { label: "1:Deg", action: "drg:DEG" },
            { label: "2:Rad", action: "drg:RAD" },
            { label: "3:Gra", action: "drg:GRA" },
          ],
          index: 0,
        });
        return;
      case "toPolar":
        this.state.display.complex = "r∠θ";
        this.reformatResult();
        return;
      case "toRect":
        this.state.display.complex = "a+bi";
        this.reformatResult();
        return;
      case "replayUp":
        if (this.state.menu) {
          this.menuMove(-1);
          return;
        }
        if (this.isStatMode() && this.state.statsData.length) this.reviewStat(-1);
        else this.replayHistory(-1);
        return;
      case "replayDown":
        if (this.state.menu) {
          this.menuMove(1);
          return;
        }
        if (this.isStatMode() && this.state.statsData.length) this.reviewStat(1);
        else this.replayHistory(1);
        return;
      case "replayLeft":
        if (this.state.menu) {
          if (this.state.menu.kind === "contrast") this.menuMove(-1);
          else this.menuPageMove(-1);
          return;
        }
        this.moveCursor(-1);
        return;
      case "replayRight":
        if (this.state.menu) {
          if (this.state.menu.kind === "contrast") this.menuMove(1);
          else this.menuPageMove(1);
          return;
        }
        this.moveCursor(1);
        return;
      default:
        return;
    }
  }

  // -------------------------------------------------------------------------
  // Entry editing
  // -------------------------------------------------------------------------

  private beginNewEntryIfNeeded(token: Token): void {
    if (!this.state.justEvaluated) return;
    this.state.justEvaluated = false;
    // A fresh key press starts a new calculation. Keep Ans available for
    // continuation operators, but clear the old result from the lower line so
    // the display does not show a stale number while the next expression is
    // being entered.
    this.state.resultText = null;
    this.state.result = null;
    this.state.auxText = null;
    const continuation =
      token.type === "op" || token.type === "postfix" || token.type === "comma" || token.type === "rparen";
    if (continuation) {
      this.state.tokens = [{ type: "var", text: "Ans", id: "Ans" }];
      this.state.cursor = 1;
    } else {
      this.state.tokens = [];
      this.state.cursor = 0;
    }
  }

  insertToken(token: Token): void {
    if (this.state.justEvaluated && token.type === "func" && ["sin","cos","tan","asin","acos","atan","sinh","cosh","tanh","asinh","acosh","atanh","sqrt","ln","log","abs","cbrt","rnd"].includes(token.id ?? "")) {
      this.state.tokens = [token, {type:"var",text:"Ans",id:"Ans"}, {type:"rparen",text:")"}];
      this.state.cursor = 3; this.state.cursorWithin = null;
      this.state.justEvaluated = false; this.state.resultText = null; this.state.error = null;
      return;
    }
    this.beginNewEntryIfNeeded(token);
    if (this.state.cursorWithin !== null) {
      // Operators/functions are atomic. Split the number at its character cursor.
      const index=this.state.cursor, old=this.state.tokens[index], within=this.state.cursorWithin;
      const left=old.text.slice(0,within), right=old.text.slice(within);
      const parts:Token[]=[];
      if(left) parts.push(this.numericToken(left,old));
      parts.push(token);
      if(right) parts.push(this.numericToken(right,old));
      this.state.tokens.splice(index,1,...parts); this.state.cursor=index+(left?2:1); this.state.cursorWithin=null;
      this.state.error=null; return;
    }
    // Merge adjacent digits.
    if (token.type === "num" && this.state.cursor > 0) {
      const prev = this.state.tokens[this.state.cursor - 1];
      if (prev?.type === "num" && !prev.text.includes("×10^") && /^[0-9]*\.?[0-9]*$/.test(prev.text)) {
        const text = `${prev.text}${token.text}`;
        this.state.tokens[this.state.cursor - 1] = { type: "num", text, value: new Decimal(text) };
        this.state.error = null;
        return;
      }
    }
    this.state.tokens.splice(this.state.cursor, this.state.overwrite && this.state.cursor < this.state.tokens.length ? 1 : 0, token);
    this.state.cursor++;
    this.state.error = null;
  }

  private numericToken(text:string,template?:Token): Token {
    if (template?.base && template.base !== 10) {
      const digits=text.replace(/^[dhbo]/,""), radix=template.base;
      let value=D(0);
      for(const ch of digits) { const digit=Number.parseInt(ch,16); if(!Number.isFinite(digit)||digit>=radix) throw new CalcError("Syntax ERROR"); value=value.mul(radix).plus(digit); }
      return {...template,text,value};
    }
    return {type:"num",text,value:D(text || 0),base:template?.base,prefix:template?.prefix};
  }

  private editNumeric(text:string): boolean {
    const within=this.state.cursorWithin;
    if(within===null) return false;
    const old=this.state.tokens[this.state.cursor];
    if(old?.type!=="num") { this.state.cursorWithin=null; return false; }
    const next=old.text.slice(0,within)+text+old.text.slice(within+(this.state.overwrite?text.length:0));
    if(next.length>99 && !this.state.programEditor) { this.state.error="Syntax ERROR"; return true; }
    this.state.tokens[this.state.cursor]=this.numericToken(next,old);
    const pos=within+text.length;
    if(pos>=next.length) { this.state.cursor++; this.state.cursorWithin=null; } else this.state.cursorWithin=pos;
    this.state.error=null; return true;
  }

  insertDigit(d: string): void {
    if(!/^[0-9]$/.test(d)) { this.state.error="Syntax ERROR"; return; }
    if(this.editNumeric(d)) return;
    const previous=this.state.tokens[this.state.cursor-1];
    if(previous?.prefix) { this.insertBaseDigit(d,previous.base); return; }
    if(this.state.mode==="BASE" && this.state.display.base!=="DEC") { this.insertBaseDigit(d); return; }
    this.beginNewEntryIfNeeded({type:"num",text:d,value:D(d)});
    if(this.state.cursor>0) {
      const prev=this.state.tokens[this.state.cursor-1];
      if(prev?.type==="num" && !prev.text.includes("×10^") && /^[0-9]*\.?[0-9]*$/.test(prev.text)) {
        const text=prev.text+d;
        if(this.state.tokens.reduce((n,t)=>n+t.text.length,0)>=99) { this.state.error="Syntax ERROR"; return; }
        this.state.tokens[this.state.cursor-1]=this.numericToken(text,prev); this.state.error=null; return;
      }
    }
    this.insertToken({type:"num",text:d,value:D(d)});
  }

  private insertBaseDigit(d: string, radixOverride?: number): void {
    const base = this.state.display.base;
    const radix = radixOverride ?? (base === "HEX" ? 16 : base === "OCT" ? 8 : base === "BIN" ? 2 : 10);
    if (radix === 10 && radixOverride === undefined) {
      if (!/^[0-9]$/.test(d)) { this.state.error = "Syntax ERROR"; return; }
      this.insertDigit(d);
      return;
    }
    const digit = Number.parseInt(d, 16);
    if (!Number.isInteger(digit) || digit < 0 || digit >= radix) {
      this.state.error = "Syntax ERROR";
      return;
    }
    const text = d.toUpperCase();
    if (this.editNumeric(text)) return;
    const token: Token = { type: "num", text, value: D(digit), base: radix };
    this.beginNewEntryIfNeeded(token);
    const prev = this.state.tokens[this.state.cursor - 1];
    if (prev?.type === "num" && prev.base === radix && prev.value) {
      this.state.tokens[this.state.cursor - 1] = {
        type: "num",
        text: `${prev.text}${text}`,
        value: prev.value.mul(radix).plus(digit),
        base: radix,
        prefix: prev.prefix,
      };
      this.state.error = null;
      return;
    }
    this.state.tokens.splice(this.state.cursor, 0, token);
    this.state.cursor++;
    this.state.error = null;
  }

  private insertBasePrefix(prefix: "d" | "h" | "b" | "o"): void {
    const radix = prefix === "h" ? 16 : prefix === "b" ? 2 : prefix === "o" ? 8 : 10;
    this.insertToken({ type: "num", text: prefix, value: D(0), base: radix, prefix: true });
    this.state.auxText = `指定 ${prefix.toUpperCase()} 進制`;
  }

  insertDot(): void {
    if (this.state.mode === "BASE") {
      this.state.error = "Syntax ERROR";
      return;
    }
    if (this.state.cursorWithin !== null) {
      if (this.state.tokens[this.state.cursor].text.includes(".")) return;
      if (this.editNumeric(".")) return;
    }
    this.beginNewEntryIfNeeded({ type: "num", text: "0.", value: D("0.") });
    if (this.state.cursor > 0) {
      const prev = this.state.tokens[this.state.cursor - 1];
      if (prev?.type === "num" && !prev.text.includes("×10^")) {
        // A second decimal point is a no-op on the real machine. Without this
        // guard, "0." + "0." would be merged into the invalid Decimal "0.0.".
        if (prev.text.includes(".")) return;
        const text = `${prev.text}.`;
        this.state.tokens[this.state.cursor - 1] = { type: "num", text, value: new Decimal(text) };
        return;
      }
    }
    this.insertToken({ type: "num", text: "0.", value: D("0.") });
  }

  insertText(text: string): void {
    try {
      const tokens = tokenize(text, { model:this.state.model, base:this.state.mode === "BASE" ? this.state.display.base : undefined });
      for (const token of tokens) this.insertToken(token);
    } catch (error) {
      this.state.error = error instanceof CalcError ? error.code : "Syntax ERROR";
    }
  }

  setExpression(text: string): void {
    try {
      const tokens = tokenize(text, { model:this.state.model, base:this.state.mode === "BASE" ? this.state.display.base : undefined });
      if (this.state.formulaRun?.completed) this.state.formulaRun = null;
      this.state.tokens = tokens;
      this.state.cursor = tokens.length; this.state.cursorWithin = null;
      this.state.error = null;
      this.state.justEvaluated = false;
    } catch (error) {
      this.state.tokens = []; this.state.cursor = 0; this.state.cursorWithin = null;
      this.state.resultText = null; this.state.justEvaluated = false;
      this.state.error = error instanceof CalcError ? error.code : "Syntax ERROR";
    }
    this.emit();
  }

  backspace(): void {
    if(this.state.justEvaluated) { this.state.justEvaluated=false; this.state.resultText=null; }
    if(this.state.cursorWithin!==null) {
      const index=this.state.cursor,within=this.state.cursorWithin,old=this.state.tokens[index];
      if(within>0) {
        const text=old.text.slice(0,within-1)+old.text.slice(within);
        if(text) this.state.tokens[index]=this.numericToken(text,old); else this.state.tokens.splice(index,1);
        this.state.cursorWithin=within>1?within-1:null;
      }
      this.state.error=null; return;
    }
    if(this.state.cursor===0) return;
    const prev=this.state.tokens[this.state.cursor-1];
    if(prev.type==="num" && prev.text.length>1 && !prev.text.includes("×10^")) {
      const text=prev.text.slice(0,-1);
      if(/^[dhbo]$/.test(text)) { this.state.tokens.splice(this.state.cursor-1,1); this.state.cursor--; }
      else this.state.tokens[this.state.cursor-1]=this.numericToken(text,prev);
    } else { this.state.tokens.splice(this.state.cursor-1,1); this.state.cursor--; }
    this.state.error=null;
  }

  moveCursor(delta:number): void {
    if(this.state.error) {
      this.state.error=null;
      const zero=this.state.tokens.findIndex((t,i)=>t.type==="num"&&t.value?.isZero()&&this.state.tokens[i-1]?.id==="÷");
      if(zero>=0) { this.state.cursor=zero; this.state.cursorWithin=null; }
      else this.state.cursor=this.state.tokens.length;
    }
    this.state.justEvaluated=false; this.state.resultText=null;
    for(let step=0;step<Math.abs(delta);step++) {
      if(delta<0) {
        if(this.state.cursorWithin!==null) { this.state.cursorWithin--; if(this.state.cursorWithin===0) this.state.cursorWithin=null; }
        else if(this.state.cursor>0) {
          this.state.cursor--;
          const token=this.state.tokens[this.state.cursor];
          if(token.type==="num"&&token.text.length>1) this.state.cursorWithin=token.text.length-1;
        }
      } else {
        if(this.state.cursorWithin!==null) {
          this.state.cursorWithin++;
          if(this.state.cursorWithin>=this.state.tokens[this.state.cursor].text.length) { this.state.cursor++; this.state.cursorWithin=null; }
        } else if(this.state.cursor<this.state.tokens.length) {
          const token=this.state.tokens[this.state.cursor];
          if(token.type==="num"&&token.text.length>1) this.state.cursorWithin=1;
          else this.state.cursor++;
        }
      }
    }
  }

  clearEntry(): void {
    if (this.state.running) {
      this.stopRun();
      return;
    }
    this.state.formulaRun = null;
    this.state.tokens = [];
    this.state.cursor = 0; this.state.cursorWithin = null;
    this.state.statReview = null;
    this.state.resultText = null;
    this.state.error = null;
    this.state.auxText = null;
    this.state.justEvaluated = false;
    this.state.menu = null;
    this.state.complexPart = "both";
  }

  // -------------------------------------------------------------------------
  // Evaluation
  // -------------------------------------------------------------------------

  private buildContext(): EvalContext {
    const owner = this;
    return {
      variables: this.state.variables, ans: this.state.ans,
      model: this.state.model, display: this.state.display,
      angle: this.state.display.angle, mode: this.state.mode,
      base: this.state.display.base, random: Math.random,
      get stats() { return owner.computeStats() ?? undefined; },
      statsPredict: (name, input) => this.predictStat(name, input),
      onAns: (value) => { this.state.ans = value; },
      onMemory: (value) => { this.state.memory = value; this.state.variables.M = value; },
      onStat: (x, y, freq) => this.commitStat(x, y, freq),
      onClear: (what) => {
        if (what === "stat" || what === "all") { this.state.statsData = []; this.state.statReview = null; }
        if (what === "memory" || what === "all") {
          Object.assign(this.state.variables, zeroVars());
          this.state.formulaMemory = {};
          this.state.memory = real(0); this.state.ans = real(0);
        }
      },
      onSetup: (what, value) => {
        if (what === "angle") this.state.display.angle = String(value) as DisplaySettings["angle"];
        if ((what === "fix" || what === "sci") && typeof value === "number") {
          this.state.display.display = what === "fix" ? "FIX" : "SCI";
          this.state.display.digits = value;
        }
        if (what === "norm") this.state.display.display = Number(value) === 2 ? "NORM2" : "NORM1";
        if (what === "base") this.state.display.base = String(value) as DisplaySettings["base"];
        if (what === "freq") { this.state.statFreq = !!value; this.state.statsData = []; }
      },
    };
  }

  private parseOptions(): ParseOptions {
    return { implicitMultiplication: this.state.model === "fx-3650PII" ? "high" : "same", model: this.state.model };
  }

  private expressionAst(tokens: Token[]) {
    this.validateModelTokens(tokens, this.state.mode);
    return parseExpression(tokens, this.parseOptions());
  }

  evaluate(): void {
    if (this.state.tokens.length === 0) return;
    let open = 0;
    for (const token of this.state.tokens) {
      if (token.type === "lparen" || (token.type === "func" && token.paren)) open++;
      else if (token.type === "rparen") open--;
    }
    while (open-- > 0) {
      this.state.tokens.push({ type: "rparen", text: ")" });
      this.state.cursor = this.state.tokens.length;
    }
    const expressionText = tokensToText(this.state.tokens);
    try {
      const ast = this.expressionAst(this.state.tokens);
      const ctx = this.buildContext();
      const value = evaluate(ast, ctx);
      const presentation = { ...this.state.display };
      if (
        presentation.fraction === "dec" &&
        this.state.tokens.some((token) => token.type === "frac")
      ) {
        presentation.fraction = "ab/c";
      }
      const dmsInput = this.state.tokens.some(token =>
        token.type === "postfix" && ["deg", "min", "sec"].includes(token.id ?? "")
      );
      let dmsInputDecimalFallback = false;
      if (dmsInput) {
        presentation.dms = true;
        if (value.kind === "real") {
          try { assertDMSConversionRange(value.value, this.state.model); }
          catch (error) {
            if (!(error instanceof CalcError) || error.code !== "Math ERROR") throw error;
            // Valid component input has a larger domain than explicit display conversion.
            // Keep its mathematical value; exact hardware overflow presentation is unknown.
            presentation.dms = false; dmsInputDecimalFallback = true;
          }
        }
      }
      const formatted = formatComplexPart(value, presentation, "both", this.state.model);
      this.state.result = value; this.state.ans = value; this.state.error = null;
      this.state.complexPart = "both";
      this.state.resultText = formatted;
      this.state.auxText = dmsInputDecimalFallback ? "DMS 超出轉換範圍，已以小數顯示" : null;
      if (ctx.polar) {
        this.state.variables.X = real(ctx.polar.r);
        this.state.variables.Y = real(ctx.polar.theta);
        this.state.auxText = `r=${formattedNumberText(formatReal(ctx.polar.r))}  θ=${formattedNumberText(formatReal(ctx.polar.theta))}`;
      }
      if (ctx.rectangular) {
        this.state.variables.X = real(ctx.rectangular.x);
        this.state.variables.Y = real(ctx.rectangular.y);
        this.state.auxText = `X=${formattedNumberText(formatReal(ctx.rectangular.x))}  Y=${formattedNumberText(formatReal(ctx.rectangular.y))}`;
      }
      if (this.state.mode === "BASE" && ast.type === "binary" && ast.operator === "÷") {
        const left = evaluate(ast.left, this.buildContext());
        const right = evaluate(ast.right, this.buildContext());
        if (left.kind === "real" && right.kind === "real" && right.value.isInteger() && !right.value.isZero()) {
          const q = left.value.div(right.value).trunc();
          const r = left.value.minus(q.mul(right.value));
          this.state.baseRemainder = r;
        }
      } else {
        this.state.baseRemainder = null;
      }
      const display = formattedNumberText(this.state.resultText);
      this.state.history.unshift({
        expression: expressionText,
        result: display,
        mode: this.state.mode,
        at: Date.now(),
      });
      this.state.history = this.state.history.slice(0, 30);
      this.state.justEvaluated = true;
    } catch (error) {
      this.state.error = error instanceof CalcError ? error.code : error instanceof Error ? error.message : "ERROR";
      this.state.resultText = null;
    }
    this.save();
  }

  private reformatResult(): void {
    if (this.state.result) {
      this.state.resultText = formatComplexPart(this.state.result, this.state.display, this.state.complexPart, this.state.model);
    }
  }

  private handleExe(): void {
    if (this.state.menu) {
      const menu = this.state.menu;
      if (menu.kind === "fmlaNo" && menu.buffer) {
        const id = Number(menu.buffer);
        const index = menu.items.findIndex((item) => item.action === `fmla:${id}`);
        if (index >= 0) {
          this.selectMenu(index);
          return;
        }
      }
      this.selectMenu(menu.index);
      return;
    }
    if (this.state.statReview && this.isStatMode()) { this.editStatField(); return; }
    if (this.state.formulaRun) {
      this.advanceFormula();
      return;
    }
    if (this.state.running) {
      this.resumeRun();
      return;
    }
    this.evaluate();
  }

  // -------------------------------------------------------------------------
  // Memory and statistics
  // -------------------------------------------------------------------------

  private memoryAdd(subtract: boolean): void {
    let value = this.state.ans;
    if (this.state.tokens.length > 0 && !this.state.justEvaluated) {
      try {
        value = evaluate(this.expressionAst(this.state.tokens), this.buildContext());
      } catch (error) {
        this.state.error = error instanceof CalcError ? error.code : "ERROR";
        return;
      }
    }
    const memory = this.state.variables.M ?? real(0);
    if (value.kind !== "real" || memory.kind !== "real") {
      this.state.error = "Math ERROR";
      return;
    }
    const next = subtract ? memory.value.minus(value.value) : memory.value.plus(value.value);
    if (!next.isFinite() || next.abs().gte("1e100")) { this.state.error = "Math ERROR"; return; }
    const formatted = formatScalar(value, this.state.display, this.state.model);
    const memoryText = formattedNumberText(formatReal(next, { model: this.state.model }));
    this.state.memory = real(next);
    this.state.variables.M = real(next);
    this.state.ans = value;
    this.state.result = value;
    this.state.resultText = formatted;
    this.state.auxText = `M = ${memoryText}`;
    this.state.tokens = [];
    this.state.cursor = 0;
    this.state.justEvaluated = true;
  }

  private splitTopLevel(tokens: Token[], kind: "comma" | "semicolon"): Token[][] {
    const parts: Token[][] = [[]]; let depth = 0;
    for (const token of tokens) {
      if (token.type === kind && depth === 0) parts.push([]);
      else parts[parts.length-1].push(token);
      if (token.type === "lparen" || (token.type === "func" && token.paren)) depth++;
      if (token.type === "rparen") depth--;
    }
    return parts;
  }

  private commitStat(x: Scalar, y?: Scalar, freq?: Scalar): void {
    const values = [x, ...(y ? [y] : []), ...(freq ? [freq] : [])];
    if (values.some(v => v.kind !== "real" || !v.value.isFinite() || v.value.abs().gte("1e100"))) throw new CalcError("Math ERROR");
    if (!this.isStatMode()) throw new CalcError("Syntax ERROR");
    const f = freq?.kind === "real" ? freq.value.toNumber() : 1;
    // Defensive input policy; exact-model acceptance of zero/negative/fractional
    // frequency still needs physical confirmation. Positive fractional weights work.
    if (!Number.isFinite(f) || f <= 0) throw new CalcError("Math ERROR");
    const max = this.state.mode === "REG" ? this.state.statFreq ? 26 : 40 : this.state.statFreq ? 40 : 80;
    if (this.state.statsData.length >= max) throw new CalcError("Data Full");
    if (this.state.mode === "REG" && !y) throw new CalcError("Syntax ERROR");
    this.state.statsData.push({ x: (x as {kind:"real";value:Decimal}).value, y: y?.kind === "real" ? y.value : undefined, freq: this.state.statFreq ? f : 1 });
    this.state.statReview = null;
    if (this.state.mode === "SD") this.state.ans = x;
  }

  addStatData(): void {
    try {
      const parts = this.splitTopLevel(this.state.tokens,"semicolon");
      if (parts.length > 2 || !parts[0].length) throw new CalcError("Syntax ERROR");
      const coords = this.splitTopLevel(parts[0], "comma");
      if (coords.length !== (this.state.mode === "REG" ? 2 : 1)) throw new CalcError("Syntax ERROR");
      const evalPart = (tokens: Token[]) => evaluate(this.expressionAst(tokens),this.buildContext());
      const x = evalPart(coords[0]), y = coords[1] ? evalPart(coords[1]) : undefined;
      const f = parts[1] ? evalPart(parts[1]) : undefined;
      this.commitStat(x,y,f);
      const totalN = this.state.statsData.reduce((acc, row) => acc + row.freq, 0);
      this.state.tokens = []; this.state.cursor = 0; this.state.cursorWithin = null;
      this.state.justEvaluated = true; this.state.error = null;
      this.state.resultText = { main: `n=${totalN}`, scientific: false };
      this.state.auxText = `DT · n=${totalN}`;
    } catch(error) { this.state.error = error instanceof CalcError ? error.code : "Math ERROR"; }
  }

  private statFields(): ("x"|"y"|"freq")[] {
    return this.state.mode === "REG" ? this.state.statFreq ? ["x","y","freq"] : ["x","y"] : this.state.statFreq ? ["x","freq"] : ["x"];
  }

  private reviewStat(delta: number): void {
    const fields = this.statFields(), count = this.state.statsData.length * fields.length;
    if (!count) return;
    const old = this.state.statReview;
    let index = old ? old.row*fields.length + fields.indexOf(old.field) + delta : delta > 0 ? 0 : count-1;
    index = (index + count) % count;
    this.state.statReview = { row:Math.floor(index/fields.length), field:fields[index%fields.length] };
    this.showStatField();
  }

  private showStatField(): void {
    const review = this.state.statReview;
    if (!review) return;
    const row = this.state.statsData[review.row];
    if (!row) { this.state.statReview = null; return; }
    const value = review.field === "freq" ? real(row.freq) : real(row[review.field] ?? 0);
    this.state.tokens = []; this.state.cursor = 0; this.state.cursorWithin = null;
    this.state.result = value; this.state.resultText = formatScalar(value, this.state.display, this.state.model);
    this.state.auxText = `${review.field === "freq" ? "Freq" : review.field}${review.row+1}=`;
    this.state.justEvaluated = false;
  }

  private editStatField(): void {
    const review = this.state.statReview;
    if (!review || !this.state.tokens.length) return;
    try {
      const value = evaluate(this.expressionAst(this.state.tokens),this.buildContext());
      if (value.kind !== "real") throw new CalcError("Math ERROR");
      if (review.field === "freq") {
        if (value.value.lte(0) || !Number.isFinite(value.value.toNumber())) throw new CalcError("Math ERROR");
        this.state.statsData[review.row].freq = value.value.toNumber();
      } else this.state.statsData[review.row][review.field] = value.value;
      this.state.ans = value; this.state.error = null; this.showStatField();
    } catch(error) { this.state.error = error instanceof CalcError ? error.code : "Math ERROR"; }
  }

  private deleteStatRow(): void {
    const review = this.state.statReview;
    if (!review) return;
    this.state.statsData.splice(review.row,1);
    if (!this.state.statsData.length) { this.state.statReview=null; this.state.resultText={main:"Line=0",scientific:false}; return; }
    review.row = Math.min(review.row,this.state.statsData.length-1); this.showStatField();
  }

  computeStats(): StatsValues | null {
    const stats = computeStatistics(this.state.statsData,this.state.mode === "REG" ? this.state.regType : undefined);
    if (stats && this.state.mode === "REG" && this.state.ans.kind === "real") {
      for (const key of ["xHat", "xHat2", "yHat"] as const) {
        try { const value = this.predictStat(key,this.state.ans.value,stats); if (value.kind === "real") stats[key] = value.value; } catch { /* Other valid statistics remain usable. */ }
      }
    }
    return stats;
  }

  private predictStat(name:string,input:Decimal,stats?:StatsValues): Scalar {
    return predictStatistics(stats ?? computeStatistics(this.state.statsData,this.state.regType),this.state.regType,name,input);
  }

  private replayHistory(delta: number): void {
    if (!this.state.history.length) return;
    let index = this.state.replayIndex;
    index = delta < 0 ? index < 0 ? (this.state.justEvaluated ? 1 : 0) : index+1 : index-1;
    index = Math.max(0,Math.min(this.state.history.length-1,index));
    const entry = this.state.history[index];
    try {
      this.state.tokens = tokenize(entry.expression); this.state.cursor = this.state.tokens.length;
      this.state.cursorWithin = null; this.state.error = null;
      this.state.resultText = {main:entry.result,scientific:false};
      this.state.justEvaluated = false; this.state.replayIndex=index;
    } catch { /* Formula history is a website annotation, not an input stream. */ }
  }



  // -------------------------------------------------------------------------
  // Mode and menus
  // -------------------------------------------------------------------------

  setModel(model: ModelId): void {
    if (this.state.model === model) return;
    if (this.state.running) this.stopRun();
    this.state.model = model;
    this.state.mode = "COMP";
    this.resetEntryState();
    this.state.formulaRun = null; this.state.formulaMemory = {}; this.state.programEditor = null;
    this.state.programStatus = "idle"; this.state.statReview = null;
    this.state.result = real(0); this.state.ans = real(0);
    this.state.display.base = "DEC"; this.state.display.dms = false;
    this.state.display.complex = "a+bi";
    this.state.complexPart = "both";
    this.save(); this.emit();
  }

  private resetEntryState(): void {
    this.state.tokens = []; this.state.cursor = 0; this.state.cursorWithin = null;
    this.state.error = null; this.state.menu = null; this.state.resultText = null;
    this.state.justEvaluated = false; this.state.shift = false; this.state.alpha = false;
    this.state.hyp = false; this.state.pendingStore = false; this.state.pendingRecall = false;
    this.state.auxText = null; this.state.replayIndex = -1;
  }

  setMode(mode: CalculatorMode): void {
    if (this.state.mode === mode) {
      this.state.formulaRun = null;
      this.state.statReview = null; this.state.cursorWithin = null;
      this.state.tokens = [];
      this.state.cursor = 0;
      this.state.error = null;
      this.state.menu = null;
      this.state.programEditor = null;
      this.state.justEvaluated = false;
      this.state.resultText = null;
      if (mode === "PROG") {
        this.openProgMenu();
        return;
      }
      if (mode === "REG") {
        this.openRegressionMenu();
        return;
      }
      this.state.auxText =
        mode === "BASE" ? "BASE · ALPHA+x²/log/ln/x^ = DEC/HEX/BIN/OCT · SHIFT+log = LOGIC" : `${mode} MODE`;
      this.emit();
      return;
    }
    const previousMode = this.state.mode;
    if (this.state.running) this.stopRun();
    this.state.formulaRun = null; this.state.formulaMemory = {}; this.state.statReview = null;
    this.state.cursorWithin = null;
    if (previousMode === "CMPLX" && mode !== "CMPLX" && this.state.ans.kind === "complex") this.state.ans = real(this.state.ans.re);
    this.state.mode = mode;
    this.state.tokens = [];
    this.state.cursor = 0;
    this.state.error = null;
    this.state.menu = null;
    this.state.programEditor = null;
    this.state.justEvaluated = false;
    this.state.resultText = null;
    // SD and REG use different sample-data shapes. Do not carry SD x-values
    // into a REG fit (or paired REG data into SD) when changing mode.
    if ((mode === "SD" || mode === "REG" || previousMode === "SD" || previousMode === "REG") && previousMode !== mode && mode !== "PROG") {
      this.state.statsData = [];
    }
    if (mode === "BASE") this.state.display.base = "DEC";
    if (mode !== "BASE") this.state.display.base = "DEC";
    if (mode === "CMPLX") {
      this.state.display.complex = "a+bi";
      this.state.complexPart = "both";
    }
    if (mode === "PROG") {
      this.openProgMenu();
      return;
    }
    if (mode === "REG") {
      this.openRegressionMenu();
      return;
    }
    this.state.auxText =
      mode === "BASE" ? "BASE · ALPHA+x²/log/ln/x^ = DEC/HEX/BIN/OCT · SHIFT+log = LOGIC" : `${mode} MODE`;
    this.emit();
  }

  openMenu(menu: MenuState): void {
    if (!menu.pages) menu.pages = [{ items: menu.items }];
    if (menu.page === undefined) menu.page = 0;
    this.state.menu = menu;
    this.emit();
  }

  closeMenu(): void {
    this.state.menu = null;
    this.emit();
  }

  menuMove(delta: number): void {
    const menu = this.state.menu;
    if (!menu) return;
    if (menu.kind === "contrast") {
      this.state.contrast = Math.max(1, Math.min(9, this.state.contrast + delta));
      menu.index = this.state.contrast - 1;
      this.save();
      this.emit();
      return;
    }
    const items = menu.pages?.[menu.page ?? 0]?.items ?? menu.items;
    if (!items.length) return;
    const current = Math.max(0, items.indexOf(menu.items[menu.index]));
    const next = (current + delta + items.length) % items.length;
    menu.index = menu.items.indexOf(items[next]);
    this.emit();
  }

  menuPageMove(delta: number): void {
    const menu = this.state.menu;
    if (!menu?.pages || menu.pages.length < 2) return;
    const pages = menu.pages;
    menu.page = ((menu.page ?? 0) + delta + pages.length) % pages.length;
    const first = pages[menu.page].items[0];
    if (first) menu.index = Math.max(0, menu.items.indexOf(first));
    this.emit();
  }

  openProgramEditor(slot: ProgramSlot): void {
    this.state.programEditor = slot;
    this.state.programDraft = this.state.programSlots[slot].code;
    this.state.programDraftCursor = this.state.programDraft.length;
    this.state.programDraftMode = this.state.programSlots[slot].mode === "PROG" ? "COMP" : this.state.programSlots[slot].mode;
    this.state.menu = null;
    this.state.error = null;
    this.state.tokens = [];
    this.state.cursor = 0;
    this.state.resultText = null;
    this.emit();
  }

  closeProgramEditor(): void {
    this.state.programEditor = null;
    this.emit();
  }

  private openLogicMenu(): void {
    const items: MenuItem[] = [
      { label: "1:and", action: "logic:And" },
      { label: "2:or", action: "logic:Or" },
      { label: "3:xnor", action: "logic:Xnor" },
      { label: "1:xor", action: "logic:Xor" },
      { label: "2:Not", action: "logic:Not" },
      { label: "3:Neg", action: "logic:Neg" },
      { label: "1:d", action: "logic:d" },
      { label: "2:h", action: "logic:h" },
      { label: "3:b", action: "logic:b" },
      { label: "4:o", action: "logic:o" },
    ];
    this.openMenu({
      kind: "logic",
      title: "LOGIC",
      items,
      pages: [{ items: items.slice(0, 3) }, { items: items.slice(3, 6) }, { items: items.slice(6) }],
      index: 0,
    });
  }

  private openRegressionMenu(): void {
    const items: MenuItem[] = [
      { label: "1:Lin", action: "reg:LIN" },
      { label: "2:Log", action: "reg:LOG" },
      { label: "3:Exp", action: "reg:EXP" },
      { label: "4:Pwr", action: "reg:PWR" },
      { label: "1:Inv", action: "reg:INV" },
      { label: "2:Quad", action: "reg:QUAD" },
      { label: "3:AB-Exp", action: "reg:ABEXP" },
    ];
    this.openMenu({
      kind: "regtype",
      title: "REG",
      items,
      pages: [{ items: items.slice(0, 4) }, { items: items.slice(4) }],
      index: 0,
    });
  }

  private openModeMenu(): void {
    const items: MenuItem[] = [
      { label: "1:COMP", hint: "一般計算", action: "mode:COMP" },
      { label: "2:CMPLX", hint: "複數", action: "mode:CMPLX" },
      { label: "3:BASE", hint: "進制", action: "mode:BASE" },
      { label: "4:SD", hint: "標準差", action: "mode:SD" },
      { label: "5:REG", hint: "回歸", action: "mode:REG" },
      { label: "6:PROG", hint: "程式", action: "mode:PROG" },
    ];
    this.openMenu({
      kind: "mode",
      title: "MODE",
      items,
      pages: [{ items: items.slice(0, 3) }, { items: items.slice(3) }],
      index: 0,
    });
  }

  private openSetupMenu(): void {
    const items: MenuItem[] = [
      { label: "1:Deg", action: "setup:DEG" },
      { label: "2:Rad", action: "setup:RAD" },
      { label: "3:Gra", action: "setup:GRA" },
      { label: "1:Fix", action: "setup:fix" },
      { label: "2:Sci", action: "setup:sci" },
      { label: "3:Norm", action: "setup:norm" },
      { label: "1:ab/c", action: "setup:AB/C" },
      { label: "2:d/c", action: "setup:D/C" },
      { label: "1:a+bi", action: "setup:ABI" },
      { label: "2:r∠θ", action: "setup:RTH" },
      { label: "1:FreqOn", action: "setup:FREQON" },
      { label: "2:FreqOff", action: "setup:FREQOFF" },
      { label: "1:Contrast", action: "setup:contrast" },
    ];
    this.openMenu({
      kind: "setup",
      title: "SETUP",
      items,
      pages: [
        { items: items.slice(0, 3) },
        { items: items.slice(3, 6) },
        { items: items.slice(6, 8), photoLayout: { upper: [2, 7], lower: [2, 7] } },
        { items: items.slice(8, 10), photoLayout: { upper: [2, 7], lower: [2, 7] } },
        { items: items.slice(10, 12), photoLayout: { upper: [0, 9], lower: [2, 7] } },
        { items: items.slice(12), photoLayout: { upper: [1], lower: [2] } },
      ],
      index: 0,
    });
  }

  private openProgMenu(): void {
    this.openMenu({ kind: "prgm", title: "PRGM", items: [
      { label: "1:EDIT", action: "prog:choose:edit" },
      { label: "2:RUN", action: "prog:choose:run" },
      { label: "3:DEL", action: "prog:choose:delete" },
    ], index: 0 });
  }

  private openRunSlots(): void { this.openProgramSlots("run"); }

  private openProgramSlots(operation: string): void {
    const items = (["P1", "P2", "P3", "P4"] as ProgramSlot[]).map((slot, index) => ({
      label: `${index + 1}:${slot}`, hint: this.state.programSlots[slot].code ? this.state.programSlots[slot].mode : "---",
      action: `prog:${operation}:${slot}`,
    }));
    this.openMenu({ kind: "prog", title: operation.toUpperCase(), items, index: 0 });
  }

  private openProgramSlotMenu(slot: ProgramSlot): void {
    const p = this.state.programSlots[slot];
    const items: MenuItem[] = [];
    if (p.code) {
      items.push({ label: "1:Run", action: `prog:run:${slot}` });
      items.push({ label: "2:Edit", action: `prog:edit:${slot}` });
      items.push({ label: "3:Delete", action: `prog:delete:${slot}` });
    } else {
      items.push({ label: "1:New", action: `prog:edit:${slot}` });
    }
    items.push({ label: "0:Back", action: "prog:back" });
    this.openMenu({ kind: "progslot", title: slot, items, index: 0 });
  }

  private openConstantMenu(): void {
    const items = CONSTANTS.map((c) => ({
      label: `${((c.id - 1) % 4) + 1}:${c.symbol}`,
      hint: `${String(c.id).padStart(2, "0")} ${c.nameZh} = ${c.value} ${c.unit}`,
      action: `const:${c.id}`,
    }));
    const pages = Array.from({ length: Math.ceil(items.length / 4) }, (_, page) => ({
      items: items.slice(page * 4, page * 4 + 4),
    }));
    this.openMenu({ kind: "const", title: "CONST", items, pages, index: 0 });
  }

  private openConvMenu(): void {
    const items = CONVERSIONS.map((c) => ({
      label: `${((c.id - 1) % 4) + 1}:${c.label}`,
      hint: `${c.nameZh} (${c.formula})`,
      action: `conv:${c.id}`,
    }));
    const pages = Array.from({ length: Math.ceil(items.length / 4) }, (_, page) => ({
      items: items.slice(page * 4, page * 4 + 4),
    }));
    this.openMenu({ kind: "conv", title: "CONV", items, pages, index: 0 });
  }

  private openFormulaMenu(): void {
    const items = FORMULAS.map((f) => ({
      label: `${String(f.id).padStart(2, "0")}:${f.nameEn}`,
      hint: `${f.nameZh} · ${f.expression}`,
      action: `fmla:${f.id}`,
    }));
    this.state.formulaRun = null;
    this.openMenu({ kind: "fmlaNo", title: "Formula No.?", items, index: -1, buffer: "" });
    this.state.auxText = this.formulaPreviewText();
    this.emit();
  }

  private formulaPreviewText(): string {
    const menu = this.state.menu;
    if (!menu || menu.kind !== "fmlaNo") return "";
    if (menu.index < 0) return "輸入 01–23；▼ 從 01 開始瀏覽";
    const f = FORMULAS[Math.max(0, Math.min(FORMULAS.length - 1, menu.index))];
    return `${String(f.id).padStart(2, "0")} ${f.nameZh} · ${f.expression}`;
  }

  private formulaNumberMove(delta: number): void {
    const menu = this.state.menu;
    if (!menu || menu.kind !== "fmlaNo") return;
    menu.buffer = "";
    menu.index = menu.index < 0 ? delta > 0 ? 0 : FORMULAS.length - 1 : (menu.index + delta + FORMULAS.length) % FORMULAS.length;
    this.state.auxText = this.formulaPreviewText();
    this.save();
    this.emit();
  }

  private formulaNumberDigit(digit: string): void {
    const menu = this.state.menu;
    if (!menu || menu.kind !== "fmlaNo") return;
    const buffer = `${menu.buffer ?? ""}${digit}`.slice(0, 2);
    if (buffer.length >= 2) {
      const id = Number(buffer);
      const index = menu.items.findIndex((item) => item.action === `fmla:${id}`);
      if (index >= 0) {
        this.selectMenu(index);
        return;
      }
      menu.buffer = "";
      this.state.auxText = "只接受 01–23 · 再輸入";
      this.save();
      this.emit();
      return;
    }
    menu.buffer = buffer;
    const id = Number(buffer);
    if (id >= 1 && id <= FORMULAS.length) menu.index = id - 1;
    this.state.auxText = this.formulaPreviewText();
    this.save();
    this.emit();
  }

  private openStatSumMenu(): void {
    const items: MenuItem[] = [
      { label: "1:Σx²", action: "stat:sumX2" },
      { label: "2:Σx", action: "stat:sumX" },
      { label: "3:n", action: "stat:n" },
    ];
    if (this.state.mode === "REG") {
      items.push(
        { label: "1:Σy²", action: "stat:sumY2" },
        { label: "2:Σy", action: "stat:sumY" },
        { label: "3:Σxy", action: "stat:sumXY" },
        { label: "1:Σx²y", action: "stat:sumX2Y" },
        { label: "2:Σx³", action: "stat:sumX3" },
        { label: "3:Σx⁴", action: "stat:sumX4" }
      );
    }
    this.openMenu({
      kind: "statsum",
      title: "S-SUM",
      items,
      pages: this.state.mode === "REG"
        ? [{ items: items.slice(0, 3) }, { items: items.slice(3, 6) }, { items: items.slice(6, 9) }]
        : [{ items }],
      index: 0,
    });
  }

  private openStatVarMenu(): void {
    if (this.state.mode === "REG") {
      this.openMenu({ kind:"statvar",title:"S-VAR",items:[
        {label:"1:VAR",action:"statMenu:var"}, {label:"2:MINMAX",action:"statMenu:minmax"}, {label:"3:TYPE",action:"stat:type"},
      ],index:0}); return;
    }
    const items:MenuItem[] = [
      {label:"1:x̄",action:"stat:meanX"},{label:"2:xσn",action:"stat:sigmaX"},{label:"3:xσn−1",action:"stat:sx"},
      {label:"1:minX",action:"stat:minX"},{label:"2:maxX",action:"stat:maxX"},
    ];
    this.openMenu({kind:"statvar",title:"S-VAR",items,pages:[{items:items.slice(0,3)},{items:items.slice(3)}],index:0});
  }

  private openRegressionValues(minmax=false): void {
    const specs = minmax ? [["minX","maxX"],["minY","maxY"]] : [
      ["meanX","sigmaX","sx"],["meanY","sigmaY","sy"],
      this.state.regType === "QUAD" ? ["a","b","c"] : ["a","b","r"],
      this.state.regType === "QUAD" ? ["xHat","xHat2","yHat"] : ["xHat","yHat"],
    ];
    const pages=specs.map(keys=>({items:keys.map((key,i)=>({label:`${i+1}:${statLabel(key)}`,action:`stat:${key}`}))}));
    this.openMenu({kind:"statvarValues",title:minmax?"MINMAX":"VAR",items:pages.flatMap(p=>p.items),pages,index:0});
  }

  private openPcmdMenu(): void {
    const commands = ["?","Lbl","Goto","If","Then","Else","IfEnd","For","To","Step","Next","While","WhileEnd","Break","ClrMemory","ClrStat","Deg","Rad","Gra","Fix","Sci","Norm","FreqOn","FreqOff","Dec","Hex","Bin","Oct"];
    const pages = Array.from({length:Math.ceil(commands.length/3)},(_,page)=>({items:commands.slice(page*3,page*3+3).map((c,i)=>({label:`${i+1}:${c}`,action:`pcmd:${c}`}))}));
    this.openMenu({kind:"pcmd",title:"P-CMD",items:pages.flatMap(p=>p.items),pages,index:0});
  }

  selectMenu(index: number): void {
    const menu = this.state.menu;
    if (!menu) return;
    const item = menu.items[index];
    if (!item) return;
    const action = item.action;
    this.state.menu = null;

    if (action.startsWith("logic:")) {
      const op = action.slice(6);
      if (op === "And" || op === "Or" || op === "Xor" || op === "Xnor") {
        this.insertToken({ type: "op", text: op, id: op });
      } else if (op === "Not" || op === "Neg") {
        this.insertText(`${op}(`);
      } else if (op === "d" || op === "h" || op === "b" || op === "o") {
        this.insertBasePrefix(op);
      }
      this.save();
      this.emit();
      return;
    }
    if (action.startsWith("reg:")) {
      this.state.regType = action.slice(4) as RegressionType;
      this.state.mode = "REG";
      this.state.statReview = null;
      this.state.tokens = [];
      this.state.cursor = 0;
      this.state.resultText = null;
      this.state.auxText = `REG ${action.slice(4)}`;
      this.save();
      this.emit();
      return;
    }
    if (action.startsWith("mode:")) {
      this.setMode(action.slice(5) as CalculatorMode);
      return;
    }
    if (action.startsWith("setup:")) {
      const value = action.slice(6);
      if (value === "fix" || value === "sci") {
        this.openMenu({
          kind: "digits",
          title: value === "fix" ? "Fix" : "Sci",
          items: Array.from({ length: 10 }, (_, i) => ({
            label: `${i}`,
            action: `digits:${value}:${i}`,
          })),
          index: 0,
        });
        return;
      }
      if (value === "norm") {
        this.openMenu({
          kind: "norm",
          title: "Norm",
          items: [
            { label: "1:Norm 1", action: "setup:NORM1" },
            { label: "2:Norm 2", action: "setup:NORM2" },
          ],
          index: 0,
        });
        return;
      }
      if (value === "contrast") {
        this.openMenu({ kind: "contrast", title: "Contrast", items: [], index: 0 });
        return;
      }
      if (value === "NORM1" || value === "NORM2") this.state.display.display = value;
      else if (value === "DEG" || value === "RAD" || value === "GRA") this.state.display.angle = value;
      else if (value === "statON") {
        if (!this.state.statFreq) this.state.statsData = [];
        this.state.statFreq = true;
      }
      else if (value === "statOFF") {
        if (this.state.statFreq) this.state.statsData = [];
        this.state.statFreq = false;
      }
      else if (value === "AB/C") this.state.display.fraction = "ab/c";
      else if (value === "D/C") this.state.display.fraction = "d/c";
      else if (value === "ABI") this.state.display.complex = "a+bi";
      else if (value === "RTH") this.state.display.complex = "r∠θ";
      else if (value === "FREQON") {
        if (!this.state.statFreq) this.state.statsData = [];
        this.state.statFreq = true;
      }
      else if (value === "FREQOFF") {
        if (this.state.statFreq) this.state.statsData = [];
        this.state.statFreq = false;
      }
      this.save();
      this.emit();
      return;
    }
    if (action.startsWith("digits:")) {
      const [, kind, value] = action.split(":");
      this.state.display.display = kind === "fix" ? "FIX" : "SCI";
      this.state.display.digits = Number(value);
      this.save();
      this.emit();
      return;
    }
    if (action.startsWith("prog:choose:")) { this.openProgramSlots(action.slice(12)); return; }
    if (action.startsWith("prog:newmode:")) {
      const [, , slot, mode] = action.split(":");
      this.state.programSlots[slot as ProgramSlot].mode = mode as CalculatorMode;
      this.openProgramEditor(slot as ProgramSlot); return;
    }
    if (action.startsWith("prog:slot:")) {
      this.openProgramSlotMenu(action.slice(10) as ProgramSlot);
      return;
    }
    if (action === "prog:back") {
      this.openProgMenu();
      return;
    }
    if (action === "prog:none") return;
    if (action.startsWith("prog:run:")) {
      this.runProgram(action.slice(9) as ProgramSlot);
      return;
    }
    if (action.startsWith("prog:edit:")) {
      const slot = action.slice(10) as ProgramSlot;
      if (!this.state.programSlots[slot].code) {
        const modes: CalculatorMode[] = ["COMP", "CMPLX", "BASE", "SD", "REG"];
        this.openMenu({ kind: "newmode", title: "RUN MODE", items: modes.map((mode, i) => ({ label: `${i+1}:${mode}`, action: `prog:newmode:${slot}:${mode}` })), index: 0 });
      } else this.openProgramEditor(slot);
      return;
    }
    if (action.startsWith("prog:delete:")) {
      const slot = action.slice(12) as ProgramSlot;
      this.state.programSlots[slot] = { code: "", mode: "COMP" };
      this.save();
      this.emit();
      return;
    }
    if (action.startsWith("clr:")) {
      const what = action.slice(4);
      this.openMenu({ kind: "clrConfirm", title: `${what} clear?`, items: [{ label: "EXE:Yes AC:No", action: `clearConfirmed:${what}` }], index: 0 });
      return;
    }
    if (action.startsWith("clearConfirmed:")) {
      const what = action.slice(15);
      if (what === "memory") { Object.assign(this.state.variables, zeroVars()); this.state.formulaMemory = {}; this.state.formulaRun = null; this.state.ans = real(0); this.state.memory = real(0); }
      if (what === "stat") { this.state.statsData = []; this.state.statReview = null; }
      if (what === "setup") this.state.display = defaultDisplay();
      if (what === "all") {
        const model = this.state.model;
        this.state.running?.generator.return();
        this.state = this.initialState(model);
      }
      this.state.auxText = "Cleared"; this.save(); this.emit(); return;
    }

    if (action.startsWith("const:")) {
      const c = CONSTANTS.find((x) => x.id === Number(action.slice(6)));
      if (c) {
        this.insertToken({ type: "const", id: `const.${c.id}`, text: c.symbol, value: new Decimal(c.value) });
        this.state.auxText = `${c.symbol} ${c.unit}`;
        this.emit();
      }
      return;
    }
    if (action.startsWith("conv:")) {
      const conv = CONVERSIONS.find((x) => x.id === Number(action.slice(5)));
      if (conv) {
        try {
          let baseVal: Scalar = this.state.ans;
          if (this.state.tokens.length > 0 && !this.state.justEvaluated) {
            baseVal = evaluate(this.expressionAst(this.state.tokens), this.buildContext());
          }
          if (baseVal.kind !== "real") throw new CalcError("Math ERROR");
          const out = real(D(conv.convert(baseVal.value.toNumber())).toSignificantDigits(15));
          const formatted = formatScalar(out, this.state.display, this.state.model);
          this.state.result = out;
          this.state.ans = out;
          this.state.resultText = formatted;
          this.state.auxText = `${conv.label} (${conv.nameZh})`;
          this.state.justEvaluated = true;
          this.state.error = null;
          this.state.history.unshift({
            expression: `${formattedNumberText(formatReal(baseVal.value))} ${conv.label}`,
            result: formattedNumberText(formatted),
            mode: this.state.mode,
            at: Date.now(),
          });
          this.state.history = this.state.history.slice(0, 30);
          this.save();
          this.emit();
        } catch (err) {
          this.state.error = err instanceof CalcError ? err.code : "Math ERROR";
          this.emit();
        }
      }
      return;
    }
    if (action.startsWith("fmla:")) {
      if (this.state.model !== "fx-50FHII" || this.state.mode !== "COMP") { this.state.error = "Not available"; this.state.formulaRun = null; this.emit(); return; }
      const f = FORMULAS.find((x) => x.id === Number(action.slice(5)));
      if (f) {
        this.beginFormula(f);
      }
      return;
    }
    if (action.startsWith("statMenu:")) { this.openRegressionValues(action.endsWith("minmax")); return; }
    if (action.startsWith("stat:")) {
      const key = action.slice(5);
      if (key === "type") {
        this.openRegressionMenu();
        return;
      }
      this.state.statReview = null;
      this.insertToken({ type: "func", text: statLabel(key), id: `stat.${key}` });
      this.emit();
      return;
    }
    if (action.startsWith("pcmd:")) {
      if (this.state.programEditor) {
        const pos = this.state.programDraftCursor;
        const text = action.slice(5) + " ";
        this.state.programDraft = this.state.programDraft.slice(0,pos) + text + this.state.programDraft.slice(pos);
        this.state.programDraftCursor += text.length;
      }
      this.emit();
      return;
    }
    if (action.startsWith("drg:")) {
      const target = action.slice(4);
      this.insertToken({ type: "postfix", text: target === "RAD" ? "ʳ" : target === "GRA" ? "ᵍ" : "°", id: target === "RAD" ? "rad" : target === "GRA" ? "gra" : "deg" });
      this.save(); this.emit(); return;
    }
  }



  // -------------------------------------------------------------------------
  // Built-in formulas
  // -------------------------------------------------------------------------

  private beginFormula(formula: BuiltinFormula): void {
    const values = Object.fromEntries(formula.inputs.map(input => [input.key, this.state.formulaMemory[input.memoryKey ?? input.key] ?? 0]));
    this.state.formulaRun = { formula, values, index: 0 };
    this.state.tokens = []; this.state.cursor = 0; this.state.cursorWithin = null;
    this.state.resultText = null; this.state.justEvaluated = false; this.state.error = null;
    this.state.auxText = formula.expression;
    this.emit();
  }

  /** Website result navigation; not an unverified physical-key claim. */
  selectFormulaOutput(index: number): void {
    const run = this.state.formulaRun;
    const output = run?.outputs?.[index];
    if (!run?.completed || !output) return;
    const formatted = formatScalar(output.scalar, this.state.display, this.state.model);
    run.outputIndex = index;
    this.state.result = output.scalar; this.state.ans = output.scalar;
    this.state.resultText = formatted;
    this.state.auxText = `${output.label}=${output.value}`;
    this.state.justEvaluated = true; this.emit();
  }

  private advanceFormula(): void {
    const run = this.state.formulaRun;
    if (!run) return;
    if (this.state.model !== "fx-50FHII" || this.state.mode !== "COMP") { this.state.formulaRun = null; this.state.error = "Not available"; this.emit(); return; }
    if (run.completed) { this.beginFormula(run.formula); return; }
    try {
      const input = run.formula.inputs[run.index];
      const tokens = [...this.state.tokens];
      let depth = 0;
      for (const token of tokens) {
        if (token.type === "lparen" || (token.type === "func" && token.paren)) depth++;
        if (token.type === "rparen") depth--;
      }
      while (depth-- > 0) tokens.push({ type: "rparen", text: ")" });
      const value = tokens.length ? evaluate(this.expressionAst(tokens), this.buildContext()) : real(this.state.formulaMemory[input.memoryKey ?? input.key] ?? 0);
      if (value.kind !== "real" || !value.value.isFinite() || value.value.abs().gte("1e100")) throw new CalcError("Math ERROR");
      run.values[input.key] = value.value.toNumber();
      this.state.formulaMemory[input.memoryKey ?? input.key] = value.value.toNumber();
      const finalInput = run.index + 1 >= run.formula.inputs.length;
      if (finalInput) {
        const outputs = run.formula.compute(run.values);
        if (!outputs.length || outputs.some(output => (output.complex ? [output.complex.re, output.complex.im] : [output.value]).some(v => !Number.isFinite(v) || Math.abs(v) >= 1e100))) throw new CalcError("Math ERROR");
        run.outputs = outputs.map(output => {
          const scalar = output.complex ? complex(output.complex.re, output.complex.im) : real(output.value);
          return { label: output.label, scalar, value: formattedNumberText(formatScalar(scalar, this.state.display, this.state.model)) + (output.unit ? ` ${output.unit}` : "") };
        });
        run.completed = true;
        run.index++;
        this.state.tokens = []; this.state.cursor = 0; this.state.cursorWithin = null; this.state.error = null;
        this.selectFormulaOutput(0);
        this.state.history.unshift({ expression: `FMLA ${run.formula.id}: ${run.formula.nameZh}`, result: formattedNumberText(this.state.resultText!), mode: "COMP", at: Date.now() });
        this.state.history = this.state.history.slice(0, 30);
      } else {
        run.index++;
        this.state.tokens = []; this.state.cursor = 0; this.state.cursorWithin = null;
        this.state.resultText = null; this.state.justEvaluated = false; this.state.error = null;
      }
    } catch (error) {
      this.state.error = error instanceof CalcError ? error.code : "ERROR";
    }
    this.save(); this.emit();
  }

  // -------------------------------------------------------------------------
  // Programs
  // -------------------------------------------------------------------------

  private validateModelTokens(tokens:Token[],mode:CalculatorMode,model:ModelId=this.state.model): void {
    if (mode === "PROG") throw new CalcError("Syntax ERROR");
    for (const token of tokens) {
      if (token.type === "func" && token.id) assertNativeFunctionSupported(token.id, model, mode);
      if (model === "fx-3650PII") {
        if (token.type === "var" && /^[EF]$/.test(token.id ?? "")) throw new CalcError("Syntax ERROR", "fx-3650P II 沒有 E/F 變數");
        if (["Int","Intg","int","intg","Stop","Rtn","Isz","Dsz","Prog","Return","RanInt#","ranint","ClrAll"].includes(token.id ?? token.text)) throw new CalcError("Syntax ERROR", "此命令沒有 fx-3650P II 手冊支持");
      }
      if (["integral","derivative","diff","∫","d/dx"].includes(token.id ?? "") && (!MODELS[model].hasCalculus || mode !== "COMP")) throw new CalcError("Syntax ERROR");
    }
  }

  prepareProgram(code: string, mode: CalculatorMode, model: ModelId = this.state.model) {
    const tokens = tokenize(code, { program: true, model, mode });
    this.validateModelTokens(tokens, mode, model);
    const statements = parseProgramTokens(tokens, {
      model, mode, implicitMultiplication: model === "fx-3650PII" ? "high" : "same",
    });
    return { tokens, statements, bytes: estimateTokenBytes(tokens), prompts: countPrompts(statements) };
  }

  programBytesUsed(model: ModelId = this.state.model): number {
    let total = 0;
    for (const slot of ["P1", "P2", "P3", "P4"] as ProgramSlot[]) {
      const p = this.state.programSlots[slot];
      if (!p.code) continue;
      try {
        total += estimateTokenBytes(tokenize(p.code, { program: true, model, mode: p.mode }));
      } catch {
        total += p.code.length;
      }
    }
    return total;
  }

  programInfo(slot: ProgramSlot): { bytes: number; prompts: number; error?: string } {
    const p = this.state.programSlots[slot];
    if (!p.code) return { bytes: 0, prompts: 0 };
    try {
      const { bytes, prompts } = this.prepareProgram(p.code, p.mode);
      const total = this.programBytesUsed(), capacity = MODELS[this.state.model].programBytes;
      if (!this.state.unlimitedBytes && total > capacity) return { bytes, prompts, error: `超出容量估算（${total}/${capacity} B）` };
      return { bytes, prompts };
    } catch (error) {
      let bytes = p.code.length;
      try { bytes = estimateTokenBytes(tokenize(p.code, {program: true, mode: p.mode})); } catch { /* retain a conservative fallback */ }
      return { bytes, prompts: 0, error: error instanceof CalcError ? error.code : "Syntax ERROR" };
    }
  }

  saveProgram(slot: ProgramSlot, code: string, mode?: CalculatorMode, name?: string, forceMode = false): { ok: boolean; error?: string } {
    mode = mode ?? (this.state.programEditor === slot ? this.state.programDraftMode : this.state.programSlots[slot].mode) ?? "COMP";
    if (mode === "PROG") return { ok: false, error: "Invalid run mode" };
    if (!forceMode && this.state.programSlots[slot].code && mode !== this.state.programSlots[slot].mode) return { ok: false, error: "先刪除程式再選擇新執行模式" };
    let bytes = 0;
    try {
      bytes = this.prepareProgram(code, mode).bytes;
    } catch (error) {
      return { ok: false, error: error instanceof CalcError ? error.code : "Syntax ERROR" };
    }
    const other = this.programBytesUsed() - this.programInfo(slot).bytes;
    if (!this.state.unlimitedBytes && other + bytes > MODELS[this.state.model].programBytes) {
      return { ok: false, error: `超出容量估算（${other + bytes}/${MODELS[this.state.model].programBytes} B）` };
    }
    this.state.programSlots[slot] = { code, mode, name, updatedAt: Date.now() };
    this.save();
    this.emit();
    return { ok: true };
  }

  deleteProgram(slot: ProgramSlot): void {
    this.state.programSlots[slot] = { code: "", mode: "COMP" };
    this.save();
    this.emit();
  }

  runProgram(slot: ProgramSlot): void {
    if (this.state.running) this.stopRun();
    this.state.error = null; this.state.programStatus = "running";
    this.state.formulaRun = null; this.state.programEditor = null;
    const p = this.state.programSlots[slot];
    if (!p.code) {
      this.state.error = "No Program"; this.state.programStatus = "failed";
      this.emit();
      return;
    }
    try {
      const total = this.programBytesUsed(), capacity = MODELS[this.state.model].programBytes;
      if (!this.state.unlimitedBytes && total > capacity) throw new CalcError("Memory ERROR", `超出容量（${total}/${capacity} B），可開啟實驗解除限制`);
      const { statements } = this.prepareProgram(p.code, p.mode);
      const savedMode = this.state.mode;
      this.state.mode = p.mode;
      const ctx = this.buildContext();
      ctx.program = true;
      const generator = runProgram(statements, ctx);
      this.state.running = {
        generator,
        waiting: "tick",
        output: [],
        slot,
        savedMode,
        scheduled: false,
      };
      this.state.tokens = [];
      this.state.cursor = 0;
      this.state.resultText = { main: "Running…", scientific: false };
      this.state.auxText = `${slot}`;
      this.advanceRun();
    } catch (error) {
      this.state.error = error instanceof CalcError ? error.code : "Syntax ERROR";
      if (error instanceof CalcError && error.code === "Memory ERROR") this.state.auxText = error.message;
      this.state.programStatus = "failed";
      this.emit();
    }
  }

  private advanceRun(input?: Scalar): void {
    const run = this.state.running;
    if (!run) return;
    try {
      const step = run.generator.next(input as Scalar);
      if (step.done) {
        this.finishRun();
        return;
      }
      const event = step.value;
      switch (event.type) {
        case "print": {
          const formatted = formatScalar(event.value, this.state.display, this.state.model);
          run.waiting = "print";
          run.output.push({ label: "◢", value: event.value, text: formattedNumberText(formatted) });
          this.state.result = event.value;
          this.state.ans = event.value;
          this.state.resultText = formatted;
          this.state.auxText = "EXE ▶";
          this.emit();
          return;
        }
        case "prompt": {
          run.waiting = "prompt";
          run.promptTarget = event.target;
          this.state.tokens = [];
          this.state.cursor = 0;
          this.state.resultText = { main: event.message, scientific: false };
          this.state.auxText = "INPUT EXE";
          this.emit();
          return;
        }
        case "tick": {
          run.waiting = "tick";
          this.state.resultText = { main: `Running…`, scientific: false };
          this.state.auxText = `${event.steps} steps`;
          this.emit();
          if (!run.scheduled) {
            run.scheduled = true;
            setTimeout(() => {
              run.scheduled = false;
              if (this.state.running === run) this.advanceRun();
            }, 0);
          }
          return;
        }
        case "error": {
          this.state.error = event.message;
          this.finishRun("failed");
          return;
        }
        case "done": {
          if (event.value) {
            const formatted = formatScalar(event.value, this.state.display, this.state.model);
            this.state.result = event.value;
            this.state.resultText = formatted;
          }
          this.finishRun();
          return;
        }
      }
    } catch (error) {
      this.state.error = error instanceof CalcError ? error.code : "ERROR";
      this.finishRun("failed");
    }
  }

  private finishRun(status: "completed" | "failed" = "completed"): void {
    const run = this.state.running;
    if (!run) return;
    this.state.mode = run.savedMode;
    this.state.running = null;
    this.state.programStatus = status;
    this.state.auxText = status === "completed" ? `${run.slot} done` : `${run.slot} failed`;
    this.state.justEvaluated = true;
    this.emit();
  }

  resumeRun(): void {
    const run = this.state.running;
    if (!run) return;
    if (run.waiting === "prompt") {
      try {
        const value = evaluate(this.expressionAst(this.state.tokens), this.buildContext());
        this.state.tokens = [];
        this.state.cursor = 0;
        run.waiting = "tick";
        this.advanceRun(value);
      } catch (error) {
        this.state.error = error instanceof CalcError ? error.code : "ERROR";
        this.emit();
      }
      return;
    }
    run.waiting = "tick";
    this.advanceRun();
  }

  stopRun(): void {
    const run = this.state.running;
    if (!run) return;
    run.generator.return();
    this.state.mode = run.savedMode;
    this.state.running = null;
    this.state.programStatus = "aborted";
    this.state.auxText = "Stopped";
    this.emit();
  }

  // -------------------------------------------------------------------------
  // Display helpers
  // -------------------------------------------------------------------------

  expressionWindow(width = 16): { text: string; cursor: number } {
    const texts = this.state.tokens.map((t) => t.text);
    const full = texts.join("");
    let cursorOffset = 0;
    for (let i = 0; i < this.state.cursor; i++) cursorOffset += texts[i].length;
    if(this.state.cursorWithin!==null) cursorOffset+=this.state.cursorWithin;
    let start = 0;
    if (full.length > width) {
      start = Math.max(0, Math.min(cursorOffset - Math.floor(width / 2), full.length - width));
    }
    return { text: full.slice(start, start + width), cursor: Math.min(width, Math.max(0, cursorOffset - start)) };
  }

  menuPage(): MenuItem[] {
    const menu = this.state.menu;
    if (!menu) return [];
    return menu.items;
  }

  getIndicators(): Record<string, boolean | string> {
    return {
      shift: this.state.shift,
      alpha: this.state.alpha,
      hyp: this.state.hyp,
      memory: this.state.memory.kind === "real" ? !this.state.memory.value.isZero() : true,
      sto: this.state.pendingStore,
      rcl: this.state.pendingRecall,
      angle: this.state.display.angle,
      display: this.state.display.display,
      base: this.state.mode === "BASE" ? this.state.display.base : "",
      reg: this.state.mode === "REG" ? this.state.regType : "",
      complexResult: this.state.result?.kind === "complex",
      slot: this.state.running?.slot ?? "",
      prog: this.state.mode === "PROG" ? "P" : "",
    };
  }

  clearHistory(): void {
    this.state.history = [];
    this.save();
    this.emit();
  }

  consumeNavigation(): string | null {
    const nav = this.state.navigation;
    this.state.navigation = null;
    return nav;
  }
}

function statLabel(key: string): string {
  const labels: Record<string, string> = {
    n: "n",
    sumX: "Σx",
    sumX2: "Σx²",
    sumY: "Σy",
    sumY2: "Σy²",
    sumXY: "Σxy",
    sumX2Y: "Σx²y",
    sumX3: "Σx³",
    sumX4: "Σx⁴",
    meanX: "x̄",
    meanY: "ȳ",
    sx: "sx",
    sy: "sy",
    sigmaX: "σx",
    sigmaY: "σy",
    minX: "minX",
    maxX: "maxX",
    minY: "minY",
    maxY: "maxY",
    a: "a",
    b: "b",
    c: "c",
    r: "r",
    xHat: "x̂",
    xHat2: "x̂₂",
    yHat: "ŷ",
  };
  return labels[key] ?? key;
}
