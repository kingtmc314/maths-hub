import { useEffect, useMemo, useState } from 'react';
import katex from 'katex';
import 'katex/dist/katex.min.css';
import {
  ArrowDownUp,
  ArrowLeft,
  ArrowRight,
  Axis3D,
  BookOpen,
  Check,
  CircleDot,
  Crosshair,
  Lightbulb,
  Maximize2,
  Minus,
  Pause,
  Play,
  Plus,
  RotateCcw,
  Sparkles,
  Target,
} from 'lucide-react';
import QuadraticGraph from '../components/QuadraticGraph';
import {
  analysis,
  completingTheSquareSteps,
  derivation,
  generalEquation,
  pointLatex,
  Rational,
  vertexEquation,
  type Form,
  type Lang,
  type Step,
  type Topic,
} from '../lib/quadratic';

const TOPICS: Topic[] = ['opening', 'vertex', 'axis', 'yint', 'xint', 'extremum'];
const ZOOM_LEVELS = [0.85, 1.15, 1.5, 2.0, 2.7];

const TOPIC_META: Record<Topic, { zh: string; en: string; color: string; icon: typeof Target }> = {
  opening: { zh: '開口方向', en: 'Opening', color: '#4f46e5', icon: ArrowDownUp },
  vertex: { zh: '頂點坐標 (h, k)', en: 'Vertex (h, k)', color: '#ea580c', icon: Target },
  axis: { zh: '對稱軸', en: 'Axis of symmetry', color: '#7c3aed', icon: Axis3D },
  yint: { zh: 'y 截距', en: 'y-intercept', color: '#0284c7', icon: CircleDot },
  xint: { zh: 'x 截距 / 根', en: 'x-intercepts / Roots', color: '#059669', icon: Crosshair },
  extremum: { zh: '極大 / 極小值', en: 'Max / Min value', color: '#d97706', icon: Maximize2 },
};

type Preset = {
  zh: string;
  en: string;
  a: string;
  b: string;
  c: string;
};

const PRESETS: Preset[] = [
  { zh: '標準雙實根 x²−4x+3', en: 'x²−4x+3 (2 roots)', a: '1', b: '-4', c: '3' },
  { zh: '重根 2x²−12x+18', en: '2x²−12x+18 (double)', a: '2', b: '-12', c: '18' },
  { zh: '分數 ⅓x²+2x−5', en: '1/3 x²+2x−5 (frac)', a: '1/3', b: '2', c: '-5' },
  { zh: '複數根 x²−2x+5', en: 'x²−2x+5 (complex)', a: '1', b: '-2', c: '5' },
  { zh: '向下 −x²+6x−5', en: '−x²+6x−5 (down)', a: '-1', b: '6', c: '-5' },
  { zh: '對稱 h=0: 2x²−8', en: '2x²−8 (h=0)', a: '2', b: '0', c: '-8' },
];

const SYMBOLIC_CASES: { id: string; zh: string; en: string; expr: string; steps: (zh: boolean) => Step[] }[] = [
  {
    id: 'pxq',
    zh: '含參數 x² + 2px + q',
    en: 'Parametric x² + 2px + q',
    expr: String.raw`y = x^2 + 2px + q`,
    steps: (zh) => [
      { title: zh ? '分組含 x 的項' : 'Group x-terms', detail: zh ? '二次項係數是 1，直接分組。' : 'Leading coeff is 1; group x-terms.', formula: String.raw`y = (x^2 + 2px) + q` },
      { title: zh ? '加減係數一半的平方' : 'Add & subtract (half)²', detail: zh ? '2p 的一半是 p，同時加 p² 再減 p²。' : 'Half of 2p is p; add and subtract p².', formula: String.raw`y = (x^2 + 2px + p^2 - p^2) + q` },
      { title: zh ? '配成完全平方並讀出頂點' : 'Form square & read vertex', detail: zh ? '由 x + p = x − (−p)，頂點坐標為 (−p, q − p²)。' : 'Since x + p = x − (−p), vertex is (−p, q − p²).', formula: String.raw`y = (x+p)^2 + (q - p^2) \implies (h,k) = (-p,\, q-p^2)` },
    ],
  },
  {
    id: 'general-abc',
    zh: '通式推導 ax² + bx + c',
    en: 'General ax² + bx + c',
    expr: String.raw`y = ax^2 + bx + c\;(a\ne 0)`,
    steps: (zh) => [
      { title: zh ? '提出非零係數 a' : 'Factor out nonzero a', detail: zh ? '因 a ≠ 0，可從前兩項提出 a。' : 'Since a ≠ 0, factor a from the x-terms.', formula: String.raw`y = a\left(x^2 + \frac{b}{a}x\right) + c` },
      { title: zh ? '括號內配方' : 'Complete the square inside', detail: zh ? 'b/a 的一半為 b/(2a)，加減其平方。' : 'Half of b/a is b/(2a); add and subtract its square.', formula: String.raw`y = a\left(x^2 + \frac{b}{a}x + \frac{b^2}{4a^2} - \frac{b^2}{4a^2}\right) + c` },
      { title: zh ? '化簡得頂點公式 (h, k)' : 'Simplify to vertex formula (h, k)', detail: zh ? '將 −b²/(4a²) 乘以 a 移出括號，得頂點坐標。' : 'Multiply −b²/(4a²) by a outside to obtain (h, k).', formula: String.raw`y = a\left(x + \frac{b}{2a}\right)^2 + \frac{4ac - b^2}{4a} \implies (h,k) = \left(-\frac{b}{2a},\, c - \frac{b^2}{4a}\right)` },
    ],
  },
];

