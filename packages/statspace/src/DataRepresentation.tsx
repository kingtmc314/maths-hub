import katex from 'katex';
import { memo } from 'react';
import { formatLatex, parseRational, tokenizeRaw, type Dataset, type DatasetKind, type Rational } from './math';
import type { Language } from './topics';
import './data-representation.css';

export interface DataRepresentationProps {
  lang: Language;
  kind: DatasetKind;
  text: string;
  /** The current, untransformed parseDataset result, or null for invalid input. */
  data: Dataset | null;
}

/** Recover input order only after parseDataset has validated the raw input. */
function originalValues(text: string, expectedCount: number): Rational[] | null {
  try {
    const values = tokenizeRaw(text).map(parseRational);
    return values.length === expectedCount ? values : null;
  } catch {
    return null;
  }
}

/** Shortest of exact plain decimal and scientific notation, when terminating. */
function compactDecimal(value: Rational): string | null {
  if (value.numerator === 0n) return '0';
  let denominator = value.denominator;
  let twos = 0;
  let fives = 0;
  while (denominator % 2n === 0n) { denominator /= 2n; twos++; }
  while (denominator % 5n === 0n) { denominator /= 5n; fives++; }
  if (denominator !== 1n) return null;
  const scale = Math.max(twos, fives);
  const magnitude = value.numerator < 0n ? -value.numerator : value.numerator;
  const digits = (magnitude * 2n ** BigInt(scale - twos) * 5n ** BigInt(scale - fives)).toString();
  const plain = scale === 0 ? digits : scale >= digits.length
    ? `0.${'0'.repeat(scale - digits.length)}${digits}`
    : `${digits.slice(0, digits.length - scale)}.${digits.slice(digits.length - scale)}`;
  const significant = digits.replace(/0+$/, '');
  const exponent = digits.length - scale - 1;
  const scientific = `${significant[0]}${significant.length > 1 ? `.${significant.slice(1)}` : ''}e${exponent}`;
  const sign = value.numerator < 0n ? '-' : '';
  return sign + (scientific.length < plain.length ? scientific : plain);
}

function DataRepresentation({ lang, kind, text, data }: DataRepresentationProps) {
  const t = (zh: string, en: string) => lang === 'zh' ? zh : en;
  const validData = data && data.kind === kind && text.trim() ? data : null;
  const rawValues = validData?.kind === 'raw' ? originalValues(text, validData.n) : null;
  const ready = validData && (validData.kind !== 'raw' || rawValues !== null);

  const mathCache = new Map<string, string>();
  const decimalCache = new Map<string, string | null>();
  const exact = (value: Rational) => {
    const numerator = value.numerator.toString();
    const denominator = value.denominator.toString();
    if ((value.denominator === 1n && numerator.length > 18) ||
        value.denominator !== 1n) {
      const key = `${numerator}/${denominator}`;
      if (!decimalCache.has(key)) decimalCache.set(key, compactDecimal(value));
      const decimal = decimalCache.get(key);
      if (decimal) return <span className="dr-decimal">{decimal}</span>;
    }
    if (value.denominator === 1n) return <span className="dr-integer">{numerator}</span>;
    const tex = formatLatex(value);
    let html = mathCache.get(tex);
    if (!html) {
      html = katex.renderToString(tex, { throwOnError: false, strict: 'ignore' });
      mathCache.set(tex, html);
    }
    return <span className="dr-math" dangerouslySetInnerHTML={{ __html: html }} />;
  };

  const title = t('原始輸入一覽', 'Original input');
  if (!ready || !validData) {
    return <section className="dr-root" aria-label={title}>
      <h4 className="dr-title">{title}</h4>
      <p className="dr-empty">{text.trim()
        ? t('請檢查上方輸入；有效後這裏會顯示最新的原始數據。', 'Check the input above. The latest original data will appear here when it is valid.')
        : t('輸入有效數據後，這裏會顯示原始數列或表格。', 'Enter valid data to see the original sequence or table here.')}</p>
    </section>;
  }

  const isRaw = validData.kind === 'raw';
  const isFrequency = validData.kind === 'frequency';
  const caption = isRaw
    ? t('不分組數列', 'Ungrouped observations')
    : isFrequency ? t('頻數表', 'Frequency table') : t('組距表', 'Class interval table');
  const note = isRaw
    ? t('依原始輸入次序列出每一項，包括重複數值；序號不是排序後的位置。', 'Every observation is shown in input order, including repeats; positions are not sorted ranks.')
    : isFrequency
      ? t('按數值由小至大排列；相同數值的輸入列會合併，頻數相加。零頻數列亦會保留。', 'Rows are ordered by value. Repeated values are combined and their frequencies added; zero-frequency rows are retained.')
      : t('按下界由小至大排列；每組包含下界，不包含上界。組距及頻數不能提供組內個別實際數值。', 'Classes are ordered by lower bound; each includes its lower bound and excludes its upper bound. Intervals and frequencies do not reveal individual observations within each class.');

  return <section className="dr-root" aria-label={title}>
    <h4 className="dr-title">{title}</h4>
    <p className="dr-note">{note}</p>
    <p className="dr-format-hint">{t('數值精確顯示；較長數值可能以十進制或科學記號表示。', 'Values are exact; longer numbers may use decimals or scientific notation.')}</p>
    <div className="dr-scroll" role="region" aria-label={t(`${caption}，可捲動`, `${caption}, scrollable`)} tabIndex={0}>
      <table className="dr-table">
        <caption>{caption}</caption>
        <thead><tr>
          <th scope="col">{isRaw ? t('輸入次序', 'Input position') : isFrequency ? t('數值', 'Value') : t('組距', 'Class interval')}</th>
          <th scope="col">{isRaw ? t('數值', 'Value') : t('頻數', 'Frequency')}</th>
        </tr></thead>
        <tbody>
          {validData.kind === 'raw' && rawValues?.map((value, index) => <tr key={index}>
            <th scope="row">{index + 1}</th><td>{exact(value)}</td>
          </tr>)}
          {validData.kind === 'frequency' && validData.rows.map((row, index) => <tr key={index}>
            <th scope="row">{exact(row.value)}</th><td>{row.frequency}</td>
          </tr>)}
          {validData.kind === 'interval' && validData.intervals.map((row, index) => <tr key={index}>
            <th scope="row"><span className="dr-interval">{row.lowerInclusive ? '[' : '('}{exact(row.lower)}<span>, </span>{exact(row.upper)}{row.upperInclusive ? ']' : ')'}</span></th><td>{row.frequency}</td>
          </tr>)}
        </tbody>
        <tfoot><tr><th scope="row">{isRaw ? t('總項數', 'Total observations') : t('總頻數', 'Total frequency')}</th><td>{validData.n}</td></tr></tfoot>
      </table>
    </div>
    <p className="dr-scroll-hint">{t('可捲動查看全部項目。', 'Scroll to see all entries.')}</p>
  </section>;
}

export default memo(DataRepresentation);
