/**
 * Home.tsx — 2D & 3D Trigonometry Studio
 *
 * Strict 1-page textbook studio for iPad (1024×768) & Desktop (1440×900):
 * - Single compact 48px header: Brand + [1. 2D Base | 2. 3D Solid | Formula Ref] + Actions + 繁中/EN
 * - Safe math expression inputs (sqrt(3), √2, 3/2, sin(30), cos(60), tan(45), pi, parameter k)
 * - Full SSA dual-branch solver with Branch 1 / Branch 2 switcher & ghost overlay
 * - General convex polygon triangulation (including diagonal BD, etc.)
 * - Conditional Step-2 bottom detail pane so the 3D Three.js viewer fills 100% height by default
 * - Guarded Three Perpendiculars theorem check with valid KaTeX (\overrightarrow{PO})
 * - Curated HKDSE 2D & 3D presets + color-coded geometry↔formula badges + plain-language intuition tips
 */

import { useState, useCallback, useMemo, useRef, useEffect, useDeferredValue } from "react";
import { useLocation } from "wouter";
import { useIsMobile } from "@/hooks/useMobile";
import { useLang } from "@/contexts/LangContext";
import BaseCanvas2D, { type CenterVisibility, type BaseCanvas2DHandle } from "@/components/BaseCanvas2D";
import SolidViewer, { type SolidViewerHandle } from "@/components/SolidViewer";
import { generatePDFReport } from "@/lib/pdfReport";
import KaTeXRenderer from "@/components/KaTeXRenderer";
import DihedralUnfold2D from "@/components/DihedralUnfold2D";
import SolidNet2D from "@/components/SolidNet2D";
import DerivationDialog from "@/components/DerivationDialog";
import QuestionImportDialog from "@/components/QuestionImportDialog";
import type { ImportedQuestionModel } from "@/lib/questionImport";
import VectorMethodPanel from "@/components/VectorMethodPanel";
import VectorAngleDiagram from "@/components/VectorAngleDiagram";
import { FormulaReferenceContent } from "@/pages/FormulaReference";
import { analyzePlanePair, type VectorAngleChoice } from "@/lib/vectorGeometry";
import { evaluateMathExpression, hasSymbolicK, isNonTrivialExpression } from "@/lib/mathExpr";
import { toast } from "sonner";
import {
  computeBase,
  computeSolid,
  computeCenters,
  getFaceColor,
  CENTER_COLORS,
  linePlaneAngle as computeLinePlaneAngle,
  getSolidEdges,
  analyzeThreePerpendiculars,
  type Face3D,
  type NamedPoint,
  type SolidType,
  type Point3D,
  inverseDihedralByHeight,
  type InverseDihedralResult,
} from "@/lib/geometry";
import {
  solvePolygon,
  formatCleanNumber,
  buildHeronStep,
  type SolverResult,
  type SolverStep,
} from "@/lib/solver";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import {
  Plus,
  RotateCcw,
  Trash2,
  ArrowRight,
  ArrowLeft,
  MousePointerClick,
  ChevronDown,
  ChevronUp,
  CheckCircle2,
  AlertCircle,
  FileDown,
  Loader2,
  FileUp,
  Play,
  X,
  Compass,
  Languages,
  Lightbulb,
  GitBranch,
  Sparkles,
  PanelBottomOpen,
  PanelBottomClose,
} from "lucide-react";

// ── Vertex-count base presets ────────────────────────────────────────────────
const SHAPE_PRESETS: Record<string, NamedPoint[]> = {
  "3": [{ label: "A", x: 0, y: 0 }, { label: "B", x: 3, y: 0 }, { label: "C", x: 3, y: 4 }],
  "4": [{ label: "A", x: 0, y: 0 }, { label: "B", x: 4, y: 0 }, { label: "C", x: 4, y: 3 }, { label: "D", x: 0, y: 3 }],
  "5": [{ label: "A", x: 0, y: 0 }, { label: "B", x: 4, y: 0 }, { label: "C", x: 5, y: 3 }, { label: "D", x: 2, y: 5 }, { label: "E", x: -1, y: 3 }],
  "6": [{ label: "A", x: 2, y: 0 }, { label: "B", x: 4, y: 1 }, { label: "C", x: 4, y: 3 }, { label: "D", x: 2, y: 4 }, { label: "E", x: 0, y: 3 }, { label: "F", x: 0, y: 1 }],
};

// ── Curated HKDSE 2D & 3D Presets ────────────────────────────────────────────
interface DsePreset {
  id: string;
  zh: string;
  en: string;
  badgeZh: string;
  badgeEn: string;
  accent: string;
  view: "2d" | "3d";
  labels: string[];
  sides: string[];
  angles: string[];
  solidType?: SolidType;
  heightExpr?: string;
  apexLabel?: string;
  facePair?: [number, number];
}

const DSE_PRESETS: DsePreset[] = [
  {
    id: "right345",
    zh: "3-4-5 直角△",
    en: "3-4-5 Right △",
    badgeZh: "SSS",
    badgeEn: "SSS",
    accent: "#38bdf8",
    view: "2d",
    labels: ["A", "B", "C"],
    sides: ["3", "4", "5"],
    angles: ["", "", ""],
  },
  {
    id: "ssaAmbiguous",
    zh: "SSA 兩解",
    en: "SSA 2-Case",
    badgeZh: "兩解",
    badgeEn: "2 Sols",
    accent: "#fb7185",
    view: "2d",
    labels: ["A", "B", "C"],
    // Boundary order [AB, BC, CA] where a=BC=7 (opp A), b=CA=10 (opp B), ∠A=30°
    sides: ["", "7", "10"],
    angles: ["30", "", ""],
  },
  {
    id: "sasCosine",
    zh: "SAS 餘弦",
    en: "SAS Cosine",
    badgeZh: "餘弦",
    badgeEn: "Cosine",
    accent: "#fbbf24",
    view: "2d",
    labels: ["A", "B", "C"],
    sides: ["6", "8", ""],
    angles: ["", "60", ""],
  },
  {
    id: "quadDiagBD",
    zh: "四邊形 BD",
    en: "Quad Diag BD",
    badgeZh: "對角線",
    badgeEn: "Diag BD",
    accent: "#34d399",
    view: "2d",
    labels: ["A", "B", "C", "D"],
    // Right trapezoid solved cleanly via diagonal BD: AB=6, BC=3, CD=3, ∠C=90°, ∠D=135°
    sides: ["6", "3", "3", ""],
    angles: ["", "", "90", "135"],
  },
  {
    id: "sqPyramid",
    zh: "正四角錐",
    en: "Sq. Pyramid",
    badgeZh: "3D 錐",
    badgeEn: "3D Pyr",
    accent: "#f59e0b",
    view: "3d",
    labels: ["A", "B", "C", "D"],
    sides: ["4", "4", "4", "4"],
    angles: ["90", "90", "90", "90"],
    solidType: "pyramid",
    heightExpr: "4",
    apexLabel: "V",
    facePair: [0, 1],
  },
  {
    id: "triPrism",
    zh: "正三角柱",
    en: "Tri. Prism",
    badgeZh: "3D 柱",
    badgeEn: "3D Pri",
    accent: "#a78bfa",
    view: "3d",
    labels: ["A", "B", "C"],
    sides: ["6", "6", "6"],
    angles: ["", "", ""],
    solidType: "prism",
    heightExpr: "5",
    apexLabel: "A'",
    facePair: [0, 2],
  },
];

const CENTER_KEYS = ["centroid", "circumcenter", "incenter", "orthocenter"] as const;
type CenterKey = (typeof CENTER_KEYS)[number];
const CENTER_SYMBOL: Record<CenterKey, string> = {
  centroid: "G",
  circumcenter: "O",
  incenter: "I",
  orthocenter: "H",
};

// ── Studio Design Tokens (crisp contrast, WCAG AA readable) ──────────────────
const T = {
  bg: "#0b1120",
  panel: "#10182b",
  card: "#16213a",
  cardHi: "#1b2847",
  input: "#1c2a48",
  borderDim: "#223254",
  borderMid: "#2d426c",
  borderHi: "#3b568a",
  textHi: "#f1f5f9",
  textMid: "#cbd5e1",
  textMuted: "#94a3b8",
  cyan: "#38bdf8",
  green: "#34d399",
  amber: "#fbbf24",
  rose: "#fb7185",
  violet: "#a78bfa",
  mono: "'JetBrains Mono', monospace",
  sans: "'Space Grotesk', system-ui, -apple-system, sans-serif",
};

const fmt = (n: number, dp = 4) => formatCleanNumber(n, dp);
const EMPTY_FACES: Face3D[] = [];
const EMPTY_STEPS: SolverStep[] = [];

