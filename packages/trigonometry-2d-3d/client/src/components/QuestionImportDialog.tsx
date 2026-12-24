import SolidImageImport from "./SolidImageImport";
import { useEffect, useMemo, useRef, useState } from "react";
import { AlertTriangle, FileText, Loader2, Upload, CheckCircle2 } from "lucide-react";
import { useLang } from "@/contexts/LangContext";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { buildQuestionModel, parseQuestion, type ImportedQuestionModel, type QuestionDraft } from "@/lib/questionImport";
import { openQuestionPDF, questionFileKind, QuestionFileError, readQuestionText, recognizeQuestionImage, type FileProgress, type QuestionPDF } from "@/lib/questionFiles";

export interface QuestionImportDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onApply: (model: ImportedQuestionModel) => void;
}
const EXAMPLES = {
  zh: "三角形 ABC，AB=3cm，BC=4cm，CA=5cm，∠ABC=90°。直角柱，高=5cm。",
  en: "Triangle ABC: AB=3cm, BC=4cm, CA=5cm, angle ABC=90°. Right prism, height=5cm.",
};
const JSON_EXAMPLE = JSON.stringify({ version: 1, labels: ["A", "B", "C", "D"], shape: "rectangle", sides: { AB: 6, BC: 4 }, solidType: "prism", rightSolid: true, height: 5 }, null, 2);

function BasePreview({ draft, model, symbolic, emptyText }: { draft: QuestionDraft; model: ImportedQuestionModel | null; symbolic: boolean; emptyText: string }) {
  const points = model?.points ?? [];
  if (points.length < 3 || symbolic) return <div className="qi-empty-preview"><FileText className="mb-3 size-9 text-slate-400" /><p>{emptyText}</p><p className="mt-2 font-mono text-slate-500">{draft.labels.join(" → ")}</p></div>;
  const minX = Math.min(...points.map(p => p.x)), maxX = Math.max(...points.map(p => p.x));
  const minY = Math.min(...points.map(p => p.y)), maxY = Math.max(...points.map(p => p.y));
  const scale = Math.min(270 / Math.max(1e-8, maxX - minX), 155 / Math.max(1e-8, maxY - minY));
  const mapped = points.map(p => ({ ...p, sx: 180 + (p.x - (minX + maxX) / 2) * scale, sy: 110 - (p.y - (minY + maxY) / 2) * scale }));
  return <svg viewBox="0 0 360 225" role="img" aria-label={draft.labels.join("")} className="h-56 w-full rounded-xl bg-white">
    <polygon points={mapped.map(p => `${p.sx},${p.sy}`).join(" ")} fill="#e0f2fe" stroke="#0284c7" strokeWidth="2.5" />
    {mapped.map((p, i) => <g key={p.label}><circle cx={p.sx} cy={p.sy} r="4" fill="#0f172a" /><text x={p.sx + (p.sx < 180 ? -13 : 12)} y={p.sy + (p.sy < 110 ? -11 : 19)} textAnchor="middle" fill="#0f172a" fontSize="14" fontWeight="bold">{p.label}</text><text x={(p.sx + mapped[(i + 1) % mapped.length].sx) / 2} y={(p.sy + mapped[(i + 1) % mapped.length].sy) / 2 - 7} fill="#0369a1" textAnchor="middle" fontSize="11">{draft.sides[i]}</text></g>)}
  </svg>;
}

