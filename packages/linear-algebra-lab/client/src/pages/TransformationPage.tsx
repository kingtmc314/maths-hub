// TransformationPage — 1-Page Textbook Studio for 2D/3D Geometric Linear Transformations
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useLanguage } from "@/contexts/LanguageContext";
import KatexRenderer from "@/components/KatexRenderer";
import MathCellInput from "@/components/MathCellInput";
import StepDisplay from "@/components/StepDisplay";
import Plot3DScene from "@/components/Plot3DScene";
import Plotly from "plotly.js-dist-min";
import { ratToLatex } from "@/lib/rational";
import {
  transformationApplyExact, transformationApplyNumeric, transformationApprox,
  transformationDecimal, transformationDeterminant, transformationEntryLatex,
  transformationExactMatrix, transformationMatrixLatex, transformationNumericMatrix,
  transformationSnapshot, transformationTrig, transformationVectorLatex,
  type TransformationParams, type TransformationDimension,
} from "@/lib/Phase20transformation";
import { Lightbulb } from "lucide-react";

type Lang = "zh" | "en";
interface ParamDef {
  id: string; labelZh: string; labelEn: string; default: number;
  min?: number; max?: number; step?: number; unit?: string;
}
interface TransformDef {
  id: string; dim: TransformationDimension; category: "2D" | "3D" | "Custom";
  nameZh: string; nameEn: string; params: ParamDef[];
}
const angle: ParamDef = { id: "theta", labelZh: "角度 θ（度）", labelEn: "Angle θ (deg)", default: 45, min: -360, max: 360, step: 1, unit: "°" };
const factor = (id: string, labelZh: string, labelEn: string, value: number): ParamDef => ({ id, labelZh, labelEn, default: value, min: -5, max: 5, step: 0.1 });

export const Phase20transformationDefinitions: TransformDef[] = [
  { id: "rotate2d", dim: "2d", category: "2D", nameZh: "旋轉", nameEn: "Rotation", params: [angle] },
  { id: "reflect_x", dim: "2d", category: "2D", nameZh: "關於 x 軸反射", nameEn: "Reflect x-axis", params: [] },
  { id: "reflect_y", dim: "2d", category: "2D", nameZh: "關於 y 軸反射", nameEn: "Reflect y-axis", params: [] },
  { id: "reflect_yx", dim: "2d", category: "2D", nameZh: "關於 y = x 反射", nameEn: "Reflect y = x", params: [] },
  { id: "reflect_ynx", dim: "2d", category: "2D", nameZh: "關於 y = −x 反射", nameEn: "Reflect y = −x", params: [] },
  { id: "reflect_line", dim: "2d", category: "2D", nameZh: "任意直線反射", nameEn: "Reflect any line", params: [{ id: "alpha", labelZh: "鏡線角度 α（度）", labelEn: "Line angle α (deg)", default: 30, min: 0, max: 180, step: 1, unit: "°" }] },
  { id: "shear_h", dim: "2d", category: "2D", nameZh: "水平剪切", nameEn: "Horiz. Shear", params: [factor("k", "剪切因子 k", "Shear factor k", 1)] },
  { id: "shear_v", dim: "2d", category: "2D", nameZh: "垂直剪切", nameEn: "Vert. Shear", params: [factor("k", "剪切因子 k", "Shear factor k", 1)] },
  { id: "scale2d", dim: "2d", category: "2D", nameZh: "2D 縮放", nameEn: "2D Scaling", params: [factor("sx", "x 縮放 sₓ", "x-scale sₓ", 2), factor("sy", "y 縮放 sᵧ", "y-scale sᵧ", 2)] },
  { id: "squeeze", dim: "2d", category: "2D", nameZh: "擠壓變換", nameEn: "Squeeze Map", params: [{ id: "k", labelZh: "擠壓因子 k (>0)", labelEn: "Squeeze k (>0)", default: 2, min: 0.1, max: 10, step: 0.1 }] },
  { id: "proj_x", dim: "2d", category: "2D", nameZh: "投影到 x 軸", nameEn: "Proj. x-axis", params: [] },
  { id: "proj_y", dim: "2d", category: "2D", nameZh: "投影到 y 軸", nameEn: "Proj. y-axis", params: [] },
  ...(["x", "y", "z"] as const).map(axis => ({ id: `rotate3d_${axis}`, dim: "3d" as const, category: "3D" as const, nameZh: `繞 ${axis} 軸旋轉`, nameEn: `Rotate ${axis}-axis`, params: [angle] })),
  { id: "scale3d", dim: "3d", category: "3D", nameZh: "3D 縮放", nameEn: "3D Scaling", params: [factor("sx", "x 縮放 sₓ", "x-scale sₓ", 2), factor("sy", "y 縮放 sᵧ", "y-scale sᵧ", 1), factor("sz", "z 縮放 s_z", "z-scale s_z", 0.5)] },
  ...(["xy", "xz", "yz"] as const).map(plane => ({ id: `reflect3d_${plane}`, dim: "3d" as const, category: "3D" as const, nameZh: `關於 ${plane} 面反射`, nameEn: `Reflect ${plane}-plane`, params: [] })),
  { id: "custom2d", dim: "2d", category: "Custom", nameZh: "自訂 2×2 矩陣", nameEn: "Custom 2×2", params: ["a", "b", "c", "d"].map((id, i) => ({ id, labelZh: id, labelEn: id, default: i === 0 || i === 3 ? 1 : 0, min: -10, max: 10, step: 0.1 })) },
  { id: "custom3d", dim: "3d", category: "Custom", nameZh: "自訂 3×3 矩陣", nameEn: "Custom 3×3", params: Array.from({ length: 9 }, (_, i) => { const r = Math.floor(i / 3) + 1, c = i % 3 + 1; return { id: `m${r}${c}`, labelZh: `a${r}${c}`, labelEn: `a${r}${c}`, default: r === c ? 1 : 0, min: -10, max: 10, step: 0.1 }; }) },
];
const TRANSFORMS = Phase20transformationDefinitions;

