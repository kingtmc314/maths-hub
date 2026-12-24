import { trpc } from "@/lib/trpc";
import { runLocalSeriesProcedure } from "@/lib/localSeriesEngine";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { observable } from "@trpc/server/observable";
import type { TRPCLink } from "@trpc/client";
import type { AppRouter } from "../../server/routers";
import { createRoot } from "react-dom/client";
import App from "./App";
import "./index.css";

const queryClient = new QueryClient();

const localSeriesLink: TRPCLink<AppRouter> = () => {
  return ({ op }) =>
    observable(observer => {
      runLocalSeriesProcedure(op.path, op.input)
        .then(data => {
          observer.next({ result: { type: "data", data } });
          observer.complete();
        })
        .catch(err => {
          observer.error(err);
        });
    });
};

const trpcClient = trpc.createClient({
  links: [localSeriesLink],
});

createRoot(document.getElementById("root")!).render(
  <trpc.Provider client={trpcClient} queryClient={queryClient}>
    <QueryClientProvider client={queryClient}>
      <App />
    </QueryClientProvider>
  </trpc.Provider>
);
