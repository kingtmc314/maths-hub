import { useEffect, useMemo, useRef, useState } from 'react';
import {
  BarChart3,
  Calculator,
  FlaskConical,
  Lightbulb,
  RotateCcw,
  Shuffle,
  Spade,
  Sparkles,
  Square,
  Users,
} from 'lucide-react';
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import {
  analyzeHoldemOuts,
  classifyPreFlopHand,
  compareRanks,
  createDeck,
  evaluateHand,
  evaluateHoldem,
  evaluateHoldemEquityBatch,
  EXACT_FIVE_CARD_COUNTS,
  EXACT_FIVE_CARD_PROBABILITIES,
  FIVE_CARD_TOTAL,
  HAND_CATEGORIES,
  simulateHands,
  SUITS,
  type Card,
  type HandCategory,
  type HoldemEquityResult,
  type Rank,
  type SimulationResult,
} from '../lib/poker';
import type { Language } from '../App';
import { PokerFormulaPanel } from './FormulaPanels';
import './Poker.css';

type Payouts = Record<HandCategory, string>;
type Deal = { playerOne: Card[]; playerTwo: Card[]; board: Card[] };
type RightTab = 'equity' | 'fivecard' | 'duel';
type PickerSlot = 'h0' | 'h1' | 'f0' | 'f1' | 'f2';

const labels: Record<Language, Record<HandCategory, string>> = {
  en: {
    highCard: 'High card',
    onePair: 'One pair',
    twoPair: 'Two pair',
    threeOfAKind: 'Three of a kind',
    straight: 'Straight',
    flush: 'Flush',
    fullHouse: 'Full house',
    fourOfAKind: 'Four of a kind',
    straightFlush: 'Straight flush',
    royalFlush: 'Royal flush',
  },
  zh: {
    highCard: '高牌',
    onePair: '一對',
    twoPair: '兩對',
    threeOfAKind: '三條',
    straight: '順子',
    flush: '同花',
    fullHouse: '葫蘆',
    fourOfAKind: '四條',
    straightFlush: '同花順',
    royalFlush: '皇家同花順',
  },
};

const PAYOUT_PRESETS: { id: string; zh: string; en: string; payouts: Payouts }[] = [
  {
    id: 'standard',
    zh: '標準派彩',
    en: 'Standard',
    payouts: {
      highCard: '0',
      onePair: '1',
      twoPair: '2',
      threeOfAKind: '3',
      straight: '4',
      flush: '6',
      fullHouse: '9',
      fourOfAKind: '25',
      straightFlush: '50',
      royalFlush: '250',
    },
  },
  {
    id: 'fair',
    zh: '近似公平 (~100%)',
    en: 'Near-Fair (~100%)',
    payouts: {
      highCard: '0',
      onePair: '1.5',
      twoPair: '3',
      threeOfAKind: '5',
      straight: '10',
      flush: '15',
      fullHouse: '25',
      fourOfAKind: '80',
      straightFlush: '200',
      royalFlush: '1000',
    },
  },
  {
    id: 'jackpot',
    zh: '高波動大獎',
    en: 'High Variance',
    payouts: {
      highCard: '0',
      onePair: '0',
      twoPair: '4',
      threeOfAKind: '8',
      straight: '20',
      flush: '35',
      fullHouse: '60',
      fourOfAKind: '200',
      straightFlush: '500',
      royalFlush: '5000',
    },
  },
];

const EQUITY_PRESETS: {
  id: string;
  zh: string;
  en: string;
  hole: [Card, Card];
  flop: Card[];
}[] = [
  {
    id: 'aa',
    zh: 'A♠ A♥ 火箭對',
    en: 'A♠ A♥ Rockets',
    hole: [
      { rank: 14, suit: 'spades' },
      { rank: 14, suit: 'hearts' },
    ],
    flop: [],
  },
  {
    id: 'aks',
    zh: 'A♠ K♠ 同花大牌',
    en: 'A♠ K♠ Big Slick',
    hole: [
      { rank: 14, suit: 'spades' },
      { rank: 13, suit: 'spades' },
    ],
    flop: [],
  },
  {
    id: 'flush-draw',
    zh: '翻牌同花聽牌 (9出路)',
    en: 'Flop Flush Draw (9 outs)',
    hole: [
      { rank: 14, suit: 'hearts' },
      { rank: 12, suit: 'hearts' },
    ],
    flop: [
      { rank: 9, suit: 'hearts' },
      { rank: 5, suit: 'hearts' },
      { rank: 2, suit: 'clubs' },
    ],
  },
  {
    id: 'oesd',
    zh: '兩頭順子聽牌 (8出路)',
    en: 'Open-Ended Straight',
    hole: [
      { rank: 11, suit: 'spades' },
      { rank: 10, suit: 'diamonds' },
    ],
    flop: [
      { rank: 9, suit: 'clubs' },
      { rank: 8, suit: 'hearts' },
      { rank: 2, suit: 'spades' },
    ],
  },
];

const categoriesDescending = [...HAND_CATEGORIES].reverse();
const suitSymbols = { clubs: '♣', diamonds: '♦', hearts: '♥', spades: '♠' } as const;
const RANKS: Rank[] = [14, 13, 12, 11, 10, 9, 8, 7, 6, 5, 4, 3, 2];
const rankName = (rank: number) =>
  ({ 11: 'J', 12: 'Q', 13: 'K', 14: 'A' } as Record<number, string>)[rank] ?? String(rank);
const cardKey = (card: Card) => `${card.rank}-${card.suit}`;
const isRed = (suit: Card['suit']) => suit === 'hearts' || suit === 'diamonds';

