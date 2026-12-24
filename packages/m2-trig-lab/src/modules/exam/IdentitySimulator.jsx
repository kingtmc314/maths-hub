import { useState } from 'react';
import { useLang } from '../../i18n/LanguageContext.jsx';
import { Tex } from '../../components/ui/Math.jsx';
import { Slider } from '../../components/ui/Slider.jsx';
import { PitfallCard } from '../../components/ui/Panel.jsx';
import { InspectorPane, StagePane, StudioGrid } from '../../components/ui/StudioLayout.jsx';
import { fmt } from '../../lib/format.js';
import { piText } from '../../lib/exact.js';
import { IDENTITY_PITFALLS, IDENTITY_PROBLEMS, IDENTITY_STRATEGIES } from './identityProblems.js';

const P = Math.PI;

export function IdentitySimulator({ topSwitcher }) {
  const { t } = useLang();
  const [problemId, setProblemId] = useState(IDENTITY_PROBLEMS[0].id);
  const [history, setHistory] = useState([]);
  const [feedback, setFeedback] = useState(null);
  const [hint, setHint] = useState(false);
  const [showProof, setShowProof] = useState(false);
  const [theta, setTheta] = useState(P / 4);
  const [tab, setTab] = useState('progress');

  const numbered = IDENTITY_PROBLEMS.map((p, i) => ({ ...p, number: i + 1 }));
  const problem = IDENTITY_PROBLEMS.find((p) => p.id === problemId) ?? IDENTITY_PROBLEMS[0];
  const done = history.length >= problem.steps.length;
  const step = done ? null : problem.steps[history.length];
  const currentTex = history.length ? history[history.length - 1].resultTex : problem.lhsTex;
  const numeric = problem.numeric(theta);
  const defined = numeric !== null && Number.isFinite(numeric.lhs) && Number.isFinite(numeric.rhs);
  const diff = defined ? Math.abs(numeric.lhs - numeric.rhs) : null;

  const reset = () => {
    setHistory([]);
    setFeedback(null);
    setHint(false);
    setShowProof(false);
    setTheta(P / 4);
  };

  const selectProblem = (id) => {
    setProblemId(id);
    reset();
  };

  const choose = (choice) => {
    if (done) return;
    if (!choice.correct) {
      setFeedback({ type: 'wrong', id: choice.id, zh: choice.whyZh, en: choice.whyEn });
      return;
    }
    setHistory((h) => [
      ...h,
      {
        resultTex: choice.resultTex,
        labelZh: choice.zh,
        labelEn: choice.en,
        whyZh: choice.whyZh,
        whyEn: choice.whyEn,
      },
    ]);
    setFeedback({ type: 'correct', id: choice.id, zh: choice.whyZh, en: choice.whyEn });
    setHint(false);
    if (history.length + 1 >= problem.steps.length) setShowProof(true);
  };

  return (
    <StudioGrid>
      <StagePane
        header={
          <>
            <div className="flex flex-wrap items-center gap-1.5">{topSwitcher}</div>
            <div className="flex items-center gap-2">
              <span className="num text-[11px] font-semibold text-signal">
                {history.length}/{problem.steps.length} {t('步', 'steps')}
              </span>
              <button
                type="button"
                onClick={reset}
                className="rounded border border-rule bg-white px-2 py-0.5 text-[10px] font-medium text-graphite hover:text-ink"
              >
                {t('重設', 'Reset')}
              </button>
            </div>
          </>
        }
        bodyClassName="thin-scroll min-h-0 flex-1 overflow-y-auto p-3 space-y-2.5"
      >
        {/* 12 problem pills */}
        <div className="no-scrollbar flex flex-wrap gap-1">
          {numbered.map((p) => {
            const on = p.id === problem.id;
            const adv = p.level === 'advanced';
            return (
              <button
                key={p.id}
                type="button"
                data-problem-id={p.id}
                onClick={() => selectProblem(p.id)}
                className={`rounded-md border px-2 py-1 text-[10px] font-semibold transition-colors ${
                  on
                    ? 'border-ink bg-ink text-white'
                    : adv
                      ? 'border-coral/30 bg-white text-graphite hover:border-coral hover:text-coral'
                      : 'border-rule bg-white text-graphite hover:border-signal/50 hover:text-signal'
                }`}
              >
                <span className={`num mr-1 text-[8.5px] ${on ? 'text-white/60' : 'text-mute'}`}>
                  {String(p.number).padStart(2, '0')}
                </span>
                {t(p.shortZh, p.shortEn)}
              </button>
            );
          })}
        </div>

        {/* Target */}
        <div className="rounded-lg border border-rule bg-paper/65 px-3 py-2">
          <div className="flex items-center justify-between gap-2">
            <span className="eyebrow text-[8.5px] text-signal">{t('目標恆等式 · TARGET', 'TARGET IDENTITY')}</span>
            <span className="text-[9.5px] text-mute">{t('只變形左邊 (LHS)', 'Transform LHS only')}</span>
          </div>
          <div className="mt-1 overflow-x-auto text-[13.5px]">
            <Tex tex={`${problem.lhsTex}=${problem.rhsTex}`} />
          </div>
          <div className="mt-0.5 overflow-x-auto text-[9.5px] text-mute">
            {t('定義域：', 'Domain: ')}
            <Tex tex={t(problem.domainZh, problem.domainEn)} />
          </div>
        </div>

        {/* Current LHS */}
        <div className="rounded-lg border border-signal/35 bg-signal-soft/25 p-2.5">
          <div className="flex items-center justify-between">
            <span className="eyebrow text-[8.5px] text-signal">{t('目前左邊 · CURRENT LHS', 'CURRENT LHS')}</span>
            <span className="num text-[9px] text-mute">
              {done ? t('完成 ✓', 'DONE ✓') : `${t('第', 'STEP')} ${history.length + 1} / ${problem.steps.length}`}
            </span>
          </div>
          <div className="mt-1 overflow-x-auto text-[16px]">
            <Tex tex={currentTex} />
          </div>
        </div>

        {/* Choices or Completion */}
        {done ? (
          <div className="rounded-lg border border-signal/45 bg-signal-soft/35 p-3 space-y-1.5">
            <div className="flex items-center justify-between">
              <span className="text-[12px] font-bold text-signal">✓ {t('證明完成！', 'Proof Complete!')}</span>
              <button
                type="button"
                onClick={() => setShowProof((v) => !v)}
                className="rounded border border-signal/40 bg-white px-2 py-0.5 text-[10px] font-medium text-signal"
              >
                {showProof ? t('收起完整步驟', 'Hide full proof') : t('顯示完整步驟', 'Show full proof')}
              </button>
            </div>
            <div className="overflow-x-auto text-[12px]">
              <Tex tex={problem.finalTex} />
            </div>
            <p className="text-[10.5px] text-graphite">{t(problem.finalZh, problem.finalEn)}</p>
          </div>
        ) : (
          <div className="rounded-lg border border-rule bg-white p-2.5 space-y-2">
            <div className="flex items-start justify-between gap-2">
              <p className="text-[11.5px] font-semibold text-ink">{t(step.askZh, step.askEn)}</p>
              <button
                type="button"
                onClick={() => setHint((v) => !v)}
                className={`shrink-0 rounded border px-2 py-0.5 text-[9.5px] font-semibold ${
                  hint ? 'border-signal bg-signal text-white' : 'border-rule bg-paper text-graphite'
                }`}
              >
                {hint ? t('收起提示', 'Hide hint') : t('提示', 'Hint')}
              </button>
            </div>
            <div className="space-y-1.5">
              {step.choices.map((c, i) => (
                <button
                  key={c.id}
                  type="button"
                  data-correct={c.correct ? 'true' : 'false'}
                  onClick={() => choose(c)}
                  className={`flex w-full items-start gap-2 rounded-lg border px-2.5 py-2 text-left transition-colors ${
                    feedback?.type === 'wrong' && feedback.id === c.id
                      ? 'border-coral/60 bg-coral/5'
                      : 'border-rule bg-white hover:border-signal/45 hover:bg-signal-soft/20'
                  }`}
                >
                  <span className="grid h-4 w-4 shrink-0 place-items-center rounded border border-rule bg-paper text-[9px] font-bold text-graphite">
                    {String.fromCharCode(65 + i)}
                  </span>
                  <span className="text-[11px] leading-snug text-ink-soft">{t(c.zh, c.en)}</span>
                </button>
              ))}
            </div>
            {hint ? (
              <p className="rounded border border-dashed border-signal/40 bg-signal-soft/25 px-2 py-1 text-[10px] text-graphite">
                {t(step.hintZh, step.hintEn)}
              </p>
            ) : null}
            {feedback ? (
              <div
                className={`rounded border px-2.5 py-1.5 text-[10px] ${
                  feedback.type === 'correct'
                    ? 'border-signal/40 bg-signal-soft/30 text-ink-soft'
                    : 'border-coral/40 bg-coral/5 text-ink-soft'
                }`}
              >
                <span className={`font-bold ${feedback.type === 'correct' ? 'text-signal' : 'text-coral'}`}>
                  {feedback.type === 'correct' ? t('正確：', 'Correct: ') : t('再想想：', 'Not ideal: ')}
                </span>
                {t(feedback.zh, feedback.en)}
              </div>
            ) : null}
          </div>
        )}

        {showProof ? (
          <div className="rounded-lg border border-rule bg-paper/60 p-2.5 space-y-1.5">
            <div className="eyebrow text-[8.5px]">{t('完整 DSE 參考證明', 'Model Full Proof')}</div>
            {problem.steps.map((s, i) => {
              const correct = s.choices.find((c) => c.correct);
              return (
                <div key={i} className="rounded border border-rule-soft bg-white px-2 py-1.5 text-[10.5px]">
                  <span className="font-semibold text-signal">#{i + 1} </span>
                  <Tex tex={correct.resultTex} />
                </div>
              );
            })}
          </div>
        ) : null}
      </StagePane>

      <InspectorPane
        tabs={[
          { id: 'progress', label: t('進度與核對', 'Progress'), dotColor: '#0E7C7B' },
          { id: 'strategy', label: t('證明策略', 'Strategy'), dotColor: '#2563EB' },
          { id: 'pitfalls', label: t('考評陷阱', 'Pitfalls'), dotColor: '#B45309' },
        ]}
        activeTab={tab}
        onTabChange={setTab}
      >
        {tab === 'progress' ? (
          <>
            <div className="rounded-lg border border-rule bg-white p-2.5">
              <div className="eyebrow mb-1.5 text-[8.5px]">{t('已完成步驟', 'Completed Steps')}</div>
              {history.length ? (
                <div className="space-y-1.5">
                  {history.map((h, i) => (
                    <div key={i} className="rounded border border-rule-soft bg-paper/50 px-2 py-1.5">
                      <div className="text-[9px] font-semibold text-signal">Step {i + 1}</div>
                      <div className="overflow-x-auto text-[11px]">
                        <Tex tex={h.resultTex} />
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="text-[10.5px] text-mute">{t('選擇左側的第一步開始證明。', 'Pick your first move on the left.')}</p>
              )}
            </div>

            <div className="rounded-lg border border-rule bg-white p-2.5 space-y-2">
              <div className="flex items-center justify-between">
                <span className="eyebrow text-[8.5px]">{t('數值核對', 'Numeric Sanity Check')}</span>
                <span className="num text-[10px] text-signal">θ = {piText(theta)}</span>
              </div>
              <Slider label="θ" value={theta} min={0} max={2 * P} step={P / 12} onChange={setTheta} display={piText(theta)} accent="#2563EB" />
              <div className="grid grid-cols-2 gap-1.5 text-[10.5px]">
                <div className="rounded bg-paper/70 px-2 py-1">
                  <div className="text-[8.5px] text-blue">LHS</div>
                  <div className="num font-semibold">{defined ? fmt(numeric.lhs, 5) : '—'}</div>
                </div>
                <div className="rounded bg-paper/70 px-2 py-1">
                  <div className="text-[8.5px] text-coral">RHS</div>
                  <div className="num font-semibold">{defined ? fmt(numeric.rhs, 5) : '—'}</div>
                </div>
              </div>
              <div className="num text-[10px] font-semibold text-signal">
                |LHS − RHS| = {defined ? (diff < 1e-9 ? '0 ✓' : diff.toExponential(2)) : t('未定義（洞）', 'undefined (hole)')}
              </div>
            </div>
          </>
        ) : tab === 'strategy' ? (
          <div className="rounded-lg border border-rule bg-white p-2.5">
            <div className="eyebrow mb-2 text-[8.5px]">{t('HKDSE M2 證明五步策略', 'HKDSE Proof Strategy')}</div>
            <ol className="space-y-2">
              {IDENTITY_STRATEGIES.map((s, i) => (
                <li key={i} className="flex gap-2 text-[11px] leading-relaxed text-ink-soft">
                  <span className="num grid h-4 w-4 shrink-0 place-items-center rounded bg-signal-soft text-[9px] font-bold text-signal">
                    {i + 1}
                  </span>
                  <span>{t(s.zh, s.en)}</span>
                </li>
              ))}
            </ol>
          </div>
        ) : (
          <PitfallCard title={t('證明題常見失分位', 'Identity Proof Pitfalls')} items={IDENTITY_PITFALLS.map((p) => t(p.zh, p.en))} />
        )}
      </InspectorPane>
    </StudioGrid>
  );
}
