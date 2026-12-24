/**
 * Smart question-topic matching & HKDSE statistical aggregation utility.
 *
 * Handles all HKDSE Paper 1, Paper 2, and M2 question reference formats:
 * - Simple: "3", "15", "Q14"
 * - Bare sub-part letter: "Q14a", "12b", "Q12b(i)"
 * - Parenthesized sub-parts: "14(a)", "14(b)(i)", "14(b)(ii)", "11(a)(i)(1)"
 * - Multi-part inside parens: "6(a,b)", "19(c)(i,ii)"
 * - Sub-part ranges: "14(a)-(b)", "14(a-c)", "3(a-c)", "19(c)(i)-(iii)"
 * - Hyphenated nested sub-parts: "10(b-ii)", "19(c-i,ii)"
 * - Carry-over base across commas or spaces: "18(a), (b)", "18(b) (c)", "18(b)(i), (b)(ii)", "19(a), (b)(i)"
 * - Whole-question ranges: "1-3", "7-9"
 * - Multiple comma-separated refs: "10, 12(b), 16(b), 19", "Q10a, Q10b, Q8"
 */

export interface Paper1Question {
  q: string;
  full: number;
  mean: number;
  pct: number;
}

export interface Paper2Question {
  q: number;
  ans: string;
  A: number;
  B: number;
  C: number;
  D: number;
}

export interface M2Question {
  q: string;
  full: number;
  mean: number;
  pct: number;
}

export interface TopicRefEntry {
  topic: string;
  questions: string;
}

export interface ParsedQuestionRef {
  base: number;
  part?: string;
  subpart?: string;
  subsubpart?: string;
}

export interface WeightedMeanSummary {
  totalFull: number;
  totalMean: number;
  weightedPct: number;
}

export interface MatchRateReport {
  totalRefs: number;
  matchedRefs: number;
  unmatchedRefs: Array<{ year: string; topic: string; ref: string }>;
  matchRate: number; // 0..100
}

export interface TopicQuestionRecord {
  year: string;
  paper: "paper1" | "paper2" | "m2";
  baseNo: number;
  /** Display label, e.g. "Q14(a)" or "Q14 (a), (b)" */
  question: string;
  /** Exact matched sub-part IDs (deduplicated) */
  subParts: string[];
  topic: string;
  /** True mark-weighted score % for P1/M2 (sum(mean)/sum(full)*100) or correct rate % for P2 */
  performance: number;
  fullMarks?: number;
  meanMarks?: number;
  answer?: string;
}

export interface TopicAnalyticsItem {
  topic: string;
  /** Average score % across deduplicated (paper, year, baseNo) question records */
  avgScore: number;
  /** Mark-weighted score % across all P1/M2 sub-parts (or avgScore for P2-only) */
  markWeightedScore: number;
  /** Distinct (paper, year, baseNo) questions (zero double-counting!) */
  totalQuestions: number;
  /** Distinct matched sub-part rows */
  totalSubParts: number;
  totalFullMarks: number;
  yearsAppeared: number;
  yearScores: Array<{ year: string; avg: number; p1Avg?: number; p2Avg?: number; m2Avg?: number; count: number }>;
  trend: "up" | "down" | "stable";
  category: "J" | "S" | "M2" | "C" | "O";
  papers: Array<"paper1" | "paper2" | "m2">;
  records: TopicQuestionRecord[];
}

const ROMAN_ORDER = ["i", "ii", "iii", "iv", "v", "vi", "vii", "viii"];

function expandLetterRange(start: string, end: string): string[] {
  const s = start.toLowerCase().charCodeAt(0);
  const e = end.toLowerCase().charCodeAt(0);
  if (s > e || e - s > 10) return [start.toLowerCase(), end.toLowerCase()];
  const out: string[] = [];
  for (let c = s; c <= e; c++) out.push(String.fromCharCode(c));
  return out;
}

function expandRomanRange(start: string, end: string): string[] {
  const si = ROMAN_ORDER.indexOf(start.toLowerCase());
  const ei = ROMAN_ORDER.indexOf(end.toLowerCase());
  if (si === -1 || ei === -1 || si > ei) return [start.toLowerCase(), end.toLowerCase()];
  return ROMAN_ORDER.slice(si, ei + 1);
}

function isRoman(token: string): boolean {
  return ROMAN_ORDER.includes(token.toLowerCase());
}

