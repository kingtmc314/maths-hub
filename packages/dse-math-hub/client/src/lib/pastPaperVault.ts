import fallbackConfig from "@/data/pastPaperVault.json";

type VaultConfig = typeof fallbackConfig;

async function loadVaultConfig(signal?: AbortSignal): Promise<VaultConfig> {
  const base = (import.meta.env.VITE_HUB_API_BASE_URL || "").replace(/\/+$/, "");
  try {
    const response = await fetch(`${base}/api/vault-config`, {
      signal: signal ? AbortSignal.any([signal, AbortSignal.timeout(10000)]) : AbortSignal.timeout(10000),
      cache: "no-store",
    });
    if (!response.ok) return fallbackConfig;
    const config = await response.json() as VaultConfig;
    if (typeof config.salt !== "string" || config.iterations !== 600000
      || typeof config.catalogIv !== "string" || typeof config.catalogUrl !== "string"
      || !/^\/api\/cipher\?asset=catalogue-[a-f0-9]{64}\.bin$/.test(config.catalogUrl)) {
      return fallbackConfig;
    }
    return config;
  } catch (error) {
    if (signal?.aborted) throw error;
    return fallbackConfig;
  }
}

export type PaperKind =
  | "paper1"
  | "paper2"
  | "paper"
  | "marking"
  | "performance"
  | "topic"
  | "topicindex"
  | "exemplar"
  | "briefing"
  | "statistics";
export type PaperStatus =
  | "saved"
  | "external"
  | "restricted"
  | "article"
  | "unavailable";
export interface PaperDocument {
  id: string;
  subject: "compulsory" | "m2";
  language: "zh" | "en";
  sourceLanguage?: "zh" | "en" | "shared";
  year: string;
  kind: PaperKind;
  label: string;
  topic?: string;
  url: string;
  source: string;
  status: PaperStatus;
  note?: string;
  authorProduced?: boolean;
  provenance?: string;
  provenanceEn?: string;
  documentVariant?: string;
  generatedReport?: boolean;
  edition?: string;
  localSaved?: boolean;
  alternativeSavedId?: string;
  alternativeNote?: string;
  fallbackSavedId?: string;
  fallbackNote?: string;
  extractedM2?: boolean;
  originalDownload?: boolean;
  retentionNotice?: string;
  sourceName?: string;
  filename?: string;
  bytes?: number;
  encryptedUrl?: string;
  iv?: string;
  sha256?: string;
}
export interface PaperCatalog {
  collectedAt: string;
  documents: PaperDocument[];
}

function bytes(value: string): Uint8Array {
  return Uint8Array.from(atob(value), ch => ch.charCodeAt(0));
}
async function getCiphertext(url: string, signal?: AbortSignal) {
  const base = (import.meta.env.VITE_HUB_API_BASE_URL || "").replace(/\/+$/, "");
  // Vercel streams allowlisted GitHub ciphertext; legacy absolute URLs remain readable until cutover.
  const target = url.startsWith("/api/") ? `${base}${url}` : url;
  const response = await fetch(target, { signal, cache: "default" });
  if (!response.ok) throw new Error("asset-unavailable");
  return response.arrayBuffer();
}
export async function unlockVault(
  password: string,
  signal?: AbortSignal
): Promise<{ key: CryptoKey; catalog: PaperCatalog }> {
  if (!globalThis.crypto?.subtle) throw new Error("secure-context-required");
  const config = await loadVaultConfig(signal);
  const material = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(password),
    "PBKDF2",
    false,
    ["deriveKey"]
  );
  const key = await crypto.subtle.deriveKey(
    {
      name: "PBKDF2",
      salt: bytes(config.salt),
      iterations: config.iterations,
      hash: "SHA-256",
    },
    material,
    { name: "AES-GCM", length: 256 },
    false,
    ["decrypt"]
  );
  const encrypted = await getCiphertext(config.catalogUrl, signal);
  let plain: ArrayBuffer;
  try {
    plain = await crypto.subtle.decrypt(
      { name: "AES-GCM", iv: bytes(config.catalogIv) },
      key,
      encrypted
    );
  } catch {
    throw new Error("wrong-password");
  }
  const catalog = JSON.parse(new TextDecoder().decode(plain)) as PaperCatalog;
  if (!Array.isArray(catalog.documents)) throw new Error("invalid-catalog");
  return { key, catalog };
}
const decryptedBlobCache = new Map<string, Blob>();

export function clearDocumentCache() {
  decryptedBlobCache.clear();
}

export function getCachedDocumentKey(doc: PaperDocument): string {
  return doc.sha256 ? `sha256:${doc.sha256}` : `id:${doc.id}`;
}

