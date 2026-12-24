import { useMemo, useState } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  Download,
  Play,
  Save,
  Search,
  Square,
  Terminal,
  Trash2,
  Unlock,
} from "lucide-react";
import { toast } from "sonner";
import { useCalculator } from "@/contexts/CalculatorContext";
import { CodeEditor } from "@/components/studio/CodeEditor";
import { PROGRAMS } from "@shared/programs";
import { CalcError, MODELS, type CalculatorMode, type ProgramSlot } from "@/engine/types";
import { downloadTextFile } from "@/lib/pdf";
import { cn } from "@/lib/utils";

const SLOTS: ProgramSlot[] = ["P1", "P2", "P3", "P4"];
const RUN_MODES: Exclude<CalculatorMode, "PROG">[] = ["COMP", "CMPLX", "SD", "REG", "BASE"];

const SYMBOL_PALETTE: { label: string; insert: string; hint: string; group: string }[] = [
  { label: "?", insert: "?→", hint: "輸入提示 ?→變數 (P-CMD)", group: "核心" },
  { label: "→", insert: "→", hint: "儲存賦值 SHIFT RCL", group: "核心" },
  { label: ":", insert: ":", hint: "語句分隔 EXE", group: "核心" },
  { label: "◢", insert: "◢", hint: "顯示並暫停 Prog", group: "核心" },
  { label: "⇒", insert: "⇒", hint: "條件跳轉 (P-CMD)", group: "核心" },
  { label: "┘", insert: "┘", hint: "分數鍵 a b/c", group: "核心" },
  { label: "Lbl", insert: "Lbl 1\n", hint: "標籤 Lbl 0–9", group: "流程" },
  { label: "Goto", insert: "Goto 1", hint: "跳轉至標籤", group: "流程" },
  { label: "If…Then", insert: "If :Then \nElse \nIfEnd", hint: "條件分支結構", group: "流程" },
  { label: "For…Next", insert: "For 1→M To 10\n\nNext", hint: "計數迴圈", group: "流程" },
  { label: "While", insert: "While \n\nWhileEnd", hint: "條件迴圈", group: "流程" },
  { label: "Break", insert: "Break", hint: "跳出迴圈", group: "流程" },
  { label: "Pol(", insert: "Pol(", hint: "直角→極坐標 (寫入 X,Y)", group: "數學" },
  { label: "Rec(", insert: "Rec(", hint: "極坐標→直角 (寫入 X,Y)", group: "數學" },
  { label: "√(", insert: "√(", hint: "平方根", group: "數學" },
  { label: "²", insert: "²", hint: "平方", group: "數學" },
  { label: "³", insert: "³", hint: "立方", group: "數學" },
  { label: "Abs(", insert: "Abs(", hint: "絕對值 / 複數模", group: "數學" },
  { label: "nCr", insert: "nCr(", hint: "組合 nCr(n,r)", group: "數學" },
  { label: "nPr", insert: "nPr(", hint: "排列 nPr(n,r)", group: "數學" },
  { label: "i", insert: "i", hint: "虛數單位 (CMPLX)", group: "複數" },
  { label: "Arg(", insert: "Arg(", hint: "複數輻角 (CMPLX)", group: "複數" },
  { label: "Conjg(", insert: "Conjg(", hint: "共軛複數 (CMPLX)", group: "複數" },
  { label: "ReP(", insert: "ReP(", hint: "實部", group: "複數" },
  { label: "ImP(", insert: "ImP(", hint: "虛部", group: "複數" },
  { label: "≠", insert: "≠", hint: "不等於", group: "比較" },
  { label: "≤", insert: "≤", hint: "小於等於", group: "比較" },
  { label: "≥", insert: "≥", hint: "大於等於", group: "比較" },
  { label: "Rnd(", insert: "Rnd(", hint: "按顯示位數四捨五入", group: "設定" },
  { label: "Fix 0", insert: "Fix 0:", hint: "固定 0 位小數", group: "設定" },
  { label: "Norm 1", insert: "Norm 1:", hint: "還原標準顯示", group: "設定" },
  { label: "Deg", insert: "Deg:", hint: "角度制", group: "設定" },
  { label: "Rad", insert: "Rad:", hint: "弧度制", group: "設定" },
  { label: "ClrMemory", insert: "ClrMemory:", hint: "清空變數", group: "設定" },
];

