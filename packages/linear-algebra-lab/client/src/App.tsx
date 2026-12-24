import { Toaster } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import {
  Sheet,
  SheetClose,
  SheetContent,
  SheetDescription,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet";
import NotFound from "@/pages/NotFound";
import { Link, Route, Switch, useLocation, useSearch } from "wouter";
import { Router as __HubHashRouter } from "wouter";
import { useHashLocation as __useHubHashLocation } from "wouter/use-hash-location";
import ErrorBoundary from "./components/ErrorBoundary";
import { ThemeProvider } from "./contexts/ThemeContext";
import { LanguageProvider, useLanguage } from "./contexts/LanguageContext";
import HomePage from "./pages/HomePage";
import { lazy, Suspense, useEffect, useRef, useState } from "react";
import {
  BookOpen,
  Compass,
  Grid3X3,
  Home,
  Menu,
  Move,
  Sigma,
  Sparkles,
  X,
  Zap,
  type LucideIcon,
} from "lucide-react";

const MatrixPage = lazy(() => import("./pages/MatrixPage"));
const LinearSystemPage = lazy(() => import("./pages/LinearSystemPage"));
const VectorPage = lazy(() => import("./pages/VectorPage"));
const KnowledgePage = lazy(() => import("./pages/KnowledgePage"));
const EigenPage = lazy(() => import("./pages/EigenPage"));
const MatrixPowerPage = lazy(() => import("./pages/MatrixPowerPage"));
const TransformationPage = lazy(() => import("./pages/TransformationPage"));
const LinearProgrammingPage = lazy(
  () => import("./pages/LinearProgrammingPage")
);

interface NavPill {
  path: string;
  zh: string;
  en: string;
  icon: LucideIcon;
  secondary?: boolean;
}

const STUDIO_MODULES: NavPill[] = [
  { path: "/", zh: "總覽", en: "Overview", icon: Home },
  { path: "/matrix", zh: "矩陣", en: "Matrices", icon: Grid3X3 },
  { path: "/system", zh: "方程組", en: "Systems", icon: Sigma },
  { path: "/vector", zh: "向量", en: "Vectors", icon: Compass },
  { path: "/eigen", zh: "特徵值", en: "Eigen", icon: Sparkles },
  { path: "/matrix-power", zh: "矩陣冪", en: "Powers", icon: Zap },
  { path: "/transformation", zh: "變換", en: "Transform", icon: Move },
  { path: "/knowledge", zh: "知識庫", en: "Notes", icon: BookOpen, secondary: true },
];

function TopbarLangSwitch() {
  const { lang, setLang } = useLanguage();
  return (
    <div
      className="studio-lang-switch"
      role="group"
      aria-label={lang === "zh" ? "選擇語言" : "Choose language"}
    >
      {(["zh", "en"] as const).map((value) => (
        <button
          key={value}
          type="button"
          onClick={() => setLang(value)}
          aria-pressed={lang === value}
          lang={value === "zh" ? "zh-Hant" : "en"}
        >
          {value === "zh" ? "繁中" : "EN"}
        </button>
      ))}
    </div>
  );
}

function Layout() {
  const [mobileOpen, setMobileOpen] = useState(false);
  const { lang, t } = useLanguage();
  const [location] = useLocation();
  const search = useSearch();
  const tab = new URLSearchParams(search).get("tab");
  const mainRef = useRef<HTMLElement>(null);
  const previousLocation = useRef(location);

  const pageTitle: Record<string, string> = {
    "/": lang === "zh" ? "總覽" : "Overview",
    "/matrix": t.navMatrix,
    "/system": t.navLinearSystem,
    "/linear-programming":
      lang === "zh" ? "不等式與線性規劃" : "Linear programming",
    "/vector":
      tab === "spatial"
        ? lang === "zh"
          ? "直線與平面夾角"
          : "Lines & planes"
        : tab === "centers"
          ? lang === "zh"
            ? "三角形四心"
            : "Triangle centres"
          : tab === "dse"
            ? lang === "zh"
              ? "DSE 向量專區"
              : "DSE vector practice"
            : t.navVector,
    "/eigen": t.navEigen,
    "/matrix-power": lang === "zh" ? "矩陣冪" : "Matrix powers",
    "/transformation": t.navTransformation,
    "/knowledge": t.navKnowledge,
  };

  useEffect(() => {
    document.documentElement.lang = lang === "zh" ? "zh-Hant" : "en";
    document.title = `${pageTitle[location] || t.appTitle} · ${t.appTitle}`;
  }, [lang, location, tab, t.appTitle]);

  useEffect(() => {
    setMobileOpen(false);
    if (previousLocation.current !== location) {
      mainRef.current?.scrollTo({ top: 0 });
      previousLocation.current = location;
    }
  }, [location, search]);

  function isActive(path: string) {
    if (path === "/") return location === "/";
    return location === path;
  }

  const isScrollablePage =
    location === "/knowledge" || location === "/linear-programming";

  return (
    <div className="lab-shell studio-shell">
      <a
        className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-[200] focus:rounded-lg focus:border-2 focus:border-primary focus:bg-card focus:px-4 focus:py-2 focus:text-xs focus:font-semibold focus:text-primary focus:shadow-lg"
        href="#main-content"
        onClick={() => mainRef.current?.focus()}
      >
        {lang === "zh" ? "跳至主要內容" : "Skip to content"}
      </a>

      <header className="studio-topbar">
        <div className="studio-topbar-left">
          <Sheet open={mobileOpen} onOpenChange={setMobileOpen}>
            <SheetTrigger asChild>
              <button
                type="button"
                className="studio-mobile-menu-btn"
                aria-label={lang === "zh" ? "開啟導覽選單" : "Open navigation menu"}
              >
                <Menu size={18} aria-hidden="true" />
              </button>
            </SheetTrigger>
            <SheetContent side="left" className="lab-sidebar-sheet">
              <SheetTitle className="sr-only">
                {lang === "zh" ? "導覽選單" : "Navigation menu"}
              </SheetTitle>
              <SheetDescription className="sr-only">
                {lang === "zh"
                  ? "選擇線性代數互動工作室模組"
                  : "Choose a Linear Algebra Studio module"}
              </SheetDescription>
              <div className="flex items-center justify-between px-4 py-3 border-b border-white/10">
                <span className="font-mono font-bold text-sm text-[#e2fff1]">
                  [λ] {lang === "zh" ? "線性代數工作室" : "Linear Algebra"}
                </span>
                <SheetClose asChild>
                  <button
                    type="button"
                    className="p-1.5 rounded-md bg-white/10 text-white"
                    aria-label={lang === "zh" ? "關閉選單" : "Close menu"}
                  >
                    <X size={16} />
                  </button>
                </SheetClose>
              </div>
              <nav className="p-3 space-y-1">
                {STUDIO_MODULES.map((item) => {
                  const Icon = item.icon;
                  const active = isActive(item.path);
                  return (
                    <Link
                      key={item.path}
                      href={item.path}
                      onClick={() => setMobileOpen(false)}
                      className={`nav-item${active ? " active" : ""}`}
                    >
                      <Icon size={16} />
                      <span>{lang === "zh" ? item.zh : item.en}</span>
                    </Link>
                  );
                })}
              </nav>
            </SheetContent>
          </Sheet>

          <Link href="/" className="studio-brand">
            <span className="studio-brand-badge" aria-hidden="true">
              λ
            </span>
            <span className="studio-brand-title">
              {lang === "zh" ? "線性代數實驗室" : "Linear Algebra"}
            </span>
          </Link>
        </div>

        <nav
          className="studio-nav-pills"
          aria-label={lang === "zh" ? "模組導覽" : "Module navigation"}
        >
          {STUDIO_MODULES.map((item) => {
            const Icon = item.icon;
            const active = isActive(item.path);
            return (
              <Link
                key={item.path}
                href={item.path}
                className={`studio-nav-pill${active ? " is-active" : ""}${item.secondary ? " is-secondary" : ""}`}
                aria-current={active ? "page" : undefined}
              >
                <Icon size={14} strokeWidth={2} aria-hidden="true" />
                <span>{lang === "zh" ? item.zh : item.en}</span>
              </Link>
            );
          })}
        </nav>

        <div className="studio-topbar-right">
          <TopbarLangSwitch />
        </div>
      </header>

      <main
        id="main-content"
        ref={mainRef}
        tabIndex={-1}
        className={`studio-main${isScrollablePage ? " studio-main-scrollable" : ""}`}
      >
        <div
          className={`studio-page-container${isScrollablePage ? " studio-page-scrollable" : ""}`}
        >
          <Suspense
            fallback={
              <div
                role="status"
                className="flex items-center justify-center h-full text-sm text-muted-foreground"
              >
                {lang === "zh" ? "正在載入工作室…" : "Loading studio…"}
              </div>
            }
          >
            <Switch>
              <Route path="/" component={HomePage} />
              <Route path="/matrix" component={MatrixPage} />
              <Route path="/system" component={LinearSystemPage} />
              <Route
                path="/linear-programming"
                component={LinearProgrammingPage}
              />
              <Route path="/vector" component={VectorPage} />
              <Route path="/knowledge">
                {() => <KnowledgePage lang={lang} />}
              </Route>
              <Route path="/eigen" component={EigenPage} />
              <Route path="/matrix-power" component={MatrixPowerPage} />
              <Route path="/transformation" component={TransformationPage} />
              <Route path="/404" component={NotFound} />
              <Route component={NotFound} />
            </Switch>
          </Suspense>
        </div>
      </main>
    </div>
  );
}

function App() {
  return (
    <ErrorBoundary>
      <ThemeProvider defaultTheme="light">
        <LanguageProvider>
          <TooltipProvider>
            <Toaster />
            <__HubHashRouter hook={__useHubHashLocation}>
              <Layout />
            </__HubHashRouter>
          </TooltipProvider>
        </LanguageProvider>
      </ThemeProvider>
    </ErrorBoundary>
  );
}

export default App;
