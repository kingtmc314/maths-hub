/**
 * pdfReport.ts — PDF report generator for Plane & Solid Trigonometry Calculator
 *
 * Uses jsPDF to build a structured report with:
 *   - Cover / header with title and timestamp
 *   - Section 1: Base polygon data (vertices, sides, angles, area, perimeter)
 *   - Section 2: Calculation steps (law used + plain-text formula + result)
 *   - Section 3: 2D base diagram (canvas screenshot)
 *   - Section 4: Solid data (volume, face areas, lateral edges)
 *   - Section 5: Dihedral angles matrix
 *   - Section 6: 3D viewer screenshot (if available)
 *
 * Note: jsPDF does not render LaTeX natively; we convert LaTeX to readable
 * plain text for the PDF and include the rendered HTML screenshot for the
 * 2D diagram section.
 */

import { jsPDF } from "jspdf";
import type { SolverResult, SolverStep } from "./solver";
import type { BaseResult, SolidResult, NamedPoint } from "./geometry";

// ── Colour palette (dark tech, printed as light-friendly) ─────────────────────
const C = {
  bg: [10, 14, 26] as [number, number, number],
  panel: [15, 22, 41] as [number, number, number],
  card: [20, 29, 53] as [number, number, number],
  cyan: [0, 212, 255] as [number, number, number],
  amber: [255, 184, 0] as [number, number, number],
  green: [0, 255, 157] as [number, number, number],
  textHi: [232, 240, 255] as [number, number, number],
  textMid: [136, 153, 187] as [number, number, number],
  textDim: [61, 80, 112] as [number, number, number],
  white: [255, 255, 255] as [number, number, number],
};

