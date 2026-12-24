import { useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import { Link } from "wouter";
import {
  Archive,
  ArrowRight,
  BarChart3,
  CheckCircle2,
  Download,
  ExternalLink,
  FileText,
  FolderOpen,
  LayoutGrid,
  ListFilter,
  Loader2,
  LockKeyhole,
  Search,
  ShieldCheck,
  Table2,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";
import { useLanguage } from "@/contexts/LanguageContext";
import {
  buildCoverageMatrix,
  clearDocumentCache,
  decryptDocument,
  unlockVault,
  type CoverageCell,
  type PaperCatalog,
  type PaperDocument,
  type PaperKind,
} from "@/lib/pastPaperVault";
import { useDseData, type DseData } from "@/contexts/DseDataContext";

type AnalysisPaper = "paper1" | "paper2" | "m2";
type ScoreRow = {
  q: string | number;
  full?: number;
  mean?: number;
  pct?: number;
  ans?: string;
  A?: number;
  B?: number;
  C?: number;
  D?: number;
};
const kindNames: Record<PaperKind, [string, string]> = {
  paper1: ["卷一試題", "Paper 1"],
  paper2: ["卷二試題", "Paper 2"],
  paper: ["M2 試題", "M2 paper"],
  marking: ["評卷參考／題解", "Marking / solutions"],
  performance: ["考生表現", "Candidate performance"],
  topic: ["課題試題集", "Topic collection"],
  topicindex: [
    "本站課題題目索引・非原試題集",
    "Hub topic question index · not original collection",
  ],
  exemplar: ["官方考生作答示例", "Official candidate exemplar"],
  briefing: ["官方考官簡介／表現評論", "Official examiner briefing"],
  statistics: ["本站年度題目統計報告", "Hub annual statistics report"],
};
function statusGroup(doc: PaperDocument) {
  return doc.status === "saved"
    ? "saved"
    : doc.status === "unavailable"
      ? "missing"
      : "view";
}
function documentLanguage(doc: PaperDocument) {
  return doc.sourceLanguage || doc.language;
}
type FileLanguage = "all" | ReturnType<typeof documentLanguage>;
type KindFilter = "all" | "papers" | PaperKind;
type StatusFilter = "saved" | "all" | "view" | "missing";
type DocumentCard = { doc: PaperDocument; sources: PaperDocument[] };
const questionKinds: PaperKind[] = ["paper1", "paper2", "paper"];
const kindGroups: {
  id: string;
  names: [string, string];
  kinds: PaperKind[];
}[] = [
  { id: "papers", names: ["試卷", "Question papers"], kinds: questionKinds },
  { id: "marking", names: kindNames.marking, kinds: ["marking"] },
  { id: "performance", names: kindNames.performance, kinds: ["performance"] },
  {
    id: "official",
    names: [
      "官方作答示例及考官評論",
      "Official exemplars & examiner briefings",
    ],
    kinds: ["exemplar", "briefing"],
  },
  { id: "statistics", names: kindNames.statistics, kinds: ["statistics"] },
  { id: "topic", names: kindNames.topic, kinds: ["topic"] },
  { id: "topicindex", names: kindNames.topicindex, kinds: ["topicindex"] },
];
function savedDocumentCards(documents: PaperDocument[]): DocumentCard[] {
  const cards = new Map<string, DocumentCard>();
  for (const doc of documents) {
    // Only authenticated file identity can merge downloads. Never infer identity
    // from a title, filename, source language alias, or an edition label.
    const identity = JSON.stringify([
      doc.subject,
      doc.year,
      doc.kind,
      documentLanguage(doc),
      doc.sha256 ? ["sha256", doc.sha256] : ["record", doc.id],
    ]);
    const existing = cards.get(identity);
    if (existing) {
      existing.sources.push(doc);
      if (!existing.doc.edition && doc.edition) existing.doc = doc;
    } else {
      cards.set(identity, { doc, sources: [doc] });
    }
  }
  return Array.from(cards.values());
}
function scores(data: DseData, paper: AnalysisPaper, year: string) {
  const rows: ScoreRow[] = data[paper]?.[year] || [];
  // Retain leaf subparts only if a dataset also contains an aggregate question row.
  return rows
    .filter(
      row =>
        !rows.some(other => String(other.q).startsWith(String(row.q) + "("))
    )
    .map(row => {
      const rate =
        paper === "paper2" ? row[row.ans as "A" | "B" | "C" | "D"] : row.pct;
      return {
        ...row,
        rate: typeof rate === "number" && Number.isFinite(rate) ? rate : null,
      };
    });
}
function safeUrl(value: string) {
  try {
    const url = new URL(value);
    return url.protocol === "https:" ? url.href : undefined;
  } catch {
    return undefined;
  }
}

function PerformancePanel({
  year,
  subject,
  initialPaper,
}: {
  year: string;
  subject: string;
  initialPaper?: AnalysisPaper;
}) {
  const { data } = useDseData();
  const { lang } = useLanguage();
  const zh = lang === "zh";
  const [paper, setPaper] = useState<AnalysisPaper>(
    initialPaper || (subject === "m2" ? "m2" : "paper1")
  );
  const rows = scores(data, paper, year),
    valid = rows.filter(row => row.rate !== null);
  const average = valid.length
    ? valid.reduce((sum, row) => sum + row.rate!, 0) / valid.length
    : null;
  const metric =
    paper === "paper2"
      ? zh
        ? "MC 答對率"
        : "MC correct rate"
      : zh
        ? "得分率"
        : "Mean mark rate";
  return (
    <section className="rounded-xl bg-muted/40 p-4">
      <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
        <h3 className="font-semibold flex items-center gap-2">
          <BarChart3 className="size-4 text-primary" />
          {year} {zh ? "題目表現" : "Question performance"}
        </h3>
        {subject !== "m2" && (
          <div className="flex gap-1">
            {(["paper1", "paper2"] as const).map(p => (
              <Button
                key={p}
                size="sm"
                variant={paper === p ? "default" : "outline"}
                onClick={() => setPaper(p)}
              >
                {p === "paper1" ? "P1" : "P2"}
              </Button>
            ))}
          </div>
        )}
      </div>
      {!rows.length ? (
        <p className="text-sm text-muted-foreground">
          {zh
            ? "此資料未配對年度統計；練習卷、樣本卷及課題集不會錯配至 2012 年。"
            : "No matching annual statistics. Practice, sample and topic papers are not mapped to 2012."}
        </p>
      ) : (
        <>
          <p className="text-xs text-muted-foreground">
            {metric} ·{" "}
            {zh
              ? "各题／小題等權平均"
              : "Unweighted question / subpart average"}
          </p>
          <p className="font-display font-bold text-3xl text-primary my-2">
            {average?.toFixed(1) ?? "—"}%
          </p>
          <p className="text-xs text-muted-foreground mb-3">
            {paper === "paper2"
              ? zh
                ? "使用正確答案選項的百分比；不是各選項的平均。"
                : "Uses the percentage selecting the correct option."
              : zh
                ? "每題得分率 = 平均分 ÷ 滿分；不是全題答對的比例。"
                : "Mean mark rate = mean marks / full marks; not the proportion fully correct."}
          </p>
          <div className="max-h-64 overflow-y-auto rounded-lg border border-border bg-background">
            <table className="w-full text-sm">
              <thead className="sticky top-0 bg-muted">
                <tr>
                  <th className="p-2 text-left">{zh ? "題號" : "Q"}</th>
                  <th className="p-2 text-right">
                    {paper === "paper2"
                      ? zh
                        ? "答案"
                        : "Answer"
                      : zh
                        ? "平均／滿分"
                        : "Mean / full"}
                  </th>
                  <th className="p-2 text-right">{metric}</th>
                </tr>
              </thead>
              <tbody>
                {rows.map(row => (
                  <tr key={row.q} className="border-t border-border/50">
                    <td className="p-2 font-mono">{row.q}</td>
                    <td className="p-2 text-right font-mono text-muted-foreground">
                      {paper === "paper2"
                        ? row.ans
                        : `${row.mean ?? "—"} / ${row.full ?? "—"}`}
                    </td>
                    <td
                      className={`p-2 text-right font-mono ${row.rate !== null && row.rate < 40 ? "text-orange-700" : "text-primary"}`}
                    >
                      {row.rate?.toFixed(1) ?? "—"}%
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <Link
            className="flex items-center gap-1 text-sm font-semibold text-primary mt-3"
            href={`/${paper}/${year}`}
          >
            {zh
              ? "完整圖表、答案及課題分析"
              : "Full charts, answers & topic analysis"}
            <ArrowRight className="size-4" />
          </Link>
          <p className="text-[11px] text-muted-foreground mt-2">
            {zh
              ? "統計來自網站現有資料，隨資料同步更新；低於 40% 的題目以橙色提示。"
              : "Uses the hub’s current synchronised data. Rates below 40% are highlighted."}
          </p>
        </>
      )}
    </section>
  );
}

type ViewMode = "list" | "matrix";

function readInitialQuery() {
  if (typeof window === "undefined") return {};
  const params = new URLSearchParams(window.location.search);
  const subject = params.get("subject");
  const lang = params.get("lang");
  const year = params.get("year");
  const kind = params.get("kind");
  const status = params.get("status");
  const view = params.get("view");
  return {
    subject:
      subject === "m2" || subject === "compulsory"
        ? (subject as "compulsory" | "m2")
        : undefined,
    fileLang:
      lang === "zh" || lang === "en" || lang === "shared" || lang === "all"
        ? (lang as FileLanguage)
        : undefined,
    year: year || undefined,
    kind: (kind as KindFilter) || undefined,
    status:
      status === "saved" ||
      status === "all" ||
      status === "view" ||
      status === "missing"
        ? (status as StatusFilter)
        : undefined,
    view: view === "matrix" || view === "list" ? (view as ViewMode) : undefined,
  };
}

export default function PastPapersPage() {
  const { lang } = useLanguage();
  const zh = lang === "zh";
  const text = (a: string, b: string) => (zh ? a : b);
  const initialQuery = useRef(readInitialQuery());
  const [catalog, setCatalog] = useState<PaperCatalog | null>(null);
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [unlocking, setUnlocking] = useState(false);
  const [subject, setSubject] = useState<"compulsory" | "m2">(
    initialQuery.current.subject || "compulsory"
  );
  const initialFileLang = useRef(lang);
  const [fileLang, setFileLang] = useState<FileLanguage>(
    () => initialQuery.current.fileLang || lang
  );
  const [year, setYear] = useState(initialQuery.current.year || "all");
  const [kind, setKind] = useState<KindFilter>(
    initialQuery.current.kind || "all"
  );
  const [status, setStatus] = useState<StatusFilter>(
    initialQuery.current.status || "saved"
  );
  const [viewMode, setViewMode] = useState<ViewMode>(
    initialQuery.current.view || "list"
  );
  const [search, setSearch] = useState("");
  const [busy, setBusy] = useState<string | null>(null);
  const [preview, setPreview] = useState<{
    doc: PaperDocument;
    url: string;
  } | null>(null);
  const key = useRef<CryptoKey | null>(null);
  const generation = useRef(0);
  const unlockController = useRef<AbortController | null>(null);
  const docController = useRef<AbortController | null>(null);
  const blobUrls = useRef(new Set<string>());
  const forget = () => {
    generation.current++;
    unlockController.current?.abort();
    docController.current?.abort();
    key.current = null;
    clearDocumentCache();
    blobUrls.current.forEach(url => URL.revokeObjectURL(url));
    blobUrls.current.clear();
  };
  useEffect(
    () => () => {
      forget();
    },
    []
  );
  useEffect(() => {
    if (!catalog || typeof window === "undefined") return;
    const params = new URLSearchParams();
    if (subject !== "compulsory") params.set("subject", subject);
    if (fileLang !== initialFileLang.current) params.set("lang", fileLang);
    if (year !== "all") params.set("year", year);
    if (kind !== "all") params.set("kind", kind);
    if (status !== "saved") params.set("status", status);
    if (viewMode !== "list") params.set("view", viewMode);
    const qs = params.toString();
    const next = `${window.location.pathname}${qs ? `?${qs}` : ""}${window.location.hash}`;
    window.history.replaceState(null, "", next);
  }, [catalog, subject, fileLang, year, kind, status, viewMode]);

  const lock = () => {
    forget();
    setCatalog(null);
    setPreview(null);
    setPassword("");
    setError("");
    setBusy(null);
    setUnlocking(false);
  };
  const signIn = async (event: FormEvent) => {
    event.preventDefault();
    setError("");
    setUnlocking(true);
    unlockController.current?.abort();
    const abort = new AbortController();
    unlockController.current = abort;
    const current = ++generation.current;
    try {
      const unlocked = await unlockVault(password, abort.signal);
      if (generation.current !== current) return;
      key.current = unlocked.key;
      setCatalog(unlocked.catalog);
      setPassword("");
    } catch (err) {
      if (generation.current !== current) return;
      const code = err instanceof Error ? err.message : "";
      setError(
        code === "wrong-password"
          ? text(
              "密碼不正確，請再試一次。",
              "Incorrect password. Please try again."
            )
          : text(
              "無法載入加密資料，請檢查網絡並重試。",
              "Cannot load encrypted materials. Check your connection and retry."
            )
      );
    } finally {
      if (generation.current === current) setUnlocking(false);
    }
  };
  const fileAction = async (
    doc: PaperDocument,
    mode: "preview" | "download"
  ) => {
    if (!key.current || busy) return;
    setBusy(doc.id);
    setError("");
    const current = generation.current;
    docController.current?.abort();
    const abort = new AbortController();
    docController.current = abort;
    try {
      const blob = await decryptDocument(doc, key.current, abort.signal);
      if (generation.current !== current) return;
      const url = URL.createObjectURL(blob);
      blobUrls.current.add(url);
      if (mode === "preview") {
        if (preview) {
          URL.revokeObjectURL(preview.url);
          blobUrls.current.delete(preview.url);
        }
        setPreview({ doc, url });
      } else {
        const anchor = document.createElement("a");
        anchor.href = url;
        anchor.download =
          doc.filename ||
          `${doc.year}-${doc.kind}-${documentLanguage(doc)}.pdf`;
        document.body.appendChild(anchor);
        anchor.click();
        anchor.remove();
        setTimeout(() => {
          URL.revokeObjectURL(url);
          blobUrls.current.delete(url);
        }, 60000);
      }
    } catch (err) {
      if (
        generation.current === current &&
        !(err instanceof DOMException && err.name === "AbortError")
      )
        setError(
          text(
            "PDF 未能載入，請重試或使用原站連結。",
            "PDF could not be loaded. Retry or use the original source."
          )
        );
    } finally {
      if (generation.current === current) setBusy(null);
    }
  };
  const documents = catalog?.documents || [];
  const scoped = documents.filter(doc => doc.subject === subject);
  const coverageMatrix = useMemo(
    () => buildCoverageMatrix(documents, subject),
    [documents, subject]
  );
  const filtered = useMemo(
    () =>
      documents.filter(
        doc =>
          doc.subject === subject &&
          (fileLang === "all" || documentLanguage(doc) === fileLang) &&
          (year === "all" || doc.year === year) &&
          (kind === "all" ||
            (kind === "papers"
              ? questionKinds.includes(doc.kind)
              : doc.kind === kind)) &&
          (status === "all" || statusGroup(doc) === status) &&
          `${doc.year} ${doc.label} ${doc.edition || ""} ${doc.topic || ""} ${kindNames[doc.kind]?.join(" ")} ${doc.filename || ""} ${doc.provenance || ""} ${doc.provenanceEn || ""} ${doc.sourceName || ""}`
            .toLowerCase()
            .includes(search.trim().toLowerCase())
      ),
    [catalog, subject, fileLang, year, kind, status, search]
  );
  const visibleCards = useMemo(
    () =>
      status === "saved"
        ? savedDocumentCards(filtered)
        : filtered.map(doc => ({ doc, sources: [doc] })),
    [filtered, status]
  );
  const savedSources = scoped.filter(doc => doc.status === "saved");
  const savedPdfCount = savedDocumentCards(savedSources).length;
  const resetFilters = () => {
    setSearch("");
    setFileLang(initialFileLang.current);
    setYear("all");
    setKind("all");
    setStatus("saved");
  };
  const years = Array.from(new Set(scoped.map(doc => doc.year))).sort(
    (a, b) =>
      (/^20\d\d$/.test(a) ? 0 : 1) - (/^20\d\d$/.test(b) ? 0 : 1) ||
      b.localeCompare(a)
  );
  const filteredYears = years.filter(y => filtered.some(doc => doc.year === y));
  const languageLabel = (doc: PaperDocument) =>
    documentLanguage(doc) === "zh"
      ? text("中文版", "Chinese")
      : documentLanguage(doc) === "en"
        ? text("英文版", "English")
        : text(
            "共用／未能單一語言分類",
            "Shared / no single-language classification"
          );
  const stateLabel = (doc: PaperDocument) =>
    statusGroup(doc) === "saved"
      ? text("已保存 PDF", "PDF saved")
      : doc.localSaved
        ? text("原檔已保存・私人參考", "Saved privately · reference only")
        : statusGroup(doc) === "view"
          ? doc.originalDownload
            ? text("原站 PDF・未長期保存", "Source PDF · not retained")
            : text("只可原站閱讀", "Source reading only")
          : text("來源未提供／未能取得", "Not supplied / unavailable");
  const provenance = (doc: PaperDocument) =>
    doc.authorProduced
      ? doc.kind === "performance"
        ? text(
            `${doc.sourceName || "DSE Treasure"} 中文評價快照・非官方原版報告`,
            `${doc.sourceName || "DSE Treasure"} Chinese commentary snapshot · not an official original report`
          )
        : text(
            `${doc.sourceName || "DSE Treasure"} 自編題解・非官方評卷參考`,
            `${doc.sourceName || "DSE Treasure"} author-written solutions · not official marking`
          )
      : doc.provenance
        ? !zh && doc.provenanceEn
          ? doc.provenanceEn
          : doc.provenance
        : (doc.kind === "paper1" || doc.kind === "paper") &&
            doc.note?.includes("candidate exemplar")
          ? text(
              "來源標示為考生示例，可能已有作答",
              "Source-labelled candidate exemplar; may contain responses"
            )
          : text(
              "原始來源文件；請核對封面及內容",
              "Original source document; check its cover and contents"
            );

  const documentTitle = (doc: PaperDocument) => {
    const title =
      doc.kind === "topic"
        ? doc.topic || doc.label
        : doc.kind === "topicindex"
          ? `${doc.topic || doc.label} · ${kindNames.topicindex[zh ? 0 : 1]}`
          : doc.kind === "paper" && doc.subject === "compulsory"
            ? text("P1 / P2 合併試題", "P1 / P2 combined paper")
            : kindNames[doc.kind][zh ? 0 : 1];
    return doc.edition ? `${title} · ${doc.edition}` : title;
  };
  const savedAlternative = (id?: string) =>
    documents.find(doc => doc.id === id && doc.status === "saved");
  const yearLabel = (value: string) =>
    value === "TOPIC"
      ? text("按課題練習", "Topic practice")
      : value === "PP"
        ? text("練習卷 PP", "Practice paper PP")
        : value === "SP"
          ? text("樣本卷 SP", "Sample paper SP")
          : `${value} DSE`;

  if (!catalog)
    return (
      <div className="container py-12 md:py-20">
        <div className="grid lg:grid-cols-[1.15fr_0.85fr] gap-10 lg:gap-16 items-center">
          <div>
            <div className="inline-flex items-center gap-2 text-primary font-mono text-xs tracking-widest uppercase mb-5">
              <Archive className="size-4" />
              DSE MATHS LIBRARY
            </div>
            <h1 className="font-display font-bold text-4xl md:text-5xl tracking-tight leading-tight">
              {text("做試卷，對答案，", "Papers. Answers.")}
              <br />
              <span className="text-primary">
                {text("從表現找進步。", "Progress through data.")}
              </span>
            </h1>
            <p className="text-muted-foreground mt-5 text-base leading-relaxed max-w-xl">
              {text(
                "DSE 數學必修及 M2 的試卷資料庫。分開中英文文件，按年份整理試題、評卷參考及考生表現，並連接現有題目統計。",
                "A structured library for HKDSE Compulsory Mathematics and M2. Separate Chinese and English documents, yearly papers, marking references and candidate performance, connected to question statistics."
              )}
            </p>
            <div className="grid grid-cols-3 gap-3 mt-7 max-w-xl">
              {[
                [FileText, text("試題 PDF", "Paper PDFs")],
                [FolderOpen, text("評卷及題解", "Marking & solutions")],
                [BarChart3, text("題目表現", "Question data")],
              ].map(([Icon, label]) => {
                const I = Icon as typeof FileText;
                return (
                  <div
                    key={String(label)}
                    className="rounded-xl border border-border/60 bg-card p-3 md:p-4"
                  >
                    <I className="size-5 text-primary mb-2" />
                    <p className="text-xs md:text-sm font-medium">
                      {String(label)}
                    </p>
                  </div>
                );
              })}
            </div>
            <p className="text-sm text-muted-foreground mt-7 flex gap-2">
              <ShieldCheck className="size-4 shrink-0 text-primary mt-0.5" />
              {text(
                "只保護此資料庫；原有數據分析頁保持公開。",
                "Only this library is protected. Existing analysis pages stay public."
              )}
            </p>
            <Link
              href="/compulsory"
              className="inline-flex items-center gap-1 text-primary font-semibold text-sm mt-3"
            >
              {text("先瀏覽公開分析", "Explore public analysis")}
              <ArrowRight className="size-4" />
            </Link>
          </div>
          <form
            onSubmit={signIn}
            className="rounded-2xl border border-border/60 bg-card p-7 md:p-9 shadow-xl shadow-primary/5"
          >
            <div className="size-12 rounded-xl bg-primary/10 text-primary flex items-center justify-center mb-5">
              <LockKeyhole className="size-6" />
            </div>
            <h2 className="font-display font-semibold text-2xl">
              {text("進入 Past Paper 資料庫", "Unlock the paper library")}
            </h2>
            <p className="text-sm text-muted-foreground mt-2 mb-6">
              {text(
                "輸入資料庫密碼，解鎖文件目錄及 PDF 下載。",
                "Enter the library password to unlock the catalogue and PDF downloads."
              )}
            </p>
            <label htmlFor="vault-password" className="text-sm font-medium">
              {text("資料庫密碼", "Library password")}
            </label>
            <Input
              id="vault-password"
              type="password"
              autoComplete="off"
              value={password}
              onChange={e => setPassword(e.target.value)}
              required
              className="mt-2 h-12"
              placeholder={text("輸入密碼", "Enter password")}
              disabled={unlocking}
            />
            {error && (
              <p role="alert" className="text-destructive text-sm mt-3">
                {error}
              </p>
            )}
            <Button
              type="submit"
              disabled={unlocking || !password}
              className="w-full mt-5 h-12"
            >
              {unlocking ? (
                <Loader2 className="size-4 animate-spin" />
              ) : (
                <LockKeyhole className="size-4" />
              )}
              {unlocking
                ? text("解鎖中…", "Unlocking…")
                : text("解鎖並瀏覽文件", "Unlock & browse")}
            </Button>
            <p className="text-xs text-muted-foreground leading-relaxed mt-5">
              {text(
                "文件以 AES-GCM 加密。密碼及金鑰不會保存；離開頁面即重新鎖定。共享密碼並非個人帳戶管理，已下載的 PDF 不會被收回。",
                "Files use AES-GCM encryption. Password and key are not saved; leaving this page locks the library. A shared password is not individual account management, and downloaded PDFs cannot be revoked."
              )}
            </p>
          </form>
        </div>
      </div>
    );

  return (
    <div className="container py-8 md:py-10">
      <header className="flex flex-wrap items-start justify-between gap-4 mb-7">
        <div>
          <p className="font-mono text-xs text-primary tracking-widest mb-2">
            DSE MATHS LIBRARY
          </p>
          <h1 className="font-display text-3xl md:text-4xl font-bold">
            Past Paper {text("資料庫", "Library")}
          </h1>
          <p className="text-sm text-muted-foreground mt-2">
            {text(
              "選試卷 → 下載 PDF → 核對題解 → 查看題目表現",
              "Choose a paper → download PDF → check solutions → explore performance"
            )}
          </p>
        </div>
        <Button variant="outline" onClick={lock}>
          <LockKeyhole className="size-4" />
          {text("鎖定／登出", "Lock / sign out")}
        </Button>
      </header>
      <p className="text-xs text-muted-foreground mb-3">
        {text(
          "瀏覽方式 · 下列總數為目前科目的所有語言／年份；學生下載已合併相同 PDF。",
          "Browse mode · Totals cover all languages / years for this subject; student downloads combine identical PDFs."
        )}
      </p>
      <div
        className="grid grid-cols-2 lg:grid-cols-4 gap-3 mb-6"
        aria-label={text("瀏覽方式", "Browse mode")}
      >
        {(
          [
            {
              status: "saved",
              label: text("學生下載", "Student downloads"),
              count: savedPdfCount,
              unit: text("份不同 PDF", "unique PDFs"),
              detail: text(
                `${savedSources.length} 筆已存來源紀錄`,
                `${savedSources.length} saved source records`
              ),
            },
            {
              status: "all",
              label: text("全部來源紀錄", "All source records"),
              count: scoped.length,
              unit: text("筆來源紀錄", "source records"),
              detail: text(
                "包含重複來源及未保存文件",
                "Includes duplicates & unsaved files"
              ),
            },
            {
              status: "view",
              label: text("原站／私人參考", "Source / private references"),
              count: scoped.filter(doc => statusGroup(doc) === "view").length,
              unit: text("筆來源紀錄", "source records"),
              detail: text("並非本站學生下載", "Not hosted student downloads"),
            },
            {
              status: "missing",
              label: text("缺檔紀錄", "Missing records"),
              count: scoped.filter(doc => statusGroup(doc) === "missing")
                .length,
              unit: text("筆來源紀錄", "source records"),
              detail: text("未提供／未能取得", "Not supplied / unavailable"),
            },
          ] satisfies {
            status: StatusFilter;
            label: string;
            count: number;
            unit: string;
            detail: string;
          }[]
        ).map(mode => (
          <button
            type="button"
            key={mode.status}
            onClick={() => setStatus(mode.status)}
            aria-pressed={status === mode.status}
            className={`min-w-0 text-left rounded-xl p-3 md:p-4 border transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 ${status === mode.status ? "border-primary bg-primary/5" : "border-border/60 bg-card hover:bg-muted/40"}`}
          >
            <p className="text-sm font-semibold mb-2">{mode.label}</p>
            <div className="font-display font-bold text-2xl text-primary">
              {mode.count}{" "}
              <span className="text-[11px] font-sans font-normal text-muted-foreground">
                {mode.unit}
              </span>
            </div>
            <p className="text-[11px] text-muted-foreground mt-1 leading-relaxed">
              {mode.detail}
            </p>
          </button>
        ))}
      </div>
      <div className="flex flex-wrap items-center justify-between gap-3 mb-5">
        <div className="flex flex-wrap gap-2">
          {(
            [
              ["compulsory", text("必修部分 P1 / P2", "Compulsory P1 / P2")],
              ["m2", text("數學延伸 M2", "Module 2")],
            ] as const
          ).map(([s, label]) => (
            <Button
              key={s}
              variant={subject === s ? "default" : "outline"}
              onClick={() => {
                setSubject(s);
                setYear("all");
                if (s === "m2" && (kind === "paper1" || kind === "paper2"))
                  setKind("papers");
              }}
              aria-pressed={subject === s}
            >
              {label}
            </Button>
          ))}
        </div>
        <div
          className="inline-flex rounded-lg border border-border/70 bg-muted/40 p-1"
          role="group"
          aria-label={text("檢視模式", "View mode")}
        >
          <button
            type="button"
            onClick={() => setViewMode("matrix")}
            aria-pressed={viewMode === "matrix"}
            className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium transition-colors ${viewMode === "matrix" ? "bg-background text-foreground shadow-sm" : "text-muted-foreground hover:text-foreground"}`}
          >
            <Table2 className="size-3.5" />
            {text("年度總覽矩陣", "Coverage matrix")}
          </button>
          <button
            type="button"
            onClick={() => setViewMode("list")}
            aria-pressed={viewMode === "list"}
            className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium transition-colors ${viewMode === "list" ? "bg-background text-foreground shadow-sm" : "text-muted-foreground hover:text-foreground"}`}
          >
            <LayoutGrid className="size-3.5" />
            {text("詳細清單", "Card list")}
          </button>
        </div>
      </div>

      {viewMode === "matrix" ? (
        <section className="mb-8 rounded-2xl border border-border/60 bg-card overflow-hidden">
          <div className="flex flex-wrap items-center justify-between gap-3 p-4 border-b border-border/60 bg-muted/20">
            <div>
              <h2 className="font-display font-semibold text-base">
                {subject === "m2"
                  ? text("M2 年度資源齊全度矩陣", "M2 Annual Coverage Matrix")
                  : text("必修部分年度資源齊全度矩陣", "Compulsory Annual Coverage Matrix")}
              </h2>
              <p className="text-xs text-muted-foreground mt-0.5">
                {text(
                  "綠色按鈕可直接預覽及下載 PDF；黃色代表原站或教師受限；點擊年份可查看該年全部文件與表現。",
                  "Green pills open PDF preview & download; amber indicates source/restricted; click a year to inspect all files."
                )}
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-3 text-[11px] text-muted-foreground">
              <span className="inline-flex items-center gap-1">
                <span className="size-2.5 rounded-full bg-emerald-500" />
                {text("已保存 PDF", "Saved PDF")}
              </span>
              <span className="inline-flex items-center gap-1">
                <span className="size-2.5 rounded-full bg-amber-500" />
                {text("受限／外站", "Restricted / external")}
              </span>
              <span className="inline-flex items-center gap-1">
                <span className="size-2.5 rounded-full bg-muted-foreground/30" />
                {text("缺檔", "Missing")}
              </span>
            </div>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-muted/40 text-xs text-muted-foreground">
                <tr>
                  <th className="py-2.5 px-3 text-left font-medium">
                    {text("年份", "Year")}
                  </th>
                  {coverageMatrix.kinds.map(k => (
                    <th key={k} className="py-2.5 px-3 text-center font-medium">
                      {kindNames[k][zh ? 0 : 1]}
                    </th>
                  ))}
                  <th className="py-2.5 px-3 text-right font-medium">
                    {text("題目表現", "Stats")}
                  </th>
                </tr>
              </thead>
              <tbody>
                {coverageMatrix.rows.map(row => {
                  const renderCell = (cell: CoverageCell, langCode: string) => {
                    if (cell.state === "saved" && cell.doc) {
                      return (
                        <button
                          type="button"
                          disabled={Boolean(busy)}
                          onClick={() => void fileAction(cell.doc!, "preview")}
                          title={
                            cell.combined
                              ? text(
                                  "P1 / P2 合併試題 PDF，點擊預覽及下載",
                                  "P1 / P2 combined PDF, click to preview & download"
                                )
                              : text(
                                  "點擊預覽及下載 PDF",
                                  "Click to preview & download PDF"
                                )
                          }
                          className="inline-flex items-center gap-1 rounded-md bg-emerald-500/12 text-emerald-800 hover:bg-emerald-500/20 px-2 py-1 text-[11px] font-semibold transition-colors whitespace-nowrap"
                        >
                          <CheckCircle2 className="size-3 shrink-0" />
                          {langCode}
                          {cell.combined ? "*" : ""}
                        </button>
                      );
                    }
                    if (
                      (cell.state === "restricted" || cell.state === "external") &&
                      cell.doc
                    ) {
                      return (
                        <button
                          type="button"
                          onClick={() => {
                            setYear(row.year);
                            setKind(cell.doc!.kind);
                            setStatus("all");
                            setFileLang("all");
                            setViewMode("list");
                          }}
                          title={text("原站或教師受限，點擊查看來源", "Restricted/external, click to view source")}
                          className="inline-flex items-center gap-1 rounded-md bg-amber-500/15 text-amber-800 hover:bg-amber-500/25 px-2 py-1 text-[11px] font-medium transition-colors whitespace-nowrap"
                        >
                          <ExternalLink className="size-2.5 shrink-0" />
                          {langCode}
                        </button>
                      );
                    }
                    return (
                      <span
                        className="inline-flex items-center justify-center rounded-md bg-muted/60 text-muted-foreground/60 px-2 py-1 text-[11px] whitespace-nowrap"
                        title={text("暫缺", "Missing")}
                      >
                        {langCode} —
                      </span>
                    );
                  };
                  return (
                    <tr
                      key={row.year}
                      className="border-t border-border/50 hover:bg-muted/20 transition-colors"
                    >
                      <td className="py-2.5 px-3 font-mono font-semibold whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => {
                            setYear(row.year);
                            setStatus("all");
                            setFileLang("all");
                            setKind("all");
                            setViewMode("list");
                          }}
                          className="text-primary hover:underline"
                        >
                          {row.year}
                        </button>
                      </td>
                      {coverageMatrix.kinds.map(k => (
                        <td key={k} className="py-2 px-3">
                          <div className="flex flex-wrap items-center justify-center gap-1.5">
                            {renderCell(row.cells[k].en, "EN")}
                            {renderCell(row.cells[k].zh, "ZH")}
                            {row.cells[k].shared &&
                              renderCell(
                                row.cells[k].shared!,
                                text("共用", "BI")
                              )}
                          </div>
                        </td>
                      ))}
                      <td className="py-2.5 px-3 text-right whitespace-nowrap">
                        {/^20\d\d$/.test(row.year) ? (
                          <Link
                            href={`/${subject === "m2" ? "m2" : "paper1"}/${row.year}`}
                            className="inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline"
                          >
                            <BarChart3 className="size-3.5" />
                            {text("分析", "Stats")}
                          </Link>
                        ) : (
                          <span className="text-xs text-muted-foreground">—</span>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>
      ) : (
        <>
          <div className="grid sm:grid-cols-2 lg:grid-cols-[1.5fr_1fr_1fr_1fr] gap-3 mb-4">
            <div className="relative">
              <Search className="absolute left-3 top-3 size-4 text-muted-foreground" />
              <Input
                aria-label={text("搜尋文件", "Search documents")}
                value={search}
                onChange={e => setSearch(e.target.value)}
                placeholder={text(
                  "搜尋年份、文件或課題…",
                  "Search year, document or topic…"
                )}
                className="pl-9"
              />
            </div>
            <select
              aria-label={text("文件語言", "Document language")}
              className="h-10 w-full min-w-0 rounded-md border border-input bg-background px-3 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              value={fileLang}
              onChange={e => setFileLang(e.target.value as FileLanguage)}
            >
              <option value="all">{text("文件語言：全部", "Language: all")}</option>
              <option value="zh">{text("中文版文件", "Chinese documents")}</option>
              <option value="en">{text("英文版文件", "English documents")}</option>
              <option value="shared">
                {text(
                  "共用／未能單一語言分類",
                  "Shared / no single-language classification"
                )}
              </option>
            </select>
            <select
              aria-label={text("年份", "Year")}
              className="h-10 w-full min-w-0 rounded-md border border-input bg-background px-3 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              value={year}
              onChange={e => setYear(e.target.value)}
            >
              <option value="all">
                {text("所有年份／課題集", "All years / topics")}
              </option>
              {years.map(y => (
                <option key={y} value={y}>
                  {y === "TOPIC"
                    ? text("課題試題集", "Topic collections")
                    : y === "PP"
                      ? text("練習卷 PP", "Practice PP")
                      : y === "SP"
                        ? text("樣本卷 SP", "Sample SP")
                        : y}
                </option>
              ))}
            </select>
            <select
              aria-label={text("文件類型", "Document type")}
              className="h-10 w-full min-w-0 rounded-md border border-input bg-background px-3 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              value={kind}
              onChange={e => setKind(e.target.value as KindFilter)}
            >
              <option value="all">
                {text("所有文件類型", "All document types")}
              </option>
              <option value="papers">
                {text("只看試卷（P1 / P2 / M2）", "Papers only (P1 / P2 / M2)")}
              </option>
              {Object.entries(kindNames)
                .filter(([k]) =>
                  subject === "m2" ? !["paper1", "paper2"].includes(k) : true
                )
                .map(([k, names]) => (
                  <option key={k} value={k}>
                    {k === "paper" && subject === "compulsory"
                      ? text("P1 / P2 合併試題", "P1 / P2 combined paper")
                      : names[zh ? 0 : 1]}
                  </option>
                ))}
            </select>
          </div>
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground mb-5">
            <div className="flex flex-wrap items-center gap-2">
              <Button
                size="sm"
                variant={kind === "papers" ? "default" : "outline"}
                aria-pressed={kind === "papers"}
                onClick={() => setKind(kind === "papers" ? "all" : "papers")}
                className="h-7 text-xs"
              >
                <ListFilter className="size-3" />
                {text("只看試卷", "Papers only")}
              </Button>
              <span>
                {text(
                  "文件語言與介面語言獨立；共用來源另列。",
                  "Document language is independent of UI language."
                )}
              </span>
            </div>
            <button
              type="button"
              className="text-primary font-medium rounded-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              onClick={resetFilters}
            >
              {text("重設為學生下載", "Reset to student downloads")}
            </button>
          </div>
        </>
      )}
      {error && (
        <p
          role="alert"
          className="rounded-lg bg-destructive/10 text-destructive p-3 mb-4 text-sm"
        >
          {error}
        </p>
      )}
      {viewMode === "list" && (
        <p
          className="text-sm text-muted-foreground mb-4"
          role="status"
          aria-live="polite"
        >
          {status === "saved"
            ? text(
                `顯示 ${visibleCards.length} 份不同 PDF · 對應 ${filtered.length} 筆來源紀錄`,
                `Showing ${visibleCards.length} unique PDFs · from ${filtered.length} source records`
              )
            : text(
                `顯示 ${filtered.length} 筆來源紀錄（不合併來源）`,
                `Showing ${filtered.length} source records (not combined)`
              )}{" "}
          · {text("收集日期", "Collected")} {catalog.collectedAt}
        </p>
      )}
      {viewMode === "list" && !filtered.length && (
        <div className="rounded-xl border border-dashed p-10 text-center text-muted-foreground">
          <FolderOpen className="size-8 mx-auto mb-3" />
          {text(
            "沒有符合條件的文件。請重設篩選，或改選其他文件語言。",
            "No matching documents. Reset filters or choose another document language."
          )}
        </div>
      )}
      {viewMode === "list" && filteredYears.map(y => (
        <section key={y} className="mb-8">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border pb-3 mb-4">
            <div>
              <h2 className="font-display font-bold text-xl">{yearLabel(y)}</h2>
              <p className="text-xs text-muted-foreground mt-1">
                {status === "saved"
                  ? text(
                      `${visibleCards.filter(card => card.doc.year === y).length} 份不同 PDF`,
                      `${visibleCards.filter(card => card.doc.year === y).length} unique PDFs`
                    )
                  : text(
                      `${filtered.filter(doc => doc.year === y).length} 筆來源紀錄`,
                      `${filtered.filter(doc => doc.year === y).length} source records`
                    )}
              </p>
            </div>
            {/^20\d\d$/.test(y) && (
              <div className="flex flex-wrap gap-3">
                {(subject === "m2" ? ["m2"] : ["paper1", "paper2"]).map(p => (
                  <Link
                    key={p}
                    href={`/${p}/${y}`}
                    className="text-xs font-semibold text-primary flex items-center gap-1"
                  >
                    <BarChart3 className="size-3.5" />
                    {p === "paper1" ? "P1" : p === "paper2" ? "P2" : "M2"}{" "}
                    {text("題目表現", "performance")}
                  </Link>
                ))}
              </div>
            )}
          </div>
          {kindGroups.map(group => {
            const cards = visibleCards
              .filter(
                card =>
                  card.doc.year === y && group.kinds.includes(card.doc.kind)
              )
              .sort(
                (a, b) =>
                  group.kinds.indexOf(a.doc.kind) -
                  group.kinds.indexOf(b.doc.kind)
              );
            if (!cards.length) return null;
            return (
              <section
                key={group.id}
                aria-labelledby={`${y}-${group.id}`}
                className="mb-5"
              >
                <div className="flex flex-wrap items-baseline gap-2 mb-3">
                  <h3
                    id={`${y}-${group.id}`}
                    className="text-sm font-semibold text-primary"
                  >
                    {group.id === "papers"
                      ? text(
                          subject === "m2" ? "M2 試卷" : "P1 / P2 試卷",
                          subject === "m2"
                            ? "M2 question papers"
                            : "P1 / P2 question papers"
                        )
                      : group.names[zh ? 0 : 1]}
                  </h3>
                  <span className="text-xs text-muted-foreground">
                    {cards.length}{" "}
                    {status === "saved"
                      ? text("份不同 PDF", "unique PDFs")
                      : text("筆來源紀錄", "source records")}
                  </span>
                </div>
                <div className="grid md:grid-cols-2 xl:grid-cols-3 gap-3">
                  {cards.map(({ doc, sources }) => (
                    <article
                      key={doc.id}
                      className="min-w-0 rounded-xl border border-border/60 bg-card p-4 flex flex-col hover:shadow-md hover:shadow-primary/5 transition-shadow"
                    >
                      <div className="flex flex-wrap items-center gap-2 mb-3">
                        <Badge
                          variant="outline"
                          className="max-w-full whitespace-normal text-left text-[11px]"
                        >
                          {languageLabel(doc)}
                        </Badge>
                        <Badge
                          className={`max-w-full whitespace-normal text-left text-[11px] border-0 ${statusGroup(doc) === "saved" ? "bg-emerald-50 text-emerald-800" : statusGroup(doc) === "view" ? "bg-amber-50 text-amber-800" : "bg-muted text-muted-foreground"}`}
                        >
                          {stateLabel(doc)}
                        </Badge>
                      </div>
                      <h4 className="font-semibold text-base flex gap-2 items-start">
                        <FileText className="size-4 text-primary shrink-0 mt-1" />
                        <span className="min-w-0 break-words">
                          {documentTitle(doc)}
                          {doc.extractedM2 &&
                            text("・M2 頁面節錄", " · M2 excerpt")}
                        </span>
                      </h4>
                      <p className="text-xs text-muted-foreground mt-2 leading-relaxed break-words">
                        {provenance(doc)}
                      </p>
                      {doc.sourceName && (
                        <p className="text-[11px] font-medium text-primary mt-2 break-words">
                          {doc.sourceName}
                        </p>
                      )}
                      {sources.length > 1 && (
                        <details className="text-[11px] text-muted-foreground mt-2">
                          <summary className="cursor-pointer text-primary rounded-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
                            {text(
                              `${sources.length} 筆來源紀錄 · 相同 PDF，只需下載一次`,
                              `${sources.length} source records · identical PDF, one download`
                            )}
                          </summary>
                          <ul className="space-y-2 mt-2 border-l border-border pl-3">
                            {sources.map(source => (
                              <li
                                key={source.id}
                                className="break-words leading-relaxed"
                              >
                                <p className="font-medium">
                                  {source.sourceName || source.label}
                                  {source.edition ? ` · ${source.edition}` : ""}
                                </p>
                                <p>{provenance(source)}</p>
                                {source.retentionNotice && (
                                  <p className="text-amber-800">
                                    {source.retentionNotice}
                                  </p>
                                )}
                                {safeUrl(source.url) && (
                                  <a
                                    href={safeUrl(source.url)}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="inline-flex items-center gap-1 text-primary py-1"
                                  >
                                    {text("查看此來源", "View this source")}
                                    <ExternalLink className="size-3" />
                                  </a>
                                )}
                              </li>
                            ))}
                          </ul>
                        </details>
                      )}
                      {doc.retentionNotice && (
                        <p className="text-[11px] text-amber-800 mt-2 break-words">
                          {doc.retentionNotice}
                        </p>
                      )}
                      <p className="text-[11px] text-muted-foreground mt-2">
                        {doc.status === "restricted"
                          ? doc.retentionNotice
                            ? text(
                                "原檔限制學生使用或分發，本站不提供學生 PDF 下載。",
                                "Source limits student access or distribution; no student PDF is hosted."
                              )
                            : text(
                                "原站禁止下載；未繞過限制。",
                                "Owner disables downloads; restrictions respected."
                              )
                          : doc.status === "external"
                            ? doc.originalDownload
                              ? text(
                                  "使用原站 PDF 入口；未納入本站長期存檔。",
                                  "Use the source PDF link; not archived here."
                                )
                              : text(
                                  "第三方服務可能要求登入或下載授權。",
                                  "Provider may require login or download authorisation."
                                )
                            : doc.status === "unavailable"
                              ? text(
                                  "來源沒有可用檔案，或連結未能取得；請參閱原站。",
                                  "No usable file supplied or link could not be retrieved; check the source."
                                )
                              : doc.bytes
                                ? `${(doc.bytes / 1048576).toFixed(1)} MB · PDF`
                                : ""}
                      </p>
                      {(doc.alternativeSavedId || doc.fallbackSavedId) && (
                        <p className="text-xs text-primary mt-3 leading-relaxed">
                          {zh
                            ? doc.alternativeNote || doc.fallbackNote
                            : doc.alternativeSavedId
                              ? "A saved same-year, same-language alternative is available. Its edition or coverage may differ from this source."
                              : "A labelled exemplar, statistics report or topic index PDF is available; it is not the missing original document."}
                        </p>
                      )}
                      <div className="flex flex-wrap gap-2 mt-auto pt-4">
                        {doc.status === "saved" && (
                          <div className="grid grid-cols-2 gap-2 w-full">
                            <Button
                              size="sm"
                              className="h-9 text-xs"
                              disabled={Boolean(busy)}
                              onClick={() => fileAction(doc, "download")}
                              aria-label={text(
                                `下載 ${doc.year} ${documentTitle(doc)} ${languageLabel(doc)} PDF`,
                                `Download ${doc.year} ${documentTitle(doc)} ${languageLabel(doc)} PDF`
                              )}
                            >
                              {busy === doc.id ? (
                                <Loader2 className="size-3.5 animate-spin" />
                              ) : (
                                <Download className="size-3.5" />
                              )}
                              {text("下載 PDF", "Download")}
                            </Button>
                            <Button
                              size="sm"
                              variant="outline"
                              className="h-9 text-xs"
                              disabled={Boolean(busy)}
                              onClick={() => fileAction(doc, "preview")}
                              aria-label={text(
                                `預覽 ${doc.year} ${documentTitle(doc)} 及題目數據`,
                                `Preview ${doc.year} ${documentTitle(doc)} and question data`
                              )}
                            >
                              {text("預覽＋數據", "Preview")}
                            </Button>
                          </div>
                        )}
                        {doc.status !== "saved" &&
                          (doc.alternativeSavedId || doc.fallbackSavedId) &&
                          savedAlternative(
                            doc.alternativeSavedId || doc.fallbackSavedId
                          ) && (
                            <Button
                              size="sm"
                              variant="outline"
                              className="max-w-full h-auto min-h-8 whitespace-normal text-left py-2"
                              disabled={Boolean(busy)}
                              onClick={() => {
                                const alternative = savedAlternative(
                                  doc.alternativeSavedId || doc.fallbackSavedId
                                );
                                if (alternative)
                                  void fileAction(alternative, "preview");
                              }}
                            >
                              <FileText className="size-3.5" />
                              {doc.alternativeSavedId
                                ? text(
                                    "開啟已存替代 PDF",
                                    "Open saved alternative PDF"
                                  )
                                : text("開啟補充 PDF", "Open fallback PDF")}
                            </Button>
                          )}
                        {safeUrl(
                          doc.status === "unavailable" ? doc.source : doc.url
                        ) && (
                          <a
                            href={safeUrl(
                              doc.status === "unavailable"
                                ? doc.source
                                : doc.url
                            )}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 text-xs text-muted-foreground hover:text-primary py-2"
                          >
                            {doc.originalDownload
                              ? text("原站 PDF", "Source PDF")
                              : text("原站", "Source")}
                            <ExternalLink className="size-3" />
                          </a>
                        )}
                      </div>
                    </article>
                  ))}
                </div>
              </section>
            );
          })}
          {year !== "all" && /^20\d\d$/.test(y) && (
            <div className="mt-4">
              <PerformancePanel year={y} subject={subject} />
            </div>
          )}
        </section>
      ))}
      <div className="rounded-xl bg-muted/40 p-4 text-xs text-muted-foreground leading-relaxed">
        {text(
          "來源文件與題目統計分開保存。保存不代表文件是官方原版：考生示例、自編題解和中文評論已另外標示。版權屬原作者及考評局，請按原站條款及合法學習用途使用。",
          "Documents and performance statistics are stored separately. Saved does not mean official: exemplars, author-written solutions and Chinese commentary are labelled. Copyright remains with the original authors and HKEAA; follow source terms and lawful study use."
        )}
      </div>
      <Dialog
        open={Boolean(preview)}
        onOpenChange={open => {
          if (!open && preview) {
            URL.revokeObjectURL(preview.url);
            blobUrls.current.delete(preview.url);
            setPreview(null);
          }
        }}
      >
        <DialogContent className="sm:max-w-[1200px] w-[calc(100%_-_2rem)] max-h-[90vh] overflow-y-auto">
          <DialogTitle>
            {preview?.doc.year} · {preview && documentTitle(preview.doc)} ·{" "}
            {preview && languageLabel(preview.doc)}
            {preview?.doc.extractedM2 && text("・M2 頁面節錄", " · M2 excerpt")}
          </DialogTitle>
          {preview && (
            <div className="grid lg:grid-cols-[1.65fr_1fr] gap-4">
              <div>
                <div className="flex flex-wrap gap-2 mb-3">
                  <Button asChild size="sm">
                    <a
                      href={preview.url}
                      download={
                        preview.doc.filename ||
                        `${preview.doc.year}-${preview.doc.kind}.pdf`
                      }
                    >
                      <Download className="size-4" />
                      {text("下載此 PDF", "Download this PDF")}
                    </a>
                  </Button>
                  <a
                    href={preview.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-sm text-primary py-2"
                  >
                    {text("獨立開啟 PDF", "Open PDF separately")}
                  </a>
                </div>
                <iframe
                  title={text("試卷 PDF 預覽", "Paper PDF preview")}
                  src={preview.url}
                  className="w-full h-[55vh] lg:h-[65vh] rounded-lg border border-border"
                />
                <p className="text-xs text-muted-foreground mt-2">
                  {text(
                    "手機若未顯示預覽，請下載或獨立開啟 PDF。",
                    "If mobile preview is unavailable, download or open the PDF separately."
                  )}
                </p>
              </div>
              <div>
                <p className="text-xs text-muted-foreground mb-3 leading-relaxed">
                  {provenance(preview.doc)}
                </p>
                {preview.doc.kind === "topicindex" && (
                  <div className="rounded-xl bg-primary/5 p-4 mb-3 text-sm leading-relaxed">
                    <p>
                      {text(
                        "此 PDF 已列出歷年真實題號及得分率，請配合年度原試卷練習；不是原站課題試題集全文。",
                        "This PDF lists actual yearly question IDs and rates. Use the corresponding original yearly papers; it is not the source collection’s full question text."
                      )}
                    </p>
                    <Link
                      href="/topics"
                      className="inline-flex items-center gap-1 text-primary font-semibold mt-2"
                    >
                      {text(
                        "查看公開課題分析及趨勢",
                        "Explore public topic analysis & trends"
                      )}
                      <ArrowRight className="size-4" />
                    </Link>
                  </div>
                )}
                <PerformancePanel
                  key={preview.doc.id}
                  year={preview.doc.year}
                  subject={preview.doc.subject}
                  initialPaper={
                    preview.doc.kind === "paper2"
                      ? "paper2"
                      : preview.doc.subject === "m2"
                        ? "m2"
                        : "paper1"
                  }
                />
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
