import { useState } from 'react';
import { useLang } from '../../i18n/LanguageContext.jsx';
import { PitfallCard } from '../../components/ui/Panel.jsx';
import { Slider } from '../../components/ui/Slider.jsx';
import { Tex } from '../../components/ui/Math.jsx';
import { InspectorPane, IntuitionTip, KpiPill, StagePane, StudioGrid } from '../../components/ui/StudioLayout.jsx';
import { SandwichCanvas } from './SandwichCanvas.jsx';
import { fmt } from '../../lib/format.js';

const LOG_MIN = -3;
const LOG_MAX = Math.log10(Math.PI / 3);

function AreaBar({ label, value, pct, color }) {
  return (
    <div>
      <div className="flex items-baseline justify-between gap-2">
        <span className="text-[11px] font-semibold text-ink-soft">{label}</span>
        <span className="num text-[10.5px] font-semibold tabular-nums" style={{ color }}>
          {value}
        </span>
      </div>
      <div className="mt-1 h-2 w-full overflow-hidden rounded-full bg-rule-soft">
        <div className="h-full rounded-full transition-[width] duration-200" style={{ width: `${pct}%`, background: color }} />
      </div>
    </div>
  );
}

export function LimitModule() {
  const { t, lang } = useLang();
  const [logTheta, setLogTheta] = useState(Math.log10(Math.PI / 6));
  const [tab, setTab] = useState('areas');
  const theta = 10 ** logTheta;

  const sin = Math.sin(theta);
  const cos = Math.cos(theta);
  const tan = Math.tan(theta);
  const inner = 0.5 * sin;
  const sector = 0.5 * theta;
  const outer = 0.5 * tan;
  const ratio = sin / theta;

  const quick = [
    { v: Math.PI / 3, label: 'π/3' },
    { v: Math.PI / 4, label: 'π/4' },
    { v: Math.PI / 6, label: 'π/6' },
    { v: 0.2, label: '0.2' },
    { v: 0.05, label: '0.05' },
    { v: 0.01, label: '0.01' },
    { v: 0.001, label: '0.001' },
  ];

  const rows = [Math.PI / 3, 0.5, 0.1, 0.01, 0.001];
  const nearest = rows.reduce(
    (best, r, i) => (Math.abs(Math.log10(r) - logTheta) < Math.abs(Math.log10(rows[best]) - logTheta) ? i : best),
    0,
  );

  return (
    <StudioGrid>
      {/* Left: Visual Stage */}
      <StagePane
        header={
          <>
            <div className="flex items-center gap-2">
              <span className="rounded-md border border-signal/30 bg-signal-soft/50 px-2.5 py-0.5 text-[12.5px]">
                <Tex tex="\lim_{\theta\to 0}\dfrac{\sin\theta}{\theta}=1" />
              </span>
              <span className="hidden text-[11px] text-graphite sm:inline">
                <Tex tex="\cos\theta < \dfrac{\sin\theta}{\theta} < 1" />
              </span>
            </div>
            <span className="num rounded-md border border-signal/30 bg-white px-2.5 py-0.5 text-[12px] font-bold text-signal">
              sinθ / θ = {ratio.toFixed(7)}
            </span>
          </>
        }
        footer={
          <div className="space-y-1.5">
            <Slider
              label={t('角度 θ（對數刻度 · 弧度）', 'Angle θ (log scale · radians)')}
              value={logTheta}
              min={LOG_MIN}
              max={LOG_MAX}
              step={0.002}
              onChange={setLogTheta}
              display={`${fmt(theta, 5)} rad · ${fmt((theta * 180) / Math.PI, 2)}°`}
              accent="#0E7C7B"
            />
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="eyebrow text-[8.5px]">{t('跳到', 'Jump')}</span>
              {quick.map((q) => (
                <button
                  key={q.label}
                  type="button"
                  onClick={() => setLogTheta(Math.log10(q.v))}
                  className={`num rounded border px-2 py-0.5 text-[10px] font-medium transition-colors ${
                    Math.abs(theta - q.v) < 1e-9
                      ? 'border-signal bg-signal text-white'
                      : 'border-rule bg-white text-graphite hover:border-signal/40 hover:text-signal'
                  }`}
                >
                  {q.label}
                </button>
              ))}
              <div className="ml-auto hidden items-center gap-2 text-[10px] sm:flex">
                <span className="num font-semibold text-blue">cosθ = {cos.toFixed(6)}</span>
                <span className="text-mute">&lt;</span>
                <span className="num font-bold text-signal">{ratio.toFixed(6)}</span>
                <span className="text-mute">&lt; 1</span>
              </div>
            </div>
          </div>
        }
      >
        <SandwichCanvas theta={theta} lang={lang} />
      </StagePane>

      {/* Right: Tabbed Inspector */}
      <InspectorPane
        tabs={[
          { id: 'areas', label: t('面積與收斂', 'Areas & Table'), dotColor: '#0E7C7B' },
          { id: 'proof', label: t('夾逼證明', 'Proof'), dotColor: '#2563EB' },
          { id: 'pitfalls', label: t('考評陷阱', 'Pitfalls'), dotColor: '#B45309' },
        ]}
        activeTab={tab}
        onTabChange={setTab}
      >
        {tab === 'areas' ? (
          <>
            <div className="rounded-lg border border-signal/30 bg-signal-soft/40 p-2.5">
              <div className="flex items-baseline justify-between">
                <span className="eyebrow text-[8.5px] text-signal">{t('核心比值夾逼', 'Squeeze Ratio')}</span>
                <span className="num text-[10px] text-graphite">1 − sinθ/θ = {(1 - ratio).toExponential(2)}</span>
              </div>
              <div className="mt-1 flex items-baseline justify-between">
                <Tex tex="\dfrac{\sin\theta}{\theta}" className="text-[13px]" />
                <span className="num text-[19px] font-bold text-signal">{ratio.toFixed(9)}</span>
              </div>
            </div>

            <div className="rounded-lg border border-rule bg-white p-2.5 space-y-2">
              <div className="eyebrow text-[8.5px]">{t('三塊面積（相對外切三角形比例）', 'Three Nested Areas')}</div>
              <AreaBar label={t('內接 △OAB = ½ sinθ', 'Inner △OAB = ½ sinθ')} value={inner.toFixed(8)} pct={(inner / outer) * 100} color="#2563EB" />
              <AreaBar label={t('扇形 OAB = ½ θ', 'Sector OAB = ½ θ')} value={sector.toFixed(8)} pct={(sector / outer) * 100} color="#0E7C7B" />
              <AreaBar label={t('外切 △OBC = ½ tanθ', 'Outer △OBC = ½ tanθ')} value={outer.toFixed(8)} pct={100} color="#E4572E" />
            </div>

            <div className="rounded-lg border border-rule bg-white p-2.5">
              <div className="eyebrow mb-1 text-[8.5px]">{t('數值收斂表', 'Convergence Table')}</div>
              <table className="w-full text-[10.5px]">
                <thead>
                  <tr className="border-b border-rule-soft text-left text-[9px] uppercase text-mute">
                    <th className="pb-1">θ</th>
                    <th className="pb-1 text-right">cosθ</th>
                    <th className="pb-1 text-right">sinθ/θ</th>
                  </tr>
                </thead>
                <tbody className="num">
                  {rows.map((r, i) => (
                    <tr key={r} className={i === nearest ? 'bg-signal-soft/60 font-bold text-ink' : 'text-graphite'}>
                      <td className="py-1">{i === 0 ? 'π/3' : String(r)}</td>
                      <td className="py-1 text-right">{Math.cos(r).toFixed(7)}</td>
                      <td className="py-1 text-right text-signal">{(Math.sin(r) / r).toFixed(7)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <IntuitionTip title={t('放大鏡觀察', 'Magnifier Tip')}>
              {t(
                '當 θ 小於 0.35 時，畫布右上角會自動彈出 B(1,0) 附近的放大視窗，讓你看清圓弧如何被藍線與橙線夾扁至重合！',
                'When θ < 0.35, a zoom inset opens around B(1,0) showing the arc squeezed flat between the inner chord and outer tangent.',
              )}
            </IntuitionTip>
          </>
        ) : tab === 'proof' ? (
          <>
            <div className="space-y-2">
              <div className="rounded-lg border border-rule bg-white p-2.5">
                <div className="eyebrow text-[8.5px] text-blue">{t('步驟 1 · 面積嵌套不等式', 'Step 1 · Nested Area Inequality')}</div>
                <div className="mt-1 overflow-x-auto text-[12px]">
                  <Tex tex="\tfrac{1}{2}\sin\theta < \tfrac{1}{2}\theta < \tfrac{1}{2}\tan\theta \quad (0 < \theta < \tfrac{\pi}{2})" />
                </div>
              </div>
              <div className="rounded-lg border border-rule bg-white p-2.5">
                <div className="eyebrow text-[8.5px] text-signal">{t('步驟 2 · 同除 ½ sinθ 再取倒數', 'Step 2 · Divide by ½ sinθ & Invert')}</div>
                <div className="mt-1 overflow-x-auto text-[12px]">
                  <Tex tex="1 < \dfrac{\theta}{\sin\theta} < \dfrac{1}{\cos\theta} \;\Longrightarrow\; \cos\theta < \dfrac{\sin\theta}{\theta} < 1" />
                </div>
              </div>
              <div className="rounded-lg border border-signal/30 bg-signal-soft/35 p-2.5">
                <div className="eyebrow text-[8.5px] text-signal">{t('步驟 3 · 夾逼定理 + 偶函數對稱', 'Step 3 · Squeeze Theorem + Even Symmetry')}</div>
                <div className="mt-1 overflow-x-auto text-[12.5px]">
                  <Tex tex="\lim_{\theta\to 0}\cos\theta = 1 \;\Longrightarrow\; \lim_{\theta\to 0}\dfrac{\sin\theta}{\theta} = 1" />
                </div>
                <p className="mt-1 text-[10.5px] leading-relaxed text-graphite">
                  {t(
                    '因 sin(−θ)/(−θ) = sinθ/θ 為偶函數，左極限與右極限同為 1。',
                    'Since sin(−θ)/(−θ) = sinθ/θ is even, left and right limits both equal 1.',
                  )}
                </p>
              </div>
            </div>
            <IntuitionTip title={t('為何必須用弧度 (Radians)？', 'Why Radians Are Mandatory?')} tone="blue">
              {t(
                '扇形面積 = πr² × (θ / 2π) = ½θ 只在弧度制成立！若用度數，扇形面積變成 πθ/360，極限會變成 π/180 ≈ 0.01745，這亦是微積分所有三角導數公式必須使用弧度的根本原因。',
                'Sector area = ½θ only holds in radians! In degrees it becomes πθ/360 and the limit drops to π/180 ≈ 0.01745 — that is why all calculus trig rules require radians.',
              )}
            </IntuitionTip>
          </>
        ) : (
          <PitfallCard
            title={t('極限與微積分陷阱', 'Limit & Calculus Pitfalls')}
            items={[
              t(
                '度數陷阱：lim(x→0) sin(x°)/x = π/180，而不是 1！計算極限前必須先換成弧度。',
                'Degree trap: lim(x→0) sin(x°)/x = π/180, NOT 1. Convert degrees to radians first.',
              ),
              t(
                '係數配對：lim(x→0) sin(3x)/x = 3，不是 1！記住要湊成 sin(3x)/(3x) × 3。',
                'Coefficient mismatch: lim(x→0) sin(3x)/x = 3, not 1 — match sin(kx)/(kx) × k.',
              ),
              t(
                '把「極限為 1」誤當成「sinθ = θ」：對任何 θ ≠ 0，|sinθ| 嚴格小於 |θ|。',
                'Confusing the limit with equality: for any θ ≠ 0, |sinθ| < |θ| strictly.',
              ),
            ]}
          />
        )}
      </InspectorPane>
    </StudioGrid>
  );
}