function drawCards(count: number): Card[] {
  const deck = createDeck();
  for (let i = 0; i < count; i++) {
    const j = i + Math.floor(Math.random() * (deck.length - i));
    [deck[i], deck[j]] = [deck[j], deck[i]];
  }
  return deck.slice(0, count);
}

function drawDeal(): Deal {
  const cards = drawCards(9);
  return { playerOne: cards.slice(0, 2), playerTwo: cards.slice(2, 4), board: cards.slice(4, 9) };
}

function numericInput(value: string, positive = false): number | null {
  if (!value.trim()) return null;
  const parsed = Number(value);
  return Number.isFinite(parsed) && parsed <= 1_000_000 && (positive ? parsed > 0 : parsed >= 0) ? parsed : null;
}

function numFmt(value: number, maxDecimals = 4): string {
  if (value !== 0 && Math.abs(value) < 0.0001) return value.toExponential(3);
  return value.toLocaleString('en-HK', { maximumFractionDigits: maxDecimals });
}

function pct6(value: number): string {
  return `${(value * 100).toFixed(4)}%`;
}

function CardRow({ cards, compact = false }: { cards: readonly Card[]; compact?: boolean }) {
  return (
    <div className={`pk-cards${compact ? ' pk-cards-compact' : ''}`}>
      {cards.map((card, index) => (
        <div
          className={`pk-playing-card${isRed(card.suit) ? ' red' : ''}`}
          key={`${cardKey(card)}-${index}`}
        >
          <span>{rankName(card.rank)}</span>
          <span className="suit">{suitSymbols[card.suit]}</span>
          <span className="pk-card-bottom">{rankName(card.rank)}</span>
        </div>
      ))}
    </div>
  );
}

