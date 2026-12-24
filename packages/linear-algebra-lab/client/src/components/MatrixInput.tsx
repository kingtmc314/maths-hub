// MatrixInput — Controlled-text textbook matrix input
// Supports fractions (1/3), surds (sqrt(2)), pi, negatives (- never wiped!)
import { Matrix } from "@/lib/matrixMath";
import MathCellInput from "./MathCellInput";

interface MatrixInputProps {
  label: string;
  matrix: Matrix;
  rawGrid?: string[][];
  onChange: (matrix: Matrix, rawGrid?: string[][]) => void;
  readOnly?: boolean;
  highlight?: boolean;
  compact?: boolean;
}

export default function MatrixInput({
  label,
  matrix,
  rawGrid,
  onChange,
  readOnly = false,
  highlight = false,
  compact = false,
}: MatrixInputProps) {
  const rows = matrix.length;
  const cols = matrix[0]?.length ?? 0;
  const cellHeight = compact ? 34 : 38;
  const gap = 5;
  const bracketHeight = rows * cellHeight + (rows - 1) * gap + 8;

  function handleCellChange(r: number, c: number, numVal: number, raw: string) {
    const newMatrix = matrix.map((row, ri) =>
      row.map((cell, ci) => (ri === r && ci === c ? numVal : cell))
    );
    const newGrid = rawGrid
      ? rawGrid.map((row, ri) =>
          row.map((cell, ci) => (ri === r && ci === c ? raw : cell))
        )
      : undefined;
    onChange(newMatrix, newGrid);
  }

  return (
    <div className="flex flex-col gap-1.5">
      {label && (
        <span className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground font-mono">
          {label}
        </span>
      )}
      <div className="flex items-center gap-1 overflow-x-auto pb-0.5">
        <svg
          width="10"
          height={bracketHeight}
          viewBox={`0 0 10 ${bracketHeight}`}
          fill="none"
          className="flex-shrink-0"
          aria-hidden="true"
        >
          <path
            d={`M8 3 L3 3 L3 ${bracketHeight - 3} L8 ${bracketHeight - 3}`}
            stroke={highlight ? "var(--primary)" : "currentColor"}
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
            className="transition-colors duration-200"
          />
        </svg>

        <div
          className="grid gap-[5px]"
          style={{
            gridTemplateColumns: `repeat(${cols}, minmax(${compact ? "3.25rem" : "3.6rem"}, 1fr))`,
          }}
        >
          {matrix.map((row, r) =>
            row.map((cell, c) => (
              <MathCellInput
                key={`${r}-${c}`}
                value={cell}
                rawText={rawGrid?.[r]?.[c]}
                placeholder="0"
                readOnly={readOnly}
                aria-label={`${label || "Matrix"} (${r + 1}, ${c + 1})`}
                onValueChange={(val, raw) => handleCellChange(r, c, val, raw)}
                className={`matrix-cell ${compact ? "!h-[34px] !w-[3.4rem] !text-xs" : "!h-[38px] !w-[3.75rem] !text-sm"} ${highlight ? "border-primary/50" : ""} ${readOnly ? "bg-muted cursor-default" : ""}`}
              />
            ))
          )}
        </div>

        <svg
          width="10"
          height={bracketHeight}
          viewBox={`0 0 10 ${bracketHeight}`}
          fill="none"
          className="flex-shrink-0"
          aria-hidden="true"
        >
          <path
            d={`M2 3 L7 3 L7 ${bracketHeight - 3} L2 ${bracketHeight - 3}`}
            stroke={highlight ? "var(--primary)" : "currentColor"}
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
            className="transition-colors duration-200"
          />
        </svg>
      </div>
    </div>
  );
}

/** Dimension selector for matrix size */
interface DimSelectorProps {
  label: string;
  rows: number;
  cols: number;
  onRowsChange: (n: number) => void;
  onColsChange: (n: number) => void;
  maxDim?: number;
  rowsLabel: string;
  colsLabel: string;
  squareOnly?: boolean;
}

export function DimSelector({
  label,
  rows,
  cols,
  onRowsChange,
  onColsChange,
  maxDim = 5,
  rowsLabel,
  colsLabel,
  squareOnly = false,
}: DimSelectorProps) {
  const dims = Array.from({ length: maxDim }, (_, i) => i + 1);

  if (squareOnly) {
    return (
      <div className="flex items-center gap-2 flex-wrap">
        <span className="text-xs font-medium text-muted-foreground">{label}:</span>
        <select
          value={rows}
          aria-label={`${label} size`}
          onChange={(e) => onRowsChange(Number(e.target.value))}
          className="h-7 px-2 text-xs font-mono border border-border rounded bg-card text-foreground focus:border-primary outline-none"
        >
          {dims.map((d) => (
            <option key={d} value={d}>
              {d}×{d}
            </option>
          ))}
        </select>
      </div>
    );
  }

  return (
    <div className="flex items-center gap-2 flex-wrap">
      <span className="text-xs font-medium text-muted-foreground">{label}:</span>
      <div className="flex items-center gap-1">
        <label className="text-[11px] text-muted-foreground">{rowsLabel}</label>
        <select
          value={rows}
          onChange={(e) => onRowsChange(Number(e.target.value))}
          className="h-7 px-1.5 text-xs font-mono border border-border rounded bg-card text-foreground focus:border-primary outline-none"
        >
          {dims.map((d) => (
            <option key={d} value={d}>
              {d}
            </option>
          ))}
        </select>
      </div>
      <span className="text-xs text-muted-foreground">×</span>
      <div className="flex items-center gap-1">
        <label className="text-[11px] text-muted-foreground">{colsLabel}</label>
        <select
          value={cols}
          onChange={(e) => onColsChange(Number(e.target.value))}
          className="h-7 px-1.5 text-xs font-mono border border-border rounded bg-card text-foreground focus:border-primary outline-none"
        >
          {dims.map((d) => (
            <option key={d} value={d}>
              {d}
            </option>
          ))}
        </select>
      </div>
    </div>
  );
}
