export const MAX_QUESTION_FILE_BYTES = 10 * 1024 * 1024;
export type QuestionFileKind = "text" | "json" | "image" | "pdf";
export interface FileProgress { stage: "loading" | "language" | "recognizing" | "reading"; progress: number; }
export class QuestionFileError extends Error {
  constructor(public code: "size" | "format" | "empty" | "scanned" | "page" | "read" | "network", public zh: string, public en: string) { super(en); this.name = "QuestionFileError"; }
}
export function questionFileKind(file: Pick<File, "name" | "size">): QuestionFileKind {
  if (file.size > MAX_QUESTION_FILE_BYTES) throw new QuestionFileError("size", "檔案不得超過 10 MB。", "Files must be no larger than 10 MB.");
  if (!file.size) throw new QuestionFileError("empty", "檔案是空的。", "The file is empty.");
  const extension = file.name.split(".").pop()?.toLowerCase();
  if (extension === "txt") return "text";
  if (extension === "json") return "json";
  if (["png", "jpg", "jpeg", "webp"].includes(extension ?? "")) return "image";
  if (extension === "pdf") return "pdf";
  throw new QuestionFileError("format", "支援 TXT、JSON、PNG、JPEG、WEBP 與文字型 PDF。", "Supported formats: TXT, JSON, PNG, JPEG, WEBP and text-based PDF.");
}
function aborted(signal?: AbortSignal) { if (signal?.aborted) throw new DOMException("Cancelled", "AbortError"); }
function cancellable<T>(promise: Promise<T>, signal?: AbortSignal): Promise<T> {
  if (!signal) return promise;
  aborted(signal);
  return new Promise((resolve, reject) => {
    const cancel = () => reject(new DOMException("Cancelled", "AbortError"));
    signal.addEventListener("abort", cancel, { once: true });
    promise.then(resolve, reject).finally(() => signal.removeEventListener("abort", cancel));
  });
}
export async function readQuestionText(file: File, signal?: AbortSignal): Promise<string> {
  const kind = questionFileKind(file);
  if (kind !== "text" && kind !== "json") throw new QuestionFileError("format", "請選擇文字或 JSON 檔。", "Select a text or JSON file.");
  const text = await cancellable(file.text(), signal);
  if (text.length > 100000) throw new QuestionFileError("size", "文字超過 100,000 字元，請只保留一题。", "Text exceeds 100,000 characters; keep one question only.");
  if (text.includes("\u0000")) throw new QuestionFileError("read", "請以 UTF-8 儲存文字檔。", "Save the text file as UTF-8.");
  return text.replace(/^\uFEFF/, "");
}

