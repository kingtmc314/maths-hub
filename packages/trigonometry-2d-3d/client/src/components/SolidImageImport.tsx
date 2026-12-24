import { useEffect, useMemo, useRef, useState } from "react";
import { Camera, ImagePlus, Loader2, AlertTriangle, Box, Plus, Trash2, ScanEye } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useLang } from "@/contexts/LangContext";
import { trpc } from "@/lib/trpc";
import { solidImageAnalysisSchema, type SolidImageAnalysis } from "@shared/solidImage";
import { reconstructSolidImage } from "@/lib/solidImageReconstruction";
import { prepareSolidImage, type PreparedSolidImage } from "@/lib/solidImageFile";
import { QuestionFileError } from "@/lib/questionFiles";
import { evaluateQuestionExpression, type ImportedQuestionModel } from "@/lib/questionImport";
import { computeSolid } from "@/lib/geometry";
import SolidViewer, { type SolidViewerHandle } from "./SolidViewer";
import BaseCanvas2D from "./BaseCanvas2D";
import KaTeXRenderer from "./KaTeXRenderer";
import { solvePolygon } from "@/lib/solver";

const HIGHLIGHTS: number[] = [];
const staticMode = Boolean(import.meta.env.VITE_STATIC_MODE);
const blankAnalysis = (): SolidImageAnalysis => ({
  version: 1, solidKind: "unknown", baseShape: "unknown", baseLabels: [], topLabels: [],
  apexLabel: null, rightPrism: false, apexLocation: "unknown", apexFootLabel: null,
  height: null, parameterK: "", layoutEvidence: "Manual annotation / 使用者手動標註", layoutConfidence: 1,
  lengths: [], angles: [], relations: [], dashedEdges: [], warnings: [],
});
const splitLabels = (s: string) => s.trim() ? s.toUpperCase().replace(/′/g, "'").split(/[\s,，→]+/) : [];

