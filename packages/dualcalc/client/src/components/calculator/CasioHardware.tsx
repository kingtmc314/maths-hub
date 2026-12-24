import { useEffect, useRef, useState, type CSSProperties } from "react";
import { KEY_BY_ID } from "@/data/keypad";
import type { Calculator } from "@/engine/calculator";
import type { ModelId } from "@/engine/types";
import { cn } from "@/lib/utils";
import { CalculatorScreen } from "./Display";

type KeyShape = "ctrl" | "pill" | "num";

interface RectPct {
  left: number;
  top: number;
  width: number;
  height: number;
}

interface KeyBox extends RectPct {
  id: string;
  shape: KeyShape;
}

interface ModelHardwareSpec {
  src: string;
  alt: string;
  width: number;
  height: number;
  lcd: RectPct;
  replay: RectPct;
  keys: KeyBox[];
}

const k = (id: string, left: number, top: number, width: number, height: number, shape: KeyShape): KeyBox => ({
  id,
  left,
  top,
  width,
  height,
  shape,
});

// Pixel-calibrated directly from client/public/models/fx-50FHII-face.png (392 × 792)
// and client/public/models/fx-3650PII-face.png (579 × 1170) via connected-component analysis
// and verified on overlaid calibration renders.
export const HARDWARE_SPECS: Record<ModelId, ModelHardwareSpec> = {
  "fx-50FHII": {
    src: "./models/fx-50FHII-face.png",
    alt: "CASIO fx-50FH II 原裝實機正面",
    width: 392,
    height: 792,
    lcd: { left: 12.63, top: 15.10, width: 74.74, height: 14.48 },
    replay: { left: 38.01, top: 36.11, width: 24.24, height: 10.86 },
    keys: [
      // Row 1: Control pebbles
      k("shift",  9.95, 35.98, 11.22, 4.67, "ctrl"),
      k("alpha", 23.47, 36.87, 11.22, 4.67, "ctrl"),
      k("mode",  65.56, 36.74, 11.22, 4.67, "ctrl"),
      k("on",    79.08, 35.73, 11.22, 4.67, "ctrl"),
      // Row 2: Prog, FMLA, x⁻¹, x³
      k("prog",   9.44, 44.57, 11.99, 3.79, "pill"),
      k("fmla",  22.96, 44.57, 11.99, 3.79, "pill"),
      k("xinv",  65.56, 44.32, 11.74, 3.85, "pill"),
      k("xcube", 79.08, 44.32, 11.74, 3.79, "pill"),
      // Row 3: a b/c, √, x², ^, log, ln
      k("frac",   10.71, 50.25, 11.48, 3.66, "pill"),
      k("sqrt",   23.98, 50.25, 11.74, 3.66, "pill"),
      k("square", 37.50, 50.13, 11.74, 3.72, "pill"),
      k("pow",    51.02, 50.13, 11.74, 3.66, "pill"),
      k("log",    64.54, 50.13, 11.74, 3.66, "pill"),
      k("ln",     78.06, 50.00, 11.74, 3.72, "pill"),
      // Row 4: (-), °′″, hyp, sin, cos, tan
      k("neg", 10.71, 55.93, 11.48, 3.72, "pill"),
      k("dms", 23.98, 55.93, 11.74, 3.66, "pill"),
      k("hyp", 37.50, 55.93, 11.74, 3.66, "pill"),
      k("sin", 51.02, 55.93, 11.74, 3.60, "pill"),
      k("cos", 64.54, 55.81, 11.74, 3.66, "pill"),
      k("tan", 78.06, 55.81, 11.74, 3.66, "pill"),
      // Row 5: RCL, ENG, (, ), ,, M+
      k("rcl",    10.46, 61.74, 11.99, 3.66, "pill"),
      k("eng",    23.98, 61.74, 11.99, 3.66, "pill"),
      k("lparen", 37.50, 61.62, 11.74, 3.72, "pill"),
      k("rparen", 51.02, 61.62, 11.74, 3.66, "pill"),
      k("comma",  64.54, 61.62, 11.74, 3.66, "pill"),
      k("mplus",  78.06, 61.49, 11.74, 3.72, "pill"),
      // Numeric Row 1: 7, 8, 9, DEL, AC
      k("7",   10.46, 67.68, 14.29, 4.99, "num"),
      k("8",   26.79, 67.68, 14.29, 4.95, "num"),
      k("9",   43.11, 67.55, 14.29, 4.99, "num"),
      k("del", 59.44, 67.55, 14.29, 4.99, "num"),
      k("ac",  75.77, 67.42, 14.03, 4.99, "num"),
      // Numeric Row 2: 4, 5, 6, ×, ÷
      k("4",   10.71, 74.62, 14.03, 4.99, "num"),
      k("5",   26.79, 74.62, 14.29, 4.99, "num"),
      k("6",   43.11, 74.50, 14.29, 5.05, "num"),
      k("mul", 59.44, 74.50, 14.29, 4.99, "num"),
      k("div", 75.51, 74.50, 14.29, 4.99, "num"),
      // Numeric Row 3: 1, 2, 3, +, −
      k("1",   10.71, 81.57, 14.03, 4.99, "num"),
      k("2",   26.79, 81.57, 14.29, 4.99, "num"),
      k("3",   43.11, 81.57, 14.29, 4.95, "num"),
      k("add", 59.44, 81.44, 14.29, 4.99, "num"),
      k("sub", 75.77, 81.31, 14.29, 5.05, "num"),
      // Numeric Row 4: 0, ., EXP, Ans, EXE
      k("0",   10.71, 88.51, 14.29, 4.99, "num"),
      k("dot", 26.79, 88.51, 14.29, 4.99, "num"),
      k("exp", 43.11, 88.51, 14.29, 4.95, "num"),
      k("ans", 59.44, 88.38, 14.29, 4.99, "num"),
      k("exe", 75.77, 88.38, 14.29, 4.95, "num"),
    ],
  },
  "fx-3650PII": {
    src: "./models/fx-3650PII-face.png",
    alt: "CASIO fx-3650P II 原裝實機正面",
    width: 579,
    height: 1170,
    lcd: { left: 12.78, top: 15.08, width: 74.61, height: 14.52 },
    replay: { left: 38.00, top: 36.07, width: 24.18, height: 10.94 },
    keys: [
      // Row 1: Control pebbles
      k("shift",  9.85, 35.90, 11.23, 4.79, "ctrl"),
      k("alpha", 23.49, 36.84, 11.23, 4.74, "ctrl"),
      k("mode",  65.46, 36.75, 11.23, 4.74, "ctrl"),
      k("on",    79.28, 35.73, 11.05, 4.79, "ctrl"),
      // Row 2: Prog, ∫dx, x⁻¹, x³
      k("prog",   9.67, 44.44, 11.57, 3.93, "pill"),
      k("fmla",  23.14, 44.44, 11.74, 3.93, "pill"),
      k("xinv",  65.63, 44.36, 11.57, 3.93, "pill"),
      k("xcube", 79.10, 44.27, 11.57, 3.93, "pill"),
      // Row 3: a b/c, √, x², ^, log, ln
      k("frac",   10.71, 50.26, 11.57, 3.59, "pill"),
      k("sqrt",   24.18, 50.17, 11.57, 3.59, "pill"),
      k("square", 37.65, 50.17, 11.57, 3.59, "pill"),
      k("pow",    51.12, 50.09, 11.74, 3.59, "pill"),
      k("log",    64.59, 50.09, 11.74, 3.59, "pill"),
      k("ln",     78.07, 50.00, 11.57, 3.64, "pill"),
      // Row 4: (-), °′″, hyp, sin, cos, tan
      k("neg", 10.71, 55.98, 11.57, 3.64, "pill"),
      k("dms", 24.18, 55.90, 11.57, 3.64, "pill"),
      k("hyp", 37.65, 55.90, 11.57, 3.59, "pill"),
      k("sin", 51.12, 55.81, 11.74, 3.64, "pill"),
      k("cos", 64.59, 55.81, 11.74, 3.59, "pill"),
      k("tan", 78.07, 55.73, 11.74, 3.64, "pill"),
      // Row 5: RCL, ENG, (, ), ,, M+
      k("rcl",    10.71, 61.71, 11.57, 3.64, "pill"),
      k("eng",    24.18, 61.62, 11.57, 3.64, "pill"),
      k("lparen", 37.65, 61.62, 11.74, 3.64, "pill"),
      k("rparen", 51.12, 61.54, 11.74, 3.64, "pill"),
      k("comma",  64.59, 61.54, 11.74, 3.64, "pill"),
      k("mplus",  78.07, 61.45, 11.74, 3.64, "pill"),
      // Numeric Row 1: 7, 8, 9, DEL, AC
      k("7",   10.71, 67.61, 14.16, 4.98, "num"),
      k("8",   26.94, 67.61, 14.16, 4.96, "num"),
      k("9",   43.18, 67.52, 14.16, 4.98, "num"),
      k("del", 59.41, 67.52, 14.16, 4.96, "num"),
      k("ac",  75.65, 67.44, 14.16, 4.98, "num"),
      // Numeric Row 2: 4, 5, 6, ×, ÷
      k("4",   10.71, 74.62, 14.16, 4.98, "num"),
      k("5",   26.94, 74.62, 14.16, 4.96, "num"),
      k("6",   43.18, 74.53, 14.16, 4.96, "num"),
      k("mul", 59.41, 74.44, 14.16, 4.98, "num"),
      k("div", 75.65, 74.44, 14.16, 4.96, "num"),
      // Numeric Row 3: 1, 2, 3, +, −
      k("1",   10.71, 81.54, 14.16, 4.96, "num"),
      k("2",   26.94, 81.54, 14.16, 4.96, "num"),
      k("3",   43.18, 81.45, 14.16, 4.96, "num"),
      k("add", 59.41, 81.45, 14.16, 4.96, "num"),
      k("sub", 75.65, 81.37, 14.16, 4.96, "num"),
      // Numeric Row 4: 0, ., EXP, Ans, EXE
      k("0",   10.71, 88.55, 14.16, 4.96, "num"),
      k("dot", 26.94, 88.46, 14.16, 4.96, "num"),
      k("exp", 43.18, 88.46, 14.16, 4.96, "num"),
      k("ans", 59.41, 88.38, 14.16, 4.96, "num"),
      k("exe", 75.65, 88.29, 14.16, 4.96, "num"),
    ],
  },
};

