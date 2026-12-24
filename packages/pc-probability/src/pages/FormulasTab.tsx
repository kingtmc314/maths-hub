import { useState } from 'react';
import { ArrowUpRight, Compass } from 'lucide-react';
import { useLang } from '../contexts/LangContext';
import KatexRenderer from '../components/KatexRenderer';
import { IntuitionTip } from '../components/StudioParts';
import type { WizardPresetId } from './ScenarioWizardTab';
import type { ProbSubMode } from './ConditionalBayesTab';

type Category = 'all' | 'pc' | 'tricks' | 'prob' | 'bayes';

export type FormulaPortal =
  | { tab: 'calc'; expr: string }
  | { tab: 'wizard'; preset: WizardPresetId }
  | { tab: 'bayes'; mode: ProbSubMode };

interface FormulaItem {
  id: string;
  cat: Exclude<Category, 'all'>;
  titleZh: string;
  titleEn: string;
  latexZh: string;
  latexEn: string;
  descZh: string;
  descEn: string;
  accent: 'teal' | 'amber' | 'indigo' | 'rose';
  extension?: boolean;
  portal: FormulaPortal;
}

const FORMULAS: FormulaItem[] = [
  {
    id: 'perm',
    cat: 'pc',
    titleZh: '排列公式（次序重要）',
    titleEn: 'Permutation (Order Matters)',
    latexZh: '{}^{n}P_{r} = \\frac{n!}{(n-r)!} = n(n-1)\\cdots(n-r+1)',
    latexEn: '{}^{n}P_{r} = \\frac{n!}{(n-r)!} = n(n-1)\\cdots(n-r+1)',
    descZh: '從 n 個相異物件中不重複選出 r 個並排成有先後次序的列（如排座位、分不同職位）。',
    descEn: 'Ordered arrangements of r distinct items chosen from n without replacement (e.g. seating, distinct roles).',
    accent: 'teal',
    portal: { tab: 'calc', expr: 'P(52,5)' },
  },
  {
    id: 'comb',
    cat: 'pc',
    titleZh: '組合公式（次序不重要）',
    titleEn: 'Combination (Order Ignored)',
    latexZh: '{}^{n}C_{r} = \\frac{n!}{r!\\,(n-r)!} = \\frac{{}^{n}P_{r}}{r!}',
    latexEn: '{}^{n}C_{r} = \\frac{n!}{r!\\,(n-r)!} = \\frac{{}^{n}P_{r}}{r!}',
    descZh: '從 n 個相異物件中選取 r 個組成小組，只計成員不計順序（如抽牌、委員會）。',
    descEn: 'Unordered subsets of r distinct items chosen from n (e.g. poker hands, committees).',
    accent: 'indigo',
    portal: { tab: 'calc', expr: 'C(52,5)' },
  },
  {
    id: 'rel',
    cat: 'pc',
    titleZh: '排列與組合的核心關係',
    titleEn: 'Permutation–Combination Link',
    latexZh: '{}^{n}P_{r} = {}^{n}C_{r} \\times r!',
    latexEn: '{}^{n}P_{r} = {}^{n}C_{r} \\times r!',
    descZh: '「先選 r 人，再把這 r 人排成一列」即得所有有序排法；反之除以 r! 去除重複順序。',
    descEn: 'Choose r members first, then order them in r! ways; divide by r! when order does not matter.',
    accent: 'amber',
    portal: { tab: 'wizard', preset: 'select_assign' },
  },
  {
    id: 'add_mul',
    cat: 'pc',
    titleZh: '乘法與加法原理',
    titleEn: 'Multiplication & Addition Principles',
    latexZh: '\\begin{aligned} N_{\\text{分步}} &= n_1 \\times n_2 \\\\ N_{\\text{互斥}} &= |A| + |B| \\end{aligned}',
    latexEn: '\\begin{aligned} N_{\\text{stages}} &= n_1 \\times n_2 \\\\ N_{\\text{disjoint}} &= |A| + |B| \\end{aligned}',
    descZh: '完成一件事須經過多個連續步驟時相乘；分成互不重疊的多種情況時相加。',
    descEn: 'Multiply counts across sequential stages; add counts across mutually exclusive cases.',
    accent: 'teal',
    portal: { tab: 'calc', expr: 'C(6,2)*C(4,1) + C(6,3)' },
  },
  {
    id: 'bundle',
    cat: 'tricks',
    titleZh: '捆綁法（必須相鄰）',
    titleEn: 'Bundling Method (Adjacent)',
    latexZh: 'N = (B + 1)! \\times A!',
    latexEn: 'N = (B + 1)! \\times A!',
    descZh: '把 A 個須相鄰物件綁作 1 個超級單元與 B 個物件外排 (B+1)!，再乘回捆綁內部的 A!。',
    descEn: 'Treat A adjacent items as 1 super-unit arranged with B others in (B+1)! ways, then multiply by A! internal orders.',
    accent: 'amber',
    portal: { tab: 'wizard', preset: 'bundling' },
  },
  {
    id: 'insert',
    cat: 'tricks',
    titleZh: '插空法（互不相鄰）',
    titleEn: 'Insertion Method (Non-Adjacent)',
    latexZh: 'N = B! \\times {}^{B+1}P_{A} \\quad (A \\le B + 1)',
    latexEn: 'N = B! \\times {}^{B+1}P_{A} \\quad (A \\le B + 1)',
    descZh: '先排 B 個無限制物件形成 B+1 個空位（含首尾兩端），再把 A 個物件有序插入空位。',
    descEn: 'Arrange B separators to create B+1 gaps (including ends), then insert A items into chosen gaps.',
    accent: 'teal',
    portal: { tab: 'wizard', preset: 'insertion' },
  },
  {
    id: 'fixed_ends',
    cat: 'tricks',
    titleZh: '特殊位置優先（指定首尾）',
    titleEn: 'Pinned Ends First',
    latexZh: 'N = {}^{A}P_{2} \\times (n - 2)!',
    latexEn: 'N = {}^{A}P_{2} \\times (n - 2)!',
    descZh: '先從 A 類選 2 個填滿首尾兩端，餘下 n − 2 個物件自由排列在中間位置。',
    descEn: 'Fill both constrained ends first from group A, then freely permute the remaining n − 2 items.',
    accent: 'rose',
    portal: { tab: 'wizard', preset: 'fixed_ends' },
  },
  {
    id: 'circular',
    cat: 'tricks',
    titleZh: '圓形排列',
    titleEn: 'Circular Permutation',
    latexZh: 'N = \\frac{n!}{n} = (n - 1)!',
    latexEn: 'N = \\frac{n!}{n} = (n - 1)!',
    descZh: '圍坐圓桌時整體旋轉視作相同，先固定 1 人作基準再排列餘下 n − 1 人。',
    descEn: 'Rotations around an unnumbered table count as identical; anchor 1 item and arrange the other n − 1.',
    accent: 'amber',
    extension: true,
    portal: { tab: 'wizard', preset: 'circular' },
  },
  {
    id: 'classical',
    cat: 'prob',
    titleZh: '古典概率與組合抽樣',
    titleEn: 'Classical & Combinatorial Probability',
    latexZh: 'P(E) = \\frac{N(E)}{N(\\Omega)} = \\frac{{}^{a}C_{k} \\times {}^{b}C_{r-k}}{{}^{n}C_{r}}',
    latexEn: 'P(E) = \\frac{N(E)}{N(\\Omega)} = \\frac{{}^{a}C_{k} \\times {}^{b}C_{r-k}}{{}^{n}C_{r}}',
    descZh: '所有基本結果等可能時，以有利結果數除以總結果數；分子分母須採同一計數基準。',
    descEn: 'Divide favourable outcomes by equally likely total outcomes using a consistent counting basis.',
    accent: 'indigo',
    portal: { tab: 'bayes', mode: 'sampling' },
  },
  {
    id: 'complement',
    cat: 'prob',
    titleZh: '餘事法（至少 1 個）',
    titleEn: 'Complement Rule (At Least One)',
    latexZh: "P(A) = 1 - P(A'), \\quad P(\\text{至少 1 個}) = 1 - \\frac{{}^{n-a}C_{r}}{{}^{n}C_{r}}",
    latexEn: "P(A) = 1 - P(A'), \\quad P(\\text{at least 1}) = 1 - \\frac{{}^{n-a}C_{r}}{{}^{n}C_{r}}",
    descZh: '計算「至少 1 個」時，改求「一個也沒有」再由 1 減去，省時且不易漏算。',
    descEn: 'For "at least one", compute the probability of "none" and subtract from 1.',
    accent: 'teal',
    portal: { tab: 'calc', expr: '1 - C(48,6)/C(49,6)' },
  },
  {
    id: 'addition',
    cat: 'prob',
    titleZh: '概率加法定理',
    titleEn: 'Addition Law of Probability',
    latexZh: 'P(A \\cup B) = P(A) + P(B) - P(A \\cap B)',
    latexEn: 'P(A \\cup B) = P(A) + P(B) - P(A \\cap B)',
    descZh: '若 A 與 B 互斥（A ∩ B = ∅），則簡化為 P(A ∪ B) = P(A) + P(B)。',
    descEn: 'Simplifies to P(A ∪ B) = P(A) + P(B) when A and B are mutually exclusive (A ∩ B = ∅).',
    accent: 'indigo',
    portal: { tab: 'bayes', mode: 'venn' },
  },
  {
    id: 'conditional',
    cat: 'bayes',
    titleZh: '條件概率與獨立事件',
    titleEn: 'Conditional Probability & Independence',
    latexZh: '\\begin{aligned} P(A \\mid B) &= \\frac{P(A \\cap B)}{P(B)} \\\\ \\text{獨立} &\\iff P(A \\cap B) = P(A)P(B) \\end{aligned}',
    latexEn: '\\begin{aligned} P(A \\mid B) &= \\frac{P(A \\cap B)}{P(B)} \\\\ \\text{Independent} &\\iff P(A \\cap B) = P(A)P(B) \\end{aligned}',
    descZh: '已知 B 發生後，樣本空間縮小為 B。獨立代表 B 發生與否不改變 A 的概率。',
    descEn: 'Conditioning on B shrinks Ω to B. Independence means knowing B does not change P(A).',
    accent: 'teal',
    portal: { tab: 'bayes', mode: 'venn' },
  },
  {
    id: 'total_prob',
    cat: 'bayes',
    titleZh: '全概率定理',
    titleEn: 'Law of Total Probability',
    latexZh: "P(B) = P(B \\mid A)P(A) + P(B \\mid A')P(A')",
    latexEn: "P(B) = P(B \\mid A)P(A) + P(B \\mid A')P(A')",
    descZh: '把通往結果 B 的所有互斥樹狀圖路徑概率相加，即得 P(B)。',
    descEn: 'Sum the joint probabilities of all disjoint probability-tree branches leading to B.',
    accent: 'amber',
    portal: { tab: 'bayes', mode: 'bayes' },
  },
  {
    id: 'bayes_thm',
    cat: 'bayes',
    titleZh: '貝葉斯定理',
    titleEn: "Bayes' Theorem",
    latexZh: "P(A \\mid B) = \\frac{P(B \\mid A)P(A)}{P(B \\mid A)P(A) + P(B \\mid A')P(A')}",
    latexEn: "P(A \\mid B) = \\frac{P(B \\mid A)P(A)}{P(B \\mid A)P(A) + P(B \\mid A')P(A')}",
    descZh: '由觀察結果 B 反推原因 A 的後驗概率（如醫學檢測假陽性分析）。',
    descEn: 'Reverse conditional probability from observed outcome B back to prior cause A (e.g. medical tests).',
    accent: 'teal',
    extension: true,
    portal: { tab: 'bayes', mode: 'bayes' },
  },
];

