import { useId } from 'react';

export function Panel({ eyebrow, title, subtitle, right, children, className = '', bodyClassName = 'p-3.5', as: Tag = 'section' }) {
  return (
    <Tag className={`panel ${className}`}>
      {(title || eyebrow || right) && (
        <header className="flex items-start justify-between gap-3 border-b border-rule-soft px-3.5 py-2.5">
          <div className="min-w-0">
            {eyebrow ? <div className="eyebrow mb-0.5">{eyebrow}</div> : null}
            {title ? <h3 className="font-display text-[14.5px] font-semibold leading-tight text-ink">{title}</h3> : null}
            {subtitle ? <p className="mt-0.5 text-[11px] leading-snug text-graphite">{subtitle}</p> : null}
          </div>
          {right ? <div className="shrink-0">{right}</div> : null}
        </header>
      )}
      <div className={bodyClassName}>{children}</div>
    </Tag>
  );
}

export function Toggle({ checked, onChange, label, hint, color = '#0E7C7B', compact = false }) {
  const id = useId();
  return (
    <label
      htmlFor={id}
      className={`group flex cursor-pointer select-none items-center gap-1.5 rounded-md ${
        compact ? 'py-0.5' : 'px-1.5 py-1'
      } transition-colors hover:bg-paper-deep/70`}
    >
      <input id={id} type="checkbox" className="peer sr-only" checked={checked} onChange={(e) => onChange(e.target.checked)} />
      <span
        className="grid h-[14px] w-[14px] shrink-0 place-items-center rounded-[4px] border transition-all"
        style={{
          borderColor: checked ? color : '#C4CED0',
          background: checked ? color : '#fff',
          boxShadow: checked ? `0 0 0 2.5px ${color}18` : 'none',
        }}
      >
        <svg viewBox="0 0 12 12" className={`h-2.5 w-2.5 ${checked ? 'opacity-100' : 'opacity-0'}`} aria-hidden="true">
          <path d="M2 6.2 4.6 8.8 10 3.4" fill="none" stroke="#fff" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      </span>
      <span className="min-w-0 text-[11px] font-medium leading-tight text-ink-soft">
        {label}
        {hint ? <span className="ml-1 text-[10px] text-mute">{hint}</span> : null}
      </span>
    </label>
  );
}

export function Segmented({ options, value, onChange, size = 'md', className = '' }) {
  const pad = size === 'sm' ? 'px-2 py-0.5 text-[10.5px]' : 'px-2.5 py-1 text-[11.5px]';
  return (
    <div className={`inline-flex flex-wrap items-center rounded-lg border border-rule bg-paper-deep/65 p-0.5 ${className}`}>
      {options.map((o) => {
        const active = o.value === value;
        return (
          <button
            key={o.value}
            type="button"
            onClick={() => onChange(o.value)}
            aria-pressed={active}
            className={`whitespace-nowrap rounded-[6px] font-semibold transition-all ${pad} ${
              active ? 'bg-white text-ink shadow-[0_1px_3px_rgba(15,32,39,0.12)]' : 'text-graphite hover:text-ink'
            }`}
            style={active && o.color ? { color: o.color } : undefined}
          >
            {o.label}
          </button>
        );
      })}
    </div>
  );
}

export function Readout({ label, value, sub, accent = '#0E7C7B', className = '' }) {
  return (
    <div className={`rounded-lg border border-rule-soft bg-white px-2.5 py-1.5 ${className}`}>
      <div className="eyebrow mb-0.5 text-[9px]">{label}</div>
      <div className="num text-[14.5px] font-semibold leading-tight" style={{ color: accent }}>
        {value}
      </div>
      {sub ? <div className="mt-0.5 text-[10px] leading-tight text-mute">{sub}</div> : null}
    </div>
  );
}

export function Stat({ label, value, sub, color = '#0F2027' }) {
  return (
    <div className="flex flex-col gap-0.5 border-l-2 pl-2" style={{ borderColor: color }}>
      <span className="text-[9.5px] font-semibold uppercase tracking-wide text-mute">{label}</span>
      <span className="num text-[12.5px] font-semibold leading-tight" style={{ color }}>
        {value}
      </span>
      {sub ? <span className="num text-[9.5px] leading-tight text-graphite">{sub}</span> : null}
    </div>
  );
}

export function PitfallCard({ title, items, tone = 'amber' }) {
  const palette =
    tone === 'amber'
      ? { bg: '#FFF9EE', border: '#F2DFC0', accent: '#B45309' }
      : { bg: '#FDF2F4', border: '#F5D3DB', accent: '#BE185D' };
  return (
    <div className="rounded-lg border px-3 py-2.5" style={{ background: palette.bg, borderColor: palette.border }}>
      <div className="mb-1.5 flex items-center gap-1.5">
        <svg viewBox="0 0 16 16" className="h-3.5 w-3.5 shrink-0" aria-hidden="true">
          <path d="M8 1.8 15 14H1L8 1.8Z" fill="none" stroke={palette.accent} strokeWidth="1.3" strokeLinejoin="round" />
          <path d="M8 6v3.6" stroke={palette.accent} strokeWidth="1.4" strokeLinecap="round" />
          <circle cx="8" cy="11.9" r="0.8" fill={palette.accent} />
        </svg>
        <span className="text-[11px] font-bold" style={{ color: palette.accent }}>
          {title}
        </span>
      </div>
      <ul className="space-y-1.5">
        {items.map((it, i) => (
          <li key={i} className="flex gap-1.5 text-[11px] leading-relaxed text-ink-soft">
            <span className="mt-[7px] h-[3.5px] w-[3.5px] shrink-0 rounded-full" style={{ background: palette.accent }} />
            <span className="min-w-0">{it}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

export function StepNav({ step, total, onPrev, onNext, onReset, prevLabel, nextLabel, resetLabel, doneLabel }) {
  return (
    <div className="flex shrink-0 items-center gap-1.5">
      <button
        type="button"
        onClick={onReset}
        className="rounded-md border border-rule bg-white px-2 py-1 text-[10.5px] font-medium text-graphite transition-colors hover:border-ink/30 hover:text-ink"
      >
        {resetLabel}
      </button>
      <div className="mx-0.5 hidden items-center gap-1 sm:flex">
        {Array.from({ length: total }, (_, i) => (
          <span
            key={i}
            className="h-1.5 rounded-full transition-all"
            style={{
              width: i === step ? 14 : 5,
              background: i <= step ? '#0E7C7B' : '#DDE3E6',
            }}
          />
        ))}
      </div>
      <button
        type="button"
        onClick={onPrev}
        disabled={step === 0}
        className="rounded-md border border-rule bg-white px-2 py-1 text-[10.5px] font-medium text-graphite transition-colors hover:border-ink/30 hover:text-ink disabled:cursor-not-allowed disabled:opacity-35"
      >
        {prevLabel}
      </button>
      <button
        type="button"
        onClick={onNext}
        disabled={step >= total - 1}
        className="rounded-md bg-ink px-2.5 py-1 text-[10.5px] font-semibold text-white transition-colors hover:bg-ink-soft disabled:cursor-not-allowed disabled:opacity-35"
      >
        {step >= total - 1 ? doneLabel : nextLabel}
      </button>
    </div>
  );
}