function ruleFor(def: TransformDef, p: TransformationParams, lang: Lang): { context: string; latex: string } {
  const zh = lang === "zh";
  const theta = ratToLatex(transformationDecimal(p.theta ?? 0));
  const rules: Record<string, [string, string, string]> = {
    rotate2d: ["θ 是逆時針旋轉角度（度），保持距離與面積不變，det A = 1。", "Counter-clockwise rotation by θ° preserving lengths and area (det A = 1).", "R(\\theta)=\\begin{bmatrix}\\cos\\theta&-\\sin\\theta\\\\\\sin\\theta&\\cos\\theta\\end{bmatrix}"],
    reflect_x: ["關於 x 軸反射：x 不變，y 變號；面積不變但定向反轉（det A = −1）。", "Reflection across x-axis: x stays fixed, y flips sign (det A = −1).", "(x,y)\\mapsto(x,-y)"],
    reflect_y: ["關於 y 軸反射：y 不變，x 變號（det A = −1）。", "Reflection across y-axis: y stays fixed, x flips sign (det A = −1).", "(x,y)\\mapsto(-x,y)"],
    reflect_yx: ["關於直線 y = x 反射：互換 x 與 y 分量（det A = −1）。", "Reflection across y = x swaps x and y components (det A = −1).", "(x,y)\\mapsto(y,x)"],
    reflect_ynx: ["關於 y = −x 反射：互換分量並取負（det A = −1）。", "Reflection across y = −x swaps and negates components (det A = −1).", "(x,y)\\mapsto(-y,-x)"],
    reflect_line: ["關於傾角 α 的過原點直線反射：先轉 −α、關於 x 軸反射再轉回 α。", "Reflection across a line at angle α: rotate −α, reflect x, rotate +α.", "H_\\alpha=\\begin{bmatrix}\\cos2\\alpha&\\sin2\\alpha\\\\\\sin2\\alpha&-\\cos2\\alpha\\end{bmatrix}"],
    shear_h: ["水平剪切：x 增加 ky、y 不變，平行四邊形面積保持不變（det A = 1）。", "Horizontal shear adds ky to x while keeping y and area unchanged (det A = 1).", "(x,y)\\mapsto(x+ky,y),\\quad A=\\begin{bmatrix}1&k\\\\0&1\\end{bmatrix}"],
    shear_v: ["垂直剪切：y 增加 kx、x 不變，面積保持不變（det A = 1）。", "Vertical shear adds kx to y while keeping x and area unchanged (det A = 1).", "(x,y)\\mapsto(x,y+kx),\\quad A=\\begin{bmatrix}1&0\\\\k&1\\end{bmatrix}"],
    scale2d: ["沿兩軸分別縮放 sₓ、sᵧ 倍，面積倍率為 |sₓ sᵧ|。", "Scales x by sₓ and y by sᵧ; area scales by |sₓ sᵧ|.", "(x,y)\\mapsto(s_xx,s_yy),\\quad A=\\operatorname{diag}(s_x,s_y)"],
    squeeze: ["擠壓變換：x 乘 k、y 乘 1/k，面積恆為 1（det A = 1）。", "Squeeze mapping multiplies x by k and y by 1/k, preserving area (det A = 1).", "(x,y)\\mapsto(kx,y/k),\\quad \\det A=1"],
    proj_x: ["正交投影到 x 軸：丟失 y 分量，det A = 0 不可逆。", "Orthogonal projection onto x-axis drops y; det A = 0 (non-invertible).", "(x,y)\\mapsto(x,0),\\quad A=\\begin{bmatrix}1&0\\\\0&0\\end{bmatrix}"],
    proj_y: ["正交投影到 y 軸：丟失 x 分量，det A = 0 不可逆。", "Orthogonal projection onto y-axis drops x; det A = 0 (non-invertible).", "(x,y)\\mapsto(0,y),\\quad A=\\begin{bmatrix}0&0\\\\0&1\\end{bmatrix}"],
    scale3d: ["沿三軸分別縮放 sₓ、sᵧ、s_z 倍，體積倍率為 |det A|。", "Scales x, y, z independently; volume scales by |det A|.", "(x,y,z)\\mapsto(s_xx,s_yy,s_zz)"],
    reflect3d_xy: ["關於 xy 平面反射：z 取負，定向反轉（det A = −1）。", "Reflection across xy-plane flips z (det A = −1).", "(x,y,z)\\mapsto(x,y,-z)"],
    reflect3d_xz: ["關於 xz 平面反射：y 取負（det A = −1）。", "Reflection across xz-plane flips y (det A = −1).", "(x,y,z)\\mapsto(x,-y,z)"],
    reflect3d_yz: ["關於 yz 平面反射：x 取負（det A = −1）。", "Reflection across yz-plane flips x (det A = −1).", "(x,y,z)\\mapsto(-x,y,z)"],
    custom2d: ["第 1 直行 (a, c)ᵀ 是 Ae₁，第 2 直行 (b, d)ᵀ 是 Ae₂。", "Column 1 (a,c)ᵀ is Ae₁ and column 2 (b,d)ᵀ is Ae₂.", "A=\\begin{bmatrix}a&b\\\\c&d\\end{bmatrix}"],
    custom3d: ["第 j 直行即為標準基底向量 eⱼ 變換後的像 Aeⱼ。", "Column j is the image Aeⱼ of the j-th standard basis vector.", "A=(a_{ij})_{3\\times3},\\quad v'_i=\\sum_{j=1}^{3}a_{ij}v_j"],
  };
  if (def.id.startsWith("rotate3d_")) {
    const axis = def.id.slice(-1);
    const rotationRules: Record<string, string> = {
      x: "R_x(\\theta)=\\begin{bmatrix}1&0&0\\\\0&\\cos\\theta&-\\sin\\theta\\\\0&\\sin\\theta&\\cos\\theta\\end{bmatrix}",
      y: "R_y(\\theta)=\\begin{bmatrix}\\cos\\theta&0&\\sin\\theta\\\\0&1&0\\\\-\\sin\\theta&0&\\cos\\theta\\end{bmatrix}",
      z: "R_z(\\theta)=\\begin{bmatrix}\\cos\\theta&-\\sin\\theta&0\\\\\\sin\\theta&\\cos\\theta&0\\\\0&0&1\\end{bmatrix}",
    };
    return { context: zh ? `繞 ${axis} 軸依右手定則旋轉 θ=${p.theta}°，該軸分量不變。` : `Right-hand rotation by θ=${p.theta}° about the ${axis}-axis.`, latex: `${rotationRules[axis]},\\quad\\theta=${theta}^{\\circ}` };
  }
  const [contextZh, contextEn, latex] = rules[def.id];
  return { context: zh ? contextZh : contextEn, latex };
}

