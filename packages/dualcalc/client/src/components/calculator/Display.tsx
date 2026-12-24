import type { Calculator, MenuState } from "@/engine/calculator";
import { cn } from "@/lib/utils";
import { LcdCanvas, type LcdView } from "./LcdCanvas";
import { lcdTextCells, lcdTextWindow } from "./lcd-font";
import { D, formatReal } from "@/engine/numeric";

function menuGrid(menu: MenuState) {
  const pages = menu.pages ?? [{ items: menu.items }];
  const page = pages[menu.page ?? 0];
  const items = page?.items ?? menu.items;
  if (items.length > 4) {
    const item = menu.items[menu.index] ?? items[0];
    return { line1: item?.label ?? menu.title, cells: [item?.shortcut ?? String(menu.index + 1)] };
  }
  if (page?.title) return { line1: page.title.slice(0, 16), cells: [] };
  const slots = page?.photoLayout ? items.length : Math.max(1, ...pages.map((p) => p.items.length));
  const row1 = Array<string>(16).fill(" ");
  const row2 = Array<string>(10).fill(" ");
  items.forEach((item, i) => {
    const label = [...item.label.replace(/^\d+:/, "")];
    const width = page?.photoLayout
      ? (page.photoLayout.upper[i + 1] ?? 16) - page.photoLayout.upper[i]
      : Math.floor(16 / slots);
    const text = label.slice(0, width);
    const rawStart = page?.photoLayout ? page.photoLayout.upper[i] : Math.round((i * 16) / slots);
    const start = Math.max(0, Math.min(rawStart, 16 - text.length));
    text.forEach((ch, c) => {
      row1[start + c] = ch;
    });
    const cell = page?.photoLayout
      ? page.photoLayout.lower[i]
      : slots === 1
        ? 0
        : slots === 2
          ? [2, 7][i]
          : slots === 3
            ? [1, 4, 7][i]
            : [0, 3, 6, 9][i];
    const number = item.label.match(/^(\d+):/)?.[1] ?? String(i + 1);
    row2[Math.max(0, Math.min(9, cell))] = number;
  });
  return { line1: row1.join("").trimEnd(), cells: row2 };
}

