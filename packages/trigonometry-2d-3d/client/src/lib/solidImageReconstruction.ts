import {
  solidImageAnalysisSchema,
  type SolidImageAnalysis,
} from "../../../shared/solidImage";
import {
  buildQuestionModel,
  evaluateQuestionExpression,
  type ImportedQuestionModel,
  type ImportIssue,
  type QuestionDraft,
} from "./questionImport";
import { dist2D, type Point3D } from "./geometry";

/** These fields are metadata, not additional geometric assumptions. */
export type ReconstructedSolidImageModel = ImportedQuestionModel & {
  topLabels?: string[];
  dashedEdges?: Array<{ a: string; b: string }>;
};
export interface SolidImageReconstruction {
  model: ReconstructedSolidImageModel | null;
  issues: ImportIssue[];
  derivations: Array<{ zh: string; en: string }>;
}
const close = (a: number, b: number) =>
  Math.abs(a - b) <= 1e-5 * Math.max(1, Math.abs(a), Math.abs(b));
const sub = (a: Point3D, b: Point3D): Point3D => ({
  x: a.x - b.x,
  y: a.y - b.y,
  z: a.z - b.z,
});
const dot = (a: Point3D, b: Point3D) => a.x * b.x + a.y * b.y + a.z * b.z;
const cross = (a: Point3D, b: Point3D): Point3D => ({
  x: a.y * b.z - a.z * b.y,
  y: a.z * b.x - a.x * b.z,
  z: a.x * b.y - a.y * b.x,
});
const norm = (a: Point3D) => Math.hypot(a.x, a.y, a.z);
const unit = (a: Point3D): Point3D => {
  const n = norm(a);
  return { x: a.x / n, y: a.y / n, z: a.z / n };
};
const edgeKey = (a: string, b: string) => [a, b].sort().join("|");
const unitAliases: Record<string, string> = {
  "": "",
  mm: "mm",
  毫米: "mm",
  cm: "cm",
  厘米: "cm",
  公分: "cm",
  m: "m",
  米: "m",
  公尺: "m",
  km: "km",
  公里: "km",
  in: "in",
  inch: "in",
  inches: "in",
  ft: "ft",
  foot: "ft",
  feet: "ft",
};

/**
 * Accepts a coordinate-free extraction, never infers from visual proportions.
 * No numeric/base-only model is returned until EVERY supplied condition passes.
 * Confirmation lifts the evidence/confidence gate only, not mathematical checks.
 * Prism topLabels[i] is paired explicitly with baseLabels[i].
 */