interface LessonStep { description: string; latex?: string; progress: number; vectorVisible?: boolean; activeRow?: number }

export function Phase20transformationLesson(def: TransformDef, params: TransformationParams, vector: number[], lang: Lang): LessonStep[] {
  const zh = lang === "zh", n = vector.length;
  const exact = transformationExactMatrix(def.id, params);
  const matrix = transformationMatrixLatex(exact);
  const result = transformationApplyExact(exact, vector);
  const input = transformationVectorLatex(vector.map(v => ({ "": transformationDecimal(v) })));
  const determinant = transformationDeterminant(def.id, params);
  const rule = ruleFor(def, params, lang);
  const steps: LessonStep[] = [
    { description: zh ? "設定：v′ = Av，aᵢⱼ 位於第 i 橫列、第 j 直行，eⱼ 為第 j 個標準基底向量。" : "Setup: v′ = Av, where aᵢⱼ is row i, column j and eⱼ is the j-th standard basis vector.", latex: `T(v)=Av,\\quad v\\in\\mathbb R^{${n}},\\quad A\\in\\mathbb R^{${n}\\times${n}}`, progress: 0 },
    { description: rule.context, latex: rule.latex, progress: 0 },
  ];
  if (def.params.length) {
    const symbol: Record<string, string> = { theta: "\\theta", alpha: "\\alpha", sx: "s_x", sy: "s_y", sz: "s_z" };
    const parameterLatex = def.params.map(p => `${symbol[p.id] ?? (p.id.startsWith("m") ? `a_{${p.id.slice(1)}}` : p.id)}=${ratToLatex(transformationDecimal(params[p.id]))}${p.unit === "°" ? "^{\\circ}" : ""}`).join(",\\quad ");
    steps.push({ description: zh ? "代入目前變換參數以計算精確矩陣元素。" : "Substitute the current transformation parameters into the matrix formula.", latex: parameterLatex, progress: 0.15 });
  }
  if (def.id.startsWith("rotate") || def.id === "reflect_line") {
    const degrees = def.id === "reflect_line" ? 2 * params.alpha : params.theta;
    steps.push({ description: zh ? "按目前角度計算對應的精確三角函數數值。" : "Evaluate exact trigonometric values for the selected angle.", latex: `\\cos(${ratToLatex(transformationDecimal(degrees))}^{\\circ})=${transformationEntryLatex(transformationTrig(degrees, "cos"))},\\quad\\sin(${ratToLatex(transformationDecimal(degrees))}^{\\circ})=${transformationEntryLatex(transformationTrig(degrees, "sin"))}`, progress: 0.25 });
  }
  for (let col = 0; col < n; col++) {
    const basis = Array.from({ length: n }, (_, i) => ({ "": transformationDecimal(i === col ? 1 : 0) }));
    steps.push({ description: zh ? `第 ${col + 1} 直行：將標準基底向量 e${col + 1} 映射後即得矩陣第 ${col + 1} 直行。` : `Column ${col + 1}: compute basis image Ae${col + 1} to form column ${col + 1}.`, latex: `Ae_{${col + 1}}=A${transformationVectorLatex(basis)}=${transformationVectorLatex(exact.map(row => row[col]))}`, progress: (col + 1) / (n + 1) });
  }
  steps.push({ description: zh ? "將各標準基底向量變換後的像按直行順序組裝為完整變換矩陣 A。" : "Assemble all basis images as columns to obtain the complete transformation matrix A.", latex: `A=[Ae_1\\;Ae_2${n === 3 ? "\\;Ae_3" : ""}]=${matrix}`, progress: 1 });
  const detMeaning = determinant.n === 0n
    ? (zh ? "行列式為零：圖形壓扁降維，資訊丟失，變換不可逆。" : "Zero determinant: collapses dimension, loses information, and is not invertible.")
    : (zh ? `|det A| 是${n === 2 ? "面積" : "體積"}縮放因子；正負號表示定向是否反轉，非零則可逆。` : `|det A| is the ${n === 2 ? "area" : "volume"} scale factor; the sign records orientation reversal.`);
  const detFormula = n === 2 ? "a_{11}a_{22}-a_{12}a_{21}" : "a_{11}(a_{22}a_{33}-a_{23}a_{32})-a_{12}(a_{21}a_{33}-a_{23}a_{31})+a_{13}(a_{21}a_{32}-a_{22}a_{31})";
  steps.push({ description: detMeaning, latex: `\\det A=${detFormula}=${ratToLatex(determinant)}`, progress: 1 });
  steps.push({ description: zh ? "現在使用自訂輸入向量 v，依次計算矩陣每一橫列與向量 v 的內積以求輸出分量。" : "Now apply A to custom input vector v by taking each row's dot product with v.", latex: `v=${input},\\quad v'_i=\\sum_{j=1}^{${n}}a_{ij}v_j`, progress: 1 });
  for (let row = 0; row < n; row++) {
    const multiplication = exact[row].map((entry, col) => `\\left(${transformationEntryLatex(entry)}\\right)\\left(${ratToLatex(transformationDecimal(vector[col]))}\\right)`).join("+");
    steps.push({ description: zh ? `輸出第 ${row + 1} 分量：將矩陣第 ${row + 1} 橫列與輸入向量 v 作內積相加。` : `Output component ${row + 1}: take the dot product of row ${row + 1} with input vector v.`, latex: `v'_{${row + 1}}=${multiplication}=${transformationEntryLatex(result[row])}`, progress: 1, vectorVisible: true, activeRow: row });
  }
  const linearCombination = vector.map((value, col) => `\\left(${ratToLatex(transformationDecimal(value))}\\right)${transformationVectorLatex(exact.map(row => row[col]))}`).join("+");
  steps.push({ description: zh ? "幾何核對：輸出向量 Av 等於各基底像 Aeⱼ 按輸入分量加權後的線性組合。" : "Geometric check: the output Av equals the linear combination of basis images weighted by v.", latex: `Av=${linearCombination}=${transformationVectorLatex(result)}`, progress: 1, vectorVisible: true });
  steps.push({ description: zh ? "組合所有輸出分量，得到線性變換後的精確向量 v′ = Av。" : "Collect all output components to obtain the exact transformed vector v′ = Av.", latex: `Av=${matrix}${input}=${transformationVectorLatex(result)}`, progress: 1, vectorVisible: true });
  return steps;
}

