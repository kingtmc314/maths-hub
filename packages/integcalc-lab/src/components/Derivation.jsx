import React, { useState, useEffect, useRef } from 'react';
import katex from 'katex';
import { Play, Pause, RotateCcw, ChevronLeft, ChevronRight } from 'lucide-react';
import Graph from './Graph';
import { useLanguage } from '../i18n';
import { cn, ln, toTex } from '../lib/solver';

export function MathText({ tex, display = true, className = '' }) {
  let html;
  try {
    html = katex.renderToString(tex || '', {
      displayMode: display,
      throwOnError: false,
      strict: false,
      macros: { '\\d': '\\mathrm{d}' },
      trust: false,
    });
  } catch {
    html = '';
  }
  return <div className={'math ' + className} dangerouslySetInnerHTML={{ __html: html }} />;
}

function CrossSection({ result, phase, stack = false }) {
  const p = result.input;
  const method = result.method;
  const { t } = useLanguage();
  const a = cn(p.a), b = cn(p.b);
  const v = a + (b - a) * (0.2 + 0.6 * phase);
  const f = ln(p.f, v, p.variable);
  const g = ln(p.g, v, p.variable);
  const k = cn(p.axisValue || '0');
  const R = Number.isFinite(f) && Number.isFinite(g) ? Math.max(Math.abs(f - k), Math.abs(g - k)) : 1;
  const r = Number.isFinite(f) && Number.isFinite(g) && (f - k) * (g - k) > 0 ? Math.min(Math.abs(f - k), Math.abs(g - k)) : 0;
  const inner = R > 0 ? (r / R) * 56 : 0;

  return (
    <div className="cross-section">
      <svg viewBox="0 0 280 150" role="img" aria-label={t(method)}>
        {method === 'shell' ? (
          <g>
            <path d="M75 36 L75 112 A65 20 0 0 0 205 112 L205 36" fill="#cce5dc" stroke="#0f766e" strokeWidth="2" />
            <ellipse cx="140" cy="36" rx="65" ry="20" fill="#e6f5f2" stroke="#0f766e" strokeWidth="2" />
            <ellipse cx="140" cy="36" rx="57" ry="15" fill="#fff" stroke="#0f766e" />
            <line x1="140" y1="36" x2="205" y2="36" stroke="#d97706" strokeWidth="2" />
            <text x="168" y="28">ρ</text>
            <text x="218" y="80">H</text>
            <line x1="215" y1="38" x2="215" y2="112" stroke="#d97706" strokeWidth="1.5" />
          </g>
        ) : stack ? (
          <g>
            {Array.from({ length: 9 }, (_, i) => (
              <g key={i} transform={`translate(${i * 10},${-i * 2.5})`} opacity={0.45 + 0.05 * i}>
                <ellipse cx="86" cy="96" rx="48" ry="24" fill="#cce5dc" stroke="#0f766e" />
                {method === 'washer' && inner > 0 && (
                  <ellipse cx="86" cy="96" rx={inner * 0.7} ry={inner * 0.35} fill="#fff" stroke="#0f766e" />
                )}
              </g>
            ))}
            <text x="212" y="122">Δ{p.variable}</text>
          </g>
        ) : (
          <g>
            <circle cx="132" cy="75" r="56" fill="#cce5dc" stroke="#0f766e" strokeWidth="2" />
            {method === 'washer' && inner > 0 && <circle cx="132" cy="75" r={inner} fill="#fff" stroke="#0f766e" strokeWidth="2" />}
            <line x1="132" y1="75" x2="188" y2="75" stroke="#d97706" strokeWidth="2" />
            <text x="158" y="67">R</text>
            {inner > 0 && (
              <>
                <line x1="132" y1="75" x2={132 - inner * 0.707} y2={75 - inner * 0.707} stroke="#7c3aed" strokeWidth="2" />
                <text x={132 - inner * 0.45 - 14} y={75 - inner * 0.45}>r</text>
              </>
            )}
          </g>
        )}
      </svg>
      <MathText tex={method === 'shell' ? '2\\pi\\rho H' : method === 'washer' ? '\\pi(R^2-r^2)' : '\\pi R^2'} display={false} />
    </div>
  );
}

