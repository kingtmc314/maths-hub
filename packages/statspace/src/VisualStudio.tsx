import { useMemo, useState } from 'react';
import {
  compare, formatDecimalApprox, toNumber,
  type Dataset, type Rational, type Summary,
} from './math';
import type { Language } from './topics';
import './visual-studio.css';

export type VisualTab = 'boxplot' | 'histogram' | 'dotplot' | 'stem' | 'ogive';

export interface VisualStudioProps {
  lang: Language;
  data: Dataset;
  s: Summary;
  defaultTab?: VisualTab;
  /** Optional transformed dataset for side-by-side Before/After comparison. */
  compareData?: Dataset | null;
  compareSummary?: Summary | null;
  transformLabel?: string;
}

interface TooltipInfo {
  title: string;
  detail: string;
  accent: string;
}

function niceNum(v: number): string {
  if (!Number.isFinite(v)) return String(v);
  if (Object.is(v, -0) || v === 0) return '0';
  return formatDecimalApprox(v);
}

function makeDomain(min: number, max: number, pad = 0.09): [number, number] {
  if (!Number.isFinite(min) || !Number.isFinite(max)) return [0, 1];
  if (min === max) {
    const d = Math.max(Math.abs(min) * 0.15, 1);
    return [min - d, max + d];
  }
  const span = max - min;
  return [min - span * pad, max + span * pad];
}

function stemParts(n: number): { stem: string; leaf: number } {
  const mag = Math.floor(Math.abs(n) / 10);
  return { stem: n < 0 ? `−${mag}` : String(mag), leaf: Math.abs(n) % 10 };
}

