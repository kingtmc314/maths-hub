import React, { useState, useEffect, useRef } from 'react';
import {
  ChartArea,
  Orbit,
  Layers,
  BookOpen,
  Check,
  Copy,
  Calculator,
  Sparkles,
  Search,
  AlertCircle,
  LoaderCircle,
  X,
  RotateCcw,
} from 'lucide-react';
import { LanguageProvider, useLanguage, dictionary } from './i18n';
import { solve, defaults, methodFor, toTex } from './lib/solver';
import { presets, presetInput } from './lib/presets';
import { localFormula, localTex } from './lib/formulas';
import { textbookSections as formulaSections, exampleTagKeys, exampleMethods } from './lib/textbook';
import Graph from './components/Graph';
import Solid from './components/Solid';
import Derivation, { MathText } from './components/Derivation';

const QUICK_KEYS = ['^2', '^', 'sqrt(', 'cbrt(', 'abs(', 'sin(', 'cos(', 'ln(', 'exp(', 'pi', 'e'];

const CURATED_CHIPS = {
  area: [
    { label: 'x vs x²', f: 'x', g: 'x^2', a: '0', b: '1', variable: 'x' },
    { label: 'ln x [½,2]', f: 'ln(x)', g: '0', a: '1/2', b: '2', variable: 'x' },
    { label: '1/x vs x', f: '1/x', g: 'x', a: '1/2', b: '2', variable: 'x' },
    { label: '√(4−x²)', f: 'sqrt(4-x^2)', g: '0', a: '-2', b: '2', variable: 'x' },
    { label: 'x√(x+1)', f: 'x*sqrt(x+1)', g: '0', a: '0', b: '3', variable: 'x' },
    { label: '1/√x [0,1]', f: '1/sqrt(x)', g: '0', a: '0', b: '1', variable: 'x' },
    { label: '|x−1|', f: 'abs(x-1)', g: '0', a: '0', b: '3', variable: 'x' },
  ],
  volume: [
    { label: 'Sphere √(1−x²)', f: 'sqrt(1-x^2)', g: '0', a: '-1', b: '1', variable: 'x', axis: 'x-axis', axisValue: '0' },
    { label: 'Washer x, x²', f: 'x', g: 'x^2', a: '0', b: '1', variable: 'x', axis: 'x-axis', axisValue: '0' },
    { label: 'Shell (y-axis)', f: 'x-x^2', g: '0', a: '0', b: '1', variable: 'x', axis: 'y-axis', axisValue: '0' },
    { label: 'Offset y=−1', f: '2', g: '0', a: '0', b: '1', variable: 'x', axis: 'y=k', axisValue: '-1' },
    { label: 'Cross-axis', f: '1', g: '-1', a: '0', b: '1', variable: 'x', axis: 'x-axis', axisValue: '0' },
    { label: 'eˣ Disk', f: 'exp(x)', g: '0', a: '0', b: '1', variable: 'x', axis: 'x-axis', axisValue: '0' },
  ],
};

function ExpressionField({ label, value, onChange, colorClass, onFocusField, inputRef }) {
  return (
    <label className={`compact-field ${colorClass || ''}`}>
      <span>{label}</span>
      <input
        ref={inputRef}
        type="text"
        value={value}
        onFocus={onFocusField}
        onChange={(e) => onChange(e.target.value)}
        spellCheck={false}
        autoComplete="off"
        autoCapitalize="none"
      />
    </label>
  );
}

