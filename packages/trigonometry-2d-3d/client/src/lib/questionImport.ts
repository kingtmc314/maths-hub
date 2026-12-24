import { dist2D, interiorAngle, polygonArea, type NamedPoint, type SolidType } from "./geometry";

/** No coordinates are fabricated for an incomplete or symbolic base. */
export interface ImportedQuestionModel {
  points: NamedPoint[];
  sideExpressions: string[];
  angleExpressions: string[];
  parameterK: string;
  solidType: SolidType | null;
  height: number | null;
  apexLabel?: string;
  apexOverride?: { x: number; y: number; z: number } | null;
  mode: "coordinates" | "constraints" | "symbolic";
  source: string;
  /** Needed when points is empty; order matches expression arrays. */
  vertexLabels?: string[];
  /** Prism upper vertices corresponding one-to-one to the base order. */
  topLabels?: string[];
}
export interface ImportIssue {
  code: string;
  severity: "error" | "warning";
  zh: string;
  en: string;
}
export interface QuestionDraft {
  labels: string[];
  sides: string[];
  angles: string[];
  points: NamedPoint[];
  shape: "triangle" | "rectangle" | "square" | "polygon";
  solidType: SolidType | null;
  /** A right prism or an explicitly centered/right pyramid is required. */
  rightSolid: boolean;
  heightExpression: string;
  parameterK: string;
  apexLabel?: string;
  apex?: { x: number; y: number; z: number } | null;
  source: string;
  parseIssues: ImportIssue[];
}
export interface QuestionPreview {
  model: ImportedQuestionModel | null;
  issues: ImportIssue[];
  status: "invalid" | "numeric" | "incomplete" | "symbolic";
  baseOnly: boolean;
}
const issue = (code: string, zh: string, en: string, severity: ImportIssue["severity"] = "error"): ImportIssue => ({ code, zh, en, severity });
const close = (a: number, b: number) => Math.abs(a - b) <= 1e-5 * Math.max(1, Math.abs(a), Math.abs(b));
const normalise = (s: string) => s.normalize("NFKC").replace(/[−–]/g, "-").replace(/×/g, "*").replace(/÷/g, "/");
const labelOK = (s: unknown): s is string => typeof s === "string" && /^[A-Z]$/.test(s);