/**
 * Split a topic question reference string by commas/semicolons that are NOT inside parentheses.
 * e.g. "6(a,b), 15" -> ["6(a,b)", "15"]
 * e.g. "18(a), (b)" -> ["18(a)", "(b)"]
 */
export function splitTopicRef(ref: string): string[] {
  const parts: string[] = [];
  let current = "";
  let depth = 0;

  for (let i = 0; i < ref.length; i++) {
    const ch = ref[i];
    if (ch === "(" || ch === "（") {
      depth++;
      current += "(";
    } else if (ch === ")" || ch === "）") {
      depth = Math.max(0, depth - 1);
      current += ")";
    } else if ((ch === "," || ch === ";" || ch === "、") && depth === 0) {
      if (current.trim()) parts.push(current.trim());
      current = "";
    } else {
      current += ch;
    }
  }
  if (current.trim()) parts.push(current.trim());

  return parts;
}

/**
 * Parse a single actual question ID from dseData.json (e.g., "14", "14(a)", "14(b)(i)", "11(a)(i)(1)", "Q14a").
 */
export function parseQuestionId(raw: string): ParsedQuestionRef | null {
  const cleaned = String(raw || "")
    .trim()
    .replace(/^Q/i, "")
    .replace(/[–—]/g, "-")
    .replace(/\s+/g, "");
  if (!cleaned) return null;

  const baseMatch = cleaned.match(/^(\d+)(.*)$/);
  if (!baseMatch) return null;
  const base = parseInt(baseMatch[1], 10);
  if (!Number.isFinite(base)) return null;

  let rest = baseMatch[2];
  if (!rest) return { base };

  let part: string | undefined;
  let subpart: string | undefined;
  let subsubpart: string | undefined;

  const bareLetter = rest.match(/^([a-z])(.*)$/i);
  if (bareLetter) {
    part = bareLetter[1].toLowerCase();
    rest = bareLetter[2];
  }

  const parenTokens = Array.from(rest.matchAll(/\(([^)]+)\)/g)).map(m => m[1].trim().toLowerCase());
  for (const tok of parenTokens) {
    if (!part && /^[a-z]-[ivx]+$/.test(tok)) {
      const [p, sp] = tok.split("-");
      part = p;
      subpart = sp;
    } else if (!part && /^[a-z]$/.test(tok)) {
      part = tok;
    } else if (!subpart && isRoman(tok)) {
      subpart = tok;
    } else if (!subpart && /^[a-z]$/.test(tok) && part) {
      subpart = tok;
    } else if (!subsubpart && /^\d+$/.test(tok)) {
      subsubpart = tok;
    } else if (!part) {
      part = tok;
    } else if (!subpart) {
      subpart = tok;
    } else if (!subsubpart) {
      subsubpart = tok;
    }
  }

  return {
    base,
    ...(part ? { part } : {}),
    ...(subpart ? { subpart } : {}),
    ...(subsubpart ? { subsubpart } : {}),
  };
}

function expandLetterList(spec: string): string[] {
  const out: string[] = [];
  for (const piece of spec.split(/[,/]/).map(s => s.trim()).filter(Boolean)) {
    const r = piece.match(/^([a-z])\s*-\s*([a-z])$/i);
    if (r) {
      out.push(...expandLetterRange(r[1], r[2]));
    } else if (/^[a-z]$/i.test(piece)) {
      out.push(piece.toLowerCase());
    }
  }
  return Array.from(new Set(out));
}

function expandRomanList(spec: string): string[] {
  const out: string[] = [];
  for (const piece of spec.split(/[,/]/).map(s => s.trim()).filter(Boolean)) {
    const r = piece.match(/^([ivx]+)\s*-\s*([ivx]+)$/i);
    if (r) {
      out.push(...expandRomanRange(r[1], r[2]));
    } else if (isRoman(piece)) {
      out.push(piece.toLowerCase());
    }
  }
  return Array.from(new Set(out));
}

function expandSubpartsForPart(base: number, part: string, tail: string): ParsedQuestionRef[] {
  const groups = Array.from(tail.matchAll(/\(([^)]+)\)/g)).map(m => m[1].trim());
  if (groups.length === 0) return [{ base, part }];

  const first = groups[0];
  const rest = groups.slice(1);

  if (/^[ivx]+(?:\s*[,-]\s*[ivx]+)*$/i.test(first)) {
    const romans = expandRomanList(first);
    if (rest.length === 0) {
      return romans.map(subpart => ({ base, part, subpart }));
    }
    const subsub = rest[0].toLowerCase();
    return romans.map(subpart => ({ base, part, subpart, subsubpart: subsub }));
  }

  return [{
    base,
    part,
    subpart: first.toLowerCase(),
    ...(rest[0] ? { subsubpart: rest[0].toLowerCase() } : {}),
  }];
}

