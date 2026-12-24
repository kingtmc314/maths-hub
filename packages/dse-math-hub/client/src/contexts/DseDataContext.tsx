import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import bundledSnapshot from "@/data/dseData.json";

export interface LongQuestion {
  q: string;
  full: number;
  mean: number;
  pct: number;
}

export interface MultipleChoiceQuestion {
  q: number;
  ans: string;
  A: number;
  B: number;
  C: number;
  D: number;
}

export interface TopicEntry {
  topic: string;
  questions: string;
}

export type AnalysisPaper = "paper1" | "paper2" | "m2";

// Widen year keys instead of freezing the API to the bundled 2012–2026 years.
// All original sections, including currently unused content, remain available.
export interface DseData {
  paper1: Record<string, LongQuestion[]>;
  paper2: Record<string, MultipleChoiceQuestion[]>;
  paper2_summary: Record<string, Record<string, { ans: string; rate: number }>>;
  paper1_topics: Record<string, TopicEntry[]>;
  paper2_topics: Record<string, Record<string, string>>;
  m2: Record<string, LongQuestion[]>;
  m2_topics: Record<string, TopicEntry[]>;
  cutoff: typeof bundledSnapshot.cutoff;
  m2_cutoff: typeof bundledSnapshot.m2_cutoff;
  syllabus: typeof bundledSnapshot.syllabus;
  paper1_pdfs: Record<string, string>;
  paper2_pdfs: Record<string, string>;
  m2_pdfs: Record<string, string>;
  mathseasy_links: Record<string, string>;
  available_years: Record<AnalysisPaper, string[]>;
  [section: string]: unknown;
}

export interface StatisticsResponse {
  data: DseData;
  sha256: string;
  updatedAt: string;
  source: "supabase";
}

export const BUNDLED_STATISTICS_SHA256 =
  "22fb6d6bc906d8c5b90dd8dd8a03ffe0dabe3372a9e7474691225a9dfe7e6c5b";
export const STATISTICS_REFRESH_INTERVAL_MS = 15 * 60 * 1000;
export const STATISTICS_TIMEOUT_MS = 10 * 1000;
const FOCUS_REFRESH_MIN_INTERVAL_MS = 60 * 1000;

const isRecord = (value: unknown): value is Record<string, unknown> =>
  value !== null && typeof value === "object" && !Array.isArray(value);
const isString = (value: unknown): value is string => typeof value === "string";
const isFiniteNumber = (value: unknown): value is number =>
  typeof value === "number" && Number.isFinite(value);
const isYear = (value: unknown): value is string =>
  isString(value) && /^\d{4}$/.test(value);

function recordOf(
  value: unknown,
  validate: (entry: unknown) => boolean,
  yearKeys = false
): boolean {
  return (
    isRecord(value) &&
    Object.entries(value).every(
      ([key, entry]) => (!yearKeys || isYear(key)) && validate(entry)
    )
  );
}

function arrayOf(value: unknown, validate: (entry: unknown) => boolean): boolean {
  return Array.isArray(value) && value.every(validate);
}

function isLongQuestion(value: unknown): boolean {
  return (
    isRecord(value) &&
    isString(value.q) &&
    [value.full, value.mean, value.pct].every(isFiniteNumber)
  );
}

function isMultipleChoiceQuestion(value: unknown): boolean {
  return (
    isRecord(value) &&
    Number.isInteger(value.q) &&
    (value.q as number) > 0 &&
    isString(value.ans) &&
    /^[ABCD]$/.test(value.ans) &&
    [value.A, value.B, value.C, value.D].every(isFiniteNumber)
  );
}

function isTopicEntry(value: unknown): boolean {
  return isRecord(value) && isString(value.topic) && isString(value.questions);
}

function isCutoff(value: unknown): boolean {
  return (
    isRecord(value) &&
    Number.isInteger(value.year) &&
    Object.values(value).every(isFiniteNumber)
  );
}