/** Elementary arithmetic parser; does not use eval/Function or execute imported text. */
export function evaluateQuestionExpression(raw: string, parameterK = ""): number | null {
  let s = normalise(raw).replace(/\s/g, "").toLowerCase();
  if (!s || s.length > 120 || !/^[\dk.+\-*/^()]+$/.test(s)) return null;
  const k = parameterK.trim() === "" ? null : Number(parameterK);
  if (s.includes("k") && (k === null || !Number.isFinite(k))) return null;
  s = s.replace(/(\d|\))(?=k|\()/g, "$1*").replace(/k(?=\d|\()/g, "k*").replace(/\)(?=\d)/g, ")*");
  const tokens = s.match(/(?:\d*\.\d+|\d+\.?\d*)|k|[+\-*/^()]/g) ?? [];
  if (tokens.join("") !== s) return null;
  let i = 0;
  function primary(): number {
    const t = tokens[i++];
    if (t === "(") { const v = sum(); if (tokens[i++] !== ")") throw Error(); return v; }
    if (t === "k") return k!;
    if (t && /^(?:\d*\.\d+|\d+\.?\d*)$/.test(t)) return Number(t);
    throw Error();
  }
  function power(): number { const v = primary(); return tokens[i] === "^" ? (i++, v ** unary()) : v; }
  function unary(): number { return tokens[i] === "+" ? (i++, unary()) : tokens[i] === "-" ? (i++, -unary()) : power(); }
  function product(): number { let v = unary(); while (tokens[i] === "*" || tokens[i] === "/") { const t = tokens[i++]; const b = unary(); v = t === "*" ? v * b : v / b; } return v; }
  function sum(): number { let v = product(); while (tokens[i] === "+" || tokens[i] === "-") { const t = tokens[i++]; const b = product(); v = t === "+" ? v + b : v - b; } return v; }
  try { const value = sum(); return i === tokens.length && Number.isFinite(value) ? value : null; } catch { return null; }
}
function emptyDraft(source: string): QuestionDraft {
  return { labels: [], sides: [], angles: [], points: [], shape: "polygon", solidType: null, rightSolid: false, heightExpression: "", parameterK: "", source, parseIssues: [] };
}
function edgeIndex(labels: string[], edge: string) {
  return labels.findIndex((a, i) => a + labels[(i + 1) % labels.length] === edge || labels[(i + 1) % labels.length] + a === edge);
}
function angleIndex(labels: string[], name: string) {
  if (name.length === 1) return labels.indexOf(name);
  if (name.length !== 3 || new Set(name).size !== 3) return -1;
  const i = labels.indexOf(name[1]);
  if (i < 0) return -1;
  const a = labels[(i - 1 + labels.length) % labels.length], c = labels[(i + 1) % labels.length];
  return (a === name[0] && c === name[2]) || (c === name[0] && a === name[2]) ? i : -1;
}
function setKnown(d: QuestionDraft, list: string[], i: number, value: string, label: string) {
  if (i < 0) { d.parseIssues.push(issue("unknown-label", `不支援或不屬於底面的條件：${label}。`, `Unsupported or non-base condition: ${label}.`)); return; }
  const previous = list[i];
  if (previous && previous !== value && !((evaluateQuestionExpression(previous, d.parameterK) !== null) && close(evaluateQuestionExpression(previous, d.parameterK)!, evaluateQuestionExpression(value, d.parameterK) ?? NaN))) {
    d.parseIssues.push(issue("conflict", `${label} 有重複且矛盾的條件，請修改原文。`, `Conflicting duplicate values for ${label}; edit the source text.`));
  } else list[i] = value;
}
function parseJSON(source: string): QuestionDraft {
  const d = emptyDraft(source);
  try {
    const o: unknown = JSON.parse(source);
    if (!o || typeof o !== "object" || Array.isArray(o)) throw Error("JSON must contain one question object");
    const v = o as Record<string, unknown>;
    const allowed = new Set(["version", "labels", "shape", "sides", "angles", "points", "solidType", "height", "k", "rightSolid", "apex", "apexLabel"]);
    if (Object.keys(v).some(key => !allowed.has(key))) d.parseIssues.push(issue("json-field", "JSON 含有不支援的欄位，請依範例格式修改。", "JSON contains unsupported fields; use the documented schema."));
    if (v.version !== undefined && v.version !== 1) throw Error("Unsupported schema version");
    if (Array.isArray(v.labels) && v.labels.every(labelOK)) d.labels = [...v.labels];
    else if (v.labels !== undefined) throw Error("labels must be an array of uppercase single-letter names");
    if (v.points !== undefined) {
      if (!Array.isArray(v.points)) throw Error("points must be an array");
      d.points = v.points.map(p => {
        if (!p || !labelOK(p.label) || typeof p.x !== "number" || typeof p.y !== "number" || !Number.isFinite(p.x) || !Number.isFinite(p.y) || (p.z !== undefined && (typeof p.z !== "number" || !Number.isFinite(p.z)))) throw Error("Invalid point coordinates");
        return { label: p.label, x: p.x, y: p.y, ...(p.z !== undefined ? { z: p.z } : {}) };
      });
      if (!d.labels.length) d.labels = d.points.map(p => p.label);
    }
    if (v.shape !== undefined && !["triangle", "rectangle", "square", "polygon"].includes(String(v.shape))) throw Error("Invalid shape");
    d.shape = (v.shape as QuestionDraft["shape"]) ?? (d.labels.length === 3 ? "triangle" : "polygon");
    if (v.solidType !== undefined && v.solidType !== null && v.solidType !== "prism" && v.solidType !== "pyramid") throw Error("Invalid solidType");
    d.solidType = (v.solidType as SolidType | null) ?? null;
    if (v.rightSolid !== undefined && typeof v.rightSolid !== "boolean") throw Error("rightSolid must be boolean");
    d.rightSolid = v.rightSolid === true;
    const expression = (value: unknown) => { if ((typeof value !== "string" && typeof value !== "number") || String(value).length > 120) throw Error("Values must be short numbers or expressions"); return normalise(String(value)).trim(); };
    d.parameterK = v.k === undefined ? "" : expression(v.k);
    d.heightExpression = v.height == null ? "" : expression(v.height);
    d.sides = d.labels.map(() => ""); d.angles = d.labels.map(() => "");
    for (const key of ["sides", "angles"] as const) {
      const values = v[key]; if (values === undefined) continue;
      if (!values || typeof values !== "object" || Array.isArray(values)) throw Error(`${key} must be a label-to-value object`);
      for (const [label, value] of Object.entries(values)) setKnown(d, d[key], key === "sides" ? edgeIndex(d.labels, label) : angleIndex(d.labels, label.replace(/^∠/, "")), expression(value), label);
    }
    if (v.apexLabel !== undefined) { if (typeof v.apexLabel !== "string" || !/^[A-Z]'?$/.test(v.apexLabel)) throw Error("Invalid apexLabel"); d.apexLabel = v.apexLabel; }
    if (v.apex !== undefined && v.apex !== null) {
      const a = v.apex as Record<string, unknown>;
      if (!a || ![a.x, a.y, a.z].every(n => typeof n === "number" && Number.isFinite(n))) throw Error("apex must have finite x, y, z coordinates");
      d.apex = { x: a.x as number, y: a.y as number, z: a.z as number };
      if (!d.points.length) d.parseIssues.push(issue("apex-frame", "指定頂點座標時，必須同時指定底面座標。", "Explicit apex coordinates require explicit base coordinates in the same frame."));
    }
  } catch (error) { d.parseIssues.push(issue("json", `JSON 格式錯誤：${error instanceof Error ? error.message : "invalid"}`, `Invalid JSON: ${error instanceof Error ? error.message : "invalid"}`)); }
  return d;
}

/** Supported explicit notation, not arbitrary natural-language/diagram interpretation. */
export function parseQuestion(source: string): QuestionDraft {
  if (source.trim().startsWith("{") || source.trim().startsWith("[")) return parseJSON(source);
  const d = emptyDraft(source), s = normalise(source);
  if (source.length > 100000) { d.parseIssues.push(issue("too-long", "題目文字過長，請只貼上一題。", "Text is too long; paste one question only.")); return d; }
  const declarations = Array.from(s.matchAll(/(?:triangle|triangular\s+base|三角形|三角底面|△|Δ|rectangle|矩形|長方形|长方形|square|正方形|polygon|多邊形|多边形)\s*([A-Z]{3,8})(?![A-Z])/gi));
  if (declarations.length > 1) d.parseIssues.push(issue("multiple-questions", "偵測到多個圖形描述；請只保留一題與一個底面。", "Multiple shape declarations detected; keep one question and one base only."));
  const decl = declarations[0];
  if (decl) {
    d.labels = decl[1].toUpperCase().split("");
    d.shape = /rectangle|矩形|長方形|长方形/i.test(decl[0]) ? "rectangle" : /square|正方形/i.test(decl[0]) ? "square" : /triangle|triangular|三角|△|Δ/i.test(decl[0]) ? "triangle" : "polygon";
  }
  if (/\bprism\b|角柱|棱柱|稜柱/i.test(s)) d.solidType = "prism";
  if (/\bpyramid\b|角錐|角锥|棱锥|稜錐/i.test(s)) {
    if (d.solidType) d.parseIssues.push(issue("solid-conflict", "同時出現柱體與錐體，請只保留一種。", "Both prism and pyramid detected; keep one solid type."));
    d.solidType = "pyramid";
  }
  d.rightSolid = /\bright\s+(?:\w+\s+)?(?:prism|pyramid)\b|直(?:角柱|棱柱|稜柱)|正(?:角錐|角锥|棱锥|稜錐)|apex\s+above\s+(?:the\s+)?centroid|頂點在形心正上方/i.test(s);
  const number = "[-+]?(?:\\d+(?:\\.\\d*)?|\\.\\d+)";
  const pointRe = new RegExp(`\\b([A-Z])\\s*\\(\\s*(${number})\\s*,\\s*(${number})(?:\\s*,\\s*(${number}))?\\s*\\)`, "g");
  for (const m of Array.from(s.matchAll(pointRe))) {
    const p: NamedPoint = { label: m[1], x: Number(m[2]), y: Number(m[3]), ...(m[4] !== undefined ? { z: Number(m[4]) } : {}) };
    const old = d.points.find(v => v.label === p.label);
    if (old && (!close(old.x, p.x) || !close(old.y, p.y) || !close(old.z ?? 0, p.z ?? 0))) d.parseIssues.push(issue("coordinate-conflict", `${p.label} 座標重複且矛盾。`, `Conflicting coordinates for ${p.label}.`));
    else if (!old) d.points.push(p);
  }
  const assignments: Array<{ kind: "side" | "angle" | "height" | "k"; name: string; value: string }> = [];
  // Capture the contiguous arithmetic expression; spaces between arithmetic tokens are accepted.
  const expression = "([+\\-]?(?:\\d|\\.\\d|[kK]|\\()(?:(?!\\b[kK]\\s*=)[0-9kK.+\\-*/^() ])*)";
  const eq = new RegExp(`(?:\\b(angle)\\s*([A-Z]{1,3})|([∠角])\\s*([A-Z]{1,3})|\\b([A-Z]{2})|\\b(height|h|k)|(?:高度|高))\\s*=\\s*${expression}`, "g");
  const units = new Set<string>();
  for (const m of Array.from(s.matchAll(eq))) {
    const name = m[2] ?? m[4] ?? m[5] ?? m[6] ?? "height";
    const kind = m[1] || m[3] ? "angle" : m[5] ? "side" : name === "k" ? "k" : "height";
    const value = m[7].trim();
    assignments.push({ kind, name, value });
    const remainder = s.slice((m.index ?? 0) + m[0].length);
    const suffix = remainder.match(/^\s*(cm|mm|km|m|公分|厘米|毫米|公尺|米|度|°|degrees?)(?![a-z])/i)?.[1];
    if (!suffix && !/\s$/.test(m[0]) && /^[a-zA-Z√π]/.test(remainder)) d.parseIssues.push(issue("partial-expression", `${name} 含有不支援的算式或單位，請改為明確數值或 k 算式。`, `${name} contains unsupported algebra or units; use a number or supported k expression.`));
    if (suffix && kind !== "angle") units.add(({ 公分: "cm", 厘米: "cm", 毫米: "mm", 公尺: "m", 米: "m" } as Record<string, string>)[suffix] ?? suffix.toLowerCase());
  }
  if (units.size > 1) d.parseIssues.push(issue("mixed-units", "偵測到混合長度單位；請先換算成同一單位再匯入。", "Mixed length units detected; convert to one unit before importing."));
  const params = assignments.filter(a => a.kind === "k");
  if (params.length) { d.parameterK = params[0].value; if (params.some(p => p.value !== d.parameterK)) d.parseIssues.push(issue("k-conflict", "k 的值互相矛盾。", "Conflicting values of k.")); }
  if (!d.labels.length) {
    if (d.points.length >= 3) { d.labels = d.points.map(p => p.label); d.shape = d.labels.length === 3 ? "triangle" : "polygon"; }
    else {
      const inferred = Array.from(new Set(assignments.filter(a => a.kind === "side").flatMap(a => a.name.split(""))));
      if (inferred.length === 3) { d.labels = inferred.sort(); d.shape = "triangle"; d.parseIssues.push(issue("inferred-order", "未指定頂點順序；三角形依字母排序，請確認。", "No vertex order stated; triangle labels are alphabetical. Please confirm.", "warning")); }
    }
  }
  d.sides = d.labels.map(() => ""); d.angles = d.labels.map(() => "");
  for (const a of assignments) {
    if (a.kind === "side") setKnown(d, d.sides, edgeIndex(d.labels, a.name), a.value, a.name);
    else if (a.kind === "angle") setKnown(d, d.angles, angleIndex(d.labels, a.name), a.value, a.name);
    else if (a.kind === "height") {
      if (d.heightExpression && d.heightExpression !== a.value) d.parseIssues.push(issue("height-conflict", "高度的值互相矛盾。", "Conflicting heights."));
      else d.heightExpression = a.value;
    }
  }
  // Do not silently accept assignment syntax outside the supported grammar.
  const equalsCount = (s.match(/=/g) ?? []).length;
  if (equalsCount > assignments.length) d.parseIssues.push(issue("unparsed-condition", "有等式未能辨識，請使用 AB=3、∠A=30、height=5 或 k=2 格式。", "Some equations were not recognized. Use AB=3, angle A=30, height=5 or k=2 notation."));
  if (/[A-Z]{1,3}\s*[<>≤≥≠]/.test(s)) d.parseIssues.push(issue("inequality", "目前不支援不等式條件，請輸入明確數值。", "Inequality constraints are not supported; enter explicit values."));
  if (/\b(?:question|problem)\s*\d|第\s*[一二三四五六七八九十\d]+\s*題/gi.test(s) && (s.match(/\b(?:question|problem)\s*\d|第\s*[一二三四五六七八九十\d]+\s*題/gi)?.length ?? 0) > 1) d.parseIssues.push(issue("multiple-questions", "請一次只匯入一題。", "Import only one question at a time."));
  if (!d.labels.length) d.parseIssues.push(issue("no-labels", "未辨識底面頂點，請指定 triangle ABC / rectangle ABCD 或完整座標。", "No base labels found. Specify triangle ABC, rectangle ABCD or full coordinates."));
  return d;
}

/** Find every triangle allowed by SSS, SAS, ASA/AAS or SSA, then reject contradictions. */
function triangleCandidates(sides: (number | null)[], angles: (number | null)[]): NamedPoint[][] {
  // Convert cyclic edges AB, BC, CA to opposite-vertex sides BC, CA, AB.
  const s = [sides[1], sides[2], sides[0]], a = [...angles];
  const sets: number[][] = [];
  const complete = (t: number[]) => { if (t.every(v => v > 0 && Number.isFinite(v)) && t.every((v, i) => v < t[(i + 1) % 3] + t[(i + 2) % 3] - 1e-10)) sets.push(t); };
  if (s.every(v => v !== null)) complete(s as number[]);
  for (let i = 0; i < 3; i++) {
    const j = (i + 1) % 3, k = (i + 2) % 3;
    if (a[i] !== null && s[j] !== null && s[k] !== null) {
      const t = [...s] as number[]; t[i] = Math.sqrt(s[j]! ** 2 + s[k]! ** 2 - 2 * s[j]! * s[k]! * Math.cos(a[i]! * Math.PI / 180)); complete(t);
    }
  }
  if (a.filter(v => v !== null).length >= 2) {
    const full = [...a]; const missing = full.indexOf(null); if (missing >= 0) full[missing] = 180 - full.reduce<number>((sum, v) => sum + (v ?? 0), 0);
    if (full.every(v => v !== null && v > 0 && v < 180)) {
      const i = s.findIndex(v => v !== null); if (i >= 0) complete(full.map(v => s[i]! * Math.sin(v! * Math.PI / 180) / Math.sin(full[i]! * Math.PI / 180)));
    }
  }
  for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) {
    if (i === j || a[i] === null || s[i] === null || s[j] === null) continue;
    const ratio = s[j]! * Math.sin(a[i]! * Math.PI / 180) / s[i]!;
    if (ratio > 1 + 1e-10 || ratio <= 0) continue;
    const first = Math.asin(Math.min(1, ratio)) * 180 / Math.PI;
    for (const aj of [first, 180 - first]) {
      const k = 3 - i - j, ak = 180 - a[i]! - aj;
      if (ak <= 1e-8) continue;
      const t = [...s] as number[]; t[k] = s[i]! * Math.sin(ak * Math.PI / 180) / Math.sin(a[i]! * Math.PI / 180); complete(t);
    }
  }
  const result: NamedPoint[][] = [];
  for (const t of sets) {
    const ab = t[2], ca = t[1], bc = t[0];
    const x = (ca * ca + ab * ab - bc * bc) / (2 * ab), y = Math.sqrt(Math.max(0, ca * ca - x * x));
    const pts = [{ label: "A", x: 0, y: 0 }, { label: "B", x: ab, y: 0 }, { label: "C", x, y }];
    if (sides.some((v, i) => v !== null && !close(v, dist2D(pts[i], pts[(i + 1) % 3]))) || angles.some((v, i) => v !== null && !close(v, interiorAngle(pts[(i + 2) % 3], pts[i], pts[(i + 1) % 3])))) continue;
    if (!result.some(old => old.every((p, i) => close(p.x, pts[i].x) && close(p.y, pts[i].y)))) result.push(pts);
  }
  return result;
}
function selfCrossing(pts: NamedPoint[]) {
  const cross = (a: NamedPoint, b: NamedPoint, c: NamedPoint) => (b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x);
  const on = (a: NamedPoint, b: NamedPoint, c: NamedPoint) => Math.abs(cross(a, b, c)) < 1e-9 && c.x >= Math.min(a.x, b.x) - 1e-9 && c.x <= Math.max(a.x, b.x) + 1e-9 && c.y >= Math.min(a.y, b.y) - 1e-9 && c.y <= Math.max(a.y, b.y) + 1e-9;
  for (let i = 0; i < pts.length; i++) for (let j = i + 1; j < pts.length; j++) {
    if (j === i + 1 || (i === 0 && j === pts.length - 1)) continue;
    const a = pts[i], b = pts[(i + 1) % pts.length], c = pts[j], d = pts[(j + 1) % pts.length];
    if ((cross(a, b, c) * cross(a, b, d) < 0 && cross(c, d, a) * cross(c, d, b) < 0) || on(a, b, c) || on(a, b, d) || on(c, d, a) || on(c, d, b)) return true;
  }
  return false;
}

/** Revalidate every editable field before applying. Null model means a hard error. */
export function buildQuestionModel(d: QuestionDraft): QuestionPreview {
  const issues = [...d.parseIssues], n = d.labels.length;
  const add = (code: string, zh: string, en: string, severity: ImportIssue["severity"] = "error") => issues.push(issue(code, zh, en, severity));
  if (n < 3 || n > 6 || !d.labels.every(labelOK) || new Set(d.labels).size !== n) add("labels", "底面須有 3–6 個不重複的大寫英文字母頂點。", "Use 3–6 distinct uppercase single-letter base labels.");
  if ((d.shape === "triangle" && n !== 3) || ((d.shape === "rectangle" || d.shape === "square") && n !== 4)) add("shape-labels", "圖形種類與頂點數不一致。", "Shape type does not match vertex count.");
  if (d.sides.length !== n || d.angles.length !== n) add("array-length", "條件數量與頂點數不一致。", "Constraint array lengths do not match vertex count.");
  if (d.parameterK.trim() && !Number.isFinite(Number(d.parameterK))) add("invalid-k", "k 必須是有限數值，或留空保持符號。", "k must be a finite number, or blank for symbolic conditions.");
  const evaluate = (raw: string, kind: "side" | "angle" | "height", label: string) => {
    if (!raw.trim()) return null;
    const value = evaluateQuestionExpression(raw, d.parameterK);
    if (value === null && !(/k/i.test(raw) && !d.parameterK.trim() && evaluateQuestionExpression(raw, "1") !== null)) add("expression", `${label} 不是可支援的數值或 k 算式。`, `${label} is not a supported number or k expression.`);
    if (value !== null && (value <= 0 || (kind === "angle" && value >= 180))) add("range", `${label} 必須為正值；底面角須小於 180°。`, `${label} must be positive; base angles must be below 180°.`);
    return value;
  };
  const sides = d.sides.map((s, i) => evaluate(s, "side", d.labels[i] + (d.labels[(i + 1) % n] ?? "")));
  const angles = d.angles.map((s, i) => evaluate(s, "angle", `∠${d.labels[i]}`));
  let height = evaluate(d.heightExpression, "height", "height");
  const symbolic = [...d.sides, ...d.angles].some(s => /k/i.test(s)) && !d.parameterK.trim();
  let points: NamedPoint[] = [];
  if (d.points.length) {
    if (d.points.length !== n || new Set(d.points.map(p => p.label)).size !== n || d.points.some(p => !d.labels.includes(p.label) || !Number.isFinite(p.x) || !Number.isFinite(p.y) || !Number.isFinite(p.z ?? 0))) add("points", "座標須完整、有限且與所有底面頂點一一對應。", "Coordinates must be complete, finite and match every base label exactly once.");
    else points = d.labels.map(label => ({ ...d.points.find(p => p.label === label)! }));
    if (points.some(p => !close(p.z ?? 0, points[0].z ?? 0))) add("nonhorizontal-base", "目前僅支援等高的水平底面座標。", "Only horizontal base coordinates with a common z are supported.");
  }
  if (n === 3) {
    const knownAngles = angles.filter((v): v is number => v !== null);
    const total = knownAngles.reduce((sum, v) => sum + v, 0);
    if ((knownAngles.length === 3 && !close(total, 180)) || (knownAngles.length < 3 && total >= 180)) add("angle-sum", "三角形角度總和必須為 180°。", "Triangle angles must sum to 180°.");
    if (sides.every(v => v !== null) && sides.some((v, i) => v! >= sides[(i + 1) % 3]! + sides[(i + 2) % 3]! - 1e-10)) add("triangle-inequality", "三邊不符合三角形不等式。", "Side lengths violate the triangle inequality.");
    if (!points.length && !symbolic) {
      const candidates = triangleCandidates(sides, angles);
      if (candidates.length === 1) points = candidates[0].map((p, i) => ({ ...p, label: d.labels[i] }));
      else if (candidates.length > 1) add("ambiguous-ssa", "SSA 有兩個可行三角形；請補充角度、邊長或座標。本次只匯入條件。", "SSA allows two triangles; add an angle, side or coordinates. Only constraints will be imported.", "warning");
      else if (sides.filter(v => v !== null).length + angles.filter(v => v !== null).length >= 3 && sides.some(v => v !== null)) add("no-triangle", "條件互相矛盾，無可行三角形。", "The conditions are contradictory; no triangle satisfies them.");
    }
  }
  if (d.shape === "rectangle" || d.shape === "square") {
    if (angles.some(v => v !== null && !close(v, 90))) add("rectangle-angle", "矩形的每個內角必須為 90°。", "Every rectangle interior angle must be 90°.");
    for (let i = 0; i < 2; i++) if (sides[i] !== null && sides[i + 2] !== null && !close(sides[i]!, sides[i + 2]!)) add("rectangle-sides", "矩形的對邊長度必須相等。", "Opposite rectangle sides must be equal.");
    if (d.shape === "square" && sides.some(v => v !== null && sides.some(w => w !== null && !close(v!, w!)))) add("square-sides", "正方形四邊必須相等。", "All square sides must be equal.");
    if (!points.length && !symbolic && n === 4) {
      const w = sides[0] ?? sides[2] ?? (d.shape === "square" ? sides.find(v => v !== null) : null), h = sides[1] ?? sides[3] ?? (d.shape === "square" ? w : null);
      if (w && h) points = [{ label: d.labels[0], x: 0, y: 0 }, { label: d.labels[1], x: w, y: 0 }, { label: d.labels[2], x: w, y: h }, { label: d.labels[3], x: 0, y: h }];
    }
  }
  if (points.length >= 3) {
    if (polygonArea(points) < 1e-9 || points.some((p, i) => dist2D(p, points[(i + 1) % n]) < 1e-9) || selfCrossing(points)) add("degenerate", "座標形成退化或自交底面。", "Coordinates form a degenerate or self-intersecting base.");
    for (let i = 0; i < n; i++) {
      if (sides[i] !== null && !close(sides[i]!, dist2D(points[i], points[(i + 1) % n]))) add("coordinate-side", `${d.labels[i]}${d.labels[(i + 1) % n]} 與座標不一致。`, `${d.labels[i]}${d.labels[(i + 1) % n]} conflicts with coordinates.`);
      const measured = interiorAngle(points[(i + n - 1) % n], points[i], points[(i + 1) % n]);
      if (angles[i] !== null && !close(angles[i]!, measured)) add("coordinate-angle", `∠${d.labels[i]} 與座標不一致。`, `Angle ${d.labels[i]} conflicts with coordinates.`);
      if ((d.shape === "rectangle" || d.shape === "square") && !close(measured, 90)) add("coordinate-shape", "座標不符合矩形／正方形條件。", "Coordinates do not satisfy the rectangle/square shape.");
      if (d.shape === "square" && !close(dist2D(points[i], points[(i + 1) % n]), dist2D(points[0], points[1]))) add("coordinate-square", "座標不符合正方形等邊條件。", "Coordinates do not have equal square sides.");
    }
  }
  let solidType = d.solidType;
  if (d.apex && d.solidType !== "pyramid") add("apex-type", "頂點座標僅適用於錐體。", "Explicit apex coordinates are only valid for a pyramid.");
  if (d.apexLabel && d.labels.includes(d.apexLabel)) add("apex-label", "錐頂標籤不可與底面頂點相同。", "Apex label must not duplicate a base vertex.");
  if (d.apex && points.length) {
    const actual = d.apex.z - (points[0].z ?? 0);
    if (actual <= 0) add("apex-height", "錐頂必須在底面上方。", "Apex must lie above the base plane.");
    if (height !== null && !close(height, actual)) add("apex-height-conflict", "指定高度與錐頂座標不一致。", "Height conflicts with the apex coordinates.");
    height = actual;
  }
  const baseOnly = Boolean(d.solidType && (!points.length || height === null || (!d.rightSolid && !d.apex)));
  if (baseOnly) {
    solidType = null; height = null;
    add("base-only", "僅匯入底面／條件：完整立體需要確定底面、正高度，以及直柱／錐頂位置。未使用預設高度或錐頂。", "Base/constraints only: a solid requires a determined base, positive height, and a right prism or known apex location. No default height or apex is used.", "warning");
  }
  if (!points.length && !symbolic) add("incomplete", "條件尚不能唯一決定底面；不會產生數值模型。可只匯入條件後補充。", "Conditions do not uniquely determine a base; no numeric model is created. Import constraints and add information.", "warning");
  if (symbolic) add("symbolic", "k 尚未指定：保留符號條件，不宣稱已求出數值底面。", "k is unspecified: symbolic conditions are preserved, not presented as a solved numeric base.", "warning");
  // Rectangles carry their explicit shape constraints into the calculator too.
  const sideExpressions = [...d.sides], angleExpressions = [...d.angles];
  if (d.shape === "rectangle" || d.shape === "square") {
    for (let i = 0; i < n; i++) angleExpressions[i] ||= "90";
    if (d.shape === "square") { const value = sideExpressions.find(Boolean); if (value) for (let i = 0; i < n; i++) sideExpressions[i] ||= value; }
    else for (let i = 0; i < 2; i++) { sideExpressions[i] ||= sideExpressions[i + 2]; sideExpressions[i + 2] ||= sideExpressions[i]; }
  }
  if (issues.some(i => i.severity === "error")) return { model: null, issues, status: "invalid", baseOnly };
  return {
    model: { points, sideExpressions, angleExpressions, parameterK: d.parameterK, solidType, height: solidType ? height : null, apexLabel: d.apexLabel, apexOverride: solidType === "pyramid" ? d.apex ?? null : null, mode: symbolic ? "symbolic" : d.points.length ? "coordinates" : "constraints", source: d.source, vertexLabels: [...d.labels] },
    issues, status: symbolic ? "symbolic" : points.length ? "numeric" : "incomplete", baseOnly,
  };
}
