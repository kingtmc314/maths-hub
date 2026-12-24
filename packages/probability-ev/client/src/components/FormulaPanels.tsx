import { useState } from 'react';
import type { Language } from '../App';
import { TIERS, type Bet, type PrizeTier } from '../lib/lottery';
import {
  CHOOSE_DEFINITION,
  PERMUTATION_DEFINITION,
  LOTTERY_JACKPOT_PERMUTATION,
  entryCountLatex,
  expectedHitsLatex,
  lotteryTierLatex,
  multiBetDistinctionLatex,
} from '../lib/lottery-formulas';
import { HAND_CATEGORIES, type HandCategory } from '../lib/poker';
import { POKER_TOTAL_FORMULA, pokerFormula } from '../lib/poker-formulas';
import MathFormula from './MathFormula';

export { POKER_TOTAL_FORMULA };

function CountingBasics({ lang }: { lang: Language }) {
  const zh = lang === 'zh';
  return (
    <>
      <MathFormula
        lang={lang}
        compact
        label={zh ? '組合 nCr · 不計次序' : 'Combinations nCr · order ignored'}
        latex={CHOOSE_DEFINITION}
        description={
          zh
            ? '從 n 個不同物件選出 r 個（不計先後次序），為 HKDSE 常用記法。'
            : 'Choose r distinct objects from n ignoring order (HKDSE notation).'
        }
      />
      <MathFormula
        lang={lang}
        compact
        accent="indigo"
        label={zh ? '排列 nPr · 考慮次序' : 'Permutations nPr · order matters'}
        latex={PERMUTATION_DEFINITION}
        description={
          zh
            ? '從 n 個不同物件選出 r 個並排成一列（考慮次序）。'
            : 'Choose and arrange r distinct objects from n where order matters.'
        }
      />
    </>
  );
}

export function LotteryFormulaPanel({ lang, bet }: { lang: Language; bet: Bet | null }) {
  const [tier, setTier] = useState<PrizeTier>(1);
  const zh = lang === 'zh';
  const names = zh
    ? ['頭獎', '二獎', '三獎', '四獎', '五獎', '六獎', '七獎']
    : ['1st prize', '2nd prize', '3rd prize', '4th prize', '5th prize', '6th prize', '7th prize'];

  return (
    <div className="math-panel">
      <div className="math-panel-heading">
        <div>
          <h3>{zh ? 'HKDSE 概率公式與複式辨析' : 'HKDSE Probability Formulas & Multi-Bet Analysis'}</h3>
          <p>
            {zh
              ? '使用 HKDSE 記法 nCr / nPr 推導各獎項單注概率、組合數及「至少中獎概率 vs 預期注數」的分別。'
              : 'Derivations using HKDSE nCr / nPr notation, distinguishing exact at-least-one probability from expected hits.'}
          </p>
        </div>
        <span className="math-pill">nCr / nPr</span>
      </div>
      <details className="math-disclosure">
        <summary>{zh ? '展開查看及複製 LaTeX 公式' : 'Expand to view & copy LaTeX formulas'}</summary>
        <div className="math-content">
          <CountingBasics lang={lang} />
          <MathFormula
            lang={lang}
            compact
            label={zh ? '頭獎：排列與組合的等價關係' : 'Jackpot: permutations vs combinations'}
            latex={LOTTERY_JACKPOT_PERMUTATION}
            description={
              zh
                ? '指定六個號碼有 6! 種攪出次序；分母為 49 個號碼中依次抽出 6 個的排列數。'
                : 'Any of the 6! orders of the six chosen numbers wins; the denominator counts ordered draws of six from 49.'
            }
          />
          <div className="math-picker">
            <label htmlFor="lottery-formula-tier">{zh ? '選擇獎項' : 'Select prize tier'}</label>
            <select
              id="lottery-formula-tier"
              value={tier}
              onChange={(e) => setTier(Number(e.currentTarget.value) as PrizeTier)}
            >
              {TIERS.map((t) => (
                <option key={t} value={t}>
                  {names[t - 1]}
                </option>
              ))}
            </select>
          </div>
          <MathFormula
            key={tier}
            lang={lang}
            compact
            accent="emerald"
            label={`${names[tier - 1]} · ${zh ? '單注概率' : 'single-entry probability'}`}
            latex={lotteryTierLatex(tier)}
            description={
              zh
                ? '分子依次從 6 個正選、1 個特別號及 42 個未抽出號碼中選取。'
                : 'The numerator selects the required main, bonus and undrawn numbers, respectively.'
            }
          />
          <MathFormula
            lang={lang}
            compact
            accent="indigo"
            label={zh ? '目前投注的組合數 N' : 'Number of entries N'}
            latex={entryCountLatex(bet, lang)}
            description={
              bet
                ? zh
                  ? '根據目前有效選號即時計算。'
                  : 'Calculated live from the current valid selection.'
                : zh
                  ? 'k 為複式選號數，b 為膽數，l 為拖數。'
                  : 'k is the multiple selection size, b bankers, l legs.'
            }
          />
          <MathFormula
            lang={lang}
            compact
            accent="amber"
            label={zh ? '至少中獎概率 vs 每期預期中獎注數' : 'Exact P(at least 1 prize) vs Expected Hits'}
            latex={multiBetDistinctionLatex(bet, lang)}
            description={
              zh
                ? '概率永遠介乎 0 至 1（複式／膽拖各注共享同一期攪珠，並非獨立，故以精確超幾何公式計算）；預期注數 E(X) = N·P 可大於 1。'
                : 'A probability is always in [0, 1] (computed via exact hypergeometric combinatorics since multi-bet combinations are dependent); expected hits E(X) = N·P can exceed 1.'
            }
          />
          <MathFormula
            lang={lang}
            compact
            accent="violet"
            label={`${names[tier - 1]} · ${zh ? '預期中獎注數' : 'expected winning entries'}`}
            latex={expectedHitsLatex(bet, tier)}
          />
        </div>
      </details>
    </div>
  );
}

