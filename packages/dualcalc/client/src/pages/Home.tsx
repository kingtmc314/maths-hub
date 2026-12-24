import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  BookOpen,
  Clock,
  FileCode2,
  Footprints,
  GraduationCap,
  Keyboard,
  Languages,
  Pause,
  Play,
  Printer,
  RotateCcw,
  SlidersHorizontal,
  Trash2,
  Volume2,
  VolumeX,
  X,
} from "lucide-react";
import { CasioHardware } from "@/components/calculator/CasioHardware";
import { CalculatorQuickOverlay } from "@/components/calculator/Display";
import { StepPanel } from "@/components/calculator/StepPanel";
import { ProgLibraryTab } from "@/components/studio/ProgLibraryTab";
import { ProgStudioTab } from "@/components/studio/ProgStudioTab";
import { FormulasMemoryTab } from "@/components/studio/FormulasMemoryTab";
import { ExportHandbookModal, type ExportMode } from "@/components/ExportHandbookModal";
import { useCalculator } from "@/contexts/CalculatorContext";
import { KEY_BY_ID, KEYBOARD_MAP, VARIABLE_KEYBOARD_MAP } from "@/data/keypad";
import { PROGRAMS, type Program } from "@shared/programs";
import type { Calculator } from "@/engine/calculator";
import { MODELS, type CalculatorMode, type ModelId, type ProgramSlot } from "@/engine/types";
import { cn } from "@/lib/utils";

type StudioTab = "steps" | "library" | "studio" | "formulas";

interface TrailItem {
  id: string;
  label: string;
  step: number;
  isBreak?: boolean;
}

interface QuickDemo {
  id: string;
  titleZh: string;
  titleEn: string;
  subtitle: string;
  steps: { key: string; label: string }[];
}

const QUICK_DEMOS: QuickDemo[] = [
  {
    id: "cmplx-pow",
    titleZh: "複數乘方 (1+i)⁴ = −4",
    titleEn: "Complex Power (1+i)⁴ = −4",
    subtitle: "MODE 2 → (1+i)^4 EXE",
    steps: [
      { key: "mode", label: "MODE" },
      { key: "2", label: "2:CMPLX" },
      { key: "lparen", label: "(" },
      { key: "1", label: "1" },
      { key: "add", label: "+" },
      { key: "eng", label: "i" },
      { key: "rparen", label: ")" },
      { key: "pow", label: "^" },
      { key: "4", label: "4" },
      { key: "exe", label: "EXE" },
    ],
  },
  {
    id: "sto-rcl",
    titleZh: "變數儲存 STO → A 與代入",
    titleEn: "Variable STO → A & Recall",
    subtitle: "5 SHIFT RCL A → A×4 = 20",
    steps: [
      { key: "ac", label: "AC" },
      { key: "5", label: "5" },
      { key: "shift", label: "SHIFT" },
      { key: "rcl", label: "STO" },
      { key: "neg", label: "A" },
      { key: "alpha", label: "ALPHA" },
      { key: "neg", label: "A" },
      { key: "mul", label: "×" },
      { key: "4", label: "4" },
      { key: "exe", label: "EXE" },
    ],
  },
  {
    id: "frac-mix",
    titleZh: "帶分數 1┘2┘3 ↔ 假分數 5┘3",
    titleEn: "Mixed Fraction ↔ Improper",
    subtitle: "1 a b/c 2 a b/c 3 EXE → SHIFT d/c",
    steps: [
      { key: "ac", label: "AC" },
      { key: "1", label: "1" },
      { key: "frac", label: "a b/c" },
      { key: "2", label: "2" },
      { key: "frac", label: "a b/c" },
      { key: "3", label: "3" },
      { key: "exe", label: "EXE" },
      { key: "shift", label: "SHIFT" },
      { key: "frac", label: "d/c" },
    ],
  },
  {
    id: "sd-freq",
    titleZh: "SD 頻數統計平均數 x̄",
    titleEn: "SD Frequency Stats Mean",
    subtitle: "10 DT → 20;3 DT → S-VAR x̄ = 17.5",
    steps: [
      { key: "mode", label: "MODE" },
      { key: "4", label: "4:SD" },
      { key: "1", label: "1" },
      { key: "0", label: "0" },
      { key: "mplus", label: "DT" },
      { key: "2", label: "2" },
      { key: "0", label: "0" },
      { key: "shift", label: "SHIFT" },
      { key: "comma", label: ";" },
      { key: "3", label: "3" },
      { key: "mplus", label: "DT" },
      { key: "shift", label: "SHIFT" },
      { key: "2", label: "S-VAR" },
      { key: "1", label: "1:x̄" },
      { key: "exe", label: "EXE" },
    ],
  },
];

