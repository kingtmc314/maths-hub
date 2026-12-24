import { Link, useLocation } from "wouter";
import { Calculator, FileCode2, LibraryBig, BookOpen, FileDown } from "lucide-react";
import { cn } from "@/lib/utils";

const ITEMS = [
  { href: "/", label: "計算機", icon: Calculator },
  { href: "/library", label: "程式庫", icon: LibraryBig },
  { href: "/studio", label: "工作室", icon: FileCode2 },
  { href: "/guide", label: "指南", icon: BookOpen },
  { href: "/export", label: "PDF", icon: FileDown },
];

export function MobileNav() {
  const [location] = useLocation();
  return (
    <nav
      className="fixed inset-x-0 bottom-0 z-40 border-t border-line bg-paper/95 backdrop-blur-xl lg:hidden"
      aria-label="手機導覽"
      style={{ paddingBottom: "env(safe-area-inset-bottom)" }}
    >
      <div className="grid grid-cols-5">
        {ITEMS.map((item) => {
          const active = item.href === "/" ? location === "/" : location.startsWith(item.href);
          const Icon = item.icon;
          return (
            <Link
              key={item.href}
              href={item.href}
              className={cn(
                "flex flex-col items-center gap-1 py-2.5 text-[10px] font-medium tracking-wide transition-colors",
                active ? "text-casio" : "text-ink-soft"
              )}
            >
              <Icon className={cn("size-[18px]", active && "stroke-[2.2]")} />
              {item.label}
            </Link>
          );
        })}
      </div>
    </nav>
  );
}
