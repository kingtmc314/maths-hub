import { useEffect, useId, useMemo, useRef, useState } from 'react';
import katex from 'katex';
import { ChevronLeft, ChevronRight, Pause, Play, Plus, RotateCcw, Trash2 } from 'lucide-react';
import { formatDecimalApprox, formatLatex, isSqrtExactInteger, MAX_DATASET_SIZE, parseRational, sqrtApprox, type Rational } from './math';
import type { Language } from './topics';
import { evaluateTrial, parseProblem, searchTrials, type InputRow } from './unknown-frequency';
import './unknown-frequency.css';

type Draft = { rows: InputRow[]; target: string; bound: string };
const STORAGE_KEY = 'statspace.unknown-frequency.draft.v1';
const example = (): Draft => ({
  rows: [
    { value: '5', frequency: '9' }, { value: '6', frequency: '13' },
    { value: '7', frequency: '2' }, { value: '8', frequency: 's' },
    { value: '9', frequency: '11' },
  ],
  target: '7', bound: '60',
});

/** Keep incomplete edits too; never serialize calculated BigInts. Storage can be unavailable. */
function readDraft(): Draft {
  try {
    if (typeof window === 'undefined') return example();
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return example();
    const data: unknown = JSON.parse(raw);
    if (!data || typeof data !== 'object') return example();
    const candidate = data as Partial<Draft>;
    if (!Array.isArray(candidate.rows) || candidate.rows.length < 1 || candidate.rows.length > 50 ||
        typeof candidate.target !== 'string' || candidate.target.length > 512 ||
        typeof candidate.bound !== 'string' || candidate.bound.length > 512 ||
        !candidate.rows.every(row => row && typeof row.value === 'string' && row.value.length <= 512 &&
          typeof row.frequency === 'string' && row.frequency.length <= 512)) return example();
    return { rows: candidate.rows.map(({ value, frequency }) => ({ value, frequency })), target: candidate.target, bound: candidate.bound };
  } catch { return example(); }
}

const greekTex: Record<string, string> = {
  α:'alpha', β:'beta', γ:'gamma', δ:'delta', ε:'epsilon', ζ:'zeta', η:'eta', θ:'theta',
  ι:'iota', κ:'kappa', λ:'lambda', μ:'mu', ν:'nu', ξ:'xi', ο:'mathrm{o}', π:'pi',
  ρ:'rho', ς:'varsigma', σ:'sigma', τ:'tau', υ:'upsilon', φ:'phi', χ:'chi', ψ:'psi', ω:'omega',
  ϑ:'vartheta', ϕ:'varphi', ϖ:'varpi', ϱ:'varrho', ϵ:'varepsilon', ϰ:'varkappa',
};
/** Whitelist one model-accepted letter before putting it in TeX; never interpolate raw input. */
function symbolLatex(symbol: string): string {
  if (/^[A-Za-z]$/.test(symbol)) return symbol;
  if (!/^\p{Script=Greek}$/u.test(symbol) || !/^\p{Ll}$/u.test(symbol)) return 'u';
  return greekTex[symbol] ? `\\${greekTex[symbol]}` : `\\text{${symbol}}`;
}
function plain(value: Rational): string {
  return value.denominator === 1n ? String(value.numerator) : `${value.numerator}/${value.denominator}`;
}
function MathText({ tex }: { tex: string }) {
  const html = useMemo(() => katex.renderToString(tex, { throwOnError: false, strict: 'ignore' }), [tex]);
  return <span className="uf-math" dangerouslySetInnerHTML={{ __html: html }} />;
}
function codeOf(error: unknown): string {
  return error instanceof Error ? error.message.trim().split(/[:\s]/)[0].toUpperCase() : '';
}
function errorText(code: string, lang: Language): string {
  const messages: Record<string, [string, string]> = {
    ROWS: ['請至少輸入一欄資料，最多 50 欄。', 'Enter at least one data column, and at most 50.'],
    VALUE: ['請在每欄輸入有效的有限十進制數值。', 'Enter a valid finite decimal value in every column.'],
    FREQUENCY: ['已知頻數必須是非負整數；未知頻數請輸入一個字母。', 'Known frequencies must be non-negative integers; use one letter for the unknown.'],
    UNKNOWN: ['請恰好輸入一個未知頻數：單個英文字母或小寫希臘字母。', 'Enter exactly one unknown frequency: a single Latin letter or lowercase Greek letter.'],
    TARGET: ['請輸入有效的有限十進制目標中位數。', 'Enter a valid finite decimal target median.'],
    SIZE: ['已知頻數總和不能超過 1000。', 'The known frequencies cannot total more than 1,000.'],
    LIMIT: ['搜尋上限必須是非負整數，且上限加已知頻數不得超過 1000。', 'The search bound must be a non-negative integer, and bound plus known frequencies cannot exceed 1,000.'],
  };
  const pair = messages[code] ?? ['輸入未能計算，請檢查所有數值及頻數。', 'Unable to calculate; check the values and frequencies.'];
  return pair[lang === 'zh' ? 0 : 1];
}

