import katexCss from "katex/dist/katex.min.css?raw";
import { PROGRAM_CATEGORIES, programCanonicalCode, type Program } from "@shared/programs";
import type { Calculator, StoredProgram } from "@/engine/calculator";
import { MODELS, type ModelId, type ProgramSlot } from "@/engine/types";
import { renderKatexHtml } from "@/components/MathTex";

export interface HandbookEntry {
  id: string;
  slot?: ProgramSlot;
  nameZh: string;
  nameEn: string;
  categoryId?: Program["category"];
  categoryLabel: string;
  categoryLabelEn: string;
  categoryAccent: string;
  runMode: string;
  bytes: number;
  tags: string[];
  summary: string;
  formula?: string;
  formulaLatex?: string;
  code: string;
  keystrokeGuide: string[];
  inputs: string[];
  outputs: string[];
  usage: string;
  example?: { input: string; output: string };
  notes?: string[];
  sourceLabel?: string;
}

export interface HandbookBuildOptions {
  title: string;
  subtitle: string;
  model: ModelId;
  slotSummary?: { slot: ProgramSlot; name: string; mode: string; bytes: number }[];
  totalSlotBytes?: number;
  includeCover?: boolean;
  includeToc?: boolean;
  includeKeystrokes?: boolean;
  includeExamples?: boolean;
}

const esc = (value: string) =>
  value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");

const COMMAND_RE =
  /\b(ClrMemory|ClrStat|ClrAll|Lbl|Goto|IfEnd|WhileEnd|While|If|Then|Else|For|To|Step|Next|Break|Stop|Deg|Rad|Gra|Fix|Sci|Norm|Eng)\b/g;