export default function QuestionImportDialog({ open, onOpenChange, onApply }: QuestionImportDialogProps) {
  const { lang } = useLang();
  const l = (zh: string, en: string) => lang === "zh" ? zh : en;
  const [mode, setMode] = useState<"local" | "image">("local");
  const [text, setText] = useState("");
  const [draft, setDraft] = useState<QuestionDraft | null>(null);
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState<FileProgress | null>(null);
  const [error, setError] = useState<{ zh: string; en: string } | null>(null);
  const [notice, setNotice] = useState("");
  const [pdfPages, setPdfPages] = useState(0);
  const [page, setPage] = useState("1");
  const [fileName, setFileName] = useState("");
  const controller = useRef<AbortController | null>(null);
  const pdf = useRef<QuestionPDF | null>(null);
  const sequence = useRef(0);
  const preview = useMemo(() => draft ? buildQuestionModel(draft) : null, [draft]);

  const disposePDF = () => { const current = pdf.current; pdf.current = null; if (current) void current.dispose().catch(() => {}); setPdfPages(0); };
  const cancel = () => { sequence.current++; controller.current?.abort(); controller.current = null; setBusy(false); setProgress(null); setNotice(l("已取消。", "Cancelled.")); };
  useEffect(() => {
    if (!open) {
      sequence.current++; controller.current?.abort(); controller.current = null;
      const current = pdf.current; pdf.current = null; if (current) void current.dispose().catch(() => {});
      setText(""); setDraft(null); setBusy(false); setProgress(null); setError(null); setNotice(""); setPdfPages(0); setPage("1"); setFileName("");
    }
  }, [open]);
  useEffect(() => () => { controller.current?.abort(); const current = pdf.current; if (current) void current.dispose().catch(() => {}); }, []);

  const readError = (e: unknown) => {
    if (e instanceof DOMException && e.name === "AbortError") return;
    setError(e instanceof QuestionFileError ? e : { zh: "無法讀取檔案。請重試或貼上文字。", en: "Could not read this file. Retry or paste text." });
  };
  const acceptText = (value: string, info = "") => { setText(value); setDraft(parseQuestion(value)); setNotice(info); };
  const loadFile = async (file: File) => {
    cancel(); disposePDF(); setDraft(null); setText(""); setError(null); setNotice(""); setFileName(file.name); setPage("1");
    const id = ++sequence.current, abort = new AbortController(); controller.current = abort;
    setBusy(true); setProgress({ stage: "reading", progress: 0 });
    try {
      const kind = questionFileKind(file);
      if (kind === "pdf") {
        const document = await openQuestionPDF(file, p => { if (id === sequence.current) setProgress(p); }, abort.signal);
        if (id !== sequence.current) { await document.dispose(); return; }
        pdf.current = document; setPdfPages(document.pageCount);
        setNotice(l("請選擇一頁並點選「讀取所選頁」。不會自動讀取整份文件。", "Choose one page and click Read selected page. The full document is never automatically processed."));
      } else {
        const value = kind === "image" ? await recognizeQuestionImage(file, p => { if (id === sequence.current) setProgress(p); }, abort.signal) : await readQuestionText(file, abort.signal);
        if (id === sequence.current) acceptText(value, kind === "image" ? l("OCR 完成。請核對字母、數字、角度與符號；可在原文或預覽中修改。", "OCR complete. Check letters, numbers, angles and symbols; edit the text or preview.") : l("檔案文字已讀取。請確認只包含一題。", "Text loaded. Confirm it contains only one question."));
      }
    } catch (e) { if (id === sequence.current) readError(e); }
    finally { if (id === sequence.current) { setBusy(false); setProgress(null); controller.current = null; } }
  };
  const readPage = async () => {
    const document = pdf.current; if (!document) return;
    controller.current?.abort(); const abort = new AbortController(); controller.current = abort; const id = ++sequence.current;
    setBusy(true); setError(null); setProgress({ stage: "reading", progress: 0 });
    try {
      const value = await document.readPage(Number(page), abort.signal);
      if (id === sequence.current) acceptText(value, l(`僅讀取第 ${page} 頁。請刪除其他題目，再重新解析。`, `Only page ${page} was read. Remove other questions, then parse again.`));
    } catch (e) { if (id === sequence.current) readError(e); }
    finally { if (id === sequence.current) { setBusy(false); setProgress(null); controller.current = null; } }
  };
  const edit = <K extends keyof QuestionDraft>(key: K, value: QuestionDraft[K]) => setDraft(current => current ? { ...current, [key]: value } : current);
  const statusText = preview?.status === "numeric" ? l("可建立數值底面模型", "Numeric base model ready") : preview?.status === "symbolic" ? l("符號條件，未求出數值模型", "Symbolic conditions — no solved numeric model") : preview?.status === "invalid" ? l("請修正矛盾或不支援的條件", "Fix conflicting or unsupported conditions") : l("底面不唯一，僅可匯入條件", "No unique base — constraints only");
  const apply = () => { if (!draft || busy) return; const validated = buildQuestionModel(draft); if (!validated.model) return; onApply(validated.model); onOpenChange(false); };

  return <Dialog open={open} onOpenChange={onOpenChange}>
    <DialogContent className="question-import-dialog flex w-[calc(100%-1rem)] max-h-[92dvh] flex-col gap-0 overflow-hidden border-[#263554] bg-[#0f1629] p-0 text-[#e8f0ff] sm:max-w-4xl">
      <style>{`.question-import-dialog .qi-input{background:#1a2540;color:#e8f0ff;border-color:#2e4070}.question-import-dialog .qi-input:focus-visible{border-color:#00d4ff;outline-color:#00d4ff}.question-import-dialog .qi-label{display:block;font-size:12px;color:#acbddb;margin-bottom:5px}.question-import-dialog .qi-empty-preview{display:flex;min-height:225px;flex-direction:column;align-items:center;justify-content:center;border-radius:12px;background:white;color:#334155;padding:24px;text-align:center;font-size:13px}.question-import-dialog .qi-panel{border:1px solid #263554;border-radius:12px;padding:16px;background:#141d35}.question-import-dialog input[type=file]::file-selector-button{background:#1a2540;color:#e8f0ff;border:1px solid #2e4070;border-radius:6px;padding:6px 10px;margin-right:12px;cursor:pointer}.question-import-dialog button:focus-visible{outline:2px solid #00d4ff;outline-offset:2px}`}</style>
      <DialogHeader className="shrink-0 border-b border-[#263554] px-5 pb-4 pt-5 text-left">
        <DialogTitle className="flex items-center gap-2 pr-6 text-xl"><Upload className="size-5 text-[#00d4ff]" />{l("匯入幾何題目", "Import a geometry question")}</DialogTitle>
        <DialogDescription className="leading-relaxed text-[#acbddb]">{l("文字／本機 OCR 或幾何圖片 → 核對條件 → 驗證後建立模型。相片辨識只支援一個三角形、直柱或支援的錐體；AI 可用狀態見圖片分頁。", "Text/local OCR or geometry image → review conditions → validated model. Photo recognition supports one triangle, right prism or supported pyramid; AI availability is shown in the image tab.")}</DialogDescription>
      </DialogHeader>
      <div className="min-h-0 flex-1 overflow-y-auto px-4 py-4 sm:px-5">
        <div className="mb-4 flex flex-wrap gap-2" role="group" aria-label={l("導入模式", "Import mode")}>
          <Button variant={mode === "local" ? "default" : "outline"} size="sm" aria-pressed={mode === "local"} disabled={busy} onClick={() => setMode("local")}>{l("文字／本機 OCR／PDF", "Text / local OCR / PDF")}</Button>
          <Button variant={mode === "image" ? "default" : "outline"} size="sm" aria-pressed={mode === "image"} disabled={busy} onClick={() => setMode("image")}>{l("幾何圖片辨識", "Geometry image recognition")}</Button>
        </div>
        {mode === "image" ? <SolidImageImport onApply={model => { onApply(model); onOpenChange(false); }} /> : <>
        <div className="mb-4 rounded-lg border border-[#00d4ff]/20 bg-[#00d4ff]/5 p-3 text-xs leading-relaxed text-[#acbddb]">
          {l("題目資料只在此瀏覽器處理，不上傳、不儲存。OCR 首次需要網路下載辨識模組及英／繁中語言資料。手寫數學、圖形線條及僅靠圖示的幾何條件不會被可靠解讀。", "Question data is processed only in this browser, not uploaded or stored. OCR downloads its engine and English/Traditional Chinese language data over the network. Handwritten math, diagram lines and diagram-only geometry are not reliably interpreted.")}
        </div>
        <div className="grid gap-4 md:grid-cols-2">
          <section className="qi-panel space-y-3">
            <h3 className="text-sm font-semibold text-[#00d4ff]">{l("1 · 貼上文字或選擇檔案", "1 · Paste text or choose a file")}</h3>
            <label className="qi-label" htmlFor="qi-file">{l("一次一題 · 上限 10 MB", "One question at a time · maximum 10 MB")}</label>
            <Input id="qi-file" type="file" accept=".txt,.json,.png,.jpg,.jpeg,.webp,.pdf" className="qi-input h-auto py-2 text-xs" disabled={busy} onChange={e => { const file = e.target.files?.[0]; e.target.value = ""; if (file) void loadFile(file); }} />
            {fileName && <p className="break-all text-xs text-[#acbddb]">{fileName}</p>}
            {pdfPages > 0 && <div className="rounded-lg border border-[#263554] p-3">
              <label className="qi-label" htmlFor="qi-page">{l(`PDF 頁碼（共 ${pdfPages} 頁）`, `PDF page (${pdfPages} pages total)`)}</label>
              <div className="flex items-center gap-2"><Input id="qi-page" type="number" min={1} max={pdfPages} value={page} disabled={busy} className="qi-input w-20" onChange={e => setPage(e.target.value)} /><Button size="sm" variant="outline" disabled={busy} onClick={() => void readPage()}>{l("讀取所選頁", "Read selected page")}</Button></div>
              <p className="mt-2 text-xs text-[#acbddb]">{l("只提取文字層。掃描 PDF 請上傳該題截圖；一頁多題請刪除其他題。", "Text layer only. For scanned PDFs upload a screenshot; remove other questions on the page.")}</p>
            </div>}
            {busy && <div role="status" aria-live="polite" className="space-y-2"><div className="flex items-center justify-between gap-2 text-xs"><span className="flex items-center gap-2"><Loader2 className="size-4 animate-spin text-[#00d4ff]" />{progress?.stage === "recognizing" ? l("圖片文字辨識中", "Recognizing image text") : progress?.stage === "language" ? l("下載語言資料中", "Downloading language data") : l("載入／讀取中", "Loading / reading")} {Math.round((progress?.progress ?? 0) * 100)}%</span><Button size="sm" variant="outline" onClick={cancel}>{l("取消", "Cancel")}</Button></div><progress className="h-1.5 w-full accent-[#00d4ff]" value={progress?.progress ?? 0} max={1} /></div>}
            {notice && <p role="status" className="text-xs leading-relaxed text-[#ffb800]">{notice}</p>}
            {error && <p role="alert" className="rounded-md border border-rose-400/40 bg-rose-400/10 p-3 text-xs text-rose-200">{lang === "zh" ? error.zh : error.en}</p>}
            <label className="qi-label" htmlFor="qi-text">{l("題目原文（可修正 OCR）", "Question text (correct OCR here)")}</label>
            <Textarea id="qi-text" className="qi-input min-h-48 font-mono text-xs leading-relaxed" maxLength={100000} placeholder={EXAMPLES[lang]} value={text} disabled={busy} onChange={e => { setText(e.target.value); setDraft(null); setError(null); }} />
            <div className="flex flex-wrap gap-2"><Button className="bg-[#00d4ff] text-[#0f1629] hover:bg-[#5ee5ff]" size="sm" disabled={busy || !text.trim()} onClick={() => { setDraft(parseQuestion(text)); setError(null); }}>{l("解析並預覽", "Parse & preview")}</Button><Button size="sm" variant="outline" disabled={busy} onClick={() => acceptText(EXAMPLES[lang])}>{l("文字範例", "Text example")}</Button><Button size="sm" variant="outline" disabled={busy} onClick={() => acceptText(JSON_EXAMPLE)}>{l("JSON 範例", "JSON example")}</Button></div>
            <p className="text-xs leading-relaxed text-[#acbddb]">{l("格式：三角形 ABC / rectangle ABCD，AB=3，∠ABC=90°，A(0,0)，高=5，k=2。長度請使用同一單位。一般錐體還需要錐頂位置，不能只靠高度確定。", "Notation: triangle ABC / rectangle ABCD, AB=3, angle ABC=90°, A(0,0), height=5, k=2. Use one length unit. A general pyramid also needs its apex position; height alone is insufficient.")}</p>
          </section>
          <section className="qi-panel space-y-3">
            <h3 className="text-sm font-semibold text-[#00d4ff]">{l("2 · 確認條件與模型", "2 · Review conditions & model")}</h3>
            {!draft ? <div className="qi-empty-preview"><FileText className="mb-3 size-9 text-slate-400" /><p>{l("貼上一題或選擇檔案，解析後在此確認。", "Paste one question or choose a file, then review it here.")}</p></div> : <>
              <div className={`flex items-start gap-2 rounded-lg border p-3 text-xs leading-relaxed ${preview?.status === "numeric" ? "border-emerald-400/30 bg-emerald-400/10 text-emerald-200" : "border-amber-400/30 bg-amber-400/10 text-amber-100"}`}>
                {preview?.status === "numeric" ? <CheckCircle2 className="size-4 shrink-0" /> : <AlertTriangle className="size-4 shrink-0" />}<div><strong>{statusText}</strong>{preview?.baseOnly && <p className="mt-1">{l("本次僅匯入底面，不建立立體。", "This import is base-only, not a solid.")}</p>}{preview?.model?.solidType && <p className="mt-1">{l("同時建立", "Also builds a")} {preview.model.solidType === "prism" ? l("直柱", "right prism") : l("錐體", "pyramid")} · h={preview.model.height}</p>}</div>
              </div>
              <BasePreview draft={draft} model={preview?.model ?? null} symbolic={preview?.status === "symbolic"} emptyText={l("沒有已求解的數值圖形。請補充條件或指定 k；不顯示虛構底面。", "No solved numeric shape. Add conditions or specify k; no invented base is displayed.")} />
              <p className="text-xs text-[#acbddb]">{l("頂點順序", "Vertex order")}: <span className="font-mono text-[#ffb800]">{draft.labels.join(" → ") || "—"}</span>{draft.points.length > 0 && <> · {l("明確座標", "Explicit coordinates")}</>}</p>
              <div className="grid grid-cols-2 gap-2">{draft.labels.map((label, i) => <div key={`${label}-${i}`} className="grid grid-cols-2 gap-2"><label><span className="qi-label">{label}{draft.labels[(i + 1) % draft.labels.length]}</span><Input className="qi-input h-8 font-mono text-xs" aria-label={`${label}${draft.labels[(i + 1) % draft.labels.length]}`} value={draft.sides[i] ?? ""} maxLength={120} onChange={e => { const values = [...draft.sides]; values[i] = e.target.value; edit("sides", values); }} /></label><label><span className="qi-label">∠{label} (°)</span><Input className="qi-input h-8 font-mono text-xs" aria-label={`angle ${label}`} value={draft.angles[i] ?? ""} maxLength={120} onChange={e => { const values = [...draft.angles]; values[i] = e.target.value; edit("angles", values); }} /></label></div>)}</div>
              <div className="grid grid-cols-2 gap-3"><label><span className="qi-label">{l("高度（留空 = 未指定）", "Height (blank = unspecified)")}</span><Input className="qi-input h-8 font-mono text-xs" value={draft.heightExpression} maxLength={120} onChange={e => edit("heightExpression", e.target.value)} /></label><label><span className="qi-label">{l("k（留空 = 符號）", "k (blank = symbolic)")}</span><Input className="qi-input h-8 font-mono text-xs" value={draft.parameterK} maxLength={40} onChange={e => edit("parameterK", e.target.value)} /></label></div>
              {draft.points.length > 0 && <details className="text-xs text-[#acbddb]"><summary className="cursor-pointer">{l("座標（在原文修改）", "Coordinates (edit in source text)")}</summary><p className="mt-2 break-words font-mono">{draft.points.map(p => `${p.label}(${p.x}, ${p.y}${p.z !== undefined ? `, ${p.z}` : ""})`).join(" · ")}</p></details>}
              {preview && preview.issues.length > 0 && <ul className="space-y-2" aria-live="polite">{preview.issues.map((item, i) => <li key={`${item.code}-${i}`} className={`flex gap-2 text-xs leading-relaxed ${item.severity === "error" ? "text-rose-200" : "text-[#ffcf66]"}`}><AlertTriangle className="mt-0.5 size-3.5 shrink-0" /><span>{lang === "zh" ? item.zh : item.en}</span></li>)}</ul>}
              <p className="text-xs text-[#acbddb]">{l("預覽欄位即時重新驗證。若原文有重複矛盾或未知標籤，請修改原文並重新解析。", "Preview fields are revalidated immediately. For conflicting duplicates or unknown labels, correct the source and parse again.")}</p>
            </>}
          </section>
        </div>
        </>}
      </div>
      <DialogFooter className="shrink-0 border-t border-[#263554] bg-[#0f1629] px-5 py-3 sm:items-center">
        <p className="mr-auto text-xs text-[#acbddb]">{l("確認後才替換目前模型。", "Current model changes only after confirmation.")}</p><Button variant="outline" onClick={() => onOpenChange(false)}>{l("關閉", "Close")}</Button>{mode === "local" && <Button className="bg-[#00d4ff] text-[#0f1629] hover:bg-[#5ee5ff]" disabled={busy || !preview?.model} onClick={apply}>{preview?.status === "numeric" ? l("確認並建立模型", "Confirm & build model") : l("僅匯入條件（無數值模型）", "Import conditions only (no numeric model)")}</Button>}
      </DialogFooter>
    </DialogContent>
  </Dialog>;
}