interface GeometryProps { matrix: number[][]; targetMatrix: number[][]; lang: Lang; vector: number[]; progress: number; vectorVisible: boolean; activeRow?: number }

function Plot2D({ matrix, targetMatrix, lang, vector, progress, vectorVisible, activeRow }: GeometryProps) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!ref.current) return;
    const sq = [[0, 0], [1, 0], [1, 1], [0, 1], [0, 0]];
    const circle = Array.from({ length: 81 }, (_, i) => [Math.cos(2 * Math.PI * i / 80), Math.sin(2 * Math.PI * i / 80)]);
    const image = (points: number[][]) => points.map(v => transformationApplyNumeric(matrix, v));
    const transformedSquare = image(sq), transformedCircle = image(circle);
    const basis = [[1, 0], [0, 1]].map(v => transformationApplyNumeric(matrix, v));
    const output = transformationApplyNumeric(targetMatrix, vector).map((value, i) => activeRow !== undefined && i > activeRow ? 0 : value);
    const traces: Plotly.Data[] = [
      { x: sq.map(v => v[0]), y: sq.map(v => v[1]), mode: "lines", name: lang === "zh" ? "原正方形" : "Original sq", line: { color: "#879491", dash: "dash", width: 1.5 } },
      { x: circle.map(v => v[0]), y: circle.map(v => v[1]), mode: "lines", name: lang === "zh" ? "原單位圓" : "Unit circle", line: { color: "#b0b8ad", dash: "dot", width: 1 } },
      { x: transformedSquare.map(v => v[0]), y: transformedSquare.map(v => v[1]), mode: "lines", name: lang === "zh" ? "變換後正方形" : "Transformed sq", line: { color: "#096b62", width: 2.5 }, fill: "toself", fillcolor: "rgba(9,107,98,0.1)" },
      { x: transformedCircle.map(v => v[0]), y: transformedCircle.map(v => v[1]), mode: "lines", name: lang === "zh" ? "變換後圓" : "Transformed circle", line: { color: "#995b0b", width: 1.5, dash: "dot" } },
      ...basis.map((v, i): Plotly.Data => ({ x: [0, v[0]], y: [0, v[1]], mode: "lines+markers", name: `Ae${i + 1}`, line: { color: i === 0 ? "#b73636" : "#096b62", width: 3 }, marker: { size: [0, 8], color: i === 0 ? "#b73636" : "#096b62" } })),
      { x: [0, vector[0]], y: [0, vector[1]], mode: "lines+markers", name: "v", line: { color: "#60706e", width: 2, dash: "dot" }, marker: { size: [0, 6] } },
    ];
    const annotations: Partial<Plotly.Annotations>[] = [];
    if (vectorVisible) {
      traces.push({ x: [0, output[0]], y: [0, output[1]], mode: "lines+markers", name: "Av", line: { color: "#c77b19", width: 3 }, marker: { size: [0, 8] } });
      annotations.push({ x: output[0], y: output[1], ax: 0, ay: 0, xref: "x", yref: "y", axref: "x", ayref: "y", showarrow: true, arrowhead: 3, arrowwidth: 2, arrowcolor: "#c77b19", text: `Av ≈ (${output.map(transformationApprox).join(", ")})`, font: { size: 11, color: "#855217" }, bgcolor: "rgba(255,254,250,0.88)" });
    }
    const bounds = [...sq, ...circle, ...image(sq), ...sq.map(v => transformationApplyNumeric(targetMatrix, v)), vector, transformationApplyNumeric(targetMatrix, vector)];
    const extent = Math.max(1.8, ...bounds.flat().map(Math.abs)) * 1.2;
    const layout: Partial<Plotly.Layout> = {
      xaxis: { title: { text: "x" }, range: [-extent, extent], zerolinecolor: "#60706e", gridcolor: "#dddfd5" },
      yaxis: { title: { text: "y" }, range: [-extent, extent], scaleanchor: "x", scaleratio: 1, zerolinecolor: "#60706e", gridcolor: "#dddfd5" },
      legend: { orientation: "h", x: 0, y: -0.14, font: { size: 11 } },
      margin: { l: 35, r: 12, t: 10, b: 68 }, paper_bgcolor: "rgba(0,0,0,0)", plot_bgcolor: "rgba(0,0,0,0)",
      font: { family: "IBM Plex Mono, monospace", size: 11, color: "#172a36" }, annotations,
      uirevision: JSON.stringify(targetMatrix),
    };
    void Plotly.react(ref.current, traces, layout, { responsive: true, displayModeBar: true, scrollZoom: false });
  }, [matrix, targetMatrix, lang, vector, progress, vectorVisible, activeRow]);
  useEffect(() => { const node = ref.current; return () => { if (node) Plotly.purge(node); }; }, []);
  return <div ref={ref} className="w-full min-w-0" style={{ height: 390 }} role="img" aria-label="2D Transformation plot" />;
}