const FUNC_RE =
  /(RanInt#|Ran#|Abs|Int|nCr|nPr|sin⁻¹|cos⁻¹|tan⁻¹|sin|cos|tan|log|ln|Pol|Rec|Rnd|√|π)/g;

function syntaxHighlightHtml(code: string): string {
  const lines = code.replace(/\r\n?/g, "\n").split("\n");
  return lines
    .map((line, i) => {
      const escaped = esc(line);
      const colored = escaped
        .replace(
          /(ClrMemory|ClrStat|ClrAll|Lbl|Goto|IfEnd|WhileEnd|While|If|Then|Else|For|To|Step|Next|Break|Stop|Deg|Rad|Gra|Fix|Sci|Norm|Eng)/g,
          '<span class="tok-cmd">$1</span>'
        )
        .replace(
          /(RanInt#|Ran#|Abs|Int|nCr|nPr|sin⁻¹|cos⁻¹|tan⁻¹|sin|cos|tan|log|ln|Pol|Rec|Rnd|√|π)/g,
          '<span class="tok-fn">$1</span>'
        )
        .replace(/(◢|⇒|→|≠|≤|≥|\?)/g, '<span class="tok-op">$1</span>');
      return `<div class="code-line"><span class="ln">${String(i + 1).padStart(2, "0")}</span><span class="src">${colored || " "}</span></div>`;
    })
    .join("");
}

/** Generate visual Casio keycap pills for the opening tokens of a program. */
function buildKeycapSequence(code: string, runMode: string): string[] {
  const pills: string[] = [];
  pills.push("MODE", runMode === "CMPLX" ? "2:CMPLX" : "1:COMP");
  const sample = code.replace(/\r?\n/g, ":").slice(0, 64);
  if (sample.includes("?")) pills.push("SHIFT", "3(P-CMD)", "1(?)");
  if (sample.includes("→")) pills.push("SHIFT", "RCL(STO)", "A–M");
  if (sample.includes("◢")) pills.push("Prog(◢)");
  if (sample.includes("⇒")) pills.push("SHIFT", "3(P-CMD)", "⇒");
  if (sample.includes("Goto") || sample.includes("Lbl")) pills.push("Lbl/Goto");
  if (sample.includes("While")) pills.push("While…WhileEnd");
  if (sample.includes("For")) pills.push("For…To…Next");
  if (sample.includes("If")) pills.push("If…Then…IfEnd");
  if (sample.includes("√(")) pills.push("√");
  if (sample.includes("nCr")) pills.push("SHIFT", "÷(nCr)");
  return pills;
}

export function programToEntry(program: Program, bytes: number): HandbookEntry {
  const cat = PROGRAM_CATEGORIES.find((c) => c.id === program.category) ?? PROGRAM_CATEGORIES[0];
  return {
    id: program.id,
    nameZh: program.nameZh,
    nameEn: program.nameEn,
    categoryId: program.category,
    categoryLabel: cat.label,
    categoryLabelEn: cat.labelEn,
    categoryAccent: cat.accent,
    runMode: program.runMode,
    bytes,
    tags: program.tags,
    summary: program.summary,
    formula: program.formula,
    formulaLatex: program.formulaLatex,
    code: program.code,
    keystrokeGuide: program.keystrokeGuide,
    inputs: program.inputs,
    outputs: program.outputs,
    usage: program.usage,
    example: program.example,
    notes: program.notes,
    sourceLabel: program.source?.label,
  };
}

export function slotToEntry(slot: ProgramSlot, stored: StoredProgram, bytes: number, matched?: Program): HandbookEntry {
  if (matched) {
    return {
      ...programToEntry(matched, bytes),
      slot,
      code: stored.code,
      runMode: stored.mode,
      nameZh: stored.name || matched.nameZh,
    };
  }
  return {
    id: `slot-${slot}`,
    slot,
    nameZh: stored.name || `${slot} 自訂程式`,
    nameEn: `Custom Program (${slot})`,
    categoryLabel: "自訂槽位",
    categoryLabelEn: "CUSTOM SLOT",
    categoryAccent: "#e85d1f",
    runMode: stored.mode,
    bytes,
    tags: [slot, stored.mode],
    summary: `儲存於 ${slot} 槽位之 Casio BASIC 程式，以 ${stored.mode} 模式執行。`,
    code: stored.code,
    keystrokeGuide: [
      `執行方式：按 Prog → ${slot.slice(1)} → EXE`,
      "換行處在真機上以 : 分隔語句，◢ 為顯示並暫停。",
    ],
    inputs: ["依程式內 ?→變數 提示依序輸入數值後按 EXE"],
    outputs: ["程式遇到 ◢ 時暫停顯示結果，按 EXE 繼續"],
    usage: "考前請在實體 Casio fx-50FH II / fx-3650P II 逐一測試輸入與輸出。",
  };
}

export function buildPrintableHandbookHtml(entries: HandbookEntry[], opts: HandbookBuildOptions): string {
  const modelSpec = MODELS[opts.model];
  const dateLabel = new Date().toLocaleDateString("zh-HK", {
    timeZone: "Asia/Hong_Kong",
    year: "numeric",
    month: "long",
    day: "numeric",
  });
  const totalBytes = entries.reduce((sum, e) => sum + e.bytes, 0);
  const slotBytes = opts.totalSlotBytes ?? totalBytes;
  const capacity = modelSpec.programBytes;
  const pct = Math.min(100, Math.round((slotBytes / capacity) * 100));

  const slotBudgetHtml = opts.slotSummary
    ? `<div class="budget-card">
        <div class="budget-head">
          <span>P1–P4 實體記憶體預算 (${esc(modelSpec.shortName)})</span>
          <strong class="${slotBytes > capacity ? "over" : ""}">${slotBytes} / ${capacity} B (${pct}%)</strong>
        </div>
        <div class="budget-bar"><div class="budget-fill ${slotBytes > capacity ? "over" : ""}" style="width:${pct}%"></div></div>
        <div class="slot-grid">
          ${opts.slotSummary
            .map(
              (s) => `<div class="slot-pill">
                <span class="slot-id">${s.slot}</span>
                <span class="slot-name">${esc(s.name || "空白")}</span>
                <span class="slot-meta">${s.mode} · ${s.bytes}B</span>
              </div>`
            )
            .join("")}
        </div>
      </div>`
    : "";

  const coverHtml =
    opts.includeCover !== false
      ? `<section class="cover-banner">
          <div class="cover-top">
            <div class="brand-lockup">
              <div class="brand-mark">D</div>
              <div>
                <div class="brand-name">DualCalc Studio</div>
                <div class="brand-sub">HKDSE CASIO PROGRAM HANDBOOK</div>
              </div>
            </div>
            <div class="cover-meta">
              <span class="pill-dark">${esc(modelSpec.name)}</span>
              <span class="pill-light">${esc(dateLabel)}</span>
            </div>
          </div>
          <h1 class="cover-title">${esc(opts.title)}</h1>
          <p class="cover-desc">${esc(opts.subtitle)}</p>
          <div class="cover-stats">
            <div class="stat-box"><div class="stat-val">${entries.length}</div><div class="stat-lbl">收錄程式數量</div></div>
            <div class="stat-box"><div class="stat-val">${totalBytes} <small>B</small></div><div class="stat-lbl">總估算位元組</div></div>
            <div class="stat-box"><div class="stat-val">${capacity} <small>B</small></div><div class="stat-lbl">${esc(modelSpec.shortName)} 容量上限</div></div>
            <div class="stat-box"><div class="stat-val">15 位</div><div class="stat-lbl">Casio 內部精度</div></div>
          </div>
          ${slotBudgetHtml}
        </section>`
      : "";

  const tocHtml =
    opts.includeToc !== false && entries.length > 1
      ? `<section class="toc-section">
          <div class="section-eyebrow">TABLE OF CONTENTS · 程式目錄總覽</div>
          <table class="toc-table">
            <thead>
              <tr>
                <th style="width:36px">#</th>
                <th>程式名稱</th>
                <th style="width:100px">分類</th>
                <th style="width:62px">模式</th>
                <th style="width:62px;text-align:right">位元組</th>
              </tr>
            </thead>
            <tbody>
              ${entries
                .map(
                  (e, idx) => `<tr>
                    <td class="mono muted">${e.slot ?? String(idx + 1).padStart(2, "0")}</td>
                    <td><strong>${esc(e.nameZh)}</strong> <span class="en-sub">${esc(e.nameEn)}</span></td>
                    <td><span class="cat-dot" style="background:${e.categoryAccent}"></span>${esc(e.categoryLabel)}</td>
                    <td><span class="mode-badge ${e.runMode === "CMPLX" ? "cmplx" : ""}">${esc(e.runMode)}</span></td>
                    <td class="mono" style="text-align:right">${e.bytes} B</td>
                  </tr>`
                )
                .join("")}
            </tbody>
          </table>
        </section>`
      : "";

  const cardsHtml = entries
    .map((entry, idx) => {
      const katexFormula = entry.formulaLatex
        ? `<div class="formula-box">${renderKatexHtml(entry.formulaLatex, false)}</div>`
        : entry.formula
          ? `<div class="formula-box mono">${esc(entry.formula)}</div>`
          : "";

      const keycaps = buildKeycapSequence(entry.code, entry.runMode);
      const keystrokesHtml =
        opts.includeKeystrokes !== false
          ? `<div class="keystroke-block">
              <div class="block-label">CASIO KEYSTROKES · 按鍵要訣</div>
              <div class="keycap-row">
                ${keycaps.map((k) => `<span class="keycap">${esc(k)}</span>`).join('<span class="key-arrow">›</span>')}
              </div>
              ${
                entry.keystrokeGuide.length
                  ? `<ul class="guide-list">${entry.keystrokeGuide.map((g) => `<li>${esc(g)}</li>`).join("")}</ul>`
                  : ""
              }
            </div>`
          : "";

      const exampleHtml =
        opts.includeExamples !== false && entry.example
          ? `<div class="example-box">
              <div class="block-label">WORKED HKDSE EXAMPLE · 實戰驗算例子</div>
              <table class="io-table">
                <tr><th>輸入 INPUT</th><td class="mono">${esc(entry.example.input)}</td></tr>
                <tr><th>輸出 OUTPUT</th><td class="mono out-val">${esc(entry.example.output)}</td></tr>
              </table>
            </div>`
          : "";

      return `<article class="prog-card" style="--accent:${entry.categoryAccent}">
        <header class="card-header">
          <div class="card-title-row">
            <span class="card-index" style="background:${entry.categoryAccent}">${entry.slot ?? String(idx + 1).padStart(2, "0")}</span>
            <div class="card-titles">
              <h2>${esc(entry.nameZh)}</h2>
              <div class="card-en">${esc(entry.nameEn)} · ${esc(entry.categoryLabel)}</div>
            </div>
          </div>
          <div class="card-badges">
            <span class="mode-badge ${entry.runMode === "CMPLX" ? "cmplx" : ""}">${esc(entry.runMode)}</span>
            <span class="bytes-badge">${entry.bytes} B</span>
            ${entry.tags.map((t) => `<span class="tag-pill">${esc(t)}</span>`).join("")}
          </div>
        </header>

        <p class="card-summary">${esc(entry.summary)}</p>
        ${katexFormula}

        <div class="code-box">
          <div class="code-header">
            <span>CASIO PROG CODE（換行處真機以 : 分隔）</span>
            <span>${entry.code.split("\n").length} 行 · ${entry.bytes} B</span>
          </div>
          <div class="code-body">${syntaxHighlightHtml(entry.code)}</div>
        </div>

        <div class="io-grid">
          <div class="io-col">
            <div class="block-label">輸入變數 INPUTS</div>
            <ul>${entry.inputs.map((x) => `<li>${esc(x)}</li>`).join("")}</ul>
          </div>
          <div class="io-col">
            <div class="block-label">輸出次序 OUTPUTS</div>
            <ul>${entry.outputs.map((x) => `<li>${esc(x)}</li>`).join("")}</ul>
          </div>
        </div>

        ${keystrokesHtml}
        ${exampleHtml}
      </article>`;
    })
    .join("");

  const printKatexCss = katexCss.replace(
    /url\(fonts\//g,
    "url(https://cdn.jsdelivr.net/npm/katex@0.16.47/dist/fonts/"
  );

  return `<!doctype html>
<html lang="zh-Hant">
<head>
  <meta charset="utf-8" />
  <title>${esc(opts.title)} — DualCalc Handbook</title>
  <style>
    ${printKatexCss}
    @page {
      size: A4 portrait;
      margin: 13mm 14mm 15mm 14mm;
    }
    * { box-sizing: border-box; }
    body {
      margin: 0;
      padding: 0;
      background: #f5f2eb;
      color: #1a1f24;
      font-family: "Noto Sans HK", "PingFang HK", "Microsoft JhengHei", system-ui, sans-serif;
      font-size: 10.5pt;
      line-height: 1.5;
      -webkit-print-color-adjust: exact;
      print-color-adjust: exact;
    }
    .sheet-wrap {
      max-width: 210mm;
      margin: 0 auto;
      background: #ffffff;
      padding: 12mm 13mm 16mm;
      box-shadow: 0 8px 30px rgba(0,0,0,0.08);
    }
    .print-toolbar {
      position: sticky;
      top: 0;
      z-index: 50;
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 12px;
      padding: 10px 18px;
      background: #1a222d;
      color: #fff;
      font-size: 13px;
    }
    .print-toolbar button {
      border: 0;
      border-radius: 7px;
      padding: 7px 14px;
      font-weight: 600;
      font-size: 12.5px;
      cursor: pointer;
    }
    .btn-print { background: #e85d1f; color: #fff; }
    .btn-close { background: #334155; color: #e2e8f0; }
    @media print {
      body { background: #fff; }
      .print-toolbar { display: none !important; }
      .sheet-wrap { max-width: none; margin: 0; padding: 0; box-shadow: none; }
    }
    .mono { font-family: "IBM Plex Mono", "SFMono-Regular", Consolas, monospace; }
    .muted { color: #64748b; }

    /* Cover Banner */
    .cover-banner {
      border: 1.5px solid #e2ddd2;
      border-top: 5px solid #e85d1f;
      border-radius: 10px;
      background: linear-gradient(135deg, #fbf9f4 0%, #f4efe4 100%);
      padding: 16px 20px;
      margin-bottom: 14px;
      break-inside: avoid;
    }
    .cover-top { display: flex; justify-content: space-between; align-items: center; gap: 12px; flex-wrap: wrap; }
    .brand-lockup { display: flex; align-items: center; gap: 10px; }
    .brand-mark {
      width: 34px; height: 34px; border-radius: 8px;
      background: #e85d1f; color: #fff;
      display: grid; place-items: center; font-weight: 800; font-size: 16px;
    }
    .brand-name { font-weight: 800; font-size: 15px; letter-spacing: -0.02em; }
    .brand-sub { font-size: 8.5px; letter-spacing: 0.16em; color: #64748b; font-weight: 600; }
    .cover-meta { display: flex; gap: 6px; }
    .pill-dark { background: #1e293b; color: #fff; padding: 3px 9px; border-radius: 999px; font-size: 9px; font-weight: 600; }
    .pill-light { border: 1px solid #cbd5e1; background: #fff; color: #334155; padding: 3px 9px; border-radius: 999px; font-size: 9px; }
    .cover-title { margin: 12px 0 4px; font-size: 22pt; font-weight: 800; letter-spacing: -0.02em; color: #0f172a; line-height: 1.2; }
    .cover-desc { margin: 0; font-size: 9.5pt; color: #475569; }
    .cover-stats {
      margin-top: 12px;
      display: grid;
      grid-template-columns: repeat(4, 1fr);
      gap: 8px;
    }
    .stat-box {
      background: #ffffff;
      border: 1px solid #e2ddd2;
      border-radius: 7px;
      padding: 8px 10px;
    }
    .stat-val { font-size: 14pt; font-weight: 800; color: #0f172a; line-height: 1.15; }
    .stat-val small { font-size: 9pt; color: #64748b; }
    .stat-lbl { font-size: 7.5pt; color: #64748b; margin-top: 2px; }

    /* Slot Budget */
    .budget-card { margin-top: 10px; background: #fff; border: 1px solid #e2ddd2; border-radius: 8px; padding: 10px 12px; }
    .budget-head { display: flex; justify-content: space-between; font-size: 8.5pt; color: #334155; margin-bottom: 5px; }
    .budget-head strong.over { color: #dc2626; }
    .budget-bar { height: 7px; border-radius: 999px; background: #e2e8f0; overflow: hidden; }
    .budget-fill { height: 100%; background: linear-gradient(90deg, #2563eb, #e85d1f); border-radius: 999px; }
    .budget-fill.over { background: #dc2626; }
    .slot-grid { margin-top: 8px; display: grid; grid-template-columns: repeat(4, 1fr); gap: 6px; }
    .slot-pill { border: 1px solid #e2e8f0; border-radius: 6px; padding: 5px 7px; background: #f8fafc; font-size: 7.5pt; }
    .slot-id { font-weight: 800; color: #e85d1f; margin-right: 4px; }
    .slot-name { font-weight: 600; color: #0f172a; display: block; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
    .slot-meta { color: #64748b; font-size: 7pt; }

    /* TOC */
    .toc-section { margin-bottom: 16px; break-inside: avoid; }
    .section-eyebrow { font-size: 8pt; font-weight: 700; letter-spacing: 0.14em; color: #e85d1f; margin-bottom: 6px; }
    .toc-table { width: 100%; border-collapse: collapse; font-size: 8.5pt; }
    .toc-table th { text-align: left; padding: 5px 6px; border-bottom: 1.5px solid #cbd5e1; color: #475569; font-size: 7.5pt; }
    .toc-table td { padding: 4.5px 6px; border-bottom: 1px solid #eef0f3; vertical-align: middle; }
    .en-sub { color: #64748b; font-size: 7.5pt; margin-left: 4px; }
    .cat-dot { display: inline-block; width: 7px; height: 7px; border-radius: 50%; margin-right: 5px; vertical-align: middle; }

    /* Program Card */
    .prog-card {
      border: 1px solid #d8dde4;
      border-left: 4px solid var(--accent);
      border-radius: 9px;
      padding: 12px 14px;
      margin-bottom: 14px;
      background: #ffffff;
      break-inside: avoid;
      page-break-inside: avoid;
    }
    .card-header { display: flex; justify-content: space-between; align-items: flex-start; gap: 10px; flex-wrap: wrap; }
    .card-title-row { display: flex; align-items: flex-start; gap: 9px; }
    .card-index {
      color: #fff; font-weight: 800; font-size: 9.5pt;
      padding: 3px 8px; border-radius: 6px; line-height: 1.3; flex-shrink: 0;
    }
    .card-titles h2 { margin: 0; font-size: 12.5pt; font-weight: 800; color: #0f172a; line-height: 1.25; }
    .card-en { font-size: 8pt; color: #64748b; margin-top: 1px; }
    .card-badges { display: flex; flex-wrap: wrap; gap: 4px; align-items: center; }
    .mode-badge {
      display: inline-block; padding: 1.5px 6px; border-radius: 4px;
      font-size: 7.5pt; font-weight: 700; background: #e0f2fe; color: #0369a1;
    }
    .mode-badge.cmplx { background: #fce7f3; color: #be185d; }
    .bytes-badge {
      padding: 1.5px 6px; border-radius: 4px;
      font-size: 7.5pt; font-weight: 700; background: #1e293b; color: #f8fafc;
    }
    .tag-pill {
      padding: 1.5px 6px; border-radius: 4px;
      font-size: 7.5pt; border: 1px solid #cbd5e1; color: #334155; background: #f8fafc;
    }
    .card-summary { margin: 7px 0 8px; font-size: 9pt; color: #334155; }

    .formula-box {
      background: #f8fafc;
      border: 1px solid #e2e8f0;
      border-radius: 6px;
      padding: 6px 10px;
      margin-bottom: 8px;
      font-size: 9.5pt;
      overflow-x: auto;
    }
    .code-box {
      background: #1a1f27;
      color: #edf2f7;
      border-radius: 7px;
      overflow: hidden;
      margin-bottom: 9px;
    }
    .code-header {
      display: flex; justify-content: space-between;
      padding: 4px 10px;
      background: #12161c;
      border-bottom: 1px solid #2d3748;
      font-size: 7pt; letter-spacing: 0.08em; color: #94a3b8;
    }
    .code-body {
      padding: 7px 10px;
      font-family: "IBM Plex Mono", "SFMono-Regular", Consolas, monospace;
      font-size: 9pt;
      line-height: 1.48;
    }
    .code-line { display: flex; gap: 9px; }
    .ln { color: #64748b; user-select: none; width: 18px; text-align: right; flex-shrink: 0; }
    .src { white-space: pre-wrap; word-break: break-all; }
    .tok-cmd { color: #93c5fd; font-weight: 600; }
    .tok-fn { color: #d8b4fe; }
    .tok-op { color: #fca5a5; font-weight: 700; }

    .io-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 10px; margin-bottom: 8px; }
    .io-col { background: #fbfaf7; border: 1px solid #ebe6dc; border-radius: 6px; padding: 7px 9px; }
    .io-col ul, .guide-list { margin: 4px 0 0 15px; padding: 0; font-size: 8.5pt; color: #1e293b; }
    .io-col li, .guide-list li { margin-bottom: 2px; }
    .block-label { font-size: 7pt; font-weight: 800; letter-spacing: 0.12em; color: #64748b; }

    .keystroke-block { background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 6px; padding: 7px 9px; margin-bottom: 8px; }
    .keycap-row { display: flex; flex-wrap: wrap; align-items: center; gap: 4px; margin-top: 5px; }
    .keycap {
      display: inline-block; padding: 2px 6px; border-radius: 4px;
      border: 1px solid #94a3b8; background: linear-gradient(180deg, #fff, #e2e8f0);
      font-family: "IBM Plex Mono", monospace; font-size: 7.5pt; font-weight: 700; color: #0f172a;
      box-shadow: 0 1px 0 #94a3b8;
    }
    .key-arrow { color: #94a3b8; font-size: 8pt; }

    .example-box { background: #fff7ed; border: 1px solid #fed7aa; border-radius: 6px; padding: 7px 9px; }
    .io-table { width: 100%; border-collapse: collapse; margin-top: 4px; font-size: 8.5pt; }
    .io-table th { width: 82px; text-align: left; color: #9a3412; font-size: 7.5pt; padding: 2px 4px; vertical-align: top; }
    .io-table td { padding: 2px 4px; color: #1e293b; }
    .io-table td.out-val { color: #c2410c; font-weight: 700; }

    .exam-footer {
      margin-top: 16px;
      border-top: 1.5px solid #cbd5e1;
      padding-top: 8px;
      display: flex;
      justify-content: space-between;
      font-size: 7.5pt;
      color: #64748b;
    }
  </style>
</head>
<body>
  <div class="print-toolbar">
    <span><strong>DualCalc A4 程式手冊預覽</strong> · 共 ${entries.length} 款程式（建議勾選「背景圖形」列印或另存 PDF）</span>
    <div style="display:flex;gap:8px;">
      <button class="btn-print" onclick="window.print()">列印 / 另存 A4 PDF</button>
      <button class="btn-close" onclick="window.close()">關閉視窗</button>
    </div>
  </div>
  <div class="sheet-wrap">
    ${coverHtml}
    ${tocHtml}
    ${cardsHtml}
    <footer class="exam-footer">
      <span>DualCalc Studio · HKDSE 考前溫習手冊 (${esc(modelSpec.name)})</span>
      <span>溫馨提示：考前請務必在實體准用計數機核對所有程式、角度模式 (Deg/Rad) 及電池電量。</span>
    </footer>
  </div>
</body>
</html>`;
}

/** Opens the publication-grade A4 handbook for instant print / Save-as-PDF (works cleanly on iPad Safari & Desktop). */
export function openPrintHandbook(entries: HandbookEntry[], opts: HandbookBuildOptions): void {
  if (!entries.length) throw new Error("請先選擇至少一個程式");
  const html = buildPrintableHandbookHtml(entries, opts);
  // Note: do NOT pass "noopener" here — browsers return null for window.open(..., "noopener"),
  // making popup.document.write impossible on about:blank.
  const popup = window.open("", "_blank");
  if (popup) {
    popup.document.open();
    popup.document.write(html);
    popup.document.close();
    popup.focus();
    const triggerPrint = () => {
      try {
        popup.print();
      } catch {
        // User can click the sticky Print button in the preview window
      }
    };
    if (popup.document.fonts?.ready) {
      popup.document.fonts.ready.then(() => setTimeout(triggerPrint, 180)).catch(() => setTimeout(triggerPrint, 350));
    } else {
      setTimeout(triggerPrint, 350);
    }
    return;
  }
  // Popup-blocked fallback (e.g. embedded iPad WebView): print via hidden iframe
  const iframe = document.createElement("iframe");
  iframe.style.cssText = "position:fixed;right:0;bottom:0;width:0;height:0;border:0;";
  document.body.appendChild(iframe);
  const doc = iframe.contentWindow?.document;
  if (doc) {
    doc.open();
    doc.write(html);
    doc.close();
    setTimeout(() => {
      iframe.contentWindow?.focus();
      iframe.contentWindow?.print();
      setTimeout(() => document.body.removeChild(iframe), 1500);
    }, 350);
  }
}

export function downloadTextFile(filename: string, content: string, mime = "text/plain;charset=utf-8"): void {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export function exportEntriesAsTxt(entries: HandbookEntry[], model: ModelId): void {
  const lines = [
    `DualCalc Studio — Casio ${MODELS[model].shortName} 程式純文字備份`,
    `匯出日期：${new Date().toLocaleString("zh-HK")}`,
    `==========================================================`,
    "",
  ];
  entries.forEach((e, idx) => {
    lines.push(`[${e.slot ?? String(idx + 1).padStart(2, "0")}] ${e.nameZh} (${e.nameEn})`);
    lines.push(`模式：${e.runMode} | 容量：${e.bytes} B | 標籤：${e.tags.join(", ")}`);
    if (e.formula) lines.push(`公式：${e.formula}`);
    lines.push(`--- 程式碼 ---`);
    lines.push(e.code);
    lines.push(`--- 單行真機格式 ---`);
    lines.push(e.code.replace(/\r?\n/g, ":"));
    if (e.example) {
      lines.push(`範例輸入：${e.example.input}`);
      lines.push(`範例輸出：${e.example.output}`);
    }
    lines.push("");
  });
  downloadTextFile(`dualcalc-programs-${new Date().toISOString().slice(0, 10)}.txt`, lines.join("\n"));
}

export function exportSlotsJson(calc: Calculator): void {
  const payload = {
    app: "DualCalc Studio",
    version: 2,
    exportedAt: new Date().toISOString(),
    model: calc.state.model,
    programSlots: calc.state.programSlots,
  };
  downloadTextFile(
    `dualcalc-slots-backup-${new Date().toISOString().slice(0, 10)}.json`,
    JSON.stringify(payload, null, 2),
    "application/json;charset=utf-8"
  );
}

export function importSlotsJson(calc: Calculator, raw: string): { ok: boolean; count: number; error?: string } {
  try {
    const parsed = JSON.parse(raw);
    const slots = parsed?.programSlots;
    if (!slots || typeof slots !== "object") return { ok: false, count: 0, error: "JSON 格式不符" };
    let count = 0;
    for (const slot of ["P1", "P2", "P3", "P4"] as ProgramSlot[]) {
      const item = slots[slot];
      if (item && typeof item.code === "string" && item.code.trim()) {
        const res = calc.saveProgram(slot, item.code, item.mode ?? "COMP", item.name, true);
        if (res.ok) count++;
      }
    }
    return { ok: true, count };
  } catch {
    return { ok: false, count: 0, error: "無法解析備份檔案" };
  }
}

export function canonicalProgramCode(code: string): string {
  return programCanonicalCode({ code } as Program);
}