function MathText({ tex, display = false, className = '' }: { tex: string; display?: boolean; className?: string }) {
  const html = useMemo(() => {
    try {
      return katex.renderToString(tex, { throwOnError: false, displayMode: display, strict: false });
    } catch {
      return tex;
    }
  }, [tex, display]);
  return <span className={className} dangerouslySetInnerHTML={{ __html: html }} />;
}

/** Exact numeric / fraction input paired with a smooth slider (supports 1/3, -2.5, 18 cleanly without snapping mid-typing). */
function CoeffControl({
  labelTex,
  color,
  value,
  min,
  max,
  step = 0.5,
  disallowZero = false,
  onChange,
}: {
  labelTex: string;
  color: string;
  value: Rational;
  min: number;
  max: number;
  step?: number;
  disallowZero?: boolean;
  onChange: (r: Rational) => void;
}) {
  const [text, setText] = useState(value.toText());
  const [focused, setFocused] = useState(false);

  useEffect(() => {
    if (!focused) setText(value.toText());
  }, [value, focused]);

  const numVal = value.toNumber();
  const sliderVal = Math.max(min, Math.min(max, Number.isFinite(numVal) ? numVal : 0));

  const handleTextChange = (raw: string) => {
    setText(raw);
    const parsed = Rational.parse(raw);
    if (parsed && (!disallowZero || !parsed.isZero())) {
      onChange(parsed);
    }
  };

  const handleBlur = () => {
    setFocused(false);
    const parsed = Rational.parse(text);
    if (!parsed || (disallowZero && parsed.isZero())) {
      setText(value.toText());
    } else {
      setText(parsed.toText());
      onChange(parsed);
    }
  };

  const handleSlider = (rawNum: number) => {
    let next = rawNum;
    if (disallowZero && Math.abs(next) < 1e-9) {
      next = value.isNeg() ? step : -step;
    }
    const r = Rational.fromNumber(next);
    setText(r.toText());
    onChange(r);
  };

  return (
    <div className="q-coeff">
      <div className="q-coeff-top">
        <span className="q-coeff-label" style={{ color }}>
          <span className="q-dot" style={{ background: color }} />
          <MathText tex={labelTex} />
        </span>
        <input
          type="text"
          inputMode="text"
          className="q-num-input"
          value={text}
          aria-label={labelTex}
          placeholder="e.g. 1/3"
          onFocus={() => setFocused(true)}
          onBlur={handleBlur}
          onChange={(e) => handleTextChange(e.target.value)}
        />
      </div>
      <input
        type="range"
        className="q-slider"
        min={min}
        max={max}
        step={step}
        value={sliderVal}
        onChange={(e) => handleSlider(Number(e.target.value))}
      />
    </div>
  );
}

