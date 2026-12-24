import { memo, useId } from "react";
import {
  getDisplayNormals,
  type analyzePlanePair,
  type VectorAngleChoice,
} from "@/lib/vectorGeometry";
import KaTeXRenderer from "@/components/KaTeXRenderer";

export interface VectorAngleDiagramProps {
  analysis: ReturnType<typeof analyzePlanePair>;
  choice: VectorAngleChoice;
  lang: "zh" | "en";
}

const invalidMessages = {
  "missing-face": {
    zh: "請先選擇兩個面，再顯示法向量方向截面。",
    en: "Choose two faces to display the normal-direction cross-section.",
  },
  degenerate: {
    zh: "面已退化，法向量為零或無法建立；不繪製未定義的角度。",
    en: "A face is degenerate and its normal is zero or undefined. No undefined angle is drawn.",
  },
  "non-planar": {
    zh: "頂點不共面，無單一平面法向量；不繪製角度。",
    en: "The vertices are not coplanar, so no single plane normal or angle is drawn.",
  },
  "non-finite": {
    zh: "幾何資料或計算結果含非有限數值；不繪製角度。",
    en: "Geometry or computed values are non-finite. No angle is drawn.",
  },
} as const;

type Point2 = { x: number; y: number };
const origin: Point2 = { x: 280, y: 148 };

function at(direction: Point2, length: number): Point2 {
  return {
    x: origin.x + direction.x * length,
    y: origin.y + direction.y * length,
  };
}

function rightAnglePath(normal: Point2, trace: Point2, size: number): string {
  const first = at(normal, size);
  const third = at(trace, size);
  const corner = {
    x: first.x + trace.x * size,
    y: first.y + trace.y * size,
  };
  return `M ${first.x} ${first.y} L ${corner.x} ${corner.y} L ${third.x} ${third.y}`;
}

function MathLabel({
  x,
  y,
  latex,
  width = 100,
  color = "#0f172a",
}: {
  x: number;
  y: number;
  latex: string;
  width?: number;
  color?: string;
}) {
  return (
    <foreignObject x={x} y={y} width={width} height={30}>
      <div
        className="flex h-full items-center justify-center whitespace-nowrap"
        style={{ color }}
      >
        <span className="px-1">
          <KaTeXRenderer latex={latex} className="text-xs" />
        </span>
      </div>
    </foreignObject>
  );
}

/**
 * An isometric 2D drawing of the span of the displayed unit normals.
 * A rigid rotation places normal 1 on the positive horizontal axis; normal 2
 * retains exactly getDisplayNormals' angle. For parallel normals the drawing
 * plane is arbitrary. Traces are perpendicular directions, not face positions.
 */