export function PokerFormulaPanel({
  lang,
  names,
}: {
  lang: Language;
  names: Record<HandCategory, string>;
}) {
  const [category, setCategory] = useState<HandCategory>('royalFlush');
  const zh = lang === 'zh';
  return (
    <div className="math-panel">
      <div className="math-panel-heading">
        <div>
          <h3>{zh ? 'HKDSE 牌型概率公式' : 'HKDSE Poker Probability Formulas'}</h3>
          <p>
            {zh
              ? '選擇五張牌型，以 nCr 檢視精確組合分數並複製 LaTeX。'
              : 'Choose a five-card hand category to view its exact nCr fraction or copy the LaTeX.'}
          </p>
        </div>
        <span className="math-pill">nCr / nPr</span>
      </div>
      <details className="math-disclosure">
        <summary>{zh ? '展開查看及複製 LaTeX 公式' : 'Expand to view & copy LaTeX formulas'}</summary>
        <div className="math-content">
          <CountingBasics lang={lang} />
          <MathFormula
            lang={lang}
            compact
            label={zh ? '五張牌總組合數' : 'Total unordered five-card hands'}
            latex={POKER_TOTAL_FORMULA}
            description={
              zh
                ? '每個不計先後的五張牌組合對應 5! 種發牌次序。'
                : 'Each unordered five-card hand corresponds to 5! dealing orders.'
            }
          />
          <div className="math-picker">
            <label htmlFor="poker-formula-category">{zh ? '選擇牌型' : 'Select hand category'}</label>
            <select
              id="poker-formula-category"
              value={category}
              onChange={(e) => setCategory(e.currentTarget.value as HandCategory)}
            >
              {[...HAND_CATEGORIES].reverse().map((c) => (
                <option key={c} value={c}>
                  {names[c]}
                </option>
              ))}
            </select>
          </div>
          <MathFormula
            key={`${category}-${lang}`}
            lang={lang}
            compact
            accent="emerald"
            label={`${names[category]} · ${zh ? '五張牌概率' : 'five-card probability'}`}
            latex={pokerFormula(category, lang)}
            description={
              zh
                ? '從 52 張撲克牌直接抽 5 張的精確概率；A–2–3–4–5 為最小順子，皇家同花順與一般同花順分開計算。'
                : 'Exact probability for 5 cards from 52 (A–2–3–4–5 is the wheel straight; royal flushes are excluded from straight flush).'
            }
          />
        </div>
      </details>
    </div>
  );
}
