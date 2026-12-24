import { useRef } from 'react';
import * as DialogPrimitive from '@radix-ui/react-dialog';
import { ArrowRight, Sparkles, Trophy, X } from 'lucide-react';
import { TIERS } from '../lib/lottery';
import type { DrawRecord } from '../lib/live-draw';
import { ballColor } from '../lib/mark-six-balls';
import {
  Dialog,
  DialogClose,
  DialogDescription,
  DialogOverlay,
  DialogPortal,
  DialogTitle,
} from './ui/dialog';
import './WinCelebration.css';

const tierNames = {
  zh: ['頭獎', '二獎', '三獎', '四獎', '五獎', '六獎', '七獎'],
  en: ['1st prize', '2nd prize', '3rd prize', '4th prize', '5th prize', '6th prize', '7th prize'],
};

/** Show the actual stored number without rounding it to cents or abbreviating it. */
function formatMoney(value: number | null, signed = false): string {
  if (value === null || !Number.isFinite(value)) return '—';

  // Number#toString uses the shortest decimal that round-trips to the snapshot.
  // Expand exponential notation so tiny or very large values remain readable.
  const [coefficient, exponentText] = Math.abs(value).toString().split('e');
  const [whole, fractional = ''] = coefficient.split('.');
  const digits = whole + fractional;
  const point = whole.length + Number(exponentText ?? 0);
  let integerPart: string;
  let fractionPart: string;
  if (point <= 0) {
    integerPart = '0';
    fractionPart = '0'.repeat(-point) + digits;
  } else if (point >= digits.length) {
    integerPart = digits + '0'.repeat(point - digits.length);
    fractionPart = '';
  } else {
    integerPart = digits.slice(0, point);
    fractionPart = digits.slice(point);
  }
  const grouped = integerPart.replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  const sign = value < 0 ? '−' : signed && value > 0 ? '+' : '';
  return `${sign}HK$${grouped}.${fractionPart.padEnd(2, '0')}`;
}