function expandSuffixForBase(base: number, rawSuffix: string): ParsedQuestionRef[] {
  const suffix = rawSuffix.trim().replace(/[–—]/g, "-");
  if (!suffix) return [{ base }];

  const parenLetterRange = suffix.match(/^\(([a-z])\)\s*-\s*\(([a-z])\)$/i);
  if (parenLetterRange) {
    return expandLetterRange(parenLetterRange[1], parenLetterRange[2]).map(part => ({ base, part }));
  }

  const nestedRomanRange = suffix.match(/^\(([a-z])\)\s*\(([ivx]+)\)\s*-\s*\(([ivx]+)\)$/i);
  if (nestedRomanRange) {
    const part = nestedRomanRange[1].toLowerCase();
    return expandRomanRange(nestedRomanRange[2], nestedRomanRange[3]).map(subpart => ({
      base,
      part,
      subpart,
    }));
  }

  const spaceSiblings = suffix.match(/^\(([a-z])\)(?:\s+\(([a-z])\))+$/i);
  if (spaceSiblings) {
    return Array.from(suffix.matchAll(/\(([a-z])\)/gi)).map(m => ({
      base,
      part: m[1].toLowerCase(),
    }));
  }

  const bareMatch = suffix.match(/^([a-z])(.*)$/i);
  if (bareMatch) {
    const part = bareMatch[1].toLowerCase();
    const tail = bareMatch[2].trim();
    if (!tail) return [{ base, part }];
    return expandSubpartsForPart(base, part, tail);
  }

  const groups = Array.from(suffix.matchAll(/\(([^)]+)\)/g)).map(m => m[1].trim());
  if (groups.length === 0) return [{ base }];

  const first = groups[0];
  const restGroups = groups.slice(1);

  const hyphenNested = first.match(/^([a-z])\s*-\s*([ivx,\s-]+)$/i);
  if (hyphenNested) {
    const part = hyphenNested[1].toLowerCase();
    const subSpec = hyphenNested[2].trim();
    return expandRomanList(subSpec).map(subpart => ({ base, part, subpart }));
  }

  if (/^[a-z](?:\s*[,/-]\s*[a-z])+$/i.test(first) && restGroups.length === 0) {
    const letters = expandLetterList(first);
    return letters.map(part => ({ base, part }));
  }

  if (/^[a-z]$/i.test(first)) {
    const part = first.toLowerCase();
    if (restGroups.length === 0) return [{ base, part }];
    return expandSubpartsForPart(base, part, restGroups.map(g => `(${g})`).join(""));
  }

  const parsed = parseQuestionId(`${base}${suffix}`);
  return parsed ? [parsed] : [{ base }];
}

function refKey(r: ParsedQuestionRef): string {
  return `${r.base}|${r.part ?? ""}|${r.subpart ?? ""}|${r.subsubpart ?? ""}`;
}

/**
 * Parse a full topic reference string into a deduplicated array of ParsedQuestionRef objects.
 */
