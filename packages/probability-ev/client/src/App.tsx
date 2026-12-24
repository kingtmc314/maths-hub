import { useState } from 'react';
import { BarChart3, Dices, GitBranch, Globe2, Spade } from 'lucide-react';
import EVDistributionLab from './components/EVDistributionLab';
import Conditional from './components/Conditional';
import Lottery from './components/Lottery';
import Poker from './components/Poker';

export type Language = 'zh' | 'en';
type Module = 'ev' | 'conditional' | 'lottery' | 'poker';

export default function App() {
  const [lang, setLang] = useState<Language>('zh');
  const [module, setModule] = useState<Module>('ev');
  const [visited, setVisited] = useState<Set<Module>>(() => new Set(['ev']));

  function selectModule(next: Module) {
    setModule(next);
    setVisited((previous) => (previous.has(next) ? previous : new Set(previous).add(next)));
  }

  const zh = lang === 'zh';
  const tabs: { id: Module; zh: string; en: string; icon: typeof BarChart3 }[] = [
    { id: 'ev', zh: '期望值與分布', en: 'EV & Distributions', icon: BarChart3 },
    { id: 'conditional', zh: '條件概率樹', en: 'Conditional Tree', icon: GitBranch },
    { id: 'lottery', zh: '六合彩模擬', en: 'Mark Six', icon: Dices },
    { id: 'poker', zh: '撲克概率', en: 'Poker', icon: Spade },
  ];

  return (
    <div className="app-shell" lang={zh ? 'zh-Hant' : 'en'}>
      <header className="topbar">
        <div className="topbar-inner">
          <button
            type="button"
            className="brand"
            onClick={() => selectModule('ev')}
            aria-label={zh ? '回到期望值與分布' : 'Home'}
          >
            <span className="brand-mark">
              <span>p</span>
              <i>∕</i>
              <span>e</span>
            </span>
            <span className="brand-copy">
              <strong>{zh ? '概率與期望值實驗室' : 'Probability & EV Studio'}</strong>
              <small>HKDSE MATHS STUDIO</small>
            </span>
          </button>

          <nav className="desktop-nav" aria-label={zh ? '主要導覽' : 'Main navigation'}>
            {tabs.map(({ id, zh: z, en, icon: Icon }) => (
              <button
                key={id}
                type="button"
                className={`nav-tab ${module === id ? 'active' : ''}`}
                aria-current={module === id ? 'page' : undefined}
                onClick={() => selectModule(id)}
              >
                <Icon size={14} aria-hidden="true" />
                <span>{zh ? z : en}</span>
              </button>
            ))}
          </nav>

          <button
            type="button"
            className="language-btn"
            onClick={() => setLang(zh ? 'en' : 'zh')}
            aria-label={zh ? 'Switch to English' : '切換至繁體中文'}
          >
            <Globe2 size={14} aria-hidden="true" />
            <span>{zh ? 'EN' : '繁中'}</span>
          </button>
        </div>

        <nav className="mobile-nav" aria-label={zh ? '主要導覽' : 'Main navigation'}>
          {tabs.map(({ id, zh: z, en, icon: Icon }) => (
            <button
              key={id}
              type="button"
              className={`nav-tab ${module === id ? 'active' : ''}`}
              onClick={() => selectModule(id)}
            >
              <Icon size={14} aria-hidden="true" />
              <span>{zh ? z : en}</span>
            </button>
          ))}
        </nav>
      </header>

      <main className="main-wrap">
        <div className="module-panel" hidden={module !== 'ev'}>
          <EVDistributionLab lang={lang} />
        </div>
        {visited.has('conditional') && (
          <div className="module-panel" hidden={module !== 'conditional'}>
            <Conditional lang={lang} />
          </div>
        )}
        {visited.has('lottery') && (
          <div className="module-panel" hidden={module !== 'lottery'}>
            <Lottery lang={lang} active={module === 'lottery'} />
          </div>
        )}
        {visited.has('poker') && (
          <div className="module-panel" hidden={module !== 'poker'}>
            <Poker lang={lang} />
          </div>
        )}
      </main>
    </div>
  );
}