export default function WinCelebration({
  open,
  onOpenChange,
  lang,
  record,
  reducedMotion,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  lang: 'zh' | 'en';
  record: DrawRecord;
  reducedMotion: boolean;
}) {
  const previousFocus = useRef<HTMLElement | null>(null);
  const zh = lang === 'zh';
  const winningEntries = record.hits === null
    ? null
    : TIERS.reduce((total, tier) => total + record.hits![tier], 0);
  const balls = [...record.draw.main, record.draw.bonus];

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogPortal>
        <DialogOverlay className="wc-overlay" />
        <DialogPrimitive.Content
          className={`wc-dialog${reducedMotion ? ' wc-reduced' : ''}`}
          onOpenAutoFocus={() => {
            // The celebration opens after an asynchronous draw, so there may be
            // no DialogTrigger. Remember the user's previous focus explicitly.
            const active = document.activeElement;
            previousFocus.current = active instanceof HTMLElement ? active : null;
          }}
          onCloseAutoFocus={(event) => {
            const previous = previousFocus.current;
            // The focused skip button may disappear as the draw completes;
            // return to the enabled draw button rather than losing focus.
            const target = previous && previous !== document.body && previous.isConnected && !previous.matches(':disabled')
              ? previous : document.querySelector<HTMLButtonElement>('.ld-start:not(:disabled)');
            if (target) {
              event.preventDefault();
              target.focus();
            }
          }}
          onEscapeKeyDown={(event) => {
            if (event.isComposing) event.preventDefault();
          }}
        >
          <div className="wc-hero">
            <div className="wc-confetti" aria-hidden="true">
              {Array.from({ length: 16 }, (_, index) => <i key={index} />)}
              <span className="wc-star wc-star-one">✦</span>
              <span className="wc-star wc-star-two">✧</span>
              <span className="wc-star wc-star-three">✦</span>
              <span className="wc-star wc-star-four">✧</span>
            </div>
            <DialogClose asChild>
              <button className="wc-close" type="button" aria-label={zh ? '關閉慶祝畫面' : 'Close celebration'}>
                <X size={20} aria-hidden="true" />
              </button>
            </DialogClose>
            <div className="wc-hero-content">
              <span className="wc-emblem" aria-hidden="true"><Trophy size={25} strokeWidth={1.7} /></span>
              <div className="wc-kicker"><Sparkles size={13} aria-hidden="true" /> {zh ? '模擬攪珠結果' : 'SIMULATED DRAW RESULT'}</div>
              <DialogTitle className="wc-title">{zh ? '恭喜！模擬中獎' : 'A simulated win!'}</DialogTitle>
              <DialogDescription className="wc-description">
                {zh ? '按攪珠開始時的投注與派彩假設計算，並非真實或官方派彩。' : 'Based on the entry and prize assumptions at the start of the draw. This is not a real or official payout.'}
              </DialogDescription>
            </div>
          </div>

          <div className="wc-body">
            <div className="wc-count-card">
              <span>{zh ? '模擬中獎注數' : 'Simulated winning entries'}</span>
              <strong>{winningEntries === null ? '—' : winningEntries.toLocaleString('en-HK')}<small>{winningEntries === null ? '' : zh ? ' 注' : winningEntries === 1 ? ' entry' : ' entries'}</small></strong>
            </div>

            <section className="wc-section" aria-label={zh ? '本期模擬號碼' : 'Simulated draw numbers'}>
              <div className="wc-section-heading"><h3>{zh ? '本期模擬號碼' : 'Simulated draw numbers'}</h3><span>{zh ? '按攪出次序' : 'IN DRAW ORDER'}</span></div>
              <ol className="wc-balls">
                {balls.map((number, index) => {
                  const bonus = index === balls.length - 1;
                  const label = bonus ? (zh ? '特別號' : 'Bonus') : (zh ? `正選 ${index + 1}` : `Main ${index + 1}`);
                  return (
                    <li key={`${bonus ? 'bonus' : 'main'}-${index}`}>
                      <span className="wc-ball-label" aria-hidden="true">{bonus ? (zh ? '特別號' : 'BONUS') : String(index + 1).padStart(2, '0')}</span>
                      <span className={`wc-ball wc-ball-${ballColor(number)}${bonus ? ' wc-ball-bonus' : ''}`} aria-hidden="true"><span>{String(number).padStart(2, '0')}</span></span>
                      <span className="wc-sr-only">{label}: {number}</span>
                    </li>
                  );
                })}
              </ol>
            </section>

            <section className="wc-section" aria-label={zh ? '模擬各獎項中獎注數' : 'Simulated winning entries by prize'}>
              <div className="wc-section-heading"><h3>{zh ? '各獎項中獎注數' : 'Winning entries by prize'}</h3><span>{zh ? '模擬結果' : 'SIMULATED'}</span></div>
              <dl className="wc-tiers">
                {TIERS.map((tier, index) => {
                  const hits = record.hits?.[tier] ?? null;
                  return <div key={tier} className={hits !== null && hits > 0 ? 'wc-tier-hit' : undefined}>
                    <dt>{tierNames[lang][index]}</dt>
                    <dd>{hits === null ? '—' : hits.toLocaleString('en-HK')}</dd>
                  </div>;
                })}
              </dl>
            </section>

            <dl className="wc-money">
              <div><dt>{zh ? '模擬總派彩' : 'Simulated total payout'}</dt><dd>{formatMoney(record.payout)}</dd></div>
              <div><dt>{zh ? '模擬淨盈虧' : 'Simulated net result'}</dt><dd className={record.net !== null && record.net < 0 ? 'wc-negative' : ''}>{formatMoney(record.net, true)}</dd></div>
            </dl>
            <DialogClose asChild>
              <button className="wc-action" type="button">{zh ? '查看詳細結果' : 'View detailed results'}<ArrowRight size={16} aria-hidden="true" /></button>
            </DialogClose>
            <p className="wc-footnote">{zh ? '關閉後仍可查看原有詳細結果。' : 'The detailed results remain available after closing.'}</p>
          </div>
        </DialogPrimitive.Content>
      </DialogPortal>
    </Dialog>
  );
}