export function parseTopicRef(topicRef: string): ParsedQuestionRef[] {
  if (!topicRef || !topicRef.trim()) return [];
  const tokens = splitTopicRef(topicRef);
  const results: ParsedQuestionRef[] = [];
  const seen = new Set<string>();
  let lastBase: number | null = null;
  let lastPart: string | undefined = undefined;

  const pushRef = (r: ParsedQuestionRef) => {
    const k = refKey(r);
    if (!seen.has(k)) {
      seen.add(k);
      results.push(r);
    }
  };

  for (const rawToken of tokens) {
    const cleaned = rawToken
      .replace(/^Q/i, "")
      .replace(/[–—]/g, "-")
      .trim();
    if (!cleaned || cleaned === "-") continue;

    const numRange = cleaned.match(/^(\d+)\s*-\s*(\d+)$/);
    if (numRange) {
      const start = parseInt(numRange[1], 10);
      const end = parseInt(numRange[2], 10);
      if (start <= end && end - start <= 50) {
        for (let n = start; n <= end; n++) {
          pushRef({ base: n });
          lastBase = n;
          lastPart = undefined;
        }
        continue;
      }
    }

    const numPrefix = cleaned.match(/^(\d+)(.*)$/);
    if (numPrefix) {
      const base = parseInt(numPrefix[1], 10);
      const suffix = numPrefix[2].trim();
      lastBase = base;
      const expanded = expandSuffixForBase(base, suffix);
      for (const r of expanded) {
        pushRef(r);
        lastPart = r.part;
      }
      continue;
    }

    if (lastBase !== null && cleaned.startsWith("(")) {
      const romanOnly = cleaned.match(/^\(([ivx]+)\)$/i);
      if (romanOnly && lastPart) {
        pushRef({ base: lastBase, part: lastPart, subpart: romanOnly[1].toLowerCase() });
        continue;
      }
      const expanded = expandSuffixForBase(lastBase, cleaned);
      for (const r of expanded) {
        pushRef(r);
        if (r.part) lastPart = r.part;
      }
      continue;
    }
  }

  return results;
}

function matchSingleRefToQuestions<T extends { q: string }>(
  ref: ParsedQuestionRef,
  indexed: Array<{ item: T; parsed: ParsedQuestionRef }>
): T[] {
  const sameBase = indexed.filter(x => x.parsed.base === ref.base);
  if (sameBase.length === 0) return [];

  if (!ref.part) {
    return sameBase.map(x => x.item);
  }

  if (ref.subsubpart && ref.subpart) {
    const exact = sameBase.filter(
      x =>
        x.parsed.part === ref.part &&
        x.parsed.subpart === ref.subpart &&
        x.parsed.subsubpart === ref.subsubpart
    );
    if (exact.length > 0) return exact.map(x => x.item);
  }

  if (ref.subpart) {
    const exactOrChild = sameBase.filter(
      x => x.parsed.part === ref.part && x.parsed.subpart === ref.subpart
    );
    if (exactOrChild.length > 0) return exactOrChild.map(x => x.item);

    const parentPart = sameBase.filter(
      x => x.parsed.part === ref.part && !x.parsed.subpart
    );
    if (parentPart.length > 0) return parentPart.map(x => x.item);
  }

  const partMatch = sameBase.filter(x => x.parsed.part === ref.part);
  if (partMatch.length > 0) return partMatch.map(x => x.item);

  const monolithic = sameBase.filter(x => !x.parsed.part);
  if (monolithic.length > 0) return monolithic.map(x => x.item);

  return [];
}

/**
 * Match a topic reference string to exact Paper 1 or M2 long-question rows,
 * deduplicated by exact question ID `q.q` so repeated or overlapping sub-parts never double-count.
 */
export function matchLongQuestions<T extends { q: string }>(
  topicRef: string,
  yearQuestions: T[]
): T[] {
  const refs = parseTopicRef(topicRef);
  if (refs.length === 0 || yearQuestions.length === 0) return [];

  const indexed: Array<{ item: T; parsed: ParsedQuestionRef }> = [];
  for (const item of yearQuestions) {
    const parsed = parseQuestionId(item.q);
    if (parsed) indexed.push({ item, parsed });
  }

  const matched: T[] = [];
  const seen = new Set<string>();

  for (const ref of refs) {
    const hits = matchSingleRefToQuestions(ref, indexed);
    for (const q of hits) {
      if (!seen.has(q.q)) {
        seen.add(q.q);
        matched.push(q);
      }
    }
  }

  return matched;
}

export function matchPaper1Questions(
  topicRef: string,
  yearQuestions: Paper1Question[]
): Paper1Question[] {
  return matchLongQuestions(topicRef, yearQuestions);
}

export function matchPaper2Questions(
  topicRef: string,
  yearQuestions: Paper2Question[]
): Paper2Question[] {
  const refs = parseTopicRef(topicRef);
  const matched: Paper2Question[] = [];
  const seen = new Set<number>();

  for (const ref of refs) {
    if (seen.has(ref.base)) continue;
    const q = yearQuestions.find(item => item.q === ref.base);
    if (q) {
      seen.add(q.q);
      matched.push(q);
    }
  }

  return matched;
}

export function matchM2Questions(
  topicRef: string,
  yearQuestions: M2Question[]
): M2Question[] {
  return matchLongQuestions(topicRef, yearQuestions);
}