export function reconstructSolidImage(
  input: SolidImageAnalysis,
  options: { confirmed: boolean } = { confirmed: false }
): SolidImageReconstruction {
  const issues: ImportIssue[] = [];
  const derivations: SolidImageReconstruction["derivations"] = [];
  const add = (
    code: string,
    zh: string,
    en: string,
    severity: ImportIssue["severity"] = "error"
  ) => issues.push({ code, severity, zh, en });
  const failed = (): SolidImageReconstruction => ({
    model: null,
    issues,
    derivations,
  });
  const errors = () => issues.some(i => i.severity === "error");
  const parsed = solidImageAnalysisSchema.safeParse(input);
  if (!parsed.success) {
    add(
      "image-schema",
      "圖形條件格式不合法：所有欄位必填，且不可包含座標或額外欄位。",
      "Invalid diagram-condition schema: every field is required; coordinates and extra fields are forbidden."
    );
    if (input?.solidKind === "triangle")
      add(
        "triangle-unsupported-condition",
        "三角形相片只支援三個單字母頂點、明確邊長／角度及兩線垂直／平行關係。不支援輔助頂點拓撲或相等式關係；根式請使用明確數值或 (n)^(1/2)，所有條件均不可略過。",
        "Triangle photos support three single-letter vertices, explicit lengths/angles and perpendicular/parallel line relations only. Helper-vertex topology and equality relations are unsupported; roots require an explicit value or (n)^(1/2). No condition may be dropped."
      );
    return failed();
  }
  const a = parsed.data;
  for (const warning of a.warnings)
    add(
      "image-warning",
      `辨識提示：${warning}`,
      `Extraction warning: ${warning}`,
      "warning"
    );
  const evidence = [
    { confidence: a.layoutConfidence, evidence: a.layoutEvidence },
    ...a.lengths,
    ...a.angles,
    ...a.relations,
  ];
  if (evidence.some(e => e.confidence < 0.85 || !e.evidence.trim())) {
    add(
      "image-confirmation-required",
      "圖形結構或条件的信心低於 0.85，或缺少明確依據；請核對並明確確認後才建立數值立體。",
      "Topology or condition confidence is below 0.85, or explicit evidence is missing; verify and explicitly confirm before numeric modeling.",
      "warning"
    );
    if (options.confirmed !== true) return failed();
    add(
      "image-confirmed",
      "已由使用者確認條件；仍會驗證所有幾何條件。",
      "Conditions were explicitly confirmed by the user; all geometric checks still apply.",
      "warning"
    );
  }
  if (a.solidKind === "triangle")
    return reconstructTriangle(a, issues, derivations);
  const labels = a.baseLabels,
    n = labels.length;
  if (a.solidKind === "unknown")
    add(
      "unknown-solid",
      "未明確辨識立體種類；不建立立體。",
      "Solid kind is unknown; no solid is constructed."
    );
  if (a.baseShape === "unknown" || a.baseShape === "polygon")
    add(
      "unsupported-base",
      "底面種類不明或為一般多邊形；此格式沒有完整座標，不能唯一重建。",
      "Unknown/general polygon bases are unsupported: this format contains no complete coordinates for unique reconstruction."
    );
  if (
    new Set(labels).size !== n ||
    (a.baseShape === "triangle"
      ? n !== 3
      : a.baseShape === "rectangle" || a.baseShape === "square"
        ? n !== 4
        : n < 3)
  )
    add(
      "image-labels",
      "底面標籤須不重複，且符合圖形頂點數。",
      "Base labels must be distinct and match the shape's vertex count."
    );
  if (a.solidKind === "prism") {
    if (!a.rightPrism)
      add(
        "non-right-prism",
        "必須明確指定直柱；不可假定側稜垂直底面。",
        "An explicitly right prism is required; lateral edges cannot be assumed perpendicular to the base."
      );
    if (a.topLabels.length !== n)
      add(
        "top-labels",
        "直柱上下頂點須依順序一一配對，不可猜測頂點標籤。",
        "Prism top and base labels must be paired by index; top labels are never guessed."
      );
    if (
      a.apexLabel !== null ||
      a.apexFootLabel !== null ||
      a.apexLocation !== "unknown"
    )
      add(
        "prism-apex",
        "柱體不能同時指定錐頂或錐頂垂足。",
        "A prism cannot also specify a pyramid apex or apex foot."
      );
  }
  if (a.solidKind === "pyramid") {
    if (a.topLabels.length || a.rightPrism)
      add(
        "pyramid-topology",
        "錐體不能指定柱體頂面標籤或直柱條件。",
        "A pyramid cannot specify prism top labels or a right-prism condition."
      );
    if (a.apexLabel === null)
      add(
        "apex-label",
        "須明確指定錐頂標籤。",
        "An explicit apex label is required."
      );
    if (a.apexLocation === "unknown")
      add(
        "unknown-apex-foot",
        "須明確指定錐頂在形心或特定底面頂點正上方；不可猜測。",
        "Explicitly locate the apex perpendicular above the centroid or a specified base vertex; no location is guessed."
      );
    if (
      a.apexLocation === "vertex" &&
      (a.apexFootLabel === null || !labels.includes(a.apexFootLabel))
    )
      add(
        "apex-foot",
        "垂足必須是已指定的底面頂點。",
        "The apex foot must name a specified base vertex."
      );
    if (a.apexLocation !== "vertex" && a.apexFootLabel !== null)
      add(
        "apex-foot",
        "形心或未知垂足不得同時指定底面頂點垂足。",
        "Centroid/unknown apex locations cannot also specify a vertex foot."
      );
  }
  const allLabels = [
    ...labels,
    ...a.topLabels,
    ...(a.apexLabel === null ? [] : [a.apexLabel]),
  ];
  const known = new Set(allLabels);
  if (known.size !== allLabels.length)
    add(
      "duplicate-label",
      "所有底面、頂面及錐頂標籤須各自唯一。",
      "Every base, top and apex label must be unique."
    );
  const checkNames = (names: string[], description: string) => {
    if (names.some(name => !known.has(name)))
      add(
        "unknown-label",
        `${description} 含有不屬於此立體的標籤。`,
        `${description} contains labels outside this solid.`
      );
    if (new Set(names).size !== names.length)
      add(
        "repeated-label",
        `${description} 含有重複端點，無法定義有效條件。`,
        `${description} repeats a vertex and cannot define a valid condition.`
      );
  };
  for (const l of a.lengths) checkNames([l.a, l.b], `${l.a}${l.b}`);
  for (const angle of a.angles)
    checkNames(
      [angle.a, angle.vertex, angle.b],
      `∠${angle.a}${angle.vertex}${angle.b}`
    );
  for (const r of a.relations) {
    checkNames(r.first, r.first.join(""));
    checkNames(r.second, r.second.join(""));
  }
  for (const edge of a.dashedEdges)
    checkNames([edge.a, edge.b], `${edge.a}${edge.b}`);
  const units = new Set<string>();
  for (const l of a.lengths) {
    const normalized = l.unit.normalize("NFKC").trim().toLowerCase();
    if (!Object.hasOwn(unitAliases, normalized))
      add(
        "unsupported-unit",
        `不支援的長度單位：${l.unit}。`,
        `Unsupported length unit: ${l.unit}.`
      );
    else if (unitAliases[normalized]) units.add(unitAliases[normalized]);
  }
  if (units.size > 1)
    add(
      "mixed-units",
      "長度單位互相衝突；請先換算為同一單位。",
      "Mixed length units conflict; convert every length to one unit first."
    );
  if (a.parameterK.trim() && !Number.isFinite(Number(a.parameterK)))
    add("invalid-k", "k 須為有限數值。", "k must be a finite numeric value.");
  const number = (raw: string, name: string, angle = false): number | null => {
    const v = evaluateQuestionExpression(raw, a.parameterK);
    if (v === null)
      add(
        /k/i.test(raw) && !a.parameterK.trim()
          ? "unresolved-k"
          : "image-expression",
        `${name} 未能求出明確數值；不建立數值立體。`,
        `${name} has no resolved numeric value; no numeric solid is constructed.`
      );
    else if (v <= 0 || (angle && v >= 180))
      add(
        "image-range",
        `${name} 須為正值，角度須小於 180°。`,
        `${name} must be positive; angles must be below 180 degrees.`
      );
    return v;
  };
  const lengthValues = a.lengths.map(l => number(l.value, `${l.a}${l.b}`));
  const angleValues = a.angles.map(angle =>
    number(angle.value, `∠${angle.a}${angle.vertex}${angle.b}`, true)
  );
  const explicitHeight = a.height === null ? null : number(a.height, "height");
  if (errors()) return failed();

  const sides = labels.map(() => ""),
    angles = labels.map(() => "");
  const set = (
    values: string[],
    index: number,
    value: string,
    description: string
  ) => {
    if (index < 0) return;
    if (
      values[index] &&
      !close(
        evaluateQuestionExpression(values[index], a.parameterK)!,
        evaluateQuestionExpression(value, a.parameterK)!
      )
    )
      add(
        "image-conflict",
        `${description} 有互相矛盾的重複条件。`,
        `Conflicting redundant conditions for ${description}.`
      );
    else values[index] ||= value;
  };
  const baseEquivalent = (name: string) =>
    labels.includes(name)
      ? name
      : a.solidKind === "prism"
        ? labels[a.topLabels.indexOf(name)]
        : undefined;
  const sameLayer = (names: string[]) =>
    names.every(name => labels.includes(name)) ||
    (a.solidKind === "prism" &&
      names.every(name => a.topLabels.includes(name)));
  const edgeIndex = (first: string, second: string) =>
    labels.findIndex(
      (name, i) => edgeKey(name, labels[(i + 1) % n]) === edgeKey(first, second)
    );
  const interiorIndex = (first: string, vertex: string, second: string) => {
    const i = labels.indexOf(vertex);
    return i >= 0 &&
      edgeKey(first, second) ===
        edgeKey(labels[(i + n - 1) % n], labels[(i + 1) % n])
      ? i
      : -1;
  };
  for (const l of a.lengths)
    if (sameLayer([l.a, l.b])) {
      const index = edgeIndex(baseEquivalent(l.a)!, baseEquivalent(l.b)!);
      if (index >= 0) {
        set(sides, index, l.value, `${l.a}${l.b}`);
        if (a.topLabels.includes(l.a))
          derivations.push({
            zh: `直柱的頂面邊 ${l.a}${l.b} 等於對應底面邊 ${baseEquivalent(l.a)}${baseEquivalent(l.b)}。`,
            en: `Right-prism top edge ${l.a}${l.b} equals corresponding base edge ${baseEquivalent(l.a)}${baseEquivalent(l.b)}.`,
          });
      }
    }
  for (const angle of a.angles)
    if (sameLayer([angle.a, angle.vertex, angle.b])) {
      const index = interiorIndex(
        baseEquivalent(angle.a)!,
        baseEquivalent(angle.vertex)!,
        baseEquivalent(angle.b)!
      );
      set(angles, index, angle.value, `∠${angle.a}${angle.vertex}${angle.b}`);
    }
  // Explicit perpendicular base/top edge marks can supply a base interior angle.
  for (const r of a.relations)
    if (
      r.kind === "perpendicular" &&
      r.first.length === 2 &&
      r.second.length === 2 &&
      sameLayer([...r.first, ...r.second])
    ) {
      const first = r.first.map(name => baseEquivalent(name)!),
        second = r.second.map(name => baseEquivalent(name)!);
      const vertex = first.find(name => second.includes(name));
      if (vertex)
        set(
          angles,
          interiorIndex(
            first.find(name => name !== vertex)!,
            vertex,
            second.find(name => name !== vertex)!
          ),
          "90",
          "perpendicular base edges"
        );
    }
  if (errors()) return failed();
  const draft: QuestionDraft = {
    labels: [...labels],
    sides,
    angles,
    points: [],
    shape: a.baseShape as QuestionDraft["shape"],
    solidType: null,
    rightSolid: false,
    heightExpression: "",
    parameterK: a.parameterK,
    source: JSON.stringify(a),
    parseIssues: [],
  };
  const base = buildQuestionModel(draft);
  issues.push(...base.issues);
  if (
    !base.model ||
    base.status !== "numeric" ||
    base.model.points.length !== n
  ) {
    if (!errors())
      add(
        "image-incomplete-base",
        "條件不能唯一決定數值底面；不匯入不完整立體。",
        "Conditions do not uniquely determine a numeric base; no incomplete solid is imported.",
        "warning"
      );
    return failed();
  }
  const points = base.model.points;
  if (
    points.some(p => !Number.isFinite(p.x) || !Number.isFinite(p.y)) ||
    !Number.isFinite(
      points.reduce(
        (sum, p, i) =>
          sum + p.x * points[(i + 1) % n].y - points[(i + 1) % n].x * p.y,
        0
      )
    )
  ) {
    add(
      "image-numeric-range",
      "數值超出穩定幾何計算範圍；請換算尺度後重試。",
      "Values exceed the finite geometry computation range; rescale before importing."
    );
    return failed();
  }
  derivations.push({
    zh: "依明確底面形狀與邊角條件唯一求出底面；未使用圖像比例或預設尺寸。",
    en: "The base is uniquely solved from explicit shape, length and angle conditions, without image proportions or default dimensions.",
  });
  const foot =
    a.solidKind === "pyramid"
      ? a.apexLocation === "vertex"
        ? points.find(p => p.label === a.apexFootLabel)!
        : {
            x: points.reduce((s, p) => s + p.x, 0) / n,
            y: points.reduce((s, p) => s + p.y, 0) / n,
          }
      : null;
  let height = explicitHeight;
  const acceptHeight = (candidate: number, description: string) => {
    if (!Number.isFinite(candidate) || candidate <= 0)
      add(
        "image-height",
        "條件無法產生正的有限高度。",
        "The condition does not yield a positive finite height."
      );
    else if (height !== null && !close(height, candidate))
      add(
        "image-height-conflict",
        `${description} 與其他高度或側稜條件矛盾。`,
        `${description} conflicts with another height or lateral-edge condition.`
      );
    else if (height === null) {
      height = candidate;
      derivations.push({
        zh: `由 ${description} 與明確垂足位置唯一求出高度 ${candidate}。`,
        en: `Height ${candidate} is uniquely derived from ${description} and the explicit perpendicular-foot location.`,
      });
    }
  };
  for (let i = 0; i < a.lengths.length; i++) {
    const l = a.lengths[i],
      v = lengthValues[i]!;
    if (a.solidKind === "prism") {
      const vertical = labels.some(
        (name, j) => edgeKey(l.a, l.b) === edgeKey(name, a.topLabels[j])
      );
      if (vertical) acceptHeight(v, `${l.a}${l.b}`);
    } else {
      const baseName =
        l.a === a.apexLabel ? l.b : l.b === a.apexLabel ? l.a : null;
      if (baseName && labels.includes(baseName)) {
        const radial = dist2D(foot!, points.find(p => p.label === baseName)!);
        if (v <= radial)
          add(
            "image-lateral-height",
            `${l.a}${l.b} 不足以形成明確垂足上方的正高度錐體。`,
            `${l.a}${l.b} cannot form a positive-height pyramid above the specified foot.`
          );
        else
          acceptHeight(
            v * Math.sqrt((1 - radial / v) * (1 + radial / v)),
            `${l.a}${l.b}: h²=L²−r²`
          );
      }
    }
  }
  if (height === null)
    add(
      "image-missing-height",
      "缺少明確高度或可唯一求出高度的側稜；不使用預設高度。",
      "No explicit height or lateral edge uniquely determining it is supplied; no default height is used.",
      "warning"
    );
  if (errors() || height === null) return failed();
  const apex = foot ? { x: foot.x, y: foot.y, z: height } : null;
  const area =
    Math.abs(
      points.reduce(
        (sum, p, i) =>
          sum + p.x * points[(i + 1) % n].y - points[(i + 1) % n].x * p.y,
        0
      )
    ) / 2;
  const volume = (area * height) / (a.solidKind === "pyramid" ? 3 : 1);
  if (!Number.isFinite(volume) || volume <= 0) {
    add(
      "image-numeric-range",
      "立體體積超出有限数值範圍；請換算尺度後重試。",
      "Solid volume exceeds the finite numeric range; rescale before importing."
    );
    return failed();
  }
  const vertices = new Map<string, Point3D>(
    points.map(p => [p.label, { x: p.x, y: p.y, z: p.z ?? 0 }])
  );
  if (a.solidKind === "prism")
    points.forEach((p, i) =>
      vertices.set(a.topLabels[i], { x: p.x, y: p.y, z: height! })
    );
  else vertices.set(a.apexLabel!, apex!);

  // Validate all constraints, including non-edges, top/lateral angles and planes.
  // Nothing unrecognised is ignored merely because it was not a base solver input.
  for (let i = 0; i < a.lengths.length; i++) {
    const l = a.lengths[i];
    if (
      !close(
        norm(sub(vertices.get(l.a)!, vertices.get(l.b)!)),
        lengthValues[i]!
      )
    )
      add(
        "image-length-conflict",
        `${l.a}${l.b} 與解出的立體長度不一致。`,
        `${l.a}${l.b} conflicts with the solved solid's length.`
      );
  }
  for (let i = 0; i < a.angles.length; i++) {
    const angle = a.angles[i],
      p = vertices.get(angle.vertex)!;
    const u = sub(vertices.get(angle.a)!, p),
      v = sub(vertices.get(angle.b)!, p);
    const actual =
      (Math.acos(Math.max(-1, Math.min(1, dot(unit(u), unit(v))))) * 180) /
      Math.PI;
    if (!close(actual, angleValues[i]!))
      add(
        "image-angle-conflict",
        `∠${angle.a}${angle.vertex}${angle.b} 與解出的立體角度不一致。`,
        `Angle ${angle.a}${angle.vertex}${angle.b} conflicts with the solved solid.`
      );
  }
  type Entity = { kind: "line" | "plane"; vector: Point3D; origin: Point3D };
  const entity = (names: string[]): Entity | null => {
    const pts = names.map(name => vertices.get(name)!);
    if (names.length === 2)
      return {
        kind: "line",
        vector: unit(sub(pts[1], pts[0])),
        origin: pts[0],
      };
    let normal: Point3D | null = null;
    for (let i = 1; i < pts.length - 1; i++)
      for (let j = i + 1; j < pts.length; j++) {
        const c = cross(sub(pts[i], pts[0]), sub(pts[j], pts[0]));
        if (
          norm(c) >
          1e-9 * norm(sub(pts[i], pts[0])) * norm(sub(pts[j], pts[0]))
        )
          normal ||= unit(c);
      }
    if (
      !normal ||
      pts.some(
        p =>
          Math.abs(dot(sub(p, pts[0]), normal!)) >
          1e-5 * Math.max(1, norm(sub(p, pts[0])))
      )
    ) {
      add(
        "image-invalid-plane",
        `${names.join("")} 不能定義非退化共面平面。`,
        `${names.join("")} does not define a nondegenerate coplanar plane.`
      );
      return null;
    }
    return { kind: "plane", vector: normal, origin: pts[0] };
  };
  for (const r of a.relations) {
    const first = entity(r.first),
      second = entity(r.second);
    if (!first || !second) continue;
    const sameKind = first.kind === second.kind;
    const perpendicular = r.kind === "perpendicular";
    const dotMagnitude = Math.abs(dot(first.vector, second.vector));
    const crossMagnitude = norm(cross(first.vector, second.vector));
    let valid = sameKind
      ? perpendicular
        ? dotMagnitude <= 1e-5
        : crossMagnitude <= 1e-5
      : perpendicular
        ? crossMagnitude <= 1e-5
        : dotMagnitude <= 1e-5;
    // Perpendicular lines must also intersect, not just have orthogonal skew directions.
    if (
      valid &&
      perpendicular &&
      first.kind === "line" &&
      second.kind === "line"
    ) {
      const separation = sub(second.origin, first.origin);
      valid =
        Math.abs(dot(separation, cross(first.vector, second.vector))) <=
        1e-5 * Math.max(1, norm(separation));
    }
    // Strict geometric parallelism excludes coincident lines/planes and a line
    // contained in the plane. Direction-only agreement is not sufficient.
    if (valid && !perpendicular) {
      const separation = sub(second.origin, first.origin);
      const tolerance = 1e-5 * Math.max(1, norm(separation));
      valid =
        first.kind === "line" && second.kind === "line"
          ? norm(cross(separation, first.vector)) > tolerance
          : Math.abs(
              dot(
                separation,
                first.kind === "plane" ? first.vector : second.vector
              )
            ) > tolerance;
    }
    if (!valid)
      add(
        "image-relation-conflict",
        `${r.first.join("")} 與 ${r.second.join("")} 的${perpendicular ? "垂直" : "平行"}關係不成立。`,
        `${r.first.join("")} and ${r.second.join("")} do not satisfy the stated ${r.kind} relation.`
      );
  }
  // Dashed segments can be hidden edges or auxiliary diagonals. Only their
  // endpoint names are validated; appearance never adds metric constraints.
  if (errors()) return failed();
  if (foot)
    derivations.push({
      zh:
        a.apexLocation === "centroid"
          ? "僅因明確指定形心垂足，才以底面頂點平均位置作錐頂水平位置。"
          : `錐頂水平位置等於明確指定的垂足 ${a.apexFootLabel}，而非形心。`,
      en:
        a.apexLocation === "centroid"
          ? "The mean base-vertex position is used only because a centroid foot was explicitly specified."
          : `The apex horizontal position equals the explicitly specified foot ${a.apexFootLabel}, not the centroid.`,
    });
  return {
    model: {
      ...base.model,
      mode: "coordinates",
      solidType: a.solidKind as "prism" | "pyramid",
      height,
      ...(a.apexLabel === null ? {} : { apexLabel: a.apexLabel }),
      apexOverride: apex,
      topLabels: [...a.topLabels],
      dashedEdges: a.dashedEdges.map(edge => ({ ...edge })),
    },
    issues,
    derivations,
  };
}

