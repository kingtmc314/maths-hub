import { cn } from "@/lib/utils";

export function Logo({ compact = false, className }: { compact?: boolean; className?: string }) {
  return (
    <div className={cn("flex items-center gap-2.5", className)}>
      <span className="relative grid size-9 place-items-center rounded-[10px] bg-ink text-paper shadow-sm">
        <svg viewBox="0 0 36 36" className="size-7" aria-hidden="true">
          <path d="M7 12h22" stroke="#e85d1f" strokeWidth="3.2" strokeLinecap="round" />
          <path d="M7 18h22" stroke="#f4f0e7" strokeWidth="1.6" strokeLinecap="round" opacity="0.75" />
          <path d="M7 24h22" stroke="#e85d1f" strokeWidth="3.2" strokeLinecap="round" />
          <path d="M18 7v22" stroke="#f4f0e7" strokeWidth="1.2" opacity="0.28" />
        </svg>
      </span>
      <span className="leading-none">
        <span className="block font-sans text-[17px] font-bold tracking-[0.14em] text-ink">
          DUAL<span className="text-casio">/</span>CALC
        </span>
        {!compact && (
          <span className="mt-1 block font-mono text-[9px] tracking-[0.24em] text-ink-soft">
            計算機工作室 · SUPER-FX PLUS
          </span>
        )}
      </span>
    </div>
  );
}