/**
 * Find all exact matching topics for a single Paper 1 or M2 question ID (e.g. "18(b)(i)").
 */
export function findTopicsForLongQuestion<T extends { q: string }>(
  questionId: string,
  topicEntries: TopicRefEntry[],
  yearQuestions: T[]
): string[] {
  const isOos = (t: string) => {
    const low = t.toLowerCase();
    return low.includes("out of syllabus") || low.includes("deleted");
  };

  const normalHits: string[] = [];
  const oosHits: string[] = [];

  for (const entry of topicEntries) {
    const matched = matchLongQuestions(entry.questions, yearQuestions);
    if (matched.some(m => m.q === questionId)) {
      if (isOos(entry.topic)) {
        if (!oosHits.includes(entry.topic)) oosHits.push(entry.topic);
      } else if (!normalHits.includes(entry.topic)) {
        normalHits.push(entry.topic);
      }
    }
  }

  return oosHits.length > 0 ? [...oosHits, ...normalHits] : normalHits;
}

export function countMainQuestions(topicRef: string): number {
  const refs = parseTopicRef(topicRef);
  return new Set(refs.map(r => r.base)).size;
}

/**
 * Compute true mark-weighted percentage: sum(mean) / sum(full) * 100.
 * Never drops 0% questions (allows mean >= 0).
 */
export function computeWeightedMean(
  questions: Array<{ full: number; mean: number }>
): WeightedMeanSummary {
  let totalFull = 0;
  let totalMean = 0;
  for (const q of questions) {
    if (Number.isFinite(q.full) && q.full > 0 && Number.isFinite(q.mean) && q.mean >= 0) {
      totalFull += q.full;
      totalMean += q.mean;
    }
  }
  const weightedPct = totalFull > 0 ? (totalMean / totalFull) * 100 : 0;
  return {
    totalFull,
    totalMean,
    weightedPct,
  };
}

/**
 * Measure exact match rate across all topic references in a paper ("paper1" or "m2").
 */
export function evaluateTopicMatchRate(
  paperQuestionsByYear: Record<string, Array<{ q: string; full: number; mean: number; pct: number }>>,
  topicEntriesByYear: Record<string, TopicRefEntry[]>
): MatchRateReport {
  let totalRefs = 0;
  let matchedRefs = 0;
  const unmatchedRefs: Array<{ year: string; topic: string; ref: string }> = [];

  for (const [year, entries] of Object.entries(topicEntriesByYear)) {
    const yearQs = paperQuestionsByYear[year] || [];
    if (yearQs.length === 0) continue;

    for (const entry of entries) {
      const refs = parseTopicRef(entry.questions);
      for (const ref of refs) {
        totalRefs++;
        const refStr = `${ref.base}${ref.part ? `(${ref.part})` : ""}${ref.subpart ? `(${ref.subpart})` : ""}${ref.subsubpart ? `(${ref.subsubpart})` : ""}`;
        const hits = matchLongQuestions(refStr, yearQs);
        if (hits.length > 0) {
          matchedRefs++;
        } else {
          unmatchedRefs.push({ year, topic: entry.topic, ref: refStr });
        }
      }
    }
  }

  return {
    totalRefs,
    matchedRefs,
    unmatchedRefs,
    matchRate: totalRefs > 0 ? (matchedRefs / totalRefs) * 100 : 100,
  };
}

export interface TopicAnalyticsDataInput {
  paper1: Record<string, Paper1Question[]>;
  paper2: Record<string, Paper2Question[]>;
  paper1_topics: Record<string, TopicRefEntry[]>;
  paper2_topics: Record<string, Record<string, string>>;
  m2: Record<string, M2Question[]>;
  m2_topics: Record<string, TopicRefEntry[]>;
}

export interface TopicAnalyticsOptions {
  papers?: Array<"paper1" | "paper2" | "m2">;
}

export interface TopicAnalyticsResult {
  topics: TopicAnalyticsItem[];
  matchStats: {
    paper1: MatchRateReport;
    m2: MatchRateReport;
    combinedRate: number;
  };
}

function getTopicCategory(topic: string, papers: Set<"paper1" | "paper2" | "m2">): "J" | "S" | "M2" | "C" | "O" {
  if (topic.toLowerCase().includes("out of syllabus") || topic.toLowerCase().includes("deleted")) return "O";
  if (papers.has("m2") && !papers.has("paper1") && !papers.has("paper2")) return "M2";
  if (topic.startsWith("J")) return "J";
  if (topic.startsWith("S")) return "S";
  if (/^\d+\./.test(topic)) return "C";
  return "O";
}