/** A standalone triangle has no solid topology. The existing draft solver owns
 * uniqueness; original cyclic givens, not measured/filled results, are applied. */
function reconstructTriangle(
  a: SolidImageAnalysis,
  issues: ImportIssue[],
  derivations: SolidImageReconstruction["derivations"]
): SolidImageReconstruction {
  const add = (code: string, zh: string, en: string) =>
    issues.push({ code, zh, en, severity: "error" });
  const failed = (): SolidImageReconstruction => ({ model: null, issues, derivations });
  const errors = () => issues.some(i => i.severity === "error");
  const labels = a.baseLabels;
  if (a.baseShape !== "triangle" || labels.length !== 3 || new Set(labels).size !== 3)
    add("image-labels", "獨立三角形必須指定三角形及恰好三個不重複、依循環排序的頂點。", "A standalone triangle requires triangle shape and exactly three distinct, cyclically ordered vertices.");
  if (a.topLabels.length || a.rightPrism || a.height !== null || a.apexLabel !== null || a.apexFootLabel !== null || a.apexLocation !== "unknown")
    add("triangle-solid-fields", "獨立三角形不能同時包含頂面、直柱、高度、錐頂或垂足條件；請核對種類，不可忽略這些資料。", "A standalone triangle cannot contain top vertices, right-prism, height, apex or foot conditions; review the kind instead of discarding these fields.");
  const checkNames = (names: string[], description: string) => {
    if (names.some(name => !labels.includes(name)))
      add("unknown-label", `${description} 含有三個頂點以外的標籤；目前不支援輔助頂點／垂足，請勿刪去條件來猜測圖形。`, `${description} references a vertex outside this triangle. Helper vertices/feet are unsupported; do not drop their conditions to guess a shape.`);
    if (new Set(names).size !== names.length)
      add("repeated-label", `${description} 含有重複端點。`, `${description} repeats an endpoint.`);
  };
  a.lengths.forEach(l => checkNames([l.a, l.b], `${l.a}${l.b}`));
  a.angles.forEach(v => checkNames([v.a, v.vertex, v.b], `∠${v.a}${v.vertex}${v.b}`));
  a.dashedEdges.forEach(e => checkNames([e.a, e.b], `${e.a}${e.b}`));
  for (const r of a.relations) {
    checkNames(r.first, r.first.join(""));
    checkNames(r.second, r.second.join(""));
    if (r.first.length !== 2 || r.second.length !== 2)
      add("triangle-unsupported-relation", "三角形相片只支援兩端點直線之間的垂直／平行關係；平面或其他關係不可略過。", "Triangle photos support only perpendicular/parallel relations between two-endpoint lines; plane or other relations cannot be ignored.");
  }
  // Unsupported extracted conditions may be reported as warnings by the
  // coordinate-free contract. Keep ordinary review warnings, but fail closed
  // when the extraction explicitly identifies unsupported mathematical data.
  if (a.warnings.some(w => /unsupported|not supported|cannot (?:represent|encode)|unrepresented|unencoded|equal(?:ity|[- ]sides?|[- ]lengths?|\s+marks?)?\b|isosceles|tick marks?|helper vert|auxiliary (?:point|vert)|sqrt|radical|√|不支援|未支援|無法(?:表示|編碼)|未(?:表示|編碼)|相等|等邊|等腰|輔助(?:點|頂點)|根式/i.test(w)))
    add("triangle-unsupported-condition", "辨識提示包含不支援／未表示的條件（例如輔助頂點、相等標記或根式）；請完整修正，不能省略後建立模型。", "Extraction reports unsupported/unrepresented conditions (such as helper vertices, equality marks or root notation). Resolve every condition; it cannot be omitted for modeling.");
  const units = new Set<string>();
  for (const l of a.lengths) {
    const normalized = l.unit.normalize("NFKC").trim().toLowerCase();
    if (!Object.hasOwn(unitAliases, normalized))
      add("unsupported-unit", `不支援的長度單位：${l.unit}。`, `Unsupported length unit: ${l.unit}.`);
    else if (unitAliases[normalized]) units.add(unitAliases[normalized]);
  }
  if (units.size > 1)
    add("mixed-units", "長度單位互相衝突；請先換算為同一單位。", "Mixed length units conflict; convert every length to one unit first.");
  if (a.parameterK.trim() && !Number.isFinite(Number(a.parameterK)))
    add("invalid-k", "k 須為有限數值。", "k must be a finite numeric value.");
  const number = (raw: string, name: string, angle = false) => {
    const v = evaluateQuestionExpression(raw, a.parameterK);
    if (v === null) {
      const root = /√|sqrt|根/i.test(raw);
      const equality = /=|[A-JL-Z]/i.test(raw) && !root;
      add(root ? "triangle-unsupported-root" : equality ? "triangle-unsupported-equality" : /k/i.test(raw) && !a.parameterK.trim() ? "unresolved-k" : "image-expression",
        root ? `${name} 的根式語法不支援；請核對後輸入明確數值或 (n)^(1/2)，不可猜測。` : equality ? `${name} 含有未支援的符號／相等式；請輸入明確數值，不會推測相等邊。` : `${name} 未能求出明確數值；不建立數值三角形。`,
        root ? `${name} uses unsupported root notation; review and enter an explicit number or (n)^(1/2), never a guess.` : equality ? `${name} contains unsupported symbols/equality; enter an explicit value. Equal sides are not inferred.` : `${name} has no resolved numeric value; no numeric triangle is constructed.`);
    } else if (v <= 0 || (angle && v >= 180))
      add("image-range", `${name} 須為正值，角度須小於 180°。`, `${name} must be positive; angles must be below 180 degrees.`);
    return v;
  };
  const lengthValues = a.lengths.map(l => number(l.value, `${l.a}${l.b}`));
  const angleValues = a.angles.map(v => number(v.value, `∠${v.a}${v.vertex}${v.b}`, true));
  if (errors()) return failed();
  const sides = ["", "", ""], angles = ["", "", ""];
  const set = (values: string[], index: number, raw: string, description: string) => {
    if (values[index] && !close(evaluateQuestionExpression(values[index], a.parameterK)!, evaluateQuestionExpression(raw, a.parameterK)!))
      add("image-conflict", `${description} 有互相矛盾的重複條件。`, `Conflicting duplicate/reversed conditions for ${description}.`);
    else values[index] ||= raw;
  };
  a.lengths.forEach(l => set(sides, labels.findIndex((name, i) => edgeKey(name, labels[(i + 1) % 3]) === edgeKey(l.a, l.b)), l.value, `${l.a}${l.b}`));
  a.angles.forEach(v => set(angles, labels.indexOf(v.vertex), v.value, `∠${v.a}${v.vertex}${v.b}`));
  for (const r of a.relations) {
    const shared = r.first.filter(name => r.second.includes(name));
    if (r.kind === "perpendicular" && shared.length === 1) {
      set(angles, labels.indexOf(shared[0]), "90", `∠${shared[0]}`);
      derivations.push({ zh: `明確的 ${r.first.join("")} ⟂ ${r.second.join("")} 在共同頂點 ${shared[0]} 給出 90°，不是從圖片外觀推測。`, en: `Explicit ${r.first.join("")} ⟂ ${r.second.join("")} supplies 90° at shared vertex ${shared[0]}, not inferred from image appearance.` });
    }
  }
  if (errors()) return failed();
  const base = buildQuestionModel({
    labels: [...labels], sides, angles, points: [], shape: "triangle",
    parameterK: a.parameterK, solidType: null, heightExpression: "", rightSolid: false,
    source: JSON.stringify(a), parseIssues: [],
  });
  issues.push(...base.issues);
  if (!base.model || base.status !== "numeric" || base.model.points.length !== 3) {
    if (!errors()) add("image-incomplete-triangle", "三角形條件不能唯一決定尺度或形狀（包括只有角度、條件不足或 SSA 歧義）；請補充原題條件，不使用預設尺寸。", "Triangle scale/shape is not uniquely determined (angles only, incomplete data or ambiguous SSA). Add original givens; no default size is used.");
    return failed();
  }
  const points = base.model.points;
  const twiceArea = Math.abs(points.reduce((sum, p, i) => sum + p.x * points[(i + 1) % 3].y - points[(i + 1) % 3].x * p.y, 0));
  if (points.some(p => !Number.isFinite(p.x) || !Number.isFinite(p.y)) || !Number.isFinite(twiceArea) || twiceArea <= 0) {
    add("image-numeric-range", "三角形數值超出穩定幾何範圍；請換算尺度後重試。", "Triangle values exceed the finite geometry range; rescale before importing.");
    return failed();
  }
  const vertices = new Map(points.map(p => [p.label, { x: p.x, y: p.y, z: 0 }]));
  // Every original row is checked, even equivalent duplicates not selected for
  // the draft arrays. Source retains units, evidence and all relation rows.
  a.lengths.forEach((l, i) => {
    if (!close(norm(sub(vertices.get(l.a)!, vertices.get(l.b)!)), lengthValues[i]!))
      add("image-length-conflict", `${l.a}${l.b} 與解出的三角形長度不一致。`, `${l.a}${l.b} conflicts with the solved triangle's length.`);
  });
  a.angles.forEach((v, i) => {
    const p = vertices.get(v.vertex)!;
    const actual = Math.acos(Math.max(-1, Math.min(1, dot(unit(sub(vertices.get(v.a)!, p)), unit(sub(vertices.get(v.b)!, p)))))) * 180 / Math.PI;
    if (!close(actual, angleValues[i]!))
      add("image-angle-conflict", `∠${v.a}${v.vertex}${v.b} 與解出的三角形角度不一致。`, `Angle ${v.a}${v.vertex}${v.b} conflicts with the solved triangle.`);
  });
  for (const r of a.relations) {
    const u = unit(sub(vertices.get(r.first[1])!, vertices.get(r.first[0])!));
    const v = unit(sub(vertices.get(r.second[1])!, vertices.get(r.second[0])!));
    // In a nondegenerate triangle, distinct edge lines intersect. Coincident
    // lines are not strictly parallel; no relation is accepted by direction alone.
    const separation = sub(vertices.get(r.second[0])!, vertices.get(r.first[0])!);
    const valid = r.kind === "perpendicular"
      ? Math.abs(dot(u, v)) <= 1e-5
      : norm(cross(u, v)) <= 1e-5 && norm(cross(separation, u)) > 1e-5 * Math.max(1, norm(separation));
    if (!valid)
      add("image-relation-conflict", `${r.first.join("")} 與 ${r.second.join("")} 的${r.kind === "perpendicular" ? "垂直" : "平行"}關係不成立。`, `${r.first.join("")} and ${r.second.join("")} do not satisfy the stated ${r.kind} relation.`);
  }
  if (errors()) return failed();
  derivations.push({ zh: "只依原題的邊角條件唯一求出三角形；保留原始輸入供正弦／餘弦定律步驟使用，未使用圖像比例或預設尺寸。", en: "The triangle is uniquely solved from original edge/angle givens. Original inputs are retained for sine/cosine-rule steps, without image proportions or default dimensions." });
  return { model: { ...base.model, mode: "constraints", solidType: null, height: null, topLabels: [], dashedEdges: a.dashedEdges.map(e => ({ ...e })) }, issues, derivations };
}