export default function Derivation({ result }) {
  const { t } = useLanguage();
  const [position, setPosition] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [speed, setSpeed] = useState(1);
  const frame = useRef(null);

  useEffect(() => {
    setPosition(0);
    setPlaying(false);
  }, [result]);

  useEffect(() => {
    if (!playing) return;
    let previous;
    let lastPaint = 0;
    function tick(time) {
      if (previous === undefined) previous = time;
      if (time - lastPaint > 30) {
        const delta = ((time - previous) / 3800) * speed;
        setPosition((p) => {
          const next = Math.min(5.999, p + delta);
          if (next >= 5.999) setPlaying(false);
          return next;
        });
        previous = time;
        lastPaint = time;
      }
      frame.current = requestAnimationFrame(tick);
    }
    frame.current = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame.current);
  }, [playing, speed]);

  const stage = Math.min(5, Math.floor(position));
  const phase = position - stage;
  const p = result.input;
  const v = p.variable;
  const m = result.method;
  const isArea = m === 'area';
  const symbol = isArea ? 'A' : 'V';

  const delta = isArea
    ? `\\Delta A\\approx|f(${v})-g(${v})|\\Delta ${v}`
    : m === 'shell'
    ? `\\Delta V\\approx2\\pi\\rho(${v})H(${v})\\Delta ${v}`
    : m === 'washer'
    ? `\\Delta V\\approx\\pi\\left(R(${v})^2-r(${v})^2\\right)\\Delta ${v}`
    : `\\Delta V\\approx\\pi R(${v})^2\\Delta ${v}`;

  const element = isArea
    ? `|f(${v}_i^*)-g(${v}_i^*)|`
    : m === 'shell'
    ? `2\\pi\\rho(${v}_i^*)H(${v}_i^*)`
    : m === 'washer'
    ? `\\pi(R(${v}_i^*)^2-r(${v}_i^*)^2)`
    : `\\pi R(${v}_i^*)^2`;

  const finalEq = result.closed
    ? `${symbol}=${result.latex}`
    : result.numeric !== null
    ? `${result.formula}\\;\\approx\\;${Number(result.numeric.toPrecision(8))}`
    : result.formula;

  const eqPrefix = p.variable === 'y' ? 'x' : 'y';
  const equations = [
    `${eqPrefix}=${toTex(p.f)},\\quad ${eqPrefix}=${toTex(p.g)}`,
    delta,
    `${symbol}\\approx\\sum_{i=1}^{n}${element}\\Delta ${v}`,
    result.formula,
    result.antiTex ? `${symbol}=${result.antiTex}` : result.formula,
    finalEq,
  ];

  const body =
    stage < 4
      ? t(`${m}Step${stage}`)
      : stage === 4
      ? t(result.antiTex ? 'antiExplain' : 'antiUnavailable')
      : t(result.closed ? 'evaluateExplain' : 'antiUnavailable');

  const jump = (i) => {
    setPlaying(false);
    setPosition(Math.max(0, Math.min(5, i)));
  };

  return (
    <section className="derivation-pane" data-testid="derivation">
      <div className="stage-track">
        {Array.from({ length: 6 }, (_, i) => (
          <button
            key={i}
            aria-current={stage === i ? 'step' : undefined}
            className={i === stage ? 'current' : i < stage ? 'done' : ''}
            onClick={() => jump(i)}
            title={t(`stage${i}`)}
          >
            <span>0{i + 1}</span>
            <small>{t(`stage${i}`)}</small>
          </button>
        ))}
      </div>

      {/* Zero duplicate WebGL canvas! Lightweight 2D Graph + SVG CrossSection only */}
      <div className="derivation-body">
        <div className="derivation-visual">
          <Graph input={{ ...p, axis: isArea ? null : p.axis }} stage={stage} phase={phase} compact showControls={false} />
          {!isArea && <CrossSection result={result} phase={phase} stack={stage >= 2} />}
        </div>

        <div className="derivation-narrative" key={stage}>
          <span className="eyebrow">{t('stage')} {stage + 1} / 6</span>
          <h3>{t(`stage${stage}`)}</h3>
          <div className={'equation-box ' + (stage === 5 ? 'final-equation' : '')}>
            <MathText tex={equations[stage]} />
          </div>
          <h4>{t('explanation')}</h4>
          <p>{body}</p>
          {(stage === 3 || stage === 4) && result.segments.length > 1 && <p className="callout">{t('splitNote')}</p>}
        </div>
      </div>

      <div className="player">
        <div className="player-buttons">
          <button
            className="button primary play-button"
            onClick={() => {
              if (position >= 5.999) setPosition(0);
              setPlaying(!playing);
            }}
          >
            {playing ? <Pause size={14} /> : <Play size={14} />} {t(playing ? 'pause' : 'play')}
          </button>
          <button className="icon-button" aria-label={t('replay')} onClick={() => { setPosition(0); setPlaying(true); }}>
            <RotateCcw size={14} />
          </button>
          <button className="icon-button" disabled={stage === 0} aria-label={t('previous')} onClick={() => jump(stage - 1)}>
            <ChevronLeft size={16} />
          </button>
          <button className="icon-button" disabled={stage === 5} aria-label={t('next')} onClick={() => jump(stage + 1)}>
            <ChevronRight size={16} />
          </button>
        </div>
        <input
          aria-label={t('scrub')}
          type="range"
          min="0"
          max="5.999"
          step="0.01"
          value={position}
          onChange={(e) => {
            setPlaying(false);
            setPosition(Number(e.target.value));
          }}
        />
        <select aria-label={t('speed')} value={speed} onChange={(e) => setSpeed(Number(e.target.value))}>
          {[0.5, 1, 1.5, 2].map((s) => (
            <option value={s} key={s}>{s}×</option>
          ))}
        </select>
      </div>
    </section>
  );
}
