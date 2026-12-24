import { useEffect, useState } from 'react';
import { LanguageProvider, useLang } from './i18n/LanguageContext.jsx';
import { BrandMark, ModuleIcon } from './components/ModuleIcon.jsx';
import { MODULES } from './modules/registry.jsx';

function LanguageSwitch() {
  const { lang, setLang } = useLang();
  return (
    <div
      className="flex shrink-0 items-center rounded-full border border-rule bg-paper-deep/70 p-0.5"
      role="group"
      aria-label="Language / 語言"
    >
      {[
        { id: 'zh', label: '繁中' },
        { id: 'en', label: 'EN' },
      ].map((o) => (
        <button
          key={o.id}
          type="button"
          onClick={() => setLang(o.id)}
          aria-pressed={lang === o.id}
          className={`rounded-full px-2 py-[3px] text-[10.5px] font-semibold transition-colors ${
            lang === o.id ? 'bg-ink text-white' : 'text-graphite hover:text-ink'
          }`}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

function StudioTopbar({ active, onSelect }) {
  const { t } = useLang();
  return (
    <header className="sticky top-0 z-40 flex h-[46px] shrink-0 items-center justify-between gap-2 border-b border-rule bg-white/95 px-2.5 backdrop-blur-md sm:px-3.5">
      {/* Brand */}
      <div className="flex shrink-0 items-center gap-2">
        <BrandMark className="h-7 w-7 shrink-0" />
        <div className="leading-none">
          <div className="font-display text-[13.5px] font-semibold tracking-tight text-ink sm:text-[14.5px]">
            {t('M2 三角學', 'M2 Trig Lab')}
          </div>
          <div className="hidden font-mono text-[8.5px] font-medium uppercase tracking-[0.14em] text-signal xl:block">
            HKDSE M2 STUDIO
          </div>
        </div>
      </div>

      {/* Horizontal Module Tabs */}
      <nav
        aria-label={t('單元導覽', 'Module navigation')}
        className="no-scrollbar flex min-w-0 flex-1 items-center gap-1 overflow-x-auto px-1 md:justify-center"
      >
        {MODULES.map((m, i) => {
          const isActive = i === active;
          return (
            <button
              key={m.id}
              type="button"
              onClick={() => onSelect(i)}
              aria-current={isActive ? 'page' : undefined}
              className={`group flex shrink-0 items-center gap-1.5 rounded-lg border px-2.5 py-1 text-[11.5px] font-semibold transition-all ${
                isActive
                  ? 'border-ink bg-ink text-white shadow-[0_1px_4px_rgba(15,32,39,0.2)]'
                  : 'border-transparent bg-transparent text-graphite hover:border-rule hover:bg-paper hover:text-ink'
              }`}
            >
              <ModuleIcon
                name={m.icon}
                className={`hidden h-3.5 w-3.5 shrink-0 lg:block ${isActive ? 'text-[#5EEAD4]' : 'text-mute group-hover:text-signal'}`}
              />
              <span className={`num text-[9.5px] ${isActive ? 'text-white/65' : 'text-mute'} lg:hidden`}>
                {m.no}
              </span>
              <span className="whitespace-nowrap">{t(m.shortZh, m.shortEn)}</span>
            </button>
          );
        })}
      </nav>

      {/* Right utilities */}
      <div className="flex shrink-0 items-center gap-1.5">
        <LanguageSwitch />
      </div>
    </header>
  );
}

function Shell() {
  const [active, setActive] = useState(0);
  const Current = MODULES[active].Component;

  const select = (i) => {
    setActive(i);
    if (typeof window !== 'undefined' && window.innerWidth < 768) {
      window.scrollTo({ top: 0, behavior: 'auto' });
    }
  };

  useEffect(() => {
    const onKey = (e) => {
      if (e.target && ['INPUT', 'TEXTAREA', 'SELECT'].includes(e.target.tagName)) return;
      if (e.altKey && e.key >= '1' && e.key <= '6') {
        setActive(Number(e.key) - 1);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  return (
    <div className="flex min-h-dvh flex-col md:h-dvh md:overflow-hidden">
      <StudioTopbar active={active} onSelect={select} />
      <main id="main" className="flex min-h-0 flex-1 flex-col p-2 md:p-2.5 lg:p-3">
        <div key={MODULES[active].id} className="flex min-h-0 flex-1 flex-col animate-[fade_220ms_ease-out]">
          <Current />
        </div>
      </main>
    </div>
  );
}

export default function App() {
  return (
    <LanguageProvider>
      <Shell />
    </LanguageProvider>
  );
}