function AnswerCard({ result, language }) {
  const { t } = useLanguage();
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    setCopied(false);
  }, [result]);

  if (!result) {
    return (
      <div className="answer-card empty">
        <span className="empty-sym">∫</span>
        <p>{t('resultEmpty')}</p>
      </div>
    );
  }

  const sym = result.kind === 'area' ? 'A' : 'V';
  const mainTex = result.closed ? `${sym} = ${result.latex}` : result.formula;
  const numStr = result.numeric !== null && Number.isFinite(result.numeric)
    ? Number(result.numeric.toPrecision(8)).toString()
    : null;

  async function copyLatex() {
    try {
      await navigator.clipboard.writeText(mainTex);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {}
  }

  const intuition = (() => {
    if (language === 'zh') {
      if (result.kind === 'area') {
        return result.segments.length > 1
          ? `兩曲線在區間內有交點，已自動分成 ${result.segments.length} 段取 |f−g| 相加，確保總面積非負。`
          : `對每條薄切片計算 |f−g|·d${result.input.variable} 並從 ${result.input.a} 積分至 ${result.input.b}。`;
      }
      if (result.method === 'disk') return '切片垂直於旋轉軸且貼緊軸線，用實心圓盤法 π∫R² 計算體積。';
      if (result.method === 'washer') return '切片垂直於旋轉軸，用外圓減內孔 π∫(R²−r²)；若跨軸則內半徑自動為 0。';
      return '切片平行於旋轉軸，用圓柱殼法 2π∫(半徑×高) 疊加體積。';
    }
    if (result.kind === 'area') {
      return result.segments.length > 1
        ? `Curves cross inside the interval — automatically split into ${result.segments.length} positive pieces.`
        : `Integrates slice height |f−g| from ${result.input.a} to ${result.input.b}.`;
    }
    if (result.method === 'disk') return 'Perpendicular slices touch the axis — solid Disk Method π∫R².';
    if (result.method === 'washer') return 'Perpendicular slices form rings — Washer Method π∫(R²−r²), clamping r=0 if crossing axis.';
    return 'Parallel slices revolve into concentric shells — Shell Method 2π∫ρH.';
  })();

  return (
    <div className={`answer-card ${result.closed ? 'exact' : 'numeric-only'}`} data-testid="result">
      <div className="answer-head">
        <span className="eyebrow">
          <Check size={13} />
          {t(result.closed ? 'exactResult' : 'symbolicResult')}
        </span>
        <button className="mini-link" onClick={copyLatex}>
          {copied ? <Check size={13} /> : <Copy size={13} />} {t(copied ? 'copied' : 'copyLatex')}
        </button>
      </div>

      <div className="answer-main">
        <MathText tex={mainTex} />
      </div>

      {numStr && (
        <div className="numeric-pill">
          <span>{t('approxValue')}:</span>
          <strong>≈ {numStr}</strong>
          {!result.closed && <span className="pill-tag">Gauss-Legendre</span>}
        </div>
      )}

      {!result.closed && <p className="numeric-note">{t('notClosed')}</p>}

      <div className="answer-meta">
        <span className="meta-badge">{t(result.method === 'area' ? 'areaMethod' : result.method)}</span>
        {result.segments.length > 1 && <span className="meta-badge amber">{t('pieces')}: {result.segments.length}</span>}
      </div>

      <p className="intuition-tip">💡 {intuition}</p>
    </div>
  );
}

function PresetsDrawer({ open, onClose, onPick }) {
  const { t, language } = useLanguage();
  const [filter, setFilter] = useState('all');
  const [search, setSearch] = useState('');
  if (!open) return null;

  const idx = language === 'zh' ? 1 : 0;
  const list = presets.filter(
    (p) =>
      (filter === 'all' || p.kind === filter) &&
      (p.copy.flat().join(' ') + p.f + p.g + ' ' + p.id + ' ' + exampleTagKeys(p).flatMap((k) => dictionary[k] || []).join(' '))
        .toLowerCase()
        .includes(search.trim().toLowerCase())
  );

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="drawer-panel" onClick={(e) => e.stopPropagation()}>
        <div className="modal-head">
          <h3><Layers size={16} /> {t('presets')} ({presets.length})</h3>
          <button className="icon-button" onClick={onClose}><X size={16} /></button>
        </div>
        <div className="drawer-toolbar">
          <div className="segmented">
            {['all', 'area', 'volume'].map((k) => (
              <button key={k} className={filter === k ? 'selected' : ''} onClick={() => setFilter(k)}>{t(k)}</button>
            ))}
          </div>
          <label className="search-field">
            <Search size={14} />
            <input placeholder={t('search')} value={search} onChange={(e) => setSearch(e.target.value)} />
          </label>
        </div>
        <div className="drawer-list">
          {list.map((p) => {
            const { method } = exampleMethods(p);
            return (
              <article className="preset-item" key={p.id} onClick={() => { onPick(p); onClose(); }}>
                <div className="preset-top">
                  <strong>{p.copy[0][idx]}</strong>
                  <span className={`tag-pill method-${method}`}>{t(method === 'area' ? 'areaMethod' : method)}</span>
                </div>
                <div className="preset-math">
                  <MathText
                    tex={`${p.variable === 'x' ? 'y' : 'x'}=${toTex(p.f)},\\;${p.variable === 'x' ? 'y' : 'x'}=${toTex(p.g)},\\;[${toTex(p.a)},${toTex(p.b)}]`}
                    display={false}
                  />
                </div>
                <p className="preset-hint">{p.copy[2][idx]}</p>
              </article>
            );
          })}
          {!list.length && <p className="empty-text">{t('noExamples')}</p>}
        </div>
      </div>
    </div>
  );
}