export default function Home() {
  const [lang, setLang] = useState<Lang>(() => {
    try {
      return localStorage.getItem('mlh-lang') === 'en' ? 'en' : 'zh';
    } catch {
      return 'zh';
    }
  });
  const [form, setForm] = useState<Form>('general');
  const [rightTab, setRightTab] = useState<'features' | 'steps' | 'complete'>('features');
  const [topic, setTopic] = useState<Topic>('vertex');

  // Single exact Rational source of truth for (a, b, c)
  const [a, setA] = useState<Rational>(() => new Rational(1n, 1n));
  const [b, setB] = useState<Rational>(() => new Rational(-4n, 1n));
  const [c, setC] = useState<Rational>(() => new Rational(3n, 1n));

  const [zoomIdx, setZoomIdx] = useState(2);
  const [stepIdx, setStepIdx] = useState(0);
  const [ctsIdx, setCtsIdx] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [completeSub, setCompleteSub] = useState<'live' | 'pxq' | 'general-abc'>('live');
  const [quizChoice, setQuizChoice] = useState<number | null>(null);

  const zh = lang === 'zh';
  const info = useMemo(() => analysis(a, b, c), [a, b, c]);

  const generalTex = useMemo(() => generalEquation(a, b, c), [a, b, c]);
  const vertexTex = useMemo(() => vertexEquation(a, info.h, info.k), [a, info.h, info.k]);
  const ctsSteps = useMemo(() => completingTheSquareSteps(a, b, c, lang), [a, b, c, lang]);
  const safeCtsIdx = Math.min(ctsIdx, Math.max(0, ctsSteps.length - 1));
  const stripY = (tex: string) => tex.replace(/^y\s*=\s*/, '');

  const activeSteps: Step[] = useMemo(() => {
    if (rightTab === 'complete') {
      if (completeSub === 'live') return ctsSteps;
      const sym = SYMBOLIC_CASES.find((s) => s.id === completeSub)!;
      return sym.steps(zh);
    }
    return derivation(topic, form === 'vertex' ? 'vertex' : 'general', a, b, c, lang);
  }, [rightTab, completeSub, topic, form, a, b, c, lang, zh, ctsSteps]);

  useEffect(() => {
    document.documentElement.lang = zh ? 'zh-Hant' : 'en';
    document.title = zh ? '二次函數實驗室 · Quadratic Lab' : 'Quadratic Lab · Parabola Studio';
  }, [zh]);

  useEffect(() => {
    if (stepIdx >= activeSteps.length) setStepIdx(0);
  }, [activeSteps.length, stepIdx]);

  useEffect(() => {
    if (!playing) return;
    if (stepIdx >= activeSteps.length - 1) {
      setPlaying(false);
      return;
    }
    const timer = window.setTimeout(() => setStepIdx((s) => s + 1), 1600);
    return () => window.clearTimeout(timer);
  }, [playing, stepIdx, activeSteps.length]);

  const toggleLang = () => {
    const next: Lang = zh ? 'en' : 'zh';
    setLang(next);
    try { localStorage.setItem('mlh-lang', next); } catch {}
  };

  // Synced updaters across General, Vertex, and Factorised forms
  const setFromVertex = (na: Rational, nh: Rational, nk: Rational) => {
    const two = new Rational(2n, 1n);
    const nb = two.neg().mul(na).mul(nh);
    const nc = na.mul(nh.sq()).add(nk);
    setA(na);
    setB(nb);
    setC(nc);
    setQuizChoice(null);
  };

  const setFromRoots = (na: Rational, r1: Rational, r2: Rational) => {
    const nb = na.neg().mul(r1.add(r2));
    const nc = na.mul(r1).mul(r2);
    setA(na);
    setB(nb);
    setC(nc);
    setQuizChoice(null);
  };

  const applyPreset = (p: Preset) => {
    const pa = Rational.parse(p.a)!;
    const pb = Rational.parse(p.b)!;
    const pc = Rational.parse(p.c)!;
    setA(pa);
    setB(pb);
    setC(pc);
    setStepIdx(0);
    setPlaying(false);
    setQuizChoice(null);
  };

  const handleModeSwitch = (m: Form) => {
    setForm(m);
    if (m === 'complete') {
      setRightTab('complete');
      setCompleteSub('live');
      setStepIdx(0);
      setPlaying(false);
    } else if (rightTab === 'complete') {
      setRightTab('features');
    }
  };

  // Dynamic vertex quiz options for live completing-the-square check
  const liveQuiz = useMemo(() => {
    const h = info.h;
    const k = info.k;
    const correct = pointLatex(h, k);
    const wrong1 = pointLatex(h.isZero() ? new Rational(1n, 1n) : h.neg(), k);
    const wrong2 = pointLatex(h, k.isZero() ? new Rational(1n, 1n) : k.neg());
    const opts = [wrong1, correct, wrong2];
    return { opts, correctIdx: 1 };
  }, [info.h, info.k]);

  const r1Val = info.exactRealRoots[0]?.rational ?? new Rational(1n, 1n);
  const r2Val = (info.exactRealRoots[1]?.rational ?? info.exactRealRoots[0]?.rational) ?? new Rational(3n, 1n);

  const renderFeatureVal = (t: Topic) => {
    if (t === 'opening') return <span>{a.isPos() ? (zh ? '向上 (a > 0)' : 'Upward (a > 0)') : (zh ? '向下 (a < 0)' : 'Downward (a < 0)')}</span>;
    if (t === 'vertex') return <MathText tex={pointLatex(info.h, info.k)} />;
    if (t === 'axis') return <MathText tex={`x = ${info.h.toLatex()}`} />;
    if (t === 'yint') return <MathText tex={c.toLatex()} />;
    if (t === 'extremum') {
      return (
        <span>
          {a.isPos() ? (zh ? '極小 ' : 'Min ') : (zh ? '極大 ' : 'Max ')}
          <MathText tex={info.k.toLatex()} />
        </span>
      );
    }
    // xint / roots (including complex conjugates when Δ < 0!)
    if (info.exactRealRoots.length === 2) {
      return <MathText tex={`${info.exactRealRoots[0].latex},\\; ${info.exactRealRoots[1].latex}`} />;
    }
    if (info.exactRealRoots.length === 1) {
      return (
        <span>
          <MathText tex={info.exactRealRoots[0].latex} /> <small className="q-tag">{zh ? '重根' : 'double'}</small>
        </span>
      );
    }
    return (
      <span className="q-complex-val">
        <small>{zh ? '無實截距 · 複數根 ' : 'No real · Complex '}</small>
        {info.complexRoots && <MathText tex={info.complexRoots.combinedLatex} />}
      </span>
    );
  };

  return (
    <div className="q-shell">
      {/* Single Compact 48px Studio Header */}
      <header className="q-topbar">
        <div className="q-brand">
          <div className="q-logo">
            <svg viewBox="0 0 28 28" aria-hidden="true">
              <path d="M4 6c2 11 5 17 10 17S22 17 24 6" fill="none" stroke="currentColor" strokeWidth="2.8" strokeLinecap="round" />
              <circle cx="14" cy="23" r="2.6" fill="#fb923c" />
            </svg>
          </div>
          <span className="q-title">{zh ? '二次函數實驗室' : 'Quadratic Lab'}</span>
          <span className="q-badge">HKDSE</span>
        </div>

        <nav className="q-mode-tabs" aria-label={zh ? '函數表示式' : 'Quadratic forms'}>
          {([
            ['general', '01', '一般式', 'General'],
            ['vertex', '02', '頂點式', 'Vertex'],
            ['factorised', '03', '因式分解式', 'Factorised'],
            ['complete', '04', '配方法互動', 'Complete Sq.'],
          ] as [Form, string, string, string][]).map(([id, num, tz, te]) => (
            <button
              key={id}
              className={form === id ? 'active' : ''}
              onClick={() => handleModeSwitch(id)}
            >
              <span className="q-tnum">{num}</span>
              {zh ? tz : te}
            </button>
          ))}
        </nav>

        <div className="q-top-actions">
          <button className="q-pill-btn" onClick={() => applyPreset(PRESETS[0])} title={zh ? '重設' : 'Reset'}>
            <RotateCcw size={13} />
          </button>
          <button className="q-pill-btn" onClick={toggleLang}>
            {zh ? 'EN' : '繁中'}
          </button>
        </div>
      </header>

      {/* Main 100dvh 2-Column Studio Grid */}
      <main className="q-workspace">
        {/* LEFT PANE: Synced Equation Trio + Exact Numeric/Fraction Controls + Presets */}
        <aside className="q-left">
          <div className="q-eq-trio">
            <div className={`q-eq-row ${form === 'general' ? 'active' : ''}`} onClick={() => handleModeSwitch('general')}>
              <span className="q-eq-tag indigo">{zh ? '一般式' : 'General'}</span>
              <div className="q-eq-math"><MathText tex={generalTex} /></div>
            </div>
            <div className={`q-eq-row ${form === 'vertex' || form === 'complete' ? 'active' : ''}`} onClick={() => handleModeSwitch('vertex')}>
              <span className="q-eq-tag orange">{zh ? '頂點式' : 'Vertex'}</span>
              <div className="q-eq-math"><MathText tex={vertexTex} /></div>
            </div>
            <div className={`q-eq-row ${form === 'factorised' ? 'active' : ''}`} onClick={() => handleModeSwitch('factorised')}>
              <span className="q-eq-tag green">{zh ? '因式式' : 'Factor'}</span>
              <div className="q-eq-math">
                {info.factorisedLatex
                  ? <MathText tex={info.factorisedLatex} />
                  : <span className="q-muted-inline">{zh ? 'Δ < 0（無實數因式）' : 'Δ < 0 (no real factors)'}</span>}
              </div>
            </div>
          </div>

          <div className="q-ctrl-header">
            <span>{zh ? '精確係數（支援分數如 1/3 及小數）' : 'Exact Coeffs (fractions like 1/3 ok)'}</span>
            <span className="q-ane0"><MathText tex={String.raw`a \ne 0`} /></span>
          </div>

          <div className="q-coeffs">
            {form === 'vertex' ? (
              <>
                <CoeffControl labelTex="a" color="#4f46e5" value={a} min={-4} max={4} step={0.5} disallowZero onChange={(na) => setFromVertex(na, info.h, info.k)} />
                <CoeffControl labelTex="h" color="#ea580c" value={info.h} min={-6} max={6} step={0.5} onChange={(nh) => setFromVertex(a, nh, info.k)} />
                <CoeffControl labelTex="k" color="#d97706" value={info.k} min={-8} max={8} step={0.5} onChange={(nk) => setFromVertex(a, info.h, nk)} />
              </>
            ) : form === 'factorised' ? (
              <>
                <CoeffControl labelTex="a" color="#4f46e5" value={a} min={-4} max={4} step={0.5} disallowZero onChange={(na) => setFromRoots(na, r1Val, r2Val)} />
                <CoeffControl labelTex="r_1" color="#059669" value={r1Val} min={-6} max={6} step={0.5} onChange={(nr1) => setFromRoots(a, nr1, r2Val)} />
                <CoeffControl labelTex="r_2" color="#0284c7" value={r2Val} min={-6} max={6} step={0.5} onChange={(nr2) => setFromRoots(a, r1Val, nr2)} />
                {!info.factorisedOverQ && (
                  <div className="q-mini-note">
                    {zh ? '調整 r₁、r₂ 會即時建立對應的實係數拋物線。' : 'Editing r₁, r₂ builds the exact matching parabola.'}
                  </div>
                )}
              </>
            ) : (
              <>
                <CoeffControl labelTex="a" color="#4f46e5" value={a} min={-4} max={4} step={0.5} disallowZero onChange={(na) => { setA(na); setQuizChoice(null); }} />
                <CoeffControl labelTex="b" color="#7c3aed" value={b} min={-12} max={12} step={0.5} onChange={(nb) => { setB(nb); setQuizChoice(null); }} />
                <CoeffControl labelTex="c" color="#0284c7" value={c} min={-12} max={18} step={0.5} onChange={(nc) => { setC(nc); setQuizChoice(null); }} />
              </>
            )}
          </div>

          <div className="q-presets-block">
            <div className="q-sublabel">{zh ? 'DSE 精選範例' : 'DSE Presets'}</div>
            <div className="q-presets">
              {PRESETS.map((p) => (
                <button key={p.en} className="q-preset-btn" onClick={() => applyPreset(p)}>
                  {zh ? p.zh : p.en}
                </button>
              ))}
            </div>
          </div>

          <div className="q-tip">
            <Lightbulb size={15} className="q-tip-icon" />
            <span>
              {info.delta.isNeg()
                ? (zh
                    ? `判別式 Δ = ${info.delta.toText()} < 0：圖像不觸碰 x 軸，但仍有精確頂點坐標 (${info.h.toText()}, ${info.k.toText()}) 與複數共軛根！`
                    : `Δ = ${info.delta.toText()} < 0: no x-axis crossing, yet exact vertex (${info.h.toText()}, ${info.k.toText()}) and complex conjugate roots exist!`)
                : info.delta.isZero()
                ? (zh
                    ? `Δ = 0：頂點正好落在 x 軸上 (${info.h.toText()}, 0)，拋物線與 x 軸相切，有一個重實根！`
                    : `Δ = 0: the vertex touches the x-axis at (${info.h.toText()}, 0) — a repeated real root!`)
                : (zh
                    ? '在右圖直接拖動橙色頂點 V 或藍色 y 截距點，觀察一般式與頂點式如何同步改變！'
                    : 'Drag the orange vertex V or blue y-intercept on the graph to watch all forms update live!')}
            </span>
          </div>
        </aside>

        {/* RIGHT PANE: Full-Bleed Blueprint Graph + Live 3-Form Banner + Tabbed Inspector */}
        <section className="q-right">
          {/* Graph Panel */}
          <div className="q-graph-card">
            {/* Prominent Color-Coded 3-Form Live Equivalence Banner */}
            <div className="q-equiv-banner">
              <button
                type="button"
                className={`q-equiv-chip indigo ${form === 'general' ? 'active' : ''}`}
                onClick={() => handleModeSwitch('general')}
                title={zh ? '切換一般式係數 (a, b, c)' : 'Edit General Form (a, b, c)'}
              >
                <span className="q-eqc-lbl">{zh ? '一般式' : 'General'}</span>
                <span className="q-eqc-math"><MathText tex={generalTex} /></span>
              </button>
              <span className="q-equiv-op" aria-hidden="true">≡</span>
              <button
                type="button"
                className={`q-equiv-chip orange ${form === 'vertex' || form === 'complete' ? 'active' : ''}`}
                onClick={() => handleModeSwitch('vertex')}
                title={zh ? '切換頂點式參數 (a, h, k)' : 'Edit Vertex Form (a, h, k)'}
              >
                <span className="q-eqc-lbl">{zh ? '頂點式' : 'Vertex'}</span>
                <span className="q-eqc-math"><MathText tex={stripY(vertexTex)} /></span>
              </button>
              <span className="q-equiv-op" aria-hidden="true">≡</span>
              <button
                type="button"
                className={`q-equiv-chip ${info.factorisedLatex ? 'green' : 'rose'} ${form === 'factorised' ? 'active' : ''}`}
                onClick={() => handleModeSwitch('factorised')}
                title={zh ? '切換因式分解式 (a, r₁, r₂)' : 'Edit Factorised Form (a, r₁, r₂)'}
              >
                <span className="q-eqc-lbl">{zh ? '因式式' : 'Factorised'}</span>
                <span className="q-eqc-math">
                  {info.factorisedLatex
                    ? <MathText tex={stripY(info.factorisedLatex)} />
                    : <span className="q-eqc-none">{zh ? 'Δ < 0 無實因式' : 'Δ < 0 (complex)'}</span>}
                </span>
              </button>
            </div>

            <div className="q-card-bar">
              <div className="q-legend">
                <span><i style={{ background: '#818cf8' }} />{zh ? '拋物線' : 'Parabola'}</span>
                <span><i style={{ background: '#fb923c' }} />{zh ? '頂點 V(h,k)' : 'Vertex V'}</span>
                <span><i style={{ background: '#c084fc' }} />{zh ? '對稱軸 x=h' : 'Axis x=h'}</span>
                <span><i style={{ background: '#34d399' }} />{zh ? 'x 截距 (根)' : 'x-int'}</span>
                <span><i style={{ background: '#38bdf8' }} />{zh ? 'y 截距 (0,c)' : 'y-int'}</span>
              </div>
              <div className="q-zoom">
                <button type="button" disabled={zoomIdx >= ZOOM_LEVELS.length - 1} onClick={() => setZoomIdx((z) => Math.min(ZOOM_LEVELS.length - 1, z + 1))} aria-label="Zoom out"><Minus size={13} /></button>
                <button type="button" className="q-zoom-reset" onClick={() => setZoomIdx(2)}>{zh ? '自動' : 'Fit'}</button>
                <button type="button" disabled={zoomIdx <= 0} onClick={() => setZoomIdx((z) => Math.max(0, z - 1))} aria-label="Zoom in"><Plus size={13} /></button>
              </div>
            </div>
            <div className="q-graph-wrap">
              <QuadraticGraph
                a={a}
                b={b}
                c={c}
                highlight={topic}
                lang={lang}
                zoom={ZOOM_LEVELS[zoomIdx]}
                onDragVertex={(nh, nk) => setFromVertex(a, nh, nk)}
                onDragYInt={(nc) => { setC(nc); setQuizChoice(null); }}
              />
            </div>
          </div>

          {/* Right Analysis / Steps / Completing-the-Square Card */}
          <div className="q-inspector-card">
            <div className="q-insp-tabs">
              <button className={rightTab === 'features' ? 'active' : ''} onClick={() => setRightTab('features')}>
                <Sparkles size={13} /> {zh ? '關鍵特徵' : 'Features'}
              </button>
              <button className={rightTab === 'steps' ? 'active' : ''} onClick={() => { setRightTab('steps'); setStepIdx(0); setPlaying(false); }}>
                <BookOpen size={13} /> {zh ? '分步推導' : 'Steps'}
              </button>
              <button className={rightTab === 'complete' ? 'active' : ''} onClick={() => { setRightTab('complete'); setStepIdx(0); setPlaying(false); }}>
                <Target size={13} /> {zh ? '配方法' : 'Complete Sq.'}
              </button>
            </div>

            <div className="q-insp-body">
              {rightTab === 'features' && (
                <div className="q-features-view">
                  {/* Discriminant Δ Visual Sign Card with Mini Parabola Thumbnail */}
                  <div className="q-delta-card" data-sign={info.delta.isPos() ? 'pos' : info.delta.isZero() ? 'zero' : 'neg'}>
                    <div className="q-delta-info">
                      <div className="q-delta-top">
                        <span className="q-delta-kicker">{zh ? '判別式判根' : 'DISCRIMINANT'}</span>
                        <span className="q-delta-pill">
                          {info.delta.isPos()
                            ? (zh ? 'Δ > 0 · 兩相異實根' : 'Δ > 0 · 2 Real Roots')
                            : info.delta.isZero()
                            ? (zh ? 'Δ = 0 · 單一重實根' : 'Δ = 0 · Double Root')
                            : (zh ? 'Δ < 0 · 共軛複數根' : 'Δ < 0 · Complex Roots')}
                        </span>
                      </div>
                      <div className="q-delta-math">
                        <MathText tex={`\\Delta = b^2 - 4ac = ${info.delta.toLatex()}`} />
                      </div>
                    </div>
                    <svg className="q-delta-thumb" viewBox="0 0 64 40" aria-hidden="true">
                      <line x1="4" y1="26" x2="60" y2="26" stroke="currentColor" strokeOpacity="0.35" strokeWidth="1.2" />
                      {(() => {
                        const up = a.isPos();
                        const sign = info.delta.isPos() ? 'pos' : info.delta.isZero() ? 'zero' : 'neg';
                        if (up && sign === 'pos') return (
                          <>
                            <path d="M 10 6 Q 32 48 54 6" fill="none" stroke="currentColor" strokeWidth="2.3" strokeLinecap="round" />
                            <circle cx="21" cy="26" r="3" fill="#059669" stroke="#fff" strokeWidth="1.2" />
                            <circle cx="43" cy="26" r="3" fill="#059669" stroke="#fff" strokeWidth="1.2" />
                          </>
                        );
                        if (!up && sign === 'pos') return (
                          <>
                            <path d="M 10 36 Q 32 -4 54 36" fill="none" stroke="currentColor" strokeWidth="2.3" strokeLinecap="round" />
                            <circle cx="21" cy="26" r="3" fill="#059669" stroke="#fff" strokeWidth="1.2" />
                            <circle cx="43" cy="26" r="3" fill="#059669" stroke="#fff" strokeWidth="1.2" />
                          </>
                        );
                        if (up && sign === 'zero') return (
                          <>
                            <path d="M 11 5 Q 32 47 53 5" fill="none" stroke="currentColor" strokeWidth="2.3" strokeLinecap="round" />
                            <circle cx="32" cy="26" r="3.2" fill="#d97706" stroke="#fff" strokeWidth="1.2" />
                          </>
                        );
                        if (!up && sign === 'zero') return (
                          <>
                            <path d="M 11 37 Q 32 15 53 37" fill="none" stroke="currentColor" strokeWidth="2.3" strokeLinecap="round" />
                            <circle cx="32" cy="26" r="3.2" fill="#d97706" stroke="#fff" strokeWidth="1.2" />
                          </>
                        );
                        if (up) return <path d="M 12 4 Q 32 34 52 4" fill="none" stroke="currentColor" strokeWidth="2.3" strokeLinecap="round" />;
                        return <path d="M 12 38 Q 32 24 52 38" fill="none" stroke="currentColor" strokeWidth="2.3" strokeLinecap="round" />;
                      })()}
                    </svg>
                  </div>

                  <div className="q-feature-grid">
                    {TOPICS.map((t) => {
                      const meta = TOPIC_META[t];
                      const Icon = meta.icon;
                      const active = topic === t;
                      return (
                        <button
                          key={t}
                          className={`q-feat-tile ${active ? 'active' : ''}`}
                          style={{ ['--accent' as string]: meta.color }}
                          onClick={() => { setTopic(t); setStepIdx(0); }}
                        >
                          <div className="q-feat-head">
                            <span className="q-feat-icon" style={{ color: meta.color }}><Icon size={13} /></span>
                            <span className="q-feat-name">{zh ? meta.zh : meta.en}</span>
                          </div>
                          <div className="q-feat-val">{renderFeatureVal(t)}</div>
                        </button>
                      );
                    })}
                  </div>

                  {/* Interactive Completing-the-Square 5-Step Visual Tiles */}
                  <div className="q-cts-card">
                    <div className="q-cts-head">
                      <span className="q-cts-title">
                        <Target size={13} /> {zh ? `配方法互動 ${ctsSteps.length} 步` : `Complete the Square (${ctsSteps.length} Steps)`}
                      </span>
                      <button
                        type="button"
                        className="q-link-btn"
                        onClick={() => { setRightTab('complete'); setCompleteSub('live'); setStepIdx(safeCtsIdx); setPlaying(false); }}
                      >
                        {zh ? '動畫與小測' : 'Animate & Quiz'} <ArrowRight size={12} />
                      </button>
                    </div>
                    <div className="q-cts-tiles">
                      {ctsSteps.map((s, idx) => (
                        <button
                          key={idx}
                          type="button"
                          className={`q-cts-tile ${idx === safeCtsIdx ? 'active' : idx < safeCtsIdx ? 'done' : ''}`}
                          onClick={() => setCtsIdx(idx)}
                          title={s.title}
                        >
                          <span className="q-cts-num">{idx + 1}</span>
                          <span className="q-cts-lbl">{s.title}</span>
                        </button>
                      ))}
                    </div>
                    {ctsSteps[safeCtsIdx] && (
                      <div className="q-cts-preview">
                        <div className="q-cts-math">
                          <MathText tex={ctsSteps[safeCtsIdx].formula} display />
                        </div>
                        <p className="q-cts-desc">{ctsSteps[safeCtsIdx].detail}</p>
                      </div>
                    )}
                  </div>
                </div>
              )}

              {(rightTab === 'steps' || rightTab === 'complete') && (
                <div className="q-steps-view">
                  {rightTab === 'steps' ? (
                    <div className="q-topic-pills">
                      {TOPICS.map((t) => (
                        <button
                          key={t}
                          className={topic === t ? 'active' : ''}
                          onClick={() => { setTopic(t); setStepIdx(0); setPlaying(false); }}
                        >
                          {zh ? TOPIC_META[t].zh.replace(' (h, k)', '') : TOPIC_META[t].en.replace(' (h, k)', '')}
                        </button>
                      ))}
                    </div>
                  ) : (
                    <div className="q-topic-pills">
                      <button className={completeSub === 'live' ? 'active' : ''} onClick={() => { setCompleteSub('live'); setStepIdx(0); setPlaying(false); }}>
                        {zh ? '目前函數（互動）' : 'Current (Live)'}
                      </button>
                      {SYMBOLIC_CASES.map((sc) => (
                        <button key={sc.id} className={completeSub === sc.id ? 'active' : ''} onClick={() => { setCompleteSub(sc.id as 'pxq' | 'general-abc'); setStepIdx(0); setPlaying(false); }}>
                          {zh ? sc.zh : sc.en}
                        </button>
                      ))}
                    </div>
                  )}

                  {/* Active highlighted step card */}
                  {activeSteps[stepIdx] && (
                    <div className="q-active-step">
                      <div className="q-step-meta">
                        <span className="q-step-num">{zh ? `步驟 ${stepIdx + 1} / ${activeSteps.length}` : `Step ${stepIdx + 1} / ${activeSteps.length}`}</span>
                        <strong>{activeSteps[stepIdx].title}</strong>
                      </div>
                      <div className="q-step-formula">
                        <MathText tex={activeSteps[stepIdx].formula} display />
                      </div>
                      <p className="q-step-desc">{activeSteps[stepIdx].detail}</p>
                      <div className="q-step-nav">
                        <button disabled={stepIdx === 0} onClick={() => { setPlaying(false); setStepIdx((s) => Math.max(0, s - 1)); }}>
                          <ArrowLeft size={13} /> {zh ? '上一步' : 'Prev'}
                        </button>
                        <button className="primary" onClick={() => { if (stepIdx >= activeSteps.length - 1) setStepIdx(0); setPlaying(!playing); }}>
                          {playing ? <Pause size={13} /> : <Play size={13} />} {playing ? (zh ? '暫停' : 'Pause') : (zh ? '播放' : 'Play')}
                        </button>
                        <button disabled={stepIdx >= activeSteps.length - 1} onClick={() => { setPlaying(false); setStepIdx((s) => Math.min(activeSteps.length - 1, s + 1)); }}>
                          {zh ? '下一步' : 'Next'} <ArrowRight size={13} />
                        </button>
                      </div>
                    </div>
                  )}

                  {/* Compact All-Steps List */}
                  <ol className="q-all-steps">
                    {activeSteps.map((s, i) => (
                      <li
                        key={i}
                        className={i === stepIdx ? 'current' : i < stepIdx ? 'done' : ''}
                        onClick={() => { setStepIdx(i); setPlaying(false); }}
                      >
                        <span className="q-li-idx">{i < stepIdx ? <Check size={11} /> : i + 1}</span>
                        <div className="q-li-body">
                          <div className="q-li-title">{s.title}</div>
                          <div className="q-li-math"><MathText tex={s.formula} /></div>
                        </div>
                      </li>
                    ))}
                  </ol>

                  {/* Interactive Vertex Check Quiz in Live Completing-the-Square */}
                  {rightTab === 'complete' && completeSub === 'live' && (
                    <div className="q-mini-quiz">
                      <div className="q-mq-title">{zh ? '即時小測：上述配方法對應的頂點坐標 (h, k) 是？' : 'Quick Check: What is the vertex (h, k)?'}</div>
                      <div className="q-mq-opts">
                        {liveQuiz.opts.map((optTex, idx) => {
                          const picked = quizChoice === idx;
                          const isRight = idx === liveQuiz.correctIdx;
                          return (
                            <button
                              key={idx}
                              className={`q-mq-btn ${picked ? (isRight ? 'ok' : 'bad') : ''}`}
                              onClick={() => setQuizChoice(idx)}
                            >
                              <MathText tex={optTex} />
                            </button>
                          );
                        })}
                      </div>
                      {quizChoice !== null && (
                        <div className={`q-mq-fb ${quizChoice === liveQuiz.correctIdx ? 'ok' : 'bad'}`}>
                          {quizChoice === liveQuiz.correctIdx
                            ? (zh ? '正確！括號內 (x − h) 反號讀出橫坐標 h，尾端常數即縱坐標 k。' : 'Correct! Reverse the sign inside (x − h) for h, and keep k.')
                            : (zh ? '再試試！留意頂點式 y = a(x − h)² + k 的符號方向。' : 'Try again! Watch the sign inside y = a(x − h)² + k.')}
                        </div>
                      )}
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>
        </section>
      </main>
    </div>
  );
}