interface ReplayWedgeSpec {
  id: "up" | "down" | "left" | "right";
  label: string;
  box: RectPct;
  clipPath: string;
  badgePos: { left: string; top: string };
}

const REPLAY_WEDGES: ReplayWedgeSpec[] = [
  {
    id: "up",
    label: "REPLAY ▲",
    box: { left: 16, top: 0, width: 68, height: 36 },
    clipPath: "polygon(0% 0%, 100% 0%, 76% 100%, 24% 100%)",
    badgePos: { left: "50%", top: "4%" },
  },
  {
    id: "down",
    label: "REPLAY ▼",
    box: { left: 16, top: 64, width: 68, height: 36 },
    clipPath: "polygon(24% 0%, 76% 0%, 100% 100%, 0% 100%)",
    badgePos: { left: "50%", top: "92%" },
  },
  {
    id: "left",
    label: "REPLAY ◀",
    box: { left: 0, top: 16, width: 36, height: 68 },
    clipPath: "polygon(0% 0%, 100% 24%, 100% 76%, 0% 100%)",
    badgePos: { left: "6%", top: "50%" },
  },
  {
    id: "right",
    label: "REPLAY ▶",
    box: { left: 64, top: 16, width: 36, height: 68 },
    clipPath: "polygon(0% 24%, 100% 0%, 100% 100%, 0% 76%)",
    badgePos: { left: "94%", top: "50%" },
  },
];

