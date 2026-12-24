export function StudioGrid({ children, className = '' }) {
  return (
    <div
      className={`grid flex-1 min-h-0 grid-cols-1 gap-2.5 md:grid-cols-[minmax(0,1fr)_326px] lg:grid-cols-[minmax(0,1fr)_368px] xl:grid-cols-[minmax(0,1.25fr)_406px] ${className}`}
    >
      {children}
    </div>
  );
}

export function StagePane({ header, footer, children, className = '', bodyClassName = 'p-2 sm:p-2.5' }) {
  return (
    <section
      className={`flex min-h-0 flex-col overflow-hidden rounded-xl border border-rule bg-white shadow-[var(--shadow-panel)] ${className}`}
    >
      {header ? (
        <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-b border-rule-soft bg-paper/60 px-3 py-1.5">
          {header}
        </div>
      ) : null}
      <div className={`flex min-h-0 flex-1 flex-col ${bodyClassName}`}>{children}</div>
      {footer ? (
        <div className="shrink-0 border-t border-rule-soft bg-paper/50 px-3 py-2">{footer}</div>
      ) : null}
    </section>
  );
}

export function InspectorPane({ tabs, activeTab, onTabChange, children, className = '', topExtra = null }) {
  return (
    <aside
      className={`flex min-h-0 flex-col overflow-hidden rounded-xl border border-rule bg-white shadow-[var(--shadow-panel)] ${className}`}
    >
      {tabs && tabs.length ? (
        <div className="flex shrink-0 items-center gap-1 border-b border-rule-soft bg-paper/70 px-2 py-1.5" role="tablist">
          {tabs.map((tab) => {
            const active = tab.id === activeTab;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => onTabChange(tab.id)}
                className={`flex flex-1 items-center justify-center gap-1.5 rounded-lg px-2 py-1.5 text-[11px] font-semibold transition-all ${
                  active
                    ? 'bg-ink text-white shadow-[0_1px_3px_rgba(15,32,39,0.2)]'
                    : 'text-graphite hover:bg-white/80 hover:text-ink'
                }`}
              >
                {tab.dotColor ? (
                  <span
                    className="h-1.5 w-1.5 shrink-0 rounded-full"
                    style={{ background: active ? '#5EEAD4' : tab.dotColor }}
                  />
                ) : null}
                <span className="truncate">{tab.label}</span>
                {tab.badge !== undefined && tab.badge !== null ? (
                  <span
                    className={`num rounded-full px-1.5 py-0.2 text-[9px] ${
                      active ? 'bg-white/20 text-white' : 'bg-rule-soft text-graphite'
                    }`}
                  >
                    {tab.badge}
                  </span>
                ) : null}
              </button>
            );
          })}
        </div>
      ) : null}
      {topExtra ? <div className="shrink-0 border-b border-rule-soft bg-paper/40 px-3 py-2">{topExtra}</div> : null}
      <div className="thin-scroll min-h-0 flex-1 space-y-2.5 overflow-y-auto p-3">{children}</div>
    </aside>
  );
}

export function IntuitionTip({ title, children, tone = 'teal' }) {
  const styles =
    tone === 'blue'
      ? { bg: '#F0F6FF', border: '#CBE0FE', accent: '#1D4ED8' }
      : tone === 'amber'
        ? { bg: '#FFF9EE', border: '#F2DFC0', accent: '#B45309' }
        : tone === 'violet'
          ? { bg: '#F5F2FF', border: '#DDD3FF', accent: '#6D4AFF' }
          : { bg: '#EDF8F6', border: '#BFE4DF', accent: '#0E7C7B' };
  return (
    <div
      className="rounded-lg border px-2.5 py-2"
      style={{ background: styles.bg, borderColor: styles.border }}
    >
      {title ? (
        <div className="mb-0.5 flex items-center gap-1.5 text-[10.5px] font-bold" style={{ color: styles.accent }}>
          <span className="inline-block h-1.5 w-1.5 rounded-full" style={{ background: styles.accent }} />
          {title}
        </div>
      ) : null}
      <div className="text-[11px] leading-relaxed text-ink-soft">{children}</div>
    </div>
  );
}

export function KpiPill({ label, value, sub, color = '#0E7C7B', className = '' }) {
  return (
    <div
      className={`min-w-0 rounded-lg border border-rule-soft bg-white px-2.5 py-1.5 ${className}`}
      style={{ borderLeftWidth: 3, borderLeftColor: color }}
    >
      <div className="truncate text-[9.5px] font-semibold uppercase tracking-wider text-mute">{label}</div>
      <div className="num mt-0.5 truncate text-[12.5px] font-semibold leading-tight text-ink">{value}</div>
      {sub ? <div className="num truncate text-[9.5px] text-graphite">{sub}</div> : null}
    </div>
  );
}