const QUICK_MODES: CalculatorMode[] = ["COMP", "CMPLX", "SD", "REG", "BASE", "PROG"];

function keyDisplayName(id: string, model: ModelId): string {
  if (id === "fmla") return model === "fx-3650PII" ? "∫dx" : "FMLA";
  return KEY_BY_ID.get(id)?.main ?? id.toUpperCase();
}

function usePhysicalKeyboard(calc: Calculator, onPress?: (id: string) => void) {
  useEffect(() => {
    const press = (id: string) => {
      calc.press(id);
      onPress?.(id);
      window.dispatchEvent(new CustomEvent("dualcalc:keypress", { detail: { id } }));
    };

    const handler = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === "INPUT" ||
          target.tagName === "TEXTAREA" ||
          target.tagName === "SELECT" ||
          target.isContentEditable)
      ) {
        return;
      }
      if (event.metaKey || event.ctrlKey || event.altKey) return;

      if (calc.state.menu && event.key === "ArrowUp") {
        event.preventDefault();
        calc.menuMove(-1);
        return;
      }
      if (calc.state.menu && event.key === "ArrowDown") {
        event.preventDefault();
        calc.menuMove(1);
        return;
      }

      if ([" ", "ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", "Enter", "Backspace"].includes(event.key)) {
        event.preventDefault();
      }

      if (event.key === "%") {
        press("shift");
        press("lparen");
        return;
      }
      if (event.key === "!") {
        press("shift");
        press("xinv");
        return;
      }
      if (event.key === ";") {
        press("shift");
        press("comma");
        return;
      }
      if (event.key === "p" || event.key === "π") {
        press("shift");
        press("exp");
        return;
      }

      const variable = VARIABLE_KEYBOARD_MAP[event.key];
      if (variable) {
        if (calc.state.pendingStore || calc.state.pendingRecall) {
          press(variable);
        } else {
          press("alpha");
          press(variable);
        }
        return;
      }

      let id = KEYBOARD_MAP[event.key];
      if (!id && /^[0-9]$/.test(event.key)) id = event.key;
      if (id) press(id);
    };

    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, [calc, onPress]);
}

