import { useMemo, useState } from 'react';
import katex from 'katex';
import { Lightbulb, Plus, Trash2, Users } from 'lucide-react';
import {
  combineGroups, formatDecimalApprox, formatLatex, isIntegerRational,
  isSqrtExactInteger, parseRational, toNumber, type GroupInput,
} from './math';
import type { Language } from './topics';
import './combined-groups.css';

interface GroupDraft {
  id: number;
  label: string;
  n: string;
  mean: string;
  sd: string;
}

const GROUP_COLORS = [
  { hex: '#0f766e', bg: '#ecfdf5', border: '#99f6e4' },
  { hex: '#0284c7', bg: '#f0f9ff', border: '#bae6fd' },
  { hex: '#7c3aed', bg: '#f5f3ff', border: '#ddd6fe' },
  { hex: '#d97706', bg: '#fffbeb', border: '#fde68a' },
];

const PRESETS: { id: string; zh: string; en: string; groups: Omit<GroupDraft, 'id'>[] }[] = [
  {
    id: 'classes',
    zh: '兩班測驗 (HKDSE)',
    en: 'Two Classes (HKDSE)',
    groups: [
      { label: 'A', n: '20', mean: '65', sd: '6' },
      { label: 'B', n: '30', mean: '75', sd: '8' },
    ],
  },
  {
    id: 'heights',
    zh: '男女生身高',
    en: 'Boys & Girls',
    groups: [
      { label: 'A', n: '18', mean: '172', sd: '5' },
      { label: 'B', n: '22', mean: '160', sd: '4' },
    ],
  },
  {
    id: 'three',
    zh: '三組合併',
    en: 'Three Groups',
    groups: [
      { label: 'A', n: '10', mean: '12', sd: '2' },
      { label: 'B', n: '15', mean: '18', sd: '3' },
      { label: 'C', n: '5', mean: '24', sd: '4' },
    ],
  },
  {
    id: 'fractions',
    zh: '分數精確值',
    en: 'Exact Fractions',
    groups: [
      { label: 'A', n: '4', mean: '3/2', sd: '1/2' },
      { label: 'B', n: '6', mean: '5/2', sd: '1' },
    ],
  },
];

function KaTeX({ tex, block = false }: { tex: string; block?: boolean }) {
  const html = useMemo(
    () => katex.renderToString(tex, { throwOnError: false, displayMode: block, strict: 'ignore' }),
    [tex, block],
  );
  return <span className={block ? 'cg-katex-block' : 'cg-katex-inline'} dangerouslySetInnerHTML={{ __html: html }} />;
}

const f = formatLatex;
const smartP = (r: { numerator: bigint; denominator: bigint }) =>
  r.numerator < 0n || r.denominator !== 1n ? `\\left(${f(r)}\\right)` : f(r);