export default function FormulasTab({ onPortal }: { onPortal: (p: FormulaPortal) => void }) {
  const { lang } = useLang();
  const tr = (zh: string, en: string) => (lang === 'zh' ? zh : en);
  const [cat, setCat] = useState<Category>('all');
  const [orderMatters, setOrderMatters] = useState<'yes' | 'no'>('yes');
  const [constraintType, setConstraintType] = useState<'none' | 'adj' | 'nonadj' | 'atleast'>('none');

  const filtered = cat === 'all' ? FORMULAS : FORMULAS.filter(f => f.cat === cat);

  const recommended = (() => {
    if (constraintType === 'atleast') {
      return {
        label: tr('餘事法（總數 − 反面）', 'Complement Method (1 − None)'),
        latex: "P(A) = 1 - P(A')",
        portal: { tab: 'calc', expr: '1 - C(48,6)/C(49,6)' } as FormulaPortal,
      };
    }
    if (orderMatters === 'yes') {
      if (constraintType === 'adj') {
        return {
          label: tr('捆綁法（外排 × 內排）', 'Bundling Method'),
          latex: '(B + 1)! \\times A!',
          portal: { tab: 'wizard', preset: 'bundling' } as FormulaPortal,
        };
      }
      if (constraintType === 'nonadj') {
        return {
          label: tr('插空法（先排分隔，再插 B+1 空位）', 'Insertion Method'),
          latex: 'B! \\times {}^{B+1}P_{A}',
          portal: { tab: 'wizard', preset: 'insertion' } as FormulaPortal,
        };
      }
      return {
        label: tr('排列公式（空位法）', 'Permutation (Slot Filling)'),
        latex: '{}^{n}P_{r} = \\frac{n!}{(n-r)!}',
        portal: { tab: 'calc', expr: 'P(52,5)' } as FormulaPortal,
      };
    }
    return {
      label: tr('組合公式（不計次序，除以 r!）', 'Combination (Order Ignored)'),
      latex: '{}^{n}C_{r} = \\frac{n!}{r!\\,(n-r)!}',
      portal: { tab: 'calc', expr: 'C(52,5)' } as FormulaPortal,
    };
  })();

  return (
    <div className="studio-two-col">
      {/* ── LEFT PANE: Category Filters + Decision Guide + Intuition ── */}
      <section className="pane-left" aria-label={tr('公式分類與選法指南', 'Formula categories and decision guide')}>
        <div className="panel-box">
          <div className="panel-label">{tr('按課題篩選公式', 'Filter by Topic')}</div>
          <div className="cat-pill-grid">
            {(
              [
                { id: 'all', zh: `全部 (${FORMULAS.length})`, en: `All (${FORMULAS.length})` },
                { id: 'pc', zh: '排列與組合', en: 'P & C' },
                { id: 'tricks', zh: '解題技巧', en: 'Tricks' },
                { id: 'prob', zh: '古典與餘事', en: 'Probability' },
                { id: 'bayes', zh: '條件與貝葉斯', en: 'Cond. & Bayes' },
              ] as const
            ).map(item => (
              <button
                key={item.id}
                type="button"
                className={`cat-pill ${cat === item.id ? 'active' : ''}`}
                onClick={() => setCat(item.id)}
              >
                {tr(item.zh, item.en)}
              </button>
            ))}
          </div>
        </div>

        {/* Interactive HKDSE Method Decision Helper */}
        <div className="panel-box">
          <div className="panel-label">
            <Compass size={13} /> {tr('兩步判斷：這題該用哪條公式？', '2-Step Formula Decision Helper')}
          </div>

          <div className="decision-q">
            <span>{tr('問題 1：交換兩個人的位置，算不算新結果？', 'Q1: Does swapping two people create a new outcome?')}</span>
            <div className="decision-btns">
              <button
                type="button"
                className={orderMatters === 'yes' ? 'active' : ''}
                onClick={() => setOrderMatters('yes')}
              >
                {tr('算（次序重要 → P）', 'Yes (Order matters → P)')}
              </button>
              <button
                type="button"
                className={orderMatters === 'no' ? 'active' : ''}
                onClick={() => { setOrderMatters('no'); if (constraintType === 'adj' || constraintType === 'nonadj') setConstraintType('none'); }}
              >
                {tr('不算（只選小組 → C）', 'No (Group only → C)')}
              </button>
            </div>
          </div>

          <div className="decision-q">
            <span>{tr('問題 2：題目有哪種關鍵詞？', 'Q2: Which keyword appears in the question?')}</span>
            <div className="decision-btns decision-btns-wrap">
              <button type="button" className={constraintType === 'none' ? 'active' : ''} onClick={() => setConstraintType('none')}>
                {tr('基本選取／排隊', 'Basic')}
              </button>
              {orderMatters === 'yes' && (
                <>
                  <button type="button" className={constraintType === 'adj' ? 'active' : ''} onClick={() => setConstraintType('adj')}>
                    {tr('必須相鄰', 'Adjacent')}
                  </button>
                  <button type="button" className={constraintType === 'nonadj' ? 'active' : ''} onClick={() => setConstraintType('nonadj')}>
                    {tr('互不相鄰', 'Non-adjacent')}
                  </button>
                </>
              )}
              <button type="button" className={constraintType === 'atleast' ? 'active' : ''} onClick={() => setConstraintType('atleast')}>
                {tr('至少 1 個', 'At least 1')}
              </button>
            </div>
          </div>

          <div className="decision-result">
            <div>
              <small>{tr('建議方法', 'Recommended Method')}</small>
              <strong>{recommended.label}</strong>
              <div className="decision-math">
                <KatexRenderer latex={recommended.latex} />
              </div>
            </div>
            <button type="button" className="try-pill-btn" onClick={() => onPortal(recommended.portal)}>
              {tr('即時試用', 'Try Now')} <ArrowUpRight size={13} />
            </button>
          </div>
        </div>

        <IntuitionTip
          title={tr('HKDSE 考試溫馨提示', 'HKDSE Exam Note')}
          body={tr(
            '香港中學文憑試統一採用前置上標記法 ⁿPᵣ 與 ⁿCᵣ。圓形排列及貝葉斯定理屬延伸學習課題，但掌握樹狀圖與條件概率對解答進階長題目極有幫助！',
            'HKDSE uses pre-superscript notation ⁿPᵣ and ⁿCᵣ. Circular permutations and Bayes’ theorem are enrichment topics, while tree diagrams and conditional probability are essential for challenging Paper 1 questions.',
          )}
          formula="{}^{n}P_{r} = {}^{n}C_{r} \times r!"
          lang={lang}
        />
      </section>

      {/* ── RIGHT PANE: Textbook Formula Reference Grid ── */}
      <section className="pane-right" aria-label={tr('HKDSE 核心公式卡', 'HKDSE formula cards')}>
        <div className="formula-grid">
          {filtered.map(f => (
            <article key={f.id} className={`ref-card ref-accent-${f.accent}`}>
              <div className="ref-card-head">
                <div>
                  <h3>{tr(f.titleZh, f.titleEn)}</h3>
                  {f.extension && (
                    <span className="ext-badge">{tr('延伸', 'Enrichment')}</span>
                  )}
                </div>
                <button
                  type="button"
                  className="try-pill-btn"
                  onClick={() => onPortal(f.portal)}
                >
                  {tr('試用', 'Try')} <ArrowUpRight size={13} />
                </button>
              </div>
              <div className="ref-math-box">
                <KatexRenderer display latex={lang === 'zh' ? f.latexZh : f.latexEn} />
              </div>
              <p className="ref-desc">{tr(f.descZh, f.descEn)}</p>
            </article>
          ))}
        </div>
      </section>
    </div>
  );
}
