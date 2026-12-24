import { useState } from "react";
import { Link, useLocation } from "wouter";
import { FileDown, Menu, X } from "lucide-react";
import { Logo } from "./Logo";
import { useCalculator } from "@/contexts/CalculatorContext";
import { MODELS, type ModelId } from "@/engine/types";
import { cn } from "@/lib/utils";

const NAV = [
  { href: "/", label: "計算機", en: "WORKBENCH" },
  { href: "/library", label: "程式庫", en: "PROG LIBRARY" },
  { href: "/studio", label: "程式工作室", en: "STUDIO" },
  { href: "/guide", label: "說明書", en: "MANUAL" },
];

export function SiteHeader() {
  const [open, setOpen] = useState(false);
  const [location] = useLocation();
  const calc = useCalculator();

  const setModel = (model: ModelId) => {
    calc.setModel(model);
  };

  return (
    <header className="sticky top-0 z-40 border-b border-line/80 bg-paper/88 backdrop-blur-xl">
      <div className="container flex h-[68px] items-center justify-between gap-4">
        <Link href="/" aria-label="DualCalc 首頁">
          <Logo compact />
        </Link>

        <nav className="hidden items-center gap-1 lg:flex" aria-label="主要導覽">
          {NAV.map((item) => {
            const active = item.href === "/" ? location === "/" : location.startsWith(item.href);
            return (
              <Link
                key={item.href}
                href={item.href}
                className={cn(
                  "tab-underline rounded-md px-3 py-2 text-[13px] font-medium tracking-wide text-ink-soft transition-colors hover:text-ink",
                  active && "text-ink"
                )}
                data-active={active}
              >
                {item.label}
                <span className="ml-1.5 hidden font-mono text-[9px] tracking-[0.16em] text-ink-soft/60 xl:inline">
                  {item.en}
                </span>
              </Link>
            );
          })}
        </nav>

        <div className="flex items-center gap-2">
          <div className="hidden items-center rounded-lg border border-line bg-card p-0.5 shadow-sm sm:flex" role="group" aria-label="切換計算機型號">
            {(Object.keys(MODELS) as ModelId[]).map((id) => (
              <button
                key={id}
                type="button"
                onClick={() => setModel(id)}
                aria-pressed={calc.state.model === id}
                className={cn(
                  "rounded-[7px] px-2.5 py-1.5 font-mono text-[10.5px] font-medium tracking-wide transition-all",
                  calc.state.model === id
                    ? "bg-ink text-paper shadow-sm"
                    : "text-ink-soft hover:bg-paper-deep"
                )}
              >
                {MODELS[id].shortName}
              </button>
            ))}
          </div>
          <Link
            href="/export"
            className="hidden items-center gap-1.5 rounded-lg bg-casio px-3 py-2 text-[12px] font-semibold text-white shadow-sm transition-colors hover:bg-casio-deep sm:flex"
          >
            <FileDown className="size-3.5" />
            匯出 PDF
          </Link>
          <button
            type="button"
            onClick={() => setModel(calc.state.model === "fx-50FHII" ? "fx-3650PII" : "fx-50FHII")}
            className="flex items-center gap-1.5 rounded-lg border border-line bg-card px-2 py-1.5 font-mono text-[9.5px] text-ink sm:hidden"
            aria-label="切換計算機型號"
          >
            <span className={cn("size-1.5 rounded-full", calc.state.model === "fx-50FHII" ? "bg-casio" : "bg-ink")} />
            {calc.state.model === "fx-50FHII" ? "50FH" : "3650"}
          </button>
          <button
            type="button"
            className="grid size-9 place-items-center rounded-lg border border-line bg-card text-ink lg:hidden"
            onClick={() => setOpen((v) => !v)}
            aria-label={open ? "關閉選單" : "開啟選單"}
            aria-expanded={open}
          >
            {open ? <X className="size-4" /> : <Menu className="size-4" />}
          </button>
        </div>
      </div>

      {open && (
        <div className="border-t border-line bg-paper lg:hidden">
          <div className="container grid gap-1 py-3">
            {NAV.map((item) => (
              <Link
                key={item.href}
                href={item.href}
                onClick={() => setOpen(false)}
                className={cn(
                  "flex items-center justify-between rounded-lg px-3 py-2.5 text-sm",
                  location === item.href ? "bg-ink text-paper" : "text-ink hover:bg-paper-deep"
                )}
              >
                <span>{item.label}</span>
                <span className="font-mono text-[9px] tracking-[0.18em] opacity-60">{item.en}</span>
              </Link>
            ))}
            <div className="mt-2 flex items-center gap-2">
              {(Object.keys(MODELS) as ModelId[]).map((id) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => setModel(id)}
                  className={cn(
                    "flex-1 rounded-lg border px-2 py-2 font-mono text-[10px]",
                    calc.state.model === id ? "border-casio bg-casio/10 text-casio-deep" : "border-line text-ink-soft"
                  )}
                >
                  {MODELS[id].shortName}
                </button>
              ))}
              <Link
                href="/export"
                onClick={() => setOpen(false)}
                className="flex items-center gap-1 rounded-lg bg-casio px-3 py-2 text-[11px] font-semibold text-white"
              >
                <FileDown className="size-3.5" /> PDF
              </Link>
            </div>
          </div>
        </div>
      )}
    </header>
  );
}