export function ProgStudioTab({
  slot,
  onSelectSlot,
  code,
  onChangeCode,
  name,
  onChangeName,
  runMode,
  onChangeRunMode,
  lang = "zh",
}: {
  slot: ProgramSlot;
  onSelectSlot: (s: ProgramSlot) => void;
  code: string;
  onChangeCode: (c: string) => void;
  name: string;
  onChangeName: (n: string) => void;
  runMode: Exclude<CalculatorMode, "PROG">;
  onChangeRunMode: (m: Exclude<CalculatorMode, "PROG">) => void;
  lang?: "zh" | "en";
}) {
  const calc = useCalculator();
  const [symbolQuery, setSymbolQuery] = useState("");
  const [promptInput, setPromptInput] = useState("");

  const model = MODELS[calc.state.model];
  const running = calc.state.running;

  const analysis = useMemo(() => {
    if (!code.trim()) return { bytes: 0, prompts: 0, error: null as string | null };
    try {
      const { bytes, prompts } = calc.prepareProgram(code, runMode);
      return { bytes, prompts, error: null as string | null };
    } catch (error) {
      return {
        bytes: code.length,
        prompts: 0,
        error: error instanceof CalcError ? error.message || error.code : "Syntax ERROR",
      };
    }
  }, [code, runMode, calc, calc.state.model]);

  const savedBytes = calc.programInfo(slot).bytes;
  const otherBytes = calc.programBytesUsed() - savedBytes;
  const totalProjected = otherBytes + analysis.bytes;
  const pct = Math.min(100, Math.round((totalProjected / model.programBytes) * 100));
  const over = !calc.state.unlimitedBytes && totalProjected > model.programBytes;

  const filteredSymbols = useMemo(() => {
    const q = symbolQuery.trim().toLowerCase();
    if (!q) return SYMBOL_PALETTE;
    return SYMBOL_PALETTE.filter(
      (s) =>
        s.label.toLowerCase().includes(q) ||
        s.hint.toLowerCase().includes(q) ||
        s.group.toLowerCase().includes(q)
    );
  }, [symbolQuery]);

  const handleSave = (andRun: boolean) => {
    if (!code.trim()) {
      toast.error("程式碼不能為空");
      return;
    }
    const res = calc.saveProgram(slot, code, runMode, name || undefined, true);
    if (!res.ok) {
      toast.error("未能儲存", { description: res.error });
      return;
    }
    if (andRun) {
      setPromptInput("");
      calc.runProgram(slot);
      toast.success(`${slot} 已儲存並啟動執行！`);
    } else {
      toast.success(`${slot} 已儲存 (${analysis.bytes} B · ${runMode})`);
    }
  };

  const handleDeleteSlot = () => {
    calc.deleteProgram(slot);
    onChangeCode("");
    onChangeName("");
    toast.info(`已清空 ${slot}`);
  };

  const submitPrompt = () => {
    if (!running) return;
    if (running.waiting === "prompt") {
      calc.setExpression(promptInput.trim() || "0");
      calc.press("exe");
      if (!calc.state.error) setPromptInput("");
    } else if (running.waiting === "print") {
      calc.press("exe");
    }
  };

  return (
    <div className="space-y-3">
      {/* P1–P4 Slot Switcher + Byte Meter */}
      <div className="rounded-xl border border-line bg-card p-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-1">
            {SLOTS.map((s) => {
              const info = calc.programInfo(s);
              const stored = calc.state.programSlots[s];
              return (
                <button
                  key={s}
                  type="button"
                  onClick={() => onSelectSlot(s)}
                  className={cn(
                    "flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 font-mono text-[10.5px] font-bold transition-colors",
                    slot === s
                      ? "border-ink bg-ink text-paper"
                      : "border-line bg-paper text-ink-soft hover:text-ink"
                  )}
                >
                  <span>{s}</span>
                  <span className="text-[9px] font-normal opacity-75">
                    {stored.code ? `${info.bytes}B` : "空"}
                  </span>
                </button>
              );
            })}
          </div>

          <label className="flex cursor-pointer items-center gap-1.5 rounded-lg border border-amber-300/70 bg-amber-50 px-2 py-1 text-[10px] font-medium text-amber-900">
            <input
              type="checkbox"
              checked={calc.state.unlimitedBytes}
              onChange={(e) => calc.setUnlimitedBytes(e.target.checked)}
              className="accent-casio"
            />
            <Unlock className="size-3" />
            {lang === "zh" ? `解除 ${model.programBytes} B 限制` : `Unlock ${model.programBytes}B`}
          </label>
        </div>

        {/* Live Byte Bar */}
        <div className="mt-2.5">
          <div className="flex items-center justify-between font-mono text-[10px]">
            <span className="text-ink-soft">
              {model.shortName} {lang === "zh" ? "四槽總容量" : "4-Slot Total"}：{totalProjected} / {model.programBytes} B
              {calc.state.unlimitedBytes && <span className="ml-1.5 text-amber-700">(實驗無上限)</span>}
            </span>
            <span className={cn("font-semibold", analysis.error ? "text-red-600" : over ? "text-red-600" : "text-emerald-700")}>
              {analysis.error ? (
                <span className="inline-flex items-center gap-1">
                  <AlertTriangle className="size-3" /> {analysis.error}
                </span>
              ) : (
                <span className="inline-flex items-center gap-1">
                  <CheckCircle2 className="size-3" /> {analysis.bytes} B · {analysis.prompts} 個輸入 ?
                </span>
              )}
            </span>
          </div>
          <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-paper-deep">
            <div
              className={cn(
                "h-full rounded-full transition-all",
                over ? "bg-red-600" : pct > 80 ? "bg-amber-500" : "bg-casio"
              )}
              style={{ width: `${pct}%` }}
            />
          </div>
        </div>
      </div>

      {/* Live Interactive Runner Console (if running) */}
      {running && (
        <div className="rounded-xl border-2 border-casio bg-casio/5 p-3">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 font-mono text-[11px] font-bold text-casio-deep">
              <Terminal className="size-3.5" />
              {running.slot} {lang === "zh" ? "正在執行" : "RUNNING"} ·{" "}
              {running.waiting === "prompt"
                ? `${running.promptTarget ?? ""}? 等待輸入`
                : "Disp ◢ 暫停顯示"}
            </div>
            <button
              type="button"
              onClick={() => calc.stopRun()}
              className="flex items-center gap-1 rounded-md bg-red-600 px-2 py-1 font-mono text-[10px] font-bold text-white hover:bg-red-700"
            >
              <Square className="size-2.5" /> STOP
            </button>
          </div>

          <div className="mt-2 flex items-center gap-2">
            {running.waiting === "prompt" ? (
              <>
                <span className="font-mono text-[12px] font-bold text-ink">
                  {running.promptTarget ?? ""}?
                </span>
                <input
                  type="text"
                  value={promptInput}
                  onChange={(e) => setPromptInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") submitPrompt();
                  }}
                  placeholder="輸入數值或算式，按 Enter / EXE"
                  className="flex-1 rounded-lg border border-casio/50 bg-card px-2.5 py-1.5 font-mono text-[12px] text-ink outline-none focus:border-casio"
                />
                <button
                  type="button"
                  onClick={submitPrompt}
                  className="rounded-lg bg-casio px-3 py-1.5 font-mono text-[11px] font-bold text-white hover:opacity-90"
                >
                  EXE
                </button>
              </>
            ) : (
              <button
                type="button"
                onClick={submitPrompt}
                className="flex items-center gap-1.5 rounded-lg bg-casio px-3.5 py-1.5 font-mono text-[11px] font-bold text-white hover:opacity-90"
              >
                <Play className="size-3" /> 按 EXE 繼續下一個輸出
              </button>
            )}
          </div>

          {running.output.length > 0 && (
            <div className="mt-2 flex flex-wrap gap-1.5">
              {running.output.map((o, i) => (
                <div
                  key={i}
                  className="rounded-md border border-casio/25 bg-card px-2 py-1 font-mono text-[11px]"
                >
                  <span className="mr-1 text-[9.5px] text-ink-soft">#{i + 1}</span>
                  <strong className="text-ink">{o.text}</strong>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Editor Toolbar + Name + Mode + Quick Template */}
      <div className="rounded-xl border border-line bg-card p-3 space-y-2.5">
        <div className="flex flex-wrap items-center gap-2">
          <input
            type="text"
            value={name}
            onChange={(e) => onChangeName(e.target.value)}
            placeholder={lang === "zh" ? `${slot} 程式名稱（例如：二次方程）` : `${slot} program title`}
            className="min-w-[140px] flex-1 rounded-lg border border-line bg-paper px-2.5 py-1.5 text-[11.5px] font-medium text-ink outline-none focus:border-casio"
          />
          <select
            value={runMode}
            onChange={(e) => onChangeRunMode(e.target.value as Exclude<CalculatorMode, "PROG">)}
            aria-label="執行模式"
            className="rounded-lg border border-line bg-paper px-2 py-1.5 font-mono text-[10.5px] font-bold text-ink"
          >
            {RUN_MODES.map((m) => (
              <option key={m} value={m}>
                {m}
              </option>
            ))}
          </select>
          <select
            defaultValue=""
            onChange={(e) => {
              const found = PROGRAMS.find((p) => p.id === e.target.value);
              if (found) {
                onChangeCode(found.code);
                onChangeName(found.nameZh);
                onChangeRunMode(found.runMode);
              }
              e.currentTarget.value = "";
            }}
            aria-label="從程式庫範本匯入"
            className="max-w-[165px] rounded-lg border border-line bg-paper px-2 py-1.5 text-[10.5px] text-ink-soft"
          >
            <option value="" disabled>
              {lang === "zh" ? "套用程式庫範本…" : "Load template..."}
            </option>
            {PROGRAMS.map((p) => (
              <option key={p.id} value={p.id}>
                {p.nameZh}
              </option>
            ))}
          </select>
        </div>

        <CodeEditor value={code} onChange={onChangeCode} height={195} />

        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => handleSave(true)}
            className="flex items-center gap-1.5 rounded-lg bg-casio px-3 py-1.5 text-[11.5px] font-bold text-white hover:opacity-90"
          >
            <Play className="size-3.5" />
            {lang === "zh" ? `儲存並運行 ${slot}` : `Save & Run ${slot}`}
          </button>
          <button
            type="button"
            onClick={() => handleSave(false)}
            className="flex items-center gap-1.5 rounded-lg border border-ink bg-ink px-3 py-1.5 text-[11px] font-semibold text-paper hover:opacity-90"
          >
            <Save className="size-3.5" />
            {lang === "zh" ? `儲存到 ${slot}` : `Save ${slot}`}
          </button>
          <button
            type="button"
            onClick={() => {
              downloadTextFile(`${slot}-${name || "program"}.txt`, code);
              toast.success(`已下載 ${slot} 純文字檔`);
            }}
            className="flex items-center gap-1 rounded-lg border border-line bg-paper px-2.5 py-1.5 text-[11px] text-ink-soft hover:text-ink"
          >
            <Download className="size-3.5" /> .txt
          </button>
          <button
            type="button"
            onClick={handleDeleteSlot}
            className="ml-auto flex items-center gap-1 rounded-lg border border-line bg-paper px-2.5 py-1.5 text-[11px] text-red-600 hover:border-red-300 hover:bg-red-50"
          >
            <Trash2 className="size-3.5" />
            {lang === "zh" ? "清空" : "Clear"}
          </button>
        </div>
      </div>

      {/* Searchable Interactive Symbol Palette */}
      <div className="rounded-xl border border-line bg-card p-3">
        <div className="mb-2 flex items-center justify-between gap-2">
          <h3 className="text-[11.5px] font-bold text-ink">
            {lang === "zh" ? "互動符號面板（點按即插入）" : "Interactive Symbol Palette"}
          </h3>
          <div className="relative w-44">
            <Search className="pointer-events-none absolute left-2 top-1/2 size-3 -translate-y-1/2 text-ink-soft" />
            <input
              type="search"
              value={symbolQuery}
              onChange={(e) => setSymbolQuery(e.target.value)}
              placeholder="搜尋符號 / P-CMD…"
              className="w-full rounded-md border border-line bg-paper py-1 pl-6 pr-2 text-[10.5px] text-ink outline-none focus:border-casio"
            />
          </div>
        </div>
        <div className="flex flex-wrap gap-1">
          {filteredSymbols.map((sym) => (
            <button
              key={sym.label}
              type="button"
              title={sym.hint}
              onClick={() => onChangeCode(code + sym.insert)}
              className="rounded-md border border-line bg-paper px-2 py-1 font-mono text-[10.5px] font-semibold text-ink transition-colors hover:border-casio hover:bg-casio/8 hover:text-casio-deep"
            >
              {sym.label}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
