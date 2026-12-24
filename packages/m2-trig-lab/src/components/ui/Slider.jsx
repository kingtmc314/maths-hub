import { useEffect, useId, useRef, useState } from 'react';
import { clamp } from '../../lib/format.js';

export function Slider({
  label,
  hint,
  value,
  min,
  max,
  step,
  onChange,
  display,
  accent = '#0E7C7B',
  marks,
  ariaLabel,
  className = '',
}) {
  const id = useId();
  const pct = clamp(((value - min) / (max - min)) * 100, 0, 100);
  return (
    <div className={className}>
      <div className="mb-0.5 flex items-baseline justify-between gap-2">
        <label htmlFor={id} className="truncate text-[11.5px] font-semibold leading-tight text-ink-soft">
          {label}
          {hint ? <span className="ml-1 font-normal text-[10px] text-mute">{hint}</span> : null}
        </label>
        <span className="num shrink-0 text-[11.5px] font-semibold tabular-nums text-ink">
          {display ?? value}
        </span>
      </div>
      <input
        id={id}
        type="range"
        className="m2-range"
        min={min}
        max={max}
        step={step}
        value={value}
        aria-label={ariaLabel || label}
        onChange={(e) => onChange(Number(e.target.value))}
        style={{ '--fill': `${pct}%`, '--range-color': accent }}
      />
      {marks ? (
        <div className="num -mt-1 flex justify-between text-[9px] text-mute">
          {marks.map((m) => (
            <span key={m}>{m}</span>
          ))}
        </div>
      ) : null}
    </div>
  );
}

export function NumberField({
  label,
  value,
  onChange,
  min = -Infinity,
  max = Infinity,
  step = 0.1,
  suffix,
  accent = '#0E7C7B',
}) {
  const [text, setText] = useState(String(value));
  const focused = useRef(false);

  useEffect(() => {
    if (!focused.current) setText(String(value));
  }, [value]);

  const commit = (raw) => {
    const n = Number(raw);
    if (Number.isFinite(n)) onChange(clamp(n, min, max));
    else setText(String(value));
  };

  return (
    <label className="flex w-full items-center justify-end gap-1.5">
      {label ? <span className="shrink-0 text-[10.5px] font-medium text-graphite">{label}</span> : null}
      <span className="flex w-[86px] shrink-0 items-center gap-1 rounded-md border border-rule bg-white px-1.5 py-0.5 focus-within:border-signal">
        <input
          type="number"
          className="num w-full min-w-0 bg-transparent text-[11.5px] font-semibold text-ink outline-none"
          value={text}
          step={step}
          min={Number.isFinite(min) ? min : undefined}
          max={Number.isFinite(max) ? max : undefined}
          onFocus={() => {
            focused.current = true;
          }}
          onChange={(e) => {
            setText(e.target.value);
            const n = Number(e.target.value);
            if (e.target.value !== '' && Number.isFinite(n) && n >= min && n <= max) onChange(n);
          }}
          onBlur={(e) => {
            focused.current = false;
            commit(e.target.value);
          }}
          onKeyDown={(e) => {
            if (e.key === 'Enter') e.currentTarget.blur();
          }}
          style={{ accentColor: accent }}
        />
        {suffix ? <span className="num shrink-0 text-[9.5px] text-mute">{suffix}</span> : null}
      </span>
    </label>
  );
}
