import { useEffect, useState } from 'react';
import { BookOpen, Calculator, GitBranch, Layers3, Sigma } from 'lucide-react';
import { LangProvider, useLang } from './contexts/LangContext';
import CalculatorTab from './pages/CalculatorTab';
import ScenarioWizardTab, { type WizardPresetId } from './pages/ScenarioWizardTab';
import ConditionalBayesTab, { type ProbSubMode } from './pages/ConditionalBayesTab';
import FormulasTab, { type FormulaPortal } from './pages/FormulasTab';

type Tab = 'calc' | 'wizard' | 'bayes' | 'formulas';
const VALID_TABS: Tab[] = ['calc', 'wizard', 'bayes', 'formulas'];

function readHashTab(): Tab {
  const hash = window.location.hash.slice(1) as Tab;
  return VALID_TABS.includes(hash) ? hash : 'calc';
}

function StudioApp() {
  const { lang, toggleLang } = useLang();
  const tr = (zh: string, en: string) => (lang === 'zh' ? zh : en);

  const [tab, setTab] = useState<Tab>(readHashTab);
  const [incomingExpr, setIncomingExpr] = useState<{ expr: string; nonce: number } | undefined>(undefined);
  const [incomingPreset, setIncomingPreset] = useState<{ id: WizardPresetId; nonce: number } | undefined>(undefined);
  const [incomingProbMode, setIncomingProbMode] = useState<{ mode: ProbSubMode; nonce: number } | undefined>(undefined);

  useEffect(() => {
    const onHash = () => setTab(readHashTab());
    window.addEventListener('hashchange', onHash);
    return () => window.removeEventListener('hashchange', onHash);
  }, []);

  const go = (next: Tab) => {
    setTab(next);
    if (window.location.hash !== `#${next}`) {
      window.history.replaceState(null, '', `#${next}`);
    }
  };

  const handlePortal = (portal: FormulaPortal) => {
    const nonce = Date.now();
    if (portal.tab === 'calc') {
      setIncomingExpr({ expr: portal.expr, nonce });
      go('calc');
    } else if (portal.tab === 'wizard') {
      setIncomingPreset({ id: portal.preset, nonce });
      go('wizard');
    } else {
      setIncomingProbMode({ mode: portal.mode, nonce });
      go('bayes');
    }
  };

  const tabs: { id: Tab; label: string; Icon: typeof Calculator }[] = [
    { id: 'calc', label: tr('計數計算器', 'Calculator'), Icon: Calculator },
    { id: 'wizard', label: tr('情境精靈', 'Scenario Wizard'), Icon: Layers3 },
    { id: 'bayes', label: tr('條件概率與貝葉斯', 'Conditional & Bayes'), Icon: GitBranch },
    { id: 'formulas', label: tr('公式', 'Formulas'), Icon: BookOpen },
  ];

  return (
    <div className="studio-shell">
      <header className="studio-header">
        <button
          type="button"
          className="studio-brand"
          onClick={() => go('calc')}
          aria-label={tr('HKDSE 排列組合與概率工作室', 'HKDSE P&C & Probability Studio')}
        >
          <span className="studio-logo" aria-hidden="true">
            <Sigma size={16} strokeWidth={2.5} />
          </span>
          <span className="studio-brand-text">
            <strong>{tr('HKDSE 排列組合與概率', 'HKDSE P&C & Prob')}</strong>
          </span>
        </button>

        <nav className="studio-tabs" aria-label={tr('功能分頁', 'Studio tabs')}>
          {tabs.map(({ id, label, Icon }) => (
            <button
              key={id}
              type="button"
              className={`studio-tab ${tab === id ? 'active' : ''}`}
              aria-current={tab === id ? 'page' : undefined}
              onClick={() => go(id)}
            >
              <Icon size={14} aria-hidden="true" />
              <span>{label}</span>
            </button>
          ))}
        </nav>

        <button
          type="button"
          className="studio-lang-btn"
          onClick={toggleLang}
          aria-label={tr('Switch to English', '切換至繁體中文')}
        >
          {lang === 'zh' ? '繁中 / EN' : 'EN / 繁中'}
        </button>
      </header>

      <main className="studio-main">
        {tab === 'calc' && <CalculatorTab incomingExpr={incomingExpr} />}
        {tab === 'wizard' && <ScenarioWizardTab incomingPreset={incomingPreset} />}
        {tab === 'bayes' && <ConditionalBayesTab incomingMode={incomingProbMode} />}
        {tab === 'formulas' && <FormulasTab onPortal={handlePortal} />}
      </main>
    </div>
  );
}

export default function App() {
  return (
    <LangProvider>
      <StudioApp />
    </LangProvider>
  );
}
