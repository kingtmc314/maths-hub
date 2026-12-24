import express from "express";
import { createExpressMiddleware } from "@trpc/server/adapters/express";
import { appRouter } from "./routers";
import { createContext } from "./_core/context";
import { registerOAuthRoutes } from "./_core/oauth";

// Vercel runs this app as one Function. Do not import the standalone server,
// start a listener, attach Vite, or serve client assets through this Function.
const app = express();
app.disable("x-powered-by");
app.use((_req, res, next) => {
  res.setHeader("Cache-Control", "no-store");
  next();
});
// Image uploads are inline and already constrained to 2 MB in solidVision.
app.use(express.json({ limit: "4mb" }));
app.use(express.urlencoded({ limit: "4mb", extended: true }));
app.get("/api/health", (_req, res) => {
  res.json({ ok: true, deployment: "vercel" });
});
registerOAuthRoutes(app);
app.use("/api/trpc", createExpressMiddleware({ router: appRouter, createContext }));
// Unknown API URLs must never fall through to the SPA HTML.
app.use((_req, res) => {
  res.status(404).json({ error: "API route not found" });
});
app.use((error: unknown, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
  // Do not expose error causes, provider messages, payloads or credentials.
  const status = typeof error === "object" && error !== null && "status" in error
    && error.status === 413 ? 413 : 500;
  res.status(status).json({ error: status === 413 ? "Request body too large" : "API request failed" });
});
export default app;
