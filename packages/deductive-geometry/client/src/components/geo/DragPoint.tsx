import { useRef } from "react";
import type { Pt } from "@/lib/geo";

type Props = {
  p: Pt;
  /** Called with the pointer position in SVG user units. */
  onDrag: (x: number, y: number) => void;
  label?: string;
  /** Extra offset for the label, in SVG units. */
  dx?: number;
  dy?: number;
  r?: number;
  tone?: string;
};

/**
 * A vertex the reader can drag. Renders a soft ring so it reads as a handle,
 * and converts pointer coordinates into the parent SVG's user space.
 */
export function DragPoint({ p, onDrag, label, dx = 0, dy = -14, r = 10, tone = "var(--blue)" }: Props) {
  const ref = useRef<SVGCircleElement | null>(null);

  const toSvg = (clientX: number, clientY: number): Pt | null => {
    const svg = ref.current?.ownerSVGElement;
    if (!svg) return null;
    const ctm = svg.getScreenCTM();
    if (!ctm) return null;
    const pt = svg.createSVGPoint();
    pt.x = clientX;
    pt.y = clientY;
    const loc = pt.matrixTransform(ctm.inverse());
    return [loc.x, loc.y];
  };

  return (
    <g className="drag-vertex">
      <circle
        ref={ref}
        cx={p[0]}
        cy={p[1]}
        r={r}
        fill="transparent"
        stroke="none"
        style={{ cursor: "grab", touchAction: "none" }}
        onPointerDown={(e) => {
          (e.target as Element).setPointerCapture(e.pointerId);
          e.currentTarget.style.cursor = "grabbing";
        }}
        onPointerUp={(e) => {
          (e.target as Element).releasePointerCapture(e.pointerId);
          e.currentTarget.style.cursor = "grab";
        }}
        onPointerMove={(e) => {
          if (e.buttons === 0) return;
          const loc = toSvg(e.clientX, e.clientY);
          if (loc) onDrag(loc[0], loc[1]);
        }}
      />
      <circle cx={p[0]} cy={p[1]} r={r + 3.5} fill={tone} fillOpacity={0.14} pointerEvents="none" />
      <circle cx={p[0]} cy={p[1]} r={r - 1.2} fill="#ffffff" stroke={tone} strokeWidth={2.5} pointerEvents="none" />
      <circle cx={p[0]} cy={p[1]} r={4.4} fill={tone} pointerEvents="none" />
      <circle cx={p[0] - 1.1} cy={p[1] - 1.1} r={1.4} fill="#ffffff" opacity={0.85} pointerEvents="none" />
      {label ? (
        <g pointerEvents="none">
          <rect
            x={p[0] + dx - 13}
            y={p[1] + dy - 12}
            width={26}
            height={22}
            rx={7}
            fill="#ffffff"
            fillOpacity={0.95}
            stroke={tone}
            strokeWidth={1.5}
          />
          <text
            x={p[0] + dx}
            y={p[1] + dy - 0.5}
            fontSize={14}
            fontWeight={700}
            fontStyle="italic"
            fontFamily="var(--font-display)"
            fill="var(--ink)"
            textAnchor="middle"
            dominantBaseline="central"
          >
            {label}
          </text>
        </g>
      ) : null}
    </g>
  );
}
