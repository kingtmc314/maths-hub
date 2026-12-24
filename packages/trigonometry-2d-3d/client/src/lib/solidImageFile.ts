import { MAX_QUESTION_FILE_BYTES, QuestionFileError } from "./questionFiles";

export interface PreparedSolidImage { dataUrl: string; width: number; height: number; }
/** Re-encode locally: strips EXIF and never sends the original photograph. */
export async function prepareSolidImage(file: File): Promise<PreparedSolidImage> {
  if (!file.size || file.size > MAX_QUESTION_FILE_BYTES) throw new QuestionFileError("size", "請選擇非空、10 MB 以下的圖片。", "Choose a non-empty image up to 10 MB.");
  if (!/^image\/(png|jpeg|webp)$/.test(file.type)) throw new QuestionFileError("format", "支援 PNG、JPEG、WEBP；HEIC 請先轉成 JPEG 或截圖。", "Use PNG, JPEG or WEBP; convert HEIC to JPEG or take a screenshot.");
  const url = URL.createObjectURL(file);
  try {
    const image = new Image();
    image.src = url;
    await image.decode();
    if (!image.naturalWidth || !image.naturalHeight || image.naturalWidth * image.naturalHeight > 50_000_000) throw new Error("Invalid or excessive image dimensions");
    const scale = Math.min(1, 1600 / Math.max(image.naturalWidth, image.naturalHeight));
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(image.naturalWidth * scale));
    canvas.height = Math.max(1, Math.round(image.naturalHeight * scale));
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("Canvas unavailable");
    ctx.fillStyle = "white";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(image, 0, 0, canvas.width, canvas.height);
    let dataUrl = canvas.toDataURL("image/jpeg", 0.9);
    if (dataUrl.length > 2_700_000) dataUrl = canvas.toDataURL("image/jpeg", 0.7);
    if (dataUrl.length > 2_700_000) throw new QuestionFileError("size", "壓縮後仍超過 2 MB；請裁切至單一道題目。", "Compressed image exceeds 2 MB; crop to one question.");
    return { dataUrl, width: canvas.width, height: canvas.height };
  } catch (e) {
    if (e instanceof QuestionFileError) throw e;
    throw new QuestionFileError("read", "圖片無法解碼或尺寸過大。請改用清晰題目截圖。", "Cannot decode this image, or dimensions are excessive. Use a clear question screenshot.");
  } finally { URL.revokeObjectURL(url); }
}
