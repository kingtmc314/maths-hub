import { Toaster } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import NotFound from "@/pages/NotFound";
import { Route, Switch } from "wouter";
import { Router as __HubHashRouter } from "wouter";
import { useHashLocation as __useHubHashLocation } from "wouter/use-hash-location";
import ErrorBoundary from "./components/ErrorBoundary";
import { ThemeProvider } from "./contexts/ThemeContext";
import { LanguageProvider } from "./contexts/LanguageContext";
import { DseDataProvider } from "./contexts/DseDataContext";
import Home from "./pages/Home";
import Paper1Page from "./pages/Paper1Page";
import Paper2Page from "./pages/Paper2Page";
import M2Page from "./pages/M2Page";
import TopicTrendsPage from "./pages/TopicTrendsPage";
import TopicFilterPage from "./pages/TopicFilterPage";
import TopicRankingPage from "./pages/TopicRankingPage";
import TopicMatrixPage from "./pages/TopicMatrixPage";
import CutoffPredictorPage from "./pages/CutoffPredictorPage";
import MCLookupPage from "./pages/MCLookupPage";
import AnswerDistributionPage from "./pages/AnswerDistributionPage";
import MCAnswerTablePage from "./pages/MCAnswerTablePage";
import Layout from "./components/Layout";
import PastPapersPage from "./pages/PastPapersPage";

function PastPapersScrollWrapper() {
  return (
    <div className="flex-1 min-h-0 md:overflow-y-auto studio-scroll pb-16">
      <PastPapersPage />
    </div>
  );
}

function AppRouter() {
  return (
    <Switch>
      <Route path="/" component={Home} />
      <Route path="/compulsory" component={Paper1Page} />
      <Route path="/past-papers" component={PastPapersScrollWrapper} />
      <Route path="/m2-hub" component={M2Page} />
      <Route path="/paper1" component={Paper1Page} />
      <Route path="/paper1/:year" component={Paper1Page} />
      <Route path="/paper2" component={Paper2Page} />
      <Route path="/paper2/:year" component={Paper2Page} />
      <Route path="/m2" component={M2Page} />
      <Route path="/m2/:year" component={M2Page} />
      <Route path="/topics" component={TopicTrendsPage} />
      <Route path="/ranking" component={TopicRankingPage} />
      <Route path="/topic-matrix" component={TopicMatrixPage} />
      <Route path="/topic-filter" component={TopicFilterPage} />
      <Route path="/predictor" component={CutoffPredictorPage} />
      <Route path="/cutoff" component={CutoffPredictorPage} />
      <Route path="/mc-lookup" component={MCLookupPage} />
      <Route path="/answer-distribution" component={AnswerDistributionPage} />
      <Route path="/mc-answer-table" component={MCAnswerTablePage} />
      <Route path="/404" component={NotFound} />
      <Route component={NotFound} />
    </Switch>
  );
}

function App() {
  return (
    <ErrorBoundary>
      <ThemeProvider defaultTheme="light">
        <LanguageProvider>
          <TooltipProvider>
            <DseDataProvider>
              <__HubHashRouter hook={__useHubHashLocation}>
                <Toaster />
                <Layout>
                  <AppRouter />
                </Layout>
              </__HubHashRouter>
            </DseDataProvider>
          </TooltipProvider>
        </LanguageProvider>
      </ThemeProvider>
    </ErrorBoundary>
  );
}

export default App;