/** Reject partial/malformed snapshots; never silently drop an original section. */
export function isDseData(value: unknown): value is DseData {
  if (!isRecord(value)) return false;
  if (!Object.keys(bundledSnapshot).every(key => Object.hasOwn(value, key))) {
    return false;
  }
  return (
    recordOf(value.paper1, rows => arrayOf(rows, isLongQuestion), true) &&
    recordOf(value.paper2, rows => arrayOf(rows, isMultipleChoiceQuestion), true) &&
    recordOf(value.m2, rows => arrayOf(rows, isLongQuestion), true) &&
    recordOf(
      value.paper2_summary,
      rows =>
        recordOf(
          rows,
          row =>
            isRecord(row) &&
            isString(row.ans) &&
            /^[ABCD]$/.test(row.ans) &&
            isFiniteNumber(row.rate)
        ),
      true
    ) &&
    recordOf(value.paper1_topics, rows => arrayOf(rows, isTopicEntry), true) &&
    recordOf(value.paper2_topics, rows => recordOf(rows, isString), true) &&
    recordOf(value.m2_topics, rows => arrayOf(rows, isTopicEntry), true) &&
    arrayOf(value.cutoff, isCutoff) &&
    arrayOf(value.m2_cutoff, isCutoff) &&
    arrayOf(value.syllabus, row => recordOf(row, isString)) &&
    recordOf(value.paper1_pdfs, isString) &&
    recordOf(value.paper2_pdfs, isString) &&
    recordOf(value.m2_pdfs, isString) &&
    recordOf(value.mathseasy_links, isString) &&
    isRecord(value.available_years) &&
    (["paper1", "paper2", "m2"] as const).every(paper =>
      arrayOf(value.available_years && (value.available_years as Record<string, unknown>)[paper], isYear)
    )
  );
}

export function isStatisticsResponse(value: unknown): value is StatisticsResponse {
  return (
    isRecord(value) &&
    value.source === "supabase" &&
    isString(value.sha256) &&
    /^[a-fA-F0-9]{64}$/.test(value.sha256) &&
    isString(value.updatedAt) &&
    Number.isFinite(Date.parse(value.updatedAt)) &&
    isDseData(value.data)
  );
}

/** Same-origin public API only: no Supabase credentials or vault password. */
export async function fetchDseStatistics(
  signal: AbortSignal,
  timeoutMs = STATISTICS_TIMEOUT_MS,
  fetcher: typeof fetch = fetch
): Promise<StatisticsResponse> {
  const controller = new AbortController();
  let timedOut = false;
  const cancel = () => controller.abort();
  signal.addEventListener("abort", cancel, { once: true });
  const timeout = setTimeout(() => {
    timedOut = true;
    controller.abort();
  }, timeoutMs);
  let onAbort: () => void = () => {};
  const aborted = new Promise<never>((_, reject) => {
    onAbort = () =>
      reject(
        timedOut
          ? new Error("statistics-timeout")
          : new DOMException("Statistics request aborted", "AbortError")
      );
    controller.signal.addEventListener("abort", onAbort, { once: true });
  });
  if (signal.aborted) controller.abort();

  try {
    const request = async () => {
      if (controller.signal.aborted) throw new DOMException("Aborted", "AbortError");
      const response = await fetcher("/api/statistics", {
        signal: controller.signal,
        headers: { Accept: "application/json" },
        cache: "no-store",
        credentials: "omit",
      });
      if (!response.ok) throw new Error(`statistics-http-${response.status}`);
      const contentType = response.headers.get("content-type") || "";
      // A local Vite/static server may return index.html with HTTP 200.
      if (!/^application\/(?:[\w.-]+\+)?json(?:\s*;|$)/i.test(contentType)) {
        throw new Error("statistics-not-json");
      }
      const payload: unknown = await response.json();
      if (!isStatisticsResponse(payload)) throw new Error("statistics-invalid-data");
      return payload;
    };
    return await Promise.race([request(), aborted]);
  } finally {
    clearTimeout(timeout);
    signal.removeEventListener("abort", cancel);
    controller.signal.removeEventListener("abort", onAbort);
  }
}

export interface DseDataState {
  data: DseData;
  source: "bundled" | "supabase";
  status: "loading" | "live" | "fallback" | "stale";
  isRefreshing: boolean;
  sha256: string;
  updatedAt: string | null;
  lastSyncedAt: string | null;
  error: string | null;
}

interface DseDataContextValue extends DseDataState {
  refresh: () => void;
}

const DseDataContext = createContext<DseDataContextValue | undefined>(undefined);