function VectorAngleDiagram({
  analysis,
  choice,
  lang,
}: VectorAngleDiagramProps) {
  const id = useId().replace(/:/g, "");
  const zh = lang === "zh";
  if (!analysis.ok) {
    return (
      <div
        data-testid="vector-angle-diagram"
        data-reason={analysis.reason}
        role="status"
        className="flex min-h-40 w-full min-w-0 items-center justify-center rounded-lg border border-slate-300 bg-white p-5 text-center text-xs leading-relaxed text-slate-600"
      >
        {invalidMessages[analysis.reason][lang]}
      </div>
    );
  }

  const display = getDisplayNormals(analysis, choice);
  // Never round the angle before the trigonometry or SVG construction.
  const radians = (display.angleDeg * Math.PI) / 180;
  const n1 = { x: 1, y: 0 };
  const n2 = { x: Math.cos(radians), y: -Math.sin(radians) };
  const t1 = { x: 0, y: 1 };
  const t2 = { x: -n2.y, y: n2.x };
  const tip1 = at(n1, 116);
  const tip2 = at(n2, 116);
  const trace1Start = at(t1, -96);
  const trace1End = at(t1, 96);
  const trace2Start = at(t2, -96);
  const trace2End = at(t2, 96);
  const arcStart = at(n1, 44);
  const arcEnd = at(n2, 44);
  // SVG's counterclockwise sweep gives the exact upper-half angle up to 180°.
  const arc = `M ${arcStart.x} ${arcStart.y} A 44 44 0 0 0 ${arcEnd.x} ${arcEnd.y}`;
  const coincident = display.angleDeg === 0;
  const angleLabel =
    display.angleDeg < 30
      ? { x: 322, y: 176 }
      : {
          x: origin.x + Math.cos(radians / 2) * 78 - 57,
          y: origin.y - Math.sin(radians / 2) * 78 - 15,
        };
  const secondLabel = {
    x: Math.max(16, Math.min(434, origin.x + n2.x * 143 - 50)),
    y: Math.max(3, Math.min(216, origin.y + n2.y * 143 - 29)),
  };
  const symbol = choice === "acute" ? "\\alpha" : "\\beta";
  const angleText = Number(display.angleDeg.toPrecision(7)).toString();
  const title = zh ? "單位法向量的角度截面" : "Unit-normal angle cross-section";

  return (
    <figure className="vector-angle-diagram flex h-full min-h-0 w-full min-w-0 flex-col gap-2">
      <div
        className="min-h-0 w-full flex-1 overflow-hidden rounded-lg border border-slate-300 bg-white"
        style={{ aspectRatio: "560 / 260" }}
      >
        <svg
          data-testid="vector-angle-diagram"
          data-angle={display.angleDeg}
          data-second-sign={display.secondSign}
          viewBox="0 0 560 260"
          width="100%"
          height="100%"
          preserveAspectRatio="xMidYMid meet"
          role="img"
          aria-labelledby={`${id}-title ${id}-description`}
          className="block bg-white"
        >
          <title id={`${id}-title`}>{title}</title>
          <desc id={`${id}-description`}>
            {zh
              ? `藍色第一法向量與琥珀色第二法向量在同一原點，夾角為 ${angleText} 度。第二法向量${display.secondSign === -1 ? "反向" : "保持原向"}。深色線是平面的垂直截線方向，不是實際面的位置。`
              : `The blue first normal and amber second normal share one origin at an angle of ${angleText} degrees. The second normal is ${display.secondSign === -1 ? "reversed" : "unchanged"}. Dark lines are perpendicular plane-trace directions, not actual face positions.`}
          </desc>
          <defs>
            <marker
              id={`${id}-blue-arrow`}
              viewBox="0 0 12 12"
              refX="10"
              refY="6"
              markerWidth="11"
              markerHeight="11"
              orient="auto"
              markerUnits="userSpaceOnUse"
            >
              <path d="M 1 1 L 11 6 L 1 11 Z" fill="#0284c7" />
            </marker>
            <marker
              id={`${id}-amber-arrow`}
              viewBox="0 0 12 12"
              refX="10"
              refY="6"
              markerWidth={coincident ? "7" : "11"}
              markerHeight={coincident ? "7" : "11"}
              orient="auto"
              markerUnits="userSpaceOnUse"
            >
              <path d="M 1 1 L 11 6 L 1 11 Z" fill="#d97706" />
            </marker>
          </defs>
          <rect width="560" height="260" fill="white" />

          <g stroke="#334155" strokeWidth="1.8" fill="none">
            <line
              x1={trace1Start.x}
              y1={trace1Start.y}
              x2={trace1End.x}
              y2={trace1End.y}
            />
            <line
              x1={trace2Start.x}
              y1={trace2Start.y}
              x2={trace2End.x}
              y2={trace2End.y}
              strokeDasharray="6 5"
            />
          </g>
          <path
            d={rightAnglePath(n1, t1, 13)}
            stroke="#0284c7"
            strokeWidth="1.5"
            fill="none"
          />
          <path
            d={rightAnglePath(n2, t2, 21)}
            stroke="#d97706"
            strokeWidth="1.5"
            fill="none"
          />

          {!coincident ? (
            <path
              d={arc}
              stroke="#475569"
              strokeWidth="2"
              fill="none"
              data-testid="vector-angle-arc"
            />
          ) : (
            // A 0° arc has zero length: show its endpoint, never a fake opening.
            <circle
              cx={arcStart.x}
              cy={arcStart.y}
              r="2.5"
              fill="#475569"
              data-testid="vector-angle-arc"
            />
          )}
          <line
            x1={origin.x}
            y1={origin.y}
            x2={tip1.x}
            y2={tip1.y}
            stroke="#0284c7"
            strokeWidth={coincident ? "5" : "3"}
            markerEnd={`url(#${id}-blue-arrow)`}
          />
          <line
            x1={origin.x}
            y1={origin.y}
            x2={tip2.x}
            y2={tip2.y}
            stroke="#d97706"
            strokeWidth={coincident ? "2" : "3"}
            strokeDasharray={coincident ? "5 4" : undefined}
            markerEnd={`url(#${id}-amber-arrow)`}
          />
          <circle cx={origin.x} cy={origin.y} r="3" fill="#0f172a" />

          <MathLabel
            x={407}
            y={150}
            latex="\widehat{\mathbf n}_1"
            width={90}
            color="#0369a1"
          />
          <MathLabel
            x={secondLabel.x}
            y={secondLabel.y}
            latex={`${display.secondSign === -1 ? "-" : "+"}\\widehat{\\mathbf n}_2`}
            color="#b45309"
          />
          <MathLabel
            x={angleLabel.x}
            y={angleLabel.y}
            width={114}
            latex={`${symbol}\\simeq ${angleText}^\\circ`}
          />
          <text x="261" y="174" fontSize="12" fill="#475569">
            O
          </text>
        </svg>
      </div>
      <figcaption className="space-y-1 text-[11px] leading-relaxed text-slate-400">
        <p>
          {zh
            ? "單位法向量方向（平移至同一原點；非長度比例）"
            : "Unit normal directions (translated; not a length scale)"}
        </p>
        <p>
          {zh
            ? "深色實線／虛線：平面 1／2 的垂直截線方向，並非實際面的位置。"
            : "Dark solid/dashed lines: perpendicular traces of planes 1/2, not actual face positions."}
        </p>
        {coincident && (
          <p>
            {zh
              ? "0°：箭頭方向重合；藍色外線與琥珀色虛線表示同一方向。"
              : "0°: coincident directions, shown as a blue outer line with an amber dashed line."}
          </p>
        )}
      </figcaption>
    </figure>
  );
}

export default memo(VectorAngleDiagram);