export default function VisualStudio({
  lang,
  data,
  s,
  defaultTab = 'boxplot',
  compareData,
  compareSummary,
  transformLabel,
}: VisualStudioProps) {
  const t = (zh: string, en: string) => (lang === 'zh' ? zh : en);
  const [tab, setTab] = useState<VisualTab>(defaultTab);
  const [showMeanSd, setShowMeanSd] = useState(true);
  const [hover, setHover] = useState<TooltipInfo | null>(null);

  const isGrouped = data.kind === 'interval';
  const hasCompare = Boolean(compareData && compareSummary);

  // Sync defaultTab when switching Studio mode (e.g. clicking Boxplot tab).
  const activeTab: VisualTab = hasCompare ? 'boxplot' : tab;

  const meanNum = s.meanApprox;
  const sdNum = s.sdApprox;
  const medianNum = toNumber(s.median);
  const q1Num = s.q1 ? toNumber(s.q1) : null;
  const q3Num = s.q3 ? toNumber(s.q3) : null;
  const iqrNum = s.iqr ? toNumber(s.iqr) : null;
  const minNum = s.min ? toNumber(s.min) : (isGrouped ? toNumber(data.intervals[0].lower) : meanNum);
  const maxNum = s.max ? toNumber(s.max) : (isGrouped ? toNumber(data.intervals[data.intervals.length - 1].upper) : meanNum);

  const plotSafe = useMemo(() => {
    const vals: Rational[] = [
      s.mean, s.median,
      ...(s.min ? [s.min] : []),
      ...(s.max ? [s.max] : []),
      ...(s.q1 ? [s.q1] : []),
      ...(s.q3 ? [s.q3] : []),
    ];
    return vals.every(r => Number.isFinite(toNumber(r))) && Number.isFinite(sdNum);
  }, [s, sdNum]);

  const discretePoints = useMemo(() => {
    if (data.kind === 'interval') return [];
    return data.rows
      .filter(r => r.frequency > 0)
      .map(r => ({ value: toNumber(r.value), count: r.frequency, rational: r.value }));
  }, [data]);

  const outliers = useMemo(() => {
    if (isGrouped || q1Num === null || q3Num === null || iqrNum === null || iqrNum === 0) return [];
    const lowFence = q1Num - 1.5 * iqrNum;
    const highFence = q3Num + 1.5 * iqrNum;
    return discretePoints.filter(p => p.value < lowFence || p.value > highFence);
  }, [isGrouped, q1Num, q3Num, iqrNum, discretePoints]);

  const tabs: { id: VisualTab; label: string }[] = [
    { id: 'boxplot', label: t('盒鬚圖', 'Box Plot') },
    { id: 'histogram', label: isGrouped ? t('直方圖', 'Histogram') : t('頻數棒形圖', 'Bar Chart') },
    { id: 'dotplot', label: t('點線圖', 'Dotplot') },
    { id: 'stem', label: t('幹葉圖', 'Stem & Leaf') },
    { id: 'ogive', label: t('累積頻數', 'Ogive') },
  ];

  const renderCompareBoxplot = () => {
    if (!compareData || !compareSummary) return null;
    const cGrouped = compareData.kind === 'interval';
    const cMin = compareSummary.min ? toNumber(compareSummary.min) : (cGrouped ? toNumber(compareData.intervals[0].lower) : compareSummary.meanApprox);
    const cMax = compareSummary.max ? toNumber(compareSummary.max) : (cGrouped ? toNumber(compareData.intervals[compareData.intervals.length - 1].upper) : compareSummary.meanApprox);
    const cQ1 = compareSummary.q1 ? toNumber(compareSummary.q1) : cMin;
    const cQ3 = compareSummary.q3 ? toNumber(compareSummary.q3) : cMax;
    const cMed = toNumber(compareSummary.median);
    const cMean = compareSummary.meanApprox;
    const cSd = compareSummary.sdApprox;

    const allLo = Math.min(minNum, cMin, showMeanSd ? meanNum - sdNum : minNum, showMeanSd ? cMean - cSd : cMin);
    const allHi = Math.max(maxNum, cMax, showMeanSd ? meanNum + sdNum : maxNum, showMeanSd ? cMean + cSd : cMax);
    const [xmin, xmax] = makeDomain(allLo, allHi, 0.1);
    const W = 640, H = 200, L = 76, R = 616, B = 166;
    const x = (v: number) => L + ((v - xmin) / (xmax - xmin)) * (R - L);
    const ticks = Array.from({ length: 6 }, (_, i) => xmin + ((xmax - xmin) * i) / 5);

    const drawRow = (
      yMid: number, label: string, lo: number, hi: number,
      q1: number | null, med: number, q3: number | null, mean: number, sd: number,
      colorBox: string, colorStroke: string, accent: string,
    ) => {
      const boxL = q1 !== null ? x(q1) : x(med);
      const boxR = q3 !== null ? x(q3) : x(med);
      return (
        <g>
          <text x={L - 10} y={yMid + 4} textAnchor="end" className="vs-row-label" fill={accent}>{label}</text>
          {showMeanSd && sd > 0 && (
            <rect
              x={x(mean - sd)} y={yMid - 22} width={Math.max(2, x(mean + sd) - x(mean - sd))} height={44}
              rx={4} fill="rgba(245, 158, 11, 0.14)" stroke="#f59e0b" strokeDasharray="3 3" strokeWidth={1}
            />
          )}
          <line x1={x(lo)} x2={x(hi)} y1={yMid} y2={yMid} stroke={colorStroke} strokeWidth={2.2} />
          <line x1={x(lo)} x2={x(lo)} y1={yMid - 12} y2={yMid + 12} stroke={colorStroke} strokeWidth={2.2} />
          <line x1={x(hi)} x2={x(hi)} y1={yMid - 12} y2={yMid + 12} stroke={colorStroke} strokeWidth={2.2} />
          {q1 !== null && q3 !== null && (
            <rect
              x={boxL} y={yMid - 16} width={Math.max(3, boxR - boxL)} height={32}
              rx={4} fill={colorBox} stroke={colorStroke} strokeWidth={2}
              onMouseEnter={() => setHover({
                title: `${label} · ${t('四分位箱體', 'Quartile Box')}`,
                detail: `Q₁ = ${niceNum(q1)}, Q₂ = ${niceNum(med)}, Q₃ = ${niceNum(q3)}, IQR = ${niceNum(q3 - q1)}`,
                accent,
              })}
              onMouseLeave={() => setHover(null)}
            />
          )}
          <line x1={x(med)} x2={x(med)} y1={yMid - 16} y2={yMid + 16} stroke={accent} strokeWidth={3.2} />
          {showMeanSd && (
            <polygon
              points={`${x(mean)},${yMid - 7} ${x(mean) + 6},${yMid} ${x(mean)},${yMid + 7} ${x(mean) - 6},${yMid}`}
              fill="#0f766e" stroke="#fff" strokeWidth={1.5}
              onMouseEnter={() => setHover({
                title: `${label} · ${t('平均數與標準差', 'Mean & SD')}`,
                detail: `x̄ = ${niceNum(mean)}, σ = ${niceNum(sd)}`,
                accent: '#0f766e',
              })}
              onMouseLeave={() => setHover(null)}
            />
          )}
        </g>
      );
    };

    return (
      <svg className="vs-svg" viewBox={`0 0 ${W} ${H}`} role="img" aria-label={t('變換前後比較圖', 'Before vs After Comparison')}>
        {ticks.map((v, i) => {
          const px = x(v);
          return (
            <g key={i}>
              <line x1={px} x2={px} y1={14} y2={B} className="vs-grid" />
              <line x1={px} x2={px} y1={B} y2={B + 5} className="vs-axis" />
              <text x={px} y={B + 19} textAnchor="middle" className="vs-tick">{niceNum(v)}</text>
            </g>
          );
        })}
        <line x1={L} x2={R} y1={B} y2={B} className="vs-axis" />
        {drawRow(54, t('原數據 x', 'Orig x'), minNum, maxNum, q1Num, medianNum, q3Num, meanNum, sdNum, '#dbeafe', '#0284c7', '#0369a1')}
        {drawRow(124, t('變換後 y', 'New y'), cMin, cMax, cQ1, cMed, cQ3, cMean, cSd, '#ede9fe', '#7c3aed', '#6d28d9')}
        {transformLabel && (
          <text x={(L + R) / 2} y={93} textAnchor="middle" className="vs-transform-note">
            ↓ {transformLabel}
          </text>
        )}
      </svg>
    );
  };

  const renderBoxplot = () => {
    const lowBound = Math.min(minNum, showMeanSd ? meanNum - sdNum : minNum);
    const highBound = Math.max(maxNum, showMeanSd ? meanNum + sdNum : maxNum);
    const [xmin, xmax] = makeDomain(lowBound, highBound, 0.11);
    const W = 640, H = 224, L = 44, R = 604, B = 190, yMid = 110;
    const x = (v: number) => L + ((v - xmin) / (xmax - xmin)) * (R - L);
    const ticks = Array.from({ length: 6 }, (_, i) => xmin + ((xmax - xmin) * i) / 5);

    const hasQuartiles = q1Num !== null && q3Num !== null;
    const boxL = hasQuartiles ? x(q1Num!) : x(medianNum);
    const boxR = hasQuartiles ? x(q3Num!) : x(medianNum);
    const boxTop = yMid - 23;
    const boxBot = yMid + 23;
    const meanX = x(meanNum);
    const meanText = `x̄ = ${niceNum(meanNum)}`;
    const meanPillW = Math.max(54, meanText.length * 6.4 + 14);
    const iqrText = iqrNum !== null ? `IQR = ${niceNum(iqrNum)}` : '';
    const iqrPillW = Math.max(52, iqrText.length * 6.4 + 14);
    const iqrMidX = (boxL + boxR) / 2;

    // Collision-aware horizontal clamping for 5-number labels across 2 clean rows below the box
    const row1Y = 152; // 20px clear below boxBot (133)
    const row2Y = 172; // 20px below row1Y, 18px above axis B (190)
    const bottomPins: Array<{
      id: string;
      anchorX: number;
      label: string;
      cls: string;
      row: 1 | 2;
      color: string;
    }> = [
      { id: 'min', anchorX: x(minNum), label: `${isGrouped ? 'L₀' : 'Min'} ${niceNum(minNum)}`, cls: 'vs-pin-rose', row: 1, color: '#e11d48' },
      ...(hasQuartiles ? [{ id: 'q1', anchorX: boxL, label: `Q₁ ${niceNum(q1Num!)}`, cls: 'vs-pin-violet', row: 2 as const, color: '#7c3aed' }] : []),
      { id: 'q2', anchorX: x(medianNum), label: `Q₂ ${niceNum(medianNum)}`, cls: 'vs-pin-violet-bold', row: 1, color: '#5b21b6' },
      ...(hasQuartiles ? [{ id: 'q3', anchorX: boxR, label: `Q₃ ${niceNum(q3Num!)}`, cls: 'vs-pin-violet', row: 2 as const, color: '#7c3aed' }] : []),
      { id: 'max', anchorX: x(maxNum), label: `${isGrouped ? 'Uₖ' : 'Max'} ${niceNum(maxNum)}`, cls: 'vs-pin-rose', row: 1, color: '#e11d48' },
    ];

    // Prevent horizontal text overlap within each bottom row by gently nudging textX if too close
    const placedPins = bottomPins.map(p => ({ ...p, textX: p.anchorX }));
    for (const r of [1, 2] as const) {
      const rowItems = placedPins.filter(p => p.row === r).sort((a, b) => a.anchorX - b.anchorX);
      const minGap = 58;
      for (let i = 1; i < rowItems.length; i++) {
        const prev = rowItems[i - 1];
        const curr = rowItems[i];
        if (curr.textX - prev.textX < minGap) {
          const shift = (minGap - (curr.textX - prev.textX)) / 2;
          prev.textX = Math.max(L - 10, prev.textX - shift);
          curr.textX = Math.min(R + 10, curr.textX + shift);
        }
      }
    }

    const sdLowX = x(meanNum - sdNum);
    const sdHighX = x(meanNum + sdNum);

    return (
      <svg className="vs-svg vs-svg-box" viewBox={`0 0 ${W} ${H}`} role="img" aria-label={t('互動盒鬚圖', 'Interactive Box Plot')}>
        {ticks.map((v, i) => {
          const px = x(v);
          return (
            <g key={i}>
              <line x1={px} x2={px} y1={28} y2={B} className="vs-grid" />
              <line x1={px} x2={px} y1={B} y2={B + 5} className="vs-axis" />
              <text x={px} y={B + 19} textAnchor="middle" className="vs-tick">{niceNum(v)}</text>
            </g>
          );
        })}
        <line x1={L} x2={R} y1={B} y2={B} className="vs-axis" />

        {/* Mean ± SD shaded band (Track 2 at y = 39, well below Track 1 mean pill) */}
        {showMeanSd && sdNum > 0 && (
          <g
            className="vs-hoverable"
            onMouseEnter={() => setHover({
              title: t('一個標準差區間 x̄ ± σ', '1-SD Spread Band (x̄ ± σ)'),
              detail: `[${niceNum(meanNum - sdNum)}, ${niceNum(meanNum + sdNum)}] · σ = ${niceNum(sdNum)}`,
              accent: '#b45309',
            })}
            onMouseLeave={() => setHover(null)}
          >
            <rect
              x={sdLowX} y={46}
              width={Math.max(2, sdHighX - sdLowX)} height={B - 46}
              fill="rgba(245, 158, 11, 0.09)" stroke="#f59e0b" strokeDasharray="4 3" strokeWidth={1.1}
            />
            {sdHighX - sdLowX > 48 && (
              <>
                <rect x={sdLowX - 18} y={30} width={36} height={15} rx={7} fill="#fffbeb" stroke="#fcd34d" strokeWidth={1} />
                <text x={sdLowX} y={40.5} textAnchor="middle" className="vs-band-tag">x̄−σ</text>
                <rect x={sdHighX - 18} y={30} width={36} height={15} rx={7} fill="#fffbeb" stroke="#fcd34d" strokeWidth={1} />
                <text x={sdHighX} y={40.5} textAnchor="middle" className="vs-band-tag">x̄+σ</text>
              </>
            )}
          </g>
        )}

        {/* Mean vertical dashed line rendered BEHIND IQR pill and box */}
        {showMeanSd && (
          <line x1={meanX} x2={meanX} y1={24} y2={B} stroke="#0f766e" strokeWidth={1.8} strokeDasharray="4 3" opacity={0.82} />
        )}

        {/* Range / Class span whiskers */}
        <line
          x1={x(minNum)} x2={x(maxNum)} y1={yMid} y2={yMid}
          stroke={isGrouped ? '#94a3b8' : '#e11d48'} strokeWidth={2.4}
          strokeDasharray={isGrouped ? '5 4' : undefined}
        />
        <line x1={x(minNum)} x2={x(minNum)} y1={yMid - 15} y2={yMid + 15} stroke={isGrouped ? '#94a3b8' : '#e11d48'} strokeWidth={2.5} />
        <line x1={x(maxNum)} x2={x(maxNum)} y1={yMid - 15} y2={yMid + 15} stroke={isGrouped ? '#94a3b8' : '#e11d48'} strokeWidth={2.5} />

        {/* Min / Max interactive hit targets */}
        <circle
          cx={x(minNum)} cy={yMid} r={8} fill="transparent" className="vs-hoverable"
          onMouseEnter={() => setHover({
            title: isGrouped ? t('最低組下界', 'Lowest class lower bound') : t('最小值 Min', 'Minimum'),
            detail: niceNum(minNum),
            accent: '#be123c',
          })}
          onMouseLeave={() => setHover(null)}
        />
        <circle
          cx={x(maxNum)} cy={yMid} r={8} fill="transparent" className="vs-hoverable"
          onMouseEnter={() => setHover({
            title: isGrouped ? t('最高組上界', 'Highest class upper bound') : t('最大值 Max', 'Maximum'),
            detail: niceNum(maxNum),
            accent: '#be123c',
          })}
          onMouseLeave={() => setHover(null)}
        />

        {/* Quartile Box (Q1 to Q3) & Track 3 IQR pill badge (sits cleanly over dashed line) */}
        {hasQuartiles && (
          <g
            className="vs-hoverable"
            onMouseEnter={() => setHover({
              title: t('四分位箱體 (中間 50% 數據)', 'Quartile Box (Middle 50%)'),
              detail: `Q₁ = ${niceNum(q1Num!)} · Q₂ = ${niceNum(medianNum)} · Q₃ = ${niceNum(q3Num!)} · IQR = ${niceNum(iqrNum!)}`,
              accent: '#6d28d9',
            })}
            onMouseLeave={() => setHover(null)}
          >
            <rect
              x={boxL} y={boxTop} width={Math.max(4, boxR - boxL)} height={boxBot - boxTop}
              rx={5} fill="rgba(124, 58, 237, 0.15)" stroke="#7c3aed" strokeWidth={2.3}
            />
            {boxR - boxL > 26 && (
              <>
                <path
                  d={`M ${boxL} ${boxTop - 5} L ${boxL} ${boxTop - 12} L ${boxR} ${boxTop - 12} L ${boxR} ${boxTop - 5}`}
                  fill="none" stroke="#7c3aed" strokeWidth={1.35}
                />
                <rect
                  x={iqrMidX - iqrPillW / 2} y={boxTop - 32} width={iqrPillW} height={17} rx={8.5}
                  fill="#faf5ff" stroke="#c4b5fd" strokeWidth={1.1}
                />
                <text x={iqrMidX} y={boxTop - 20} textAnchor="middle" className="vs-iqr-label">
                  {iqrText}
                </text>
              </>
            )}
          </g>
        )}

        {/* Median line */}
        <line
          x1={x(medianNum)} x2={x(medianNum)} y1={boxTop} y2={boxBot}
          stroke="#5b21b6" strokeWidth={3.8} strokeLinecap="round" className="vs-hoverable"
          onMouseEnter={() => setHover({
            title: t('中位數 Median (Q₂)', 'Median (Q₂)'),
            detail: niceNum(medianNum),
            accent: '#5b21b6',
          })}
          onMouseLeave={() => setHover(null)}
        />

        {/* Track 1 Mean Pill Badge (top) + Diamond on centerline */}
        {showMeanSd && (
          <g
            className="vs-hoverable"
            onMouseEnter={() => setHover({
              title: t('平均數 Mean (x̄)', 'Mean (x̄)'),
              detail: `x̄ = ${niceNum(meanNum)} (σ = ${niceNum(sdNum)})`,
              accent: '#0f766e',
            })}
            onMouseLeave={() => setHover(null)}
          >
            <polygon
              points={`${meanX},${yMid - 8} ${meanX + 7},${yMid} ${meanX},${yMid + 8} ${meanX - 7},${yMid}`}
              fill="#0f766e" stroke="#fff" strokeWidth={1.8}
            />
            <rect
              x={meanX - meanPillW / 2} y={5} width={meanPillW} height={18} rx={9}
              fill="#ecfdf5" stroke="#5eead4" strokeWidth={1.2}
            />
            <text x={meanX} y={17.5} textAnchor="middle" className="vs-mean-tag">{meanText}</text>
          </g>
        )}

        {/* Outlier markers (1.5 × IQR rule) */}
        {outliers.map((pt, idx) => (
          <circle
            key={idx} cx={x(pt.value)} cy={yMid} r={5.5}
            fill="#fff1f2" stroke="#e11d48" strokeWidth={2.2} className="vs-hoverable"
            onMouseEnter={() => setHover({
              title: t('潛在離群值 (1.5×IQR 準則)', 'Outlier (1.5×IQR rule)'),
              detail: `x = ${niceNum(pt.value)} (${t('頻數', 'f')} = ${pt.count})`,
              accent: '#e11d48',
            })}
            onMouseLeave={() => setHover(null)}
          />
        ))}

        {/* Staggered Bottom 5-number labels (Rows 4 & 5) with subtle leader ticks */}
        {placedPins.map(pin => {
          const ty = pin.row === 1 ? row1Y : row2Y;
          const startY = pin.id === 'min' || pin.id === 'max' ? yMid + 17 : boxBot + 2;
          return (
            <g key={pin.id}>
              <line
                x1={pin.anchorX} y1={startY}
                x2={pin.textX} y2={ty - 11}
                stroke={pin.color} strokeWidth={0.95} strokeDasharray="2 2" opacity={0.48}
              />
              <text
                x={pin.textX} y={ty}
                textAnchor="middle"
                className={`${pin.cls} vs-halo-text`}
              >
                {pin.label}
              </text>
            </g>
          );
        })}
      </svg>
    );
  };

  const renderHistogram = () => {
    const W = 640, H = 196, L = 52, R = 612, T = 24, B = 160;
    if (isGrouped) {
      const classes = data.intervals.map(c => ({
        lo: toNumber(c.lower), hi: toNumber(c.upper), f: c.frequency,
        density: c.frequency / (toNumber(c.upper) - toNumber(c.lower)),
      }));
      const [xmin, xmax] = makeDomain(classes[0].lo, classes[classes.length - 1].hi, 0.04);
      const ymax = Math.max(...classes.map(c => c.density), 1e-9) * 1.18;
      const x = (v: number) => L + ((v - xmin) / (xmax - xmin)) * (R - L);
      const y = (v: number) => B - (v / ymax) * (B - T);
      const xTicks = Array.from({ length: 5 }, (_, i) => xmin + ((xmax - xmin) * i) / 4);
      const yTicks = [0, ymax * 0.5, ymax];

      return (
        <svg className="vs-svg" viewBox={`0 0 ${W} ${H}`} role="img" aria-label={t('頻數密度直方圖', 'Frequency Density Histogram')}>
          {yTicks.map((v, i) => (
            <g key={i}>
              <line x1={L} x2={R} y1={y(v)} y2={y(v)} className="vs-grid" />
              <text x={L - 8} y={y(v) + 4} textAnchor="end" className="vs-tick">{niceNum(v)}</text>
            </g>
          ))}
          <line x1={L} x2={L} y1={T} y2={B} className="vs-axis" />
          <line x1={L} x2={R} y1={B} y2={B} className="vs-axis" />
          {xTicks.map((v, i) => (
            <text key={i} x={x(v)} y={B + 18} textAnchor="middle" className="vs-tick">{niceNum(v)}</text>
          ))}
          {showMeanSd && sdNum > 0 && (
            <rect
              x={Math.max(L, x(meanNum - sdNum))} y={T}
              width={Math.max(0, Math.min(R, x(meanNum + sdNum)) - Math.max(L, x(meanNum - sdNum)))}
              height={B - T} fill="rgba(245, 158, 11, 0.13)"
            />
          )}
          {classes.map((c, i) => {
            const bx = x(c.lo), bw = Math.max(2, x(c.hi) - bx), by = y(c.density);
            const pct = ((c.f / data.n) * 100).toFixed(1);
            return (
              <g
                key={i} className="vs-hoverable"
                onMouseEnter={() => setHover({
                  title: `${t('組距', 'Class')} [${niceNum(c.lo)}, ${niceNum(c.hi)})`,
                  detail: `f = ${c.f} (${pct}%) · ${t('組中點', 'mid')} = ${niceNum((c.lo + c.hi) / 2)} · ${t('密度', 'density')} = ${niceNum(c.density)}`,
                  accent: '#0284c7',
                })}
                onMouseLeave={() => setHover(null)}
              >
                <rect x={bx} y={by} width={bw} height={Math.max(0, B - by)} className="vs-bar-hist" />
                {c.f > 0 && bw >= 26 && <text x={bx + bw / 2} y={Math.max(T + 10, by - 5)} textAnchor="middle" className="vs-bar-num">{c.f}</text>}
              </g>
            );
          })}
          {showMeanSd && meanNum >= xmin && meanNum <= xmax && (
            <g>
              <line x1={x(meanNum)} x2={x(meanNum)} y1={T} y2={B} stroke="#0f766e" strokeWidth={2} strokeDasharray="4 3" />
              <text x={x(meanNum)} y={T - 6} textAnchor="middle" className="vs-mean-tag">x̄≈{niceNum(meanNum)}</text>
            </g>
          )}
          <text x={14} y={(T + B) / 2} transform={`rotate(-90 14 ${(T + B) / 2})`} textAnchor="middle" className="vs-axis-lbl">
            {t('頻數密度', 'Density')}
          </text>
        </svg>
      );
    }

    // Discrete bar chart (cap displayed bars cleanly if huge distinct count by binning)
    const rows = discretePoints;
    const useBinned = rows.length > 28;
    const bars = useBinned
      ? (() => {
        const lo = rows[0].value, hi = rows[rows.length - 1].value;
        const binCount = 16;
        const step = (hi - lo) / binCount || 1;
        const bins = Array.from({ length: binCount }, (_, idx) => ({
          label: `${niceNum(lo + idx * step)}–${niceNum(lo + (idx + 1) * step)}`,
          center: lo + (idx + 0.5) * step,
          count: 0,
        }));
        for (const p of rows) {
          const idx = Math.min(binCount - 1, Math.floor((p.value - lo) / step));
          bins[idx].count += p.count;
        }
        return bins;
      })()
      : rows.map(p => ({ label: niceNum(p.value), center: p.value, count: p.count }));

    const ymax = Math.max(...bars.map(b => b.count), 1) * 1.18;
    const y = (v: number) => B - (v / ymax) * (B - T);
    const band = (R - L) / Math.max(bars.length, 1);
    const yTicks = [0, Math.round(ymax * 0.5), Math.round(ymax)];

    return (
      <svg className="vs-svg" viewBox={`0 0 ${W} ${H}`} role="img" aria-label={t('頻數棒形圖', 'Frequency Bar Chart')}>
        {yTicks.map((v, i) => (
          <g key={i}>
            <line x1={L} x2={R} y1={y(v)} y2={y(v)} className="vs-grid" />
            <text x={L - 8} y={y(v) + 4} textAnchor="end" className="vs-tick">{v}</text>
          </g>
        ))}
        <line x1={L} x2={L} y1={T} y2={B} className="vs-axis" />
        <line x1={L} x2={R} y1={B} y2={B} className="vs-axis" />
        {bars.map((b, i) => {
          const cx = L + band * i + band / 2;
          const bw = Math.min(40, band * 0.68);
          const by = y(b.count);
          const isMode = !useBinned && s.modes.some(m => compare(m, rows[i].rational) === 0);
          const pct = ((b.count / data.n) * 100).toFixed(1);
          return (
            <g
              key={i} className="vs-hoverable"
              onMouseEnter={() => setHover({
                title: `${useBinned ? t('區間', 'Bin') : t('數值', 'Value')} ${b.label}${isMode ? ` · ${t('眾數', 'Mode')}` : ''}`,
                detail: `f = ${b.count} (${pct}%)`,
                accent: isMode ? '#0f766e' : '#0284c7',
              })}
              onMouseLeave={() => setHover(null)}
            >
              <rect
                x={cx - bw / 2} y={by} width={Math.max(3, bw)} height={Math.max(0, B - by)}
                rx={4} className={isMode ? 'vs-bar-mode' : 'vs-bar'}
              />
              {bars.length <= 18 && <text x={cx} y={Math.max(T + 10, by - 5)} textAnchor="middle" className="vs-bar-num">{b.count}</text>}
              {(bars.length <= 14 || i % Math.ceil(bars.length / 10) === 0) && (
                <text x={cx} y={B + 17} textAnchor="middle" className="vs-tick">{b.label}</text>
              )}
            </g>
          );
        })}
        <text x={14} y={(T + B) / 2} transform={`rotate(-90 14 ${(T + B) / 2})`} textAnchor="middle" className="vs-axis-lbl">
          {t('頻數 f', 'Freq f')}
        </text>
      </svg>
    );
  };

  const renderDotplot = () => {
    if (isGrouped) {
      return (
        <div className="vs-empty">
          <strong>{t('組距數據不設個別點線圖', 'Dotplot unavailable for class intervals')}</strong>
          <p>{t('組距只記錄每組總頻數，沒有個別觀察值。請切換至「直方圖」、「盒鬚圖」或「累積頻數」。', 'Class intervals do not reveal individual values. Switch to Histogram, Box Plot, or Ogive.')}</p>
        </div>
      );
    }
    const W = 640, H = 196, L = 44, R = 604, B = 160, T = 26;
    const [xmin, xmax] = makeDomain(minNum, maxNum, 0.1);
    const x = (v: number) => L + ((v - xmin) / (xmax - xmin)) * (R - L);
    const ticks = Array.from({ length: 6 }, (_, i) => xmin + ((xmax - xmin) * i) / 5);
    const maxCount = Math.max(...discretePoints.map(p => p.count), 1);
    const maxDotsPerStack = 12;
    const unitPerDot = maxCount > maxDotsPerStack ? Math.ceil(maxCount / maxDotsPerStack) : 1;
    const radius = Math.min(6.5, Math.max(3.5, (B - T - 12) / (Math.min(maxCount, maxDotsPerStack) * 2.4)));

    return (
      <svg className="vs-svg" viewBox={`0 0 ${W} ${H}`} role="img" aria-label={t('互動點線圖', 'Interactive Dotplot')}>
        {ticks.map((v, i) => {
          const px = x(v);
          return (
            <g key={i}>
              <line x1={px} x2={px} y1={T} y2={B} className="vs-grid" />
              <text x={px} y={B + 18} textAnchor="middle" className="vs-tick">{niceNum(v)}</text>
            </g>
          );
        })}
        <line x1={L} x2={R} y1={B} y2={B} className="vs-axis" />

        {showMeanSd && sdNum > 0 && (
          <rect
            x={Math.max(L, x(meanNum - sdNum))} y={T}
            width={Math.max(0, Math.min(R, x(meanNum + sdNum)) - Math.max(L, x(meanNum - sdNum)))}
            height={B - T} fill="rgba(245, 158, 11, 0.12)"
          />
        )}
        {showMeanSd && (
          <g>
            <line x1={x(meanNum)} x2={x(meanNum)} y1={T} y2={B} stroke="#0f766e" strokeWidth={2} strokeDasharray="4 3" />
            <text x={x(meanNum)} y={T - 7} textAnchor="middle" className="vs-mean-tag">x̄={niceNum(meanNum)}</text>
          </g>
        )}
        <line x1={x(medianNum)} x2={x(medianNum)} y1={T + 6} y2={B} stroke="#6d28d9" strokeWidth={1.8} strokeDasharray="2 2" />

        {discretePoints.map((pt, pIdx) => {
          const dots = Math.min(maxDotsPerStack, Math.ceil(pt.count / unitPerDot));
          const px = x(pt.value);
          const isOutlier = outliers.some(o => o.value === pt.value);
          return (
            <g
              key={pIdx} className="vs-hoverable"
              onMouseEnter={() => setHover({
                title: `${t('數值', 'Value')} x = ${niceNum(pt.value)}`,
                detail: `${t('頻數', 'f')} = ${pt.count}${unitPerDot > 1 ? ` (${t(`每點≈${unitPerDot}項`, `1 dot ≈ ${unitPerDot}`)})` : ''}`,
                accent: isOutlier ? '#e11d48' : '#0284c7',
              })}
              onMouseLeave={() => setHover(null)}
            >
              {Array.from({ length: dots }, (_, k) => (
                <circle
                  key={k}
                  cx={px}
                  cy={B - radius - 3 - k * (radius * 2.25)}
                  r={radius}
                  fill={isOutlier ? '#fb7185' : '#0ea5e9'}
                  stroke="#fff"
                  strokeWidth={1.2}
                />
              ))}
            </g>
          );
        })}
        {unitPerDot > 1 && (
          <text x={R} y={T - 6} textAnchor="end" className="vs-tick">
            {t(`每圓點 ≈ ${unitPerDot} 項`, `1 dot ≈ ${unitPerDot} obs`)}
          </text>
        )}
      </svg>
    );
  };

  const renderStem = () => {
    if (isGrouped) {
      return (
        <div className="vs-empty">
          <strong>{t('組距數據不設幹葉圖', 'Stem-and-leaf unavailable for intervals')}</strong>
          <p>{t('幹葉圖需要個別整數數據，請切換至其他圖表。', 'Stem-and-leaf plots require individual integer values.')}</p>
        </div>
      );
    }
    const allInts = data.rows.every(r => r.value.denominator === 1n && Number.isSafeInteger(Number(r.value.numerator)));
    if (!allInts) {
      return (
        <div className="vs-empty">
          <strong>{t('幹葉圖僅適用於整數數據', 'Whole numbers only')}</strong>
          <p>{t('目前數據包含小數或分數，無法拆為單位數的葉。請使用盒鬚圖或點線圖。', 'Current data includes decimals or fractions. Use Box Plot or Dotplot instead.')}</p>
        </div>
      );
    }
    if (data.n > 400) {
      return (
        <div className="vs-empty">
          <strong>{t(`數據量過大 (n = ${data.n.toLocaleString()})`, `Large dataset (n = ${data.n.toLocaleString()})`)}</strong>
          <p>{t('幹葉圖每片葉代表一個觀察值，適用於 n ≤ 400 的整數數據。請使用直方圖或累積頻數多邊形。', 'Each leaf is one observation (shown for n ≤ 400). Use Bar Chart or Ogive for huge counts.')}</p>
        </div>
      );
    }
    const stems = new Map<string, { leaf: number; isMed: boolean }[]>();
    const medPositions = new Set(s.positions.median);
    let pos = 0;
    for (const row of data.rows) {
      const val = Number(row.value.numerator);
      const { stem, leaf } = stemParts(val);
      const list = stems.get(stem) ?? [];
      for (let k = 0; k < row.frequency; k++) {
        pos++;
        list.push({ leaf, isMed: medPositions.has(pos) });
      }
      stems.set(stem, list);
    }
    return (
      <div className="vs-stem-box">
        <div className="vs-stem-scroll">
          <table className="vs-stem-table">
            <thead><tr><th>{t('幹 (十位)', 'Stem')}</th><th>{t('葉 (個位)', 'Leaf')}</th></tr></thead>
            <tbody>
              {[...stems.entries()].map(([stem, leaves]) => (
                <tr key={stem}>
                  <th>{stem}</th>
                  <td>
                    {leaves.map((item, idx) => (
                      <span key={idx} className={item.isMed ? 'vs-leaf-med' : ''}>{item.leaf}</span>
                    ))}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div className="vs-stem-key">
          {t('圖例：2 | 3 = 23（紫色標示中位數葉）', 'Key: 2 | 3 = 23 (violet marks median leaf)')}
        </div>
      </div>
    );
  };

  const renderOgive = () => {
    const W = 640, H = 196, L = 54, R = 610, T = 20, B = 160;
    const total = data.n;
    const y = (v: number) => B - (v / total) * (B - T);

    let pts: { xVal: number; cum: number; label: string }[];
    let xmin: number, xmax: number;

    if (isGrouped) {
      let cum = 0;
      pts = [{ xVal: toNumber(data.intervals[0].lower), cum: 0, label: niceNum(toNumber(data.intervals[0].lower)) }];
      for (const row of data.intervals) {
        cum += row.frequency;
        pts.push({ xVal: toNumber(row.upper), cum, label: niceNum(toNumber(row.upper)) });
      }
      [xmin, xmax] = makeDomain(pts[0].xVal, pts[pts.length - 1].xVal, 0.05);
    } else {
      let cum = 0;
      pts = discretePoints.map(p => {
        cum += p.count;
        return { xVal: p.value, cum, label: niceNum(p.value) };
      });
      [xmin, xmax] = makeDomain(minNum, maxNum, 0.08);
    }
    const x = (v: number) => L + ((v - xmin) / (xmax - xmin)) * (R - L);
    const xTicks = Array.from({ length: 5 }, (_, i) => xmin + ((xmax - xmin) * i) / 4);

    // Build path
    let pathD = '';
    if (isGrouped) {
      pathD = pts.map((p, i) => `${i === 0 ? 'M' : 'L'} ${x(p.xVal)} ${y(p.cum)}`).join(' ');
    } else {
      pathD = `M ${L} ${B}`;
      let prevCum = 0;
      for (const p of pts) {
        pathD += ` L ${x(p.xVal)} ${y(prevCum)} L ${x(p.xVal)} ${y(p.cum)}`;
        prevCum = p.cum;
      }
      pathD += ` L ${R} ${y(total)}`;
    }

    const qGuides: { label: string; pct: number; val: number | null; color: string }[] = [
      { label: 'Q₁', pct: 0.25, val: q1Num, color: '#7c3aed' },
      { label: 'Q₂', pct: 0.50, val: medianNum, color: '#5b21b6' },
      { label: 'Q₃', pct: 0.75, val: q3Num, color: '#7c3aed' },
    ];

    return (
      <svg className="vs-svg" viewBox={`0 0 ${W} ${H}`} role="img" aria-label={t('累積頻數多邊形', 'Cumulative Frequency Ogive')}>
        {[0, 0.25, 0.5, 0.75, 1].map((p, i) => (
          <g key={i}>
            <line x1={L} x2={R} y1={y(total * p)} y2={y(total * p)} className="vs-grid" />
            <text x={L - 7} y={y(total * p) + 4} textAnchor="end" className="vs-tick">{Math.round(p * 100)}%</text>
          </g>
        ))}
        <line x1={L} x2={L} y1={T} y2={B} className="vs-axis" />
        <line x1={L} x2={R} y1={B} y2={B} className="vs-axis" />
        {xTicks.map((v, i) => <text key={i} x={x(v)} y={B + 18} textAnchor="middle" className="vs-tick">{niceNum(v)}</text>)}

        {/* Textbook Q1 / Q2 / Q3 dashed drop lines */}
        {qGuides.map(q => q.val !== null && (
          <g key={q.label}>
            <line x1={L} x2={x(q.val)} y1={y(total * q.pct)} y2={y(total * q.pct)} stroke={q.color} strokeDasharray="3 3" strokeWidth={1.1} opacity={0.65} />
            <line x1={x(q.val)} x2={x(q.val)} y1={y(total * q.pct)} y2={B} stroke={q.color} strokeDasharray="3 3" strokeWidth={1.1} opacity={0.65} />
            <circle cx={x(q.val)} cy={y(total * q.pct)} r={3.5} fill={q.color} />
          </g>
        ))}

        <path d={pathD} fill="none" stroke="#6d28d9" strokeWidth={2.6} strokeLinejoin="round" />
        {pts.length <= 60 && pts.map((p, i) => (
          <circle
            key={i} cx={x(p.xVal)} cy={y(p.cum)} r={4}
            fill="#7c3aed" stroke="#fff" strokeWidth={1.5} className="vs-hoverable"
            onMouseEnter={() => setHover({
              title: `${isGrouped ? t('組界', 'Boundary') : t('數值', 'Value')} ${p.label}`,
              detail: `${t('累積頻數', 'F')} = ${p.cum} / ${total} (${((p.cum / total) * 100).toFixed(1)}%)`,
              accent: '#6d28d9',
            })}
            onMouseLeave={() => setHover(null)}
          />
        ))}
      </svg>
    );
  };

  return (
    <section className="vs-card" aria-label={t('互動統計圖像', 'Interactive Visual Studio')}>
      <div className="vs-bar-head">
        <div className="vs-tabs" role="tablist" aria-label={t('切換圖表', 'Switch chart view')}>
          {hasCompare ? (
            <span className="vs-compare-badge">{t('變換前後即時對照圖 (原數據 x vs 新數據 y)', 'Live Before vs After Comparison (x vs y)')}</span>
          ) : (
            tabs.map(item => (
              <button
                key={item.id}
                type="button"
                role="tab"
                aria-selected={activeTab === item.id}
                className={`vs-tab ${activeTab === item.id ? 'active' : ''}`}
                onClick={() => { setTab(item.id); setHover(null); }}
              >
                {item.label}
              </button>
            ))
          )}
        </div>
        <div className="vs-head-right">
          {activeTab !== 'stem' && activeTab !== 'ogive' && (
            <button
              type="button"
              className={`vs-toggle ${showMeanSd ? 'on' : ''}`}
              aria-pressed={showMeanSd}
              onClick={() => setShowMeanSd(v => !v)}
            >
              <span className="vs-dot-emerald" /> x̄ ± σ
            </button>
          )}
          <span className="vs-n-pill">n = {data.n.toLocaleString()}</span>
        </div>
      </div>

      <div className="vs-stage">
        {hover && (
          <div className="vs-tooltip" style={{ borderLeftColor: hover.accent }} role="status">
            <strong>{hover.title}</strong>
            <span>{hover.detail}</span>
          </div>
        )}
        {!plotSafe ? (
          <div className="vs-empty">
            <strong>{t('數值超出繪圖安全精度', 'Values exceed safe plot range')}</strong>
            <p>{t('左側精確分數與右側推導步驟仍正常運作。', 'Exact rational statistics and derivations remain active.')}</p>
          </div>
        ) : hasCompare ? (
          renderCompareBoxplot()
        ) : activeTab === 'boxplot' ? (
          renderBoxplot()
        ) : activeTab === 'histogram' ? (
          renderHistogram()
        ) : activeTab === 'dotplot' ? (
          renderDotplot()
        ) : activeTab === 'stem' ? (
          renderStem()
        ) : (
          renderOgive()
        )}
      </div>

      <div className="vs-legend">
        <span><i style={{ background: '#0f766e' }} /> {t('平均數 x̄', 'Mean x̄')}</span>
        <span><i style={{ background: '#7c3aed' }} /> {t('中位數 Q₂ / 四分位箱體', 'Median Q₂ / Quartiles')}</span>
        <span><i style={{ background: '#f59e0b' }} /> {t('x̄ ± σ 離散帶', 'x̄ ± σ Band')}</span>
        <span><i style={{ background: '#e11d48' }} /> {t('極值 / 離群值', 'Extrema / Outliers')}</span>
      </div>
    </section>
  );
}
