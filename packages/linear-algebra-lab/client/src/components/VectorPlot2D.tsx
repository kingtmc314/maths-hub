// VectorPlot2D — Interactive 2D vector visualization using Plotly.js
// Shows vectors as arrows with parallelogram for addition/subtraction,
// angle arc for dot product, and proper GeoGebra-style labeling.
import { useEffect, useRef, useMemo } from "react";
import type { Config } from "plotly.js";

interface Vec2D {
  x: number;
  y: number;
  color: string;
  label: string;
}

interface VectorPlot2DProps {
  vectors: Vec2D[];
  op?: string; // "add" | "sub" | "dot" | "angle" | "normalize" | "mag" | "projection"
  lang?: "zh" | "en";
  projVector?: number[];
  perpVector?: number[];
  constructionStage?: number;
}

function fmt(n: number): string {
  const r = parseFloat(n.toFixed(3));
  return Number.isInteger(n) ? String(n) : `≈${r}`;
}

export default function VectorPlot2D({ vectors, op = "add", lang = "zh", projVector, perpVector, constructionStage = 2 }: VectorPlot2DProps) {
  const divRef = useRef<HTMLDivElement>(null);
  const renderVersion = useRef(0);
  const renderQueue = useRef<Promise<unknown>>(Promise.resolve());

  const vecA = vectors.find((v) => v.label === "a");
  const vecB = vectors.find((v) => v.label === "b");
  const vecR = vectors.find((v) => v.label === "result");

  const { plotData, annotations, xAxisRange, yAxisRange } = useMemo(() => {
    const allVecs = [vecA, vecB, vecR].filter(Boolean) as Vec2D[];
    const xs = [0, ...allVecs.map((v) => v.x)];
    const ys = [0, ...allVecs.map((v) => v.y)];
    if (projVector) {
      xs.push(projVector[0] ?? 0);
      ys.push(projVector[1] ?? 0);
    }
    if (vecA && vecB && (op === "add" || op === "sub")) {
      xs.push(vecA.x + (op === "sub" ? -vecB.x : vecB.x));
      ys.push(vecA.y + (op === "sub" ? -vecB.y : vecB.y));
    }
    const maxCoord = Math.max(1, ...xs.map(Math.abs), ...ys.map(Math.abs));
    const minYVal = Math.min(...ys);
    const maxYVal = Math.max(...ys);
    const spanY = Math.max(2.6, maxYVal - minYVal);
    const padY = Math.max(0.85, spanY * 0.34);
    const yRange: [number, number] = [Math.min(-0.8, minYVal - padY), Math.max(1.4, maxYVal + padY)];
    const minXVal = Math.min(...xs);
    const maxXVal = Math.max(...xs);
    const spanX = Math.max(3.6, maxXVal - minXVal);
    const padX = Math.max(1.1, spanX * 0.36);
    const xRange: [number, number] = [Math.min(-1.0, minXVal - padX), Math.max(2.0, maxXVal + padX)];

    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const data: any[] = [];
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const anns: any[] = [];

    // ── Parallelogram for add/sub ──────────────────────────────────────────
    if (constructionStage >= 1 && (op === "add" || op === "sub") && vecA && vecB) {
      const bx = op === "sub" ? -vecB.x : vecB.x;
      const by = op === "sub" ? -vecB.y : vecB.y;
      data.push({
        type: "scatter",
        mode: "lines",
        x: [0, vecA.x, vecA.x + bx, bx, 0],
        y: [0, vecA.y, vecA.y + by, by, 0],
        fill: "toself",
        fillcolor: "rgba(99,102,241,0.13)",
        line: { color: "rgba(99,102,241,0.45)", width: 1.4, dash: "dot" },
        hoverinfo: "skip",
        showlegend: false,
        name: "",
      });

      // Tip-to-tail: draw b starting from tip of a (dashed)
      anns.push({
        x: vecA.x + bx,
        y: vecA.y + by,
        ax: vecA.x,
        ay: vecA.y,
        xref: "x",
        yref: "y",
        axref: "x",
        ayref: "y",
        showarrow: true,
        arrowhead: 2,
        arrowsize: 1.25,
        arrowwidth: 2.2,
        arrowcolor: "#DC262699",
        text: "",
      });
    }

    // ── Filled Angle Sector for dot/angle ──────────────────────────────────
    if (constructionStage >= 1 && (op === "dot" || op === "angle") && vecA && vecB) {
      const magA = Math.sqrt(vecA.x ** 2 + vecA.y ** 2);
      const magB = Math.sqrt(vecB.x ** 2 + vecB.y ** 2);
      if (magA > 0 && magB > 0) {
        const angleA = Math.atan2(vecA.y, vecA.x);
        const angleB = Math.atan2(vecB.y, vecB.x);
        let diff = angleB - angleA;
        if (diff > Math.PI) diff -= 2 * Math.PI;
        if (diff < -Math.PI) diff += 2 * Math.PI;
        const arcR = Math.min(magA, magB) * 0.42;
        const steps = 40;
        const arcX: number[] = [];
        const arcY: number[] = [];
        for (let i = 0; i <= steps; i++) {
          const theta = angleA + (diff * i) / steps;
          arcX.push(arcR * Math.cos(theta));
          arcY.push(arcR * Math.sin(theta));
        }
        // Translucent filled wedge
        data.push({
          type: "scatter",
          mode: "lines",
          x: [0, ...arcX, 0],
          y: [0, ...arcY, 0],
          fill: "toself",
          fillcolor: "rgba(124, 58, 237, 0.18)",
          line: { color: "rgba(124, 58, 237, 0)", width: 0 },
          hoverinfo: "skip",
          showlegend: false,
          name: "",
        });
        // Crisp arc rim
        data.push({
          type: "scatter",
          mode: "lines",
          x: arcX,
          y: arcY,
          line: { color: "#7C3AED", width: 2.5 },
          hoverinfo: "skip",
          showlegend: false,
          name: "",
        });

        // Angle label with crisp degree badge
        const midTheta = angleA + diff / 2;
        const dot = vecA.x * vecB.x + vecA.y * vecB.y;
        const cosTheta = Math.max(-1, Math.min(1, dot / (magA * magB)));
        const angleDeg = (Math.acos(cosTheta) * 180) / Math.PI;
        const degText = Number.isInteger(Number(angleDeg.toFixed(1)))
          ? `${Math.round(angleDeg)}°`
          : `${angleDeg.toFixed(1)}°`;
        anns.push({
          x: arcR * 1.48 * Math.cos(midTheta),
          y: arcR * 1.48 * Math.sin(midTheta),
          xref: "x",
          yref: "y",
          showarrow: false,
          text: `<b>θ = ${degText}</b>`,
          font: { color: "#6D28D9", size: 12, family: "IBM Plex Mono, monospace" },
          bgcolor: "rgba(255,255,255,0.94)",
          bordercolor: "#7C3AED",
          borderwidth: 1.2,
          borderpad: 3,
        });
      }
    }

    // ── Projection visualization ───────────────────────────────────────────
    if (constructionStage >= 2 && op === "projection" && vecA && vecB && projVector && perpVector) {
      const px = projVector[0], py = projVector[1];
      const bMag = Math.sqrt(vecB.x ** 2 + vecB.y ** 2);
      if (bMag > 0) {
        anns.push({
          x: px, y: py, ax: 0, ay: 0,
          xref: "x", yref: "y", axref: "x", ayref: "y",
          showarrow: true, arrowhead: 2, arrowsize: 1.35, arrowwidth: 3,
          arrowcolor: "#059669", text: "",
        });
        data.push({
          type: "scatter", mode: "lines",
          x: [vecA.x, px], y: [vecA.y, py],
          line: { color: "#D97706", width: 2.2, dash: "dash" },
          hoverinfo: "text",
          hovertext: lang === "zh" ? "垂直分量 a⊥" : "Perpendicular component a⊥",
          showlegend: false,
          name: lang === "zh" ? "垂直線 a⊥" : "Perp. line a⊥",
        });
        const bUx = vecB.x / bMag, bUy = vecB.y / bMag;
        const perpUx = -bUy, perpUy = bUx;
        const sqSize = Math.min(maxCoord * 0.08, 0.32);
        const sq = [
          [px + perpUx * sqSize, py + perpUy * sqSize],
          [px + perpUx * sqSize + bUx * sqSize, py + perpUy * sqSize + bUy * sqSize],
          [px + bUx * sqSize, py + bUy * sqSize],
        ];
        data.push({
          type: "scatter", mode: "lines",
          x: sq.map((p) => p[0]), y: sq.map((p) => p[1]),
          line: { color: "#D97706", width: 1.6 },
          hoverinfo: "skip", showlegend: false, name: "",
        });
        data.push({
          type: "scatter", mode: "text",
          x: [px * 0.5], y: [py * 0.5],
          text: [`<b>proj<sub>b</sub>a</b>`],
          textfont: { color: "#059669", size: 12, family: "IBM Plex Serif, serif" },
          hoverinfo: "skip", showlegend: false, name: "",
        });
        data.push({
          type: "scatter", mode: "text",
          x: [(vecA.x + px) / 2 + perpUx * 0.3],
          y: [(vecA.y + py) / 2 + perpUy * 0.3],
          text: [`<b>a⊥</b>`],
          textfont: { color: "#D97706", size: 12, family: "IBM Plex Serif, serif" },
          hoverinfo: "skip", showlegend: false, name: "",
        });
      }
    }

    // ── Origin dot ────────────────────────────────────────────────────────
    data.push({
      type: "scatter",
      mode: "markers",
      x: [0],
      y: [0],
      marker: { size: 7, color: "#0f172a", line: { color: "#ffffff", width: 1.5 } },
      hoverinfo: "skip",
      showlegend: false,
      name: "",
    });

    // ── Arrow annotations for main vectors ────────────────────────────────
    allVecs.forEach((v) => {
      if (v.x === 0 && v.y === 0) return;
      anns.push({
        x: v.x,
        y: v.y,
        ax: 0,
        ay: 0,
        xref: "x",
        yref: "y",
        axref: "x",
        ayref: "y",
        showarrow: true,
        arrowhead: 2,
        arrowsize: 1.35,
        arrowwidth: 3.4,
        arrowcolor: v.color,
        text: "",
      });
    });

    // ── Crisp pill labels and hover tooltips for each vector ──────────────
    allVecs.forEach((v) => {
      if (v.x === 0 && v.y === 0) return;
      const labelName =
        v.label === "a"
          ? lang === "zh" ? "向量 a" : "Vector a"
          : v.label === "b"
          ? lang === "zh" ? "向量 b" : "Vector b"
          : lang === "zh" ? "結果向量" : "Result";
      const mag = Math.sqrt(v.x ** 2 + v.y ** 2);
      const sym = v.label === "result" ? "r" : v.label;
      data.push({
        type: "scatter",
        mode: "markers",
        x: [v.x],
        y: [v.y],
        marker: { size: 8, color: v.color, line: { color: "#ffffff", width: 1.8 } },
        hovertemplate: `<b>${labelName}</b><br>x: ${fmt(v.x)}<br>y: ${fmt(v.y)}<br>|v|: ${fmt(mag)}<extra></extra>`,
        showlegend: false,
        name: labelName,
      });

      anns.push({
        x: v.x,
        y: v.y,
        xref: "x",
        yref: "y",
        xshift: v.x >= 0 ? 34 : -34,
        yshift: v.y >= 0 ? 14 : -14,
        showarrow: false,
        text: `<b>${sym}</b> (${fmt(v.x)}, ${fmt(v.y)})`,
        font: { color: v.color, size: 11.5, family: "IBM Plex Mono, monospace" },
        bgcolor: "rgba(255,255,255,0.92)",
        bordercolor: v.color,
        borderwidth: 1.2,
        borderpad: 3,
      });
    });

    return { plotData: data, annotations: anns, xAxisRange: xRange, yAxisRange: yRange };
  }, [vectors, op, lang, vecA, vecB, vecR, projVector, perpVector, constructionStage]);

  useEffect(() => {
    if (!divRef.current) return;

    const isDark = document.documentElement.classList.contains("dark");
    const bgColor = isDark ? "#0f172a" : "#F8FAFD";
    const gridColor = isDark ? "#1e293b" : "#E2E8F0";
    const axisColor = isDark ? "#94A3B8" : "#64748B";
    const fontColor = isDark ? "#E2E8F0" : "#334155";

    const layout = {
      paper_bgcolor: bgColor,
      plot_bgcolor: bgColor,
      margin: { l: 42, r: 22, t: 18, b: 40 },
      xaxis: {
        range: xAxisRange,
        zeroline: true,
        zerolinecolor: axisColor,
        zerolinewidth: 1.8,
        gridcolor: gridColor,
        gridwidth: 0.8,
        tickfont: { family: "IBM Plex Mono, monospace", size: 11, color: fontColor },
        title: { text: "x", font: { color: fontColor, size: 12 } },
        showgrid: true,
        dtick: 1,
      },
      yaxis: {
        range: yAxisRange,
        zeroline: true,
        zerolinecolor: axisColor,
        zerolinewidth: 1.8,
        gridcolor: gridColor,
        gridwidth: 0.8,
        tickfont: { family: "IBM Plex Mono, monospace", size: 11, color: fontColor },
        title: { text: "y", font: { color: fontColor, size: 12 } },
        showgrid: true,
        scaleanchor: "x",
        scaleratio: 1,
        dtick: 1,
      },
      showlegend: false,
      annotations,
      dragmode: "pan",
      uirevision: "vector-plane",
    };

    const config: Partial<Config> = {
      responsive: true,
      displayModeBar: "hover",
      modeBarButtonsToRemove: ["lasso2d", "select2d", "autoScale2d"],
      displaylogo: false,
      scrollZoom: false,
    };

    const node = divRef.current;
    const version = ++renderVersion.current;
    renderQueue.current = renderQueue.current.catch(() => undefined).then(async () => {
      const module = await import("plotly.js-dist-min");
      const Plotly = module.default ?? module;
      if (version === renderVersion.current && node.isConnected) await Plotly.react(node, plotData, layout as any, config);
    });
  }, [plotData, annotations, xAxisRange, yAxisRange]);

  useEffect(() => {
    const node = divRef.current;
    return () => {
      ++renderVersion.current;
      renderQueue.current.catch(() => undefined).then(async () => {
        const module = await import("plotly.js-dist-min");
        if (node) (module.default ?? module).purge(node);
      });
    };
  }, []);

  return (
    <div
      ref={divRef}
      className="w-full rounded-lg border border-border overflow-hidden"
      style={{ height: 360 }}
    />
  );
}
