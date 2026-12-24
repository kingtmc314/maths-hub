import { Link, useLocation } from "wouter";
import { useLanguage } from "@/contexts/LanguageContext";
import {
  FileText,
  CheckSquare,
  Sigma,
  TrendingUp,
  Award,
} from "lucide-react";

interface PrimaryTab {
  id: string;
  path: string;
  zh: string;
  en: string;
  icon: React.ComponentType<{ className?: string }>;
  matchPaths: string[];
  activeColor: string;
}

const PRIMARY_TABS: PrimaryTab[] = [
  {
    id: "paper1",
    path: "/paper1",
    zh: "卷一 Paper 1",
    en: "Paper 1",
    icon: FileText,
    matchPaths: ["/", "/paper1", "/compulsory"],
    activeColor: "bg-sky-600 text-white shadow-sm shadow-sky-600/20",
  },
  {
    id: "paper2",
    path: "/paper2",
    zh: "卷二 MC 與詳解",
    en: "Paper 2 MC",
    icon: CheckSquare,
    matchPaths: ["/paper2", "/mc-lookup", "/answer-distribution", "/mc-answer-table"],
    activeColor: "bg-amber-600 text-white shadow-sm shadow-amber-600/20",
  },
  {
    id: "m2",
    path: "/m2",
    zh: "M2",
    en: "M2",
    icon: Sigma,
    matchPaths: ["/m2", "/m2-hub"],
    activeColor: "bg-violet-600 text-white shadow-sm shadow-violet-600/20",
  },
  {
    id: "topics",
    path: "/topics",
    zh: "課題趨勢",
    en: "Topic Trends",
    icon: TrendingUp,
    matchPaths: ["/topics", "/ranking", "/topic-matrix"],
    activeColor: "bg-teal-600 text-white shadow-sm shadow-teal-600/20",
  },
  {
    id: "predictor",
    path: "/predictor",
    zh: "等級預測",
    en: "Grade Predictor",
    icon: Award,
    matchPaths: ["/predictor", "/cutoff"],
    activeColor: "bg-indigo-600 text-white shadow-sm shadow-indigo-600/20",
  },
];

function BrandEmblem() {
  return (
    <svg
      viewBox="0 0 32 32"
      className="w-7 h-7 shrink-0"
      aria-hidden="true"
    >
      <defs>
        <linearGradient id="dseHubLogoGrad" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#0284c7" />
          <stop offset="100%" stopColor="#4f46e5" />
        </linearGradient>
      </defs>
      <rect width="32" height="32" rx="8" fill="url(#dseHubLogoGrad)" />
      <path
        d="M8.5 9h15v3H13.2l5.8 4-5.8 4h10.3v3h-15v-3l6.4-4-6.4-4V9z"
        fill="#ffffff"
      />
    </svg>
  );
}

export default function Layout({ children }: { children: React.ReactNode }) {
  const { lang, setLang } = useLanguage();
  const [location] = useLocation();

  const isTabActive = (tab: PrimaryTab) => {
    return tab.matchPaths.some(p => {
      if (p === "/") return location === "/" || location === "";
      return location === p || location.startsWith(`${p}/`);
    });
  };

  return (
    <div className="min-h-[100dvh] md:h-[100dvh] md:overflow-hidden flex flex-col bg-slate-50 text-slate-900">
      {/* Compact 46px Studio Navigation Header */}
      <header className="h-[46px] shrink-0 z-50 bg-white/95 backdrop-blur-md border-b border-slate-200/90 px-3 md:px-4 flex items-center justify-between gap-2">
        {/* Brand */}
        <Link href="/" className="flex items-center gap-2 shrink-0 group">
          <BrandEmblem />
          <span className="font-display font-bold text-sm md:text-[15px] tracking-tight text-slate-900 whitespace-nowrap">
            DSE Maths<span className="text-sky-600"> Hub</span>
          </span>
        </Link>

        {/* 5 Primary Tabs — single horizontal strip, never wraps on 1024px iPad */}
        <nav
          aria-label={lang === "zh" ? "主要導覽" : "Primary Navigation"}
          className="flex-1 min-w-0 flex items-center justify-start md:justify-center gap-1 overflow-x-auto no-scrollbar whitespace-nowrap py-1"
        >
          {PRIMARY_TABS.map(tab => {
            const Icon = tab.icon;
            const active = isTabActive(tab);
            return (
              <Link
                key={tab.id}
                href={tab.path}
                className={`shrink-0 inline-flex items-center gap-1.5 px-2.5 lg:px-3 py-1.5 rounded-lg text-xs font-semibold transition-all duration-150 whitespace-nowrap ${
                  active
                    ? tab.activeColor
                    : "text-slate-600 hover:text-slate-900 hover:bg-slate-100"
                }`}
              >
                <Icon className="w-3.5 h-3.5 shrink-0" />
                <span>{lang === "zh" ? tab.zh : tab.en}</span>
              </Link>
            );
          })}
        </nav>

        {/* Language Toggle (繁中 / EN) */}
        <div className="shrink-0 flex items-center">
          <div
            className="inline-flex items-center rounded-lg border border-slate-200 bg-slate-100/80 p-0.5 text-[11px] font-semibold"
            role="group"
            aria-label="Language"
          >
            <button
              type="button"
              onClick={() => setLang("zh")}
              className={`px-2 py-0.5 rounded-md transition-all whitespace-nowrap ${
                lang === "zh"
                  ? "bg-white text-slate-900 shadow-xs"
                  : "text-slate-500 hover:text-slate-800"
              }`}
            >
              繁中
            </button>
            <button
              type="button"
              onClick={() => setLang("en")}
              className={`px-2 py-0.5 rounded-md transition-all whitespace-nowrap ${
                lang === "en"
                  ? "bg-white text-slate-900 shadow-xs"
                  : "text-slate-500 hover:text-slate-800"
              }`}
            >
              EN
            </button>
          </div>
        </div>
      </header>

      {/* Main Workspace (locks to remaining height on md+) */}
      <main className="flex-1 min-h-0 flex flex-col md:overflow-hidden">
        {children}
      </main>
    </div>
  );
}