/** Image bytes stay in this browser; only worker/core/language assets are downloaded. */
export async function recognizeQuestionImage(file: File, onProgress: (progress: FileProgress) => void, signal?: AbortSignal): Promise<string> {
  if (questionFileKind(file) !== "image") throw new QuestionFileError("format", "OCR 僅支援圖片。", "Image OCR requires an image file.");
  aborted(signal);
  onProgress({ stage: "loading", progress: 0 });
  let worker: import("tesseract.js").Worker | undefined;
  const terminate = () => { if (worker) void worker.terminate().catch(() => {}); };
  signal?.addEventListener("abort", terminate, { once: true });
  try {
    const { createWorker } = await cancellable(import("tesseract.js"), signal);
    // These exact versions match package.json and its tesseract.js-core dependency.
    const pending = createWorker("eng+chi_tra", 1, {
      workerPath: "https://cdn.jsdelivr.net/npm/tesseract.js@7.0.0/dist/worker.min.js",
      corePath: "https://cdn.jsdelivr.net/npm/tesseract.js-core@7.0.0",
      cacheMethod: "none", // Do not persist imported question data; languages are not cached by this app.
      logger: message => { if (!signal?.aborted) onProgress({ stage: /recogniz/i.test(message.status) ? "recognizing" : /language|traineddata/i.test(message.status) ? "language" : "loading", progress: Math.max(0, Math.min(1, message.progress ?? 0)) }); },
    });
    pending.then(w => { worker = w; if (signal?.aborted) terminate(); }, () => {});
    worker = await cancellable(pending, signal);
    aborted(signal);
    const result = await cancellable(worker.recognize(file), signal);
    aborted(signal);
    if (!result.data.text.trim()) throw new QuestionFileError("empty", "未辨識到文字。請上傳清晰裁切的一題圖片或手動輸入。", "No text recognized. Upload a clear crop of one question or type it manually.");
    return result.data.text;
  } catch (error) {
    if (signal?.aborted || (error instanceof DOMException && error.name === "AbortError")) throw new DOMException("Cancelled", "AbortError");
    if (error instanceof QuestionFileError) throw error;
    throw new QuestionFileError("network", "OCR 失敗：請檢查網路是否允許下載辨識模組與語言資料，或改用貼上文字。", "OCR failed. Check that the network allows worker/language downloads, or paste text instead.");
  } finally {
    signal?.removeEventListener("abort", terminate);
    terminate();
  }
}
export interface QuestionPDF {
  pageCount: number;
  readPage: (pageNumber: number, signal?: AbortSignal) => Promise<string>;
  dispose: () => Promise<void>;
}
/** Extract one explicitly selected page. No automatic multi-question document processing. */
export async function openQuestionPDF(file: File, onProgress: (progress: FileProgress) => void, signal?: AbortSignal): Promise<QuestionPDF> {
  if (questionFileKind(file) !== "pdf") throw new QuestionFileError("format", "請選擇 PDF 檔。", "Select a PDF file.");
  aborted(signal);
  onProgress({ stage: "loading", progress: 0 });
  let task: import("pdfjs-dist").PDFDocumentLoadingTask | undefined;
  const cancel = () => { if (task) void task.destroy().catch(() => {}); };
  signal?.addEventListener("abort", cancel, { once: true });
  try {
    const [pdfjs, worker, data] = await cancellable(Promise.all([
      import("pdfjs-dist"),
      import("pdfjs-dist/build/pdf.worker.min.mjs?url"),
      file.arrayBuffer(),
    ]), signal);
    pdfjs.GlobalWorkerOptions.workerSrc = worker.default;
    task = pdfjs.getDocument({ data });
    task.onProgress = ({ loaded, total }: { loaded: number; total: number }) => { if (!signal?.aborted) onProgress({ stage: "loading", progress: total ? loaded / total : 0 }); };
    const doc = await cancellable(task.promise, signal);
    aborted(signal);
    return {
      pageCount: doc.numPages,
      async readPage(pageNumber, pageSignal) {
        aborted(pageSignal);
        if (!Number.isInteger(pageNumber) || pageNumber < 1 || pageNumber > doc.numPages) throw new QuestionFileError("page", `頁碼必須介於 1 與 ${doc.numPages}。`, `Page must be between 1 and ${doc.numPages}.`);
        const page = await cancellable(doc.getPage(pageNumber), pageSignal);
        const content = await cancellable(page.getTextContent(), pageSignal);
        const text = content.items.map(item => "str" in item ? item.str + (item.hasEOL ? "\n" : " ") : "").join("");
        page.cleanup();
        if (!text.trim()) throw new QuestionFileError("scanned", "此頁沒有文字層（可能是掃描 PDF）。請截圖／裁切該題後上傳 PNG 或 JPEG 進行 OCR。", "This page has no text layer (possibly a scanned PDF). Upload a screenshot/crop of the question as PNG or JPEG for OCR.");
        if (text.length > 100000) throw new QuestionFileError("size", "此頁文字太多，請裁切／貼上一題。", "This page contains too much text. Crop or paste one question only.");
        return text;
      },
      dispose: () => task!.destroy(),
    };
  } catch (error) {
    cancel();
    if (signal?.aborted) throw new DOMException("Cancelled", "AbortError");
    if (error instanceof QuestionFileError) throw error;
    throw new QuestionFileError("read", "PDF 讀取失敗；請使用未加密的文字 PDF，或上傳題目截圖。", "PDF could not be read. Use an unencrypted text PDF or upload a question screenshot.");
  } finally { signal?.removeEventListener("abort", cancel); }
}
