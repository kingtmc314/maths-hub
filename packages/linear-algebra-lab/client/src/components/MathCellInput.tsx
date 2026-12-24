import { useEffect, useRef, useState } from "react";
import { parseMathInput, formatCellValue } from "@/lib/mathInput";
import { parseAffineK } from "@/lib/parametricSystem";
import type { Rational } from "@/lib/rational";

export interface MathCellInputProps {
  value: number;
  rawText?: string;
  onValueChange: (value: number, raw: string, rational: Rational | null) => void;
  allowSymbolicK?: boolean;
  placeholder?: string;
  readOnly?: boolean;
  className?: string;
  id?: string;
  "aria-label"?: string;
  title?: string;
}

export default function MathCellInput({
  value,
  rawText,
  onValueChange,
  allowSymbolicK = false,
  placeholder = "0",
  readOnly = false,
  className = "matrix-cell",
  id,
  "aria-label": ariaLabel,
  title,
}: MathCellInputProps) {
  const isExternalText = rawText !== undefined;
  const [draft, setDraft] = useState<string>(() =>
    isExternalText ? rawText : formatCellValue(value)
  );
  const [focused, setFocused] = useState(false);
  const lastEmittedRef = useRef<number>(value);

  useEffect(() => {
    if (isExternalText) {
      setDraft(rawText);
      return;
    }
    // Only resync local draft when `value` changed externally (preset/reset/drag)
    if (!focused && Math.abs(value - lastEmittedRef.current) > 1e-12) {
      lastEmittedRef.current = value;
      setDraft(formatCellValue(value));
    } else if (!focused && Object.is(value, 0) && draft === "") {
      setDraft("0");
    }
  }, [value, rawText, isExternalText, focused]);

  const currentText = isExternalText ? rawText : draft;
  const trimmed = currentText.trim();
  const isValid =
    trimmed === "" ||
    parseMathInput(trimmed).ok ||
    (allowSymbolicK && parseAffineK(trimmed) !== null);

  function handleChange(nextRaw: string) {
    if (!isExternalText) setDraft(nextRaw);
    const t = nextRaw.trim();
    if (t === "") {
      lastEmittedRef.current = 0;
      onValueChange(0, nextRaw, { n: 0n, d: 1n });
      return;
    }
    const parsed = parseMathInput(t);
    if (parsed.ok) {
      lastEmittedRef.current = parsed.value;
      onValueChange(parsed.value, nextRaw, parsed.rational);
      return;
    }
    if (allowSymbolicK && parseAffineK(t) !== null) {
      onValueChange(0, nextRaw, null);
      return;
    }
    // Intermediate typing state (e.g. "-", "1/", "sqrt(", "-0."):
    // NEVER wipe input! Keep raw text in caller if externally controlled.
    if (isExternalText) {
      onValueChange(lastEmittedRef.current, nextRaw, null);
    }
  }

  return (
    <input
      id={id}
      type="text"
      inputMode="text"
      autoComplete="off"
      spellCheck={false}
      value={currentText}
      placeholder={placeholder}
      readOnly={readOnly}
      aria-label={ariaLabel}
      aria-invalid={!focused && !isValid ? true : undefined}
      title={title ?? (allowSymbolicK ? "支援整數、分數 1/3、根式 sqrt(2)、參數 k" : "支援整數、小數、分數 1/3、sqrt(2)、pi")}
      onFocus={(e) => {
        setFocused(true);
        // Select "0" on focus for effortless replacement while keeping real entries intact
        if (e.currentTarget.value === "0") {
          e.currentTarget.select();
        }
      }}
      onBlur={() => {
        setFocused(false);
        if (!isExternalText && draft.trim() === "") {
          setDraft("0");
        }
      }}
      onChange={(e) => handleChange(e.target.value)}
      className={`${className} ${!focused && !isValid ? "border-amber-500 bg-amber-50/60" : ""}`}
    />
  );
}
