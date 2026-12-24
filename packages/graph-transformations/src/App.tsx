import { useEffect, useMemo, useState } from 'react';
import { Formula } from './components/Formula';
import { GraphCanvas } from './components/GraphCanvas';
import { AnimationControls, useTransformationPlayback } from './components/AnimationControls';
import { MixedGuide } from './components/MixedGuide';
import { compileFunction, detectReciprocalAsymptotes, type ConstantValues, type MathOptions } from './lib/math';
import { affineFormula, composeSteps, numberToLatex } from './lib/transforms';
import type { GraphRange, SpecialTransform, TransformKind, TransformStep } from './types';

type Language = 'zh' | 'en';
type StudioTab = 'translate' | 'scale' | 'reflect' | 'special' | 'mix';

const INITIAL_RANGE: GraphRange = { xmin: -8, xmax: 8, ymin: -6, ymax: 6 };

const PRESETS = [
  { zh: '二次 x²−4', en: 'x² − 4', expr: 'x^2 - 4' },
  { zh: '正弦 sin x', en: 'sin x', expr: 'sin x' },
  { zh: '對數 ln x', en: 'ln x', expr: 'ln x' },
  { zh: 'sin²(x)', en: 'sin²(x)', expr: 'sin^2(x)' },
  { zh: '雙重絕對值', en: '||x−2|−1|', expr: '||x - 2| - 1|' },
  { zh: '根式 √x', en: '√x', expr: '√x' },
  { zh: '反比例 1/(x−1)', en: '1/(x−1)', expr: '1 / (x - 1)' },
  { zh: '參數 a(x−h)²+k', en: 'a(x−h)²+k', expr: 'a(x - h)^2 + k' },
];

const PARAM_KEYS: Array<keyof ConstantValues> = ['a', 'b', 'c', 'h', 'k', 'p', 'q', 'm', 'n', 'r'];

/** Controlled numeric input that NEVER snaps to 0 while clearing or typing "-" / "0." */
function NumericField({
  label,
  value,
  onChange,
  min,
  max,
  step = 0.5,
  color,
  disallowZero = false,
}: {
  label: string;
  value: number;
  onChange: (value: number) => void;
  min?: number;
  max?: number;
  step?: number;
  color?: string;
  disallowZero?: boolean;
}) {
  const [draft, setDraft] = useState(String(value));
  const [focused, setFocused] = useState(false);

  useEffect(() => {
    if (!focused) setDraft(String(value));
  }, [value, focused]);

  const handleChange = (raw: string) => {
    setDraft(raw);
    const trimmed = raw.trim().replace(/−/g, '-');
    if (trimmed === '' || trimmed === '-' || trimmed === '+' || trimmed === '.' || trimmed === '-.') return;
    const n = Number(trimmed);
    if (!Number.isFinite(n)) return;
    if (disallowZero && Math.abs(n) < 1e-9) return;
    if (min !== undefined && n < min) return;
    if (max !== undefined && n > max) return;
    onChange(n);
  };

  const handleBlur = () => {
    setFocused(false);
    const trimmed = draft.trim().replace(/−/g, '-');
    const n = Number(trimmed);
    if (!trimmed || !Number.isFinite(n) || (disallowZero && Math.abs(n) < 1e-9)) {
      setDraft(String(value));
    } else {
      const clamped = Math.min(max ?? Infinity, Math.max(min ?? -Infinity, n));
      setDraft(String(clamped));
      onChange(clamped);
    }
  };

  return (
    <div className="gt-num-field">
      <div className="gt-nf-top">
        <span className="gt-nf-lbl">
          {color && <i className="gt-dot" style={{ background: color }} />}
          {label}
        </span>
        <input
          type="text"
          inputMode="decimal"
          value={draft}
          onFocus={() => setFocused(true)}
          onBlur={handleBlur}
          onChange={(e) => handleChange(e.target.value)}
        />
      </div>
      {min !== undefined && max !== undefined && (
        <input
          type="range"
          min={min}
          max={max}
          step={step}
          value={Math.max(min, Math.min(max, value))}
          onChange={(e) => {
            let v = Number(e.target.value);
            if (disallowZero && Math.abs(v) < 1e-9) v = value < 0 ? step : -step;
            setDraft(String(v));
            onChange(v);
          }}
        />
      )}
    </div>
  );
}