export function buildLcdView(calc: Calculator): LcdView {
  const s = calc.state;
  const ind = calc.getIndicators();
  const menu = s.menu;
  const formula = s.formulaRun;
  const running = s.running;
  const off = !s.powered;

  const fullExprText = s.programEditor
    ? s.programDraft
    : s.tokens.map((t) => t.text).join("");
  const totalCells = lcdTextCells(fullExprText).length;
  const win = off
    ? { text: "", cursor: 0 }
    : s.programEditor
      ? lcdTextWindow(s.programDraft, s.programDraftCursor, 16)
      : calc.expressionWindow(16);

  const hasLeft = !off && !menu && totalCells > 16 && !fullExprText.startsWith(win.text);
  const hasRight = !off && !menu && totalCells > 16 && !fullExprText.endsWith(win.text);

  const indicators: string[] = [];
  if (ind.shift) indicators.push("S");
  if (ind.alpha) indicators.push("A");
  if (ind.hyp) indicators.push("hyp");
  if (ind.memory) indicators.push("M");
  if (ind.sto) indicators.push("STO");
  if (ind.rcl) indicators.push("RCL");
  if (ind.display === "FIX") indicators.push("FIX");
  if (ind.display === "SCI") indicators.push("SCI");
  indicators.push(String(ind.angle));
  if (s.mode !== "COMP") indicators.push(s.mode);
  if (s.mode === "CMPLX") {
    if (ind.complexResult) indicators.push("R⇔I");
    if (s.display.complex === "r∠θ") indicators.push("r∠θ");
  }
  if (ind.base) indicators.push(String(ind.base));
  if (ind.reg) indicators.push(String(ind.reg));
  if (ind.slot || s.programEditor) indicators.push(String(ind.slot || s.programEditor));
  if (running?.waiting === "print") indicators.push("Disp");

  let line1 = win.text;
  let line2 = "0";
  let line2Mode: LcdView["line2Mode"] = "segments";
  let line2Text: string | undefined;
  let line2Cells: string[] | undefined;
  let line2Align: "left" | "right" = "right";
  let cursor = s.resultText && s.justEvaluated ? -1 : win.cursor;
  let left: string | undefined;
  let exp: string | undefined;
  let baseLabel: string | undefined;

  if (off) {
    line1 = "";
    line2 = "";
    line2Mode = "text";
    line2Text = "";
    cursor = -1;
  } else if (s.error) {
    line2Mode = "text";
    line2Text = s.error;
    line2Align = "left";
    cursor = -1;
  } else if (menu) {
    if (menu.kind === "fmlaNo") {
      line1 = "Formula No.?";
      line2Mode = "text";
      line2Text = menu.buffer || menu.items[menu.index]?.label.slice(0, 2) || "--";
      line2Align = "right";
      cursor = -1;
    } else if (menu.kind === "contrast") {
      line1 = "Contrast";
      line2Mode = "text";
      line2Text = "";
      line2Cells = Array.from({ length: 10 }, (_, i) => (i === 0 ? String(s.contrast) : " "));
    } else if (menu.kind === "digits") {
      line1 = `${menu.title} 0~9?`;
      line2Mode = "text";
      line2Text = "";
    } else {
      const grid = menuGrid(menu);
      line1 = grid.line1;
      line2Mode = "text";
      line2Text = "";
      line2Cells = grid.cells;
    }
    cursor = -1;
  } else if (s.programEditor) {
    line2Mode = "text";
    line2Text = `${s.programEditor} EDIT`;
    line2Align = "left";
    cursor = win.cursor;
  } else if (formula?.lookOffset !== undefined) {
    line1 = `${String(formula.formula.id).padStart(2, "0")}:${formula.formula.expression}`.slice(
      formula.lookOffset,
      formula.lookOffset + 16
    );
    line2Mode = "text";
    line2Text = "";
    cursor = -1;
  } else if (formula && formula.index < formula.formula.inputs.length) {
    const input = formula.formula.inputs[formula.index];
    const prompt = input?.label ?? "";
    line1 = `FMLA ${String(formula.formula.id).padStart(2, "0")} ${prompt}?`;
    const stored = s.formulaMemory[input.memoryKey ?? input.key] ?? 0;
    const defaultText = formatReal(D(stored), s.display);
    line2 = win.text || defaultText.main;
    exp = !win.text && defaultText.scientific ? defaultText.exponent : undefined;
    if (!/^[−\-0-9.,]+$/.test(line2)) {
      line2Mode = "text";
      line2Text = line2;
    }
    cursor = -1;
  } else if (running?.waiting === "prompt") {
    line1 = `${running.slot} ${running.promptTarget ?? ""}?`;
    line2 = win.text || "0";
    if (!/^[−\-0-9.,]+$/.test(line2)) {
      line2Mode = "text";
      line2Text = line2;
    }
    cursor = -1;
  } else if (running && running.waiting !== "print") {
    line1 = `${running.slot} RUN`;
    line2Mode = "text";
    line2Text = "RUN...";
    line2Align = "left";
    cursor = -1;
  } else if (s.resultText) {
    if (formula?.completed) {
      line1 = `FMLA ${String(formula.formula.id).padStart(2, "0")} ${formula.outputs?.[formula.outputIndex ?? 0]?.label ?? ""}`;
    }
    if (running?.waiting === "print") line1 = `${running.slot} Disp ◢`;
    const value = s.resultText;
    line2 = value.main;
    exp = value.scientific ? value.exponent : undefined;
    baseLabel = value.suffix;
    if (!/^[−\-+0-9A-F.,⌐┘°′″i∠π]+$/.test(value.main)) {
      line2Mode = "text";
      line2Text = value.main;
    }
    if (running) cursor = -1;
  } else if (running?.waiting === "print") {
    line1 = `${running.slot} Disp ◢`;
    line2Mode = "text";
    line2Text = running.output.at(-1)?.text ?? "";
    cursor = -1;
  }

  return {
    line1,
    cursor,
    hasLeft,
    hasRight,
    line2,
    line2Mode,
    line2Text,
    line2Cells,
    line2Align,
    left,
    exp,
    baseLabel,
    indicators: off ? [] : indicators,
    overwrite: s.overwrite,
    aux: s.auxText ?? undefined,
  };
}

export function CalculatorScreen({ calc }: { calc: Calculator }) {
  return (
    <div className="casio-lcd-glass">
      <LcdCanvas view={buildLcdView(calc)} contrast={calc.state.contrast} powered={calc.state.powered} />
    </div>
  );
}