function plot3DData({ matrix, targetMatrix, lang, vector, vectorVisible, activeRow }: GeometryProps): { traces: Plotly.Data[]; layout: Partial<Plotly.Layout> } {
  const edges = [
    [[0,0,0],[1,0,0]], [[0,1,0],[1,1,0]], [[0,0,1],[1,0,1]], [[0,1,1],[1,1,1]],
    [[0,0,0],[0,1,0]], [[1,0,0],[1,1,0]], [[0,0,1],[0,1,1]], [[1,0,1],[1,1,1]],
    [[0,0,0],[0,0,1]], [[1,0,0],[1,0,1]], [[0,1,0],[0,1,1]], [[1,1,0],[1,1,1]],
  ];
  const line = (points: number[][], name: string, color: string, legend = true, dashed = false): Partial<Plotly.ScatterData> => ({ type: "scatter3d", x: points.map(v => v[0]), y: points.map(v => v[1]), z: points.map(v => v[2]), mode: "lines", name, showlegend: legend, line: { color, width: dashed ? 2 : 4, dash: dashed ? "dash" : "solid" } });
  const traces: Plotly.Data[] = edges.map((edge, i) => line(edge, lang === "zh" ? "原立方體" : "Original cube", "#879491", i === 0, true));
  traces.push(...edges.map((edge, i) => line(edge.map(v => transformationApplyNumeric(matrix, v)), lang === "zh" ? "變換後立方體" : "Transformed cube", "#096b62", i === 0)));
  for (let i = 0; i < 3; i++) {
    const basis = Array.from({ length: 3 }, (_, j) => i === j ? 1 : 0);
    const trace = line([[0,0,0], transformationApplyNumeric(matrix, basis)], `Ae${i + 1}`, ["#b73636", "#096b62", "#337da0"][i]);
    trace.mode = "lines+markers"; trace.marker = { size: [0, 5] }; traces.push(trace);
  }
  traces.push(line([[0,0,0], vector], "v", "#60706e", true, true));
  if (vectorVisible) {
    const output = transformationApplyNumeric(targetMatrix, vector).map((value, i) => activeRow !== undefined && i > activeRow ? 0 : value);
    const trace = line([[0,0,0], output], "Av", "#c77b19");
    trace.mode = "lines+markers"; trace.marker = { size: [0, 6] }; traces.push(trace);
  }
  const bounds = [...edges.flat(), ...edges.flat().map(v => transformationApplyNumeric(targetMatrix, v)), vector, transformationApplyNumeric(targetMatrix, vector)];
  const extent = Math.max(1.5, ...bounds.flat().map(Math.abs)) * 1.2;
  const axis = (text: string) => ({ title: { text }, gridcolor: "#dddfd5", range: [-extent, extent] });
  return { traces, layout: { scene: { xaxis: axis("x"), yaxis: axis("y"), zaxis: axis("z"), aspectmode: "cube", bgcolor: "rgba(0,0,0,0)" }, legend: { orientation: "h", x: 0, y: -0.08, font: { size: 11 } }, margin: { l: 0, r: 0, t: 10, b: 50 }, paper_bgcolor: "rgba(0,0,0,0)", font: { family: "IBM Plex Mono, monospace", size: 11, color: "#172a36" }, uirevision: JSON.stringify(targetMatrix) } };
}

