import { useEffect, useMemo, useRef, useState } from "react";
import { Check, Download, FileCode2, FileText, Layers, Printer, Upload, X } from "lucide-react";
import { toast } from "sonner";
import { useCalculator } from "@/contexts/CalculatorContext";
import { PROGRAM_CATEGORIES, PROGRAMS, type Program } from "@shared/programs";
import { MODELS, type ProgramSlot } from "@/engine/types";
import {
  buildPrintableHandbookHtml,
  downloadTextFile,
  exportEntriesAsTxt,
  exportSlotsJson,
  importSlotsJson,
  openPrintHandbook,
  programToEntry,
  slotToEntry,
  type HandbookEntry,
} from "@/lib/pdf";
import { cn } from "@/lib/utils";

export type ExportMode = "single" | "slots" | "custom";

export function ExportHandbookModal({
  open,
  onClose,
  initialMode = "slots",
  initialProgramId,
  selectedIds,
  onChangeSelectedIds,
  lang = "zh",
}: {
  open: boolean;
  onClose: () => void;
  initialMode?: ExportMode;
  initialProgramId?: string;
  selectedIds: string[];
  onChangeSelectedIds: (ids: string[]) => void;
  lang?: "zh" | "en";
}) {
  const calc = useCalculator();
  const [mode, setMode] = useState<ExportMode>(initialMode);
  const [singleId, setSingleId] = useState<string>(initialProgramId ?? PROGRAMS[0].id);
  const [includeCover, setIncludeCover] = useState(true);
  const [includeToc, setIncludeToc] = useState(true);
  const [includeKeystrokes, setIncludeKeystrokes] = useState(true);
  const [includeExamples, setIncludeExamples] = useState(true);
  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (open) {
      setMode(initialMode);
      if (initialProgramId) setSingleId(initialProgramId);
    }
  }, [open, initialMode, initialProgramId]);

  const bytesMap = useMemo(() => {
    const map = new Map<string, number>();
    for (const p of PROGRAMS) {
      try {
        map.set(p.id, calc.prepareProgram(p.code, p.runMode, "fx-50FHII").bytes);
      } catch {
        map.set(p.id, p.code.length);
      }
    }
    return map;
  }, [calc]);

  const slotSummary = useMemo(() => {
    return (["P1", "P2", "P3", "P4"] as ProgramSlot[]).map((slot) => {
      const stored = calc.state.programSlots[slot];
      const info = calc.programInfo(slot);
      return {
        slot,
        name: stored.name || (stored.code ? `${slot} 程式` : ""),
        mode: stored.mode,
        bytes: info.bytes,
        hasCode: Boolean(stored.code.trim()),
      };
    });
  }, [calc, calc.version]);

  if (!open) return null;

  const activeEntries = (): HandbookEntry[] => {
    if (mode === "single") {
      const p = PROGRAMS.find((x) => x.id === singleId) ?? PROGRAMS[0];
      return [programToEntry(p, bytesMap.get(p.id) ?? 0)];
    }
    if (mode === "slots") {
      const out: HandbookEntry[] = [];
      for (const slot of ["P1", "P2", "P3", "P4"] as ProgramSlot[]) {
        const stored = calc.state.programSlots[slot];
        if (!stored.code.trim()) continue;
        const matched = PROGRAMS.find((p) => p.code.trim() === stored.code.trim() || p.nameZh === stored.name);
        out.push(slotToEntry(slot, stored, calc.programInfo(slot).bytes, matched));
      }
      return out;
    }
    return PROGRAMS.filter((p) => selectedIds.includes(p.id)).map((p) =>
      programToEntry(p, bytesMap.get(p.id) ?? 0)
    );
  };

  const entries = activeEntries();
  const totalBytes = entries.reduce((sum, e) => sum + e.bytes, 0);
  const modelSpec = MODELS[calc.state.model];

  const getOpts = () => ({
    title:
      mode === "single"
        ? entries[0]?.nameZh ?? "Casio 程式精裝卡"
        : mode === "slots"
          ? `P1–P4 已裝載程式手冊 (${modelSpec.shortName})`
          : "HKDSE Casio 精選程式分類合集手冊",
    subtitle:
      mode === "single"
        ? "DualCalc 單一程式 A4 精裝參考卡 — 含 KaTeX 數學公式、語法著色程式碼、按鍵要訣與實戰驗算。"
        : mode === "slots"
          ? "依你目前的 P1–P4 槽位即時生成，附帶記憶體容量預算條與考前核對清單。"
          : `自選 ${entries.length} 款經驗算 HKDSE / M2 必備 Casio 程式，按分類編排，適合列印溫習。`,
    model: calc.state.model,
    slotSummary: mode === "slots" ? slotSummary : undefined,
    totalSlotBytes: calc.programBytesUsed(),
    includeCover,
    includeToc,
    includeKeystrokes,
    includeExamples,
  });

  const handlePrintPdf = () => {
    if (!entries.length) {
      toast.error(mode === "slots" ? "P1–P4 目前沒有已儲存程式" : "請先選擇至少一款程式");
      return;
    }
    try {
      openPrintHandbook(entries, getOpts());
      toast.success(lang === "zh" ? "已開啟 A4 PDF 列印視窗" : "Opened A4 PDF Print View");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "匯出失敗");
    }
  };

  const handleDownloadHtml = () => {
    if (!entries.length) {
      toast.error("請先選擇至少一款程式");
      return;
    }
    const html = buildPrintableHandbookHtml(entries, getOpts());
    downloadTextFile(
      `dualcalc-handbook-${new Date().toISOString().slice(0, 10)}.html`,
      html,
      "text/html;charset=utf-8"
    );
    toast.success("已下載離線 A4 HTML 手冊（開檔即可列印成 PDF）");
  };

  const toggleId = (id: string) => {
    if (selectedIds.includes(id)) onChangeSelectedIds(selectedIds.filter((x) => x !== id));
    else onChangeSelectedIds([...selectedIds, id]);
  };

  const selectPreset = (filter: (p: Program) => boolean) => {
    onChangeSelectedIds(PROGRAMS.filter(filter).map((p) => p.id));
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-3 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-label="匯出 A4 PDF 手冊"
    >
      <div className="flex max-h-[88dvh] w-full max-w-[740px] flex-col overflow-hidden rounded-2xl border border-line bg-card shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-line bg-paper px-4 py-3">
          <div className="flex items-center gap-2.5">
            <div className="grid size-8 place-items-center rounded-lg bg-casio text-white">
              <Printer className="size-4" />
            </div>
            <div>
              <h2 className="text-[14px] font-bold text-ink">
                {lang === "zh" ? "匯出精美 A4 PDF 程式手冊" : "Export A4 PDF Program Handbook"}
              </h2>
              <p className="text-[10.5px] text-ink-soft">
                {lang === "zh"
                  ? "向量級繁體中文排版 · KaTeX 數學公式 · 語法著色 · 按鍵序列圖標（完美兼容 iPad Safari / 桌面）"
                  : "Vector CJK typography · KaTeX formulas · Syntax-colored Casio code · Keystroke pills"}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="grid size-8 place-items-center rounded-lg border border-line bg-card text-ink-soft hover:text-ink"
            aria-label="關閉"
          >
            <X className="size-4" />
          </button>
        </div>

        {/* Mode Selector Tabs */}
        <div className="grid grid-cols-3 gap-1.5 border-b border-line bg-paper/50 p-2.5">
          {[
            { id: "single" as const, zh: "單一程式精裝卡", en: "Single Card", icon: FileText },
            { id: "slots" as const, zh: `已裝載 P1–P4 (${slotSummary.filter((s) => s.hasCode).length})`, en: "Loaded P1–P4", icon: Layers },
            { id: "custom" as const, zh: `自選分類合集 (${selectedIds.length})`, en: `Custom (${selectedIds.length})`, icon: FileCode2 },
          ].map((tab) => {
            const Icon = tab.icon;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setMode(tab.id)}
                className={cn(
                  "flex items-center justify-center gap-1.5 rounded-lg border px-2.5 py-2 text-[11.5px] font-semibold transition-all",
                  mode === tab.id
                    ? "border-casio bg-casio text-white shadow-xs"
                    : "border-line bg-card text-ink-soft hover:border-ink/40 hover:text-ink"
                )}
              >
                <Icon className="size-3.5 shrink-0" />
                <span className="truncate">{lang === "zh" ? tab.zh : tab.en}</span>
              </button>
            );
          })}
        </div>

        {/* Body */}
        <div className="flex-1 space-y-3 overflow-y-auto p-4 scroll-thin">
          {mode === "single" && (
            <div className="space-y-2">
              <label className="block text-[11px] font-semibold text-ink-soft">
                {lang === "zh" ? "選擇要製作成單卡 PDF 的程式：" : "Choose program:"}
              </label>
              <select
                value={singleId}
                onChange={(e) => setSingleId(e.target.value)}
                className="w-full rounded-lg border border-line bg-paper px-3 py-2 text-[12px] text-ink outline-none focus:border-casio"
              >
                {PROGRAM_CATEGORIES.map((cat) => (
                  <optgroup key={cat.id} label={`${cat.label} (${cat.labelEn})`}>
                    {PROGRAMS.filter((p) => p.category === cat.id).map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.nameZh} [{p.runMode} · {bytesMap.get(p.id)}B]
                      </option>
                    ))}
                  </optgroup>
                ))}
              </select>
            </div>
          )}

          {mode === "slots" && (
            <div className="space-y-2">
              <div className="flex items-center justify-between text-[11px]">
                <span className="font-semibold text-ink">
                  {modelSpec.shortName} P1–P4 槽位總用量：{calc.programBytesUsed()} / {modelSpec.programBytes} B
                </span>
                <div className="flex gap-1.5">
                  <button
                    type="button"
                    onClick={() => {
                      exportSlotsJson(calc);
                      toast.success("已匯出 P1–P4 JSON 備份");
                    }}
                    className="flex items-center gap-1 rounded-md border border-line bg-paper px-2 py-1 text-[10.5px] text-ink hover:border-ink/40"
                  >
                    <Download className="size-3" /> 備份 JSON
                  </button>
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="flex items-center gap-1 rounded-md border border-line bg-paper px-2 py-1 text-[10.5px] text-ink hover:border-ink/40"
                  >
                    <Upload className="size-3" /> 還原 JSON
                  </button>
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept=".json,application/json"
                    className="hidden"
                    onChange={async (e) => {
                      const f = e.target.files?.[0];
                      if (!f) return;
                      const res = importSlotsJson(calc, await f.text());
                      if (res.ok) toast.success(`已還原 ${res.count} 個槽位程式`);
                      else toast.error(res.error ?? "還原失敗");
                      e.target.value = "";
                    }}
                  />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-2">
                {slotSummary.map((s) => (
                  <div
                    key={s.slot}
                    className={cn(
                      "rounded-lg border p-2.5 text-[11px]",
                      s.hasCode ? "border-casio/35 bg-paper" : "border-dashed border-line bg-paper/40 opacity-65"
                    )}
                  >
                    <div className="flex items-center justify-between font-mono text-[10px]">
                      <span className="font-bold text-casio-deep">{s.slot}</span>
                      <span className="text-ink-soft">
                        {s.mode} · {s.bytes} B
                      </span>
                    </div>
                    <p className="mt-1 truncate font-medium text-ink">{s.hasCode ? s.name : "（空白槽位）"}</p>
                  </div>
                ))}
              </div>
            </div>
          )}

          {mode === "custom" && (
            <div className="space-y-2.5">
              <div className="flex flex-wrap gap-1.5">
                <button
                  type="button"
                  onClick={() => selectPreset(() => true)}
                  className="rounded-md border border-line bg-paper px-2 py-1 text-[10.5px] font-medium hover:border-casio"
                >
                  全選 ({PROGRAMS.length})
                </button>
                <button
                  type="button"
                  onClick={() => selectPreset((p) => p.category === "dse-classics")}
                  className="rounded-md border border-casio/40 bg-casio/8 px-2 py-1 text-[10.5px] font-medium text-casio-deep"
                >
                  皇牌整合神技
                </button>
                <button
                  type="button"
                  onClick={() => selectPreset((p) => p.tags.includes("M0 必修"))}
                  className="rounded-md border border-line bg-paper px-2 py-1 text-[10.5px] font-medium hover:border-casio"
                >
                  M0 必修精選
                </button>
                <button
                  type="button"
                  onClick={() => selectPreset((p) => p.tags.includes("M2 延伸"))}
                  className="rounded-md border border-line bg-paper px-2 py-1 text-[10.5px] font-medium hover:border-casio"
                >
                  M2 延伸精選
                </button>
                <button
                  type="button"
                  onClick={() => onChangeSelectedIds([])}
                  className="rounded-md border border-line bg-paper px-2 py-1 text-[10.5px] text-ink-soft hover:text-ink"
                >
                  清空
                </button>
              </div>
              <div className="max-h-56 space-y-2 overflow-y-auto rounded-lg border border-line bg-paper p-2.5 scroll-thin">
                {PROGRAM_CATEGORIES.map((cat) => (
                  <div key={cat.id}>
                    <div className="mb-1 flex items-center gap-1.5 text-[10px] font-bold text-ink-soft">
                      <span className="size-2 rounded-full" style={{ background: cat.accent }} />
                      {cat.label}
                    </div>
                    <div className="grid grid-cols-1 gap-1 sm:grid-cols-2">
                      {PROGRAMS.filter((p) => p.category === cat.id).map((p) => {
                        const checked = selectedIds.includes(p.id);
                        return (
                          <button
                            key={p.id}
                            type="button"
                            onClick={() => toggleId(p.id)}
                            className={cn(
                              "flex items-center gap-2 rounded-md border px-2 py-1.5 text-left text-[11px] transition-colors",
                              checked
                                ? "border-casio bg-casio/8 text-ink"
                                : "border-line bg-card text-ink-soft hover:text-ink"
                            )}
                          >
                            <span
                              className={cn(
                                "grid size-4 shrink-0 place-items-center rounded border",
                                checked ? "border-casio bg-casio text-white" : "border-line bg-paper"
                              )}
                            >
                              {checked && <Check className="size-3" />}
                            </span>
                            <span className="min-w-0 flex-1 truncate font-medium">{p.nameZh}</span>
                            <span className="font-mono text-[9.5px] opacity-65">{bytesMap.get(p.id)}B</span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Print Layout Options */}
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 rounded-lg border border-line bg-paper px-3 py-2 text-[11px] text-ink">
            <label className="flex items-center gap-1.5">
              <input type="checkbox" checked={includeCover} onChange={(e) => setIncludeCover(e.target.checked)} />
              封面與容量條
            </label>
            <label className="flex items-center gap-1.5">
              <input type="checkbox" checked={includeToc} onChange={(e) => setIncludeToc(e.target.checked)} />
              分類目錄表
            </label>
            <label className="flex items-center gap-1.5">
              <input type="checkbox" checked={includeKeystrokes} onChange={(e) => setIncludeKeystrokes(e.target.checked)} />
              按鍵序列圖標
            </label>
            <label className="flex items-center gap-1.5">
              <input type="checkbox" checked={includeExamples} onChange={(e) => setIncludeExamples(e.target.checked)} />
              DSE 實戰例題
            </label>
          </div>
        </div>

        {/* Footer Actions */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-line bg-paper px-4 py-3">
          <span className="font-mono text-[10.5px] text-ink-soft">
            已選 <strong>{entries.length}</strong> 款 · 合計 <strong>{totalBytes} B</strong>
          </span>
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() => {
                if (!entries.length) {
                  toast.error("沒有可匯出的程式");
                  return;
                }
                exportEntriesAsTxt(entries, calc.state.model);
                toast.success("已下載 .txt 純文字程式碼");
              }}
              className="flex items-center gap-1 rounded-lg border border-line bg-card px-2.5 py-2 text-[11px] font-medium text-ink hover:border-ink/40"
            >
              <Download className="size-3.5" /> .txt
            </button>
            <button
              type="button"
              onClick={handleDownloadHtml}
              className="flex items-center gap-1 rounded-lg border border-line bg-card px-2.5 py-2 text-[11px] font-medium text-ink hover:border-ink/40"
            >
              <Download className="size-3.5" /> 離線 HTML
            </button>
            <button
              type="button"
              onClick={handlePrintPdf}
              className="flex items-center gap-1.5 rounded-lg bg-casio px-3.5 py-2 text-[11.5px] font-bold text-white shadow-xs transition-opacity hover:opacity-90"
            >
              <Printer className="size-3.5" />
              {lang === "zh" ? "生成 A4 PDF 手冊" : "Print / Save A4 PDF"}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
