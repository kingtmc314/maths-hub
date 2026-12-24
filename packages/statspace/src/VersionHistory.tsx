import { useId, useLayoutEffect, useRef } from 'react';
import { History, X } from 'lucide-react';
import type { Language } from './topics';
import './version-history.css';

type VersionHistoryProps = {
  lang: Language;
  onClose: () => void;
};

type Translation = Record<Language, string>;

type Release = {
  version: string;
  label: Translation;
  current?: boolean;
  changes: Translation[];
};

const releases: Release[] = [
  {
    version: 'v2.0.0',
    label: { zh: '單頁教科書統計實驗室', en: '1-Page HKDSE Statistics Studio' },
    current: true,
    changes: [
      { zh: '全新單頁 iPad (1024×768) 與桌面工作室排版：左側數據工作區＋色彩對應即時 KPI，右側互動盒鬚圖／直方圖／點線圖／幹葉圖／累積頻數多邊形與直覺提示。', en: 'Strict 1-page iPad & Desktop studio layout with color-coded instant KPIs, interactive Boxplot/Histogram/Dotplot/Stem-and-Leaf/Ogive charts, hover tooltips, and intuition tips.' },
      { zh: '新增「合併組平均數與標準差」計算機（支援 2–4 組），含組間／組內方差分解與對照圖。', en: 'New Combined-Group Mean & SD calculator (2–4 groups) with within/between variance decomposition and visual comparison chart.' },
      { zh: '引擎全面升級：支援分數輸入 (1/3、-5/6、2 1/4)、自動最簡根式與分母有理化、同時顯示總體 σ 與樣本 s 標準差及小數約數、O(k) 演算法支援 N=100,000+，支援 Tab／全形逗號／x:f／10-19 組距。', en: 'Upgraded math engine: exact fractions, simplified & rationalized radicals, both population σ and sample s with decimal approximations, O(k) support up to N=10,000,000, and Excel tabs / colons / class intervals.' },
    ],
  },
  {
    version: 'v1.4.0',
    label: { zh: '未知頻數極值', en: 'Unknown frequency extrema' },
    changes: [
      { zh: '新增未知頻數極值探究：可編輯數值表格，以滑桿觀察中位數條件與標準差。', en: 'Explore unknown-frequency extrema with an editable table, slider, median condition and standard deviation.' },
      { zh: '教學動畫的預設播放步速放慢，方便逐步閱讀。', en: 'Slower default playback for instructional animations makes each step easier to follow.' },
    ],
  },
  {
    version: 'v1.3.0',
    label: { zh: '四分位數位置動畫', en: 'Quartile position walkthrough' },
    changes: [
      { zh: '四分位數間距增設位置動畫：先找 Q2，再找 Q1、Q3，最後計算 IQR。', en: 'A new IQR position walkthrough finds Q2 first, then Q1 and Q3, before calculating IQR.' },
      { zh: '支援原始數據、頻數表及組距估算，跟隨目前數據和四分位數方法。', en: 'Supports raw observations, frequency tables and grouped estimates using the current data and quartile convention.' },
    ],
  },
  {
    version: 'v1.2.0',
    label: { zh: '同步數據表', en: 'Live data tables' },
    changes: [
      { zh: '三種輸入即時顯示原始數列、頻數表或組距表。', en: 'Live displays for ungrouped observations, frequency tables and class intervals.' },
      { zh: '表格與輸入同步，清楚標示原始數據及組距限制。', en: 'Tables update with your input and clarify original data and class-interval limitations.' },
    ],
  },
  {
    version: 'v1.1.0',
    label: { zh: '推導動畫與版本歷程', en: 'Derivations and version history' },
    changes: [
      { zh: '所有統計題型的逐步推導播放。', en: 'Step-by-step derivation playback for every statistics topic.' },
      { zh: '統計圖表的逐步構圖。', en: 'Step-by-step construction of statistical graphs.' },
      { zh: '原創 DSE 練習的解題步驟播放。', en: 'Solution-step playback for original DSE-style exercises.' },
      { zh: '在網站內查看版本歷程。', en: 'Version history available within the website.' },
    ],
  },
  {
    version: 'v1.0.0',
    label: { zh: '首次版本', en: 'First release' },
    changes: [
      { zh: '中英文初中及高中統計頁面。', en: 'Bilingual statistics pages for junior and senior secondary levels.' },
      { zh: '可編輯原始數據、頻數表及組距資料。', en: 'Editable raw, frequency and class-interval data.' },
      { zh: '中位數及四分位數動畫。', en: 'Animations for the median and quartiles.' },
      { zh: '統計圖表及資料變換。', en: 'Statistical graphs and data transformations.' },
      { zh: 'DSE 試題來源與自編練習。', en: 'DSE question sources and original practice exercises.' },
    ],
  },
];

export default function VersionHistory({ lang, onClose }: VersionHistoryProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const titleRef = useRef<HTMLHeadingElement>(null);
  const titleId = useId();
  const descriptionId = useId();
  const t = (zh: string, en: string) => lang === 'zh' ? zh : en;

  useLayoutEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    const previousFocus = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    dialog.showModal();
    titleRef.current?.focus();

    return () => {
      if (dialog.open) dialog.close();
      document.body.style.overflow = previousOverflow;
      if (previousFocus?.isConnected) previousFocus.focus();
    };
  }, []);

  return (
    <dialog
      ref={dialogRef}
      className="vh-dialog"
      aria-modal="true"
      aria-labelledby={titleId}
      aria-describedby={descriptionId}
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
      onClick={(event) => {
        if (event.target !== event.currentTarget) return;
        const rect = event.currentTarget.getBoundingClientRect();
        if (event.clientX < rect.left || event.clientX > rect.right || event.clientY < rect.top || event.clientY > rect.bottom) {
          onClose();
        }
      }}
    >
      <header className="vh-header">
        <div className="vh-header-content">
          <div className="vh-kicker"><span aria-hidden="true" /> STATSPACE / {t('版本歷程', 'VERSION HISTORY')}</div>
          <h2 id={titleId} ref={titleRef} tabIndex={-1}>{t('版本歷程', 'Version history')}</h2>
          <p id={descriptionId}>{t('一起看看 StatSpace 的每一步。', 'A look at how StatSpace has grown.')}</p>
        </div>
        <button className="vh-close" type="button" onClick={onClose} aria-label={t('關閉版本歷程', 'Close version history')}>
          <X size={19} aria-hidden="true" />
          <span>{t('關閉', 'Close')}</span>
        </button>
      </header>

      <div className="vh-body">
        <div className="vh-section-label"><History size={15} aria-hidden="true" /> {t('更新紀錄', 'RELEASE NOTES')}</div>
        <ol className="vh-timeline">
          {releases.map((release) => (
            <li className={`vh-release${release.current ? ' vh-release-current' : ''}`} key={release.version}>
              <span className="vh-timeline-dot" aria-hidden="true" />
              <article className="vh-card">
                <div className="vh-card-heading">
                  <div>
                    <span className="vh-release-label">{release.label[lang]}</span>
                    <h3>{release.version}</h3>
                  </div>
                  {release.current && <span className="vh-current-badge">{t('現行版本', 'CURRENT VERSION')}</span>}
                </div>
                <ul className="vh-changes">
                  {release.changes.map((change) => <li key={change.en}>{change[lang]}</li>)}
                </ul>
              </article>
            </li>
          ))}
        </ol>
      </div>
    </dialog>
  );
}