export default function TransformationPage() {
  const { lang } = useLanguage();
  const zh = lang === "zh";
  const [category, setCategory] = useState<"2D" | "3D" | "Custom">("2D");
  const [selectedId, setSelectedId] = useState("rotate2d");
  const [params, setParams] = useState<Record<string, TransformationParams>>({});
  const [vector, setVector] = useState([1, 1, 0]);
  const [rightTab, setRightTab] = useState<"plot" | "steps">("plot");
  const [playback, setPlayback] = useState<{ key: string; index: number; mode: "all" | "playback" }>({ key: "", index: 0, mode: "all" });

  const selected = TRANSFORMS.find(t => t.id === selectedId)!;
  const currentParams = useMemo(() => Object.fromEntries(selected.params.map(p => [p.id, params[selectedId]?.[p.id] ?? p.default])), [selected, selectedId, params]);
  const currentVector = useMemo(() => vector.slice(0, selected.dim === "2d" ? 2 : 3), [vector, selected.dim]);
  const matrix = useMemo(() => transformationNumericMatrix(selectedId, currentParams), [selectedId, currentParams]);
  const exactMatrix = useMemo(() => transformationMatrixLatex(transformationExactMatrix(selectedId, currentParams)), [selectedId, currentParams]);
  const determinant = useMemo(() => transformationDeterminant(selectedId, currentParams), [selectedId, currentParams]);
  const steps = useMemo(() => Phase20transformationLesson(selected, currentParams, currentVector, lang), [selected, currentParams, currentVector, lang]);
  const lessonKey = JSON.stringify([selectedId, currentParams, currentVector, lang]);
  const onStepChange = useCallback((index: number, mode: "all" | "playback") => {
    setPlayback(previous => previous.key === lessonKey && previous.index === index && previous.mode === mode ? previous : { key: lessonKey, index, mode });
  }, [lessonKey]);

  const isPlayback = playback.key === lessonKey && playback.mode === "playback";
  const activeIndex = isPlayback ? Math.max(0, Math.min(steps.length - 1, playback.index)) : steps.length - 1;
  const activeStep = steps[activeIndex];
  const stageMatrix = useMemo(() => transformationSnapshot(selectedId, currentParams, activeStep.progress), [selectedId, currentParams, activeStep.progress]);
  const geometry = useMemo<GeometryProps>(() => ({ matrix: stageMatrix, targetMatrix: matrix, vector: currentVector, lang, progress: activeStep.progress, vectorVisible: Boolean(activeStep.vectorVisible), activeRow: activeStep.activeRow }), [stageMatrix, matrix, currentVector, lang, activeStep]);
  const scene = useMemo(() => selected.dim === "3d" ? plot3DData(geometry) : null, [selected.dim, geometry]);
  const rule = ruleFor(selected, currentParams, lang);

  const setParam = (id: string, value: number) => {
    if (!Number.isFinite(value) || (selectedId === "squeeze" && id === "k" && value <= 0)) return;
    setParams(previous => ({ ...previous, [selectedId]: { ...previous[selectedId], [id]: value } }));
  };
  const updateVector = (index: number, value: number) => {
    if (Number.isFinite(value)) setVector(previous => previous.map((v, i) => i === index ? value : v));
  };

  function handleCategory(cat: "2D" | "3D" | "Custom") {
    setCategory(cat);
    const first = TRANSFORMS.find((t) => t.category === cat);
    if (first) setSelectedId(first.id);
  }

  return (
    <div className="studio-page">
      <div className="studio-subbar">
        <div className="studio-title-inline">
          <h1>{zh ? "幾何變換工作室" : "Geometric Transformations Studio"}</h1>
          <p>
            {zh
              ? "即時拖動參數觀察基底像 Ae₁、Ae₂ 與面積／體積倍率 det A"
              : "Drag parameters to watch basis images Ae₁, Ae₂ and exact det A update live"}
          </p>
        </div>
        <div className="studio-tabs-bar">
          {(["2D", "3D", "Custom"] as const).map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => handleCategory(cat)}
              className={`studio-tab-btn${category === cat ? " is-active" : ""}`}
            >
              {cat === "Custom" && zh ? "自訂矩陣" : cat}
            </button>
          ))}
        </div>
      </div>

      <div className="studio-split studio-split-narrow">
        {/* LEFT PANE: Transform Picker + Parameters + Input Vector */}
        <section className="studio-pane">
          <div className="studio-pane-header">
            <span className="text-xs font-semibold uppercase tracking-wider text-primary">
              {zh ? "變換與參數" : "Transform & Controls"}
            </span>
            <span className="rounded bg-primary/10 px-2 py-0.5 font-mono text-xs text-primary">
              {selected.dim.toUpperCase()}
            </span>
          </div>

          <div className="studio-pane-scroll space-y-3">
            <div className="grid grid-cols-2 gap-1.5">
              {TRANSFORMS.filter((t) => t.category === category).map((t) => (
                <button
                  key={t.id}
                  type="button"
                  aria-pressed={selectedId === t.id}
                  onClick={() => setSelectedId(t.id)}
                  className={`rounded-lg border px-2.5 py-2 text-left text-xs font-medium transition-colors ${
                    selectedId === t.id
                      ? "border-primary bg-primary text-primary-foreground font-semibold shadow-sm"
                      : "border-border bg-card text-foreground hover:border-primary/40 hover:bg-secondary"
                  }`}
                >
                  {zh ? t.nameZh : t.nameEn}
                </button>
              ))}
            </div>

            {selected.params.length > 0 && (
              <div className="rounded-xl border border-border bg-[#fafaf4] p-3 space-y-2.5">
                <p className="text-xs font-semibold text-foreground">
                  {zh ? "參數微調" : "Parameters"}
                </p>
                {selected.params.map((p) => (
                  <div key={p.id} className="space-y-1">
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <label htmlFor={`transform-${p.id}`} className="text-muted-foreground">
                        {zh ? p.labelZh : p.labelEn}
                      </label>
                      <MathCellInput
                        id={`transform-${p.id}`}
                        value={currentParams[p.id]}
                        onValueChange={(v) => setParam(p.id, v)}
                        className="matrix-cell !h-7 !w-20 !text-xs"
                      />
                    </div>
                    <input
                      type="range"
                      aria-label={zh ? p.labelZh : p.labelEn}
                      min={p.min ?? -10}
                      max={p.max ?? 10}
                      step={p.step ?? 0.1}
                      value={currentParams[p.id]}
                      onChange={(e) => setParam(p.id, Number(e.target.value))}
                      className="w-full accent-primary"
                    />
                  </div>
                ))}
              </div>
            )}

            {/* Custom Vector Input */}
            <div className="rounded-xl border border-border bg-[#fffefa] p-3 space-y-2">
              <p className="text-xs font-semibold text-foreground">
                {zh ? "測試向量 v" : "Test Vector v"}
              </p>
              <div
                className="grid gap-2"
                style={{ gridTemplateColumns: `repeat(${currentVector.length}, minmax(0, 1fr))` }}
              >
                {currentVector.map((value, i) => (
                  <label key={i} className="space-y-1">
                    <span className="block font-mono text-xs text-muted-foreground">
                      {["x", "y", "z"][i]}
                    </span>
                    <MathCellInput
                      id={`transform-vector-${i}`}
                      value={value}
                      onValueChange={(v) => updateVector(i, v)}
                      className="matrix-cell !h-8 !w-full !text-xs"
                    />
                  </label>
                ))}
              </div>
            </div>

            <div className="studio-tip flex items-start gap-2">
              <Lightbulb size={15} className="mt-0.5 shrink-0 text-primary" />
              <span>{rule.context}</span>
            </div>
          </div>
        </section>

        {/* RIGHT PANE: Exact Matrix Banner + Tabbed Live Geometry / Step Derivation */}
        <section className="studio-pane">
          <div className="studio-pane-header">
            <div className="flex items-center gap-2">
              <span className="text-xs font-bold text-foreground">
                {zh ? selected.nameZh : selected.nameEn}
              </span>
              <span className="rounded bg-primary/10 px-2 py-0.5 text-xs text-primary">
                <KatexRenderer latex={`\\det A = ${ratToLatex(determinant)}`} displayMode={false} />
              </span>
            </div>
            <div className="studio-tabs-bar">
              <button
                type="button"
                onClick={() => setRightTab("plot")}
                className={`studio-tab-btn${rightTab === "plot" ? " is-active" : ""}`}
              >
                {zh ? "同步幾何圖" : "Live Geometry"}
              </button>
              <button
                type="button"
                onClick={() => setRightTab("steps")}
                className={`studio-tab-btn${rightTab === "steps" ? " is-active" : ""}`}
              >
                {zh ? `逐步推導 (${steps.length})` : `Steps (${steps.length})`}
              </button>
            </div>
          </div>

          <div className="studio-pane-scroll space-y-3">
            <div className="studio-result-banner flex flex-wrap items-center justify-between gap-3">
              <div className="overflow-x-auto">
                <KatexRenderer latex={`A = ${exactMatrix}`} displayMode={false} />
              </div>
              <div className="overflow-x-auto">
                <KatexRenderer
                  latex={`A\\mathbf{v} = ${transformationVectorLatex(transformationApplyExact(transformationExactMatrix(selectedId, currentParams), currentVector))}`}
                  displayMode={false}
                />
              </div>
            </div>

            {rightTab === "plot" ? (
              selected.dim === "2d" ? (
                <Plot2D {...geometry} />
              ) : (
                scene && (
                  <Plot3DScene
                    data={scene.traces}
                    layout={scene.layout}
                    lang={lang}
                    name={zh ? "三維線性變換" : "3D linear transformation"}
                  />
                )
              )
            ) : (
              <StepDisplay
                key={lessonKey}
                steps={steps}
                title={zh ? "基底建構與向量變換推導" : "Basis Construction & Vector Derivation"}
                onStepChange={onStepChange}
              />
            )}
          </div>
        </section>
      </div>
    </div>
  );
}