export default function Home() {
  const calc = useCalculator();
  const [tab, setTab] = useState<StudioTab>("steps");
  const [lang, setLang] = useState<"zh" | "en">("zh");
  const [teachingMode, setTeachingMode] = useState(true);
  const [trail, setTrail] = useState<TrailItem[]>([]);
  const [lastKey, setLastKey] = useState<string | null>(null);
  const [keySteps, setKeySteps] = useState<Record<string, number>>({});
  const stepCounterRef = useRef(0);

  // Interactive Demo playback state
  const [activeDemo, setActiveDemo] = useState<QuickDemo | null>(null);
  const [demoIndex, setDemoIndex] = useState(0);
  const [demoPlaying, setDemoPlaying] = useState(false);

  // Studio slot editor state
  const [editorSlot, setEditorSlot] = useState<ProgramSlot>("P1");
  const [editorCode, setEditorCode] = useState(() => calc.state.programSlots.P1.code);
  const [editorName, setEditorName] = useState(() => calc.state.programSlots.P1.name ?? "");
  const [editorRunMode, setEditorRunMode] = useState<Exclude<CalculatorMode, "PROG">>(() =>
    calc.state.programSlots.P1.mode === "PROG" ? "COMP" : calc.state.programSlots.P1.mode
  );

  // PDF Export Modal state
  const [exportOpen, setExportOpen] = useState(false);
  const [exportMode, setExportMode] = useState<ExportMode>("slots");
  const [exportSingleId, setExportSingleId] = useState<string>(PROGRAMS[0].id);
  const [selectedPdfIds, setSelectedPdfIds] = useState<string[]>(() =>
    PROGRAMS.filter((p) => p.category === "dse-classics" || p.id === "eq-quad-cmplx" || p.id === "geo-3pt-circle").map((p) => p.id)
  );

  const recordKeyPress = useCallback(
    (id: string) => {
      if (!teachingMode) return;
      stepCounterRef.current += 1;
      const step = stepCounterRef.current;
      setLastKey(id);
      setKeySteps((prev) => ({ ...prev, [id]: step }));
      setTrail((prev) => [
        ...prev.slice(-47),
        { id, label: keyDisplayName(id, calc.state.model), step },
      ]);
    },
    [teachingMode, calc.state.model]
  );

  usePhysicalKeyboard(calc, recordKeyPress);

  // Demo auto-stepper
  useEffect(() => {
    if (!activeDemo || !demoPlaying) return;
    if (demoIndex >= activeDemo.steps.length) {
      setDemoPlaying(false);
      return;
    }
    const timer = window.setTimeout(() => {
      const k = activeDemo.steps[demoIndex].key;
      calc.press(k);
      recordKeyPress(k);
      window.dispatchEvent(new CustomEvent("dualcalc:keypress", { detail: { id: k } }));
      setDemoIndex((i) => i + 1);
    }, 620);
    return () => window.clearTimeout(timer);
  }, [activeDemo, demoPlaying, demoIndex, calc, recordKeyPress]);

  const clearTrail = () => {
    stepCounterRef.current = 0;
    setTrail([]);
    setLastKey(null);
    setKeySteps({});
  };

  const switchEditorSlot = (next: ProgramSlot) => {
    setEditorSlot(next);
    const stored = calc.state.programSlots[next];
    setEditorCode(stored.code);
    setEditorName(stored.name ?? "");
    setEditorRunMode(stored.mode === "PROG" ? "COMP" : stored.mode);
  };

  const openProgramInStudio = (slot: ProgramSlot, prog: Program) => {
    setEditorSlot(slot);
    setEditorCode(prog.code);
    setEditorName(prog.nameZh);
    setEditorRunMode(prog.runMode);
    setTab("studio");
  };

  const openSinglePdf = (prog: Program) => {
    setExportMode("single");
    setExportSingleId(prog.id);
    setExportOpen(true);
  };

  const togglePdfSelect = (id: string) => {
    setSelectedPdfIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  };

  const startDemo = (demo: QuickDemo) => {
    calc.setMode("COMP");
    calc.clearEntry();
    clearTrail();
    setTeachingMode(true);
    setActiveDemo(demo);
    setDemoIndex(0);
    setDemoPlaying(true);
  };

  const nextDemoKey = activeDemo && demoIndex < activeDemo.steps.length ? activeDemo.steps[demoIndex].key : null;

  const tabs = useMemo(
    () => [
      { id: "steps" as const, zh: "按鍵與步驟", en: "Steps & Trail", icon: Footprints },
      { id: "library" as const, zh: `Prog 程式庫 (${PROGRAMS.length})`, en: `Prog Library (${PROGRAMS.length})`, icon: BookOpen },
      { id: "studio" as const, zh: "P1–P4 編輯室", en: "P1–P4 Studio", icon: FileCode2 },
      { id: "formulas" as const, zh: "內置公式與變數", en: "Formulas & Vars", icon: SlidersHorizontal },
    ],
    []
  );

  return (
    <div className="flex min-h-[100dvh] flex-col bg-paper text-ink md:h-[100dvh] md:overflow-hidden">
      {/* Single 48px Textbook Topbar */}
      <header className="flex h-12 shrink-0 items-center justify-between gap-2 border-b border-line bg-card px-3">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="grid size-7 shrink-0 place-items-center rounded-lg bg-casio font-mono text-[13px] font-extrabold text-white shadow-xs">
            D
          </div>
          <div className="min-w-0 leading-tight">
            <div className="flex items-center gap-1.5">
              <span className="text-[13.5px] font-extrabold tracking-tight text-ink">DualCalc</span>
              <span className="hidden rounded border border-line bg-paper px-1.5 py-[1px] font-mono text-[8.5px] font-semibold text-ink-soft sm:inline-block">
                HKDSE
              </span>
            </div>
          </div>

          {/* Model Switcher Pill */}
          <div
            className="ml-1 flex items-center rounded-lg border border-line bg-paper p-0.5"
            role="group"
            aria-label="選擇計數機型號"
          >
            {(["fx-50FHII", "fx-3650PII"] as ModelId[]).map((mId) => {
              const active = calc.state.model === mId;
              const spec = MODELS[mId];
              return (
                <button
                  key={mId}
                  type="button"
                  onClick={() => calc.setModel(mId)}
                  className={cn(
                    "rounded-md px-2 py-1 font-mono text-[10.5px] font-bold transition-all",
                    active
                      ? "bg-ink text-paper shadow-xs"
                      : "text-ink-soft hover:text-ink"
                  )}
                >
                  {spec.shortName}
                  <span className="ml-1 hidden text-[8.5px] font-normal opacity-70 lg:inline">
                    {spec.programBytes}B
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Right Topbar Controls */}
        <div className="flex shrink-0 items-center gap-1.5">
          <button
            type="button"
            onClick={() => {
              const next = !teachingMode;
              setTeachingMode(next);
              if (next) clearTrail();
            }}
            className={cn(
              "flex items-center gap-1 rounded-lg border px-2.5 py-1.5 text-[11px] font-semibold transition-colors",
              teachingMode
                ? "border-red-600 bg-red-600 text-white shadow-xs"
                : "border-line bg-paper text-ink-soft hover:border-ink/40 hover:text-ink"
            )}
            title="教學模式：按鍵紅框、步數標記與完整按鍵紀錄"
          >
            <GraduationCap className="size-3.5" />
            <span className="hidden sm:inline">{lang === "zh" ? "教學模式" : "Teach"}</span>
            {teachingMode && stepCounterRef.current > 0 && (
              <span className="rounded-full bg-white/25 px-1 font-mono text-[9.5px]">
                {stepCounterRef.current}
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={() => {
              calc.state.sound = !calc.state.sound;
              calc.save();
              calc.emit();
            }}
            className="grid size-8 place-items-center rounded-lg border border-line bg-paper text-ink-soft hover:text-ink"
            title={calc.state.sound ? "關閉按鍵音效" : "開啟按鍵音效"}
            aria-label="音效開關"
          >
            {calc.state.sound ? <Volume2 className="size-3.5" /> : <VolumeX className="size-3.5" />}
          </button>

          <button
            type="button"
            onClick={() => setLang((l) => (l === "zh" ? "en" : "zh"))}
            className="flex items-center gap-1 rounded-lg border border-line bg-paper px-2 py-1.5 font-mono text-[10.5px] font-bold text-ink-soft hover:text-ink"
            title="切換繁體中文 / English"
          >
            <Languages className="size-3.5" />
            {lang === "zh" ? "EN" : "中"}
          </button>

          <button
            type="button"
            onClick={() => {
              setExportMode("slots");
              setExportOpen(true);
            }}
            className="flex items-center gap-1.5 rounded-lg bg-casio px-2.5 py-1.5 text-[11px] font-bold text-white shadow-xs transition-opacity hover:opacity-90"
          >
            <Printer className="size-3.5" />
            <span>{lang === "zh" ? "匯出 PDF" : "Export PDF"}</span>
          </button>
        </div>
      </header>

      {/* Main 2-Column 1-Page Studio Workspace */}
      <div className="flex min-h-0 flex-1 flex-col md:flex-row md:overflow-hidden">
        {/* LEFT COLUMN: Authentic Aspect-Locked Casio Hardware Photo Stage */}
        <aside className="flex w-full shrink-0 flex-col border-b border-line bg-paper-deep/50 px-2.5 py-2 md:h-full md:w-[358px] md:overflow-hidden md:border-b-0 md:border-r lg:w-[368px] xl:w-[424px] xl:px-3 xl:py-2.5">
          {/* Compact Mode + Angle Quick Strip */}
          <div className="mb-1.5 flex shrink-0 items-center justify-between gap-1.5">
            <div className="flex flex-wrap gap-1" role="tablist" aria-label="快速切換模式">
              {QUICK_MODES.map((m) => (
                <button
                  key={m}
                  type="button"
                  onClick={() => calc.setMode(m)}
                  className={cn(
                    "rounded-md border px-1.5 py-0.5 font-mono text-[9.5px] font-bold transition-colors",
                    calc.state.mode === m
                      ? "border-ink bg-ink text-paper"
                      : "border-line bg-card text-ink-soft hover:border-ink/40 hover:text-ink"
                  )}
                >
                  {m}
                </button>
              ))}
            </div>
            <button
              type="button"
              onClick={() => {
                const next = calc.state.display.angle === "DEG" ? "RAD" : calc.state.display.angle === "RAD" ? "GRA" : "DEG";
                calc.state.display.angle = next;
                calc.save();
                calc.emit();
              }}
              className="shrink-0 rounded-md border border-casio/40 bg-casio/10 px-1.5 py-0.5 font-mono text-[9.5px] font-bold text-casio-deep hover:bg-casio/20"
              title="點擊切換角度制 DEG / RAD / GRA"
            >
              {calc.state.display.angle}
            </button>
          </div>

          {/* Authentic Casio Photo Hardware + Live LCD + 50 Calibrated Key Hitboxes */}
          <div className="flex min-h-0 w-full flex-1 flex-col">
            <CasioHardware
              calc={calc}
              teachingMode={teachingMode}
              lastKey={lastKey}
              keySteps={keySteps}
              highlightKey={nextDemoKey}
              onKeyPress={(id) => {
                recordKeyPress(id);
                if (activeDemo && nextDemoKey === id && !demoPlaying) {
                  setDemoIndex((i) => i + 1);
                }
              }}
            />
          </div>

          {/* Contextual Menu / Formula / Program Quick Dock (0px height when idle) */}
          <div className="shrink-0 max-h-[164px] overflow-y-auto scroll-thin">
            <CalculatorQuickOverlay calc={calc} lang={lang} />
          </div>
        </aside>

        {/* RIGHT COLUMN: Clean 4-Tab Studio with Internal Scroll */}
        <section className="flex min-h-0 min-w-0 flex-1 flex-col md:overflow-hidden">
          {/* Sticky 4-Tab Navigation Bar */}
          <nav
            className="flex h-11 shrink-0 items-center gap-1 overflow-x-auto border-b border-line bg-card px-3 scroll-thin"
            role="tablist"
            aria-label="工作室分頁"
          >
            {tabs.map((t) => {
              const Icon = t.icon;
              const active = tab === t.id;
              return (
                <button
                  key={t.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setTab(t.id)}
                  className={cn(
                    "relative flex shrink-0 items-center gap-1.5 rounded-lg px-3 py-1.5 text-[11.5px] font-bold transition-colors",
                    active
                      ? "bg-casio/10 text-casio-deep"
                      : "text-ink-soft hover:bg-paper hover:text-ink"
                  )}
                >
                  <Icon className="size-3.5" />
                  <span>{lang === "zh" ? t.zh : t.en}</span>
                  {active && (
                    <span className="absolute inset-x-2 -bottom-[5px] h-[2.5px] rounded-full bg-casio" />
                  )}
                </button>
              );
            })}
          </nav>

          {/* Scrollable Tab Body */}
          <div className="min-h-0 flex-1 overflow-y-auto p-3 lg:p-4 scroll-thin">
            {tab === "steps" && (
              <div className="space-y-3">
                {/* Teaching Mode Keystroke Trail */}
                <section className="rounded-xl border border-line bg-card p-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5">
                      <GraduationCap className="size-3.5 text-red-600" />
                      <h2 className="text-[12px] font-bold text-ink">
                        {lang === "zh" ? "教學模式按鍵軌跡" : "Teaching Mode Keystroke Trail"}
                      </h2>
                      <span
                        className={cn(
                          "rounded-full px-1.5 py-0.5 font-mono text-[9px] font-bold",
                          teachingMode ? "bg-red-100 text-red-700" : "bg-paper-deep text-ink-soft"
                        )}
                      >
                        {teachingMode ? (lang === "zh" ? "記錄中" : "LIVE") : (lang === "zh" ? "已關閉" : "OFF")}
                      </span>
                    </div>
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() =>
                          setTrail((prev) => [
                            ...prev,
                            { id: "break", label: "｜", step: stepCounterRef.current, isBreak: true },
                          ])
                        }
                        disabled={trail.length === 0}
                        className="rounded-md border border-line bg-paper px-2 py-0.5 text-[10px] text-ink-soft hover:text-ink disabled:opacity-40"
                      >
                        {lang === "zh" ? "分段" : "Break"}
                      </button>
                      <button
                        type="button"
                        onClick={clearTrail}
                        disabled={trail.length === 0}
                        className="flex items-center gap-1 rounded-md border border-line bg-paper px-2 py-0.5 text-[10px] text-ink-soft hover:text-red-600 disabled:opacity-40"
                      >
                        <Trash2 className="size-2.5" /> {lang === "zh" ? "清除" : "Clear"}
                      </button>
                    </div>
                  </div>

                  {trail.length === 0 ? (
                    <p className="mt-2 text-[11px] text-ink-soft">
                      {lang === "zh"
                        ? "點按左側計數機按鍵（或直接用電腦鍵盤輸入），最新按鍵會顯示紅框與步數，並在此即時列出完整按鍵序列。"
                        : "Press any key on the calculator or keyboard. The latest key lights up with a crimson ring & step number."}
                    </p>
                  ) : (
                    <div className="mt-2 flex flex-wrap items-center gap-1">
                      {trail.map((item, idx) =>
                        item.isBreak ? (
                          <span key={`brk-${idx}`} className="mx-1 font-mono text-[12px] text-casio">
                            │
                          </span>
                        ) : (
                          <span
                            key={`${item.id}-${item.step}-${idx}`}
                            className={cn(
                              "inline-flex items-center gap-1 rounded-md border px-1.5 py-0.5 font-mono text-[10.5px] font-semibold",
                              idx === trail.length - 1
                                ? "border-red-500 bg-red-600 text-white"
                                : "border-line bg-paper text-ink"
                            )}
                          >
                            <span className="text-[8.5px] opacity-70">{item.step}</span>
                            {item.label}
                          </span>
                        )
                      )}
                    </div>
                  )}
                </section>

                {/* KaTeX Step-by-Step Trace */}
                <StepPanel lang={lang} />

                {/* Interactive Guided Demos */}
                <section className="rounded-xl border border-line bg-card p-3">
                  <div className="mb-2 flex items-center justify-between gap-2">
                    <h2 className="text-[12px] font-bold text-ink">
                      {lang === "zh" ? "互動示範（自動高亮實機鍵位）" : "Interactive Keystroke Demos"}
                    </h2>
                    {activeDemo && (
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => {
                            if (demoIndex >= activeDemo.steps.length) {
                              startDemo(activeDemo);
                            } else {
                              setDemoPlaying((v) => !v);
                            }
                          }}
                          className="flex items-center gap-1 rounded-md bg-casio px-2 py-0.5 text-[10px] font-bold text-white"
                        >
                          {demoPlaying ? <Pause className="size-3" /> : <Play className="size-3" />}
                          {demoPlaying ? "暫停" : demoIndex >= activeDemo.steps.length ? "重播" : "播放"}
                        </button>
                        <button
                          type="button"
                          onClick={() => startDemo(activeDemo)}
                          className="grid size-6 place-items-center rounded border border-line bg-paper text-ink-soft hover:text-ink"
                          aria-label="重新播放"
                        >
                          <RotateCcw className="size-3" />
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setActiveDemo(null);
                            setDemoPlaying(false);
                          }}
                          className="grid size-6 place-items-center rounded border border-line bg-paper text-ink-soft hover:text-ink"
                          aria-label="結束示範"
                        >
                          <X className="size-3" />
                        </button>
                      </div>
                    )}
                  </div>

                  {activeDemo ? (
                    <div className="space-y-2">
                      <p className="text-[11px] font-semibold text-casio-deep">
                        {lang === "zh" ? activeDemo.titleZh : activeDemo.titleEn} ·{" "}
                        {Math.min(demoIndex, activeDemo.steps.length)}/{activeDemo.steps.length}
                      </p>
                      <div className="flex flex-wrap gap-1">
                        {activeDemo.steps.map((s, i) => (
                          <span
                            key={`${s.key}-${i}`}
                            className={cn(
                              "rounded-md border px-2 py-0.5 font-mono text-[10px] font-semibold",
                              i < demoIndex
                                ? "border-emerald-300 bg-emerald-50 text-emerald-800"
                                : i === demoIndex
                                  ? "border-casio bg-casio text-white"
                                  : "border-line bg-paper text-ink-soft"
                            )}
                          >
                            {i + 1}. {s.label}
                          </span>
                        ))}
                      </div>
                    </div>
                  ) : (
                    <div className="grid gap-1.5 sm:grid-cols-2">
                      {QUICK_DEMOS.map((d) => (
                        <button
                          key={d.id}
                          type="button"
                          onClick={() => startDemo(d)}
                          className="flex items-center justify-between gap-2 rounded-lg border border-line bg-paper px-2.5 py-2 text-left transition-colors hover:border-casio hover:bg-casio/5"
                        >
                          <div className="min-w-0">
                            <p className="truncate text-[11.5px] font-bold text-ink">
                              {lang === "zh" ? d.titleZh : d.titleEn}
                            </p>
                            <p className="truncate font-mono text-[9.5px] text-ink-soft">{d.subtitle}</p>
                          </div>
                          <Play className="size-3.5 shrink-0 text-casio" />
                        </button>
                      ))}
                    </div>
                  )}
                </section>

                {/* Calculation History + Keyboard Cheat Sheet */}
                <div className="grid gap-3 lg:grid-cols-2">
                  <section className="rounded-xl border border-line bg-card p-3">
                    <div className="mb-2 flex items-center justify-between">
                      <div className="flex items-center gap-1.5">
                        <Clock className="size-3.5 text-casio" />
                        <h2 className="text-[11.5px] font-bold text-ink">
                          {lang === "zh" ? "計算歷史" : "History"}
                        </h2>
                      </div>
                      {calc.state.history.length > 0 && (
                        <button
                          type="button"
                          onClick={() => calc.clearHistory()}
                          className="text-[10px] text-ink-soft hover:text-red-600"
                        >
                          清空
                        </button>
                      )}
                    </div>
                    {calc.state.history.length === 0 ? (
                      <p className="text-[11px] text-ink-soft">
                        {lang === "zh" ? "按 EXE 計算後紀錄會出現在此，點按可重載算式。" : "Completed calculations appear here."}
                      </p>
                    ) : (
                      <ul className="max-h-40 space-y-1 overflow-y-auto scroll-thin">
                        {calc.state.history.slice(0, 12).map((h, i) => (
                          <li key={i}>
                            <button
                              type="button"
                              onClick={() => calc.setExpression(h.expression)}
                              className="flex w-full items-baseline justify-between gap-2 rounded-md border border-line/70 bg-paper px-2 py-1 text-left font-mono text-[10.5px] hover:border-casio"
                            >
                              <span className="truncate text-ink-soft">{h.expression}</span>
                              <span className="shrink-0 font-bold text-ink">= {h.result}</span>
                            </button>
                          </li>
                        ))}
                      </ul>
                    )}
                  </section>

                  <section className="rounded-xl border border-line bg-card p-3">
                    <div className="mb-2 flex items-center gap-1.5">
                      <Keyboard className="size-3.5 text-casio" />
                      <h2 className="text-[11.5px] font-bold text-ink">
                        {lang === "zh" ? "電腦鍵盤捷徑" : "Keyboard Shortcuts"}
                      </h2>
                    </div>
                    <div className="grid grid-cols-2 gap-x-3 gap-y-1 font-mono text-[10px] text-ink-soft">
                      {[
                        ["Enter / =", "EXE 執行"],
                        ["Backspace", "DEL 退格"],
                        ["Esc", "AC 清除"],
                        ["Space / v", "SHIFT / ALPHA"],
                        ["b / _", "a b/c / (−)"],
                        ["s / c / t", "sin / cos / tan"],
                        ["A–F, X, Y, M", "變數 (大寫)"],
                        ["g / o / f", "Prog / MODE / FMLA"],
                      ].map(([k, desc]) => (
                        <div key={k} className="flex items-center justify-between gap-1 border-b border-line/50 py-0.5">
                          <kbd className="rounded border border-line bg-paper px-1 font-bold text-ink">{k}</kbd>
                          <span className="truncate">{desc}</span>
                        </div>
                      ))}
                    </div>
                  </section>
                </div>
              </div>
            )}

            {tab === "library" && (
              <ProgLibraryTab
                lang={lang}
                selectedIds={selectedPdfIds}
                onToggleSelect={togglePdfSelect}
                onOpenInStudio={openProgramInStudio}
                onExportSinglePdf={openSinglePdf}
              />
            )}

            {tab === "studio" && (
              <ProgStudioTab
                slot={editorSlot}
                onSelectSlot={switchEditorSlot}
                code={editorCode}
                onChangeCode={setEditorCode}
                name={editorName}
                onChangeName={setEditorName}
                runMode={editorRunMode}
                onChangeRunMode={setEditorRunMode}
                lang={lang}
              />
            )}

            {tab === "formulas" && <FormulasMemoryTab lang={lang} />}
          </div>
        </section>
      </div>

      {/* Publication-Grade A4 PDF Export Modal */}
      <ExportHandbookModal
        open={exportOpen}
        onClose={() => setExportOpen(false)}
        initialMode={exportMode}
        initialProgramId={exportSingleId}
        selectedIds={selectedPdfIds}
        onChangeSelectedIds={setSelectedPdfIds}
        lang={lang}
      />
    </div>
  );
}