type Validation = {
  valueErrors: (string | null)[];
  frequencyErrors: (string | null)[];
  unknownIndices: number[];
  knownIndices: number[];
  unknownError: string | null;
  sizeError: string | null;
  targetError: string | null;
  boundError: string | null;
  bound: number | null;
  knownTotal: number | null;
  hasErrors: boolean;
};

/** Parse an exact non-negative integer bound without rounding or a leading-zero limit. */
function parseBound(text: string): number | null {
  if (text.length > 512) return null;
  const match = /^([+-]?)(?:(\d+)(?:\.(\d*))?|\.(\d+))(?:[eE]([+-]?\d+))?$/.exec(text.trim());
  if (!match) return null;
  const fraction = match[3] ?? match[4] ?? '';
  let digits = ((match[2] ?? '0') + fraction).replace(/^0+/, '');
  if (!digits) return 0;
  if (match[1] === '-') return null;
  const exponent = Number(match[5] ?? '0');
  // For a nonzero number, such an exponent is necessarily fractional or over the limit.
  if (!Number.isFinite(exponent) || Math.abs(exponent) > 10000) return null;
  const scale = fraction.length - exponent;
  if (scale > 0) {
    if (scale >= digits.length || !digits.endsWith('0'.repeat(scale))) return null;
    digits = digits.slice(0, -scale);
  } else {
    if (digits.length - scale > String(MAX_DATASET_SIZE).length) return null;
    digits += '0'.repeat(-scale);
  }
  const value = Number(digits);
  return value <= MAX_DATASET_SIZE ? value : null;
}

/** Match the model's cell parsing, while collecting every error rather than only the first. */
function validateDraft(draft: Draft, lang: Language): Validation {
  const t = (zh: string, en: string) => lang === 'zh' ? zh : en;
  // This is rendered only as React text, never as HTML or TeX.
  const shown = (text: string) => text.trim() ? JSON.stringify(text) : t('（空白）', '(blank)');
  const validDecimal = (text: string) => {
    if (text.length > 512) return false;
    try { parseRational(text); return true; } catch { return false; }
  };
  const valueErrors = draft.rows.map((row, i) => validDecimal(row.value) ? null : t(
    `第 ${i + 1} 欄的數值 ${shown(row.value)} 無效；請輸入有效的有限十進制數值（可用科學記數法，最多 200 位數，指數介乎 −200 至 200）。`,
    `Column ${i + 1} value ${shown(row.value)} is invalid; enter a valid finite decimal value (scientific notation is allowed; at most 200 digits and an exponent from −200 to 200).`,
  ));
  const unknownIndices: number[] = [];
  const knownIndices: number[] = [];
  let sum = 0;
  let frequencyIncomplete = false;
  const frequencyErrors = draft.rows.map((row, i) => {
    const input = row.frequency.trim();
    if (row.frequency.length <= 512 && (/^[A-Za-z]$/.test(input) || (/^\p{Script=Greek}$/u.test(input) && /^\p{Ll}$/u.test(input)))) {
      unknownIndices.push(i);
      return null;
    }
    if (row.frequency.length > 512 || !/^\+?\d+$/.test(input)) {
      frequencyIncomplete = true;
      return t(`第 ${i + 1} 欄的頻數 ${shown(row.frequency)} 無效；已知頻數須為非負整數，未知頻數須為單個英文字母或小寫希臘字母。`,
        `Column ${i + 1} frequency ${shown(row.frequency)} is invalid; known frequencies must be non-negative integers, and the unknown must be a single ASCII letter or lowercase Greek letter.`);
    }
    const digits = input.replace(/^\+?0*/, '') || '0';
    if (digits.length > String(MAX_DATASET_SIZE).length || Number(digits) > MAX_DATASET_SIZE) {
      frequencyIncomplete = true;
      return t(`第 ${i + 1} 欄的頻數 ${shown(row.frequency)} 超過 ${MAX_DATASET_SIZE}；每個已知頻數不可超過總頻數上限。`,
        `Column ${i + 1} frequency ${shown(row.frequency)} exceeds ${MAX_DATASET_SIZE.toLocaleString('en-US')}; a known frequency cannot exceed the total size limit.`);
    }
    const count = Number(digits);
    sum += count;
    if (count > 0) knownIndices.push(i);
    return null;
  });
  const columns = (indices: number[]) => indices.map(i => i + 1).join(', ');
  const unknownError = unknownIndices.length === 0
    ? t('尚未輸入未知頻數。請在上方頻數列的其中一欄輸入單個英文字母或小寫希臘字母，例如 s 或 α；其餘頻數須為非負整數。',
      'No unknown frequency was entered. In the frequency row above, replace exactly one cell with a single ASCII or lowercase Greek letter, such as s or α; all other frequencies must be non-negative integers.')
    : unknownIndices.length > 1
      ? t(`第 ${columns(unknownIndices)} 欄的頻數都是未知數；請只在一個頻數格保留字母，其他改為非負整數。`,
        `The frequencies in columns ${columns(unknownIndices)} are unknowns; keep a letter in exactly one frequency cell and change the others to non-negative integers.`)
      : null;
  const sizeError = sum > MAX_DATASET_SIZE ? t(
    `第 ${columns(knownIndices)} 欄的已知頻數合共 ${sum}，超過 ${MAX_DATASET_SIZE}；請減少這些欄的已知頻數。`,
    `Known frequencies in columns ${columns(knownIndices)} total ${sum.toLocaleString('en-US')}, exceeding ${MAX_DATASET_SIZE.toLocaleString('en-US')}; reduce these known frequencies.`,
  ) : null;
  const targetError = validDecimal(draft.target) ? null : t(
    `目標中位數 ${shown(draft.target)} 無效；請輸入有效的有限十進制數值（可用科學記數法，最多 200 位數，指數介乎 −200 至 200）。`,
    `Target median ${shown(draft.target)} is invalid; enter a valid finite decimal value (scientific notation is allowed; at most 200 digits and an exponent from −200 to 200).`,
  );
  const bound = parseBound(draft.bound);
  // An incomplete frequency cell prevents us from knowing the true sum.
  const knownTotal = frequencyIncomplete ? null : sum;
  const boundError = bound === null ? t(
    `搜尋上限 ${shown(draft.bound)} 無效；請輸入 0 至 ${MAX_DATASET_SIZE} 的非負整數。`,
    `Search bound ${shown(draft.bound)} is invalid; enter a non-negative integer from 0 to ${MAX_DATASET_SIZE.toLocaleString('en-US')}.`,
  ) : knownTotal !== null && knownTotal <= MAX_DATASET_SIZE && bound + knownTotal > MAX_DATASET_SIZE ? t(
    `搜尋上限 ${shown(draft.bound)} 加上已知頻數 ${knownTotal} 超過 ${MAX_DATASET_SIZE}；請將上限設為 ${MAX_DATASET_SIZE - knownTotal} 或以下。`,
    `Search bound ${shown(draft.bound)} plus known frequencies ${knownTotal.toLocaleString('en-US')} exceeds ${MAX_DATASET_SIZE.toLocaleString('en-US')}; set the bound to ${MAX_DATASET_SIZE - knownTotal} or less.`,
  ) : null;
  return { valueErrors, frequencyErrors, unknownIndices, knownIndices, unknownError, sizeError, targetError, boundError, bound, knownTotal,
    hasErrors: valueErrors.some(Boolean) || frequencyErrors.some(Boolean) || !!unknownError || !!sizeError || !!targetError || !!boundError };
}