export default function Home() {
  const { t, lang, setLang } = useLang();
  const isMobile = useIsMobile();
  const [location] = useLocation();
  const [mobilePanel, setMobilePanel] = useState<"input" | "canvas" | "results">("canvas");

  // Studio view: 1 (2D Base) | 2 (3D Solid) | formula (Formula Reference)
  const [activeView, setActiveView] = useState<"2d" | "3d" | "formula">(() =>
    location === "/solid" ? "3d" : "2d"
  );
  const step: 1 | 2 = activeView === "3d" ? 2 : 1;
  const setStep = (s: 1 | 2) => setActiveView(s === 2 ? "3d" : "2d");

  // ── Polygon & Solid State ────────────────────────────────────────────────
  const [points, setPoints] = useState<NamedPoint[]>(SHAPE_PRESETS["3"]);
  const [activePresetId, setActivePresetId] = useState<string>("right345");
  const [manualPointLayout, setManualPointLayout] = useState(false);
  const [solidType, setSolidType] = useState<SolidType>("prism");
  const [heightExpr, setHeightExpr] = useState<string>("5");
  const [height, setHeight] = useState<number>(5);
  const [apexLabel, setApexLabel] = useState<string>("A'");
  const [topLabels, setTopLabels] = useState<string[]>([]);
  const [showGrid, setShowGrid] = useState(true);

  // Solver inputs (text expressions + evaluated numbers)
  const [inputSides, setInputSides] = useState<(number | null)[]>([3, 4, 5]);
  const [inputAngles, setInputAngles] = useState<(number | null)[]>([null, null, null]);
  const [sideExpressions, setSideExpressions] = useState<string[]>(["3", "4", "5"]);
  const [angleExpressions, setAngleExpressions] = useState<string[]>(["", "", ""]);
  const [parameterK, setParameterK] = useState<string>("");

  // SSA Ambiguous Case selected branch (0 = acute Branch 1, 1 = obtuse Branch 2)
  const [selectedBranchIdx, setSelectedBranchIdx] = useState<number>(0);

  // Centers visibility
  const [centerVis, setCenterVis] = useState<CenterVisibility>({
    centroid: false,
    circumcenter: false,
    incenter: false,
    orthocenter: false,
    circumcircle: false,
    incircle: false,
    eulerLine: false,
  });

  // Dihedral selection
  const [faceAIdx, setFaceAIdx] = useState<number>(0);
  const [faceBIdx, setFaceBIdx] = useState<number>(1);
  const [clickSelectStep, setClickSelectStep] = useState<0 | 1>(0);

  // Steps expanded (expand Step 1 by default so formulas are immediately visible!)
  const [expandedSteps, setExpandedSteps] = useState<Record<number, boolean>>({ 0: true });

  // Line-plane angle
  const [lpEdgeIdx, setLpEdgeIdx] = useState<number>(0);
  const [lpFaceIdx, setLpFaceIdx] = useState<number>(0);

  // Step 2 right-panel tab + conditional bottom detail pane
  const [step2Tab, setStep2Tab] = useState<
    "volume" | "faces" | "matrix" | "linePlane" | "unfold" | "net" | "vectors"
  >("volume");
  const [bottomDetailOpen, setBottomDetailOpen] = useState<boolean>(true);
  const [vectorView, setVectorView] = useState(false);
  const [vectorChoice, setVectorChoice] = useState<VectorAngleChoice>("acute");
  const [showNormalVectors, setShowNormalVectors] = useState(true);
  const [showVectorGeometry, setShowVectorGeometry] = useState(false);

  // Vertex 3D overrides
  const [vertex3D, setVertex3D] = useState<Record<string, Point3D>>({});
  const [apexOverride, setApexOverride] = useState<Point3D | null>(null);
  const [showVertexXYZ, setShowVertexXYZ] = useState(false);

  // Inverse dihedral
  const [invTargetAngle, setInvTargetAngle] = useState<string>("60");
  const [invResult, setInvResult] = useState<InverseDihedralResult | null>(null);
  const [invSolving, setInvSolving] = useState(false);
  const [invShowSteps, setInvShowSteps] = useState(false);

  // Dialogs & export
  const [exporting, setExporting] = useState(false);
  const canvas2DRef = useRef<BaseCanvas2DHandle>(null);
  const canvas3DRef = useRef<SolidViewerHandle>(null);
  const [importOpen, setImportOpen] = useState(false);
  const [derivationOpen, setDerivationOpen] = useState(false);
  const [importedSource, setImportedSource] = useState<string | null>(null);
  const [importedConstraintsOnly, setImportedConstraintsOnly] = useState(false);

  // ── Safe Math Expression Evaluation (zero eval/Function) ─────────────────
  const normalizedK = useMemo(() => {
    if (!parameterK.trim()) return null;
    return evaluateMathExpression(parameterK);
  }, [parameterK]);

  const evaluateInput = useCallback(
    (raw: string): number | null => evaluateMathExpression(raw, { k: normalizedK }),
    [normalizedK]
  );

  const unresolvedK = useMemo(
    () =>
      normalizedK === null &&
      [...sideExpressions, ...angleExpressions].some((value) => hasSymbolicK(value)),
    [normalizedK, sideExpressions, angleExpressions]
  );

  const symbolicPerimeter = useMemo(() => {
    if (!unresolvedK) return null;
    const terms = sideExpressions.slice(0, points.length).map((v) => v.trim() || "?");
    return terms.length ? terms.join(" + ") : null;
  }, [unresolvedK, sideExpressions, points.length]);

  // ── Polygon Solver (with SSA Dual-Branch & General Triangulation) ────────
  // During manual vertex dragging, displayPoints reads directly from points/vertex3D;
  // deferring solver inputs prevents solvePolygon from blocking 60fps drag frames.
  const deferredPoints = useDeferredValue(points);
  const deferredInputSides = useDeferredValue(inputSides);
  const deferredInputAngles = useDeferredValue(inputAngles);

  const solverPoints = manualPointLayout ? deferredPoints : points;
  const solverSides = manualPointLayout ? deferredInputSides : inputSides;
  const solverAngles = manualPointLayout ? deferredInputAngles : inputAngles;

  const solverResult: SolverResult | null = useMemo(() => {
    if (solverPoints.length < 3) return null;
    const n = solverPoints.length;
    return solvePolygon(
      solverPoints.map((p) => p.label),
      solverSides.slice(0, n),
      solverAngles.slice(0, n),
      lang
    );
  }, [solverPoints, solverSides, solverAngles, lang]);

  // Active branch (when SSA is ambiguous)
  const hasMultipleBranches = Boolean(
    solverResult?.success &&
      solverResult.isAmbiguous &&
      solverResult.branches &&
      solverResult.branches.length > 1
  );
  const safeBranchIdx = hasMultipleBranches
    ? Math.min(selectedBranchIdx, solverResult!.branches!.length - 1)
    : 0;
  const activeBranch = hasMultipleBranches
    ? solverResult!.branches![safeBranchIdx]
    : null;
  const alternateBranch = hasMultipleBranches
    ? solverResult!.branches![safeBranchIdx === 0 ? 1 : 0]
    : null;

  const activeSolvedSides = activeBranch?.sides ?? solverResult?.sides ?? [];
  const activeSolvedAngles = activeBranch?.angles ?? solverResult?.angles ?? [];
  const activeSteps: SolverStep[] = activeBranch?.steps ?? solverResult?.steps ?? EMPTY_STEPS;
  const deferredActiveSteps = useDeferredValue(activeSteps);
  const activeVertices = activeBranch?.vertices ?? solverResult?.vertices ?? [];

  // Sync solved coordinates to displayPoints
  const hasVertex3DOverrides = Object.keys(vertex3D).length > 0;
  const displayPoints: NamedPoint[] = useMemo(() => {
    if (importedConstraintsOnly && (!solverResult?.success || unresolvedK)) return [];
    let base: NamedPoint[];
    if (!manualPointLayout && solverResult?.success && activeVertices.length === points.length) {
      base = points.map((p, i) => ({
        ...p,
        x: activeVertices[i].x,
        y: activeVertices[i].y,
      }));
    } else {
      base = points;
    }
    if (!hasVertex3DOverrides) return base;
    return base.map((p) => {
      const ov = vertex3D[p.label];
      if (!ov) return p;
      return { ...p, x: ov.x, y: ov.y, z: ov.z };
    });
  }, [
    solverResult,
    activeVertices,
    points,
    vertex3D,
    hasVertex3DOverrides,
    manualPointLayout,
    importedConstraintsOnly,
    unresolvedK,
  ]);
  const deferredDisplayPoints = useDeferredValue(displayPoints);

  const baseResult = useMemo(() => {
    if (displayPoints.length < 3) return null;
    return computeBase(displayPoints);
  }, [displayPoints]);
  const deferredBaseResult = useDeferredValue(baseResult);

  const isLiveMeasurement = manualPointLayout || hasVertex3DOverrides;

  // Sync dragged coordinates back to input fields after drag settles (debounced 120ms)
  // while inputs display live values directly from baseResult during dragging.
  useEffect(() => {
    if (!isLiveMeasurement || !deferredBaseResult) return;
    const timer = window.setTimeout(() => {
      const measuredSides = deferredBaseResult.edgeLengths.map((v) => Number(v.toFixed(4)));
      const measuredAngles = deferredBaseResult.angles.map((v) => Number(v.toFixed(3)));
      const sameValues = (prev: (number | null)[], next: number[]) =>
        prev.length === next.length &&
        prev.every((v, idx) => v !== null && Math.abs(v - next[idx]) < 1e-6);
      const sameExprs = (prev: string[], next: number[], dp: number) =>
        prev.length === next.length &&
        prev.every((v, idx) => v === formatCleanNumber(next[idx], dp));

      setInputSides((prev) => (sameValues(prev, measuredSides) ? prev : measuredSides));
      setInputAngles((prev) => (sameValues(prev, measuredAngles) ? prev : measuredAngles));
      setSideExpressions((prev) =>
        sameExprs(prev, measuredSides, 3)
          ? prev
          : measuredSides.map((v) => formatCleanNumber(v, 3))
      );
      setAngleExpressions((prev) =>
        sameExprs(prev, measuredAngles, 2)
          ? prev
          : measuredAngles.map((v) => formatCleanNumber(v, 2))
      );
    }, 120);
    return () => window.clearTimeout(timer);
  }, [isLiveMeasurement, deferredBaseResult]);

  useEffect(() => {
    if (isLiveMeasurement) return;
    setInputSides((prev) => {
      let changed = false;
      const next = sideExpressions.map((expr, idx) => {
        const val = evaluateInput(expr);
        if (prev[idx] !== val) changed = true;
        return val;
      });
      return changed || next.length !== prev.length ? next : prev;
    });
    setInputAngles((prev) => {
      let changed = false;
      const next = angleExpressions.map((expr, idx) => {
        const val = evaluateInput(expr);
        if (prev[idx] !== val) changed = true;
        return val;
      });
      return changed || next.length !== prev.length ? next : prev;
    });
  }, [parameterK, sideExpressions, angleExpressions, evaluateInput, isLiveMeasurement]);

  const anyCenterOverlayVisible =
    centerVis.centroid ||
    centerVis.circumcenter ||
    centerVis.incenter ||
    centerVis.orthocenter ||
    centerVis.circumcircle ||
    centerVis.incircle ||
    centerVis.eulerLine;
  const centersPoints = step === 1 && anyCenterOverlayVisible ? displayPoints : deferredDisplayPoints;
  const centersResult = useMemo(() => {
    if (step !== 1 || unresolvedK || centersPoints.length < 3) return null;
    return computeCenters(centersPoints);
  }, [step, centersPoints, unresolvedK]);

  // Only compute 3D solid when in 3D mode or Derivation dialog is open (computed on-demand for PDF export)
  const solidPoints = step === 2 ? displayPoints : deferredDisplayPoints;
  const solidResult = useMemo(() => {
    if ((step !== 2 && !derivationOpen) || unresolvedK || height <= 0 || solidPoints.length < 3) {
      return null;
    }
    return computeSolid(solidPoints, solidType, height, apexLabel, apexOverride, topLabels);
  }, [step, derivationOpen, solidPoints, solidType, height, apexLabel, apexOverride, topLabels, unresolvedK]);
  const deferredSolidResult = useDeferredValue(solidResult);

  // Map every 3D vertex label directly from solidResult (respects non-zero baseZ and apexOverride!)
  const vertex3DLookup = useMemo(() => {
    const map: Record<string, Point3D> = {};
    if (!solidResult) return map;
    solidPoints.forEach((p, i) => {
      if (solidResult.baseVerts3D[i]) map[p.label] = solidResult.baseVerts3D[i];
    });
    if (solidType === "prism") {
      solidPoints.forEach((p, i) => {
        const lbl = topLabels[i] || `${p.label}'`;
        if (solidResult.topVerts3D[i]) map[lbl] = solidResult.topVerts3D[i];
      });
    } else if (solidResult.topVerts3D[0]) {
      map[apexLabel] = solidResult.topVerts3D[0];
    }
    return map;
  }, [solidResult, solidPoints, solidType, topLabels, apexLabel]);

  const deferredVertex3DLookup = useDeferredValue(vertex3DLookup);

  // Clamp face/edge indices when solid face count changes
  const faces = solidResult?.faces ?? EMPTY_FACES;
  const deferredFaces = deferredSolidResult?.faces ?? EMPTY_FACES;
  useEffect(() => {
    if (faces.length >= 2) {
      if (faceAIdx >= faces.length) setFaceAIdx(0);
      if (faceBIdx >= faces.length) setFaceBIdx(1);
      if (lpFaceIdx >= faces.length) setLpFaceIdx(0);
    }
  }, [faces.length, faceAIdx, faceBIdx, lpFaceIdx]);

  // ── Input & Preset Handlers ──────────────────────────────────────────────
  const syncInputArrays = (count: number) => {
    setInputSides((prev) => {
      const next = [...prev];
      while (next.length < count) next.push(null);
      return next.slice(0, count);
    });
    setInputAngles((prev) => {
      const next = [...prev];
      while (next.length < count) next.push(null);
      return next.slice(0, count);
    });
    setSideExpressions((prev) => {
      const next = [...prev];
      while (next.length < count) next.push("");
      return next.slice(0, count);
    });
    setAngleExpressions((prev) => {
      const next = [...prev];
      while (next.length < count) next.push("");
      return next.slice(0, count);
    });
  };

  const applyDsePreset = (preset: DsePreset) => {
    setActivePresetId(preset.id);
    setManualPointLayout(false);
    setImportedConstraintsOnly(false);
    setImportedSource(null);
    setVertex3D({});
    setApexOverride(null);
    setTopLabels([]);
    setParameterK("");
    setSelectedBranchIdx(0);
    setExpandedSteps({ 0: true });

    const pts: NamedPoint[] = preset.labels.map((label, idx) => ({
      label,
      x: SHAPE_PRESETS[String(preset.labels.length)]?.[idx]?.x ?? idx,
      y: SHAPE_PRESETS[String(preset.labels.length)]?.[idx]?.y ?? 0,
    }));
    setPoints(pts);
    setSideExpressions(preset.sides);
    setAngleExpressions(preset.angles);
    setInputSides(preset.sides.map((s) => evaluateMathExpression(s)));
    setInputAngles(preset.angles.map((a) => evaluateMathExpression(a)));

    if (preset.solidType) setSolidType(preset.solidType);
    if (preset.heightExpr) {
      setHeightExpr(preset.heightExpr);
      const hv = evaluateMathExpression(preset.heightExpr);
      if (hv && hv > 0) setHeight(hv);
    }
    if (preset.apexLabel) setApexLabel(preset.apexLabel);
    if (preset.facePair) {
      setFaceAIdx(preset.facePair[0]);
      setFaceBIdx(preset.facePair[1]);
    } else {
      setFaceAIdx(0);
      setFaceBIdx(1);
    }
    setActiveView(preset.view);
    if (preset.view === "3d") {
      setStep2Tab("volume");
      setVectorView(false);
    }
    setMobilePanel("canvas");
  };

  const applyShapeCount = (countStr: string) => {
    setActivePresetId("");
    setManualPointLayout(false);
    setImportedConstraintsOnly(false);
    setImportedSource(null);
    setVertex3D({});
    setApexOverride(null);
    setPoints(SHAPE_PRESETS[countStr]);
    setTopLabels([]);
    setSelectedBranchIdx(0);
    const count = Number(countStr);
    setInputSides(new Array(count).fill(null));
    setInputAngles(new Array(count).fill(null));
    setSideExpressions(new Array(count).fill(""));
    setAngleExpressions(new Array(count).fill(""));
    setParameterK("");
  };

  const updateLabel = useCallback((i: number, label: string) => {
    const nextLabel = label.slice(0, 6);
    setPoints((prev) => {
      const oldLabel = prev[i]?.label;
      const next = [...prev];
      if (!next[i]) return prev;
      next[i] = { ...next[i], label: nextLabel };
      if (oldLabel && oldLabel !== nextLabel) {
        setVertex3D((overrides) => {
          if (!overrides[oldLabel]) return overrides;
          const revised = { ...overrides, [nextLabel]: overrides[oldLabel] };
          delete revised[oldLabel];
          return revised;
        });
      }
      return next;
    });
  }, []);

  const displayPointsRef = useRef(displayPoints);
  displayPointsRef.current = displayPoints;

  const movePoint = useCallback((i: number, x: number, y: number) => {
    setActivePresetId("");
    const current = displayPointsRef.current;
    setPoints(current.map((pt, idx) => (idx === i ? { ...pt, x, y } : { ...pt })));
    setVertex3D((prev) => (Object.keys(prev).length === 0 ? prev : {}));
    setManualPointLayout(true);
  }, []);

  const addPoint = () => {
    if (points.length >= 6) return;
    setActivePresetId("");
    setManualPointLayout(true);
    setTopLabels([]);
    const used = new Set(points.map((p) => p.label));
    let lbl = "";
    for (const c of "ABCDEFGHIJKLMNOPQRSTUVWXYZ") {
      if (!used.has(c)) {
        lbl = c;
        break;
      }
    }
    if (!lbl) lbl = `P${points.length + 1}`;
    const count = points.length + 1;
    setPoints((prev) => [...prev, { label: lbl, x: 0, y: 0 }]);
    syncInputArrays(count);
  };

  const removePoint = (i: number) => {
    if (points.length <= 3) return;
    setActivePresetId("");
    setManualPointLayout(true);
    const count = points.length - 1;
    setPoints((prev) => prev.filter((_, idx) => idx !== i));
    setTopLabels((prev) => prev.filter((_, idx) => idx !== i));
    setInputSides((prev) => prev.filter((_, idx) => idx !== i).slice(0, count));
    setInputAngles((prev) => prev.filter((_, idx) => idx !== i).slice(0, count));
    setSideExpressions((prev) => prev.filter((_, idx) => idx !== i).slice(0, count));
    setAngleExpressions((prev) => prev.filter((_, idx) => idx !== i).slice(0, count));
  };

  const toggleCenter = (key: keyof CenterVisibility) => {
    setCenterVis((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  const faceClickStateRef = useRef({ clickSelectStep, faceAIdx });
  faceClickStateRef.current = { clickSelectStep, faceAIdx };

  const handleFaceClick = useCallback((faceIdx: number) => {
    const { clickSelectStep: curStep, faceAIdx: curFaceA } = faceClickStateRef.current;
    if (curStep === 0) {
      setFaceAIdx(faceIdx);
      setClickSelectStep(1);
    } else {
      if (faceIdx !== curFaceA) setFaceBIdx(faceIdx);
      setClickSelectStep(0);
    }
  }, []);

  // ── Dihedral & Vectors ───────────────────────────────────────────────────
  const isLinePlaneTab = step2Tab === "linePlane";
  const dihedralDeg =
    solidResult && faces.length > 1 && faceAIdx !== faceBIdx
      ? (solidResult.dihedralMatrix[faceAIdx]?.[faceBIdx] ?? 0)
      : 0;
  const deferredDihedralDeg =
    deferredSolidResult && deferredFaces.length > 1 && faceAIdx !== faceBIdx
      ? (deferredSolidResult.dihedralMatrix[faceAIdx]?.[faceBIdx] ?? 0)
      : 0;
  const dihedralRad = (dihedralDeg * Math.PI) / 180;
  const vectorAnalysis = useMemo(
    () =>
      step === 2 && vectorView
        ? analyzePlanePair(faces[faceAIdx], faces[faceBIdx])
        : analyzePlanePair(undefined, undefined),
    [step, vectorView, faces, faceAIdx, faceBIdx]
  );
  const deferredVectorAnalysis = useMemo(
    () =>
      step === 2 && vectorView
        ? analyzePlanePair(deferredFaces[faceAIdx], deferredFaces[faceBIdx])
        : vectorAnalysis,
    [step, vectorView, deferredFaces, faceAIdx, faceBIdx, vectorAnalysis]
  );
  const selectedFaceIndices = useMemo(
    () => (isLinePlaneTab || faceAIdx === faceBIdx ? [] : [faceAIdx, faceBIdx]),
    [isLinePlaneTab, faceAIdx, faceBIdx]
  );

  // Conditional Step-2 bottom detail pane: ONLY visible for unfold/net/vectors detail!
  const hasStep2BottomDetail = Boolean(
    solidResult &&
      ((step2Tab === "unfold" && faceAIdx !== faceBIdx) ||
        step2Tab === "net" ||
        (step2Tab === "vectors" && vectorView))
  );
  const showStep2BottomPane = hasStep2BottomDetail && bottomDetailOpen;

  const selectStep2Tab = (tab: typeof step2Tab) => {
    setStep2Tab(tab);
    if (tab === "vectors") setVectorView(true);
    if (tab === "unfold" || tab === "net" || tab === "vectors") {
      setBottomDetailOpen(true);
    }
  };

  // ── Inverse Dihedral Solve ───────────────────────────────────────────────
  const handleInverseSolve = useCallback(() => {
    const target = evaluateMathExpression(invTargetAngle);
    if (target === null || target <= 0 || target >= 180) return;
    if (faceAIdx === faceBIdx) return;
    setInvSolving(true);
    setInvResult(null);
    setTimeout(() => {
      const result = inverseDihedralByHeight(
        displayPoints,
        solidType,
        faceAIdx,
        faceBIdx,
        target,
        apexLabel
      );
      setInvResult(result);
      if (result.found && result.height !== null) {
        setHeight(result.height);
        setHeightExpr(formatCleanNumber(result.height, 4));
      }
      setInvSolving(false);
    }, 20);
  }, [invTargetAngle, faceAIdx, faceBIdx, displayPoints, solidType, apexLabel]);

  // ── Vertex Drag (3D) ─────────────────────────────────────────────────────
  const vertexDragStateRef = useRef({
    displayPoints,
    solidType,
    apexLabel,
    topLabels,
    height,
    manualPointLayout,
  });
  vertexDragStateRef.current = {
    displayPoints,
    solidType,
    apexLabel,
    topLabels,
    height,
    manualPointLayout,
  };

  const handleVertexDrag = useCallback(
    (label: string, newX: number, newY: number, newZ: number) => {
      const {
        displayPoints: curPoints,
        solidType: curSolidType,
        apexLabel: curApexLabel,
        topLabels: curTopLabels,
        height: curHeight,
        manualPointLayout: curManual,
      } = vertexDragStateRef.current;
      const rounded = (v: number) => parseFloat(v.toFixed(3));
      const isBase = curPoints.some((p) => p.label === label);
      if (isBase) {
        if (!curManual) {
          setPoints(curPoints.map((pt) => ({ ...pt })));
          setManualPointLayout(true);
        }
        setVertex3D((prev) => ({
          ...prev,
          [label]: { x: rounded(newX), y: rounded(newY), z: rounded(newZ) },
        }));
        return;
      }

      if (curSolidType === "prism") {
        const topIndex = curPoints.findIndex(
          (p, i) => (curTopLabels[i] || `${p.label}'`) === label
        );
        const baseLabel = curPoints[topIndex]?.label;
        const base = curPoints.find((pt) => pt.label === baseLabel);
        if (base) {
          if (!curManual) {
            setPoints(curPoints.map((pt) => ({ ...pt })));
            setManualPointLayout(true);
          }
          setVertex3D((prev) => ({
            ...prev,
            [baseLabel]: { x: rounded(newX), y: rounded(newY), z: base.z ?? 0 },
          }));
          const baseZ = base.z ?? 0;
          if (Math.abs(newZ - (baseZ + curHeight)) > 0.01) {
            const nextH = Math.max(0.1, parseFloat((newZ - baseZ).toFixed(2)));
            if (nextH !== curHeight) {
              setHeight(nextH);
              setHeightExpr(formatCleanNumber(nextH, 2));
            }
          }
        }
        return;
      }

      if (curSolidType === "pyramid" && label === curApexLabel) {
        setApexOverride({ x: rounded(newX), y: rounded(newY), z: rounded(newZ) });
        const meanBaseZ =
          curPoints.reduce((sum, pt) => sum + (pt.z ?? 0), 0) /
          Math.max(1, curPoints.length);
        const nextH = Math.max(0.1, parseFloat(Math.abs(newZ - meanBaseZ).toFixed(2)));
        if (nextH !== curHeight) {
          setHeight(nextH);
          setHeightExpr(formatCleanNumber(nextH, 2));
        }
      }
    },
    []
  );

  // ── Line-Plane Angle & Guarded Three Perpendiculars ──────────────────────
  const solidEdges = useMemo(() => {
    if (!solidResult || step !== 2) return [];
    return getSolidEdges(solidPoints, solidType, apexLabel, topLabels);
  }, [solidResult, step, solidPoints, solidType, apexLabel, topLabels]);

  useEffect(() => {
    if (solidEdges.length > 0 && lpEdgeIdx >= solidEdges.length) {
      setLpEdgeIdx(0);
    }
  }, [solidEdges.length, lpEdgeIdx]);

  const lpAngleDeg = useMemo(() => {
    if (step !== 2 || !isLinePlaneTab || !solidResult || solidEdges.length === 0 || faces.length === 0) return null;
    const edge = solidEdges[lpEdgeIdx];
    const face = faces[lpFaceIdx];
    if (!edge || !face) return null;
    const p1 = vertex3DLookup[edge.v1];
    const p2 = vertex3DLookup[edge.v2];
    if (!p1 || !p2) return null;
    return computeLinePlaneAngle(p1, p2, face.normal);
  }, [step, isLinePlaneTab, solidResult, solidEdges, faces, lpEdgeIdx, lpFaceIdx, vertex3DLookup]);

  const deferredLpAngleDeg = useDeferredValue(lpAngleDeg);

  const deferredThreePerpAnalysis = useMemo(() => {
    if (step !== 2 || !isLinePlaneTab || !deferredSolidResult || solidEdges.length === 0 || deferredFaces.length === 0) return null;
    const edge = solidEdges[lpEdgeIdx];
    const face = deferredFaces[lpFaceIdx];
    if (!edge || !face) return null;
    const p1 = deferredVertex3DLookup[edge.v1];
    const p2 = deferredVertex3DLookup[edge.v2];
    if (!p1 || !p2) return null;
    return analyzeThreePerpendiculars(p1, p2, edge.v1, edge.v2, face);
  }, [step, isLinePlaneTab, deferredSolidResult, solidEdges, deferredFaces, lpEdgeIdx, lpFaceIdx, deferredVertex3DLookup]);

  const lpHighlightEdge = useMemo((): [string, string] | null => {
    if (!isLinePlaneTab || solidEdges.length === 0) return null;
    const e = solidEdges[lpEdgeIdx];
    return e ? [e.v1, e.v2] : null;
  }, [isLinePlaneTab, solidEdges, lpEdgeIdx]);

  // ── Side / Angle / Height Setters ────────────────────────────────────────
  const n = points.length;
  const sideLabel = (i: number) => `${points[i].label}${points[(i + 1) % n].label}`;
  const angleLabel = (i: number) => points[i].label;

  const setSide = (i: number, v: string) => {
    setActivePresetId("");
    setManualPointLayout(false);
    setVertex3D({});
    setSelectedBranchIdx(0);
    setSideExpressions((prev) => {
      const next = [...prev];
      next[i] = v;
      return next;
    });
    const value = evaluateInput(v);
    setInputSides((prev) => {
      const next = [...prev];
      next[i] = value;
      return next;
    });
  };

  const setAngle = (i: number, v: string) => {
    setActivePresetId("");
    setManualPointLayout(false);
    setVertex3D({});
    setSelectedBranchIdx(0);
    setAngleExpressions((prev) => {
      const next = [...prev];
      next[i] = v;
      return next;
    });
    const value = evaluateInput(v);
    setInputAngles((prev) => {
      const next = [...prev];
      next[i] = value;
      return next;
    });
  };

  const handleHeightChange = (v: string) => {
    setHeightExpr(v);
    setApexOverride(null);
    const val = evaluateMathExpression(v, { k: normalizedK });
    if (val !== null && val > 0) setHeight(val);
    else if (v.trim() === "") setHeight(0);
  };

  const applyImportedQuestion = useCallback(
    (model: ImportedQuestionModel) => {
      const constraintsOnly = model.points.length === 0;
      setActivePresetId("");
      setImportedConstraintsOnly(constraintsOnly);
      setPoints(
        constraintsOnly
          ? (model.vertexLabels ?? []).map((label) => ({ label, x: 0, y: 0 }))
          : model.points.map((pt) => ({ ...pt }))
      );
      setManualPointLayout(model.mode === "coordinates");
      setVertex3D({});
      setParameterK(model.parameterK);
      setSideExpressions(model.sideExpressions);
      setAngleExpressions(model.angleExpressions);
      setInputSides(model.sideExpressions.map((v) => evaluateMathExpression(v)));
      setInputAngles(model.angleExpressions.map((v) => evaluateMathExpression(v)));
      setSelectedBranchIdx(0);
      if (model.solidType) setSolidType(model.solidType);
      const nextH = model.height ?? 0;
      setHeight(nextH);
      setHeightExpr(nextH > 0 ? formatCleanNumber(nextH, 4) : "");
      setApexLabel(model.apexLabel ?? (model.solidType === "pyramid" ? "P" : "A'"));
      setApexOverride(model.apexOverride ?? null);
      setTopLabels(model.topLabels ?? []);
      setFaceAIdx(0);
      setFaceBIdx(1);
      setLpEdgeIdx(0);
      setLpFaceIdx(0);
      setInvResult(null);
      setClickSelectStep(0);
      setActiveView(
        model.solidType && model.height !== null && model.mode !== "symbolic" ? "3d" : "2d"
      );
      setMobilePanel("canvas");
      setImportedSource(model.source);
      setImportOpen(false);
      toast.success(
        lang === "zh"
          ? constraintsOnly
            ? "已導入條件；請補充資料或指定 k 後建模。"
            : "已按核對後的題目資料建立模型。"
          : constraintsOnly
            ? "Conditions imported. Add information or set k to build a model."
            : "Model created from the reviewed question data."
      );
    },
    [lang]
  );

  // ── PDF Export ───────────────────────────────────────────────────────────
  const handleExport = useCallback(async () => {
    setExporting(true);
    try {
      await new Promise((r) => setTimeout(r, 80));
      const exportSolverResult = activeBranch && solverResult
        ? {
            ...solverResult,
            sides: activeBranch.sides,
            angles: activeBranch.angles,
            steps: activeBranch.steps,
            vertices: activeBranch.vertices,
          }
        : solverResult;
      const exportSolid =
        solidResult ??
        (!unresolvedK && height > 0 && displayPoints.length >= 3
          ? computeSolid(displayPoints, solidType, height, apexLabel, apexOverride, topLabels)
          : null);
      await generatePDFReport({
        lang,
        points: displayPoints,
        solidType,
        height: exportSolid?.effectiveHeight ?? height,
        apexLabel,
        solverResult: exportSolverResult,
        baseResult,
        solidResult: exportSolid,
        canvas2DRef: canvas2DRef.current?.getCanvas() ?? null,
        canvas3DRef: canvas3DRef.current?.getCanvas() ?? null,
      });
    } finally {
      setExporting(false);
    }
  }, [
    lang,
    displayPoints,
    solidType,
    height,
    apexLabel,
    apexOverride,
    topLabels,
    unresolvedK,
    solverResult,
    activeBranch,
    baseResult,
    solidResult,
  ]);

  // ── Plain-Language DSE Intuition Tip ─────────────────────────────────────
  const intuitionTip = useMemo(() => {
    if (step === 1) {
      if (hasMultipleBranches && activeBranch && alternateBranch) {
        return lang === "zh"
          ? `SSA 兩解直覺：已知對邊比鄰邊短且夾角為銳角，擺動邊會與底線相交兩次，因此 ∠${activeBranch.branchAngleLabel} 可為銳角 ${fmt(activeBranch.branchAngleValue, 1)}° 或補角 ${fmt(alternateBranch.branchAngleValue, 1)}°（虛線為另一解）。`
          : `SSA 2-case intuition: because the opposite side is shorter than the adjacent side, swinging it meets the base ray twice — giving both acute ${fmt(activeBranch.branchAngleValue, 1)}° and obtuse ${fmt(alternateBranch.branchAngleValue, 1)}° (dashed ghost).`;
      }
      if (points.length > 3 && solverResult?.success) {
        return lang === "zh"
          ? "多邊形拆解技巧：把凸多邊形沿有效對角線分割成三角形（如四邊形連 AC 或 BD），先用已知 SAS／SSS 求解其中一個三角形，再把對角線與分角傳遞到相鄰三角形。"
          : "Polygon strategy: split a convex polygon along any solvable diagonal (e.g. AC or BD), solve the first triangle by SAS/SSS, then transfer the diagonal and split angle to the next triangle.";
      }
      if (activeSteps.some((s) => s.law === "cosine")) {
        return lang === "zh"
          ? "DSE 口訣：已知「兩邊及夾角 (SAS)」或「三邊 (SSS)」時，先用餘弦定理突破，再視乎需要轉用正弦定理與內角和。"
          : "DSE tip: whenever you have SAS (two sides & included angle) or SSS (three sides), break in with the Cosine Rule first, then finish with Sine Rule or angle sum.";
      }
      return lang === "zh"
        ? "輸入任意 3 個有效條件（SSS、SAS、ASA、AAS 或 SSA），或直接在畫布拖曳彩色頂點；支援輸入 sqrt(3)、√2、3/2、sin(30)、pi。"
        : "Enter any valid triangle/polygon givens (SSS, SAS, ASA, AAS, SSA) or drag vertices on the canvas; inputs support sqrt(3), √2, 3/2, sin(30), pi.";
    }
    if (step2Tab === "linePlane") {
      return lang === "zh"
        ? "線面角與三垂線直覺：先從斜線頂點 P 向平面 α 作垂足 O，再連斜足 A 得投影 OA；線面角就是 ∠PAO，而 OA ⊥ l ⇔ PA ⊥ l。"
        : "Line-plane & Three Perp. intuition: drop perpendicular foot O from P onto α, connect to foot A ∈ α to get projection OA. The angle is ∠PAO, and OA ⊥ l ⇔ PA ⊥ l.";
    }
    return lang === "zh"
      ? "二面角直覺：先鎖定兩面的共同交線（鉸鏈邊），再在兩面內從交線同一點各作一條垂直於交線的臂線，兩臂夾角即為二面角！"
      : "Dihedral intuition: locate the shared hinge edge, then draw one arm inside each face perpendicular to that edge — the angle between the two arms is the dihedral angle!";
  }, [step, step2Tab, hasMultipleBranches, activeBranch, alternateBranch, points.length, solverResult, activeSteps, lang]);

  // Heron's formula area step for triangles (deferred so 2D drags stay 60fps)
  const heronStep = useMemo(() => {
    if (step !== 1 || points.length !== 3 || !deferredBaseResult || unresolvedK) return null;
    const [e0, e1, e2] = deferredBaseResult.edgeLengths;
    if (e0 <= 0 || e1 <= 0 || e2 <= 0) return null;
    return buildHeronStep(
      [e0, e1, e2],
      [deferredBaseResult.edgeLabels[0], deferredBaseResult.edgeLabels[1], deferredBaseResult.edgeLabels[2]],
      lang
    );
  }, [step, points.length, deferredBaseResult, unresolvedK, lang]);

  // Stable derived props for memoized BaseCanvas2D and SolidViewer
  const canvasGhostPoints = !isLiveMeasurement ? (alternateBranch?.vertices ?? null) : null;
  const canvasGhostLabel = useMemo(
    () =>
      alternateBranch
        ? lang === "zh"
          ? `另一解：∠${alternateBranch.branchAngleLabel}=${fmt(alternateBranch.branchAngleValue, 1)}°`
          : `Alt: ∠${alternateBranch.branchAngleLabel}=${fmt(alternateBranch.branchAngleValue, 1)}°`
        : undefined,
    [alternateBranch, lang]
  );
  const solidFitKey = `${points.length}:${importedSource ?? ""}:${activePresetId}`;
  const solidVectorAnalysis = vectorView && !isLinePlaneTab ? vectorAnalysis : undefined;
  const solidLinePlaneFace = isLinePlaneTab ? (faces[lpFaceIdx] ?? null) : null;
  const solidOnFaceClick = isLinePlaneTab ? undefined : handleFaceClick;

  // ── Render ───────────────────────────────────────────────────────────────
  return (
    <div
      className="flex min-h-[100dvh] flex-col md:h-[100dvh] md:overflow-hidden"
      style={{ background: T.bg, color: T.textHi, fontFamily: T.sans }}
    >
      {/* ── Single Compact 48px Studio Header ── */}
      <header
        className="flex h-12 shrink-0 items-center justify-between gap-2 border-b px-3"
        style={{ background: T.panel, borderColor: T.borderDim }}
      >
        {/* Brand */}
        <div className="flex min-w-0 items-center gap-2">
          <div
            className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-white shadow-sm"
            style={{ background: "linear-gradient(135deg, #38bdf8 0%, #2563eb 100%)" }}
          >
            <Compass size={16} />
          </div>
          <span className="hidden truncate text-sm font-bold tracking-tight text-slate-100 sm:inline">
            {t.appTitle}
          </span>
        </div>

        {/* Unified 3-tab Studio Switcher */}
        <nav
          aria-label="Studio Mode"
          className="flex items-center gap-1 rounded-full border p-0.5 text-xs font-semibold"
          style={{ background: T.bg, borderColor: T.borderMid }}
        >
          <button
            type="button"
            onClick={() => setActiveView("2d")}
            className="rounded-full px-2.5 py-1 transition-all sm:px-3"
            style={{
              background: activeView === "2d" ? T.cyan : "transparent",
              color: activeView === "2d" ? "#041225" : T.textMid,
              fontWeight: activeView === "2d" ? 700 : 600,
            }}
          >
            {t.step1Label}
          </button>
          <button
            type="button"
            disabled={displayPoints.length < 3}
            onClick={() => {
              if (displayPoints.length >= 3) setActiveView("3d");
            }}
            className="rounded-full px-2.5 py-1 transition-all disabled:opacity-40 sm:px-3"
            style={{
              background: activeView === "3d" ? T.amber : "transparent",
              color: activeView === "3d" ? "#1e1200" : T.textMid,
              fontWeight: activeView === "3d" ? 700 : 600,
            }}
          >
            {t.step2Label}
          </button>
          <button
            type="button"
            onClick={() => setActiveView("formula")}
            className="rounded-full px-2.5 py-1 transition-all sm:px-3"
            style={{
              background: activeView === "formula" ? T.green : "transparent",
              color: activeView === "formula" ? "#032217" : T.textMid,
              fontWeight: activeView === "formula" ? 700 : 600,
            }}
          >
            {t.formulaRefLabel}
          </button>
        </nav>

        {/* Right Actions + Language Toggle */}
        <div className="flex shrink-0 items-center gap-1.5">
          {activeView !== "formula" && (
            <>
              <Tooltip>
                <TooltipTrigger asChild>
                  <button
                    type="button"
                    onClick={() => setImportOpen(true)}
                    className="inline-flex h-8 items-center gap-1 rounded-lg border px-2 text-xs font-semibold transition-colors hover:bg-sky-950/60"
                    style={{ borderColor: T.cyan + "55", color: T.cyan }}
                  >
                    <FileUp size={14} />
                    <span className="hidden xl:inline">{lang === "zh" ? "導入" : "Import"}</span>
                  </button>
                </TooltipTrigger>
                <TooltipContent>{lang === "zh" ? "導入題目文字／圖片／PDF" : "Import question text / image / PDF"}</TooltipContent>
              </Tooltip>

              <Tooltip>
                <TooltipTrigger asChild>
                  <button
                    type="button"
                    onClick={() => setDerivationOpen(true)}
                    className="inline-flex h-8 items-center gap-1 rounded-lg border px-2 text-xs font-semibold transition-colors hover:bg-amber-950/50"
                    style={{ borderColor: T.amber + "55", color: T.amber }}
                  >
                    <Play size={14} />
                    <span className="hidden xl:inline">{lang === "zh" ? "推導" : "Animate"}</span>
                  </button>
                </TooltipTrigger>
                <TooltipContent>{lang === "zh" ? "公式動畫推導" : "Animated formula derivations"}</TooltipContent>
              </Tooltip>

              <Tooltip>
                <TooltipTrigger asChild>
                  <button
                    type="button"
                    onClick={handleExport}
                    disabled={exporting || !solverResult}
                    className="hidden h-8 items-center gap-1 rounded-lg border px-2 text-xs font-semibold transition-colors hover:bg-slate-800 disabled:opacity-35 sm:inline-flex"
                    style={{ borderColor: T.borderMid, color: T.textMid }}
                  >
                    {exporting ? <Loader2 size={14} className="animate-spin" /> : <FileDown size={14} />}
                    <span className="hidden xl:inline">PDF</span>
                  </button>
                </TooltipTrigger>
                <TooltipContent>{lang === "zh" ? "匯出計算報告 PDF" : "Export PDF Report"}</TooltipContent>
              </Tooltip>
            </>
          )}

          <button
            type="button"
            onClick={() => setLang(lang === "zh" ? "en" : "zh")}
            className="inline-flex h-8 items-center gap-1 rounded-lg border px-2.5 text-xs font-bold transition-colors hover:bg-slate-800"
            style={{ borderColor: T.borderHi, color: T.cyan, background: T.card }}
          >
            <Languages size={13} />
            {t.langSwitch}
          </button>
        </div>
      </header>

      <QuestionImportDialog open={importOpen} onOpenChange={setImportOpen} onApply={applyImportedQuestion} />
      {derivationOpen && (
        <DerivationDialog
          open={derivationOpen}
          onOpenChange={setDerivationOpen}
          points={displayPoints}
          solidType={solidType}
          height={solidResult?.effectiveHeight ?? height}
          apexLabel={apexLabel}
          apexOverride={apexOverride}
          unresolvedK={unresolvedK}
        />
      )}

      {/* ── Embedded Formula Reference View ── */}
      {activeView === "formula" ? (
        <FormulaReferenceContent />
      ) : (
        <>
          {/* ── Mobile panel tabs ── */}
          {isMobile && (
            <div
              className="flex shrink-0 border-b"
              style={{ background: T.panel, borderColor: T.borderDim }}
            >
              {(["input", "canvas", "results"] as const).map((panel) => (
                <button
                  key={panel}
                  type="button"
                  onClick={() => setMobilePanel(panel)}
                  className="flex-1 py-2 text-xs font-semibold transition-colors"
                  style={{
                    background: mobilePanel === panel ? T.card : "transparent",
                    color: mobilePanel === panel ? T.cyan : T.textMid,
                    borderBottom:
                      mobilePanel === panel ? `2px solid ${T.cyan}` : "2px solid transparent",
                  }}
                >
                  {panel === "input"
                    ? lang === "zh" ? "輸入條件" : "Input"
                    : panel === "canvas"
                      ? lang === "zh" ? "互動圖形" : "Diagram"
                      : lang === "zh" ? "步驟與結果" : "Results"}
                </button>
              ))}
            </div>
          )}

          {/* ── Main 3-Column Studio Body ── */}
          <div className="flex flex-1 min-h-0 overflow-hidden">
            {/* ── Left Sidebar: Presets + Inputs + 3D Controls ── */}
            {(!isMobile || mobilePanel === "input") && (
              <aside
                className="flex w-full shrink-0 flex-col gap-2.5 overflow-y-auto border-r p-3 md:w-[262px] lg:w-[278px] xl:w-[294px]"
                style={{ background: T.panel, borderColor: T.borderDim }}
              >
                {importedSource && (
                  <div
                    className="flex items-center justify-between gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs"
                    style={{
                      background: "rgba(52,211,153,0.08)",
                      borderColor: T.green + "44",
                      color: T.green,
                    }}
                  >
                    <span className="flex items-center gap-1.5 truncate">
                      <CheckCircle2 size={13} className="shrink-0" />
                      <span className="truncate">{lang === "zh" ? "已導入題目" : "Question imported"}</span>
                    </span>
                    <button type="button" onClick={() => setImportedSource(null)} className="opacity-75 hover:opacity-100">
                      <X size={13} />
                    </button>
                  </div>
                )}

                {/* Curated DSE Presets */}
                <section>
                  <div className="mb-1.5 flex items-center justify-between">
                    <span className="flex items-center gap-1 text-xs font-bold tracking-wide text-sky-300">
                      <Sparkles size={13} />
                      {lang === "zh" ? "DSE 精選範例" : "Curated DSE Presets"}
                    </span>
                  </div>
                  <div className="grid grid-cols-2 gap-1.5">
                    {DSE_PRESETS.map((p) => {
                      const isActive = activePresetId === p.id;
                      return (
                        <button
                          key={p.id}
                          type="button"
                          onClick={() => applyDsePreset(p)}
                          className="flex items-center justify-between gap-1 rounded-lg border px-2 py-1.5 text-left text-xs font-semibold transition-all hover:brightness-110"
                          style={{
                            background: isActive ? p.accent + "20" : T.card,
                            borderColor: isActive ? p.accent : T.borderDim,
                            color: isActive ? T.textHi : T.textMid,
                          }}
                        >
                          <span className="truncate">{lang === "zh" ? p.zh : p.en}</span>
                          <span
                            className="shrink-0 rounded px-1 py-0.5 text-[10px] font-bold"
                            style={{
                              background: p.accent + "22",
                              color: p.accent,
                            }}
                          >
                            {lang === "zh" ? p.badgeZh : p.badgeEn}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </section>

                {/* Base Polygon Vertices + Count */}
                <section
                  className="rounded-xl border p-2.5"
                  style={{ background: T.card, borderColor: T.borderDim }}
                >
                  <div className="mb-2 flex items-center justify-between">
                    <span className="text-xs font-bold text-sky-300">{t.sectionVertices}</span>
                    <div className="flex items-center gap-1">
                      {(["3", "4", "5", "6"] as const).map((cnt) => (
                        <button
                          key={cnt}
                          type="button"
                          onClick={() => applyShapeCount(cnt)}
                          className="h-6 w-6 rounded text-xs font-bold transition-colors"
                          style={{
                            background: points.length === Number(cnt) ? T.cyan : T.input,
                            color: points.length === Number(cnt) ? "#041225" : T.textMid,
                          }}
                          title={
                            cnt === "3"
                              ? t.presetTriangle
                              : cnt === "4"
                                ? t.presetSquare
                                : cnt === "5"
                                  ? t.presetPentagon
                                  : t.presetHexagon
                          }
                        >
                          {cnt}
                        </button>
                      ))}
                      <Tooltip>
                        <TooltipTrigger asChild>
                          <button
                            type="button"
                            onClick={addPoint}
                            disabled={points.length >= 6}
                            className="ml-0.5 rounded p-1 hover:bg-slate-700 disabled:opacity-30"
                          >
                            <Plus size={13} style={{ color: T.cyan }} />
                          </button>
                        </TooltipTrigger>
                        <TooltipContent>{t.tooltipAddPoint}</TooltipContent>
                      </Tooltip>
                    </div>
                  </div>

                  {/* Compact horizontal vertex chip editor */}
                  <div className="flex flex-wrap items-center gap-1">
                    {points.map((pt, i) => (
                      <div
                        key={i}
                        className="flex items-center gap-1 rounded-md border px-1.5 py-0.5"
                        style={{ background: T.input, borderColor: T.borderMid }}
                      >
                        <span
                          className="h-2 w-2 shrink-0 rounded-full"
                          style={{ background: getFaceColor(i + 2) }}
                        />
                        <input
                          value={pt.label}
                          onChange={(e) => updateLabel(i, e.target.value)}
                          maxLength={6}
                          aria-label={`Vertex ${i + 1}`}
                          className="w-7 bg-transparent text-center font-mono text-xs font-bold focus:outline-none"
                          style={{ color: getFaceColor(i + 2) }}
                        />
                        {points.length > 3 && (
                          <button
                            type="button"
                            onClick={() => removePoint(i)}
                            className="opacity-60 hover:opacity-100"
                            title={t.tooltipRemovePoint}
                          >
                            <Trash2 size={11} style={{ color: T.rose }} />
                          </button>
                        )}
                      </div>
                    ))}
                    <button
                      type="button"
                      onClick={() =>
                        setPoints((prev) =>
                          prev.map((p, i) => ({
                            ...p,
                            label: "ABCDEFGHIJKLMNOPQRSTUVWXYZ"[i] || `P${i + 1}`,
                          }))
                        )
                      }
                      className="ml-auto rounded p-1 text-slate-400 hover:bg-slate-700 hover:text-sky-300"
                      title={lang === "zh" ? "重設標籤 A/B/C" : "Reset labels A/B/C"}
                    >
                      <RotateCcw size={12} />
                    </button>
                  </div>
                </section>

                {/* Known Sides & Angles Input Card */}
                <section
                  className="rounded-xl border p-2.5"
                  style={{ background: T.card, borderColor: T.borderDim }}
                >
                  <div className="mb-2 flex items-center justify-between">
                    <span className="text-xs font-bold text-amber-300">
                      {lang === "zh" ? "已知邊長與角度" : "Known Sides & Angles"}
                    </span>
                    <div className="flex items-center gap-1.5">
                      <span className="text-[11px] font-semibold text-sky-300">k =</span>
                      <Input
                        type="text"
                        placeholder={lang === "zh" ? "留空" : "sym"}
                        value={parameterK}
                        onChange={(e) => setParameterK(e.target.value)}
                        className="tech-input h-6 w-16 px-1.5 text-center"
                      />
                    </div>
                  </div>

                  {/* Column headers */}
                  <div className="mb-1 grid grid-cols-[26px_1fr_1fr] gap-1.5 text-center text-xs font-semibold text-slate-400">
                    <span />
                    <span>{lang === "zh" ? "邊長" : "Side"}</span>
                    <span>{lang === "zh" ? "內角 (°)" : "Angle (°)"}</span>
                  </div>

                  <div className="space-y-1.5">
                    {points.map((_, i) => {
                      const sLbl = sideLabel(i);
                      const aLbl = angleLabel(i);
                      const measuredSide = isLiveMeasurement ? baseResult?.edgeLengths[i] : undefined;
                      const measuredAngle = isLiveMeasurement ? baseResult?.angles[i] : undefined;
                      const sExpr =
                        measuredSide !== undefined
                          ? formatCleanNumber(measuredSide, 3)
                          : (sideExpressions[i] ?? "");
                      const aExpr =
                        measuredAngle !== undefined
                          ? formatCleanNumber(measuredAngle, 2)
                          : (angleExpressions[i] ?? "");
                      const sSolved = activeSolvedSides[i];
                      const aSolved = activeSolvedAngles[i];
                      const sEval = !isLiveMeasurement && isNonTrivialExpression(sExpr) ? inputSides[i] : null;
                      const aEval = !isLiveMeasurement && isNonTrivialExpression(aExpr) ? inputAngles[i] : null;

                      return (
                        <div key={i} className="grid grid-cols-[26px_1fr_1fr] items-center gap-1.5">
                          <span
                            className="text-right font-mono text-xs font-bold"
                            style={{ color: getFaceColor(i + 2) }}
                          >
                            {aLbl}
                          </span>

                          {/* Side input */}
                          <div className="relative">
                            <Input
                              type="text"
                              placeholder={sLbl}
                              value={sExpr}
                              onChange={(e) => setSide(i, e.target.value)}
                              className="tech-input h-7 px-1.5 text-center"
                              style={{ color: sExpr !== "" ? T.cyan : T.textMuted }}
                            />
                            {sExpr === "" &&
                              (measuredSide !== undefined ||
                                (sSolved?.state === "solved" && sSolved.value !== null)) && (
                                <div
                                  className="pointer-events-none absolute inset-0 flex items-center justify-center rounded font-mono text-xs font-semibold"
                                  style={{
                                    color: T.green,
                                    background: "rgba(52,211,153,0.08)",
                                  }}
                                >
                                  {fmt(measuredSide ?? sSolved!.value!, 3)}
                                </div>
                              )}
                            {sEval !== null && (
                              <span className="pointer-events-none absolute right-1 top-0.5 rounded bg-slate-900/90 px-1 font-mono text-[10px] text-sky-300">
                                ≈{fmt(sEval, 2)}
                              </span>
                            )}
                          </div>

                          {/* Angle input */}
                          <div className="relative">
                            <Input
                              type="text"
                              placeholder={`∠${aLbl}`}
                              value={aExpr}
                              onChange={(e) => setAngle(i, e.target.value)}
                              className="tech-input h-7 px-1.5 text-center"
                              style={{ color: aExpr !== "" ? T.amber : T.textMuted }}
                            />
                            {aExpr === "" &&
                              (measuredAngle !== undefined ||
                                (aSolved?.state === "solved" && aSolved.value !== null)) && (
                                <div
                                  className="pointer-events-none absolute inset-0 flex items-center justify-center rounded font-mono text-xs font-semibold"
                                  style={{
                                    color: T.green,
                                    background: "rgba(52,211,153,0.08)",
                                  }}
                                >
                                  {fmt(measuredAngle ?? aSolved!.value!, 2)}°
                                </div>
                              )}
                            {aEval !== null && (
                              <span className="pointer-events-none absolute right-1 top-0.5 rounded bg-slate-900/90 px-1 font-mono text-[10px] text-amber-300">
                                ≈{fmt(aEval, 1)}°
                              </span>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>

                  {/* Math expression support hint */}
                  <p className="mt-2 text-[11px] leading-snug text-slate-400">
                    {lang === "zh"
                      ? "支援算式：sqrt(3)、√2、3/2、sin(30)、cos(60)、pi、3k"
                      : "Expressions: sqrt(3), √2, 3/2, sin(30), cos(60), pi, 3k"}
                  </p>

                  {/* SSA Dual-Branch Switcher (when ambiguous!) */}
                  {hasMultipleBranches && solverResult?.branches && !isLiveMeasurement && (
                    <div
                      className="mt-2 rounded-lg border p-2"
                      style={{
                        background: "rgba(251,113,133,0.09)",
                        borderColor: T.rose + "66",
                      }}
                    >
                      <div className="mb-1.5 flex items-center gap-1.5 text-xs font-bold text-rose-300">
                        <GitBranch size={13} />
                        {lang === "zh" ? "SSA 兩解（點選切換）" : "SSA Ambiguous (2 Solutions)"}
                      </div>
                      <div className="grid grid-cols-2 gap-1.5">
                        {solverResult.branches.map((br, idx) => {
                          const isSel = safeBranchIdx === idx;
                          return (
                            <button
                              key={idx}
                              type="button"
                              onClick={() => setSelectedBranchIdx(idx)}
                              className="rounded-md border px-2 py-1 text-center text-xs font-bold transition-all"
                              style={{
                                background: isSel
                                  ? idx === 0
                                    ? T.cyan
                                    : T.rose
                                  : T.input,
                                borderColor: isSel
                                  ? idx === 0
                                    ? T.cyan
                                    : T.rose
                                  : T.borderMid,
                                color: isSel ? "#041225" : T.textMid,
                              }}
                            >
                              <div>
                                {idx === 0
                                  ? lang === "zh" ? "解 1・銳角" : "Branch 1 · Acute"
                                  : lang === "zh" ? "解 2・鈍角" : "Branch 2 · Obtuse"}
                              </div>
                              <div className="font-mono text-[11px]">
                                ∠{br.branchAngleLabel}={fmt(br.branchAngleValue, 1)}°
                              </div>
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  )}

                  {/* Solver Status Banner */}
                  {unresolvedK ? (
                    <div
                      className="mt-2 flex items-start gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs"
                      style={{
                        background: "rgba(251,191,36,0.1)",
                        borderColor: T.amber + "55",
                        color: T.amber,
                      }}
                    >
                      <AlertCircle size={14} className="mt-0.5 shrink-0" />
                      <span>
                        {lang === "zh"
                          ? "已保留參數 k 的代數表示；輸入 k 值即可計算數值。"
                          : "Symbolic k retained; enter a value for k to solve numerically."}
                      </span>
                    </div>
                  ) : isLiveMeasurement && baseResult ? (
                    <div
                      className="mt-2 flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-semibold"
                      style={{
                        background: "rgba(56,189,248,0.1)",
                        borderColor: T.cyan + "55",
                        color: T.cyan,
                      }}
                    >
                      <CheckCircle2 size={14} className="shrink-0" />
                      <span>{lang === "zh" ? "拖曳座標即時量測中" : "Live coordinate measurement"}</span>
                    </div>
                  ) : (
                    solverResult && (
                      <div
                        className="mt-2 flex items-start gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs"
                        style={{
                          background: solverResult.success
                            ? "rgba(52,211,153,0.1)"
                            : "rgba(251,113,133,0.1)",
                          borderColor: solverResult.success ? T.green + "55" : T.rose + "55",
                          color: solverResult.success ? T.green : T.rose,
                        }}
                      >
                        {solverResult.success ? (
                          <CheckCircle2 size={14} className="mt-0.5 shrink-0" />
                        ) : (
                          <AlertCircle size={14} className="mt-0.5 shrink-0" />
                        )}
                        <span>
                          {solverResult.success
                            ? hasMultipleBranches
                              ? lang === "zh"
                                ? "已求得 SSA 兩組完整解"
                                : "Both SSA branches solved"
                              : lang === "zh"
                                ? "已完全求解"
                                : "Fully solved"
                            : (solverResult.error ??
                              (lang === "zh" ? "請補充更多邊長或角度" : "Enter more sides or angles"))}
                        </span>
                      </div>
                    )
                  )}
                </section>

                {/* Step 2: 3D Solid Settings & Dihedral Quick Picker */}
                {step === 2 && (
                  <section
                    className="rounded-xl border p-2.5"
                    style={{
                      background: "rgba(251,191,36,0.06)",
                      borderColor: T.amber + "44",
                    }}
                  >
                    <div className="mb-2 text-xs font-bold text-amber-300">
                      {t.sectionSolidType}
                    </div>
                    <div className="mb-2 grid grid-cols-2 gap-2">
                      <div>
                        <div className="mb-1 text-xs text-slate-300">{t.labelType}</div>
                        <Select value={solidType} onValueChange={(v) => setSolidType(v as SolidType)}>
                          <SelectTrigger className="tech-input h-8 text-xs" style={{ color: T.amber }}>
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent>
                            <SelectItem value="prism">{t.optPrism}</SelectItem>
                            <SelectItem value="pyramid">{t.optPyramid}</SelectItem>
                          </SelectContent>
                        </Select>
                      </div>
                      <div>
                        <div className="mb-1 text-xs text-slate-300">{t.labelHeight}</div>
                        <Input
                          type="text"
                          value={heightExpr}
                          placeholder={lang === "zh" ? "如 5 或 2√3" : "e.g. 5, 2√3"}
                          onChange={(e) => handleHeightChange(e.target.value)}
                          className="tech-input h-8 text-center"
                          style={{ color: T.amber }}
                        />
                      </div>
                    </div>

                    {solidType === "pyramid" && (
                      <div className="mb-2 flex items-center justify-between gap-2">
                        <span className="text-xs text-slate-300">{t.labelApexLabel}</span>
                        <Input
                          value={apexLabel}
                          onChange={(e) => setApexLabel(e.target.value)}
                          className="tech-input h-7 w-20 text-center"
                          style={{ color: T.amber }}
                          maxLength={4}
                        />
                      </div>
                    )}

                    {/* Collapsible Vertex 3D Positions */}
                    <button
                      type="button"
                      onClick={() => setShowVertexXYZ((v) => !v)}
                      className="flex w-full items-center gap-1 text-xs font-semibold text-slate-300 hover:text-white"
                    >
                      {showVertexXYZ ? <ChevronUp size={13} /> : <ChevronDown size={13} />}
                      {lang === "zh" ? "頂點 3D 座標微調" : "Vertex 3D Coordinates"}
                    </button>
                    {showVertexXYZ && (
                      <div className="mt-2 space-y-1.5">
                        {displayPoints.map((p, idx) => {
                          const ov = vertex3D[p.label] ?? { x: p.x, y: p.y, z: p.z ?? 0 };
                          return (
                            <div
                              key={p.label}
                              className="rounded-lg border p-1.5"
                              style={{ background: T.card, borderColor: T.borderDim }}
                            >
                              <div className="mb-1 flex items-center justify-between text-xs font-bold">
                                <span style={{ color: getFaceColor(idx + 2) }}>{p.label}</span>
                                <button
                                  type="button"
                                  onClick={() =>
                                    setVertex3D((prev) => {
                                      const next = { ...prev };
                                      delete next[p.label];
                                      return next;
                                    })
                                  }
                                  className="text-slate-400 hover:text-rose-400"
                                >
                                  ✕
                                </button>
                              </div>
                              <div className="grid grid-cols-3 gap-1">
                                {(["x", "y", "z"] as const).map((axis) => (
                                  <Input
                                    key={axis}
                                    type="number"
                                    value={ov[axis]}
                                    onChange={(e) => {
                                      const val = parseFloat(e.target.value) || 0;
                                      setVertex3D((prev) => ({
                                        ...prev,
                                        [p.label]: { ...ov, [axis]: val },
                                      }));
                                    }}
                                    className="tech-input h-6 px-1 text-center"
                                    step={0.5}
                                  />
                                ))}
                              </div>
                            </div>
                          );
                        })}
                        <button
                          type="button"
                          onClick={() => {
                            setVertex3D({});
                            setApexOverride(null);
                          }}
                          className="w-full rounded-md border py-1 text-xs font-semibold text-rose-300 hover:bg-rose-950/30"
                          style={{ borderColor: T.rose + "55" }}
                        >
                          {lang === "zh" ? "重置所有 3D 偏移" : "Reset All 3D Overrides"}
                        </button>
                      </div>
                    )}
                  </section>
                )}

                {step === 2 && solidResult && faces.length > 1 && (
                  <section
                    className="rounded-xl border p-2.5"
                    style={{
                      background: "rgba(56,189,248,0.06)",
                      borderColor: T.cyan + "33",
                    }}
                  >
                    <div className="mb-1.5 flex items-center justify-between">
                      <span className="text-xs font-bold text-sky-300">{t.sectionDihedral}</span>
                      <span className="flex items-center gap-1 text-[11px] text-emerald-300">
                        <MousePointerClick size={12} />
                        {clickSelectStep === 0 ? t.viewerClickFaceHint : t.viewerClickFace2Hint}
                      </span>
                    </div>

                    <div className="mb-2 grid grid-cols-2 gap-1.5">
                      {[
                        { label: t.labelPlaneA, idx: faceAIdx, setIdx: setFaceAIdx },
                        { label: t.labelPlaneB, idx: faceBIdx, setIdx: setFaceBIdx },
                      ].map(({ label, idx, setIdx }) => (
                        <div key={label}>
                          <div className="mb-1 text-[11px] text-slate-400">{label}</div>
                          <Select value={String(idx)} onValueChange={(v) => setIdx(Number(v))}>
                            <SelectTrigger
                              className="tech-input h-7 text-xs font-bold"
                              style={{ borderColor: getFaceColor(idx), color: getFaceColor(idx) }}
                            >
                              <SelectValue />
                            </SelectTrigger>
                            <SelectContent>
                              {faces.map((f, i) => (
                                <SelectItem key={i} value={String(i)}>
                                  <span style={{ color: getFaceColor(i) }}>{f.name}</span>
                                </SelectItem>
                              ))}
                            </SelectContent>
                          </Select>
                        </div>
                      ))}
                    </div>

                    {faceAIdx !== faceBIdx ? (
                      <div
                        className="rounded-lg border px-3 py-2 text-center"
                        style={{ background: T.card, borderColor: T.borderMid }}
                      >
                        <div className="text-xs font-semibold text-slate-300">
                          <span style={{ color: getFaceColor(faceAIdx) }}>{faces[faceAIdx]?.name}</span>
                          {" ∩ "}
                          <span style={{ color: getFaceColor(faceBIdx) }}>{faces[faceBIdx]?.name}</span>
                        </div>
                        <div
                          className="mt-0.5 font-mono text-2xl font-black"
                          style={{ color: T.amber }}
                        >
                          {fmt(dihedralDeg, 2)}°
                        </div>
                        <div className="font-mono text-xs text-slate-400">
                          ≈ {fmt(dihedralRad, 4)} rad
                        </div>
                      </div>
                    ) : (
                      <p className="text-center text-xs text-slate-400">{t.dihedralHint}</p>
                    )}
                  </section>
                )}

                {/* Bottom Step CTA */}
                <div className="mt-auto pt-1">
                  {step === 1 ? (
                    <button
                      type="button"
                      onClick={() => setStep(2)}
                      disabled={displayPoints.length < 3}
                      className="btn-cyan flex w-full items-center justify-center gap-2 rounded-lg py-2 text-xs font-bold disabled:opacity-40"
                    >
                      {t.btnToStep2} <ArrowRight size={14} />
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setStep(1)}
                      className="flex w-full items-center justify-center gap-2 rounded-lg border py-2 text-xs font-bold transition-colors hover:bg-sky-950/50"
                      style={{ borderColor: T.cyan, color: T.cyan }}
                    >
                      <ArrowLeft size={14} /> {t.btnBackStep1}
                    </button>
                  )}
                </div>
              </aside>
            )}

            {/* ── Center Stage: 2D Canvas or Full-Height 3D Viewer ── */}
            {(!isMobile || mobilePanel === "canvas") && (
              <main
                className="flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden"
                style={{ background: T.bg }}
              >
                {step === 1 ? (
                  <div className="relative min-h-[360px] flex-1 md:min-h-0">
                    <div className="absolute inset-0">
                      {displayPoints.length < 3 ? (
                        <div className="flex h-full items-center justify-center bg-white px-6 text-center text-slate-700">
                          <div>
                            <AlertCircle className="mx-auto mb-3 text-amber-600" size={32} />
                            <p className="text-sm font-bold">
                              {lang === "zh"
                                ? "條件尚未唯一決定數值模型"
                                : "The conditions do not yet determine a unique numerical model"}
                            </p>
                            <p className="mt-1.5 text-xs text-slate-500">
                              {lang === "zh"
                                ? "請補充邊長、角度或指定參數 k。"
                                : "Add side lengths, angles, or a numerical value for k."}
                            </p>
                          </div>
                        </div>
                      ) : (
                        <BaseCanvas2D
                          ref={canvas2DRef}
                          points={displayPoints}
                          ghostPoints={canvasGhostPoints}
                          ghostLabel={canvasGhostLabel}
                          onPointMove={movePoint}
                          showGrid={showGrid}
                          centers={centersResult}
                          centerVisibility={centerVis}
                        />
                      )}
                    </div>

                    {/* Top SSA Branch Overlay Pill on Canvas */}
                    {hasMultipleBranches && solverResult?.branches && !isLiveMeasurement && (
                      <div className="absolute left-3 top-3 flex flex-wrap items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 shadow-md">
                        <span className="flex items-center gap-1 text-xs font-bold text-rose-600">
                          <GitBranch size={13} />
                          {lang === "zh" ? "SSA 兩解：" : "SSA:"}
                        </span>
                        {solverResult.branches.map((br, idx) => (
                          <button
                            key={idx}
                            type="button"
                            onClick={() => setSelectedBranchIdx(idx)}
                            className="rounded-md px-2 py-0.5 text-xs font-bold transition-all"
                            style={{
                              background:
                                safeBranchIdx === idx
                                  ? idx === 0
                                    ? "#0284c7"
                                    : "#e11d48"
                                  : "#f1f5f9",
                              color: safeBranchIdx === idx ? "#ffffff" : "#334155",
                            }}
                          >
                            {idx === 0
                              ? lang === "zh"
                                ? `解 1 (銳角 ${fmt(br.branchAngleValue, 1)}°)`
                                : `Branch 1 (${fmt(br.branchAngleValue, 1)}°)`
                              : lang === "zh"
                                ? `解 2 (鈍角 ${fmt(br.branchAngleValue, 1)}°)`
                                : `Branch 2 (${fmt(br.branchAngleValue, 1)}°)`}
                          </button>
                        ))}
                      </div>
                    )}

                    {manualPointLayout && (
                      <div
                        className="absolute right-3 top-3 rounded-md border border-sky-500/40 px-2.5 py-1 text-xs font-semibold text-sky-300"
                        style={{ background: "rgba(15, 23, 42, 0.92)" }}
                      >
                        {lang === "zh" ? "自由拖曳模式" : "Manual drag mode"}
                      </div>
                    )}

                    {/* Bottom Canvas Overlay Controls */}
                    <div className="absolute bottom-2.5 left-3 flex items-center gap-2 rounded-md border border-slate-300 bg-white px-2.5 py-1 shadow-xs">
                      <label className="flex cursor-pointer items-center gap-1.5 text-xs font-semibold text-slate-700">
                        <input
                          type="checkbox"
                          checked={showGrid}
                          onChange={(e) => setShowGrid(e.target.checked)}
                          className="h-3.5 w-3.5 accent-sky-600"
                        />
                        {t.canvas2DGrid}
                      </label>
                    </div>
                    <div
                      className="pointer-events-none absolute bottom-2.5 right-3 rounded-md px-2.5 py-1 text-xs text-slate-200"
                      style={{ background: "rgba(15, 23, 42, 0.92)" }}
                    >
                      {t.canvas2DHint}
                    </div>
                  </div>
                ) : (
                  /* ── Step 2: 3D Viewer fills 100% height by default; bottom pane strictly conditional! ── */
                  <div className="flex min-h-0 flex-1 flex-col">
                    <div
                      className="relative min-h-[320px] md:min-h-0"
                      style={{
                        flex: showStep2BottomPane ? "1 1 58%" : "1 1 100%",
                        borderBottom: showStep2BottomPane ? `1px solid ${T.borderDim}` : "none",
                      }}
                    >
                      {solidResult ? (
                        <SolidViewer
                          ref={canvas3DRef}
                          points={displayPoints}
                          solidType={solidType}
                          height={solidResult.effectiveHeight}
                          apexLabel={apexLabel}
                          topLabels={topLabels}
                          fitToModel={isMobile || vectorView}
                          fitKey={solidFitKey}
                          faces={solidResult.faces}
                          highlightFaceIndices={selectedFaceIndices}
                          showGeometricHelpers={!vectorView || (showVectorGeometry && vectorAnalysis.ok)}
                          vectorAnalysis={solidVectorAnalysis}
                          vectorAngleChoice={vectorChoice}
                          showNormalVectors={vectorView && showNormalVectors && !isLinePlaneTab}
                          onFaceClick={solidOnFaceClick}
                          onVertexDrag={handleVertexDrag}
                          highlightEdge={lpHighlightEdge}
                          linePlaneAngle={lpAngleDeg}
                          linePlaneFace={solidLinePlaneFace}
                          apexPosition={apexOverride}
                        />
                      ) : (
                        <div className="flex h-full items-center justify-center px-6 text-center text-sm text-slate-300">
                          {height <= 0
                            ? lang === "zh"
                              ? "請在左方設定正數垂直高度 h 以建立 3D 立體。"
                              : "Set a positive perpendicular height h in the left panel to build the 3D solid."
                            : t.viewerNeedPoints}
                        </div>
                      )}

                      {/* Compact 3D camera controls */}
                      <div className="absolute right-2.5 top-2.5 flex flex-col gap-1">
                        <button
                          type="button"
                          onClick={() => canvas3DRef.current?.zoom(0.75)}
                          title={lang === "zh" ? "放大" : "Zoom In"}
                          className="flex h-8 w-8 items-center justify-center rounded-md border text-base font-bold text-sky-300 shadow-xs hover:bg-slate-800"
                          style={{ borderColor: T.borderMid, background: "rgba(15, 23, 42, 0.92)" }}
                        >
                          +
                        </button>
                        <button
                          type="button"
                          onClick={() => canvas3DRef.current?.zoom(1.33)}
                          title={lang === "zh" ? "縮小" : "Zoom Out"}
                          className="flex h-8 w-8 items-center justify-center rounded-md border text-base font-bold text-sky-300 shadow-xs hover:bg-slate-800"
                          style={{ borderColor: T.borderMid, background: "rgba(15, 23, 42, 0.92)" }}
                        >
                          −
                        </button>
                        <button
                          type="button"
                          onClick={() => canvas3DRef.current?.resetView()}
                          title={lang === "zh" ? "重設視角" : "Reset View"}
                          className="flex h-8 w-8 items-center justify-center rounded-md border text-sm font-bold text-amber-300 shadow-xs hover:bg-slate-800"
                          style={{ borderColor: T.borderMid, background: "rgba(15, 23, 42, 0.92)" }}
                        >
                          ↺
                        </button>
                      </div>

                      {/* Optional 2D detail toggle chip (only when a 2D detail tab is active) */}
                      {hasStep2BottomDetail && (
                        <button
                          type="button"
                          onClick={() => setBottomDetailOpen((v) => !v)}
                          className="absolute bottom-2.5 right-2.5 inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs font-semibold text-amber-300 shadow-sm hover:bg-slate-800"
                          style={{ borderColor: T.amber + "66", background: "rgba(15, 23, 42, 0.92)" }}
                        >
                          {showStep2BottomPane ? <PanelBottomClose size={14} /> : <PanelBottomOpen size={14} />}
                          {showStep2BottomPane
                            ? lang === "zh" ? "收起 2D 圖" : "Hide 2D Detail"
                            : lang === "zh" ? "展開 2D 圖" : "Show 2D Detail"}
                        </button>
                      )}

                      <div
                        className="pointer-events-none absolute bottom-2.5 left-3 rounded-md px-2.5 py-1 text-xs text-slate-200"
                        style={{ background: "rgba(15, 23, 42, 0.92)" }}
                      >
                        {lang === "zh"
                          ? "拖曳旋轉 · 點擊面選二面角 · Shift+拖頂點改高"
                          : "Drag to orbit · Click faces for dihedral · Shift-drag vertex for height"}
                      </div>
                    </div>

                    {/* Conditional Bottom Detail Pane */}
                    {showStep2BottomPane && deferredSolidResult && (
                      <div
                        className="min-h-0 overflow-auto"
                        style={{ flex: "0 0 42%", background: T.bg }}
                      >
                        {step2Tab === "unfold" && faceAIdx !== faceBIdx && deferredFaces[faceAIdx] && deferredFaces[faceBIdx] ? (
                          <div className="p-3">
                            <div className="mb-1.5 flex items-center justify-between">
                              <span className="text-xs font-bold text-amber-300">
                                {lang === "zh" ? "交角攤平圖" : "Dihedral Unfold"}
                              </span>
                              <button
                                type="button"
                                onClick={() => setBottomDetailOpen(false)}
                                className="rounded p-0.5 text-slate-400 hover:bg-slate-800 hover:text-white"
                              >
                                <X size={14} />
                              </button>
                            </div>
                            <DihedralUnfold2D
                              faceA={deferredFaces[faceAIdx]}
                              faceB={deferredFaces[faceBIdx]}
                              faceAIndex={faceAIdx}
                              faceBIndex={faceBIdx}
                              angleDeg={deferredDihedralDeg}
                            />
                          </div>
                        ) : step2Tab === "net" ? (
                          <div className="p-3">
                            <div className="mb-1.5 flex items-center justify-between">
                              <span className="text-xs font-bold text-emerald-300">
                                {t.sectionNet}
                              </span>
                              <button
                                type="button"
                                onClick={() => setBottomDetailOpen(false)}
                                className="rounded p-0.5 text-slate-400 hover:bg-slate-800 hover:text-white"
                              >
                                <X size={14} />
                              </button>
                            </div>
                            <SolidNet2D faces={deferredFaces} />
                          </div>
                        ) : step2Tab === "vectors" && vectorView ? (
                          <div className="h-full overflow-auto bg-white p-2">
                            <VectorAngleDiagram
                              analysis={deferredVectorAnalysis}
                              choice={vectorChoice}
                              lang={lang}
                            />
                          </div>
                        ) : null}
                      </div>
                    )}
                  </div>
                )}
              </main>
            )}

            {/* ── Right Sidebar: Color-Coded Formulas, Intuition Tips & 3D Tools ── */}
            {(!isMobile || mobilePanel === "results") && (
              <aside
                className="flex w-full shrink-0 flex-col overflow-hidden border-l md:w-[306px] lg:w-[332px] xl:w-[366px]"
                style={{ background: T.panel, borderColor: T.borderDim }}
              >
                {step === 1 ? (
                  <Tabs defaultValue="steps" className="flex min-h-0 flex-1 flex-col">
                    <TabsList
                      className="m-2.5 mb-0 grid shrink-0 grid-cols-4"
                      style={{ background: T.card, border: `1px solid ${T.borderDim}` }}
                    >
                      <TabsTrigger value="steps" className="text-xs">
                        {lang === "zh" ? "推導" : "Steps"}
                      </TabsTrigger>
                      <TabsTrigger value="results" className="text-xs">
                        {lang === "zh" ? "數值" : "Values"}
                      </TabsTrigger>
                      <TabsTrigger value="centers" className="text-xs">
                        {t.tab2DCenters}
                      </TabsTrigger>
                      <TabsTrigger value="area" className="text-xs">
                        {t.tab2DArea}
                      </TabsTrigger>
                    </TabsList>

                    {/* ── Step 1: Formula Steps Tab ── */}
                    <TabsContent value="steps" className="min-h-0 flex-1 overflow-y-auto p-3">
                      <IntuitionBanner text={intuitionTip} />

                      {isLiveMeasurement && baseResult ? (
                        <TechCard title={lang === "zh" ? "即時圖形量測" : "Live Measurements"} color={T.cyan}>
                          <p className="mb-2 text-xs leading-relaxed text-slate-300">
                            {lang === "zh"
                              ? "拖曳頂點後，所有邊長、內角及面積由座標即時計算。"
                              : "All edge lengths, angles, and area update live from vertex coordinates."}
                          </p>
                          <TechRow label={t.labelPerimeter} value={fmt(baseResult.perimeter)} state="solved" color={T.amber} lang={lang} />
                          <TechRow label={t.labelArea} value={fmt(baseResult.area)} state="solved" color={T.amber} lang={lang} />
                          <TechRow
                            label={t.labelAngleSum}
                            value={`${fmt(baseResult.angles.reduce((s, v) => s + v, 0), 2)}°`}
                            state="solved"
                            color={T.amber}
                            lang={lang}
                          />
                        </TechCard>
                      ) : deferredActiveSteps.length === 0 ? (
                        <div className="flex h-32 flex-col items-center justify-center gap-2 text-center text-xs text-slate-400">
                          <span className="text-2xl opacity-40">∑</span>
                          <span>
                            {lang === "zh"
                              ? "輸入已知邊長或角度，逐步顯示正弦／餘弦定理推導"
                              : "Enter known sides or angles to view step-by-step KaTeX derivations"}
                          </span>
                        </div>
                      ) : (
                        <div className="space-y-2">
                          <div className="flex items-center justify-between">
                            <span className="text-xs font-semibold text-slate-400">
                              {lang === "zh"
                                ? `共 ${deferredActiveSteps.length} 步推導`
                                : `${deferredActiveSteps.length} derivation steps`}
                            </span>
                            <button
                              type="button"
                              onClick={() => {
                                const allOpen = deferredActiveSteps.every((_, idx) => expandedSteps[idx]);
                                const next: Record<number, boolean> = {};
                                deferredActiveSteps.forEach((_, idx) => {
                                  next[idx] = !allOpen;
                                });
                                setExpandedSteps(next);
                              }}
                              className="text-xs font-semibold text-sky-400 hover:underline"
                            >
                              {deferredActiveSteps.every((_, idx) => expandedSteps[idx])
                                ? lang === "zh" ? "全部收起" : "Collapse all"
                                : lang === "zh" ? "全部展開" : "Expand all"}
                            </button>
                          </div>

                          {deferredActiveSteps.map((st, si) => {
                            const isOpen = !!expandedSteps[si];
                            const lawColor =
                              st.law === "cosine"
                                ? T.cyan
                                : st.law === "sine"
                                  ? T.amber
                                  : st.law === "heron"
                                    ? T.violet
                                    : T.green;
                            const stepTitle = lang === "zh" ? st.titleZh : st.titleEn;
                            const stepLatex = lang === "zh" ? st.latexZh : st.latex;

                            return (
                              <div
                                key={si}
                                className="overflow-hidden rounded-xl border"
                                style={{
                                  background: T.card,
                                  borderColor: isOpen ? lawColor + "66" : T.borderDim,
                                }}
                              >
                                <button
                                  type="button"
                                  className="flex w-full items-center justify-between px-3 py-2 text-left transition-colors hover:bg-slate-800/40"
                                  onClick={() =>
                                    setExpandedSteps((prev) => ({ ...prev, [si]: !prev[si] }))
                                  }
                                >
                                  <div className="flex min-w-0 items-center gap-2.5">
                                    <span
                                      className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-xs font-bold text-slate-950"
                                      style={{ background: lawColor }}
                                    >
                                      {si + 1}
                                    </span>
                                    <div className="min-w-0">
                                      <div className="truncate text-xs font-bold" style={{ color: lawColor }}>
                                        {stepTitle}
                                      </div>
                                      <div className="font-mono text-xs text-slate-200">{st.result}</div>
                                    </div>
                                  </div>
                                  {isOpen ? (
                                    <ChevronUp size={15} className="shrink-0 text-slate-400" />
                                  ) : (
                                    <ChevronDown size={15} className="shrink-0 text-slate-400" />
                                  )}
                                </button>

                                {isOpen && (
                                  <div
                                    className="overflow-x-auto border-t px-3 py-2.5 text-xs"
                                    style={{
                                      borderColor: T.borderDim,
                                      background: "rgba(6,10,20,0.45)",
                                    }}
                                  >
                                    <KaTeXRenderer latex={stepLatex} block />
                                  </div>
                                )}
                              </div>
                            );
                          })}
                        </div>
                      )}
                    </TabsContent>

                    {/* ── Step 1: Values Tab ── */}
                    <TabsContent value="results" className="min-h-0 flex-1 space-y-2.5 overflow-y-auto p-3">
                      <TechCard title={lang === "zh" ? "邊長" : "Side Lengths"} color={T.cyan}>
                        {points.map((_, i) => {
                          const lbl = sideLabel(i);
                          const sv = activeSolvedSides[i];
                          const expression = sideExpressions[i] ?? "";
                          const symbolic =
                            !isLiveMeasurement && unresolvedK && hasSymbolicK(expression)
                              ? expression
                              : null;
                          const value = isLiveMeasurement ? baseResult?.edgeLengths[i] : sv?.value;
                          return (
                            <TechRow
                              key={i}
                              label={lbl}
                              color={getFaceColor(i + 2)}
                              value={
                                symbolic ??
                                (value !== null && value !== undefined ? fmt(value) : "—")
                              }
                              state={
                                symbolic
                                  ? "given"
                                  : isLiveMeasurement
                                    ? "solved"
                                    : (sv?.state ?? "unknown")
                              }
                              lang={lang}
                            />
                          );
                        })}
                        {baseResult && (
                          <>
                            <div className="my-1.5 border-t" style={{ borderColor: T.borderDim }} />
                            <TechRow
                              label={t.labelPerimeter}
                              color={T.amber}
                              value={
                                unresolvedK ? (symbolicPerimeter ?? "—") : fmt(baseResult.perimeter)
                              }
                              state={unresolvedK ? "given" : "solved"}
                              highlight
                              lang={lang}
                            />
                          </>
                        )}
                      </TechCard>

                      <TechCard title={lang === "zh" ? "內角" : "Interior Angles"} color={T.amber}>
                        {points.map((p, i) => {
                          const av = activeSolvedAngles[i];
                          const expression = angleExpressions[i] ?? "";
                          const symbolic =
                            !isLiveMeasurement && unresolvedK && hasSymbolicK(expression)
                              ? expression
                              : null;
                          const value = isLiveMeasurement ? baseResult?.angles[i] : av?.value;
                          return (
                            <TechRow
                              key={i}
                              label={`∠${p.label}`}
                              color={getFaceColor(i + 2)}
                              value={
                                symbolic ??
                                (value !== null && value !== undefined ? `${fmt(value, 2)}°` : "—")
                              }
                              state={
                                symbolic
                                  ? "given"
                                  : isLiveMeasurement
                                    ? "solved"
                                    : (av?.state ?? "unknown")
                              }
                              lang={lang}
                            />
                          );
                        })}
                      </TechCard>
                    </TabsContent>

                    {/* ── Step 1: Centers Tab (honest for n > 3!) ── */}
                    <TabsContent value="centers" className="min-h-0 flex-1 overflow-y-auto p-3">
                      <p className="mb-2 text-xs text-slate-400">
                        {unresolvedK
                          ? lang === "zh"
                            ? "參數 k 未指定，四心座標待定。"
                            : "Parameter k is unresolved."
                          : points.length === 3
                            ? t.centerNoteTriangle
                            : t.centerNote}
                      </p>

                      {/* Circle & Euler toggles */}
                      <div className="mb-2.5 grid grid-cols-3 gap-1.5">
                        {(["circumcircle", "incircle", "eulerLine"] as const).map((key) => {
                          const color =
                            key === "circumcircle"
                              ? CENTER_COLORS.circumcenter
                              : key === "incircle"
                                ? CENTER_COLORS.incenter
                                : "#14b8a6";
                          const active = centerVis[key];
                          const enabled =
                            key === "circumcircle"
                              ? !!centersResult?.circumcenterExists
                              : key === "incircle"
                                ? !!centersResult?.incenterExists
                                : points.length === 3 && !!centersResult?.eulerLine;
                          const lbl =
                            key === "circumcircle"
                              ? t.showCircumcircle
                              : key === "incircle"
                                ? t.showIncircle
                                : t.showEulerLine;
                          return (
                            <button
                              key={key}
                              type="button"
                              disabled={!enabled}
                              onClick={() => enabled && toggleCenter(key)}
                              className="rounded-lg border py-1.5 text-xs font-semibold transition-all disabled:cursor-not-allowed disabled:opacity-35"
                              style={{
                                background: active && enabled ? color + "20" : T.card,
                                borderColor: active && enabled ? color : T.borderMid,
                                color: active && enabled ? color : T.textMid,
                              }}
                            >
                              {key === "eulerLine" ? "—" : "○"} {lbl}
                            </button>
                          );
                        })}
                      </div>

                      {/* Center Cards */}
                      {centersResult &&
                        CENTER_KEYS.map((key) => {
                          const pt = centersResult[key];
                          const exists =
                            key === "centroid"
                              ? centersResult.centroidExists
                              : key === "circumcenter"
                                ? centersResult.circumcenterExists
                                : key === "incenter"
                                  ? centersResult.incenterExists
                                  : centersResult.orthocenterExists;
                          const color = CENTER_COLORS[key];
                          const active = centerVis[key] && exists;
                          const names: Record<CenterKey, string> = {
                            centroid: t.centerCentroid,
                            circumcenter: t.centerCircumcenter,
                            incenter: t.centerIncenter,
                            orthocenter: t.centerOrthocenter,
                          };
                          const descs: Record<CenterKey, string> = {
                            centroid: t.centerCentroidDesc,
                            circumcenter: t.centerCircumcenterDesc,
                            incenter: t.centerIncenterDesc,
                            orthocenter: t.centerOrthocenterDesc,
                          };
                          const noteText =
                            key === "circumcenter"
                              ? lang === "zh"
                                ? centersResult.circumcenterNote
                                : centersResult.circumcenterNoteEn
                              : key === "incenter"
                                ? lang === "zh"
                                  ? centersResult.incenterNote
                                  : centersResult.incenterNoteEn
                                : key === "orthocenter"
                                  ? lang === "zh"
                                    ? centersResult.orthocenterNote
                                    : centersResult.orthocenterNoteEn
                                  : undefined;
                          const extra =
                            key === "circumcenter" && centersResult.circumradius !== null
                              ? `R = ${fmt(centersResult.circumradius, 3)}`
                              : key === "incenter" && centersResult.inradius !== null
                                ? `r = ${fmt(centersResult.inradius, 3)}`
                                : null;

                          return (
                            <div
                              key={key}
                              onClick={() => exists && toggleCenter(key)}
                              className={`mb-2 rounded-xl border p-2.5 transition-all ${exists ? "cursor-pointer" : "opacity-60"}`}
                              style={{
                                background: active ? color + "14" : T.card,
                                borderColor: active ? color : T.borderDim,
                              }}
                            >
                              <div className="flex items-center justify-between">
                                <div className="flex items-center gap-2">
                                  <span
                                    className="inline-flex h-5 w-5 items-center justify-center rounded-full text-xs font-bold"
                                    style={{
                                      background: active ? color : T.borderMid,
                                      color: active ? "#041225" : T.textMid,
                                    }}
                                  >
                                    {CENTER_SYMBOL[key]}
                                  </span>
                                  <span
                                    className="text-xs font-bold"
                                    style={{ color: active ? color : T.textHi }}
                                  >
                                    {names[key]}
                                  </span>
                                </div>
                                {!exists ? (
                                  <span className="rounded bg-slate-800 px-1.5 py-0.5 text-[11px] font-semibold text-slate-400">
                                    {lang === "zh" ? "不適用" : "N/A"}
                                  </span>
                                ) : (
                                  <span className="font-mono text-xs" style={{ color: active ? color : T.textMid }}>
                                    ({fmt(pt!.x, 2)}, {fmt(pt!.y, 2)})
                                  </span>
                                )}
                              </div>
                              <p className="mt-1 text-xs text-slate-400">
                                {noteText ?? descs[key]}
                              </p>
                              {extra && (
                                <div className="mt-1 font-mono text-xs font-semibold" style={{ color }}>
                                  {extra}
                                </div>
                              )}
                            </div>
                          );
                        })}

                      {points.length === 3 && centersResult?.eulerLine && (
                        <div
                          className="mt-2 rounded-xl border p-2.5"
                          style={{
                            background: centerVis.eulerLine ? "rgba(20,184,166,0.12)" : T.card,
                            borderColor: centerVis.eulerLine ? "#14b8a6" : T.borderDim,
                          }}
                        >
                          <div className="mb-1 flex items-center justify-between">
                            <span className="text-xs font-bold text-teal-300">{t.eulerLineTitle}</span>
                            <button
                              type="button"
                              onClick={() => toggleCenter("eulerLine")}
                              className="text-xs font-semibold text-teal-300 hover:underline"
                            >
                              {centerVis.eulerLine
                                ? lang === "zh" ? "隱藏" : "Hide"
                                : lang === "zh" ? "顯示" : "Show"}
                            </button>
                          </div>
                          {centersResult.eulerLine.isEquilateral ? (
                            <p className="text-xs text-slate-300">{t.eulerLineEquilateral}</p>
                          ) : (
                            <>
                              <p className="text-xs text-slate-300">{t.eulerLineDesc}</p>
                              <div className="mt-1.5 grid grid-cols-2 gap-1 font-mono text-xs">
                                <span className="text-teal-300">{t.eulerLineRatio}</span>
                                <span className="text-slate-300">OG = {fmt(centersResult.eulerLine.og ?? 0, 3)}</span>
                                <span className="text-slate-300">GH = {fmt(centersResult.eulerLine.gh ?? 0, 3)}</span>
                                <span className="text-amber-300">
                                  N = ({fmt(centersResult.eulerLine.ninePointCenter?.x ?? 0, 2)}, {fmt(centersResult.eulerLine.ninePointCenter?.y ?? 0, 2)})
                                </span>
                              </div>
                            </>
                          )}
                        </div>
                      )}
                    </TabsContent>

                    {/* ── Step 1: Area Tab (with Heron's Formula) ── */}
                    <TabsContent value="area" className="min-h-0 flex-1 space-y-2.5 overflow-y-auto p-3">
                      <TechCard title={t.tab2DArea} color={T.amber}>
                        {baseResult && !unresolvedK ? (
                          <div className="py-3 text-center">
                            <div
                              className="font-mono text-4xl font-black leading-none"
                              style={{ color: T.amber }}
                            >
                              {fmt(baseResult.area)}
                            </div>
                            <div className="mt-1.5 text-xs text-slate-300">{t.unitAreaSq}</div>
                            <div className="mt-1 text-xs text-slate-400">{t.formulaArea}</div>
                          </div>
                        ) : (
                          <p className="py-4 text-center text-xs text-slate-400">
                            {unresolvedK
                              ? lang === "zh"
                                ? "面積含參數 k，輸入 k 值後即可計算。"
                                : "Enter a value for k to compute area."
                              : lang === "zh"
                                ? "請先求解多邊形"
                                : "Solve polygon first"}
                          </p>
                        )}
                      </TechCard>

                      {heronStep && (
                        <TechCard
                          title={lang === "zh" ? heronStep.titleZh : heronStep.titleEn}
                          color={T.violet}
                        >
                          <div className="overflow-x-auto text-xs">
                            <KaTeXRenderer
                              latex={lang === "zh" ? heronStep.latexZh : heronStep.latex}
                              block
                            />
                          </div>
                        </TechCard>
                      )}
                    </TabsContent>
                  </Tabs>
                ) : step === 2 && solidResult ? (
                  <Tabs
                    value={step2Tab}
                    onValueChange={(v) => selectStep2Tab(v as typeof step2Tab)}
                    className="flex min-h-0 flex-1 flex-col"
                  >
                    <TabsList
                      className="m-2.5 mb-0 grid shrink-0 grid-cols-3"
                      style={{ background: T.card, border: `1px solid ${T.borderDim}` }}
                    >
                      <TabsTrigger value="volume" className="text-xs">{t.tabVolume}</TabsTrigger>
                      <TabsTrigger value="faces" className="text-xs">{t.tabFaces}</TabsTrigger>
                      <TabsTrigger value="matrix" className="text-xs">{t.tabDihedralMatrix}</TabsTrigger>
                    </TabsList>

                    <div className="mx-2.5 mt-1.5 grid shrink-0 grid-cols-4 gap-1">
                      {(["linePlane", "unfold", "net", "vectors"] as const).map((tab) => {
                        const active = step2Tab === tab;
                        return (
                          <button
                            key={tab}
                            type="button"
                            data-testid={tab === "vectors" ? "vector-mode-toggle" : undefined}
                            onClick={() => selectStep2Tab(tab)}
                            className="rounded-md border py-1 text-xs font-semibold transition-all"
                            style={{
                              background: active ? T.violet : T.card,
                              borderColor: active ? T.violet : T.borderMid,
                              color: active ? "#0b0520" : T.textMid,
                              fontWeight: active ? 700 : 600,
                            }}
                          >
                            {tab === "linePlane"
                              ? lang === "zh" ? "線面角" : "Line-Pl"
                              : tab === "unfold"
                                ? lang === "zh" ? "攤平圖" : "Unfold"
                                : tab === "vectors"
                                  ? lang === "zh" ? "向量法" : "Vectors"
                                  : lang === "zh" ? "展開圖" : "Net"}
                          </button>
                        );
                      })}
                    </div>

                    {/* ── Vectors Tab ── */}
                    {step2Tab === "vectors" && (
                      <div className="min-h-0 flex-1 overflow-y-auto p-3">
                        <VectorMethodPanel
                          lang={lang}
                          faces={deferredFaces}
                          faceAIdx={faceAIdx}
                          faceBIdx={faceBIdx}
                          onFaceAChange={setFaceAIdx}
                          onFaceBChange={setFaceBIdx}
                          analysis={deferredVectorAnalysis}
                          choice={vectorChoice}
                          onChoiceChange={setVectorChoice}
                          showNormals={showNormalVectors}
                          onShowNormalsChange={setShowNormalVectors}
                          showGeometry={showVectorGeometry}
                          onShowGeometryChange={setShowVectorGeometry}
                        />
                      </div>
                    )}

                    {/* ── Volume Tab ── */}
                    <TabsContent value="volume" className="min-h-0 flex-1 space-y-2.5 overflow-y-auto p-3">
                      <IntuitionBanner text={intuitionTip} />
                      <TechCard title={t.tabVolume} color={T.amber}>
                        <div className="py-3 text-center">
                          <div
                            className="font-mono text-4xl font-black leading-none"
                            style={{ color: T.amber }}
                          >
                            {fmt(solidResult.volume)}
                          </div>
                          <div className="mt-1.5 text-xs text-slate-300">{t.unitVolCube}</div>
                          <div className="mt-1 text-xs text-slate-400">
                            {solidType === "prism" ? t.formulaPrism : t.formulaPyramid}
                          </div>
                        </div>
                        <div className="my-2 border-t" style={{ borderColor: T.borderDim }} />
                        <TechRow label={t.labelBaseArea} value={fmt(baseResult?.area ?? 0)} state="solved" lang={lang} />
                        <TechRow label={t.labelHeightH} value={fmt(solidResult.effectiveHeight)} state="given" lang={lang} />
                        <div className="my-2 border-t" style={{ borderColor: T.borderDim }} />
                        <div className="mb-1 text-xs font-semibold text-slate-400">{t.labelLateralEdges}</div>
                        {solidResult.lateralEdgeLengths.map((len, i) => (
                          <TechRow
                            key={i}
                            label={solidResult.lateralEdgeLabels[i]}
                            value={fmt(len)}
                            state="solved"
                            lang={lang}
                          />
                        ))}
                      </TechCard>
                    </TabsContent>

                    {/* ── Faces Tab ── */}
                    <TabsContent value="faces" className="min-h-0 flex-1 overflow-y-auto p-3">
                      <TechCard title={t.tabFaces} color={T.cyan}>
                        <p className="mb-2 text-xs text-slate-400">
                          {lang === "zh" ? "點擊任意兩面即可量度二面角" : "Click any two faces to measure their dihedral angle"}
                        </p>
                        {solidResult.faces.map((face, i) => {
                          const isHL = faceAIdx === i || faceBIdx === i;
                          return (
                            <div
                              key={i}
                              onClick={() => handleFaceClick(i)}
                              className="mb-1.5 flex cursor-pointer items-center justify-between rounded-lg border px-2.5 py-2 transition-all"
                              style={{
                                background: isHL ? getFaceColor(i) + "22" : T.bg,
                                borderColor: isHL ? getFaceColor(i) : T.borderDim,
                              }}
                            >
                              <div className="flex items-center gap-2">
                                <span
                                  className="h-3 w-3 rounded-xs"
                                  style={{ background: getFaceColor(i) }}
                                />
                                <span className="font-mono text-xs font-bold" style={{ color: getFaceColor(i) }}>
                                  {face.name}
                                </span>
                                <span className="text-xs text-slate-400">
                                  (
                                  {face.type === "base"
                                    ? lang === "zh" ? "底面" : "base"
                                    : face.type === "top"
                                      ? lang === "zh" ? "頂面" : "top"
                                      : lang === "zh" ? "側面" : "side"}
                                  )
                                </span>
                              </div>
                              <span className="font-mono text-xs font-bold text-amber-300">
                                {fmt(solidResult.faceAreas[i], 2)}
                              </span>
                            </div>
                          );
                        })}
                      </TechCard>
                    </TabsContent>

                    {/* ── Dihedral Matrix Tab ── */}
                    <TabsContent value="matrix" className="min-h-0 flex-1 overflow-y-auto p-3">
                      <TechCard title={t.tabDihedralMatrix} color={T.violet}>
                        <p className="mb-2 text-xs text-slate-400">{t.dihedralMatrixHint}</p>
                        <div className="overflow-x-auto">
                          <table className="w-full border-collapse text-xs">
                            <thead>
                              <tr>
                                <th
                                  className="border-b px-1.5 py-1 text-left text-slate-400"
                                  style={{ borderColor: T.borderDim }}
                                >
                                  {t.colFace}
                                </th>
                                {solidResult.faces.map((f, i) => (
                                  <th
                                    key={i}
                                    className="min-w-[44px] border-b px-1.5 py-1 text-center font-mono"
                                    style={{ color: getFaceColor(i), borderColor: T.borderDim }}
                                  >
                                    {f.name}
                                  </th>
                                ))}
                              </tr>
                            </thead>
                            <tbody>
                              {solidResult.faces.map((rowFace, ri) => (
                                <tr key={ri}>
                                  <td
                                    className="px-1.5 py-1 font-mono font-bold"
                                    style={{ color: getFaceColor(ri) }}
                                  >
                                    {rowFace.name}
                                  </td>
                                  {solidResult.faces.map((_, ci) => {
                                    const val = solidResult.dihedralMatrix[ri][ci];
                                    const isSel =
                                      (ri === faceAIdx && ci === faceBIdx) ||
                                      (ri === faceBIdx && ci === faceAIdx);
                                    return (
                                      <td
                                        key={ci}
                                        onClick={() => {
                                          if (ri !== ci) {
                                            setFaceAIdx(ri);
                                            setFaceBIdx(ci);
                                          }
                                        }}
                                        className="rounded px-1.5 py-1 text-center font-mono"
                                        style={{
                                          cursor: ri !== ci ? "pointer" : "default",
                                          color: ri === ci ? T.textMuted : isSel ? "#041225" : T.textHi,
                                          background: isSel ? T.amber : "transparent",
                                          fontWeight: isSel ? 700 : 400,
                                        }}
                                      >
                                        {ri === ci ? "—" : `${fmt(val, 1)}°`}
                                      </td>
                                    );
                                  })}
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </div>
                      </TechCard>
                    </TabsContent>

                    {/* ── Line-Plane Angle + Guarded Three Perpendiculars Tab ── */}
                    {step2Tab === "linePlane" && (
                      <div className="min-h-0 flex-1 space-y-2.5 overflow-y-auto p-3">
                        <IntuitionBanner text={intuitionTip} />
                        <TechCard title={t.sectionLinePlane} color={T.violet}>
                          <div className="mb-2 grid grid-cols-2 gap-2">
                            <div>
                              <div className="mb-1 text-xs text-slate-300">
                                {lang === "zh" ? "稜線" : "Edge"}
                              </div>
                              <Select
                                value={String(lpEdgeIdx)}
                                onValueChange={(v) => setLpEdgeIdx(Number(v))}
                              >
                                <SelectTrigger className="tech-input h-8 text-xs" style={{ color: T.violet }}>
                                  <SelectValue />
                                </SelectTrigger>
                                <SelectContent>
                                  {solidEdges.map((e, i) => (
                                    <SelectItem key={i} value={String(i)}>
                                      <span className="font-mono">{e.label}</span>
                                    </SelectItem>
                                  ))}
                                </SelectContent>
                              </Select>
                            </div>
                            <div>
                              <div className="mb-1 text-xs text-slate-300">
                                {lang === "zh" ? "平面 α" : "Plane α"}
                              </div>
                              <Select
                                value={String(lpFaceIdx)}
                                onValueChange={(v) => setLpFaceIdx(Number(v))}
                              >
                                <SelectTrigger
                                  className="tech-input h-8 text-xs font-bold"
                                  style={{ color: getFaceColor(lpFaceIdx) }}
                                >
                                  <SelectValue />
                                </SelectTrigger>
                                <SelectContent>
                                  {faces.map((f, i) => (
                                    <SelectItem key={i} value={String(i)}>
                                      <span style={{ color: getFaceColor(i) }}>{f.name}</span>
                                    </SelectItem>
                                  ))}
                                </SelectContent>
                              </Select>
                            </div>
                          </div>

                          {deferredLpAngleDeg !== null && (() => {
                            const edge = solidEdges[lpEdgeIdx];
                            const face = deferredFaces[lpFaceIdx];
                            const ep1 = edge ? deferredVertex3DLookup[edge.v1] : null;
                            const ep2 = edge ? deferredVertex3DLookup[edge.v2] : null;
                            if (!edge || !face || !ep1 || !ep2) return null;
                            const d = { x: ep2.x - ep1.x, y: ep2.y - ep1.y, z: ep2.z - ep1.z };
                            const fn = face.normal;
                            const dLen = Math.hypot(d.x, d.y, d.z);
                            const nLen = Math.hypot(fn.x, fn.y, fn.z);
                            const dotVal = d.x * fn.x + d.y * fn.y + d.z * fn.z;
                            const sinVal = Math.abs(dotVal) / (dLen * nLen || 1);
                            const stepsLatex = [
                              `\\overrightarrow{${edge.v1}${edge.v2}} = (${fmt(d.x, 3)},\\; ${fmt(d.y, 3)},\\; ${fmt(d.z, 3)}),\\quad |\\vec{\\ell}| = ${fmt(dLen, 4)}`,
                              `\\hat{n}_{${face.name}} = (${fmt(fn.x, 3)},\\; ${fmt(fn.y, 3)},\\; ${fmt(fn.z, 3)})`,
                              `\\sin\\theta = \\dfrac{|\\vec{\\ell} \\cdot \\hat{n}|}{|\\vec{\\ell}||\\hat{n}|} = \\dfrac{${fmt(Math.abs(dotVal), 4)}}{${fmt(dLen, 4)}} = ${fmt(sinVal, 4)}`,
                              `\\theta = \\sin^{-1}(${fmt(sinVal, 4)}) = ${fmt(deferredLpAngleDeg, 2)}^\\circ`,
                            ];
                            return (
                              <div className="space-y-2.5">
                                <div
                                  className="rounded-lg border p-2.5 text-center"
                                  style={{ background: T.bg, borderColor: T.violet + "55" }}
                                >
                                  <div className="text-xs font-semibold text-slate-300">
                                    <span className="font-mono text-violet-300">{edge.label}</span>
                                    {" ∩ "}
                                    <span style={{ color: getFaceColor(lpFaceIdx) }}>{face.name}</span>
                                  </div>
                                  <div
                                    className="mt-0.5 font-mono text-3xl font-black"
                                    style={{ color: T.violet }}
                                  >
                                    {fmt(deferredLpAngleDeg, 2)}°
                                  </div>
                                  <div className="font-mono text-xs text-slate-400">
                                    ≈ {fmt((deferredLpAngleDeg * Math.PI) / 180, 4)} rad
                                  </div>
                                </div>

                                <div
                                  className="space-y-1.5 overflow-x-auto rounded-lg border p-2.5 text-xs"
                                  style={{ background: T.bg, borderColor: T.borderDim }}
                                >
                                  {stepsLatex.map((latex, idx) => (
                                    <KaTeXRenderer key={idx} latex={latex} block />
                                  ))}
                                </div>
                              </div>
                            );
                          })()}
                        </TechCard>

                        {/* Guarded Three Perpendiculars Theorem Card */}
                        <TechCard
                          title={lang === "zh" ? "三垂線定理檢驗" : "Three Perpendiculars Check"}
                          color={T.green}
                        >
                          {deferredThreePerpAnalysis ? (
                            deferredThreePerpAnalysis.applicable ? (
                              <div className="space-y-2">
                                <div
                                  className="rounded-lg border p-2 text-xs"
                                  style={{
                                    background: "rgba(52,211,153,0.08)",
                                    borderColor: T.green + "55",
                                  }}
                                >
                                  <div className="mb-1 flex items-center gap-1.5 font-bold text-emerald-300">
                                    <CheckCircle2 size={14} />
                                    {lang === "zh" ? deferredThreePerpAnalysis.reasonZh : deferredThreePerpAnalysis.reasonEn}
                                  </div>
                                  <div className="space-y-0.5 font-mono text-xs text-slate-200">
                                    <div>
                                      <span className="text-amber-300">P</span> = {deferredThreePerpAnalysis.labelP} (
                                      {fmt(deferredThreePerpAnalysis.ptP!.x, 2)}, {fmt(deferredThreePerpAnalysis.ptP!.y, 2)},{" "}
                                      {fmt(deferredThreePerpAnalysis.ptP!.z, 2)})
                                    </div>
                                    <div>
                                      <span className="text-sky-300">A</span> = {deferredThreePerpAnalysis.labelA} (
                                      {fmt(deferredThreePerpAnalysis.ptA!.x, 2)}, {fmt(deferredThreePerpAnalysis.ptA!.y, 2)},{" "}
                                      {fmt(deferredThreePerpAnalysis.ptA!.z, 2)})
                                    </div>
                                    <div>
                                      <span className="text-rose-300">O</span> = ({fmt(deferredThreePerpAnalysis.ptO!.x, 2)},{" "}
                                      {fmt(deferredThreePerpAnalysis.ptO!.y, 2)}, {fmt(deferredThreePerpAnalysis.ptO!.z, 2)}){" "}
                                      <span className="text-slate-400">
                                        ({lang === "zh" ? "垂足" : "foot"})
                                      </span>
                                    </div>
                                  </div>
                                </div>

                                <div
                                  className="space-y-1.5 overflow-x-auto rounded-lg border p-2.5 text-xs"
                                  style={{ background: T.bg, borderColor: T.borderDim }}
                                >
                                  {(lang === "zh"
                                    ? deferredThreePerpAnalysis.latexStepsZh
                                    : deferredThreePerpAnalysis.latexStepsEn
                                  ).map((latex, idx) => (
                                    <div
                                      key={idx}
                                      className="rounded px-1.5 py-0.5"
                                      style={{
                                        background: latex.startsWith("\\text{步驟") || latex.startsWith("\\text{Step")
                                          ? "rgba(52,211,153,0.1)"
                                          : "transparent",
                                      }}
                                    >
                                      <KaTeXRenderer
                                        latex={latex}
                                        block={!latex.startsWith("\\text{步驟") && !latex.startsWith("\\text{Step")}
                                      />
                                    </div>
                                  ))}
                                </div>
                              </div>
                            ) : (
                              <div
                                className="flex items-start gap-2 rounded-lg border p-2.5 text-xs leading-relaxed"
                                style={{
                                  background: "rgba(251,191,36,0.08)",
                                  borderColor: T.amber + "55",
                                  color: T.amber,
                                }}
                              >
                                <AlertCircle size={15} className="mt-0.5 shrink-0" />
                                <span>
                                  {lang === "zh" ? deferredThreePerpAnalysis.reasonZh : deferredThreePerpAnalysis.reasonEn}
                                </span>
                              </div>
                            )
                          ) : (
                            <p className="text-xs text-slate-400">
                              {lang === "zh" ? "請選擇稜線與平面" : "Select an edge and a plane"}
                            </p>
                          )}
                        </TechCard>
                      </div>
                    )}

                    {/* ── Dihedral Unfold + Inverse Height Tab ── */}
                    {step2Tab === "unfold" && (
                      <div className="min-h-0 flex-1 space-y-2.5 overflow-y-auto p-3">
                        <TechCard title={t.sectionUnfold} color={T.amber}>
                          <p className="mb-2 text-xs text-slate-400">
                            {lang === "zh"
                              ? "兩個選中面的交角攤平圖已在中央下方展開，亦可在此查閱完整推導。"
                              : "The 2D dihedral unfold is shown below the 3D view; full steps appear here."}
                          </p>
                          {faceAIdx !== faceBIdx && deferredFaces[faceAIdx] && deferredFaces[faceBIdx] ? (
                            <DihedralUnfold2D
                              faceA={deferredFaces[faceAIdx]}
                              faceB={deferredFaces[faceBIdx]}
                              faceAIndex={faceAIdx}
                              faceBIndex={faceBIdx}
                              angleDeg={deferredDihedralDeg}
                            />
                          ) : (
                            <p className="py-4 text-center text-xs text-slate-400">{t.dihedralHint}</p>
                          )}
                        </TechCard>

                        {/* Inverse Dihedral Panel */}
                        <TechCard
                          title={lang === "zh" ? "反向求解：已知二面角求高度" : "Inverse: Find Height from Dihedral"}
                          color={T.violet}
                        >
                          {faceAIdx === faceBIdx ? (
                            <p className="text-xs text-slate-400">{t.dihedralHint}</p>
                          ) : (
                            <div className="space-y-2">
                              <div className="flex items-center justify-between rounded-lg bg-slate-900/70 px-2.5 py-1.5 text-xs">
                                <span className="text-slate-300">
                                  {lang === "zh" ? "目前二面角" : "Current dihedral"}
                                </span>
                                <span className="font-mono font-bold text-amber-300">
                                  {fmt(dihedralDeg, 2)}°
                                </span>
                              </div>

                              <div className="flex gap-1.5">
                                <Input
                                  type="text"
                                  value={invTargetAngle}
                                  onChange={(e) => {
                                    setInvTargetAngle(e.target.value);
                                    setInvResult(null);
                                  }}
                                  onKeyDown={(e) => e.key === "Enter" && handleInverseSolve()}
                                  className="tech-input h-8 flex-1 text-center"
                                  placeholder={lang === "zh" ? "目標角度°" : "Target deg"}
                                />
                                <Button
                                  onClick={handleInverseSolve}
                                  disabled={invSolving}
                                  className="h-8 px-3 text-xs font-bold"
                                  style={{ background: T.violet, color: "#0b0520" }}
                                >
                                  {invSolving ? (
                                    <Loader2 size={14} className="animate-spin" />
                                  ) : lang === "zh" ? (
                                    "求解"
                                  ) : (
                                    "Solve"
                                  )}
                                </Button>
                              </div>

                              {invResult && (
                                <div className="space-y-1.5 text-xs">
                                  <div
                                    className="flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 font-semibold"
                                    style={{
                                      background: invResult.found
                                        ? "rgba(52,211,153,0.1)"
                                        : "rgba(251,113,133,0.1)",
                                      borderColor: invResult.found ? T.green + "55" : T.rose + "55",
                                      color: invResult.found ? T.green : T.rose,
                                    }}
                                  >
                                    {invResult.found ? (
                                      <CheckCircle2 size={14} />
                                    ) : (
                                      <AlertCircle size={14} />
                                    )}
                                    {invResult.found
                                      ? `${lang === "zh" ? "所需高度 h = " : "Required h = "}${fmt(invResult.height!, 4)}`
                                      : lang === "zh"
                                        ? `角度超出可達範圍 (${fmt(invResult.minAngle, 1)}° – ${fmt(invResult.maxAngle, 1)}°)`
                                        : `Out of range (${fmt(invResult.minAngle, 1)}° – ${fmt(invResult.maxAngle, 1)}°)`}
                                  </div>

                                  {invResult.found && invResult.iterations.length > 0 && (
                                    <div>
                                      <button
                                        type="button"
                                        onClick={() => setInvShowSteps(!invShowSteps)}
                                        className="flex items-center gap-1 text-xs text-slate-300 hover:text-white"
                                      >
                                        {invShowSteps ? <ChevronUp size={13} /> : <ChevronDown size={13} />}
                                        {lang === "zh"
                                          ? `二分法步驟 (${invResult.iterations.length})`
                                          : `Bisection steps (${invResult.iterations.length})`}
                                      </button>
                                      {invShowSteps && (
                                        <div className="mt-1 max-h-36 overflow-y-auto rounded-lg border border-slate-700 bg-slate-900/80 p-2 font-mono text-[11px]">
                                          {invResult.iterations.map((it, idx) => (
                                            <div key={idx} className="grid grid-cols-3 gap-1">
                                              <span className="text-slate-400">#{idx + 1}</span>
                                              <span className="text-sky-300">h={fmt(it.h, 4)}</span>
                                              <span className="text-amber-300">{fmt(it.angle, 2)}°</span>
                                            </div>
                                          ))}
                                        </div>
                                      )}
                                    </div>
                                  )}
                                </div>
                              )}
                            </div>
                          )}
                        </TechCard>
                      </div>
                    )}

                    {/* ── Solid Net Tab ── */}
                    {step2Tab === "net" && (
                      <div className="min-h-0 flex-1 overflow-y-auto p-3">
                        <TechCard title={t.sectionNet} color={T.green}>
                          <p className="mb-2 text-xs text-slate-400">{t.netHint}</p>
                          <SolidNet2D faces={deferredFaces} />
                        </TechCard>
                      </div>
                    )}
                  </Tabs>
                ) : (
                  <div className="flex h-full items-center justify-center p-4 text-center text-xs text-slate-400">
                    {t.viewerNeedPoints}
                  </div>
                )}
              </aside>
            )}
          </div>
        </>
      )}
    </div>
  );
}

// ── Reusable Studio Cards ────────────────────────────────────────────────────

function IntuitionBanner({ text }: { text: string }) {
  return (
    <div
      className="mb-2.5 flex items-start gap-2 rounded-xl border px-3 py-2 text-xs leading-relaxed"
      style={{
        background: "rgba(251,191,36,0.08)",
        borderColor: "rgba(251,191,36,0.32)",
        color: "#fde68a",
      }}
    >
      <Lightbulb size={15} className="mt-0.5 shrink-0 text-amber-400" />
      <span>{text}</span>
    </div>
  );
}

function TechCard({
  title,
  children,
  color = "#38bdf8",
}: {
  title: string;
  children: React.ReactNode;
  color?: string;
}) {
  return (
    <div
      className="rounded-xl border p-3"
      style={{ background: T.card, borderColor: T.borderDim }}
    >
      <div
        className="mb-2 border-b pb-1.5 text-xs font-bold tracking-wide"
        style={{ color, borderColor: T.borderDim }}
      >
        {title}
      </div>
      {children}
    </div>
  );
}

function TechRow({
  label,
  value,
  state = "unknown",
  color,
  highlight = false,
  lang = "zh",
}: {
  label: string;
  value: string;
  state?: "given" | "solved" | "unknown";
  color?: string;
  highlight?: boolean;
  lang?: "zh" | "en";
}) {
  const stateColor = state === "given" ? T.cyan : state === "solved" ? T.green : T.textMuted;
  const badgeText =
    state === "given"
      ? lang === "zh" ? "已知" : "given"
      : lang === "zh" ? "求得" : "solved";
  return (
    <div className="flex items-center justify-between py-1">
      <span className="text-xs font-semibold" style={{ color: color ?? T.textMid }}>
        {label}
      </span>
      <div className="flex items-center gap-1.5">
        <span
          className="font-mono text-xs"
          style={{
            color: highlight ? T.amber : state === "unknown" ? T.textMuted : T.textHi,
            fontWeight: highlight ? 700 : 500,
          }}
        >
          {value}
        </span>
        {state !== "unknown" && (
          <span
            className="rounded border px-1.5 py-0.5 text-[10px] font-semibold"
            style={{
              background: state === "given" ? "rgba(56,189,248,0.12)" : "rgba(52,211,153,0.12)",
              borderColor: stateColor + "55",
              color: stateColor,
            }}
          >
            {badgeText}
          </span>
        )}
      </div>
    </div>
  );
}