const IS_STATIC_BUNDLE =
  import.meta.env.BASE_URL === "./" ||
  (typeof window !== "undefined" && /\/apps\/dse-math-hub\//.test(window.location.pathname));

export function DseDataProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<DseDataState>({
    data: bundledSnapshot,
    source: "bundled",
    status: IS_STATIC_BUNDLE ? "fallback" : "loading",
    isRefreshing: !IS_STATIC_BUNDLE,
    sha256: BUNDLED_STATISTICS_SHA256,
    updatedAt: null,
    lastSyncedAt: null,
    error: null,
  });
  const refreshRef = useRef<() => void>(() => {});
  const refresh = useCallback(() => refreshRef.current(), []);

  useEffect(() => {
    if (IS_STATIC_BUNDLE) {
      return;
    }
    let disposed = false;
    let activeRequest: AbortController | null = null;
    let lastAttemptAt = 0;

    const sync = async () => {
      if (disposed || activeRequest) return;
      lastAttemptAt = Date.now();
      const controller = new AbortController();
      activeRequest = controller;
      setState(previous => ({ ...previous, isRefreshing: true }));
      try {
        const response = await fetchDseStatistics(controller.signal);
        if (disposed || controller.signal.aborted) return;
        // Replace the complete snapshot, not just metadata or a merge that
        // would resurrect years/records deliberately deleted in Supabase.
        setState({
          data: response.data,
          source: "supabase",
          status: "live",
          isRefreshing: false,
          sha256: response.sha256,
          updatedAt: response.updatedAt,
          lastSyncedAt: new Date().toISOString(),
          error: null,
        });
      } catch (error) {
        if (disposed || controller.signal.aborted) return;
        setState(previous => ({
          ...previous,
          status: previous.source === "supabase" ? "stale" : "fallback",
          isRefreshing: false,
          error: error instanceof Error ? error.message : "statistics-unavailable",
        }));
      } finally {
        if (activeRequest === controller) activeRequest = null;
      }
    };
    refreshRef.current = () => void sync();
    void sync();
    const interval = window.setInterval(() => {
      if (document.visibilityState !== "hidden") void sync();
    }, STATISTICS_REFRESH_INTERVAL_MS);
    const onFocus = () => {
      if (Date.now() - lastAttemptAt >= FOCUS_REFRESH_MIN_INTERVAL_MS) void sync();
    };
    const onVisibilityChange = () => {
      if (document.visibilityState === "visible") onFocus();
    };
    window.addEventListener("focus", onFocus);
    window.addEventListener("online", onFocus);
    document.addEventListener("visibilitychange", onVisibilityChange);
    return () => {
      disposed = true;
      activeRequest?.abort();
      refreshRef.current = () => {};
      window.clearInterval(interval);
      window.removeEventListener("focus", onFocus);
      window.removeEventListener("online", onFocus);
      document.removeEventListener("visibilitychange", onVisibilityChange);
    };
  }, []);

  const value = useMemo(() => ({ ...state, refresh }), [state, refresh]);
  return <DseDataContext.Provider value={value}>{children}</DseDataContext.Provider>;
}

export function useDseData(): DseDataContextValue {
  const context = useContext(DseDataContext);
  if (!context) throw new Error("useDseData must be used within DseDataProvider");
  return context;
}

/** Actual question-map keys are authoritative if available_years lags behind. */
export function getDseYears(data: DseData, paper: AnalysisPaper): string[] {
  return Object.keys(data[paper]).sort((a, b) => Number(a) - Number(b));
}

/** Keep a valid user choice; follow route changes and recover deleted years. */
export function useDseYear(paper: AnalysisPaper, requestedYear?: string) {
  const { data, source } = useDseData();
  const years = useMemo(() => getDseYears(data, paper), [data, paper]);
  const latestYear = years[years.length - 1] || "";
  const [choice, setSelectedYear] = useState(requestedYear || latestYear);
  const previousRequestedYear = useRef(requestedYear);
  const selectedYear = years.includes(choice) ? choice : latestYear;

  useEffect(() => {
    if (previousRequestedYear.current !== requestedYear) {
      previousRequestedYear.current = requestedYear;
      setSelectedYear(requestedYear || latestYear);
    } else if (choice !== selectedYear) {
      // A /paper1/2027 link may be newer than the bundled snapshot. Keep its
      // intent until the API arrives, while rendering a safe available year.
      if (source === "bundled" && choice === requestedYear) return;
      setSelectedYear(selectedYear);
    }
  }, [requestedYear, latestYear, choice, selectedYear, source]);

  return { years, selectedYear, setSelectedYear };
}
