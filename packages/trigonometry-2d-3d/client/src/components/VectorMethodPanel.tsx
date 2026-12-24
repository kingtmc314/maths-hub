import { memo, useId } from "react";
import type { Face3D, Point3D } from "@/lib/geometry";
import {
  getDisplayNormals,
  type analyzePlanePair,
  type PlaneVectorData,
  type VectorAngleChoice,
} from "@/lib/vectorGeometry";
import KaTeXRenderer from "@/components/KaTeXRenderer";

export interface VectorMethodPanelProps {
  lang: "zh" | "en";
  faces: Face3D[];
  faceAIdx: number;
  faceBIdx: number;
  onFaceAChange: (index: number) => void;
  onFaceBChange: (index: number) => void;
  analysis: ReturnType<typeof analyzePlanePair>;
  choice: VectorAngleChoice;
  onChoiceChange: (choice: VectorAngleChoice) => void;
  showNormals: boolean;
  onShowNormalsChange: (show: boolean) => void;
  showGeometry: boolean;
  onShowGeometryChange: (show: boolean) => void;
}

// Formatting is presentation-only. Every result comes from the unrounded analysis.
function numberLatex(value: number, digits = 6): string {
  if (!Number.isFinite(value)) return "\\text{undefined}";
  if (value === 0) return "0";
  const display = Number(value.toPrecision(digits)).toString();
  const [mantissa, exponent] = display.split("e");
  return exponent === undefined
    ? display
    : `${mantissa}\\times 10^{${Number(exponent)}}`;
}

function tuple(point: Point3D): string {
  return `\\left(${numberLatex(point.x)},\\;${numberLatex(point.y)},\\;${numberLatex(point.z)}\\right)`;
}

function factor(value: number): string {
  return `\\left(${numberLatex(value)}\\right)`;
}

function Formula({ latex }: { latex: string }) {
  return (
    <div className="min-w-0 max-w-full overflow-x-auto overscroll-x-contain py-1 text-slate-200">
      <KaTeXRenderer latex={latex} className="text-xs" />
    </div>
  );
}