/**
 * Compute deduplicated, sub-part-accurate, mark-weighted topic analytics across
 * Paper 1, Paper 2, and M2.
 */
export function computeTopicAnalytics(
  dseData: TopicAnalyticsDataInput,
  options: TopicAnalyticsOptions = {}
): TopicAnalyticsResult {
  const includedPapers = new Set<"paper1" | "paper2" | "m2">(
    options.papers ?? ["paper1", "paper2", "m2"]
  );

  type LongBucket = {
    paper: "paper1" | "m2";
    year: string;
    baseNo: number;
    subPartsMap: Map<string, Paper1Question>;
  };

  type TopicAccumulator = {
    papers: Set<"paper1" | "paper2" | "m2">;
    longBuckets: Map<string, LongBucket>;
    mcRecords: Map<string, TopicQuestionRecord>;
  };

  const accMap = new Map<string, TopicAccumulator>();
  const ensureAcc = (topic: string): TopicAccumulator => {
    let acc = accMap.get(topic);
    if (!acc) {
      acc = {
        papers: new Set(),
        longBuckets: new Map(),
        mcRecords: new Map(),
      };
      accMap.set(topic, acc);
    }
    return acc;
  };

  const ingestLongPaper = (
    paper: "paper1" | "m2",
    questionsByYear: Record<string, Paper1Question[]>,
    topicsByYear: Record<string, TopicRefEntry[]>
  ) => {
    for (const [year, entries] of Object.entries(topicsByYear)) {
      const yearQs = questionsByYear[year] || [];
      if (yearQs.length === 0) continue;

      for (const entry of entries) {
        const matched = matchLongQuestions(entry.questions, yearQs);
        if (matched.length === 0) continue;

        const acc = ensureAcc(entry.topic);
        acc.papers.add(paper);

        for (const qData of matched) {
          if (!Number.isFinite(qData.pct) || qData.pct < 0) continue;
          const parsed = parseQuestionId(qData.q);
          if (!parsed) continue;
          const bucketKey = `${paper}::${year}::${parsed.base}`;
          let bucket = acc.longBuckets.get(bucketKey);
          if (!bucket) {
            bucket = {
              paper,
              year,
              baseNo: parsed.base,
              subPartsMap: new Map(),
            };
            acc.longBuckets.set(bucketKey, bucket);
          }
          if (!bucket.subPartsMap.has(qData.q)) {
            bucket.subPartsMap.set(qData.q, qData);
          }
        }
      }
    }
  };

  if (includedPapers.has("paper1")) {
    ingestLongPaper("paper1", dseData.paper1, dseData.paper1_topics);
  }

  if (includedPapers.has("m2")) {
    ingestLongPaper("m2", dseData.m2, dseData.m2_topics);
  }

  if (includedPapers.has("paper2")) {
    for (const [year, questions] of Object.entries(dseData.paper2)) {
      const yearTopicMap = dseData.paper2_topics[year] || {};
      for (const qData of questions) {
        const topic = yearTopicMap[String(qData.q)];
        if (!topic) continue;
        const pct = qData[qData.ans as "A" | "B" | "C" | "D"];
        if (typeof pct !== "number" || !Number.isFinite(pct) || pct < 0) continue;

        const acc = ensureAcc(topic);
        acc.papers.add("paper2");
        const recKey = `paper2::${year}::${qData.q}`;
        if (!acc.mcRecords.has(recKey)) {
          acc.mcRecords.set(recKey, {
            year,
            paper: "paper2",
            baseNo: qData.q,
            question: `Q${qData.q}`,
            subParts: [String(qData.q)],
            topic,
            performance: pct,
            answer: qData.ans,
          });
        }
      }
    }
  }

  const topics: TopicAnalyticsItem[] = [];

  for (const [topic, acc] of Array.from(accMap.entries())) {
    const records: TopicQuestionRecord[] = [];
    let totalSubParts = 0;
    let totalFullMarks = 0;
    let totalMeanMarks = 0;

    for (const bucket of Array.from(acc.longBuckets.values())) {
      const subParts = Array.from(bucket.subPartsMap.values());
      if (subParts.length === 0) continue;
      totalSubParts += subParts.length;

      const wm = computeWeightedMean(subParts);
      const perf = wm.totalFull > 0
        ? wm.weightedPct
        : subParts.reduce((s, q) => s + q.pct, 0) / subParts.length;
      totalFullMarks += wm.totalFull;
      totalMeanMarks += wm.totalMean;

      const qLabel = subParts.length === 1
        ? `Q${subParts[0].q}`
        : `Q${bucket.baseNo} (${subParts.map(s => s.q.replace(new RegExp(`^${bucket.baseNo}`), "") || "full").join(", ")})`;

      records.push({
        year: bucket.year,
        paper: bucket.paper,
        baseNo: bucket.baseNo,
        question: qLabel,
        subParts: subParts.map(s => s.q),
        topic,
        performance: Math.round(perf * 10) / 10,
        fullMarks: wm.totalFull,
        meanMarks: Math.round(wm.totalMean * 100) / 100,
      });
    }

    for (const rec of Array.from(acc.mcRecords.values())) {
      totalSubParts += 1;
      records.push(rec);
    }

    if (records.length === 0) continue;

    records.sort((a, b) => {
      if (b.year !== a.year) return Number(b.year) - Number(a.year);
      if (a.paper !== b.paper) return a.paper.localeCompare(b.paper);
      return a.baseNo - b.baseNo;
    });

    const avgScore = records.reduce((s, r) => s + r.performance, 0) / records.length;
    const markWeightedScore = totalFullMarks > 0 && acc.mcRecords.size === 0
      ? (totalMeanMarks / totalFullMarks) * 100
      : avgScore;

    const byYear = new Map<string, TopicQuestionRecord[]>();
    for (const r of records) {
      const list = byYear.get(r.year) || [];
      list.push(r);
      byYear.set(r.year, list);
    }

    const yearScores = Array.from(byYear.entries())
      .map(([year, list]) => {
        const p1List = list.filter(r => r.paper === "paper1");
        const p2List = list.filter(r => r.paper === "paper2");
        const m2List = list.filter(r => r.paper === "m2");

        const calcLongPct = (items: TopicQuestionRecord[]) => {
          const f = items.reduce((s, r) => s + (r.fullMarks || 0), 0);
          const m = items.reduce((s, r) => s + (r.meanMarks || 0), 0);
          return f > 0 ? Math.round((m / f) * 1000) / 10 : Math.round((items.reduce((s, r) => s + r.performance, 0) / items.length) * 10) / 10;
        };

        const avg = Math.round((list.reduce((s, r) => s + r.performance, 0) / list.length) * 10) / 10;
        return {
          year,
          avg,
          ...(p1List.length > 0 ? { p1Avg: calcLongPct(p1List) } : {}),
          ...(p2List.length > 0 ? { p2Avg: Math.round((p2List.reduce((s, r) => s + r.performance, 0) / p2List.length) * 10) / 10 } : {}),
          ...(m2List.length > 0 ? { m2Avg: calcLongPct(m2List) } : {}),
          count: list.length,
        };
      })
      .sort((a, b) => Number(a.year) - Number(b.year));

    let trend: "up" | "down" | "stable" = "stable";
    if (yearScores.length >= 3) {
      const recent = yearScores.slice(-3);
      const diff = recent[recent.length - 1].avg - recent[0].avg;
      if (diff > 5) trend = "up";
      else if (diff < -5) trend = "down";
    }

    topics.push({
      topic,
      avgScore: Math.round(avgScore * 10) / 10,
      markWeightedScore: Math.round(markWeightedScore * 10) / 10,
      totalQuestions: records.length,
      totalSubParts,
      totalFullMarks,
      yearsAppeared: byYear.size,
      yearScores,
      trend,
      category: getTopicCategory(topic, acc.papers),
      papers: Array.from(acc.papers),
      records,
    });
  }

  const p1Report = evaluateTopicMatchRate(dseData.paper1, dseData.paper1_topics);
  const m2Report = evaluateTopicMatchRate(dseData.m2, dseData.m2_topics);
  const totalCombined = p1Report.totalRefs + m2Report.totalRefs;
  const matchedCombined = p1Report.matchedRefs + m2Report.matchedRefs;

  return {
    topics,
    matchStats: {
      paper1: p1Report,
      m2: m2Report,
      combinedRate: totalCombined > 0 ? (matchedCombined / totalCombined) * 100 : 100,
    },
  };
}