/** Convert a LaTeX string to a readable plain-text approximation */
function latexToPlain(latex: string): string {
  return latex
    .replace(/\\textbf\{([^}]+)\}/g, "$1")
    .replace(/\\dfrac\{([^}]+)\}\{([^}]+)\}/g, "($1)/($2)")
    .replace(/\\frac\{([^}]+)\}\{([^}]+)\}/g, "($1)/($2)")
    .replace(/\\sqrt\{([^}]+)\}/g, "√($1)")
    .replace(/\\cos\^?\{?-1\}?/g, "cos⁻¹")
    .replace(/\\sin\^?\{?-1\}?/g, "sin⁻¹")
    .replace(/\\cos/g, "cos")
    .replace(/\\sin/g, "sin")
    .replace(/\\tan/g, "tan")
    .replace(/\\cdot/g, "×")
    .replace(/\\times/g, "×")
    .replace(/\\div/g, "÷")
    .replace(/\\pm/g, "±")
    .replace(/\\angle/g, "∠")
    .replace(/\\circ/g, "°")
    .replace(/\\pi/g, "π")
    .replace(/\\infty/g, "∞")
    .replace(/\^2/g, "²")
    .replace(/\^3/g, "³")
    .replace(/\^\{([^}]+)\}/g, "^($1)")
    .replace(/\\_\{([^}]+)\}/g, "_($1)")
    .replace(/\\\\/g, "\n")
    .replace(/\{|\}/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

function lawLabel(law: SolverStep["law"], lang: "zh" | "en"): string {
  const map: Record<SolverStep["law"], [string, string]> = {
    cosine: ["餘弦定理", "Cosine Rule"],
    sine: ["正弦定理", "Sine Rule"],
    heron: ["海倫公式", "Heron's Formula"],
    angle_sum: ["角度和", "Angle Sum"],
    polygon_angle_sum: ["多邊形角度和", "Polygon Angle Sum"],
    given: ["已知", "Given"],
  };
  return map[law][lang === "zh" ? 0 : 1];
}

export interface ReportData {
  lang: "zh" | "en";
  points: NamedPoint[];
  solidType: "prism" | "pyramid";
  height: number;
  apexLabel: string;
  solverResult: SolverResult | null;
  baseResult: BaseResult | null;
  solidResult: SolidResult | null;
  canvas2DRef: HTMLCanvasElement | null;
  canvas3DRef: HTMLCanvasElement | null;
}

export async function generatePDFReport(data: ReportData): Promise<void> {
  const {
    lang, points, solidType, height, apexLabel,
    solverResult, baseResult, solidResult,
    canvas2DRef, canvas3DRef,
  } = data;

  const doc = new jsPDF({ orientation: "portrait", unit: "mm", format: "a4" });
  const PW = 210; // page width mm
  const PH = 297; // page height mm
  const ML = 14;  // margin left
  const MR = 14;  // margin right
  const CW = PW - ML - MR; // content width
  let y = 0;

  // ── Helpers ────────────────────────────────────────────────────────────────
  const setFill = (rgb: [number, number, number]) => doc.setFillColor(rgb[0], rgb[1], rgb[2]);
  const setDraw = (rgb: [number, number, number]) => doc.setDrawColor(rgb[0], rgb[1], rgb[2]);
  const setTextColor = (rgb: [number, number, number]) => doc.setTextColor(rgb[0], rgb[1], rgb[2]);

  const checkPage = (needed: number) => {
    if (y + needed > PH - 14) {
      doc.addPage();
      y = 14;
      drawPageBg();
    }
  };

  const drawPageBg = () => {
    setFill(C.bg);
    doc.rect(0, 0, PW, PH, "F");
    // Subtle grid lines
    setDraw([20, 29, 53]);
    doc.setLineWidth(0.1);
    for (let gx = 0; gx < PW; gx += 10) {
      doc.line(gx, 0, gx, PH);
    }
    for (let gy = 0; gy < PH; gy += 10) {
      doc.line(0, gy, PW, gy);
    }
  };

  const sectionHeader = (title: string, color: [number, number, number] = C.cyan) => {
    checkPage(14);
    setFill(C.panel);
    doc.roundedRect(ML, y, CW, 9, 1.5, 1.5, "F");
    setFill(color);
    doc.roundedRect(ML, y, 3, 9, 0.5, 0.5, "F");
    setTextColor(color);
    doc.setFontSize(10);
    doc.setFont("helvetica", "bold");
    doc.text(title.toUpperCase(), ML + 6, y + 6);
    y += 13;
  };

  const dataRow = (label: string, value: string, badge?: string, badgeColor?: [number, number, number]) => {
    checkPage(8);
    setFill(C.card);
    doc.roundedRect(ML, y, CW, 7, 1, 1, "F");
    setTextColor(C.textMid);
    doc.setFontSize(8.5);
    doc.setFont("helvetica", "normal");
    doc.text(label, ML + 4, y + 4.8);
    setTextColor(C.amber);
    doc.setFont("courier", "bold");
    doc.text(value, ML + CW - 4, y + 4.8, { align: "right" });
    if (badge && badgeColor) {
      setFill(badgeColor);
      const bw = doc.getTextWidth(badge) + 4;
      doc.roundedRect(ML + CW - 4 - bw - doc.getTextWidth(value) - 6, y + 1.5, bw, 4, 0.8, 0.8, "F");
      setTextColor(C.bg);
      doc.setFontSize(6.5);
      doc.setFont("helvetica", "bold");
      doc.text(badge, ML + CW - 4 - doc.getTextWidth(value) - 8, y + 4.3, { align: "right" });
    }
    y += 8;
  };

  const stepBlock = (step: SolverStep, idx: number) => {
    const lawLbl = lawLabel(step.law, lang);
    const plain = latexToPlain(step.latex);
    const lines = doc.splitTextToSize(plain, CW - 12);
    const blockH = 8 + lines.length * 4.5 + 4;
    checkPage(blockH + 2);

    setFill(C.panel);
    doc.roundedRect(ML, y, CW, blockH, 1.5, 1.5, "F");

    // Step number badge
    const badgeColor: [number, number, number] =
      step.law === "cosine" ? C.cyan :
      step.law === "sine" ? C.amber :
      C.green;
    setFill(badgeColor);
    doc.circle(ML + 6, y + 5, 3.5, "F");
    setTextColor(C.bg);
    doc.setFontSize(7);
    doc.setFont("helvetica", "bold");
    doc.text(String(idx + 1), ML + 6, y + 6.2, { align: "center" });

    // Law label
    setTextColor(badgeColor);
    doc.setFontSize(8.5);
    doc.setFont("helvetica", "bold");
    doc.text(lawLbl, ML + 12, y + 5.5);

    // Result
    setTextColor(C.textMid);
    doc.setFontSize(7.5);
    doc.setFont("helvetica", "normal");
    doc.text(step.result, ML + CW - 4, y + 5.5, { align: "right" });

    // Formula lines
    setTextColor(C.textHi);
    doc.setFontSize(7.5);
    doc.setFont("courier", "normal");
    lines.forEach((line: string, li: number) => {
      doc.text(line, ML + 12, y + 10 + li * 4.5);
    });

    y += blockH + 2;
  };

  const addImage = (canvas: HTMLCanvasElement, label: string, maxH = 70) => {
    const imgData = canvas.toDataURL("image/png");
    const ratio = canvas.width / canvas.height;
    const imgW = Math.min(CW, ratio * maxH);
    const imgH = imgW / ratio;
    checkPage(imgH + 16);
    setFill(C.panel);
    doc.roundedRect(ML, y, CW, imgH + 6, 2, 2, "F");
    setTextColor(C.textDim);
    doc.setFontSize(7);
    doc.setFont("helvetica", "italic");
    doc.text(label, ML + 4, y + 4);
    const imgX = ML + (CW - imgW) / 2;
    doc.addImage(imgData, "PNG", imgX, y + 6, imgW, imgH);
    y += imgH + 10;
  };

  // ── Page 1: Cover ──────────────────────────────────────────────────────────
  doc.addPage(); // start fresh
  doc.deletePage(1); // remove blank first page
  doc.addPage();
  y = 0;
  drawPageBg();

  // Title bar
  setFill(C.panel);
  doc.rect(0, 0, PW, 36, "F");
  setFill(C.cyan);
  doc.rect(0, 0, 4, 36, "F");

  // Sigma logo
  setFill(C.card);
  doc.roundedRect(ML, 8, 20, 20, 3, 3, "F");
  setTextColor(C.cyan);
  doc.setFontSize(18);
  doc.setFont("helvetica", "bold");
  doc.text("Σ", ML + 10, 22, { align: "center" });

  // Title text
  setTextColor(C.textHi);
  doc.setFontSize(16);
  doc.setFont("helvetica", "bold");
  doc.text(
    lang === "zh" ? "平面及立體三角計算報告" : "Plane & Solid Trigonometry Calculation Report",
    ML + 26, 17
  );
  setTextColor(C.textMid);
  doc.setFontSize(9);
  doc.setFont("helvetica", "normal");
  doc.text("Plane & Solid Trigonometry Calculator", ML + 26, 24);

  // Timestamp
  const now = new Date();
  const ts = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}  ${String(now.getHours()).padStart(2, "0")}:${String(now.getMinutes()).padStart(2, "0")}`;
  setTextColor(C.textDim);
  doc.setFontSize(8);
  doc.text(ts, PW - MR, 30, { align: "right" });

  y = 44;

  // ── Section 1: Vertices ────────────────────────────────────────────────────
  sectionHeader(lang === "zh" ? "底面頂點" : "Base Vertices", C.cyan);
  points.forEach((p, i) => {
    dataRow(
      `${lang === "zh" ? "頂點" : "Vertex"} ${p.label}`,
      `(${p.x.toFixed(2)}, ${p.y.toFixed(2)})`
    );
  });
  y += 4;

  // ── Section 2: Sides & Angles ──────────────────────────────────────────────
  if (solverResult) {
    sectionHeader(lang === "zh" ? "邊長與角度" : "Sides & Angles", C.cyan);
    const n = points.length;
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n;
      const sv = solverResult.sides[i];
      const av = solverResult.angles[i];
      const sLbl = `${points[i].label}${points[j].label}`;
      const aLbl = `∠${points[i].label}`;
      if (sv.value !== null) {
        dataRow(sLbl, sv.value.toFixed(4),
          sv.state === "given" ? (lang === "zh" ? "已知" : "given") : (lang === "zh" ? "求解" : "solved"),
          sv.state === "given" ? C.cyan : C.green);
      }
      if (av.value !== null) {
        dataRow(aLbl, `${av.value.toFixed(2)}°`,
          av.state === "given" ? (lang === "zh" ? "已知" : "given") : (lang === "zh" ? "求解" : "solved"),
          av.state === "given" ? C.cyan : C.green);
      }
    }
    if (baseResult) {
      dataRow(lang === "zh" ? "周長" : "Perimeter", baseResult.perimeter.toFixed(4));
      dataRow(lang === "zh" ? "面積" : "Area", baseResult.area.toFixed(4));
    }
    y += 4;
  }

  // ── Section 3: Calculation Steps ──────────────────────────────────────────
  if (solverResult && solverResult.steps.length > 0) {
    sectionHeader(lang === "zh" ? "計算步驟" : "Calculation Steps", C.amber);
    solverResult.steps.forEach((step, si) => stepBlock(step, si));
    y += 4;
  }

  // ── Section 4: 2D Diagram ─────────────────────────────────────────────────
  if (canvas2DRef) {
    sectionHeader(lang === "zh" ? "底面 2D 圖形" : "Base 2D Diagram", C.green);
    addImage(canvas2DRef, lang === "zh" ? "底面多邊形（可拖曳頂點）" : "Base polygon (draggable vertices)", 75);
  }

  // ── Section 5: Solid Data ─────────────────────────────────────────────────
  if (solidResult) {
    sectionHeader(
      lang === "zh"
        ? `立體資料（${solidType === "prism" ? "柱體" : "錐體"}，高 = ${height}）`
        : `Solid Data (${solidType === "prism" ? "Prism" : "Pyramid"}, h = ${height})`,
      C.amber
    );
    dataRow(lang === "zh" ? "體積" : "Volume", solidResult.volume.toFixed(4));
    dataRow(lang === "zh" ? "底面積" : "Base Area", (baseResult?.area ?? 0).toFixed(4));
    dataRow(lang === "zh" ? "高度" : "Height", height.toFixed(4));
    y += 4;

    // Face areas
    sectionHeader(lang === "zh" ? "各面面積" : "Face Areas", C.cyan);
    solidResult.faces.forEach((face, fi) => {
      dataRow(face.name, solidResult.faceAreas[fi].toFixed(4));
    });
    y += 4;

    // Lateral edges
    if (solidResult.lateralEdgeLengths.length > 0) {
      sectionHeader(lang === "zh" ? "側稜長度" : "Lateral Edge Lengths", C.cyan);
      solidResult.lateralEdgeLengths.forEach((len, li) => {
        dataRow(solidResult.lateralEdgeLabels[li], len.toFixed(4));
      });
      y += 4;
    }

    // Dihedral matrix
    sectionHeader(lang === "zh" ? "平面交角矩陣" : "Dihedral Angle Matrix", [139, 92, 246] as [number, number, number]);
    const faces = solidResult.faces;
    const colW = Math.min(22, (CW - 24) / faces.length);
    const tableW = 24 + colW * faces.length;
    const tableX = ML + (CW - tableW) / 2;

    checkPage(8 + (faces.length + 1) * 7);

    // Header row
    setFill(C.panel);
    doc.rect(tableX, y, tableW, 7, "F");
    setTextColor(C.textDim);
    doc.setFontSize(7);
    doc.setFont("helvetica", "bold");
    doc.text("∩", tableX + 12, y + 4.8, { align: "center" });
    faces.forEach((f, ci) => {
      setTextColor(C.cyan);
      doc.text(f.name, tableX + 24 + ci * colW + colW / 2, y + 4.8, { align: "center" });
    });
    y += 7;

    // Data rows
    faces.forEach((rowFace, ri) => {
      checkPage(7);
      setFill(ri % 2 === 0 ? C.card : C.panel);
      doc.rect(tableX, y, tableW, 7, "F");
      setTextColor(C.cyan);
      doc.setFontSize(7);
      doc.setFont("helvetica", "bold");
      doc.text(rowFace.name, tableX + 12, y + 4.8, { align: "center" });
      faces.forEach((_, ci) => {
        const val = solidResult.dihedralMatrix[ri][ci];
        setTextColor(ri === ci ? C.textDim : C.amber);
        doc.setFont("courier", ri === ci ? "normal" : "bold");
        doc.text(ri === ci ? "—" : `${val.toFixed(1)}°`, tableX + 24 + ci * colW + colW / 2, y + 4.8, { align: "center" });
      });
      y += 7;
    });
    y += 6;
  }

  // ── Section 6: 3D Viewer ──────────────────────────────────────────────────
  if (canvas3DRef) {
    sectionHeader(lang === "zh" ? "3D 立體視圖" : "3D Solid View", C.green);
    addImage(canvas3DRef, lang === "zh" ? "3D 立體（拖曳旋轉）" : "3D solid (drag to rotate)", 80);
  }

  // ── Footer on each page ───────────────────────────────────────────────────
  const totalPages = doc.getNumberOfPages();
  for (let p = 1; p <= totalPages; p++) {
    doc.setPage(p);
    setFill(C.panel);
    doc.rect(0, PH - 10, PW, 10, "F");
    setTextColor(C.textDim);
    doc.setFontSize(7);
    doc.setFont("helvetica", "normal");
    doc.text("Plane & Solid Trigonometry Calculator — kingtmc314.github.io/solid-geometry-calculator", ML, PH - 4);
    doc.text(`${p} / ${totalPages}`, PW - MR, PH - 4, { align: "right" });
  }

  // ── Save ──────────────────────────────────────────────────────────────────
  const filename = `geometry-report-${Date.now()}.pdf`;
  doc.save(filename);
}

// Violet colour (not in C above)
declare module "./pdfReport" {}
