import type { ReactNode } from "react";

export function PageHeader({
  kicker,
  title,
  description,
  aside,
}: {
  kicker: string;
  title: ReactNode;
  description?: ReactNode;
  aside?: ReactNode;
}) {
  return (
    <header className="border-b border-line/70">
      <div className="container flex flex-col gap-6 py-8 sm:py-10 lg:flex-row lg:items-end lg:justify-between">
        <div>
          <p className="font-mono text-[9.5px] tracking-[0.24em] text-ink-soft">{kicker}</p>
          <h1 className="mt-3 text-[32px] font-semibold leading-[1.08] tracking-[-0.03em] sm:text-[42px]">{title}</h1>
          {description && <p className="mt-3 max-w-2xl text-[13px] leading-7 text-ink-soft">{description}</p>}
        </div>
        {aside && <div className="shrink-0">{aside}</div>}
      </div>
    </header>
  );
}