function PlaneComputation({
  plane,
  face,
  index,
  lang,
}: {
  plane: PlaneVectorData;
  face: Face3D | undefined;
  index: 1 | 2;
  lang: "zh" | "en";
}) {
  const zh = lang === "zh";
  const [pIdx, qIdx, rIdx] = plane.indices;
  const p = face?.vertices[pIdx] ?? plane.origin;
  const q = face?.vertices[qIdx] ?? {
    x: plane.origin.x + plane.u.x,
    y: plane.origin.y + plane.u.y,
    z: plane.origin.z + plane.u.z,
  };
  const r = face?.vertices[rIdx] ?? {
    x: plane.origin.x + plane.v.x,
    y: plane.origin.y + plane.v.y,
    z: plane.origin.z + plane.v.z,
  };
  const labels = plane.indices.map(
    (i, order) => face?.vertexLabels[i] || `${["P", "Q", "R"][order]}${index}`
  );
  const { u, v, normal } = plane;
  const n = `\\mathbf n_${index}`;

  return (
    <section className="min-w-0 rounded-lg border border-slate-700/70 bg-slate-900/70 p-3">
      <h3
        className={`mb-1 text-xs font-semibold ${index === 1 ? "text-cyan-300" : "text-amber-300"}`}
      >
        {zh ? `平面 ${index}` : `Plane ${index}`} ·{" "}
        {face?.name || (zh ? "所選面" : "Selected face")}
      </h3>
      <p className="break-words text-[11px] leading-relaxed text-slate-300">
        {zh ? "所選非共線三點" : "Selected non-collinear triple"}: P{index} ={" "}
        {labels[0]}, Q{index} = {labels[1]}, R{index} = {labels[2]}
      </p>
      <p className="mb-2 text-[10px] text-slate-400">
        {zh ? "面內頂點索引（從 0 起）" : "Local vertex indices (zero-based)"}:
        ({plane.indices.join(", ")})
      </p>
      <Formula latex={`P_${index}\\simeq ${tuple(p)}`} />
      <Formula latex={`Q_${index}\\simeq ${tuple(q)}`} />
      <Formula latex={`R_${index}\\simeq ${tuple(r)}`} />
      <div className="my-2 border-t border-slate-700/60" />
      <Formula
        latex={`\\mathbf u_${index}=\\overrightarrow{P_${index}Q_${index}}=Q_${index}-P_${index}\\simeq ${tuple(u)}`}
      />
      <Formula
        latex={`\\mathbf v_${index}=\\overrightarrow{P_${index}R_${index}}=R_${index}-P_${index}\\simeq ${tuple(v)}`}
      />
      <Formula latex={`${n}=\\mathbf u_${index}\\times\\mathbf v_${index}`} />
      <Formula
        latex={`${n}=\\left(u_yv_z-u_zv_y,\\;u_zv_x-u_xv_z,\\;u_xv_y-u_yv_x\\right)`}
      />
      <Formula
        latex={`n_{${index}x}\\simeq ${factor(u.y)}${factor(v.z)}-${factor(u.z)}${factor(v.y)}\\simeq ${numberLatex(normal.x)}`}
      />
      <Formula
        latex={`n_{${index}y}\\simeq ${factor(u.z)}${factor(v.x)}-${factor(u.x)}${factor(v.z)}\\simeq ${numberLatex(normal.y)}`}
      />
      <Formula
        latex={`n_{${index}z}\\simeq ${factor(u.x)}${factor(v.y)}-${factor(u.y)}${factor(v.x)}\\simeq ${numberLatex(normal.z)}`}
      />
      <Formula latex={`${n}\\simeq ${tuple(normal)}`} />
      <Formula
        latex={`\\lVert ${n}\\rVert=\\sqrt{n_{${index}x}^{2}+n_{${index}y}^{2}+n_{${index}z}^{2}}`}
      />
      <Formula
        latex={`\\lVert ${n}\\rVert\\simeq\\sqrt{${factor(normal.x)}^2+${factor(normal.y)}^2+${factor(normal.z)}^2}\\simeq ${numberLatex(plane.magnitude)}`}
      />
    </section>
  );
}

const invalidMessages = {
  "missing-face": {
    zh: "請選擇兩個面；尚未有可供計算的面資料。",
    en: "Choose two faces; the selected face data is not available yet.",
  },
  degenerate: {
    zh: "所選面退化：找不到非共線的三點，或叉積法向量為零。角度未定義，不繪製角度。",
    en: "A selected face is degenerate: no non-collinear triple or a zero cross-product normal. The angle is undefined and is not drawn.",
  },
  "non-planar": {
    zh: "所選面的頂點不共面，無法定義單一平面法向量。請先修正幾何資料。",
    en: "The vertices of a selected face are not coplanar, so a single plane normal is undefined. Correct the geometry first.",
  },
  "non-finite": {
    zh: "座標或計算結果含非有限數值，無法計算可靠的平面角度。",
    en: "Coordinates or computed values are non-finite; a reliable plane angle cannot be calculated.",
  },
} as const;