const MEMORY_KEY_IDS: Record<string, string> = {
  neg: "A",
  dms: "B",
  hyp: "C",
  sin: "D",
  cos: "E",
  tan: "F",
  rparen: "X",
  comma: "Y",
  mplus: "M",
};

function keyMeta(id: string, model: ModelId) {
  const def = KEY_BY_ID.get(id);
  let main = def?.main ?? id.toUpperCase();
  let shift = def?.shift;
  let alpha = def?.alpha;
  if (id === "fmla") {
    main = model === "fx-3650PII" ? "∫dx" : "FMLA";
    shift = model === "fx-3650PII" ? "d/dx" : "LOOK";
  }
  if (model === "fx-3650PII" && (id === "7" || id === "8")) {
    shift = undefined;
  }
  const parts = [main];
  if (shift) parts.push(`SHIFT: ${shift}`);
  if (alpha) parts.push(`ALPHA: ${alpha}`);
  return { main, shift, alpha, tooltip: parts.join(" · ") };
}

function playKeyClick(enabled: boolean) {
  if (!enabled || typeof window === "undefined") return;
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = (playKeyClick as unknown as { _ctx?: AudioContext })._ctx ?? new AudioCtx();
    (playKeyClick as unknown as { _ctx?: AudioContext })._ctx = ctx;
    if (ctx.state === "suspended") ctx.resume().catch(() => {});
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = "triangle";
    osc.frequency.setValueAtTime(920, ctx.currentTime);
    osc.frequency.exponentialRampToValueAtTime(280, ctx.currentTime + 0.022);
    gain.gain.setValueAtTime(0.035, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + 0.025);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.026);
  } catch {
    // Audio is optional
  }
}