type Checked<T> = { value: T; error: '' } | { value: null; error: string };

export default function UnknownFrequencyExplorer({ lang }: { lang: Language }) {
  const t = (zh: string, en: string) => lang === 'zh' ? zh : en;
  const id = useId();
  const [draft, setDraft] = useState<Draft>(readDraft);
  const [frequency, setFrequency] = useState(10);
  const [playing, setPlaying] = useState(false);
  const [showAllCandidates, setShowAllCandidates] = useState(false);
  const [reducedMotion, setReducedMotion] = useState(() =>
    typeof window !== 'undefined' && typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  const previousLang = useRef(lang);

  useEffect(() => {
    try { window.localStorage.setItem(STORAGE_KEY, JSON.stringify(draft)); } catch { /* private mode or storage disabled */ }
  }, [draft]);
  useEffect(() => {
    if (typeof window.matchMedia !== 'function') return;
    const media = window.matchMedia('(prefers-reduced-motion: reduce)');
    const update = () => { setReducedMotion(media.matches); if (media.matches) setPlaying(false); };
    update();
    if (media.addEventListener) media.addEventListener('change', update);
    else media.addListener(update);
    return () => { if (media.removeEventListener) media.removeEventListener('change', update); else media.removeListener(update); };
  }, []);
  // Switching language never leaves a running animation behind.
  useEffect(() => {
    if (previousLang.current !== lang) { setPlaying(false); setFrequency(0); previousLang.current = lang; }
  }, [lang]);

  const validation = useMemo(() => validateDraft(draft, lang), [draft, lang]);
  const parsed = useMemo((): Checked<ReturnType<typeof parseProblem>> => {
    try { return { value: parseProblem(draft.rows, draft.target), error: '' }; }
    catch (error) { return { value: null, error: codeOf(error) }; }
  }, [draft.rows, draft.target]);
  const bound = validation.bound;
  const checkedSearch = useMemo((): Checked<ReturnType<typeof searchTrials>> => {
    if (validation.hasErrors) return { value: null, error: 'VALIDATION' };
    if (!parsed.value) return { value: null, error: parsed.error };
    if (bound === null || bound + parsed.value.knownTotal > MAX_DATASET_SIZE) return { value: null, error: 'LIMIT' };
    try { return { value: searchTrials(parsed.value, bound), error: '' }; }
    catch (error) { return { value: null, error: codeOf(error) }; }
  }, [parsed, bound, validation.hasErrors]);
  const problem = parsed.value;
  const search = checkedSearch.value;
  const current = !search || bound === null ? 0 : Math.min(frequency, bound);
  const trial = useMemo(() => {
    if (!problem || !search) return null;
    try { return evaluateTrial(problem, current); } catch { return null; }
  }, [problem, search, current]);

  useEffect(() => {
    if (!playing || reducedMotion || bound === null || !search) return;
    if (current >= bound) { setPlaying(false); return; }
    const timer = window.setTimeout(() => {
      setFrequency(current + 1);
      if (current + 1 >= bound) setPlaying(false);
    }, 2500);
    return () => window.clearTimeout(timer);
  }, [playing, reducedMotion, bound, current, search]);

  const changeDraft = (change: (old: Draft) => Draft) => {
    setPlaying(false); setFrequency(0); setShowAllCandidates(false); setDraft(change);
  };
  const editRow = (index: number, field: keyof InputRow, value: string) => changeDraft(old => ({
    ...old, rows: old.rows.map((row, i) => i === index ? { ...row, [field]: value } : row),
  }));
  const choose = (value: number) => { setPlaying(false); setFrequency(value); };
  const reset = () => { setPlaying(false); setShowAllCandidates(false); setDraft(example()); setFrequency(10); };
  const togglePlay = () => {
    if (playing) { setPlaying(false); return; }
    const prefersReduced = typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (prefersReduced) { setReducedMotion(true); return; }
    if (bound === null || bound === 0 || !search) return;
    if (current >= bound) setFrequency(0);
    setPlaying(true);
  };

  const symbol = problem?.symbol ?? 's';
  const symbolTex = symbolLatex(symbol);
  const status = checkedSearch.error === 'VALIDATION' ? t('請先修正輸入錯誤，然後才可計算。', 'Correct the input errors before calculating.') : checkedSearch.error ? errorText(checkedSearch.error, lang) : !trial
    ? t(`目前 ${symbol} = ${current} 時總頻數為 0，沒有中位數；可選其他頻數。`, `At ${symbol} = ${current}, the total is zero and the median is undefined. Choose another frequency.`)
    : t(`${symbol} = ${current}；總數 ${trial.n}；中位數 ${plain(trial.median)}；${trial.satisfies ? '符合目標' : '不符合目標'}。`, `${symbol} = ${current}; total ${trial.n}; median ${plain(trial.median)}; ${trial.satisfies ? 'matches' : 'does not match'} the target.`);
  const isDuplicateUnknown = (index: number) => validation.unknownIndices.length > 1 && validation.unknownIndices.includes(index);
  const frequencyDescription = (index: number) => [
    validation.frequencyErrors[index] || isDuplicateUnknown(index) ? `${id}-frequency-error-${index}` : null,
    validation.unknownError && (validation.unknownIndices.length === 0 || isDuplicateUnknown(index)) ? `${id}-unknown-error` : null,
    validation.sizeError && validation.knownIndices.includes(index) ? `${id}-size-error` : null,
  ].filter(Boolean).join(' ') || undefined;

  return <section className="uf-explorer" lang={lang === 'zh' ? 'zh-Hant' : 'en'} aria-labelledby={`${id}-title`}>
    <header className="uf-header">
      <div><div className="uf-eyebrow">{t('互動探索 · 中位數', 'INTERACTIVE EXPLORER · MEDIAN')}</div>
        <h3 id={`${id}-title`}>{t('尋找未知頻數', 'Find the unknown frequency')}</h3>
        <p>{t('改變未知頻數，看中間位置如何移動，再比較符合條件的答案。', 'Change the unknown frequency, watch the middle positions move, and compare the solutions.')}</p>
      </div><div className="uf-header-mark" aria-hidden="true">x<span>?</span></div>
    </header>
    <div className="uf-content">
      <p className="uf-scope">{t('只適用於離散頻數表，而且恰有一個未知頻數。最多 50 欄；搜尋非負整數 0 至指定上限，總頻數最多 1000。', 'For a discrete frequency table with exactly one unknown frequency. Up to 50 data columns; search non-negative integers from 0 to the chosen bound, with total frequency at most 1,000.')}</p>
      <p className="uf-separate">{t('這是獨立的練習輸入，不會修改主要數據工作區；瀏覽器允許儲存時會保留輸入。', 'This practice has its own inputs and does not change the main data workspace. Inputs are saved in this browser when storage is available.')}</p>
      <div className="uf-editor">
        <div className="uf-section-head"><div><span className="uf-kicker">01 / {t('設定題目', 'SET UP')}</span><h4>{t('輸入頻數表', 'Enter the frequency table')}</h4></div>
          <button type="button" className="uf-button uf-quiet" onClick={reset}><RotateCcw size={15}/>{t('重設例題', 'Reset example')}</button>
        </div>
        <p className="uf-help">{t('初始內容及「重設例題」使用你提供的截圖例子，並非另設的原創題目。', 'The initial contents and “Reset example” use the example from your screenshot, not a new original exercise.')}</p>
        <p className="uf-help">{t('數值可輸入十進制；已知頻數為非負整數。只在一欄頻數輸入單個英文字母或小寫希臘字母，例如 s 或 α。', 'Values may be decimals; known frequencies are non-negative integers. In exactly one frequency cell, enter a single Latin or lowercase Greek letter, such as s or α.')}</p>
        <p className="uf-scroll-cue">{t(`← 左右捲動查看各欄 →　${draft.rows.length} / 50 欄`, `← Scroll sideways to see all columns →  ${draft.rows.length} / 50 columns`)}</p>
        <div className="uf-input-scroll" role="region" tabIndex={0} aria-label={t('可編輯頻數表，可捲動', 'Editable frequency table, scrollable')} aria-describedby={validation.unknownError ? `${id}-unknown-error` : undefined}>
          <table className="uf-input-table"><tbody>
            <tr><th scope="row">{t('數值', 'Value')} <span>x</span></th>{draft.rows.map((row, index) => <td key={index}>
              <div className="uf-column-head"><span>{t(`第 ${index + 1} 欄`, `Column ${index + 1}`)}</span><button type="button" className="uf-remove" aria-label={t(`移除第 ${index + 1} 欄`, `Remove column ${index + 1}`)} disabled={draft.rows.length === 1} onClick={() => changeDraft(old => ({ ...old, rows: old.rows.filter((_, i) => i !== index) }))}><Trash2 size={14}/></button></div>
              <input type="text" inputMode="decimal" maxLength={512} value={row.value} aria-label={t(`第 ${index + 1} 欄數值`, `Column ${index + 1} value`)} aria-invalid={validation.valueErrors[index] ? true : undefined} aria-describedby={validation.valueErrors[index] ? `${id}-value-error-${index}` : undefined} onChange={e => editRow(index, 'value', e.target.value)}/>
            </td>)}</tr>
            <tr><th scope="row">{t('頻數', 'Frequency')} <span>f</span></th>{draft.rows.map((row, index) => <td key={index}><input type="text" maxLength={512} value={row.frequency} aria-label={t(`第 ${index + 1} 欄頻數`, `Column ${index + 1} frequency`)} aria-invalid={validation.frequencyErrors[index] || isDuplicateUnknown(index) || (validation.sizeError && validation.knownIndices.includes(index)) ? true : undefined} aria-describedby={frequencyDescription(index)} onChange={e => editRow(index, 'frequency', e.target.value)}/></td>)}</tr>
          </tbody>
          </table>
        </div>
        {(validation.valueErrors.some(Boolean) || validation.frequencyErrors.some(Boolean) || validation.unknownError || validation.sizeError) && <div className="uf-error-list">
          <ul>
            {validation.valueErrors.map((message, index) => message && <li id={`${id}-value-error-${index}`} key={`value-${index}`}>{message}</li>)}
            {draft.rows.map((row, index) => validation.frequencyErrors[index] ? <li id={`${id}-frequency-error-${index}`} key={`frequency-${index}`}>{validation.frequencyErrors[index]}</li> : isDuplicateUnknown(index) ? <li id={`${id}-frequency-error-${index}`} key={`frequency-${index}`}>{t(`第 ${index + 1} 欄的頻數 ${JSON.stringify(row.frequency)} 是多個未知頻數之一；只可保留一個。`, `Column ${index + 1} frequency ${JSON.stringify(row.frequency)} is one of multiple unknowns; keep only one.`)}</li> : null)}
            {validation.unknownError && <li id={`${id}-unknown-error`}>{validation.unknownError}</li>}
            {validation.sizeError && <li id={`${id}-size-error`}>{validation.sizeError}</li>}
          </ul>
        </div>}
        <div className="uf-editor-bottom">
          <button type="button" className="uf-button uf-outline" disabled={draft.rows.length >= 50} onClick={() => changeDraft(old => ({ ...old, rows: [...old.rows, { value: '', frequency: '0' }] }))}><Plus size={16}/>{t('新增一欄', 'Add column')}</button>
          <label className="uf-target-label" htmlFor={`${id}-target`}>{t('目標中位數', 'Target median')}<input id={`${id}-target`} type="text" inputMode="decimal" maxLength={512} value={draft.target} aria-invalid={validation.targetError ? true : undefined} aria-describedby={validation.targetError ? `${id}-target-error` : undefined} onChange={e => changeDraft(old => ({ ...old, target: e.target.value }))}/></label>
        </div>
        {validation.targetError && <div className="uf-error" id={`${id}-target-error`}>{validation.targetError}</div>}
      </div>

      <div className="uf-sweep">
        <div className="uf-section-head"><div><span className="uf-kicker">02 / {t('試一試', 'EXPLORE')}</span><h4>{t('逐個測試未知頻數', 'Try a frequency')}</h4></div>
          <label className="uf-bound-label" htmlFor={`${id}-bound`}>{t('搜尋上限', 'Search bound')}<input id={`${id}-bound`} type="text" inputMode="decimal" maxLength={512} value={draft.bound} onChange={e => changeDraft(old => ({ ...old, bound: e.target.value }))} aria-invalid={validation.boundError ? true : undefined} aria-describedby={`${id}-bound-help${validation.boundError ? ` ${id}-bound-error` : ''}`}/></label>
        </div>
        <p id={`${id}-bound-help`} className="uf-help">{t('搜尋及滑桿範圍由 0 開始；上限加上已知頻數不得超過 1000。', 'The search and slider start at 0; the bound plus known frequencies must not exceed 1,000.')} {validation.knownTotal !== null && validation.knownTotal <= MAX_DATASET_SIZE && t(`目前可設定的最大上限為 ${MAX_DATASET_SIZE - validation.knownTotal}。`, `The largest permitted bound is currently ${MAX_DATASET_SIZE - validation.knownTotal}.`)}</p>
        {validation.boundError && <div className="uf-error" id={`${id}-bound-error`}>{validation.boundError}</div>}
        {checkedSearch.error && checkedSearch.error !== 'VALIDATION' && <div className="uf-error">{errorText(checkedSearch.error, lang)}</div>}
        <div className="uf-slider-top"><div><span className="uf-small-label">{t('目前試算', 'CURRENT TRIAL')}</span><strong>{search ? <MathText tex={`${symbolTex}=${current}`}/> : '—'}</strong></div><span className="uf-range-label">0 — {bound ?? '…'}</span></div>
        <input className="uf-range" type="range" min={0} max={bound ?? 0} step={1} value={current} disabled={!search} aria-label={search ? t(`選擇 ${symbol} 的頻數`, `Choose frequency for ${symbol}`) : t('選擇未知頻數', 'Choose unknown frequency')} aria-valuetext={search ? `${symbol} = ${current}` : undefined} onChange={e => choose(Number(e.target.value))}/>
        <div className="uf-controls" role="group" aria-label={t('試算控制', 'Trial controls')}>
          <button type="button" className="uf-button uf-primary" onClick={togglePlay} disabled={!search || reducedMotion || bound === 0}>{playing ? <Pause size={15}/> : <Play size={15}/>} {playing ? t('暫停', 'Pause') : t('自動播放', 'Play sweep')}</button>
          <button type="button" className="uf-button uf-outline" disabled={!search || current <= 0} onClick={() => choose(current - 1)}><ChevronLeft size={16}/>{t('上一個', 'Previous')}</button>
          <button type="button" className="uf-button uf-outline" disabled={!search || bound === null || current >= bound} onClick={() => choose(current + 1)}>{t('下一個', 'Next')}<ChevronRight size={16}/></button>
          <span className="uf-timing">{t('每 2.5 秒前進 1', 'Advances by 1 every 2.5 s')}</span>
        </div>
        {reducedMotion && <p className="uf-help">{t('已按減少動態效果設定停用自動播放；可用滑桿或按鈕手動瀏覽。', 'Autoplay is disabled for reduced motion. Use the slider or buttons to explore manually.')}</p>}
      </div>
      <div className="uf-sr-only" aria-live="polite" aria-atomic="true">{status}</div>

      {search && problem && <>
        {!trial ? <div className="uf-empty">{t('這個試算的總頻數為 0，沒有中位數或標準差；其他頻數仍可繼續搜尋。', 'This trial has total frequency 0, so its median and standard deviation are undefined. Other frequencies can still be searched.')}</div> : <>
          <div className="uf-results-head"><div><span className="uf-kicker">03 / {t('觀察結果', 'READ THE RESULT')}</span><h4>{t('由位置讀出中位數', 'Read the median from the positions')}</h4></div><span className={`uf-verdict ${trial.satisfies ? 'uf-pass' : 'uf-fail'}`}>{trial.satisfies ? t('符合目標', 'Matches target') : t('不符合目標', 'Does not match')}</span></div>
          <div className="uf-stats">
            <div><span>{t('總頻數', 'Total frequency')}</span><strong><MathText tex={`n=${trial.n}`}/></strong></div>
            <div><span>{t('中間位置', 'Middle position(s)')}</span><strong>{trial.positions.map(p => `#${p}`).join(' & ')}</strong></div>
            <div><span>{t('實際中位數 / 目標', 'Actual median / target')}</span><strong><MathText tex={`${formatLatex(trial.median)}\\;${trial.satisfies ? '=' : '\\ne'}\\;${formatLatex(problem.target)}`}/></strong></div>
          </div>
          <div className="uf-table-wrap" role="region" tabIndex={0} aria-label={t('已排序的頻數和位置表，可捲動', 'Sorted frequency and positions table, scrollable')}>
            <table className="uf-result-table"><caption>{t('排序後的頻數表', 'Sorted frequency table')}</caption>
              <thead><tr><th scope="col">{t('數值', 'Value')}</th><th scope="col">{t('頻數', 'Frequency')}</th><th scope="col">{t('累積頻數', 'Cumulative')}</th><th scope="col">{t('排序位置', 'Ordered positions')}</th><th scope="col">{t('中間位置', 'Middle position')}</th></tr></thead>
              <tbody>{trial.rows.map((row, index) => {
                const hits = row.start === null || row.end === null ? [] : trial.positions.filter(p => p >= row.start! && p <= row.end!);
                return <tr key={index} className={row.selected ? 'uf-selected' : ''}><th scope="row"><MathText tex={formatLatex(row.value)}/></th><td>{row.frequency}</td><td>{row.cumulative}</td><td>{row.start === null || row.end === null ? '—' : row.start === row.end ? `#${row.start}` : `#${row.start}–#${row.end}`}</td><td>{hits.length ? hits.map(p => `#${p}`).join(', ') : '—'}</td></tr>;
              })}</tbody>
            </table>
          </div>
          <p className="uf-help">{t('綠色列包含中間位置；零頻數不佔任何位置。位置是排序的序號，不是數值。', 'Green rows contain a middle position; zero-frequency rows occupy no positions. A position is an index in the ordered data, not a value.')}</p>
          <div className="uf-walkthrough">
            <h4>{t('一步一步看', 'Follow the reasoning')}</h4>
            <ol>
              <li><div><strong>{t('先求總頻數', 'Find the total frequency')}</strong><p>{t('把已知頻數與目前試算的未知頻數相加。', 'Add the known frequencies and the frequency being tested.')}</p><div className="uf-formula"><MathText tex={`n=${problem.knownTotal}+${current}=${trial.n}`}/></div></div></li>
              <li><div><strong>{t('再找中間位置', 'Find the middle position(s)')}</strong><p>{trial.n % 2 ? t('總數為奇數，只有一個正中間的位置。', 'The total is odd, so there is one middle position.') : t('總數為偶數，有兩個中間位置。', 'The total is even, so there are two middle positions.')}</p><div className="uf-formula"><MathText tex={trial.n % 2 ? `\\frac{n+1}{2}=\\frac{${trial.n}+1}{2}=${trial.positions[0]}` : `\\frac{n}{2}=${trial.positions[0]},\\qquad \\frac{n}{2}+1=${trial.positions[1]}`}/></div></div></li>
              <li><div><strong>{t('讀位置對應的數值', 'Read the values at those positions')}</strong><p>{t('根據上表的累積頻數，位置對應的數值如下；不要把序號當成數值。', 'Use the cumulative counts above to read the values. Do not confuse a position with the value at that position.')}</p><div className="uf-position-chips">{trial.positions.map((position, i) => <span key={position}>{t(`第 ${position} 項`, `Position ${position}`)} → <MathText tex={formatLatex(trial.middleValues[i])}/></span>)}</div></div></li>
              <li><div><strong>{t('求中位數並比較目標', 'Calculate and compare the median')}</strong><p>{trial.positions.length === 2 ? t('偶數項須先把兩個中間數值相加，再除以 2；它們可以來自不同列。', 'For an even total, add the two middle values and divide by 2; they may come from different rows.') : t('奇數項直接取該中間位置的數值。', 'For an odd total, take the value at the single middle position.')}</p><div className="uf-formula"><MathText tex={trial.positions.length === 2 ? `M=\\frac{\\left(${formatLatex(trial.middleValues[0])}\\right)+\\left(${formatLatex(trial.middleValues[1])}\\right)}{2}=${formatLatex(trial.median)}${trial.satisfies ? '=' : '\\ne'}${formatLatex(problem.target)}` : `M=${formatLatex(trial.middleValues[0])}${trial.satisfies ? '=' : '\\ne'}${formatLatex(problem.target)}`}/></div></div></li>
            </ol>
          </div>
          <div className="uf-sigma"><div><span className="uf-kicker">{t('總體標準差', 'POPULATION STANDARD DEVIATION')}</span><p>{t('以總頻數 n 為分母（不是 n − 1），先求方差，再取非負平方根。', 'Use total frequency n as the denominator (not n − 1); take the non-negative square root of the variance.')}</p></div><div className="uf-sigma-math"><MathText tex={`\\bar{x}=${formatLatex(trial.mean)},\\quad \\sigma^2=${formatLatex(trial.variance)},\\quad \\sigma=${trial.sdLatex}${isSqrtExactInteger(trial.variance) ? '' : `\\approx ${formatDecimalApprox(sqrtApprox(trial.variance))}`}`}/></div></div>
        </>}

        <section className="uf-compare" aria-labelledby={`${id}-compare`}>
          <div className="uf-section-head"><div><span className="uf-kicker">04 / {t('比較答案', 'COMPARE')}</span><h4 id={`${id}-compare`}>{t('符合目標的頻數', 'Frequencies matching the target')}</h4></div><span className="uf-count">{search.valid.length} {t('個', 'found')}</span></div>
          <p className="uf-help">{t(`以下比較搜尋範圍 0–${bound}；按一個頻數可回看它的中間位置。`, `The comparison covers 0–${bound}. Select a frequency to inspect its middle positions.`)}</p>
          {search.valid.length === 0 ? <p className="uf-empty">{t('這個搜尋範圍內沒有符合目標的頻數。', 'No frequency in this search range matches the target.')}</p> : <>
            <div className="uf-candidate-table-wrap" role="region" tabIndex={0} aria-label={t('符合條件的頻數與精確方差，可捲動', 'Matching frequencies and exact variances, scrollable')}>
              <table className="uf-candidate-table"><thead><tr><th scope="col">{t('試算頻數', 'Frequency')}</th><th scope="col">{t('總數', 'Total')}</th><th scope="col">{t('中間位置', 'Middle position(s)')}</th><th scope="col">{t('精確方差', 'Exact variance')} <MathText tex="\sigma^2"/></th></tr></thead><tbody>
                {(showAllCandidates ? search.valid : search.valid.slice(0, 50)).map(candidate => <tr key={candidate.frequency}><td><button type="button" className={candidate.frequency === current ? 'uf-candidate uf-active' : 'uf-candidate'} aria-pressed={candidate.frequency === current} aria-label={t(`查看 ${symbol} 等於 ${candidate.frequency}`, `Inspect ${symbol} equals ${candidate.frequency}`)} onClick={() => choose(candidate.frequency)}><MathText tex={`${symbolTex}=${candidate.frequency}`}/></button></td><td>{candidate.n}</td><td>{candidate.positions.map(p => `#${p}`).join(', ')}</td><td><MathText tex={formatLatex(candidate.variance)}/></td></tr>)}
              </tbody></table>
            </div>
            {search.valid.length > 50 && <button type="button" className="uf-button uf-outline uf-compare-more" onClick={() => setShowAllCandidates(!showAllCandidates)}>{showAllCandidates ? t('只顯示首 50 個', 'Show first 50') : t(`顯示全部 ${search.valid.length} 個`, `Show all ${search.valid.length}`)}</button>}
            <div className="uf-summary-grid"><div><span>{t('範圍內最小符合頻數', 'Minimum matching frequency in range')}</span><strong>{search.min?.frequency}</strong></div><div><span>{t('範圍內最大符合頻數', 'Maximum matching frequency in range')}</span><strong>{search.max?.frequency}</strong></div><div><span>{t('範圍內最大總體標準差', 'Largest population SD in range')}</span><strong><MathText tex={search.maxSd[0] ? `${search.maxSd[0].sdLatex}${isSqrtExactInteger(search.maxSd[0].variance) ? '' : `\\approx ${formatDecimalApprox(sqrtApprox(search.maxSd[0].variance))}`}` : '0'}/></strong><small>{t('出現在', 'At')} {symbol} = {search.maxSd.map(item => item.frequency).join(', ')}</small></div></div>
          </>}
          <p className="uf-completeness">{search.unbounded
            ? t('未知頻數所屬的數值等於目標。若不設總數上限，足夠大的頻數令中間一項（偶數時兩項）都等於該數值，因此符合條件的頻數可無限增大，沒有有限的全局最大頻數；上方最大值只限於所選搜尋範圍及 1000 項限制。', 'The unknown row’s value equals the target. Without a total-size cap, sufficiently large frequencies put the middle observation (or both middle observations for an even total) at that value, so matching frequencies are unbounded and there is no finite global maximum frequency. The maximum above is only within the chosen range and 1,000-observation limit.')
            : search.complete
              ? t(`搜尋已涵蓋所有可能符合條件的非負整數頻數：當未知頻數大於已知總數加 1（即大於 ${problem.knownTotal + 1}）時，中間一項（偶數時兩項）都會等於未知頻數所在列的數值；該數值不同於目標，因此更大的頻數均不可能符合。上方比較是完整結果。`, `The search covers all matching non-negative integers: once the unknown frequency exceeds the known total plus 1 (that is, exceeds ${problem.knownTotal + 1}), the central observation (or both central observations for an even total) equals the unknown row's value. That value differs from the target, so no larger frequency can match. The comparison is complete.`)
              : t('目前只顯示搜尋範圍內的結果，範圍外可能有其他答案；不能據此斷定全局最大值。', 'These are search-range results only. Other answers may exist beyond the bound, so a global maximum cannot be concluded.')}</p>
        </section>
      </>}
    </div>
  </section>;
}