export function CalculatorQuickOverlay({ calc, lang = "zh" }: { calc: Calculator; lang?: "zh" | "en" }) {
  const s = calc.state;
  const menu = s.menu;
  const running = s.running;
  const formula = s.formulaRun;

  if (!menu && !formula && !running) return null;

  return (
    <div className="mt-2 space-y-1.5">
      {formula && (
        <div className="rounded-lg border border-casio/30 bg-card px-2.5 py-2 text-[11px] text-ink shadow-xs">
          <div className="flex items-center justify-between gap-2">
            <span className="font-semibold text-casio-deep">
              FMLA {String(formula.formula.id).padStart(2, "0")} · {lang === "zh" ? formula.formula.nameZh : formula.formula.nameEn}
            </span>
            <button
              type="button"
              onClick={() => calc.clearEntry()}
              className="rounded border border-line px-1.5 py-0.5 font-mono text-[9.5px] text-ink-soft hover:text-ink"
            >
              AC
            </button>
          </div>
          {formula.completed ? (
            <div className="mt-1.5 flex flex-wrap gap-1.5">
              {formula.outputs?.map((output, index) => (
                <button
                  key={index}
                  type="button"
                  onClick={() => calc.selectFormulaOutput(index)}
                  className={cn(
                    "rounded-md border px-2 py-1 font-mono text-[11px] transition-colors",
                    formula.outputIndex === index
                      ? "border-casio bg-casio text-white"
                      : "border-line bg-paper text-ink hover:border-casio"
                  )}
                >
                  {output.label} = {output.value}
                </button>
              ))}
            </div>
          ) : (
            <p className="mt-1 text-[10px] text-ink-soft">
              {lang === "zh"
                ? `請輸入 ${formula.formula.inputs[formula.index]?.label ?? ""} 並按 EXE（空白直接按 EXE 沿用前值）`
                : `Enter ${formula.formula.inputs[formula.index]?.label ?? ""} then EXE`}
            </p>
          )}
        </div>
      )}

      {menu && (
        <div className="rounded-lg border border-line bg-card p-1.5 shadow-xs">
          <div className="flex items-center justify-between px-1.5 pb-1">
            <span className="font-mono text-[9.5px] font-semibold tracking-wider text-ink-soft">
              {menu.title}
              {menu.pages && menu.pages.length > 1 ? ` · ${(menu.page ?? 0) + 1}/${menu.pages.length}` : ""}
            </span>
            <div className="flex items-center gap-1">
              {menu.pages && menu.pages.length > 1 && (
                <>
                  <button
                    type="button"
                    onClick={() => calc.menuPageMove(-1)}
                    className="rounded border border-line bg-paper px-1.5 py-0.5 font-mono text-[9.5px] text-ink-soft hover:text-ink"
                  >
                    ◀
                  </button>
                  <button
                    type="button"
                    onClick={() => calc.menuPageMove(1)}
                    className="rounded border border-line bg-paper px-1.5 py-0.5 font-mono text-[9.5px] text-ink-soft hover:text-ink"
                  >
                    ▶
                  </button>
                </>
              )}
              <button
                type="button"
                onClick={() => calc.closeMenu()}
                className="rounded border border-line bg-paper px-1.5 py-0.5 font-mono text-[9.5px] text-ink-soft hover:text-ink"
              >
                ✕
              </button>
            </div>
          </div>
          <div className="grid max-h-32 grid-cols-2 gap-1 overflow-y-auto scroll-thin">
            {(menu.pages?.[menu.page ?? 0]?.items ?? menu.items).map((item, i, pageItems) => {
              const flatIndex = menu.items.indexOf(pageItems[i]);
              const number = item.label.match(/^(\d+):/)?.[1] ?? String(i + 1);
              return (
                <button
                  key={`${item.action}-${i}`}
                  type="button"
                  onClick={() => calc.selectMenu(flatIndex)}
                  className={cn(
                    "flex items-center gap-1.5 rounded-md border px-2 py-1 text-left text-[10.5px] transition-colors",
                    flatIndex === menu.index
                      ? "border-ink bg-ink text-paper"
                      : "border-line bg-paper text-ink hover:border-casio/50"
                  )}
                >
                  <span className="font-mono text-[9px] opacity-65">{number}</span>
                  <span className="min-w-0 flex-1 truncate font-medium">{item.label.replace(/^\d+:/, "")}</span>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {running && (
        <div className="rounded-lg border border-casio/40 bg-casio/5 px-2.5 py-1.5 text-[10.5px]">
          <div className="flex items-center justify-between">
            <span className="font-mono font-semibold text-casio-deep">
              {running.slot} · {running.waiting === "prompt" ? `${running.promptTarget ?? ""}? ${lang === "zh" ? "請輸入數值後按 EXE" : "Enter value & EXE"}` : `Disp ◢ (${lang === "zh" ? "按 EXE 繼續" : "EXE to continue"})`}
            </span>
            <button
              type="button"
              onClick={() => calc.stopRun()}
              className="rounded bg-red-600 px-1.5 py-0.5 font-mono text-[9px] text-white hover:bg-red-700"
            >
              STOP
            </button>
          </div>
          {running.output.length > 0 && (
            <div className="mt-1 flex flex-wrap gap-1">
              {running.output.map((o, idx) => (
                <span key={idx} className="rounded border border-casio/25 bg-card px-1.5 py-0.5 font-mono text-[10px] text-ink">
                  #{idx + 1}: <strong>{o.text}</strong>
                </span>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