export async function decryptDocument(
  doc: PaperDocument,
  key: CryptoKey,
  signal?: AbortSignal
): Promise<Blob> {
  const cacheKey = getCachedDocumentKey(doc);
  const cached = decryptedBlobCache.get(cacheKey);
  if (cached) return cached;
  if (!doc.encryptedUrl || !doc.iv) throw new Error("asset-unavailable");
  const encrypted = await getCiphertext(doc.encryptedUrl, signal);
  const plain = await crypto.subtle.decrypt(
    { name: "AES-GCM", iv: bytes(doc.iv) },
    key,
    encrypted
  );
  // Only authenticated PDF bytes are opened. No raw HTML or source scripts execute.
  const header = new TextDecoder().decode(plain.slice(0, 4));
  if (header !== "%PDF") throw new Error("not-pdf");
  const blob = new Blob([plain], { type: "application/pdf" });
  decryptedBlobCache.set(cacheKey, blob);
  return blob;
}

export type CoverageCellState = "saved" | "restricted" | "external" | "unavailable" | "missing";

export interface CoverageCell {
  state: CoverageCellState;
  doc?: PaperDocument;
  count: number;
  combined?: boolean;
}

export interface CoverageRow {
  year: string;
  cells: Record<string, { en: CoverageCell; zh: CoverageCell; shared?: CoverageCell }>;
}

const COMPULSORY_MATRIX_KINDS: PaperKind[] = ["paper1", "paper2", "marking", "performance"];
const M2_MATRIX_KINDS: PaperKind[] = ["paper", "marking", "performance"];

function rankStatus(s: PaperStatus): number {
  if (s === "saved") return 4;
  if (s === "restricted") return 3;
  if (s === "external" || s === "article") return 2;
  return 1;
}

function toCellState(status: PaperStatus): CoverageCellState {
  if (status === "saved") return "saved";
  if (status === "restricted") return "restricted";
  if (status === "unavailable") return "unavailable";
  return "external";
}

export function buildCoverageMatrix(
  documents: PaperDocument[],
  subject: "compulsory" | "m2"
): { kinds: PaperKind[]; rows: CoverageRow[] } {
  const kinds = subject === "m2" ? M2_MATRIX_KINDS : COMPULSORY_MATRIX_KINDS;
  const scoped = documents.filter(
    doc => doc.subject === subject && doc.year !== "TOPIC"
  );
  const years = Array.from(new Set(scoped.map(doc => doc.year))).sort(
    (a, b) =>
      (/^20\d\d$/.test(a) ? 0 : 1) - (/^20\d\d$/.test(b) ? 0 : 1) ||
      b.localeCompare(a)
  );

  const rows: CoverageRow[] = years.map(year => {
    const cells: Record<string, { en: CoverageCell; zh: CoverageCell; shared?: CoverageCell }> = {};
    for (const kind of kinds) {
      const pick = (lang: "en" | "zh" | "shared"): CoverageCell => {
        const exactMatches = scoped.filter(
          d =>
            d.year === year &&
            d.kind === kind &&
            (d.sourceLanguage || d.language) === lang
        );
        const combinedMatches =
          subject === "compulsory" && (kind === "paper1" || kind === "paper2")
            ? scoped.filter(
                d =>
                  d.year === year &&
                  d.kind === "paper" &&
                  (d.sourceLanguage || d.language) === lang
              )
            : [];
        const sortedExact = [...exactMatches].sort(
          (a, b) => rankStatus(b.status) - rankStatus(a.status)
        );
        const sortedCombined = [...combinedMatches].sort(
          (a, b) => rankStatus(b.status) - rankStatus(a.status)
        );
        const bestExact = sortedExact[0];
        const bestCombined = sortedCombined[0];
        if (
          bestCombined &&
          (!bestExact || rankStatus(bestCombined.status) > rankStatus(bestExact.status))
        ) {
          return {
            state: toCellState(bestCombined.status),
            doc: bestCombined,
            count: exactMatches.length + combinedMatches.length,
            combined: true,
          };
        }
        if (!bestExact) return { state: "missing", count: 0 };
        return {
          state: toCellState(bestExact.status),
          doc: bestExact,
          count: exactMatches.length + combinedMatches.length,
        };
      };
      const sharedCell = pick("shared");
      cells[kind] = {
        en: pick("en"),
        zh: pick("zh"),
        ...(sharedCell.state !== "missing" ? { shared: sharedCell } : {}),
      };
    }
    return { year, cells };
  });

  return { kinds, rows };
}