export default function App() {
  const [language, setLanguage] = useState<Language>(() => {
    try { return localStorage.getItem('mlh-lang') === 'en' ? 'en' : 'zh'; } catch { return 'zh'; }
  });
  const [activeTab, setActiveTab] = useState<StudioTab>('translate');
  const [expression, setExpression] = useState('x^2 - 4');
  const [constants, setConstants] = useState<ConstantValues>({
    k: '1', p: '0', q: '0', m: '1', n: '0',
    a: '1', b: '1', c: '0', h: '0', r: '1',
  });

  // Tab 1: Translation
  const [translation, setTranslation] = useState({ dx: 2, dy: 1 });
  // Tab 2: Scaling
  const [scaling, setScaling] = useState({ x: 0.5, y: 2 });
  // Tab 3: Reflection (axis + line)
  const [reflectMode, setReflectMode] = useState<'x-axis' | 'y-axis' | 'both' | 'line-h' | 'line-v'>('y-axis');
  const [reflectC, setReflectC] = useState(2);
  // Tab 4: Special DSE/M2 (|f(x)|, f(|x|), 1/f(x))
  const [specialMode, setSpecialMode] = useState<Exclude<SpecialTransform, 'none'>>('abs-y');
  // Tab 5: Mixed chain
  const [mixSteps, setMixSteps] = useState<TransformStep[]>([
    { id: 'init-1', kind: 'translate', dx: 2, dy: 0 },
    { id: 'init-2', kind: 'reflect-x' },
  ]);
  const [mixKind, setMixKind] = useState<TransformKind>('translate');
  const [mixA, setMixA] = useState(2);
  const [mixB, setMixB] = useState(1);
  const [showIntermediate, setShowIntermediate] = useState(true);
  const [showMixGuide, setShowMixGuide] = useState(false);

  const [range, setRange] = useState<GraphRange>(INITIAL_RANGE);
  const [mathOptions, setMathOptions] = useState<MathOptions>({ angleUnit: 'radians', logBase: '10' });

  const playback = useTransformationPlayback(
    mixSteps,
    `${expression}|${JSON.stringify(constants)}|${JSON.stringify(mathOptions)}`,
  );

  const zh = language === 'zh';
  const t = (chinese: string, english: string) => (zh ? chinese : english);

  useEffect(() => {
    document.documentElement.lang = zh ? 'zh-Hant' : 'en';
    document.title = zh ? '函數圖像變換工作室 · Graph Transformations' : 'Graph Transformations Studio';
  }, [zh]);

  const toggleLang = () => {
    const next: Language = zh ? 'en' : 'zh';
    setLanguage(next);
    try { localStorage.setItem('mlh-lang', next); } catch {}
  };

  const compiled = useMemo(
    () => compileFunction(expression, constants, language, mathOptions),
    [expression, constants, language, mathOptions],
  );
  const asymptotes = useMemo(
    () => detectReciprocalAsymptotes(expression, constants, mathOptions),
    [expression, constants, mathOptions],
  );

  // Detect which constant parameters are actually used in the current expression
  const usedParams = useMemo(() => {
    const norm = compiled.normalized;
    return PARAM_KEYS.filter((key) => new RegExp(`(?<![a-zA-Z])${key}(?![a-zA-Z])`).test(norm));
  }, [compiled.normalized]);

  const activeSteps = useMemo<TransformStep[]>(() => {
    if (activeTab === 'translate') {
      return [{ id: 'tr', kind: 'translate', dx: translation.dx, dy: translation.dy }];
    }
    if (activeTab === 'scale') {
      return [
        { id: 'sx', kind: 'scale-x', factor: scaling.x },
        { id: 'sy', kind: 'scale-y', factor: scaling.y },
      ];
    }
    if (activeTab === 'reflect') {
      if (reflectMode === 'x-axis') return [{ id: 'rx', kind: 'reflect-x' }];
      if (reflectMode === 'y-axis') return [{ id: 'ry', kind: 'reflect-y' }];
      if (reflectMode === 'both') return [{ id: 'rx', kind: 'reflect-x' }, { id: 'ry', kind: 'reflect-y' }];
      if (reflectMode === 'line-h') return [{ id: 'lh', kind: 'reflect-horizontal', c: reflectC }];
      return [{ id: 'lv', kind: 'reflect-vertical', c: reflectC }];
    }
    if (activeTab === 'mix') return mixSteps;
    return [];
  }, [activeTab, translation, scaling, reflectMode, reflectC, mixSteps]);

  const activeSpecial: SpecialTransform = activeTab === 'special' ? specialMode : 'none';
  const activeAffine = useMemo(() => composeSteps(activeSteps), [activeSteps]);

  const resultFormulaLatex = useMemo(() => {
    if (activeTab === 'special') {
      if (specialMode === 'abs-y') return 'g(x) = \\left|f(x)\\right|';
      if (specialMode === 'abs-x') return 'g(x) = f\\!\\left(|x|\\right)';
      return 'g(x) = \\frac{1}{f(x)}';
    }
    return `g(x) = ${affineFormula('f', activeAffine)}`;
  }, [activeTab, specialMode, activeAffine]);

  const intuitionTip = useMemo(() => {
    if (activeTab === 'translate') {
      return {
        rule: 'g(x) = f(x - h) + k',
        tip: t('口訣「左加右減、上加下減」：括號內 x − h 表示向右移 h；括號外 + k 表示向上移 k！', 'Inside x − h shifts RIGHT by h; outside + k shifts UP by k!'),
      };
    }
    if (activeTab === 'scale') {
      return {
        rule: 'g(x) = a\\,f\\!\\left(\\frac{x}{b}\\right)',
        tip: t('水平伸縮與括號內係數互為倒數：f(2x) 是沿 x 軸「壓縮」至 ½ 倍，不是放大 2 倍！', 'Horizontal scaling is reciprocal: f(2x) COMPRESSES horizontally by ½, not stretches by 2!'),
      };
    }
    if (activeTab === 'reflect') {
      return {
        rule: reflectMode === 'line-h' ? 'g(x) = 2c - f(x)' : reflectMode === 'line-v' ? 'g(x) = f(2c - x)' : 'y = -f(x) \\;\\text{vs}\\; y = f(-x)',
        tip: t('負號在外面 −f(x) 沿 x 軸上下翻轉；負號在裡面 f(−x) 沿 y 軸左右翻轉；關於 x=c 反射則是 f(2c − x)！', 'Minus outside −f(x) flips across x-axis; inside f(−x) flips across y-axis; mirror x=c gives f(2c−x)!'),
      };
    }
    if (activeTab === 'special') {
      return {
        rule: specialMode === 'abs-y' ? 'y = |f(x)|' : specialMode === 'abs-x' ? 'y = f(|x|)' : 'y = \\frac{1}{f(x)}',
        tip: specialMode === 'abs-y'
          ? t('|f(x)|：保留 x 軸上方部分，把 x 軸下方的負值部分沿 x 軸向上翻折，在 x 截距形成尖角！', '|f(x)| keeps y ≥ 0 and folds all negative y-parts upward across the x-axis!')
          : specialMode === 'abs-x'
            ? t('f(|x|)：先捨棄 y 軸左邊圖像，再把 y 軸右邊 (x ≥ 0) 對稱複製到左邊！', 'f(|x|) discards x < 0 and mirrors the x ≥ 0 branch across the y-axis!')
            : t('1/f(x)：原圖的 x 截距變垂直漸近線；原圖極大變極小；y = ±1 是兩條圖像必經的不動線！', '1/f(x): x-intercepts become vertical asymptotes; maxima become minima; y = ±1 stay invariant!'),
      };
    }
    return {
      rule: 'g(x) = A\\,f\\!\\left(\\frac{x-B}{C}\\right) + D',
      tip: t('交換變換次序（如先平移後反射 vs 先反射後平移）通常會得到完全不同的圖像！點擊播放逐步觀察。', 'Swapping transformation order usually changes the final curve! Press Play to watch stage-by-stage.'),
    };
  }, [activeTab, reflectMode, specialMode, zh]);

  const addMixStep = () => {
    const id = `mix-${Date.now()}-${Math.random().toString(16).slice(2, 6)}`;
    let next: TransformStep;
    if (mixKind === 'translate') next = { id, kind: 'translate', dx: mixA, dy: mixB };
    else if (mixKind === 'scale-x' || mixKind === 'scale-y') next = { id, kind: mixKind, factor: mixA || 1 };
    else if (mixKind === 'reflect-vertical' || mixKind === 'reflect-horizontal') next = { id, kind: mixKind, c: mixA };
    else next = { id, kind: mixKind };
    setMixSteps((prev) => [...prev, next]);
  };

  const describeStep = (s: TransformStep) => {
    if (s.kind === 'translate') return t(`平移 (${s.dx ?? 0}, ${s.dy ?? 0})`, `Translate (${s.dx ?? 0}, ${s.dy ?? 0})`);
    if (s.kind === 'scale-x') return t(`沿 x 軸伸縮 ${s.factor} 倍`, `Scale x × ${s.factor}`);
    if (s.kind === 'scale-y') return t(`沿 y 軸伸縮 ${s.factor} 倍`, `Scale y × ${s.factor}`);
    if (s.kind === 'reflect-x') return t('沿 x 軸反射', 'Reflect x-axis');
    if (s.kind === 'reflect-y') return t('沿 y 軸反射', 'Reflect y-axis');
    if (s.kind === 'reflect-vertical') return t(`沿直線 x = ${s.c} 反射`, `Reflect x = ${s.c}`);
    return t(`沿直線 y = ${s.c} 反射`, `Reflect y = ${s.c}`);
  };

  const tabs: Array<{ id: StudioTab; num: string; zh: string; en: string }> = [
    { id: 'translate', num: '01', zh: '平移', en: 'Translate' },
    { id: 'scale', num: '02', zh: '伸縮', en: 'Scale' },
    { id: 'reflect', num: '03', zh: '反射', en: 'Reflect' },
    { id: 'special', num: '04', zh: '絕對值/倒數', en: '|f| & 1/f' },
    { id: 'mix', num: '05', zh: '混合動畫', en: 'Mixed' },
  ];

  return (
    <div className="gt-shell">
      {/* Compact 48px Studio Topbar */}
      <header className="gt-topbar">
        <div className="gt-brand">
          <span className="gt-logo">f</span>
          <span className="gt-title">{t('函數圖像變換工作室', 'Graph Transform Studio')}</span>
          <span className="gt-badge">HKDSE</span>
        </div>

        <nav className="gt-tabs" aria-label={t('變換模式', 'Transformation modes')}>
          {tabs.map((tb) => (
            <button
              key={tb.id}
              type="button"
              className={activeTab === tb.id ? 'active' : ''}
              onClick={() => setActiveTab(tb.id)}
            >
              <span className="gt-tnum">{tb.num}</span>
              {t(tb.zh, tb.en)}
            </button>
          ))}
        </nav>

        <div className="gt-top-right">
          <button
            type="button"
            className="gt-pill"
            onClick={() => setMathOptions((o) => ({ ...o, angleUnit: o.angleUnit === 'radians' ? 'degrees' : 'radians' }))}
            title={t('切換弧度 / 度數', 'Toggle Radians / Degrees')}
          >
            {mathOptions.angleUnit === 'radians' ? 'RAD' : 'DEG'}
          </button>
          <button
            type="button"
            className="gt-pill"
            onClick={() => setMathOptions((o) => ({ ...o, logBase: o.logBase === '10' ? 'e' : '10' }))}
            title={t('切換 log 預設底數', 'Toggle default log base')}
          >
            {mathOptions.logBase === '10' ? 'log₁₀' : 'ln'}
          </button>
          <button type="button" className="gt-pill" onClick={toggleLang}>
            {zh ? 'EN' : '繁中'}
          </button>
        </div>
      </header>

      {/* Main 100dvh 2-Column Studio Grid */}
      <main className="gt-workspace">
        {/* LEFT CONTROLS PANE */}
        <aside className="gt-left">
          {/* Function Expression Input + Presets */}
          <div className="gt-block">
            <div className="gt-block-head">
              <span>{t('原函數 f(x)（支援 sin x、sin²(x)、√x、||…||）', 'Base f(x) (sin x, sin²(x), √x, ||…||)')}</span>
            </div>
            <input
              className="gt-expr-input"
              type="text"
              value={expression}
              onChange={(e) => setExpression(e.target.value)}
              spellCheck={false}
              autoComplete="off"
              aria-label="f(x)"
            />
            {!compiled.valid && <div className="gt-err">{compiled.message}</div>}
            <div className="gt-presets">
              {PRESETS.map((p) => (
                <button
                  key={p.expr}
                  type="button"
                  className={`gt-chip ${expression === p.expr ? 'active' : ''}`}
                  onClick={() => setExpression(p.expr)}
                >
                  {t(p.zh, p.en)}
                </button>
              ))}
            </div>
          </div>

          {/* Dynamic Parameter Pills (only when expression uses parameters a,b,c,h,k,m,n,p,q,r) */}
          {usedParams.length > 0 && (
            <div className="gt-block">
              <div className="gt-block-head"><span>{t('函數參數數值', 'Function Parameters')}</span></div>
              <div className="gt-param-grid">
                {usedParams.map((key) => (
                  <label key={key} className="gt-param-cell">
                    <span>{key} =</span>
                    <input
                      type="text"
                      value={constants[key] ?? '0'}
                      onChange={(e) => setConstants((prev) => ({ ...prev, [key]: e.target.value }))}
                    />
                  </label>
                ))}
              </div>
            </div>
          )}

          {/* Live Color-Coded Formula Banner */}
          <div className="gt-formula-banner">
            <div className="gt-fb-row orig">
              <span className="gt-fb-tag">f(x)</span>
              <div className="gt-fb-tex"><Formula latex={`f(x) = ${compiled.numericLatex}`} /></div>
            </div>
            <div className="gt-fb-row res">
              <span className="gt-fb-tag">g(x)</span>
              <div className="gt-fb-tex"><Formula latex={resultFormulaLatex} /></div>
            </div>
          </div>

          {/* Active Tab Parameter Controls */}
          <div className="gt-block">
            {activeTab === 'translate' && (
              <div className="gt-ctrl-stack">
                <NumericField label={t('水平平移 h（正右／負左）', 'Horizontal shift h')} value={translation.dx} min={-6} max={6} step={0.5} color="#0284c7" onChange={(dx) => setTranslation((s) => ({ ...s, dx }))} />
                <NumericField label={t('垂直平移 k（正上／負下）', 'Vertical shift k')} value={translation.dy} min={-6} max={6} step={0.5} color="#7c3aed" onChange={(dy) => setTranslation((s) => ({ ...s, dy }))} />
              </div>
            )}

            {activeTab === 'scale' && (
              <div className="gt-ctrl-stack">
                <NumericField label={t('沿 x 軸伸縮 b 倍（0.5 = 壓縮 ½ → f(2x)）', 'Horizontal scale b (0.5 → f(2x))')} value={scaling.x} min={-4} max={4} step={0.25} color="#0284c7" disallowZero onChange={(x) => setScaling((s) => ({ ...s, x }))} />
                <NumericField label={t('沿 y 軸伸縮 a 倍（a · f(x)）', 'Vertical scale a (a·f(x))')} value={scaling.y} min={-4} max={4} step={0.25} color="#e11d48" disallowZero onChange={(y) => setScaling((s) => ({ ...s, y }))} />
              </div>
            )}

            {activeTab === 'reflect' && (
              <div className="gt-ctrl-stack">
                <div className="gt-seg-grid">
                  {([
                    ['x-axis', '沿 x 軸 −f(x)', 'x-axis −f(x)'],
                    ['y-axis', '沿 y 軸 f(−x)', 'y-axis f(−x)'],
                    ['both', '原點 −f(−x)', 'Origin −f(−x)'],
                    ['line-h', '水平線 y = c', 'Line y = c'],
                    ['line-v', '垂直線 x = c', 'Line x = c'],
                  ] as const).map(([id, z, e]) => (
                    <button key={id} type="button" className={reflectMode === id ? 'active' : ''} onClick={() => setReflectMode(id)}>
                      {t(z, e)}
                    </button>
                  ))}
                </div>
                {(reflectMode === 'line-h' || reflectMode === 'line-v') && (
                  <NumericField
                    label={reflectMode === 'line-h' ? t('對稱線 y = c', 'Mirror line y = c') : t('對稱線 x = c', 'Mirror line x = c')}
                    value={reflectC}
                    min={-5}
                    max={5}
                    step={0.5}
                    color="#7c3aed"
                    onChange={setReflectC}
                  />
                )}
              </div>
            )}

            {activeTab === 'special' && (
              <div className="gt-ctrl-stack">
                <div className="gt-seg-grid special">
                  {([
                    ['abs-y', 'y = |f(x)|', 'y = |f(x)|'],
                    ['abs-x', 'y = f(|x|)', 'y = f(|x|)'],
                    ['reciprocal', 'y = 1 / f(x)', 'y = 1 / f(x)'],
                  ] as const).map(([id, z, e]) => (
                    <button key={id} type="button" className={specialMode === id ? 'active' : ''} onClick={() => setSpecialMode(id)}>
                      {t(z, e)}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {activeTab === 'mix' && (
              <div className="gt-ctrl-stack">
                <div className="gt-mix-add">
                  <select value={mixKind} onChange={(e) => setMixKind(e.target.value as TransformKind)}>
                    <option value="translate">{t('平移 (h, k)', 'Translate (h, k)')}</option>
                    <option value="scale-x">{t('沿 x 軸伸縮', 'Scale along x')}</option>
                    <option value="scale-y">{t('沿 y 軸伸縮', 'Scale along y')}</option>
                    <option value="reflect-x">{t('沿 x 軸反射', 'Reflect x-axis')}</option>
                    <option value="reflect-y">{t('沿 y 軸反射', 'Reflect y-axis')}</option>
                    <option value="reflect-vertical">{t('沿 x = c 反射', 'Reflect x = c')}</option>
                    <option value="reflect-horizontal">{t('沿 y = c 反射', 'Reflect y = c')}</option>
                  </select>
                  <button type="button" className="gt-add-btn" onClick={addMixStep}>＋ {t('加入', 'Add')}</button>
                </div>
                {mixKind === 'translate' && (
                  <div className="gt-mix-pair">
                    <NumericField label="h" value={mixA} onChange={setMixA} />
                    <NumericField label="k" value={mixB} onChange={setMixB} />
                  </div>
                )}
                {(mixKind === 'scale-x' || mixKind === 'scale-y') && (
                  <NumericField label={t('伸縮倍數', 'Factor')} value={mixA} disallowZero onChange={setMixA} />
                )}
                {(mixKind === 'reflect-vertical' || mixKind === 'reflect-horizontal') && (
                  <NumericField label="c" value={mixA} onChange={setMixA} />
                )}

                <div className="gt-step-list">
                  {mixSteps.map((s, idx) => (
                    <div key={s.id} className="gt-step-row">
                      <span className="gt-step-idx">{idx + 1}</span>
                      <span className="gt-step-txt">{describeStep(s)}</span>
                      <button type="button" onClick={() => setMixSteps((prev) => prev.filter((_, i) => i !== idx))}>✕</button>
                    </div>
                  ))}
                  {mixSteps.length === 0 && <div className="gt-empty-steps">{t('尚未加入變換步驟。', 'No steps added yet.')}</div>}
                </div>

                {mixSteps.length > 0 && (
                  <>
                    <AnimationControls steps={mixSteps} language={language} {...playback} />
                    <div className="gt-mix-footer">
                      <label className="gt-chk">
                        <input type="checkbox" checked={showIntermediate} onChange={(e) => setShowIntermediate(e.target.checked)} />
                        <span>{t('顯示中間虛線', 'Intermediate curves')}</span>
                      </label>
                      <button type="button" className="gt-guide-btn" onClick={() => setShowMixGuide((v) => !v)}>
                        {showMixGuide ? t('隱藏反向拆解', 'Hide Guide') : t('公式拆解工具', 'Formula Guide')}
                      </button>
                    </div>
                  </>
                )}
              </div>
            )}
          </div>

          {/* Intuition & Rule Tip Card */}
          <div className="gt-tip">
            <div className="gt-tip-rule"><Formula latex={intuitionTip.rule} /></div>
            <p>{intuitionTip.tip}</p>
          </div>

          {activeTab === 'mix' && showMixGuide && (
            <div className="gt-guide-wrap">
              <MixedGuide
                steps={mixSteps}
                constants={constants}
                mathOptions={mathOptions}
                language={language}
                onApply={(steps) => { setMixSteps(steps); setShowMixGuide(false); }}
                activeStage={playback.frame.stage}
                onStageSelect={playback.seek}
              />
            </div>
          )}
        </aside>

        {/* RIGHT PANE: ONE Vibrant Interactive GraphCanvas */}
        <section className="gt-right">
          <GraphCanvas
            evaluator={compiled.evaluator}
            steps={activeSteps}
            specialTransform={activeSpecial}
            range={range}
            onRangeChange={setRange}
            showIntermediate={activeTab === 'mix' && showIntermediate}
            originalAsymptotes={asymptotes}
            language={language}
            animation={activeTab === 'mix' ? playback.frame : undefined}
          />
        </section>
      </main>
    </div>
  );
}
