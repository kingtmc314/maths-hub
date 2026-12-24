import { useEffect, useRef, useState } from "react";
import { KEYS } from "@/data/keypad";
import type { Calculator } from "@/engine/calculator";
import type { ModelId } from "@/engine/types";
import { cn } from "@/lib/utils";

type Shape = "pill" | "key";

interface HitArea {
  id: string;
  cx: number;
  cy: number;
  w: number;
  h: number;
  shape?: Shape;
}

const hit = (id: string, cx: number, cy: number, w: number, h: number, shape: Shape = "pill"): HitArea => ({
  id,
  cx,
  cy,
  w,
  h,
  shape,
});

const NUMBER_X = [17.75, 34.03, 50.26, 66.49, 82.7];
const NUMBER_Y = [70.18, 77.12, 83.9, 91.05];

const numericHits = (): HitArea[] =>
  [
    ["7", "8", "9", "del", "ac"],
    ["4", "5", "6", "mul", "div"],
    ["1", "2", "3", "add", "sub"],
    ["0", "dot", "exp", "ans", "exe"],
  ].flatMap((row, r) => row.map((id, i) => hit(id, NUMBER_X[i], NUMBER_Y[r], 14.2, 5.0, "key")));

// Key faces were measured from each supplied photo; the two machines sit
// slightly differently in their frames, so the hit areas are model-specific.
const HITS_50FH: HitArea[] = [
  hit("shift", 15.7, 38.6, 11.0, 4.2),
  hit("alpha", 29.3, 39.7, 11.6, 4.2),
  hit("left", 42.0, 41.8, 4.4, 3.8),
  hit("up", 50.0, 38.3, 5.0, 3.0),
  hit("down", 50.0, 45.5, 5.0, 3.0),
  hit("right", 58.0, 41.8, 4.4, 3.8),
  hit("mode", 71.0, 39.4, 11.0, 4.2),
  hit("on", 84.6, 38.2, 11.4, 4.2),
  hit("prog", 15.5, 46.8, 11.8, 3.6),
  hit("fmla", 28.7, 46.6, 11.8, 3.6),
  hit("xinv", 71.4, 46.0, 11.8, 3.6),
  hit("xcube", 84.9, 46.6, 11.8, 3.6),
  ...["frac", "sqrt", "square", "pow", "log", "ln"].map((id, i) =>
    hit(id, [16.45, 29.95, 43.5, 57.0, 70.5, 83.9][i], 52.7, 11.5, 3.6)
  ),
  ...["neg", "dms", "hyp", "sin", "cos", "tan"].map((id, i) =>
    hit(id, [16.45, 29.95, 43.5, 57.0, 70.5, 83.9][i], 58.4, 11.5, 3.6)
  ),
  ...["rcl", "eng", "lparen", "rparen", "comma", "mplus"].map((id, i) =>
    hit(id, [16.45, 29.95, 43.5, 57.0, 70.5, 83.9][i], 64.1, 11.5, 3.6)
  ),
  ...numericHits(),
];

const HITS_3650: HitArea[] = [
  hit("shift", 15.9, 38.3, 11.4, 4.2),
  hit("alpha", 29.3, 39.4, 11.8, 4.2),
  hit("left", 42.0, 41.8, 4.4, 3.8),
  hit("up", 50.0, 38.3, 5.0, 3.0),
  hit("down", 50.0, 45.5, 5.0, 3.0),
  hit("right", 58.0, 41.8, 4.4, 3.8),
  hit("mode", 71.3, 39.3, 11.2, 4.2),
  hit("on", 84.5, 38.1, 11.4, 4.2),
  hit("prog", 15.5, 46.8, 11.8, 3.6),
  hit("fmla", 29.3, 46.2, 11.8, 3.6),
  hit("xinv", 71.6, 46.2, 11.8, 3.6),
  hit("xcube", 84.9, 46.1, 11.8, 3.6),
  ...["frac", "sqrt", "square", "pow", "log", "ln"].map((id, i) =>
    hit(id, [16.5, 29.97, 43.52, 56.99, 70.46, 83.94][i], 52.1, 11.7, 3.6)
  ),
  ...["neg", "dms", "hyp", "sin", "cos", "tan"].map((id, i) =>
    hit(id, [16.5, 29.97, 43.52, 56.99, 70.46, 83.94][i], 57.7, 11.7, 3.6)
  ),
  ...["rcl", "eng", "lparen", "rparen", "comma", "mplus"].map((id, i) =>
    hit(id, [16.5, 29.97, 43.52, 56.99, 70.46, 83.94][i], 63.5, 11.7, 3.6)
  ),
  ...numericHits(),
];

