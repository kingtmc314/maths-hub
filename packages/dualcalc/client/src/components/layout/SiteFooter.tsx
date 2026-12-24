import { Link } from "wouter";
import { Logo } from "./Logo";

export function SiteFooter() {
  return (
    <footer className="mt-16 border-t border-line bg-paper-deep/60">
      <div className="container grid gap-8 py-10 md:grid-cols-[1.2fr_1fr_1fr]">
        <div>
          <Logo />
          <p className="mt-4 max-w-sm text-[13px] leading-6 text-ink-soft">
            為香港 DSE 考生而設的雙機計算實驗室。按鍵、運算、程式與 PDF 手冊，集中在一个工作台。
          </p>
        </div>
        <div>
          <p className="font-mono text-[10px] tracking-[0.2em] text-ink-soft">工具</p>
          <div className="mt-3 grid gap-2 text-[13px]">
            <Link href="/library" className="hover:text-casio">Prog 程式庫</Link>
            <Link href="/studio" className="hover:text-casio">程式工作室</Link>
            <Link href="/guide" className="hover:text-casio">按鍵與語法指南</Link>
            <Link href="/export" className="hover:text-casio">PDF 匯出</Link>
          </div>
        </div>
        <div>
          <p className="font-mono text-[10px] tracking-[0.2em] text-ink-soft">型號</p>
          <div className="mt-3 grid gap-2 text-[13px] text-ink-soft">
            <span>CASIO fx-50FH II · 680 B</span>
            <span>CASIO fx-3650P II · 390 B</span>
            <span>H.K.E.A.A. APPROVED（實機）</span>
          </div>
        </div>
      </div>
      <div className="border-t border-line/70">
        <div className="container flex flex-col gap-2 py-4 text-[11px] leading-5 text-ink-soft sm:flex-row sm:items-center sm:justify-between">
          <p>
            非官方模擬器，未獲 CASIO 或 HKEAA 認證。重要結果請以真機核對。
          </p>
          <p className="font-mono text-[10px] tracking-wider">DUALCALC · v1.0 · 2026</p>
        </div>
      </div>
    </footer>
  );
}