export default function CombinedGroupsLab({ lang }: { lang: Language }) {
  const t = (zh: string, en: string) => (lang === 'zh' ? zh : en);
  const [groups, setGroups] = useState<GroupDraft[]>(() =>
    PRESETS[0].groups.map((g, i) => ({ ...g, id: i + 1 })),
  );
  const [hoverIdx, setHoverIdx] = useState<number | 'combined' | null>(null);

  const loadPreset = (presetIndex: number) => {
    setGroups(PRESETS[presetIndex].groups.map((g, i) => ({ ...g, id: i + 1 })));
  };

  const updateGroup = (idx: number, field: 'n' | 'mean' | 'sd' | 'label', value: string) => {
    setGroups(prev => prev.map((g, i) => (i === idx ? { ...g, [field]: value } : g)));
  };

  const addGroup = () => {
    if (groups.length >= 4) return;
    const nextLetter = String.fromCharCode(65 + groups.length);
    setGroups(prev => [...prev, { id: Date.now(), label: nextLetter, n: '10', mean: '70', sd: '5' }]);
  };

  const removeGroup = (idx: number) => {
    if (groups.length <= 2) return;
    setGroups(prev => prev.filter((_, i) => i !== idx));
  };

  const computed = useMemo(() => {
    try {
      const parsed: GroupInput[] = groups.map((g, idx) => {
        const nTrim = g.n.trim();
        if (!/^\d+$/.test(nTrim) || Number(nTrim) <= 0) {
          throw new Error(t(`第 ${idx + 1} 組的人數 n 必須是正整數。`, `Group ${idx + 1}: count n must be a positive integer.`));
        }
        const n = Number(nTrim);
        if (!Number.isSafeInteger(n) || n > 1_000_000) {
          throw new Error(t(`第 ${idx + 1} 組人數過大。`, `Group ${idx + 1}: count n is too large.`));
        }
        let mean;
        try { mean = parseRational(g.mean); } catch {
          throw new Error(t(`第 ${idx + 1} 組平均數無效（可填小數或分數）。`, `Group ${idx + 1}: invalid mean (decimals or fractions allowed).`));
        }
        let sd;
        try { sd = parseRational(g.sd); } catch {
          throw new Error(t(`第 ${idx + 1} 組標準差無效（須為非負數）。`, `Group ${idx + 1}: invalid SD (must be non-negative).`));
        }
        if (sd.numerator < 0n) {
          throw new Error(t(`第 ${idx + 1} 組標準差不可為負數。`, `Group ${idx + 1}: SD cannot be negative.`));
        }
        return { label: g.label.trim() || String.fromCharCode(65 + idx), n, mean, sd };
      });
      return { result: combineGroups(parsed), error: null };
    } catch (e) {
      return { result: null, error: e instanceof Error ? e.message : 'Invalid input' };
    }
  }, [groups, lang]);

  const res = computed.result;

  const renderChart = () => {
    if (!res) return null;
    const items = res.groups.map((g, idx) => ({
      label: g.label,
      n: g.n,
      mean: toNumber(g.mean),
      sd: toNumber(g.sd),
      color: GROUP_COLORS[idx % GROUP_COLORS.length].hex,
    }));
    const combMean = res.meanApprox;
    const combSd = res.sdApprox;
    const allLo = Math.min(...items.map(g => g.mean - Math.max(g.sd * 1.6, 1)), combMean - Math.max(combSd * 1.6, 1));
    const allHi = Math.max(...items.map(g => g.mean + Math.max(g.sd * 1.6, 1)), combMean + Math.max(combSd * 1.6, 1));
    const span = allHi - allLo || 10;
    const xmin = allLo - span * 0.06;
    const xmax = allHi + span * 0.06;

    const W = 620;
    const rowH = 34;
    const T = 18;
    const L = 74;
    const R = 598;
    const B = T + (items.length + 1) * rowH + 14;
    const H = B + 28;
    const x = (v: number) => L + ((v - xmin) / (xmax - xmin)) * (R - L);
    const ticks = Array.from({ length: 6 }, (_, i) => xmin + ((xmax - xmin) * i) / 5);

    return (
      <div className="cg-chart-wrap">
        <div className="cg-chart-head">
          <strong>{t('各組與合併分佈對照圖 (x̄ ± σ)', 'Group vs Combined Distribution (x̄ ± σ)')}</strong>
          <span className="cg-chart-sub">
            {hoverIdx === 'combined'
              ? `${t('合併組', 'Combined')} · N = ${res.totalN} · x̄ = ${formatDecimalApprox(combMean)} · σ = ${formatDecimalApprox(combSd)}`
              : typeof hoverIdx === 'number' && items[hoverIdx]
                ? `${t('組', 'Group')} ${items[hoverIdx].label} · n = ${items[hoverIdx].n} (${((items[hoverIdx].n / res.totalN) * 100).toFixed(1)}%) · x̄ = ${formatDecimalApprox(items[hoverIdx].mean)} · σ = ${formatDecimalApprox(items[hoverIdx].sd)}`
                : t('滑鼠移至區間條可查看各組權重與數值', 'Hover any bar to inspect group weight & spread')}
          </span>
        </div>
        <svg className="cg-svg" viewBox={`0 0 ${W} ${H}`} role="img" aria-label={t('合併組分佈比較圖', 'Combined groups comparison chart')}>
          {ticks.map((v, i) => {
            const px = x(v);
            return (
              <g key={i}>
                <line x1={px} x2={px} y1={T} y2={B} stroke="#ecf1eb" strokeDasharray="3 4" />
                <text x={px} y={B + 17} textAnchor="middle" fill="#64748b" fontSize={10.5} fontWeight={600}>{formatDecimalApprox(v)}</text>
              </g>
            );
          })}
          <line x1={L} x2={R} y1={B} y2={B} stroke="#9fb3a7" strokeWidth={1.2} />

          {/* Vertical combined mean reference line */}
          <line x1={x(combMean)} x2={x(combMean)} y1={T} y2={B} stroke="#14533f" strokeWidth={1.8} strokeDasharray="4 3" />

          {items.map((g, idx) => {
            const cy = T + idx * rowH + 18;
            const xL = x(g.mean - g.sd);
            const xR = x(g.mean + g.sd);
            const xM = x(g.mean);
            const rDot = Math.max(4, Math.min(8, 3 + (g.n / res.totalN) * 8));
            return (
              <g
                key={idx}
                className="cg-hover-row"
                onMouseEnter={() => setHoverIdx(idx)}
                onMouseLeave={() => setHoverIdx(null)}
              >
                <text x={L - 8} y={cy + 4} textAnchor="end" fill={g.color} fontSize={11} fontWeight={800}>
                  {t(`組 ${g.label}`, `Grp ${g.label}`)} ({g.n})
                </text>
                <rect x={xL} y={cy - 6} width={Math.max(2, xR - xL)} height={12} rx={6} fill={g.color} opacity={0.22} />
                <line x1={xL} x2={xR} y1={cy} y2={cy} stroke={g.color} strokeWidth={2.4} />
                <line x1={xL} x2={xL} y1={cy - 6} y2={cy + 6} stroke={g.color} strokeWidth={2} />
                <line x1={xR} x2={xR} y1={cy - 6} y2={cy + 6} stroke={g.color} strokeWidth={2} />
                <circle cx={xM} cy={cy} r={rDot} fill={g.color} stroke="#fff" strokeWidth={1.6} />
              </g>
            );
          })}

          {/* Combined row at bottom */}
          {(() => {
            const cy = T + items.length * rowH + 22;
            const xL = x(combMean - combSd);
            const xR = x(combMean + combSd);
            const xM = x(combMean);
            return (
              <g
                className="cg-hover-row"
                onMouseEnter={() => setHoverIdx('combined')}
                onMouseLeave={() => setHoverIdx(null)}
              >
                <line x1={L} x2={R} y1={cy - 17} y2={cy - 17} stroke="#e2e8f0" />
                <text x={L - 8} y={cy + 4} textAnchor="end" fill="#14533f" fontSize={11.5} fontWeight={800}>
                  {t('合併組', 'Combined')}
                </text>
                <rect x={xL} y={cy - 8} width={Math.max(2, xR - xL)} height={16} rx={8} fill="rgba(20, 83, 63, 0.18)" stroke="#14533f" strokeWidth={1.6} />
                <polygon points={`${xM},${cy - 8} ${xM + 7},${cy} ${xM},${cy + 8} ${xM - 7},${cy}`} fill="#14533f" stroke="#fff" strokeWidth={1.5} />
              </g>
            );
          })()}
        </svg>
      </div>
    );
  };

  const withinPct = res && res.varianceApprox > 0 ? (toNumber(res.withinVariance) / res.varianceApprox) * 100 : 100;
  const betweenPct = res && res.varianceApprox > 0 ? (toNumber(res.betweenVariance) / res.varianceApprox) * 100 : 0;
  const maxGroupSd = res ? Math.max(...res.groups.map(g => toNumber(g.sd))) : 0;
  const biggerThanAll = res ? res.sdApprox > maxGroupSd + 1e-9 : false;

  return (
    <div className="cg-layout">
      {/* Left column: Group Inputs + Instant Combined KPIs */}
      <div className="cg-left">
        <section className="panel cg-editor-card">
          <div className="cg-card-top">
            <div className="cg-title-row">
              <span className="panel-icon"><Users size={15} /></span>
              <div>
                <h3>{t('合併組平均數與標準差', 'Combined-Group Mean & SD')}</h3>
                <small>{t('支援 2–4 組 · 精確分數與根式推導', '2–4 GROUPS · EXACT RATIONAL & RADICAL ENGINE')}</small>
              </div>
            </div>
            <button type="button" className="cg-add-btn" disabled={groups.length >= 4} onClick={addGroup}>
              <Plus size={13} /> {t('新增組別', 'Add group')}
            </button>
          </div>

          <div className="cg-presets" role="group" aria-label={t('預設例題', 'Presets')}>
            {PRESETS.map((p, idx) => (
              <button key={p.id} type="button" className="cg-preset-btn" onClick={() => loadPreset(idx)}>
                {lang === 'zh' ? p.zh : p.en}
              </button>
            ))}
          </div>

          <div className="cg-groups-list">
            {groups.map((g, idx) => {
              const col = GROUP_COLORS[idx % GROUP_COLORS.length];
              return (
                <div key={g.id} className="cg-group-row" style={{ borderLeftColor: col.hex, background: col.bg }}>
                  <div className="cg-group-badge" style={{ background: col.hex }}>
                    <input
                      type="text"
                      value={g.label}
                      maxLength={8}
                      aria-label={t(`第 ${idx + 1} 組名稱`, `Group ${idx + 1} name`)}
                      onChange={e => updateGroup(idx, 'label', e.target.value)}
                    />
                  </div>
                  <label>
                    <span>n<sub>{idx + 1}</sub></span>
                    <input
                      type="text"
                      inputMode="numeric"
                      value={g.n}
                      aria-label={t(`組 ${g.label} 人數`, `Group ${g.label} count`)}
                      onChange={e => updateGroup(idx, 'n', e.target.value)}
                    />
                  </label>
                  <label>
                    <span>x̄<sub>{idx + 1}</sub></span>
                    <input
                      type="text"
                      inputMode="decimal"
                      value={g.mean}
                      aria-label={t(`組 ${g.label} 平均數`, `Group ${g.label} mean`)}
                      onChange={e => updateGroup(idx, 'mean', e.target.value)}
                    />
                  </label>
                  <label>
                    <span>σ<sub>{idx + 1}</sub></span>
                    <input
                      type="text"
                      inputMode="decimal"
                      value={g.sd}
                      aria-label={t(`組 ${g.label} 標準差`, `Group ${g.label} SD`)}
                      onChange={e => updateGroup(idx, 'sd', e.target.value)}
                    />
                  </label>
                  <button
                    type="button"
                    className="cg-del-btn"
                    disabled={groups.length <= 2}
                    aria-label={t(`刪除組 ${g.label}`, `Remove group ${g.label}`)}
                    onClick={() => removeGroup(idx)}
                  >
                    <Trash2 size={13} />
                  </button>
                </div>
              );
            })}
          </div>
          {computed.error && <div className="validation" role="alert">{computed.error}</div>}
        </section>

        {res && (
          <section className="cg-kpi-grid" aria-label={t('合併組即時統計結果', 'Combined group KPIs')}>
            <div className="kpi-card kpi-emerald">
              <span className="kpi-label">{t('合併平均數 x̄', 'Combined Mean x̄')}</span>
              <div className="kpi-val">
                <KaTeX tex={f(res.mean)} />
                {!isIntegerRational(res.mean) && <small>≈ {formatDecimalApprox(res.meanApprox)}</small>}
              </div>
              <span className="kpi-sub">N = {res.totalN.toLocaleString()}</span>
            </div>

            <div className="kpi-card kpi-amber">
              <span className="kpi-label">{t('合併總體標準差 σ (HKDSE)', 'Combined Pop SD σ')}</span>
              <div className="kpi-val">
                <KaTeX tex={res.sdLatex} />
                {!isSqrtExactInteger(res.variance) && <small>≈ {formatDecimalApprox(res.sdApprox)}</small>}
              </div>
              <span className="kpi-sub">
                σ² = <KaTeX tex={f(res.variance)} />{!isIntegerRational(res.variance) ? ` ≈ ${formatDecimalApprox(res.varianceApprox)}` : ''}
              </span>
            </div>

            <div className="kpi-card kpi-rose">
              <span className="kpi-label" title={t('樣本標準差 s 以 N−1 為分母', 'Sample SD s divides by N−1')}>
                {t('合併樣本標準差 s (÷ N−1)', 'Combined Sample SD s')}
              </span>
              <div className="kpi-val">
                {res.sampleSdLatex && res.sampleVariance && res.sampleSdApprox !== null ? (
                  <>
                    <KaTeX tex={res.sampleSdLatex} />
                    {!isSqrtExactInteger(res.sampleVariance) && <small>≈ {formatDecimalApprox(res.sampleSdApprox)}</small>}
                  </>
                ) : '—'}
              </div>
              <span className="kpi-sub">
                {res.sampleVariance ? <>s² = <KaTeX tex={f(res.sampleVariance)} /></> : 'N = 1'}
              </span>
            </div>

            <div className="kpi-card kpi-violet">
              <span className="kpi-label">{t('方差分解 (組內 + 組間)', 'Variance Decomposition')}</span>
              <div className="cg-decomp-bar" aria-label={t('組內與組間方差比例', 'Within vs between variance ratio')}>
                <span className="cg-decomp-within" style={{ width: `${withinPct}%` }} />
                <span className="cg-decomp-between" style={{ width: `${betweenPct}%` }} />
              </div>
              <span className="kpi-sub">
                {t('組內', 'Within')} {formatDecimalApprox(toNumber(res.withinVariance))} ({withinPct.toFixed(0)}%) · {t('組間', 'Between')} {formatDecimalApprox(toNumber(res.betweenVariance))} ({betweenPct.toFixed(0)}%)
              </span>
            </div>
          </section>
        )}
      </div>

      {/* Right column: Comparison Visual + Intuition Tip + Color-Coded KaTeX Derivation */}
      <div className="cg-right">
        {res ? (
          <>
            {renderChart()}

            <div className="intuition-tip">
              <Lightbulb size={15} />
              <div>
                <strong>{t('直覺提示', 'Intuition Tip')}</strong>
                <p>
                  {biggerThanAll
                    ? t(
                      `注意！合併標準差 σ ≈ ${formatDecimalApprox(res.sdApprox)} 比每一組原本的標準差都要大！因為各組平均數相差甚遠，增加了額外的「組間離散度」（佔總方差 ${betweenPct.toFixed(0)}%），千萬不可直接把各組標準差取平均！`,
                      `Notice! Combined SD σ ≈ ${formatDecimalApprox(res.sdApprox)} is LARGER than every individual group's SD! Because the group means sit far apart, between-group spread adds ${betweenPct.toFixed(0)}% of the total variance — never average SDs directly!`,
                    )
                    : t(
                      `合併平均數 x̄ ≈ ${formatDecimalApprox(res.meanApprox)} 是加權平均（人數越多的組拉扯力越大）；求合併標準差必須先透過 Σx² = n(σ² + x̄²) 還原每組的平方總和！`,
                      `Combined mean x̄ ≈ ${formatDecimalApprox(res.meanApprox)} is weighted by group size n_k. To find combined SD, always recover each group's sum of squares via Σx² = n(σ² + x̄²)!`,
                    )}
                </p>
              </div>
            </div>

            <section className="panel cg-steps-card" aria-label={t('合併組逐步推導', 'Combined groups step-by-step derivation')}>
              <div className="cg-steps-head">
                <h4>{t('HKDSE 教科書逐步推導', 'HKDSE Textbook Step-by-Step Derivation')}</h4>
                <span className="small-badge">{t('精確有理數 + 根式化簡', 'EXACT RATIONAL + RADICAL')}</span>
              </div>

              <ol className="cg-step-list">
                <li className="cg-step cg-step-emerald">
                  <span className="cg-step-num">1</span>
                  <div className="cg-step-body">
                    <strong>{t('求總人數 N 及合併平均數 x̄', 'Total count N and combined mean x̄')}</strong>
                    <KaTeX
                      block
                      tex={`N=${res.groups.map(g => g.n).join('+')}=${res.totalN}`}
                    />
                    <KaTeX
                      block
                      tex={`\\bar{x}=\\frac{\\sum n_k\\bar{x}_k}{N}=\\frac{${res.groups.map(g => `${g.n}\\times ${smartP(g.mean)}`).join('+')}}{${res.totalN}}=\\frac{${f(res.totalSumX)}}{${res.totalN}}=${f(res.mean)}${isIntegerRational(res.mean) ? '' : `\\approx ${formatDecimalApprox(res.meanApprox)}`}`}
                    />
                  </div>
                </li>

                <li className="cg-step cg-step-blue">
                  <span className="cg-step-num">2</span>
                  <div className="cg-step-body">
                    <strong>{t('利用公式還原各組平方總和 Σx_k² = n_k(σ_k² + x̄_k²)', 'Recover each group sum of squares Σx_k² = n_k(σ_k² + x̄_k²)')}</strong>
                    {res.groups.map((g, idx) => (
                      <KaTeX
                        key={idx}
                        block
                        tex={`\\sum x_{${g.label}}^2=${g.n}\\left(${smartP(g.sd)}^2+${smartP(g.mean)}^2\\right)=${g.n}\\left(${f(g.variance)}+${f({ numerator: g.mean.numerator * g.mean.numerator, denominator: g.mean.denominator * g.mean.denominator })}\\right)=${f(g.sumX2)}`}
                      />
                    ))}
                  </div>
                </li>

                <li className="cg-step cg-step-violet">
                  <span className="cg-step-num">3</span>
                  <div className="cg-step-body">
                    <strong>{t('合併全部平方總和 Σx²', 'Sum all squares Σx²')}</strong>
                    <KaTeX
                      block
                      tex={`\\sum x^2=${res.groups.map(g => f(g.sumX2)).join('+')}=${f(res.totalSumX2)}`}
                    />
                  </div>
                </li>

                <li className="cg-step cg-step-amber">
                  <span className="cg-step-num">4</span>
                  <div className="cg-step-body">
                    <strong>{t('代入方差公式求合併總體標準差 σ（HKDSE 預設）', 'Compute combined population variance σ² and SD σ (HKDSE default)')}</strong>
                    <KaTeX
                      block
                      tex={`\\sigma^2=\\frac{\\sum x^2}{N}-\\bar{x}^2=\\frac{${f(res.totalSumX2)}}{${res.totalN}}-${smartP(res.mean)}^2=${f(res.variance)}${isIntegerRational(res.variance) ? '' : `\\approx ${formatDecimalApprox(res.varianceApprox)}`}`}
                    />
                    <KaTeX
                      block
                      tex={`\\sigma=\\sqrt{${f(res.variance)}}=${res.sdLatex}${isSqrtExactInteger(res.variance) ? '' : `\\approx ${formatDecimalApprox(res.sdApprox)}`}`}
                    />
                    {res.sampleVariance && res.sampleSdLatex && res.sampleSdApprox !== null && (
                      <KaTeX
                        block
                        tex={`s=\\sqrt{\\frac{N}{N-1}\\sigma^2}=${res.sampleSdLatex}${isSqrtExactInteger(res.sampleVariance) ? '' : `\\approx ${formatDecimalApprox(res.sampleSdApprox)}`}`}
                      />
                    )}
                  </div>
                </li>
              </ol>
            </section>
          </>
        ) : (
          <div className="panel"><div className="empty"><p>{t('請在左側輸入有效的各組 n、x̄ 與 σ。', 'Enter valid n, x̄, and σ for each group on the left.')}</p></div></div>
        )}
      </div>
    </div>
  );
}