export function CasioHardware({
  calc,
  teachingMode = false,
  lastKey = null,
  keySteps = {},
  highlightKey = null,
  onKeyPress,
}: {
  calc: Calculator;
  teachingMode?: boolean;
  lastKey?: string | null;
  keySteps?: Record<string, number>;
  highlightKey?: string | null;
  onKeyPress?: (id: string) => void;
}) {
  const s = calc.state;
  const model = s.model;
  const is3650 = model === "fx-3650PII";
  const spec = HARDWARE_SPECS[model];

  const [pressed, setPressed] = useState<string | null>(null);
  const timerRef = useRef<number | null>(null);
  const pointerDownId = useRef<string | null>(null);

  const flash = (id: string, ms = 180) => {
    setPressed(id);
    if (timerRef.current) window.clearTimeout(timerRef.current);
    timerRef.current = window.setTimeout(() => setPressed(null), ms);
  };

  useEffect(() => {
    const onKey = (ev: Event) => {
      const id = (ev as CustomEvent<{ id?: string }>).detail?.id;
      if (id) flash(id, 210);
    };
    window.addEventListener("dualcalc:keypress", onKey);
    return () => {
      window.removeEventListener("dualcalc:keypress", onKey);
      if (timerRef.current) window.clearTimeout(timerRef.current);
    };
  }, []);

  const handleDown = (id: string) => {
    pointerDownId.current = id;
    if (timerRef.current) window.clearTimeout(timerRef.current);
    setPressed(id);
  };

  const handleUp = (id: string) => {
    if (pointerDownId.current !== id) return;
    pointerDownId.current = null;
    flash(id, 130);
  };

  const trigger = (id: string) => {
    playKeyClick(s.sound);
    if (pointerDownId.current !== id) flash(id, 180);
    calc.press(id);
    onKeyPress?.(id);
  };

  const frameStyle = {
    "--casio-w": spec.width,
    "--casio-h": spec.height,
    "--casio-ar": spec.width / spec.height,
  } as CSSProperties;

  return (
    <div className="casio-stage flex min-h-0 w-full flex-1 items-center justify-center">
      <div
        className="casio-photo-frame"
        style={frameStyle}
        data-model={model}
        aria-label={is3650 ? "CASIO fx-3650P II Hardware" : "CASIO fx-50FH II Hardware"}
      >
        {/* 1. Authentic high-resolution Casio photograph (locked 1:1 to frame aspect ratio) */}
        <img
          src={spec.src}
          alt={spec.alt}
          width={spec.width}
          height={spec.height}
          draggable={false}
          className="pointer-events-none absolute inset-0 block h-full w-full select-none"
        />

        {/* 2. Live recessed Casio LCD positioned inside the exact inner glass cavity */}
        <div
          className="casio-lcd-mount"
          style={{
            left: `${spec.lcd.left}%`,
            top: `${spec.lcd.top}%`,
            width: `${spec.lcd.width}%`,
            height: `${spec.lcd.height}%`,
          }}
        >
          <CalculatorScreen key={model} calc={calc} />
        </div>

        {/* 3. Circular 4-Way REPLAY Disc Hitboxes (UP / DOWN / LEFT / RIGHT) */}
        <div
          className="pointer-events-none absolute z-20"
          style={{
            left: `${spec.replay.left}%`,
            top: `${spec.replay.top}%`,
            width: `${spec.replay.width}%`,
            height: `${spec.replay.height}%`,
          }}
        >
          <div className="pointer-events-none absolute inset-0 overflow-hidden rounded-full">
            {REPLAY_WEDGES.map((wedge) => {
              const isPressed = pressed === wedge.id;
              const isLastTaught = teachingMode && lastKey === wedge.id;
              const isTaught = teachingMode && keySteps[wedge.id] !== undefined && !isLastTaught;
              const isDemoTarget = highlightKey === wedge.id;
              return (
                <button
                  key={wedge.id}
                  type="button"
                  data-key={wedge.id}
                  data-teach-step={teachingMode ? keySteps[wedge.id] : undefined}
                  aria-label={wedge.label}
                  title={wedge.label}
                  onPointerDown={() => handleDown(wedge.id)}
                  onPointerUp={(ev) => {
                    handleUp(wedge.id);
                    ev.currentTarget.blur();
                  }}
                  onPointerCancel={() => handleUp(wedge.id)}
                  onPointerLeave={() => handleUp(wedge.id)}
                  onClick={() => trigger(wedge.id)}
                  className={cn(
                    "casio-replay-wedge pointer-events-auto",
                    isPressed && "is-pressed",
                    isTaught && "is-taught",
                    isLastTaught && "is-last-taught",
                    isDemoTarget && "is-hint"
                  )}
                  style={{
                    left: `${wedge.box.left}%`,
                    top: `${wedge.box.top}%`,
                    width: `${wedge.box.width}%`,
                    height: `${wedge.box.height}%`,
                    clipPath: wedge.clipPath,
                  }}
                />
              );
            })}
          </div>

          {/* Unclipped step badges for REPLAY directions in Teaching Mode */}
          {teachingMode &&
            REPLAY_WEDGES.map((wedge) => {
              const stepNum = keySteps[wedge.id];
              if (stepNum === undefined) return null;
              const isLastTaught = lastKey === wedge.id;
              return (
                <span
                  key={`badge-${wedge.id}`}
                  className={cn("casio-step-badge", isLastTaught && "is-latest")}
                  style={{
                    left: wedge.badgePos.left,
                    top: wedge.badgePos.top,
                    right: "auto",
                    transform: "translate(-50%, -50%)",
                  }}
                >
                  {stepNum}
                </span>
              );
            })}
        </div>

        {/* 4. All 46 Calibrated Physical Keycap Hitboxes */}
        <div className="pointer-events-none absolute inset-0 z-20">
          {spec.keys.map((box) => {
            const meta = keyMeta(box.id, model);
            const isPressed = pressed === box.id;
            const stepNum = teachingMode ? keySteps[box.id] : undefined;
            const isLastTaught = teachingMode && lastKey === box.id;
            const isTaught = stepNum !== undefined && !isLastTaught;
            const isDemoTarget = highlightKey === box.id;
            const isShiftArmed = s.shift && box.id === "shift";
            const isAlphaArmed = s.alpha && box.id === "alpha";
            const memVar = MEMORY_KEY_IDS[box.id];
            const isMemWaiting =
              (s.pendingStore || s.pendingRecall) &&
              Boolean(memVar && (!is3650 || !/^[EF]$/.test(memVar)));

            return (
              <button
                key={box.id}
                type="button"
                data-key={box.id}
                data-teach-step={stepNum}
                aria-label={`${meta.tooltip}${stepNum !== undefined ? ` (第 ${stepNum} 步)` : ""}`}
                title={meta.tooltip}
                onPointerDown={() => handleDown(box.id)}
                onPointerUp={(ev) => {
                  handleUp(box.id);
                  ev.currentTarget.blur();
                }}
                onPointerCancel={() => handleUp(box.id)}
                onPointerLeave={() => handleUp(box.id)}
                onClick={() => trigger(box.id)}
                className={cn(
                  "casio-key pointer-events-auto",
                  box.shape === "ctrl" && "casio-key-ctrl",
                  box.shape === "pill" && "casio-key-pill",
                  box.shape === "num" && "casio-key-num",
                  isPressed && "is-pressed",
                  isShiftArmed && "is-shift-armed",
                  isAlphaArmed && "is-alpha-armed",
                  isMemWaiting && "is-mem-target",
                  isTaught && "is-taught",
                  isLastTaught && "is-last-taught",
                  isDemoTarget && "is-hint"
                )}
                style={{
                  left: `${box.left}%`,
                  top: `${box.top}%`,
                  width: `${box.width}%`,
                  height: `${box.height}%`,
                }}
              >
                {stepNum !== undefined && (
                  <span className={cn("casio-step-badge", isLastTaught && "is-latest")}>
                    {stepNum}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}