function FormulaModal({ open, onClose }) {
  const { t, language } = useLanguage();
  const [active, setActive] = useState(formulaSections[0].id);
  if (!open) return null;
  const section = formulaSections.find((s) => s.id === active) || formulaSections[0];

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="formula-modal" onClick={(e) => e.stopPropagation()}>
        <div className="modal-head">
          <h3><BookOpen size={16} /> {t('formulas')}</h3>
          <button className="icon-button" onClick={onClose}><X size={16} /></button>
        </div>
        <div className="formula-tabs">
          {formulaSections.map((s) => (
            <button key={s.id} className={section.id === s.id ? 'selected' : ''} onClick={() => setActive(s.id)}>
              {localFormula(s.title, language)}
            </button>
          ))}
        </div>
        <div className="formula-scroll">
          {section.groups.map((g, i) => (
            <div className="formula-group-card" key={i}>
              <h4>{localFormula(g.heading, language)}</h4>
              {g.rows.map((r, j) => (
                <div className="formula-item" key={j}>
                  <div className="formula-item-head">
                    <span>{localFormula(r.name, language)}</span>
                    <span className="ref-num">{r.reference.number}</span>
                  </div>
                  <MathText tex={localTex(r.tex, language)} />
                  {r.note && <p>{localFormula(r.note, language)}</p>}
                </div>
              ))}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

class ErrorBoundary extends React.Component {
  state = { error: false };
  static getDerivedStateFromError() { return { error: true }; }
  render() {
    return this.state.error ? <div className="error-message">{this.props.message}</div> : this.props.children;
  }
}

function StudioWorkspace() {
  const { t, language, setLanguage } = useLanguage();
  const [kind, setKind] = useState(() => (window.location.hash.includes('volume') ? 'volume' : 'area'));
  const [input, setInput] = useState(() => ({ ...defaults.area }));
  const [result, setResult] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [rightTab, setRightTab] = useState('graph');
  const [presetsOpen, setPresetsOpen] = useState(false);
  const [formulasOpen, setFormulasOpen] = useState(false);
  const [focusedField, setFocusedField] = useState('f');
  const calcId = useRef(0);
  const fRef = useRef(null);
  const gRef = useRef(null);
  const aRef = useRef(null);
  const bRef = useRef(null);

  const isVolume = kind === 'volume';

  async function runSolve(nextInput, nextKind) {
    const id = ++calcId.current;
    setBusy(true);
    setError('');
    try {
      const solved = await solve(nextInput, nextKind);
      if (id === calcId.current) setResult(solved);
    } catch (e) {
      if (id === calcId.current) {
        setResult(null);
        setError(e.code || 'unexpectedError');
      }
    }
    if (id === calcId.current) setBusy(false);
  }

  // Auto-solve initial example on first mount so studio opens rich and alive!
  useEffect(() => {
    runSolve(input, kind);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function switchKind(nextKind) {
    if (nextKind === kind) return;
    setKind(nextKind);
    const nextInp = { ...defaults[nextKind] };
    setInput(nextInp);
    if (nextKind === 'area' && rightTab === 'solid') setRightTab('graph');
    if (nextKind === 'volume' && rightTab === 'graph') setRightTab('solid');
    runSolve(nextInp, nextKind);
  }

  function updateField(key, val) {
    setInput((prev) => ({ ...prev, [key]: val }));
    setError('');
  }

  function insertToken(tok) {
    const map = { f: fRef, g: gRef, a: aRef, b: bRef };
    const el = map[focusedField]?.current;
    const cur = String(input[focusedField] || '');
    const s = el?.selectionStart ?? cur.length;
    const e = el?.selectionEnd ?? cur.length;
    const nextVal = cur.slice(0, s) + tok + cur.slice(e);
    updateField(focusedField, nextVal);
    requestAnimationFrame(() => {
      el?.focus();
      el?.setSelectionRange(s + tok.length, s + tok.length);
    });
  }

  function loadChip(chip) {
    const nextInp = {
      ...defaults[kind],
      ...chip,
      axis: chip.axis || input.axis || 'x-axis',
      axisValue: chip.axisValue ?? '0',
    };
    setInput(nextInp);
    runSolve(nextInp, kind);
  }

  function loadPreset(preset) {
    const nextKind = preset.kind;
    const nextInp = presetInput(preset);
    setKind(nextKind);
    setInput(nextInp);
    if (nextKind === 'area' && rightTab === 'solid') setRightTab('graph');
    runSolve(nextInp, nextKind);
  }

  const varName = input.variable;

  return (
    <div className="studio-root">
      {/* SINGLE 48px COMPACT TOPBAR */}
      <header className="studio-topbar">
        <div className="brand-inline">
          <span className="brand-badge">∫</span>
          <span className="brand-name">IntegCalc Lab</span>
          <span className="brand-sub">HKDSE M2</span>
        </div>

        <div className="mode-pill-group" role="tablist">
          <button
            className={`mode-pill ${!isVolume ? 'active' : ''}`}
            onClick={() => switchKind('area')}
          >
            <ChartArea size={14} /> {t('area')}
          </button>
          <button
            className={`mode-pill ${isVolume ? 'active' : ''}`}
            onClick={() => switchKind('volume')}
          >
            <Orbit size={14} /> {t('volume')}
          </button>
        </div>

        <div className="topbar-actions">
          <button className="hdr-btn" onClick={() => setPresetsOpen(true)}>
            <Layers size={14} /> <span>{t('presets')}</span>
          </button>
          <button className="hdr-btn" onClick={() => setFormulasOpen(true)}>
            <BookOpen size={14} /> <span>{t('formulas')}</span>
          </button>
          <button
            className="hdr-btn"
            onClick={() => setLanguage(language === 'zh' ? 'en' : 'zh')}
          >
            {language === 'zh' ? 'EN' : '繁中'}
          </button>
        </div>
      </header>

      {/* STRICT 100dvh 2-COLUMN COCKPIT */}
      <main className="cockpit-grid">
        {/* LEFT COLUMN: Controls + Keypad + Presets + Exact/Numeric Answer */}
        <section className="cockpit-left">
          <div className="left-scroll">
            <div className="quick-chip-row">
              {CURATED_CHIPS[kind].map((chip, idx) => {
                const isActive =
                  input.f === chip.f &&
                  input.g === chip.g &&
                  input.a === chip.a &&
                  input.b === chip.b;
                return (
                  <button
                    key={idx}
                    className={`chip-btn ${isActive ? 'active' : ''}`}
                    onClick={() => loadChip(chip)}
                  >
                    {chip.label}
                  </button>
                );
              })}
            </div>

            <div className="input-panel">
              <div className="input-header-row">
                <span className="section-cap">{t('parameters')}</span>
                <div className="dx-toggle">
                  <button
                    className={varName === 'x' ? 'selected' : ''}
                    onClick={() => {
                      if (varName === 'y') {
                        const next = { ...input, variable: 'x', f: input.f.replace(/\by\b/g, 'x'), g: input.g.replace(/\by\b/g, 'x') };
                        setInput(next);
                        runSolve(next, kind);
                      }
                    }}
                  >
                    dx
                  </button>
                  <button
                    className={varName === 'y' ? 'selected' : ''}
                    onClick={() => {
                      if (varName === 'x') {
                        const next = { ...input, variable: 'y', f: input.f.replace(/\bx\b/g, 'y'), g: input.g.replace(/\bx\b/g, 'y') };
                        setInput(next);
                        runSolve(next, kind);
                      }
                    }}
                  >
                    dy
                  </button>
                </div>
              </div>

              <div className="curve-inputs">
                <ExpressionField
                  label={`${varName === 'x' ? 'y' : 'x'} = f(${varName})`}
                  value={input.f}
                  onChange={(v) => updateField('f', v)}
                  colorClass="field-f"
                  onFocusField={() => setFocusedField('f')}
                  inputRef={fRef}
                />
                <ExpressionField
                  label={`${varName === 'x' ? 'y' : 'x'} = g(${varName})`}
                  value={input.g}
                  onChange={(v) => updateField('g', v)}
                  colorClass="field-g"
                  onFocusField={() => setFocusedField('g')}
                  inputRef={gRef}
                />
              </div>

              <div className="bounds-row">
                <ExpressionField
                  label={t('lowerBound')}
                  value={input.a}
                  onChange={(v) => updateField('a', v)}
                  onFocusField={() => setFocusedField('a')}
                  inputRef={aRef}
                />
                <ExpressionField
                  label={t('upperBound')}
                  value={input.b}
                  onChange={(v) => updateField('b', v)}
                  onFocusField={() => setFocusedField('b')}
                  inputRef={bRef}
                />
              </div>

              <div className="mini-keypad" aria-label={t('insert')}>
                {QUICK_KEYS.map((k) => (
                  <button type="button" key={k} onClick={() => insertToken(k)}>
                    {k}
                  </button>
                ))}
              </div>

              {isVolume && (
                <div className="axis-row">
                  <label className="axis-select-wrap">
                    <span>{t('axis')}</span>
                    <select value={input.axis} onChange={(e) => updateField('axis', e.target.value)}>
                      <option value="x-axis">{t('xAxis')}</option>
                      <option value="y-axis">{t('yAxis')}</option>
                      <option value="y=k">y = k</option>
                      <option value="x=h">x = h</option>
                    </select>
                  </label>
                  {input.axis.includes('=') && (
                    <label className="axis-val-wrap">
                      <span>{input.axis === 'y=k' ? 'k =' : 'h ='}</span>
                      <input
                        type="text"
                        value={input.axisValue}
                        onChange={(e) => updateField('axisValue', e.target.value)}
                      />
                    </label>
                  )}
                  <span className="method-chip">{t(methodFor(input))}</span>
                </div>
              )}

              {error && (
                <div className="error-message" role="alert">
                  <AlertCircle size={15} />
                  <span>{t(error)}</span>
                </div>
              )}

              <div className="action-row">
                <button
                  className="button primary calc-btn"
                  disabled={busy}
                  onClick={() => runSolve(input, kind)}
                >
                  {busy ? <LoaderCircle className="spin" size={15} /> : <Calculator size={15} />}
                  {t(busy ? 'calculating' : 'calculate')}
                </button>
                <button
                  className="icon-button reset-btn"
                  title={t('reset')}
                  onClick={() => {
                    const next = { ...defaults[kind] };
                    setInput(next);
                    runSolve(next, kind);
                  }}
                >
                  <RotateCcw size={15} />
                </button>
              </div>
            </div>

            <AnswerCard result={result} language={language} />
          </div>
        </section>

        {/* RIGHT COLUMN: Tabbed 2D Graph / 3D Solid / Step-by-Step Derivation */}
        <section className="cockpit-right">
          <div className="stage-tabs" role="tablist">
            <button
              className={`stage-tab ${rightTab === 'graph' ? 'active' : ''}`}
              onClick={() => setRightTab('graph')}
            >
              <ChartArea size={14} /> {t('tabGraph')}
            </button>
            {isVolume && (
              <button
                className={`stage-tab ${rightTab === 'solid' ? 'active' : ''}`}
                onClick={() => setRightTab('solid')}
              >
                <Orbit size={14} /> {t('tabSolid')}
              </button>
            )}
            <button
              className={`stage-tab ${rightTab === 'derivation' ? 'active' : ''}`}
              onClick={() => setRightTab('derivation')}
            >
              <Sparkles size={14} /> {t('tabDerivation')}
            </button>
          </div>

          <div className="stage-viewport">
            <ErrorBoundary message={t('renderError')}>
              {rightTab === 'graph' && (
                <div className="stage-full">
                  <Graph
                    input={{
                      ...input,
                      axis: isVolume ? input.axis : null,
                      axisValue: input.axis.includes('=') ? input.axisValue : '0',
                    }}
                    result={result}
                  />
                </div>
              )}
              {rightTab === 'solid' && isVolume && (
                <div className="stage-full">
                  <Solid
                    input={{
                      ...input,
                      axisValue: input.axis.includes('=') ? input.axisValue : '0',
                    }}
                  />
                </div>
              )}
              {rightTab === 'derivation' && (
                result ? (
                  <Derivation result={result} />
                ) : (
                  <div className="graph-empty">{t('resultEmpty')}</div>
                )
              )}
            </ErrorBoundary>
          </div>
        </section>
      </main>

      <PresetsDrawer open={presetsOpen} onClose={() => setPresetsOpen(false)} onPick={loadPreset} />
      <FormulaModal open={formulasOpen} onClose={() => setFormulasOpen(false)} />
    </div>
  );
}

export default function App() {
  return (
    <LanguageProvider>
      <StudioWorkspace />
    </LanguageProvider>
  );
}
