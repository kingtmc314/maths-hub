import { useEffect } from "react";
import { Route, Router, Switch, useLocation } from "wouter";
import { useHashLocation } from "wouter/use-hash-location";
import ErrorBoundary from "./components/ErrorBoundary";
import { SiteHeader } from "./components/SiteHeader";
import { LanguageProvider } from "./contexts/LanguageContext";
import Home from "./pages/Home";
import Topic from "./pages/Topic";
import ReasonBank from "./pages/ReasonBank";
import About from "./pages/About";
import NotFound from "./pages/NotFound";
import { TOPICS, topicBySlug } from "./lib/topics";

function titleFor(path: string) {
  if (path === "/" || path === "") return "GeoProof 動幾何 — DSE 演繹幾何工作室";
  if (path === "/reasons") return "理由銀行 — GeoProof 動幾何";
  if (path === "/about") return "課程範圍 — GeoProof 動幾何";
  if (path.startsWith("/topic/")) {
    const t = topicBySlug(path.replace("/topic/", "").split("/")[0]);
    if (t) return `${t.en} ${t.zh} — GeoProof 動幾何`;
  }
  return "找不到頁面 — GeoProof 動幾何";
}

function RouteEffects() {
  const [path] = useLocation();
  useEffect(() => {
    document.title = titleFor(path);
  }, [path]);
  return null;
}

function Shell({ children }: { children: React.ReactNode }) {
  return (
    <div className="app-shell studio-app-shell">
      <a
        className="sr-only focus:not-sr-only focus:fixed focus:left-3 focus:top-2 focus:z-[200] focus:rounded-md focus:bg-[var(--ink)] focus:px-3.5 focus:py-2 focus:text-xs focus:font-semibold focus:text-white focus:shadow-lg"
        href="#main"
      >
        跳至內容
      </a>
      <SiteHeader />
      <main id="main" className="studio-main">
        {children}
      </main>
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <LanguageProvider>
        <Router hook={useHashLocation}>
          <RouteEffects />
          <Shell>
            <Switch>
              <Route path="/" component={Home} />
              <Route path="/topic/:slug">
                {(params) => <Topic key={params.slug} slug={params.slug ?? TOPICS[0].slug} />}
              </Route>
              <Route path="/reasons" component={ReasonBank} />
              <Route path="/about" component={About} />
              <Route path="/404" component={NotFound} />
              <Route component={NotFound} />
            </Switch>
          </Shell>
        </Router>
      </LanguageProvider>
    </ErrorBoundary>
  );
}