export default function Poker({ lang }: { lang: Language }) {
  const zh = lang === 'zh';
  const tr = (z: string, e: string) => (zh ? z : e);
  const names = labels[lang];
  const deck = useMemo(() => createDeck(), []);

  // Left Pane: 5-card Draw & Reactive Payout Model
  const [hand, setHand] = useState<Card[]>(() => drawCards(5));
  const [stake, setStake] = useState('10');
  const [payouts, setPayouts] = useState<Payouts>({ ...PAYOUT_PRESETS[0].payouts });

  // Right Pane tab
  const [rightTab, setRightTab] = useState<RightTab>('equity');

  // Right Tab 1: Texas Hold'em Pre-Flop / Flop Equity Calculator
  const [eqHole, setEqHole] = useState<[Card, Card]>(EQUITY_PRESETS[2].hole);
  const [eqUseFlop, setEqUseFlop] = useState<boolean>(true);
  const [eqFlop, setEqFlop] = useState<[Card, Card, Card]>([
    EQUITY_PRESETS[2].flop[0],
    EQUITY_PRESETS[2].flop[1],
    EQUITY_PRESETS[2].flop[2],
  ]);
  const [activeSlot, setActiveSlot] = useState<PickerSlot | null>(null);
  const [eqResult, setEqResult] = useState<HoldemEquityResult | null>(null);
  const [eqRunning, setEqRunning] = useState(false);
  const [eqProgress, setEqProgress] = useState(0);
  const eqTargetTrials = 6000;
  const eqRunIdRef = useRef(0);

  // Right Tab 2: 5-Card Monte Carlo Simulator
  const [trialInput, setTrialInput] = useState('1000');
  const [simulation, setSimulation] = useState<SimulationResult>(() =>
    simulateHands({ handSize: 5, trials: 1000 }),
  );
  const [running, setRunning] = useState(false);
  const [progress, setProgress] = useState(0);
  const simCancelRef = useRef(false);

  // Right Tab 3: Head-to-Head Showdown
  const [deal, setDeal] = useState<Deal>(drawDeal);

  // Reactive Payout & EV calculations (immediately reacts to stake OR any multiplier edit!)
  const handRank = useMemo(() => evaluateHand(hand), [hand]);
  const stakeNumber = numericInput(stake, true);
  const multiplierNumbers = useMemo(
    () => HAND_CATEGORIES.map((category) => numericInput(payouts[category])),
    [payouts],
  );
  const validPayouts = stakeNumber !== null && multiplierNumbers.every((value) => value !== null);
  const returnRatio = useMemo(
    () =>
      validPayouts
        ? HAND_CATEGORIES.reduce(
            (sum, category, index) =>
              sum + EXACT_FIVE_CARD_PROBABILITIES[category] * (multiplierNumbers[index] as number),
            0,
          )
        : null,
    [validPayouts, multiplierNumbers],
  );
  const expectedGross = returnRatio !== null && stakeNumber !== null ? stakeNumber * returnRatio : null;
  const expectedNet = expectedGross !== null && stakeNumber !== null ? expectedGross - stakeNumber : null;

  // LIVE reactive payout for the currently displayed 5-card hand!
  const currentHandPayout = useMemo(() => {
    const mult = numericInput(payouts[handRank.category]);
    if (stakeNumber === null || mult === null) return null;
    const gross = stakeNumber * mult;
    return { stake: stakeNumber, mult, gross, net: gross - stakeNumber };
  }, [handRank.category, payouts, stakeNumber]);

  // Hold'em Equity active community cards & outs analysis
  const eqBoard = useMemo<Card[]>(() => (eqUseFlop ? [...eqFlop] : []), [eqUseFlop, eqFlop]);
  const eqKey = useMemo(
    () => [...eqHole, ...eqBoard].map(cardKey).join(','),
    [eqHole, eqBoard],
  );
  const eqUsedKeys = useMemo(() => new Set([...eqHole, ...eqBoard].map(cardKey)), [eqHole, eqBoard]);

  const preFlopInfo = useMemo(() => classifyPreFlopHand(eqHole), [eqHole]);
  const outsAnalysis = useMemo(
    () => (eqBoard.length === 3 ? analyzeHoldemOuts(eqHole, eqBoard) : null),
    [eqHole, eqBoard],
  );

  // Auto-run fast chunked Monte Carlo whenever equity cards change
  useEffect(() => {
    const runId = ++eqRunIdRef.current;
    let done = 0;
    let wins = 0;
    let ties = 0;
    let losses = 0;
    const catCounts = Object.fromEntries(HAND_CATEGORIES.map((c) => [c, 0])) as Record<HandCategory, number>;

    setEqRunning(true);
    setEqProgress(0);

    const step = () => {
      if (eqRunIdRef.current !== runId) return;
      const chunk = Math.min(1000, eqTargetTrials - done);
      const batch = evaluateHoldemEquityBatch(eqHole, eqBoard, chunk);
      wins += batch.wins;
      ties += batch.ties;
      losses += batch.losses;
      for (const c of HAND_CATEGORIES) catCounts[c] += batch.heroCategoryCounts[c];
      done += chunk;
      setEqProgress(done);
      setEqResult({
        trials: done,
        wins,
        ties,
        losses,
        winRate: wins / done,
        tieRate: ties / done,
        lossRate: losses / done,
        equity: (wins + 0.5 * ties) / done,
        heroCategoryCounts: { ...catCounts },
      });

      if (done < eqTargetTrials) {
        requestAnimationFrame(() => setTimeout(step, 0));
      } else {
        setEqRunning(false);
      }
    };

    const timer = window.setTimeout(step, 15);
    return () => {
      window.clearTimeout(timer);
      eqRunIdRef.current++;
    };
  }, [eqKey]);

  useEffect(() => {
    return () => {
      simCancelRef.current = true;
      eqRunIdRef.current++;
    };
  }, []);

  function pickCardForActiveSlot(card: Card) {
    if (!activeSlot) return;
    const key = cardKey(card);
    if (eqUsedKeys.has(key)) return;
    if (activeSlot === 'h0') setEqHole([card, eqHole[1]]);
    else if (activeSlot === 'h1') setEqHole([eqHole[0], card]);
    else if (activeSlot === 'f0') setEqFlop([card, eqFlop[1], eqFlop[2]]);
    else if (activeSlot === 'f1') setEqFlop([eqFlop[0], card, eqFlop[2]]);
    else if (activeSlot === 'f2') setEqFlop([eqFlop[0], eqFlop[1], card]);

    // Advance slot cleanly
    const order: PickerSlot[] = eqUseFlop ? ['h0', 'h1', 'f0', 'f1', 'f2'] : ['h0', 'h1'];
    const nextIdx = order.indexOf(activeSlot) + 1;
    setActiveSlot(nextIdx < order.length ? order[nextIdx] : null);
  }

  function applyEquityPreset(preset: (typeof EQUITY_PRESETS)[number]) {
    setEqHole([preset.hole[0], preset.hole[1]]);
    if (preset.flop.length === 3) {
      setEqUseFlop(true);
      setEqFlop([preset.flop[0], preset.flop[1], preset.flop[2]]);
    } else {
      setEqUseFlop(false);
    }
    setActiveSlot(null);
  }

  function randomEquityHand() {
    const cards = drawCards(5);
    setEqHole([cards[0], cards[1]]);
    setEqFlop([cards[2], cards[3], cards[4]]);
    setActiveSlot(null);
  }

  // 5-Card chunked simulation
  const trialCount = Number(trialInput);
  const validTrials =
    trialInput.trim() !== '' && Number.isInteger(trialCount) && trialCount >= 1 && trialCount <= 100_000;

  function runFiveCardSim() {
    if (!validTrials || running) return;
    simCancelRef.current = false;
    const target = trialCount;
    const counts = Object.fromEntries(HAND_CATEGORIES.map((c) => [c, 0])) as Record<HandCategory, number>;
    let done = 0;
    setRunning(true);
    setProgress(0);

    const step = () => {
      if (simCancelRef.current) {
        setRunning(false);
        return;
      }
      const chunk = Math.min(4000, target - done);
      const res = simulateHands({ handSize: 5, trials: chunk });
      for (const c of HAND_CATEGORIES) counts[c] += res.frequencies[c].count;
      done += chunk;
      setProgress(done);
      if (done < target) {
        requestAnimationFrame(() => setTimeout(step, 0));
      } else {
        const frequencies = Object.fromEntries(
          HAND_CATEGORIES.map((c) => [c, { count: counts[c], probability: counts[c] / target }]),
        ) as SimulationResult['frequencies'];
        setSimulation({ handSize: 5, trials: target, frequencies });
        setRunning(false);
      }
    };
    requestAnimationFrame(() => setTimeout(step, 0));
  }

  const chartData = categoriesDescending.map((category) => ({
    category: names[category],
    observed: simulation.frequencies[category].probability * 100,
    theoretical: EXACT_FIVE_CARD_PROBABILITIES[category] * 100,
  }));

  // Head-to-head showdown evaluation
  const first = evaluateHoldem(deal.playerOne, deal.board);
  const second = evaluateHoldem(deal.playerTwo, deal.board);
  const comparison = compareRanks(first, second);
  const usedDuelCards = new Set([...deal.playerOne, ...deal.playerTwo, ...deal.board].map(cardKey));

  function replaceDuelCard(group: keyof Deal, index: number, value: string) {
    const nextCard = deck.find((card) => cardKey(card) === value);
    if (!nextCard) return;
    setDeal((current) => {
      const oldKey = cardKey(current[group][index]);
      const all = [...current.playerOne, ...current.playerTwo, ...current.board];
      if (cardKey(nextCard) !== oldKey && all.some((c) => cardKey(c) === cardKey(nextCard))) return current;
      return { ...current, [group]: current[group].map((c, i) => (i === index ? nextCard : c)) };
    });
  }

  return (
    <div className="studio-split pk-root">
      {/* LEFT PANE: 5-Card Draw + Immediately Reactive Payout / EV Calculator */}
      <div className="studio-left">
        <div className="stack-sm">
          {/* 01 / 5-Card Draw Stage */}
          <section className="card studio-card">
            <div className="row between" style={{ marginBottom: 8 }}>
              <div>
                <div className="tiny-label">01 / {tr('五張牌抽牌', '5-CARD DRAW')}</div>
                <strong style={{ fontSize: 13.5, color: '#1b3b30' }}>
                  {tr('隨機抽取五張牌', 'Deal Five Cards')}
                </strong>
              </div>
              <button
                type="button"
                className="primary-btn studio-btn-sm"
                onClick={() => setHand(drawCards(5))}
              >
                <Shuffle size={13} /> {tr('重新抽牌', 'Deal')}
              </button>
            </div>

            <div className="pk-draw-stage">
              <div className="pk-stage-top">
                <span className="pk-label">{tr('你的手牌', 'YOUR HAND')}</span>
                <span style={{ fontSize: 11, color: '#6e8c7e', fontWeight: 700 }}>
                  {tr('理論概率', 'Exact')}: {pct6(EXACT_FIVE_CARD_PROBABILITIES[handRank.category])}
                </span>
              </div>
              <CardRow cards={hand} />
              <div className="pk-draw-result" aria-live="polite">
                <div>
                  <span className="pk-label">{tr('牌型結果', 'HAND CATEGORY')}</span>
                  <div>
                    <strong>{names[handRank.category]}</strong>
                  </div>
                </div>
                <span className="rank-pill">
                  1 / {Math.round(1 / EXACT_FIVE_CARD_PROBABILITIES[handRank.category]).toLocaleString()}
                </span>
              </div>
            </div>

            {currentHandPayout && (
              <div className="pk-hand-outcome" aria-live="polite">
                <div>
                  <span>{tr('本手投注', 'Stake')}</span>
                  <strong>{numFmt(currentHandPayout.stake, 2)}</strong>
                </div>
                <div>
                  <span>
                    {tr('即時派彩', 'Live Payout')} ({currentHandPayout.mult}×)
                  </span>
                  <strong>{numFmt(currentHandPayout.gross, 2)}</strong>
                </div>
                <div>
                  <span>{tr('本手淨盈虧', 'Live Net')}</span>
                  <strong className={currentHandPayout.net < 0 ? 'pk-negative' : ''}>
                    {currentHandPayout.net >= 0 ? '+' : ''}
                    {numFmt(currentHandPayout.net, 2)}
                  </strong>
                </div>
              </div>
            )}
          </section>

          {/* 02 / Immediately Reactive Payout & EV Model */}
          <section className="card studio-card">
            <div className="row between" style={{ marginBottom: 6 }}>
              <div>
                <div className="tiny-label">02 / {tr('即時派彩與期望值', 'REACTIVE PAYOUT & EV')}</div>
                <strong style={{ fontSize: 13.5, color: '#1b3b30' }}>
                  {tr('調整投注與倍數（即時重算）', 'Adjust Stake & Multipliers')}
                </strong>
              </div>
              <Calculator size={16} color="#157a5f" />
            </div>

            <div className="ev-preset-bar" style={{ marginTop: 4 }}>
              {PAYOUT_PRESETS.map((p) => (
                <button
                  key={p.id}
                  type="button"
                  className="ev-preset-chip"
                  onClick={() => setPayouts({ ...p.payouts })}
                >
                  {zh ? p.zh : p.en}
                </button>
              ))}
            </div>

            <div className="row between" style={{ marginTop: 10, gap: 10 }}>
              <label htmlFor="pk-stake" style={{ fontSize: 11.5, fontWeight: 700, color: '#37584a' }}>
                {tr('每手投注額（單位）', 'Bet size (units)')}
              </label>
              <input
                id="pk-stake"
                type="number"
                min="0"
                max="1000000"
                step="any"
                value={stake}
                style={{
                  width: 96,
                  height: 30,
                  border: '1px solid #d5e5dc',
                  borderRadius: 7,
                  padding: '2px 8px',
                  textAlign: 'right',
                  fontSize: 12,
                  fontWeight: 700,
                  color: '#157a5f',
                }}
                onChange={(e) => setStake(e.currentTarget.value)}
              />
            </div>

            <div className="pk-payout-list">
              {categoriesDescending.map((category) => (
                <div
                  className={`pk-payout-row ${handRank.category === category ? 'pk-row-hit' : ''}`}
                  key={category}
                >
                  <label htmlFor={`pk-payout-${category}`}>{names[category]}</label>
                  <div className="pk-payout-input">
                    <input
                      id={`pk-payout-${category}`}
                      type="number"
                      min="0"
                      max="1000000"
                      step="any"
                      value={payouts[category]}
                      onChange={(e) => {
                        const value = e.currentTarget.value;
                        setPayouts((cur) => ({ ...cur, [category]: value }));
                      }}
                    />
                    <span>×</span>
                  </div>
                </div>
              ))}
            </div>

            {!validPayouts && (
              <p className="notice" style={{ color: '#cf5a4c', marginTop: 6 }} role="alert">
                {tr('請輸入大於 0 的投注額及非負倍數（≤ 1,000,000）。', 'Enter stake > 0 and non-negative multipliers (≤ 1,000,000).')}
              </p>
            )}

            <div className="pk-metrics" aria-live="polite">
              <div>
                <span>{tr('預期總派彩', 'Exp. Gross')}</span>
                <strong>{expectedGross === null ? '—' : numFmt(expectedGross, 3)}</strong>
              </div>
              <div>
                <span>{tr('淨期望值 EV', 'Net EV')}</span>
                <strong className={expectedNet !== null && expectedNet < 0 ? 'pk-negative' : ''}>
                  {expectedNet === null ? '—' : `${expectedNet >= 0 ? '+' : ''}${numFmt(expectedNet, 3)}`}
                </strong>
              </div>
              <div>
                <span>{tr('理論返還率 RTP', 'RTP')}</span>
                <strong>{returnRatio === null ? '—' : `${numFmt(returnRatio * 100, 2)}%`}</strong>
              </div>
            </div>
          </section>
        </div>
      </div>

      {/* RIGHT PANE: Sub-tabbed Hold'em Equity | 5-Card Sim & Odds | Head-to-Head */}
      <div className="studio-right">
        <div className="card studio-card">
          <div className="row between" style={{ flexWrap: 'wrap', gap: 8, marginBottom: 10 }}>
            <div className="segmented studio-subtabs" role="tablist">
              <button
                type="button"
                role="tab"
                aria-selected={rightTab === 'equity'}
                className={rightTab === 'equity' ? 'active' : ''}
                onClick={() => setRightTab('equity')}
              >
                <Sparkles size={13} /> {tr('德州撲克勝率與出路', 'Hold’em Equity')}
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={rightTab === 'fivecard'}
                className={rightTab === 'fivecard' ? 'active' : ''}
                onClick={() => setRightTab('fivecard')}
              >
                <BarChart3 size={13} /> {tr('五張牌模擬與公式', '5-Card Sim & KaTeX')}
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={rightTab === 'duel'}
                className={rightTab === 'duel' ? 'active' : ''}
                onClick={() => setRightTab('duel')}
              >
                <Users size={13} /> {tr('雙人攤牌對決', 'Head-to-Head')}
              </button>
            </div>
          </div>

          {/* SUB-TAB 1: Texas Hold'em Pre-Flop / Flop Equity Calculator */}
          {rightTab === 'equity' && (
            <div className="stack-sm">
              <div className="row between" style={{ flexWrap: 'wrap', gap: 8 }}>
                <div className="ev-preset-bar" style={{ marginTop: 0 }}>
                  {EQUITY_PRESETS.map((preset) => (
                    <button
                      key={preset.id}
                      type="button"
                      className="ev-preset-chip"
                      onClick={() => applyEquityPreset(preset)}
                    >
                      {zh ? preset.zh : preset.en}
                    </button>
                  ))}
                </div>
                <button type="button" className="outline-btn studio-btn-sm" onClick={randomEquityHand}>
                  <Shuffle size={12} /> {tr('隨機牌局', 'Random')}
                </button>
              </div>

              {/* Hole & Flop Card Slots */}
              <div className="pk-slot-group">
                <div className="pk-slot-col">
                  <span className="pk-label">{tr('你的底牌 (2 張)', 'HERO HOLE CARDS (2)')}</span>
                  <div className="pk-slot-cards">
                    {(['h0', 'h1'] as const).map((slot, i) => {
                      const c = eqHole[i];
                      return (
                        <button
                          key={slot}
                          type="button"
                          className={`pk-slot-btn filled ${isRed(c.suit) ? 'red' : ''} ${activeSlot === slot ? 'active' : ''}`}
                          onClick={() => setActiveSlot(activeSlot === slot ? null : slot)}
                        >
                          <span>{rankName(c.rank)}</span>
                          <span className="suit">{suitSymbols[c.suit]}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="pk-slot-col">
                  <div className="row" style={{ gap: 8 }}>
                    <span className="pk-label">{tr('翻牌公共牌 (選填 3 張)', 'FLOP COMMUNITY CARDS (OPTIONAL 3)')}</span>
                    <button
                      type="button"
                      className={eqUseFlop ? 'soft-btn studio-btn-xs' : 'outline-btn studio-btn-xs'}
                      onClick={() => {
                        setEqUseFlop((v) => !v);
                        setActiveSlot(null);
                      }}
                    >
                      {eqUseFlop ? tr('切換至翻牌前', 'Switch Pre-Flop') : tr('+ 加入 3 張翻牌', '+ Add 3 Flop Cards')}
                    </button>
                  </div>
                  {eqUseFlop ? (
                    <div className="pk-slot-cards">
                      {(['f0', 'f1', 'f2'] as const).map((slot, i) => {
                        const c = eqFlop[i];
                        return (
                          <button
                            key={slot}
                            type="button"
                            className={`pk-slot-btn filled ${isRed(c.suit) ? 'red' : ''} ${activeSlot === slot ? 'active' : ''}`}
                            onClick={() => setActiveSlot(activeSlot === slot ? null : slot)}
                          >
                            <span>{rankName(c.rank)}</span>
                            <span className="suit">{suitSymbols[c.suit]}</span>
                          </button>
                        );
                      })}
                    </div>
                  ) : (
                    <div style={{ fontSize: 11.5, color: '#5c7c6d', padding: '16px 0' }}>
                      {tr(
                        `翻牌前模式（對決隨機單一對手）· 起手牌：${preFlopInfo.code} (${preFlopInfo.nameZh})`,
                        `Pre-Flop mode (vs 1 random opponent) · Hand: ${preFlopInfo.code} (${preFlopInfo.nameEn})`,
                      )}
                    </div>
                  )}
                </div>

                <div style={{ marginLeft: 'auto', fontSize: 10.5, color: '#6b8779' }}>
                  {activeSlot
                    ? tr('請在下方 52 張牌陣點選新牌', 'Pick a card from the 52-card matrix below')
                    : tr('點擊任何手牌或公共牌可更換', 'Click any card above to replace it')}
                </div>
              </div>

              {/* 52-Card Interactive Picker Matrix (visible when a slot is selected) */}
              {activeSlot && (
                <div className="pk-deck-picker">
                  {SUITS.map((suit) => (
                    <div className="pk-deck-suit-row" key={suit}>
                      <span className={`pk-suit-glyph ${isRed(suit) ? 'red' : ''}`}>{suitSymbols[suit]}</span>
                      {RANKS.map((rank) => {
                        const card: Card = { rank, suit };
                        const k = cardKey(card);
                        const used = eqUsedKeys.has(k);
                        return (
                          <button
                            key={k}
                            type="button"
                            disabled={used}
                            className={`pk-deck-card-btn ${isRed(suit) ? 'red' : ''} ${used ? 'selected' : ''}`}
                            onClick={() => pickCardForActiveSlot(card)}
                          >
                            {rankName(rank)}
                          </button>
                        );
                      })}
                    </div>
                  ))}
                </div>
              )}

              {/* Win / Tie / Loss KPI Strip & Stacked Bar */}
              <div className="ev-kpi-grid">
                <div className="ev-kpi ev-kpi-emerald">
                  <div className="ev-kpi-label">{tr('勝率 Win %', 'Win %')}</div>
                  <div className="ev-kpi-value">
                    {eqResult ? `${(eqResult.winRate * 100).toFixed(1)}%` : '—'}
                  </div>
                  <div className="ev-kpi-sub">{tr('對隨機對手', 'vs Random Hand')}</div>
                </div>
                <div className="ev-kpi ev-kpi-amber">
                  <div className="ev-kpi-label">{tr('平手 Tie %', 'Tie %')}</div>
                  <div className="ev-kpi-value">
                    {eqResult ? `${(eqResult.tieRate * 100).toFixed(1)}%` : '—'}
                  </div>
                  <div className="ev-kpi-sub">{tr('平分底池', 'Split pot')}</div>
                </div>
                <div className="ev-kpi">
                  <div className="ev-kpi-label">{tr('敗率 Loss %', 'Loss %')}</div>
                  <div className="ev-kpi-value" style={{ color: '#c44d3e' }}>
                    {eqResult ? `${(eqResult.lossRate * 100).toFixed(1)}%` : '—'}
                  </div>
                  <div className="ev-kpi-sub">{tr('對手較強', 'Opponent wins')}</div>
                </div>
                <div className="ev-kpi ev-kpi-violet">
                  <div className="ev-kpi-label">{tr('總權益 Equity', 'Total Equity')}</div>
                  <div className="ev-kpi-value">
                    {eqResult ? `${(eqResult.equity * 100).toFixed(1)}%` : '—'}
                  </div>
                  <div className="ev-kpi-sub">
                    {eqRunning
                      ? `${eqProgress.toLocaleString()} / ${eqTargetTrials.toLocaleString()}`
                      : `${eqResult?.trials.toLocaleString() ?? 0} ${tr('次模擬', 'trials')}`}
                  </div>
                </div>
              </div>

              {eqResult && (
                <div>
                  <div className="pk-eq-bar" role="img" aria-label={tr('勝平負比例條', 'Win Tie Loss bar')}>
                    <div className="pk-eq-win" style={{ width: `${eqResult.winRate * 100}%` }} />
                    <div className="pk-eq-tie" style={{ width: `${eqResult.tieRate * 100}%` }} />
                    <div className="pk-eq-loss" style={{ width: `${eqResult.lossRate * 100}%` }} />
                  </div>
                </div>
              )}

              {/* Outs & Rule of 4/2 OR Pre-Flop Intuition Box */}
              {outsAnalysis ? (
                <div className="ev-intuition-box">
                  <strong>
                    <Lightbulb size={14} />{' '}
                    {tr(
                      `翻牌出路分析（Outs）與 4-2 法則 — 目前牌型：${names[outsAnalysis.currentCategory]}`,
                      `Flop Outs & Rule of 4 — Current Hand: ${names[outsAnalysis.currentCategory]}`,
                    )}
                  </strong>
                  <div>
                    {tr(
                      `牌堆尚餘 ${outsAnalysis.remainingDeckCount} 張未知牌，其中共有 ${outsAnalysis.totalOuts} 張「出路牌（Outs）」可令你的牌型嚴格升級。下一張（轉牌）擊中概率 = ${outsAnalysis.totalOuts}/${outsAnalysis.remainingDeckCount} ≈ ${(outsAnalysis.nextCardHitProb * 100).toFixed(1)}%；在轉牌或河牌至少擊中一次的精確概率 ≈ ${(outsAnalysis.byRiverHitProb * 100).toFixed(1)}%（對比撲克心算 4-2 法則：${outsAnalysis.totalOuts} × 4% ≈ ${(outsAnalysis.ruleOf42Estimate * 100).toFixed(0)}%）。`,
                      `${outsAnalysis.remainingDeckCount} unseen cards remain, with ${outsAnalysis.totalOuts} improving outs that strictly upgrade your hand category. Next card (Turn): ${outsAnalysis.totalOuts}/${outsAnalysis.remainingDeckCount} ≈ ${(outsAnalysis.nextCardHitProb * 100).toFixed(1)}%; by River (2 cards to come): exact ≈ ${(outsAnalysis.byRiverHitProb * 100).toFixed(1)}% vs Rule of 4 estimate (${outsAnalysis.totalOuts} × 4% ≈ ${(outsAnalysis.ruleOf42Estimate * 100).toFixed(0)}%).`,
                    )}
                  </div>
                  {outsAnalysis.outsByCategory.length > 0 && (
                    <div className="pk-outs-grid">
                      {outsAnalysis.outsByCategory.map((grp) => (
                        <span className="pk-out-pill" key={grp.category}>
                          <span>{names[grp.category]}</span>
                          <strong>+{grp.count} {tr('張', 'outs')}</strong>
                        </span>
                      ))}
                    </div>
                  )}
                </div>
              ) : (
                <div className="ev-intuition-box">
                  <strong>
                    <Lightbulb size={14} />{' '}
                    {tr(`起手牌分析：${preFlopInfo.code} · ${preFlopInfo.nameZh}`, `Pre-Flop Intuition: ${preFlopInfo.code} · ${preFlopInfo.nameEn}`)}
                  </strong>
                  <span>{zh ? preFlopInfo.tipZh : preFlopInfo.tipEn}</span>
                </div>
              )}

              {/* Hero Final 7-Card Hand Distribution */}
              {eqResult && (
                <div className="studio-subcard">
                  <div className="tiny-label">
                    {tr('河牌攤牌時你的最終牌型概率分布（7選5）', 'HERO FINAL 7-CARD HAND DISTRIBUTION BY RIVER')}
                  </div>
                  <div className="pk-dist-mini">
                    {categoriesDescending.map((cat) => {
                      const pct = (eqResult.heroCategoryCounts[cat] / eqResult.trials) * 100;
                      return (
                        <div className="pk-dist-row" key={cat}>
                          <span>{names[cat]}</span>
                          <div className="pk-dist-track">
                            <div className="pk-dist-fill" style={{ width: `${Math.min(100, pct)}%` }} />
                          </div>
                          <span style={{ textAlign: 'right', fontWeight: 700 }}>{pct.toFixed(1)}%</span>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
          )}

          {/* SUB-TAB 2: 5-Card Monte Carlo Simulator + Exact Table + HKDSE KaTeX Formulas */}
          {rightTab === 'fivecard' && (
            <div className="stack-sm">
              <div className="chart-actions">
                {[100, 1000, 10000, 100000].map((count) => (
                  <button
                    key={count}
                    type="button"
                    className={`outline-btn studio-btn-sm ${trialInput === String(count) ? 'active' : ''}`}
                    disabled={running}
                    onClick={() => setTrialInput(String(count))}
                  >
                    {count.toLocaleString()}
                  </button>
                ))}
                <input
                  className="count-input"
                  type="number"
                  min="1"
                  max="100000"
                  step="1"
                  value={trialInput}
                  disabled={running}
                  onChange={(e) => setTrialInput(e.currentTarget.value)}
                  aria-label={tr('自訂模擬手數', 'Custom hands count')}
                />
                {running ? (
                  <button
                    type="button"
                    className="outline-btn studio-btn-sm"
                    onClick={() => {
                      simCancelRef.current = true;
                    }}
                  >
                    <Square size={12} /> {tr('取消', 'Cancel')}
                  </button>
                ) : (
                  <button
                    type="button"
                    className="primary-btn studio-btn-sm"
                    disabled={!validTrials}
                    onClick={runFiveCardSim}
                  >
                    <FlaskConical size={13} /> {tr('模擬五張牌', 'Simulate')}
                  </button>
                )}
              </div>

              {running && (
                <div style={{ fontSize: 11, color: '#157a5f', fontWeight: 700 }}>
                  {progress.toLocaleString()} / {trialCount.toLocaleString()} {tr('手已完成…', 'hands simulated…')}
                </div>
              )}

              <div className="row between" style={{ flexWrap: 'wrap', gap: 8 }}>
                <div className="legend">
                  <span className="legend-item">
                    <span className="legend-dot" /> {tr('模擬頻率', 'Simulated')}
                  </span>
                  <span className="legend-item">
                    <span className="legend-dot orange" /> {tr('精確理論概率', 'Theoretical')}
                  </span>
                </div>
                <span style={{ fontSize: 11, color: '#789083' }}>
                  {simulation.trials.toLocaleString()} {tr('手五張牌樣本', 'hands sampled')}
                </span>
              </div>

              <div className="pk-chart">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart
                    data={chartData}
                    layout="vertical"
                    margin={{ top: 2, right: 14, bottom: 0, left: 4 }}
                    barCategoryGap="22%"
                  >
                    <CartesianGrid stroke="#edf2ee" strokeDasharray="3 4" horizontal={false} />
                    <XAxis
                      type="number"
                      tick={{ fill: '#7f958a', fontSize: 10 }}
                      tickLine={false}
                      axisLine={false}
                      tickFormatter={(v: number) => `${v}%`}
                    />
                    <YAxis
                      type="category"
                      dataKey="category"
                      width={zh ? 78 : 108}
                      tick={{ fill: '#4e6c5e', fontSize: 10.5 }}
                      tickLine={false}
                      axisLine={false}
                    />
                    <Tooltip
                      cursor={{ fill: '#f4f9f6' }}
                      formatter={(v) => `${Number(v).toFixed(5)}%`}
                      contentStyle={{ border: '1px solid #e4ebe5', borderRadius: 8, fontSize: 11 }}
                    />
                    <Bar dataKey="observed" name={tr('模擬', 'Simulated')} fill="#16866b" radius={[0, 3, 3, 0]} maxBarSize={8} isAnimationActive={false} />
                    <Bar dataKey="theoretical" name={tr('理論', 'Theoretical')} fill="#e5a967" radius={[0, 3, 3, 0]} maxBarSize={8} isAnimationActive={false} />
                  </BarChart>
                </ResponsiveContainer>
              </div>

              <details>
                <summary style={{ color: '#157a5f', fontSize: 11.5, fontWeight: 700, cursor: 'pointer' }}>
                  {tr('展開 2,598,960 種五張牌精確組合與模擬對照表', 'Expand complete 2,598,960 exact probability table')}
                </summary>
                <div className="table-scroll" style={{ marginTop: 6 }}>
                  <table className="results-table">
                    <thead>
                      <tr>
                        <th>{tr('牌型', 'Category')}</th>
                        <th>{tr('組合數', 'Combinations')}</th>
                        <th>{tr('精確概率', 'Exact Prob')}</th>
                        <th>{tr('模擬次數', 'Sim Count')}</th>
                        <th>{tr('模擬頻率', 'Sim Freq')}</th>
                      </tr>
                    </thead>
                    <tbody>
                      {categoriesDescending.map((category) => (
                        <tr key={category}>
                          <td>{names[category]}</td>
                          <td>{EXACT_FIVE_CARD_COUNTS[category].toLocaleString()}</td>
                          <td>{pct6(EXACT_FIVE_CARD_PROBABILITIES[category])}</td>
                          <td>{simulation.frequencies[category].count.toLocaleString()}</td>
                          <td>{pct6(simulation.frequencies[category].probability)}</td>
                        </tr>
                      ))}
                      <tr style={{ fontWeight: 800 }}>
                        <td>{tr('合計', 'Total')}</td>
                        <td>{FIVE_CARD_TOTAL.toLocaleString()}</td>
                        <td>100%</td>
                        <td>{simulation.trials.toLocaleString()}</td>
                        <td>100%</td>
                      </tr>
                    </tbody>
                  </table>
                </div>
              </details>

              <PokerFormulaPanel lang={lang} names={names} />
            </div>
          )}

          {/* SUB-TAB 3: 2-Player Texas Hold'em Showdown */}
          {rightTab === 'duel' && (
            <div className="stack-sm">
              <div className="row between" style={{ gap: 8 }}>
                <div>
                  <strong style={{ fontSize: 13.5, color: '#1c3c31' }}>
                    {tr('德州撲克雙人攤牌對決（7 選最佳 5 張）', 'Texas Hold’em Head-to-Head Showdown')}
                  </strong>
                  <p className="section-sub" style={{ marginTop: 2 }}>
                    {tr('比較牌型、點數與踢腳牌（花色不分大小）。', 'Compare category, ranks & kickers (suits never break ties).')}
                  </p>
                </div>
                <button type="button" className="primary-btn studio-btn-sm" onClick={() => setDeal(drawDeal())}>
                  <Shuffle size={13} /> {tr('重新發牌', 'Deal Again')}
                </button>
              </div>

              <details className="pk-manual">
                <summary>{tr('自行指定雙方底牌與五張公共牌', 'Customize hole & community cards')}</summary>
                <div className="pk-manual-groups">
                  {(
                    [
                      { group: 'playerOne', label: tr('玩家 1', 'Player 1') },
                      { group: 'playerTwo', label: tr('玩家 2', 'Player 2') },
                      { group: 'board', label: tr('公共牌', 'Board') },
                    ] as const
                  ).map(({ group, label }) => (
                    <div key={group}>
                      <strong style={{ fontSize: 10.5, color: '#4d6d5d' }}>{label}</strong>
                      <div className="pk-manual-selects">
                        {deal[group].map((selected, index) => (
                          <select
                            key={index}
                            value={cardKey(selected)}
                            aria-label={`${label} #${index + 1}`}
                            onChange={(e) => replaceDuelCard(group, index, e.currentTarget.value)}
                          >
                            {deck.map((card) => (
                              <option
                                key={cardKey(card)}
                                value={cardKey(card)}
                                disabled={usedDuelCards.has(cardKey(card)) && cardKey(card) !== cardKey(selected)}
                              >
                                {suitSymbols[card.suit]} {rankName(card.rank)}
                              </option>
                            ))}
                          </select>
                        ))}
                      </div>
                    </div>
                  ))}
                </div>
              </details>

              <div className="pk-board">
                <div>
                  <span className="pk-label">{tr('五張公共牌', 'COMMUNITY BOARD')}</span>
                  <div style={{ fontSize: 11, color: '#6b8779', marginTop: 2 }}>
                    <Spade size={12} style={{ display: 'inline', verticalAlign: '-2px' }} />{' '}
                    {tr('雙方共用以下 5 張牌', 'Shared by both players')}
                  </div>
                </div>
                <CardRow cards={deal.board} compact />
              </div>

              <div className="pk-duel">
                {[
                  { name: tr('玩家 1', 'Player 1'), cards: deal.playerOne, result: first, winning: comparison > 0 },
                  { name: tr('玩家 2', 'Player 2'), cards: deal.playerTwo, result: second, winning: comparison < 0 },
                ].map((player) => (
                  <div className={`pk-player ${player.winning ? 'pk-player-winning' : ''}`} key={player.name}>
                    <div className="pk-player-header">
                      <h3>
                        <Users size={14} /> {player.name}
                      </h3>
                      <span className="rank-pill">{names[player.result.category]}</span>
                    </div>
                    <span className="pk-label">{tr('底牌', 'HOLE CARDS')}</span>
                    <CardRow cards={player.cards} compact />
                    <span className="pk-label">{tr('最佳五張組合', 'BEST FIVE')}</span>
                    <CardRow cards={player.result.bestFive} compact />
                    <div style={{ fontSize: 10.5, color: '#6b8779' }}>
                      {tr('比較點數', 'Tie-break')}:{' '}
                      <strong style={{ color: '#274c3d' }}>
                        {player.result.tiebreak.map(rankName).join(' · ')}
                      </strong>
                    </div>
                  </div>
                ))}
              </div>

              <div className="winner-banner" style={{ marginTop: 2 }} aria-live="polite">
                ✦{' '}
                {comparison > 0
                  ? tr('玩家 1 獲勝！', 'Player 1 wins!')
                  : comparison < 0
                    ? tr('玩家 2 獲勝！', 'Player 2 wins!')
                    : tr('雙方平手（平分底池）！', 'It’s a tie (split pot)!')}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