function VectorMethodPanel({
  lang,
  faces,
  faceAIdx,
  faceBIdx,
  onFaceAChange,
  onFaceBChange,
  analysis,
  choice,
  onChoiceChange,
  showNormals,
  onShowNormalsChange,
  showGeometry,
  onShowGeometryChange,
}: VectorMethodPanelProps) {
  const id = useId();
  const zh = lang === "zh";
  const display = analysis.ok ? getDisplayNormals(analysis, choice) : null;
  const faceOptions = faces.map((face, index) => (
    <option key={index} value={index}>
      {index + 1}. {face.name || (zh ? "未命名面" : "Unnamed face")}
    </option>
  ));
  const selectClass =
    "block w-full min-w-0 rounded-md border border-slate-600 bg-slate-900 px-2 py-2 text-xs text-slate-100 outline-none focus-visible:border-cyan-400 focus-visible:ring-2 focus-visible:ring-cyan-400/40";
  const checkboxClass =
    "h-4 w-4 shrink-0 accent-cyan-400 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-cyan-300";

  return (
    <section
      aria-labelledby={`${id}-title`}
      data-testid="vector-method-panel"
      className="w-full min-w-0 max-w-full rounded-xl border border-slate-700 bg-[#0f1629] text-slate-100"
    >
      <header className="border-b border-slate-700/70 px-3 py-3">
        <div className="mb-2 flex flex-wrap items-center gap-2">
          <h2
            id={`${id}-title`}
            className="text-sm font-semibold text-cyan-300"
          >
            {zh ? "向量法 · 平面夾角" : "Vector method · plane angle"}
          </h2>
          <span className="rounded border border-amber-400/30 bg-amber-400/10 px-1.5 py-0.5 text-[10px] text-amber-200">
            {zh ? "選用延伸 · 非 M0" : "Optional extension · not M0"}
          </span>
        </div>
        <p className="text-[11px] leading-relaxed text-slate-300">
          {zh
            ? "可自由選擇任意兩面，以叉積建立法向量，再以點積的絕對值求較小平面角。"
            : "Freely choose any two faces. Build their normals with cross products, then use the absolute dot product for the smaller plane angle."}
        </p>
      </header>

      <div className="min-w-0 max-w-full space-y-3 px-3 py-3">
        <div className="grid min-w-0 grid-cols-2 gap-2">
          <label
            htmlFor={`${id}-face-a`}
            className="min-w-0 space-y-1.5 text-xs text-cyan-200"
          >
            <span>{zh ? "面 A（法向量 1）" : "Face A (normal 1)"}</span>
            <select
              id={`${id}-face-a`}
              data-testid="vector-face-a"
              value={faces[faceAIdx] ? faceAIdx : ""}
              onChange={event => onFaceAChange(Number(event.target.value))}
              className={selectClass}
              disabled={faces.length === 0}
            >
              <option value="" disabled>
                {zh ? "選擇面 A" : "Choose face A"}
              </option>
              {faceOptions}
            </select>
          </label>
          <label
            htmlFor={`${id}-face-b`}
            className="min-w-0 space-y-1.5 text-xs text-amber-200"
          >
            <span>{zh ? "面 B（法向量 2）" : "Face B (normal 2)"}</span>
            <select
              id={`${id}-face-b`}
              data-testid="vector-face-b"
              value={faces[faceBIdx] ? faceBIdx : ""}
              onChange={event => onFaceBChange(Number(event.target.value))}
              className={selectClass}
              disabled={faces.length === 0}
            >
              <option value="" disabled>
                {zh ? "選擇面 B" : "Choose face B"}
              </option>
              {faceOptions}
            </select>
          </label>
        </div>
        <label
          htmlFor={`${id}-choice`}
          className="block space-y-1.5 text-xs text-slate-200"
        >
          <span>{zh ? "顯示的角度" : "Angle to display"}</span>
          <select
            id={`${id}-choice`}
            data-testid="vector-angle-choice"
            value={choice}
            onChange={event =>
              onChoiceChange(event.target.value as VectorAngleChoice)
            }
            className={selectClass}
          >
            <option value="acute">
              {zh ? "較小平面角 α（0°–90°）" : "Smaller plane angle α (0°–90°)"}
            </option>
            <option value="supplement">
              {zh
                ? "補角 β = 180° − α（90°–180°）"
                : "Supplement β = 180° − α (90°–180°)"}
            </option>
          </select>
        </label>
        <fieldset className="space-y-2 rounded-lg border border-slate-700/70 p-2.5">
          <legend className="px-1 text-[11px] text-slate-400">
            {zh ? "圖示選項" : "Diagram options"}
          </legend>
          <label
            htmlFor={`${id}-normals`}
            className="flex cursor-pointer items-center gap-2 text-xs text-slate-200"
          >
            <input
              id={`${id}-normals`}
              data-testid="vector-show-normals"
              type="checkbox"
              checked={showNormals}
              onChange={event => onShowNormalsChange(event.target.checked)}
              className={checkboxClass}
            />
            <span>{zh ? "顯示 3D 單位法向量箭頭" : "Show 3D unit-normal arrows"}</span>
          </label>
          <label
            htmlFor={`${id}-geometry`}
            className="flex cursor-pointer items-center gap-2 text-xs text-slate-200"
          >
            <input
              id={`${id}-geometry`}
              data-testid="vector-show-geometry"
              type="checkbox"
              checked={showGeometry}
              onChange={event => onShowGeometryChange(event.target.checked)}
              className={checkboxClass}
            />
            <span>
              {zh ? "顯示原有幾何輔助線" : "Show geometric angle helpers"}
            </span>
          </label>
        </fieldset>

        <div className="rounded-lg border border-amber-400/25 bg-amber-400/5 px-2.5 py-2 text-[11px] leading-relaxed text-amber-100/90">
          {zh
            ? "此選用向量延伸不是 M0 內容，亦不取代原題的幾何內二面角。補角並非自動就是答案；是否採用，須依題目的內外角定義判斷。非相鄰面或平行面不因此產生幾何內角。"
            : "This optional vector extension is not M0 content and does not replace the original geometric interior dihedral angle. The supplement is not automatically the answer: use the problem’s interior/exterior convention. Non-adjacent or parallel faces do not acquire an interior angle here."}
        </div>

        {!analysis.ok ? (
          <div
            role="status"
            data-testid="vector-invalid-state"
            data-reason={analysis.reason}
            className="rounded-lg border border-rose-400/30 bg-rose-400/5 p-3 text-xs leading-relaxed text-rose-200"
          >
            <p className="mb-1 font-semibold">
              {zh ? "無法計算平面角" : "Plane angle unavailable"}
            </p>
            <p>{invalidMessages[analysis.reason][lang]}</p>
          </div>
        ) : (
          <>
            <div className="min-w-0 rounded-lg border border-cyan-400/25 bg-cyan-400/5 p-3">
              <p className="mb-2 text-[11px] font-medium text-cyan-200">
                {choice === "acute"
                  ? zh
                    ? "較小平面角"
                    : "Smaller plane angle"
                  : zh
                    ? "所選補角（非自動內角）"
                    : "Selected supplement (not automatically interior)"}
              </p>
              <div
                data-testid="vector-result"
                data-angle={display!.angleDeg}
                aria-live="polite"
                className="min-w-0 max-w-full overflow-x-auto py-1 text-amber-300"
              >
                <KaTeXRenderer
                  latex={`${choice === "acute" ? "\\alpha" : "\\beta"}\\simeq ${numberLatex(display!.angleDeg, 7)}^\\circ`}
                  className="text-xs"
                />
              </div>
              {faceAIdx === faceBIdx ? (
                <p className="mt-2 text-[11px] leading-relaxed text-slate-300">
                  {zh
                    ? "同一有效平面：α = 0°，β = 180°；並非兩個不同面的內角。"
                    : "The same valid plane: α = 0°, β = 180°; not an interior angle between distinct faces."}
                </p>
              ) : analysis.angleDeg === 0 ? (
                <p className="mt-2 text-[11px] leading-relaxed text-slate-300">
                  {zh
                    ? "法向量平行：α = 0°，β = 180°。平面平行或重合；此處不推定幾何內角。"
                    : "Parallel normals: α = 0°, β = 180°. The planes are parallel or coincident; no geometric interior angle is inferred."}
                </p>
              ) : null}
            </div>

            <p className="text-[10px] leading-relaxed text-slate-400">
              {zh
                ? "數字僅在顯示時取近似（≃），計算使用未取整數值。公式可左右捲動。"
                : "Displayed numbers are approximations (≃); calculations use unrounded values. Scroll formulas horizontally."}
            </p>
            <PlaneComputation
              plane={analysis.planeA}
              face={faces[faceAIdx]}
              index={1}
              lang={lang}
            />
            <PlaneComputation
              plane={analysis.planeB}
              face={faces[faceBIdx]}
              index={2}
              lang={lang}
            />

            <section className="min-w-0 rounded-lg border border-slate-700/70 bg-slate-900/70 p-3">
              <h3 className="mb-2 text-xs font-semibold text-cyan-300">
                {zh ? "點積與平面角" : "Dot product and plane angle"}
              </h3>
              <Formula latex="d=\mathbf n_1\cdot\mathbf n_2=n_{1x}n_{2x}+n_{1y}n_{2y}+n_{1z}n_{2z}" />
              <Formula
                latex={`d\\simeq ${factor(analysis.planeA.normal.x)}${factor(analysis.planeB.normal.x)}+${factor(analysis.planeA.normal.y)}${factor(analysis.planeB.normal.y)}+${factor(analysis.planeA.normal.z)}${factor(analysis.planeB.normal.z)}\\simeq ${numberLatex(analysis.dot)}`}
              />
              <Formula latex="\cos\alpha=\frac{|\mathbf n_1\cdot\mathbf n_2|}{\lVert\mathbf n_1\rVert\lVert\mathbf n_2\rVert}" />
              <Formula
                latex={`\\cos\\alpha\\simeq\\frac{|${numberLatex(analysis.dot)}|}{${factor(analysis.planeA.magnitude)}${factor(analysis.planeB.magnitude)}}\\simeq ${numberLatex(analysis.cosine)}`}
              />
              <Formula
                latex={`\\alpha=\\arccos\\!\\left(\\frac{|d|}{\\lVert\\mathbf n_1\\rVert\\lVert\\mathbf n_2\\rVert}\\right)\\simeq ${numberLatex(analysis.angleDeg, 7)}^\\circ`}
              />
              <Formula
                latex={`\\beta=180^\\circ-\\alpha\\simeq ${numberLatex(analysis.supplementDeg, 7)}^\\circ`}
              />
              <p className="mt-2 text-[11px] leading-relaxed text-slate-300">
                {zh
                  ? "絕對值消除法向量正負方向的影響，得到 α ∈ [0°, 90°]；β 是它的補角。"
                  : "The absolute value removes the normal-sign ambiguity, giving α ∈ [0°, 90°]; β is its supplement."}
              </p>
            </section>

            <section className="min-w-0 rounded-lg border border-slate-700/70 bg-slate-900/70 p-3">
              <h3 className="mb-2 text-xs font-semibold text-amber-300">
                {zh ? "箭頭的方向約定" : "Arrow-direction convention"}
              </h3>
              <Formula latex="\widehat{\mathbf n}_i=\frac{\mathbf n_i}{\lVert\mathbf n_i\rVert},\quad\lVert\widehat{\mathbf n}_i\rVert=1" />
              <Formula
                latex={`\\mathbf a=\\widehat{\\mathbf n}_1\\simeq ${tuple(display!.first)}`}
              />
              <Formula
                latex={`\\mathbf b=${display!.secondSign === -1 ? "-" : "+"}\\widehat{\\mathbf n}_2\\simeq ${tuple(display!.second)}`}
              />
              <Formula
                latex={`\\angle(\\mathbf a,\\mathbf b)=${choice === "acute" ? "\\alpha" : "\\beta"}\\simeq ${numberLatex(display!.angleDeg, 7)}^\\circ`}
              />
              <p className="mt-2 text-[11px] leading-relaxed text-slate-300">
                {zh
                  ? "箭頭只表示單位方向，畫面長度僅供顯示。第二箭頭可反向，以實現所選 α 或 β；這不改變原平面或幾何內角。"
                  : "Arrows represent unit directions; their screen length is for display only. The second arrow may be reversed to realize α or β; this changes neither the plane nor its geometric interior angle."}
              </p>
            </section>
          </>
        )}
      </div>
    </section>
  );
}

export default memo(VectorMethodPanel);