export default function SolidImageImport({ onApply }: { onApply: (model: ImportedQuestionModel) => void }) {
  const { lang } = useLang();
  const l = (zh: string, en: string) => lang === "zh" ? zh : en;
  const [image, setImage] = useState<PreparedSolidImage | null>(null);
  const [fileName, setFileName] = useState("");
  const [data, setData] = useState<SolidImageAnalysis | null>(null);
  const [origin, setOrigin] = useState<"manual" | "ai">("manual");
  const [consent, setConsent] = useState(false);
  const [reviewed, setReviewed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const sequence = useRef(0);
  const viewer = useRef<SolidViewerHandle>(null);
  const upload = useRef<HTMLInputElement>(null);
  const camera = useRef<HTMLInputElement>(null);
  const capability = trpc.solidVision.status.useQuery(undefined, { enabled: !staticMode, retry: false, staleTime: 60_000, refetchOnWindowFocus: false });
  const analyze = trpc.solidVision.analyze.useMutation({ retry: false });
  const available = !staticMode && capability.data?.available === true;
  const paused = capability.data?.reason === "paused";
  const reconstruction = useMemo(() => data ? reconstructSolidImage(data, { confirmed: reviewed }) : null, [data, reviewed]);
  const model = reconstruction?.model ?? null;
  const solid = useMemo(() => model?.solidType && model.height !== null ? computeSolid(model.points, model.solidType, model.height, model.apexLabel, model.apexOverride, model.topLabels) : null, [model]);
  const triangle = data?.solidKind === "triangle" && model?.solidType === null && model.height === null && model.mode === "constraints" && model.points.length === 3 ? model : null;
  const triangleSteps = useMemo(() => triangle ? solvePolygon(triangle.vertexLabels ?? triangle.points.map(p => p.label), triangle.sideExpressions.map(v => evaluateQuestionExpression(v, triangle.parameterK)), triangle.angleExpressions.map(v => evaluateQuestionExpression(v, triangle.parameterK))) : null, [triangle]);
  const verified = Boolean(triangle || (model?.solidType && solid));
  useEffect(() => () => { sequence.current++; }, []);

  const chooseFile = async (file: File) => {
    const id = ++sequence.current;
    setBusy(true); setError(""); setNotice(""); setData(null); setImage(null); setReviewed(false); setConsent(false); setFileName(file.name);
    try { const prepared = await prepareSolidImage(file); if (id === sequence.current) setImage(prepared); }
    catch (e) { if (id === sequence.current) setError(e instanceof QuestionFileError ? l(e.zh, e.en) : l("讀取圖片失敗。", "Could not read this image.")); }
    finally { if (id === sequence.current) setBusy(false); }
  };
  const runAnalysis = async () => {
    if (!image || !available || !consent || busy || analyze.isPending) return;
    const id = ++sequence.current;
    setBusy(true); setError(""); setNotice(""); setData(null); setReviewed(false);
    try {
      const result = await analyze.mutateAsync({ imageDataUrl: image.dataUrl, language: lang, consent: true });
      if (id === sequence.current) { setData(solidImageAnalysisSchema.parse(result)); setOrigin("ai"); setNotice(l("分析結果是候選條件，不是已證實的幾何事實。請逐項對照原圖。", "Analysis produces candidate conditions, not proven geometry. Check each item against the image.")); }
    } catch (e) { if (id === sequence.current) setError(e instanceof Error ? e.message : l("圖片分析失敗，未建立模型。", "Image analysis failed; no model was built.")); }
    finally { if (id === sequence.current) setBusy(false); }
  };
  const edit = <K extends keyof SolidImageAnalysis>(key: K, value: SolidImageAnalysis[K]) => {
    setData(current => current ? { ...current, [key]: value } : null); setReviewed(false);
  };
  const updateRow = (kind: "lengths" | "angles" | "relations", index: number, values: Record<string, unknown>) => {
    setData(current => current ? { ...current, [kind]: current[kind].map((row, i) => i === index ? { ...row, ...values, evidence: l("使用者修正", "User edited"), confidence: 1 } : row) } as SolidImageAnalysis : null); setReviewed(false);
  };
  const removeRow = (kind: "lengths" | "angles" | "relations", index: number) => { if (data) edit(kind, data[kind].filter((_, i) => i !== index) as never); };
  const field = (title: string, value: string, change: (v: string) => void, placeholder = "") => <label className="min-w-0"><span className="qi-label">{title}</span><Input aria-label={title} className="qi-input h-8 font-mono text-xs" value={value} maxLength={120} placeholder={placeholder} onChange={e => change(e.target.value)} /></label>;
  const selectClass = "qi-input h-9 w-full rounded-md border px-2 text-xs";
  const unavailable = staticMode ? l("GitHub Pages 為靜態版，沒有 AI 後端。可在此本機手動標註；AI 分析須使用全端版。", "GitHub Pages is static and has no AI backend. Manual annotation stays local; AI analysis requires the full-stack version.") : capability.isFetching ? l("正在檢查圖片模型…", "Checking vision model availability…") : capability.data?.reason === "not-configured" ? l("本站尚未設定 AI 圖片服務；目前可在本機手動標註條件。", "This site's AI image service is not configured; manual annotation remains available locally.") : capability.data?.reason === "no-vision-model" ? l("目前模型目錄沒有可用的圖片模型；AI 看圖停用，可在本機手動標註。", "The model catalog has no available vision model; AI image analysis is disabled. Manual annotation remains local.") : l("無法確認圖片模型可用性，AI 看圖暫停。可稍後重試或在本機手動標註。", "Vision model availability could not be verified; AI image analysis is disabled. Retry later or annotate locally.");

  return <div className="space-y-4" data-testid="solid-image-import">
    <div className="rounded-lg border border-[#ffb800]/30 bg-[#ffb800]/5 p-3 text-xs leading-relaxed text-[#ffcf66]" role="status">
      <strong className="flex items-center gap-2"><ScanEye className="size-4" />{available ? l("AI 看圖已啟用", "AI image analysis enabled") : paused ? l("AI 看圖已暫停", "AI image analysis paused") : l("AI 看圖未啟用", "AI image analysis disabled")}</strong>
      {available && capability.data?.model && <p className="mt-1 break-all font-mono">{l("模型", "Model")}: {capability.data.model}</p>}
      <p className="mt-1">{available ? l("一次辨識一個三角形、直柱或支援的錐體。擷取頂點、邊長、角、垂直／平行與虛線，依明示條件重建，不把透視比例當長度；不支援任意幾何圖。", "Recognize one triangle, right prism or supported pyramid at a time. Extract labels, lengths, angles, perpendicular/parallel marks and dashed edges, then reconstruct from explicit constraints—not perspective proportions. Arbitrary geometry is not supported.") : paused ? l("目前只提供本機圖片預覽與手動標註，不上傳圖片或呼叫 AI。OCR、PDF 與計算功能不受影響。", "Only local image preview and manual annotation are available. Images are not uploaded and AI is not called. OCR, PDF and calculations are unaffected.") : unavailable}</p>
      {!staticMode && !available && !paused && <Button variant="outline" size="sm" className="mt-2" disabled={capability.isFetching} onClick={() => void capability.refetch()}>{l("重新檢查模型", "Check models again")}</Button>}
    </div>
    <div className="grid gap-4 md:grid-cols-2">
      <section className="qi-panel space-y-3">
        <h3 className="text-sm font-semibold text-[#00d4ff]">{l("1 · 題目圖片", "1 · Question image")}</h3>
        <input ref={upload} data-testid="solid-image-file" type="file" accept="image/png,image/jpeg,image/webp" className="hidden" onChange={e => { const f = e.target.files?.[0]; e.target.value = ""; if (f) void chooseFile(f); }} />
        <input ref={camera} data-testid="solid-image-camera" type="file" accept="image/png,image/jpeg,image/webp" capture="environment" className="hidden" onChange={e => { const f = e.target.files?.[0]; e.target.value = ""; if (f) void chooseFile(f); }} />
        <div className="flex flex-wrap gap-2"><Button variant="outline" size="sm" disabled={busy || analyze.isPending} onClick={() => upload.current?.click()}><ImagePlus className="mr-1 size-4" />{l("選擇圖片／相簿", "Choose image / photos")}</Button><Button variant="outline" size="sm" disabled={busy || analyze.isPending} onClick={() => camera.current?.click()}><Camera className="mr-1 size-4" />{l("拍攝題目", "Photograph question")}</Button></div>
        <p className="text-xs leading-relaxed text-[#acbddb]">{l("PNG／JPEG／WEBP · 原圖 ≤10 MB。請保留完整頂點、條件及題目文字，一次只選一題。HEIC 請轉成 JPEG 或截圖。", "PNG/JPEG/WEBP · original ≤10 MB. Include all vertices, conditions and question text; one question at a time. Convert HEIC to JPEG or take a screenshot.")}</p>
        {image ? <><div className="max-h-80 overflow-auto rounded-lg bg-white p-2"><img src={image.dataUrl} alt={l("待核對的幾何題目圖片", "Geometry question image to review")} className="h-auto w-full object-contain" /></div><p className="break-all font-mono text-xs text-[#acbddb]">{fileName} · {image.width}×{image.height}</p></> : <div className="qi-empty-preview"><ImagePlus className="mb-3 size-9" />{l("選一題清晰的三角形、直柱或支援的錐體圖片", "Choose one clear triangle, right-prism or supported-pyramid image")}</div>}
        <div className="rounded-lg border border-[#263554] p-3 text-xs leading-relaxed text-[#acbddb]">
          <p>{available ? l("選圖只作本機預覽。只有勾選同意並按「AI 分析圖片」後，壓縮圖片才會經本站伺服器上傳至 Vercel AI Gateway 及 Google Gemini，消耗本站 AI 額度。應用程式不儲存圖片；供應商的資料處理政策仍適用。AI 不保證 100% 正確，必須對照原圖核對。", "Choosing an image only previews it locally. Only after consent and clicking AI analyze image is the compressed image uploaded via this site's server to Vercel AI Gateway and Google Gemini, consuming the site's AI quota. The app does not store images; provider data-processing policies apply. AI is not guaranteed to be 100% accurate; verify against the original image.") : l("圖片只在本機處理及預覽，不會傳送至 AI。請手動輸入明示的邊長、角度與幾何條件，再核對及套用模型。", "Images are processed and previewed locally, not sent to AI. Manually enter explicit lengths, angles and geometric conditions, then review and apply the model.")}</p>
          <label className="mt-3 flex items-start gap-2"><input type="checkbox" className="mt-0.5 accent-[#00d4ff]" checked={consent} disabled={!available || busy} onChange={e => setConsent(e.target.checked)} /><span>{l("我同意把此題圖片傳送給 AI 分析", "I consent to sending this question image for AI analysis")}</span></label>
        </div>
        <div className="flex flex-wrap gap-2"><Button size="sm" className="bg-[#00d4ff] text-[#0f1629] hover:bg-[#5ee5ff]" disabled={!image || !available || !consent || busy || analyze.isPending} onClick={() => void runAnalysis()}><ScanEye className="mr-1 size-4" />{l("AI 分析圖片", "AI analyze image")}</Button><Button size="sm" variant="outline" disabled={!image || busy || analyze.isPending} onClick={() => { setData(blankAnalysis()); setOrigin("manual"); setReviewed(false); setNotice(l("手動模式：以下資料由你輸入，並非 AI／OCR 識別結果。", "Manual mode: the fields below are your input, not AI/OCR recognition.")); }}>{l("手動標註圖片條件", "Annotate conditions manually")}</Button></div>
        {busy && <p role="status" className="flex items-center gap-2 text-xs text-[#00d4ff]"><Loader2 className="size-4 animate-spin" />{analyze.isPending ? l("正在分析，請稍候…", "Analyzing; please wait…") : l("正在本機處理圖片…", "Preparing image locally…")}<Button variant="outline" size="sm" onClick={() => { sequence.current++; setBusy(false); setNotice(l("已停止接收結果。已送出的 AI 工作可能仍在執行及計費。", "Result discarded. An already-sent AI request may still run and use credits.")); }}>{l("停止接收", "Discard result")}</Button></p>}
        {notice && <p role="status" className="text-xs leading-relaxed text-[#ffcf66]">{notice}</p>}
        {error && <p role="alert" className="rounded-lg border border-rose-400/40 p-3 text-xs text-rose-200">{error}</p>}
      </section>
      <section className="qi-panel space-y-3">
        <h3 className="text-sm font-semibold text-[#00d4ff]">{l("2 · 核對條件與幾何模型", "2 · Review conditions & geometry")}</h3>
        {!data ? <div className="qi-empty-preview"><Box className="mb-3 size-9" />{l("分析或手動標註後，在此逐項核對。未有完整條件，不顯示猜測的模型。", "Analyze or annotate, then review here. No guessed model is displayed without complete conditions.")}</div> : <>
          <p className="rounded-lg bg-[#00d4ff]/5 p-2 text-xs text-[#acbddb]">{origin === "manual" ? l("手動標註 · 未作圖像辨識", "Manual annotation · no image recognition performed") : l("AI 候選 · 必須對照原圖", "AI candidate · check against the original")}</p>
          <div className="grid grid-cols-2 gap-3"><label><span className="qi-label">{l("幾何種類", "Geometry type")}</span><select aria-label={l("幾何種類", "Geometry type")} className={selectClass} value={data.solidKind} onChange={e => {
            const kind = e.target.value as SolidImageAnalysis["solidKind"];
            // Do not silently erase solid-only fields when correcting AI topology.
            setData(current => current ? { ...current, solidKind: kind, ...(kind === "triangle" && origin === "manual" && current.solidKind === "unknown" ? { baseShape: "triangle" as const } : {}) } : null);
            setReviewed(false);
          }}><option value="unknown">{l("未確定", "Unknown")}</option><option value="triangle">{l("三角形（2D）", "Triangle (2D)")}</option><option value="prism">{l("柱體", "Prism")}</option><option value="pyramid">{l("錐體", "Pyramid")}</option></select></label><label><span className="qi-label">{l(data.solidKind === "triangle" ? "圖形種類" : "底面種類", data.solidKind === "triangle" ? "Shape" : "Base shape")}</span><select aria-label={l("圖形／底面種類", "Shape / base shape")} className={selectClass} value={data.baseShape} onChange={e => edit("baseShape", e.target.value as SolidImageAnalysis["baseShape"])}><option value="unknown">{l("未確定", "Unknown")}</option><option value="triangle">{l("三角形", "Triangle")}</option><option value="rectangle">{l("長方形", "Rectangle")}</option><option value="square">{l("正方形", "Square")}</option><option value="polygon">{l("一般多邊形（待補充）", "General polygon (needs information)")}</option></select></label></div>
          {field(l(data.solidKind === "triangle" ? "三角形頂點順序" : "底面頂點順序", data.solidKind === "triangle" ? "Triangle vertex order" : "Base vertex order"), data.baseLabels.join(","), v => edit("baseLabels", splitLabels(v)), data.solidKind === "triangle" ? "A,B,C" : "A,B,C,D")}
          {data.solidKind === "prism" && <>{field(l("對應上頂點順序", "Corresponding upper vertices"), data.topLabels.join(","), v => edit("topLabels", splitLabels(v)), "E,F,G,H")}<label className="flex items-start gap-2 text-xs text-[#acbddb]"><input type="checkbox" checked={data.rightPrism} onChange={e => edit("rightPrism", e.target.checked)} className="mt-0.5 accent-[#00d4ff]" /><span>{l("題目明確是直柱（側稜 ⟂ 底面），不是從透視外觀猜測", "Question explicitly gives a right prism (lateral edges perpendicular to base), not inferred from perspective")}</span></label></>}
          {data.solidKind === "pyramid" && <><div className="grid grid-cols-2 gap-3">{field(l("錐頂名稱", "Apex label"), data.apexLabel ?? "", v => edit("apexLabel", v.toUpperCase() || null), "P")}<label><span className="qi-label">{l("垂足位置", "Perpendicular foot")}</span><select aria-label={l("垂足位置", "Perpendicular foot")} className={selectClass} value={data.apexLocation} onChange={e => edit("apexLocation", e.target.value as SolidImageAnalysis["apexLocation"])}><option value="unknown">{l("未確定", "Unknown")}</option><option value="centroid">{l("底面形心", "Base centroid")}</option><option value="vertex">{l("指定底面頂點", "Specified base vertex")}</option></select></label></div>{data.apexLocation === "vertex" && field(l("垂足頂點名稱", "Foot vertex label"), data.apexFootLabel ?? "", v => edit("apexFootLabel", v.toUpperCase() || null), "A")}</>}
          <div className="grid grid-cols-2 gap-3">{data.solidKind !== "triangle" && field(l("垂直高度（未知留空）", "Perpendicular height (blank if unknown)"), data.height ?? "", v => edit("height", v || null))}{field(l("k（未知留空）", "k (blank if unknown)"), data.parameterK, v => edit("parameterK", v))}</div>
          <p className="text-xs text-[#acbddb]">{l("所有長度須同一單位。只接受題目明示的結構；空白不會套用預設值。", "Use one unit for all lengths. Structure must be explicitly given; blank fields never use defaults.")}</p>
          <div className="space-y-2"><div className="flex items-center justify-between"><strong className="text-xs">{l("邊長／線段", "Lengths / segments")}</strong><Button size="sm" variant="outline" onClick={() => edit("lengths", [...data.lengths, { a: "", b: "", value: "", unit: "", evidence: "Manual", confidence: 1 }])}><Plus className="mr-1 size-3" />{l("新增邊長", "Add length")}</Button></div>{data.lengths.map((row, i) => <div key={i} className="rounded-md border border-[#263554] p-2"><div className="grid grid-cols-[1fr_1fr_1.5fr_auto] gap-1">{field(`${l("端點", "Endpoint")} 1 · ${i + 1}`, row.a, v => updateRow("lengths", i, { a: v.toUpperCase() }))}{field(`${l("端點", "Endpoint")} 2 · ${i + 1}`, row.b, v => updateRow("lengths", i, { b: v.toUpperCase() }))}{field(`${l("長度", "Length")} · ${i + 1}`, row.value, v => updateRow("lengths", i, { value: v }))}<Button variant="ghost" size="sm" aria-label={l(`刪除邊長 ${i + 1}`, `Remove length ${i + 1}`)} className="mt-5 px-1" onClick={() => removeRow("lengths", i)}><Trash2 className="size-3" /></Button></div><div className="mt-2 grid grid-cols-[5rem_1fr] items-end gap-2">{field(`${l("單位", "Unit")} · ${i + 1}`, row.unit, v => updateRow("lengths", i, { unit: v }), "cm")}<p className="break-words text-[10px] text-[#acbddb]">{row.evidence} · {Math.round(row.confidence * 100)}%</p></div></div>)}</div>
          <div className="space-y-2"><div className="flex items-center justify-between"><strong className="text-xs">{l("角度／直角", "Angles / right angles")}</strong><Button size="sm" variant="outline" onClick={() => edit("angles", [...data.angles, { a: "", vertex: "", b: "", value: "", evidence: "Manual", confidence: 1 }])}><Plus className="mr-1 size-3" />{l("新增角度", "Add angle")}</Button></div>{data.angles.map((row, i) => <div key={i} className="rounded-md border border-[#263554] p-2"><div className="grid grid-cols-4 gap-1">{field(`∠ 1 · ${i + 1}`, row.a, v => updateRow("angles", i, { a: v.toUpperCase() }))}{field(`${l("角頂點", "Angle vertex")} · ${i + 1}`, row.vertex, v => updateRow("angles", i, { vertex: v.toUpperCase() }))}{field(`∠ 3 · ${i + 1}`, row.b, v => updateRow("angles", i, { b: v.toUpperCase() }))}{field(`° · ${i + 1}`, row.value, v => updateRow("angles", i, { value: v }))}</div><div className="mt-1 flex items-center justify-between gap-1"><p className="break-words text-[10px] text-[#acbddb]">{row.evidence} · {Math.round(row.confidence * 100)}%</p><Button variant="ghost" size="sm" aria-label={l(`刪除角度 ${i + 1}`, `Remove angle ${i + 1}`)} onClick={() => removeRow("angles", i)}><Trash2 className="size-3" /></Button></div></div>)}</div>
          <details className="text-xs"><summary className="cursor-pointer text-[#acbddb]">{l("垂直／平行、虛線及辨識依據", "Perpendicular / parallel, dashed edges & evidence")}</summary><div className="mt-2 space-y-2"><p className="break-words text-[#acbddb]">{data.layoutEvidence} · {Math.round(data.layoutConfidence * 100)}%</p><Button size="sm" variant="outline" onClick={() => edit("relations", [...data.relations, { kind: "perpendicular", first: [], second: [], evidence: "Manual", confidence: 1 }])}>{l("新增關係", "Add relation")}</Button>{data.relations.map((r, i) => <div key={i} className="space-y-2 rounded-md border border-[#263554] p-2"><select aria-label={l(`關係 ${i + 1}`, `Relation ${i + 1}`)} className={selectClass} value={r.kind} onChange={e => updateRow("relations", i, { kind: e.target.value })}><option value="perpendicular">⊥ {l("垂直", "Perpendicular")}</option><option value="parallel">∥ {l("平行", "Parallel")}</option></select><div className="grid grid-cols-2 gap-2">{field(`${l("第一線／面", "First line / plane")} · ${i + 1}`, r.first.join(","), v => updateRow("relations", i, { first: splitLabels(v) }), "A,B")}{field(`${l("第二線／面", "Second line / plane")} · ${i + 1}`, r.second.join(","), v => updateRow("relations", i, { second: splitLabels(v) }), "A,B,C")}</div><p className="text-[10px] text-[#acbddb]">{r.evidence} · {Math.round(r.confidence * 100)}%</p><Button size="sm" variant="outline" onClick={() => removeRow("relations", i)}>{l("刪除關係", "Remove relation")}</Button></div>)}<p className="text-[#acbddb]">{l("虛線", "Dashed edges")}: {data.dashedEdges.map(e => e.a + e.b).join(", ") || "—"}. {l("只保留原圖隱藏邊／輔助線資訊，不代表垂直、平行或長度條件；輔助頂點須另外支援，不能忽略。", "Original hidden/helper segments are retained as metadata, not perpendicular, parallel or length assumptions. Unsupported helper vertices cannot be ignored.")}</p>{data.warnings.map((w, i) => <p className="text-[#ffcf66]" key={i}>{w}</p>)}</div></details>
          <label className="flex items-start gap-2 rounded-lg border border-[#00d4ff]/30 p-3 text-xs leading-relaxed"><input data-testid="solid-reviewed" type="checkbox" checked={reviewed} onChange={e => setReviewed(e.target.checked)} className="mt-0.5 accent-[#00d4ff]" /><span>{data.solidKind === "triangle" ? l("我已逐項核對三角形頂點順序、邊長、角度及所有關係；模糊／低信心資料已修正。這不是補足缺少條件。", "I checked triangle vertex order, lengths, angles and every relation; unclear/low-confidence values are corrected. This does not supply missing conditions.") : l("我已逐項核對頂點順序、上底對應、邊角及垂足；模糊／低信心資料已修正。這不是補足缺少條件。", "I checked vertex order, upper correspondence, lengths, angles and foot position; unclear/low-confidence values are corrected. This does not supply missing conditions.")}</span></label>
          {triangle ? <div className="overflow-hidden rounded-xl bg-white text-slate-700"><div className="h-72" data-testid="solid-image-triangle-preview"><BaseCanvas2D points={triangle.points} showGrid={false} showCoordinates={false} /></div><p className="border-t px-3 py-2 text-xs">{l("由已核對條件唯一求解的三角形；座標只用於繪圖，不是從圖片量測。", "Triangle uniquely solved from reviewed conditions; coordinates are only for drawing, not measured from the image.")}</p></div> : solid && model?.solidType ? <div className="overflow-hidden rounded-xl bg-white text-slate-700"><div className="h-72" data-testid="solid-image-preview"><SolidViewer ref={viewer} points={model.points} solidType={model.solidType} height={model.height!} apexLabel={model.apexLabel ?? "P"} topLabels={model.topLabels} fitToModel fitKey={JSON.stringify([model.points, model.height, model.apexOverride])} apexPosition={model.apexOverride} faces={solid.faces} highlightFaceIndices={HIGHLIGHTS} /></div><div className="flex flex-wrap items-center gap-2 border-t px-3 py-2 text-xs"><span className="mr-auto">{l("可旋轉／縮放／平移", "Rotate / zoom / pan")} · V={solid.volume.toFixed(4)}</span><Button size="sm" variant="outline" onClick={() => viewer.current?.zoom(0.8)}>+</Button><Button size="sm" variant="outline" onClick={() => viewer.current?.zoom(1.25)}>−</Button><Button size="sm" variant="outline" onClick={() => viewer.current?.resetView()}>{l("重設視角", "Reset view")}</Button></div></div> : <div className="qi-empty-preview min-h-40"><AlertTriangle className="mb-2 size-7" />{l("尚無唯一、已驗證的幾何模型。不猜測尺度、高度或錐頂。", "No unique verified geometry yet. Scale, height and apex are never guessed.")}</div>}
          {triangleSteps?.success && <details className="text-xs text-[#acbddb]" open><summary className="cursor-pointer">{l("三角形求解步驟（原始條件）", "Triangle solution steps (original givens)")}</summary><div className="mt-2 space-y-3" data-testid="solid-image-triangle-steps">{triangleSteps.steps.length ? triangleSteps.steps.map((step, i) => <div key={i} className="overflow-x-auto rounded-lg border border-[#263554] p-2"><KaTeXRenderer latex={step.latex} block /></div>) : <p>{l("所有邊角已明確給定且互相一致，沒有額外待解步驟。", "All lengths and angles are explicitly given and consistent; no additional solving steps are needed.")}</p>}</div></details>}
          {reconstruction?.issues.map((item, i) => <p key={`${item.code}-${i}`} role={item.severity === "error" ? "alert" : "status"} className={`text-xs leading-relaxed ${item.severity === "error" ? "text-rose-200" : "text-[#ffcf66]"}`}>{l(item.zh, item.en)}</p>)}
          {reconstruction?.derivations.length ? <details className="text-xs text-[#acbddb]"><summary className="cursor-pointer">{l("建模依據／計算", "Reconstruction / calculations")}</summary><div className="mt-2 space-y-1">{reconstruction.derivations.map((d, i) => <p key={i}>{l(d.zh, d.en)}</p>)}</div></details> : null}
          <Button data-testid="solid-image-apply" className="w-full bg-[#00d4ff] text-[#0f1629] hover:bg-[#5ee5ff]" disabled={!reviewed || !verified || busy || analyze.isPending} onClick={() => { if (model && verified && reviewed && !busy && !analyze.isPending) onApply({ ...model, source: `${origin === "manual" ? "Manual image annotation" : "AI image candidates reviewed"}: ${fileName}\n${JSON.stringify(data)}` }); }}>{l("確認並建立此幾何模型", "Confirm & build this geometry model")}</Button>
        </>}
      </section>
    </div>
  </div>;
}
