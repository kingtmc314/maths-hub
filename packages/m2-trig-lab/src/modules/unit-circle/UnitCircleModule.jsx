import { useEffect, useRef, useState } from 'react';
import { useLang } from '../../i18n/LanguageContext.jsx';
import { Tex } from '../../components/ui/Math.jsx';
import { PitfallCard, Toggle } from '../../components/ui/Panel.jsx';
import { Slider } from '../../components/ui/Slider.jsx';
import { InspectorPane, IntuitionTip, StagePane, StudioGrid } from '../../components/ui/StudioLayout.jsx';
import { UnitCircleCanvas } from './UnitCircleCanvas.jsx';
import { CurveLegend, TrigGraphCanvas } from './TrigGraphCanvas.jsx';
import { CAST, TRIG_FUNCTIONS, fnValue, quadrantOf, referenceAngle } from './functions.js';
import { degOf, radOf, fmt } from '../../lib/format.js';
import { piLatex, piText, trigExact } from '../../lib/exact.js';

const TAU2 = Math.PI * 2;
const QUICK_DEGREES = [0, 15, 30, 45, 60, 75, 90, 120, 135, 150, 180, 210, 225, 240, 255, 270, 300, 315, 330];

export function UnitCircleModule() {
  const { t, lang } = useLang();
  const [theta, setTheta] = useState(Math.PI / 6);
  const thetaRef = useRef(theta);
  const [playing, setPlaying] = useState(false);
  const [snap, setSnap] = useState(true);
  const [tab, setTab] = useState('values');
  const [segments, setSegments] = useState({ sin: true, cos: true, tan: true, csc: false, sec: false, cot: false });
  const [curves, setCurves] = useState({ sin: true, cos: true, tan: false, csc: false, sec: false, cot: false });

  const setAngle = (v) => {
    const clamped = Math.max(-TAU2, Math.min(TAU2, v));
    thetaRef.current = clamped;
    setTheta(clamped);
  };

  useEffect(() => {
    if (!playing) return undefined;
    let raf;
    let last = performance.now();
    let acc = 0;
    const tick = (now) => {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      let v = thetaRef.current + dt * 0.85;
      if (v > TAU2) v -= TAU2 * 2;
      thetaRef.current = v;
      acc += dt;
      if (acc >= 1 / 30) {
        acc = 0;
        setTheta(v);
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [playing]);

  const q = quadrantOf(theta);
  const cast = CAST[q.key];
  const deg = degOf(theta);
  const radLabel = piLatex(theta, 12, 1e-6);

  const toggleSegment = (key) => setSegments((s) => ({ ...s, [key]: !s[key] }));
  const toggleCurve = (key) => setCurves((s) => ({ ...s, [key]: !s[key] }));

  return (
    <StudioGrid>
      {/* Left: Visual Stage */}
      <StagePane
        header={
          <>
            <div className="flex flex-wrap items-center gap-2">
              <span className="rounded-md border border-signal/30 bg-signal-soft/60 px-2 py-0.5 text-[13px] font-semibold text-ink">
                <Tex tex={radLabel ? `\\theta = ${radLabel}` : `\\theta = ${fmt(theta, 3)}`} />
              </span>
              <span className="num text-[12px] font-bold text-ink">{fmt(deg, 1)}°</span>
              <span
                className="num rounded-full border px-2 py-0.5 text-[10px] font-semibold"
                style={{ borderColor: `${cast.color}40`, background: `${cast.color}12`, color: cast.color }}
              >
                {q.key === 'axis' ? t('坐標軸', 'Axis') : `Q${q.key} · ${cast.letter}`}
              </span>
              <span className="num hidden text-[10px] text-graphite sm:inline">
                {t('參考角', 'Ref')} {fmt(degOf(referenceAngle(theta)), 1)}°
              </span>
            </div>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => {
                  setPlaying(false);
                  setAngle(Math.PI / 6);
                }}
                className="rounded-md border border-rule bg-white px-2 py-1 text-[10.5px] font-medium text-graphite hover:border-ink/30 hover:text-ink"
              >
                {t('重設', 'Reset')}
              </button>
              <button
                type="button"
                onClick={() => setPlaying((p) => !p)}
                className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1 text-[10.5px] font-semibold transition-colors ${
                  playing ? 'bg-coral text-white' : 'bg-ink text-white hover:bg-ink-soft'
                }`}
              >
                {playing ? t('暫停', 'Pause') : t('自動旋轉', 'Rotate')}
              </button>
            </div>
          </>
        }
        footer={
          <div className="space-y-1.5">
            <div className="flex items-center gap-3">
              <div className="min-w-0 flex-1">
                <Slider
                  label={t('拖動角度 θ', 'Angle θ')}
                  value={Math.round(deg)}
                  min={-360}
                  max={360}
                  step={snap ? 15 : 1}
                  onChange={(v) => {
                    setPlaying(false);
                    setAngle(radOf(v));
                  }}
                  display={`${Math.round(deg)}°`}
                  accent="#0E7C7B"
                />
              </div>
              <div className="shrink-0 pt-3">
                <Toggle checked={snap} onChange={setSnap} label={t('吸附 15°', 'Snap 15°')} color="#0E7C7B" compact />
              </div>
            </div>
            <div className="no-scrollbar flex items-center gap-1 overflow-x-auto pb-0.5">
              {QUICK_DEGREES.map((d) => {
                const active = Math.abs(deg - d) < 0.5 || Math.abs(deg - d + 360) < 0.5;
                return (
                  <button
                    key={d}
                    type="button"
                    onClick={() => {
                      setPlaying(false);
                      setAngle(radOf(d));
                    }}
                    className={`num shrink-0 rounded border px-1.5 py-0.5 text-[9.5px] font-medium transition-colors ${
                      active
                        ? 'border-signal bg-signal text-white'
                        : 'border-rule bg-white text-graphite hover:border-signal/40 hover:text-signal'
                    }`}
                  >
                    {d}°
                  </button>
                );
              })}
            </div>
          </div>
        }
      >
        <div className="grid min-h-0 flex-1 grid-cols-1 gap-2 sm:grid-cols-2">
          <div className="flex min-h-0 flex-col">
            <div className="mb-1 flex items-center justify-between">
              <span className="eyebrow text-[9px]">{t('單位圓 · 拖動點 P', 'Unit circle · drag P')}</span>
              <span className="num text-[9px] text-mute">r = 1</span>
            </div>
            <UnitCircleCanvas
              thetaRef={thetaRef}
              show={segments}
              lang={lang}
              onAngleChange={(a) => {
                setPlaying(false);
                setAngle(snap ? Math.round(a / (Math.PI / 12)) * (Math.PI / 12) : a);
              }}
            />
            <div className="mt-1.5 flex flex-wrap items-center gap-1">
              {TRIG_FUNCTIONS.map((f) => (
                <button
                  key={f.key}
                  type="button"
                  onClick={() => toggleSegment(f.key)}
                  aria-pressed={segments[f.key]}
                  className="inline-flex items-center gap-1 rounded-full border px-2 py-[2px] text-[10px] font-semibold transition-all"
                  style={{
                    borderColor: segments[f.key] ? f.color : '#DDE3E6',
                    background: segments[f.key] ? `${f.color}14` : '#fff',
                    color: segments[f.key] ? f.color : '#8B9AA0',
                  }}
                >
                  <span className="h-1.5 w-1.5 rounded-full" style={{ background: segments[f.key] ? f.color : '#CBD5D6' }} />
                  {f.short}
                </button>
              ))}
            </div>
          </div>

          <div className="flex min-h-0 flex-col">
            <div className="mb-1 flex items-center justify-between">
              <span className="eyebrow text-[9px]">{t('展開圖像 · 拖動掃描', 'Function graph · drag x')}</span>
              <span className="num text-[9px] text-mute">−2π … 2π</span>
            </div>
            <TrigGraphCanvas
              thetaRef={thetaRef}
              curves={curves}
              lang={lang}
              onAngleChange={(a) => {
                setPlaying(false);
                setAngle(snap ? Math.round(a / (Math.PI / 12)) * (Math.PI / 12) : a);
              }}
            />
            <div className="mt-1.5">
              <CurveLegend curves={curves} onToggle={toggleCurve} />
            </div>
          </div>
        </div>
      </StagePane>

      {/* Right: Tabbed Inspector */}
      <InspectorPane
        tabs={[
          { id: 'values', label: t('精確值', 'Exact Values'), dotColor: '#2563EB' },
          { id: 'cast', label: t('象限直覺', 'CAST & Guide'), dotColor: '#0E7C7B' },
          { id: 'pitfalls', label: t('考評陷阱', 'Pitfalls'), dotColor: '#B45309' },
        ]}
        activeTab={tab}
        onTabChange={setTab}
      >
        {tab === 'values' ? (
          <>
            <div className="flex items-center justify-between">
              <span className="eyebrow">{t('六大三角函數精確值', 'Exact values (multiples of 15°)')}</span>
              <span className="num text-[10px] font-semibold text-signal">θ = {fmt(deg, 1)}°</span>
            </div>
            <div className="grid grid-cols-2 gap-2">
              {TRIG_FUNCTIONS.map((f) => {
                const v = fnValue(f.key, theta);
                const { special, value } = trigExact(f.key, theta);
                let exact;
                if (special) {
                  exact = value ? value.toLatex() : null;
                } else if (Math.abs(deg - Math.round(deg)) < 1e-9) {
                  exact = `\\${f.short}\\,${Math.round(deg)}^\\circ`;
                } else {
                  exact = `\\${f.short}\\,\\theta`;
                }
                const activeOnCircle = segments[f.key];
                return (
                  <button
                    key={f.key}
                    type="button"
                    onClick={() => toggleSegment(f.key)}
                    className="rounded-lg border bg-white px-2.5 py-2 text-left transition-all hover:shadow-xs"
                    style={{
                      borderColor: activeOnCircle ? f.color : `${f.color}30`,
                      background: activeOnCircle ? `${f.color}06` : '#fff',
                    }}
                  >
                    <div className="flex items-center justify-between gap-1">
                      <span className="num text-[11px] font-bold" style={{ color: f.color }}>
                        {f.short} θ
                      </span>
                      <span className="text-[9px] text-mute">{lang === 'zh' ? f.zh : f.en}</span>
                    </div>
                    <div className="mt-1 flex min-h-[30px] items-center overflow-x-auto text-[13px] text-ink">
                      {exact === null ? (
                        <span className="text-[11px] font-semibold text-coral">{t('未定義', 'Undefined')}</span>
                      ) : (
                        <Tex tex={exact} />
                      )}
                    </div>
                    <div className="num text-[10px] text-graphite">{v === null ? '— (asymptote)' : `≈ ${fmt(v, 4)}`}</div>
                  </button>
                );
              })}
            </div>

            <div className="rounded-lg border border-rule-soft bg-paper/60 px-2.5 py-2">
              <div className="eyebrow mb-1 text-[8.5px]">{t('核心恆等式驗證', 'Live Pythagorean check')}</div>
              <div className="overflow-x-auto text-[11.5px]">
                <Tex
                  tex={`\\sin^2\\theta + \\cos^2\\theta = (${fmt(Math.sin(theta), 3)})^2 + (${fmt(Math.cos(theta), 3)})^2 = 1`}
                />
              </div>
            </div>

            <IntuitionTip title={t('一分鐘直覺 · 顏色對照', 'Visual Intuition · Color Map')}>
              {t(
                '點擊任一張函數卡即可在單位圓上開關對應線段。藍線 sin θ 是高度（y），橙線 cos θ 是底邊（x），紫線 tan θ 落在切線 x = 1 上。試試 15°、75° 與 255° 查看精確根式！',
                'Click any function card to toggle its segment on the circle. Blue sin θ is height (y), coral cos θ is horizontal (x), and violet tan θ lies on the tangent x = 1. Try 15°, 75° and 255° for exact surds!',
              )}
            </IntuitionTip>
          </>
        ) : tab === 'cast' ? (
          <>
            <div className="eyebrow">{t('CAST 象限正負系統', 'CAST Quadrant Sign System')}</div>
            <div className="grid grid-cols-2 gap-1.5">
              {[
                { key: 'II', label: 'Q II', range: '90°–180°' },
                { key: 'I', label: 'Q I', range: '0°–90°' },
                { key: 'III', label: 'Q III', range: '180°–270°' },
                { key: 'IV', label: 'Q IV', range: '270°–360°' },
              ].map((cell) => {
                const info = CAST[cell.key];
                const active = q.key === cell.key;
                return (
                  <div
                    key={cell.key}
                    className="rounded-lg border px-2.5 py-2 transition-all"
                    style={{
                      borderColor: active ? info.color : '#E9EDEE',
                      background: active ? `${info.color}12` : '#fff',
                    }}
                  >
                    <div className="flex items-center justify-between">
                      <span className="num text-[11px] font-bold" style={{ color: active ? info.color : '#5F7178' }}>
                        {cell.label}
                      </span>
                      <span
                        className="num grid h-5 w-5 place-items-center rounded-md text-[10px] font-bold text-white"
                        style={{ background: active ? info.color : '#C9D3D4' }}
                      >
                        {info.letter}
                      </span>
                    </div>
                    <div className="mt-1 text-[10.5px] font-medium text-ink-soft">{lang === 'zh' ? info.zh : info.en}</div>
                    <div className="num text-[9px] text-mute">{cell.range}</div>
                  </div>
                );
              })}
            </div>

            <div className="rounded-lg border border-rule bg-white p-2.5 space-y-1.5">
              <div className="eyebrow text-[8.5px]">{t('M2 必備倒數與平方關係', 'Essential M2 Identities')}</div>
              <div className="space-y-1 text-[11.5px]">
                <div><Tex tex="\sec\theta = \dfrac{1}{\cos\theta},\quad \csc\theta = \dfrac{1}{\sin\theta},\quad \cot\theta = \dfrac{\cos\theta}{\sin\theta}" /></div>
                <div><Tex tex="1 + \tan^2\theta = \sec^2\theta,\qquad 1 + \cot^2\theta = \csc^2\theta" /></div>
              </div>
            </div>

            <IntuitionTip title={t('為甚麼會變號？', 'Why do signs flip?')} tone="blue">
              {t(
                '離開第一象限後定義完全不變：cos θ 永遠是 x 坐標，sin θ 永遠是 y 坐標。當點 P 走到左半圓（x < 0），cos 與 sec 自然變負；走到下半圓（y < 0），sin 與 csc 變負。',
                'The definition never changes outside QI: cos θ is always x and sin θ is always y. On the left half-circle (x < 0), cos and sec turn negative; on the bottom half (y < 0), sin and csc turn negative.',
              )}
            </IntuitionTip>
          </>
        ) : (
          <PitfallCard
            title={t('DSE M2 考評常犯錯誤', 'HKDSE M2 Exam Pitfalls')}
            items={[
              t(
                '忘記 15° 倍數的精確值符號：例如 sin 255° = −(√6 + √2)/4，負號作用在整個分子，絕不是 −(√6 − √2)/4！',
                'Sign slip on compound surds: sin 255° = −(√6 + √2)/4, with the minus acting on the entire numerator, never −(√6 − √2)/4.',
              ),
              t(
                '混淆 sec 與 csc：記住「首字母相反」— sec 是 1/cos，csc 是 1/sin，不要把 s 配 sin！',
                'Swapping sec and csc: remember opposite first letters — sec = 1/cos and csc = 1/sin.',
              ),
              t(
                '在漸近線位置寫出數值：θ = ±90°, 270° 時 tan 與 sec 未定義；θ = 0°, 180°, 360° 時 cot 與 csc 未定義。',
                'Evaluating at asymptotes: tan & sec are undefined at ±90°, 270°; cot & csc are undefined at 0°, 180°, 360°.',
              ),
              t(
                '誤把參考角當最終解：找到參考角 α 後，必須按 CAST 象限轉換（QII: π−α，QIII: π+α，QIV: 2π−α）。',
                'Stopping at the reference angle: always convert using the quadrant (QII: π−α, QIII: π+α, QIV: 2π−α).',
              ),
            ]}
          />
        )}
      </InspectorPane>
    </StudioGrid>
  );
}