const byId = (id: string) => KEYS.find((k) => k.id === id)!;

function labelsFor(id: string, model: ModelId) {
  const def = byId(id);
  let main = def.main;
  let shift = def.shift;
  if (id === "fmla") {
    main = model === "fx-3650PII" ? "∫dx" : "FMLA";
    shift = model === "fx-3650PII" ? "d/dx" : "LOOK";
  }
  if (id === "7" && model === "fx-3650PII") shift = undefined;
  return { main, shift };
}

export function Keypad({
  calc,
  tutorial = false,
  lastKey = null,
  keySteps = {},
  highlightKey = null,
  showSteps = false,
  onPress,
}: {
  calc: Calculator;
  tutorial?: boolean;
  lastKey?: string | null;
  keySteps?: Record<string, number>;
  highlightKey?: string | null;
  showSteps?: boolean;
  onPress?: (id: string) => void;
}) {
  const model = calc.state.model;
  const hits = model === "fx-3650PII" ? HITS_3650 : HITS_50FH;
  const [pressed, setPressed] = useState<string | null>(null);
  const timer = useRef<number | null>(null);
  const downId = useRef<string | null>(null);

  const flash = (id: string, ms = 300) => {
    setPressed(id);
    if (timer.current) window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => setPressed(null), ms);
  };

  const press = (id: string) => {
    calc.press(id);
    onPress?.(id);
    // Keyboard activation has no pointer-down state; give it a visible flash.
    if (downId.current !== id) flash(id);
  };

  const down = (id: string) => {
    downId.current = id;
    if (timer.current) window.clearTimeout(timer.current);
    setPressed(id);
  };

  const up = (id: string) => {
    if (downId.current !== id) return;
    downId.current = null;
    flash(id, 170);
  };

  useEffect(() => {
    const onKey = (event: Event) => {
      const id = (event as CustomEvent<{ id?: string }>).detail?.id;
      if (id) flash(id);
    };
    window.addEventListener("dualcalc:keypress", onKey);
    return () => {
      window.removeEventListener("dualcalc:keypress", onKey);
      if (timer.current) window.clearTimeout(timer.current);
    };
  }, []);

  return (
    <div className="absolute inset-0 z-20">
      {hits.map((area) => {
        const { main, shift } = labelsFor(area.id, model);
        const teachStep = keySteps[area.id];
        return (
          <button
            key={area.id}
            type="button"
            data-key={area.id}
            data-teach-step={teachStep}
            aria-label={`${main}${shift ? `（SHIFT：${shift}）` : ""}${teachStep !== undefined ? `，第 ${teachStep} 步` : ""}`}
            title={`${main}${shift ? ` · SHIFT ${shift}` : ""}`}
            onPointerDown={() => down(area.id)}
            onPointerUp={(event) => {
              up(area.id);
              event.currentTarget.blur();
            }}
            onPointerCancel={() => up(area.id)}
            onPointerLeave={() => up(area.id)}
            onClick={() => press(area.id)}
            className={cn(
              "real-key",
              area.shape === "key" && "real-key-numeric",
              pressed === area.id && "is-pressed",
              showSteps && teachStep !== undefined && "is-taught",
              tutorial && lastKey === area.id && "is-tutorial",
              highlightKey === area.id && "is-demo"
            )}
            style={{
              left: `${area.cx - area.w / 2}%`,
              top: `${area.cy - area.h / 2}%`,
              width: `${area.w}%`,
              height: `${area.h}%`,
            }}
          />
        );
      })}
    </div>
  );
}
