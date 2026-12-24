import type { TrpcContext } from "./_core/context";
import type { InvokeParams } from "./_core/llm";

export type GatewayContext = {
  req: Pick<TrpcContext["req"], "headers">;
};

export type GatewayStatus = {
  available: boolean;
  reason: "ready" | "not-configured" | "no-vision-model" | "catalog-unavailable";
  model: string | null;
};

export type GatewayInvokeParams = InvokeParams & {
  signal?: AbortSignal;
};

const CATALOG_URL = "https://ai-gateway.vercel.sh/v1/models";
const COMPLETIONS_URL = "https://ai-gateway.vercel.sh/v1/chat/completions";
const CATALOG_TTL_MS = 30_000;
const CATALOG_TIMEOUT_MS = 8_000;
const INVOCATION_TIMEOUT_MS = 40_000;
const MAX_CATALOG_BYTES = 2 * 1024 * 1024;
const MAX_COMPLETION_BYTES = 256 * 1024;

type GatewayModel = {
  id: string;
  modalities?: { input?: unknown; output?: unknown };
  supported_parameters?: unknown;
  reasoning_options?: unknown;
  status?: unknown;
  description?: unknown;
  deprecated?: unknown;
  superseded?: unknown;
  shutdown_date?: unknown;
};
type CatalogOutcome = { models: GatewayModel[] } | { failed: true };
let catalogCache: { outcome: CatalogOutcome; expiresAt: number } | undefined;
let catalogFlight: Promise<CatalogOutcome> | undefined;

/** Only a numeric HTTP status is retained, never an upstream body or cause. */
export class GatewayProviderError extends Error {
  readonly status: number;

  constructor(status = 502) {
    const safeStatus =
      Number.isInteger(status) && status >= 400 && status <= 599 ? status : 502;
    super(`Vision gateway request failed (HTTP ${safeStatus}).`);
    this.name = "GatewayProviderError";
    this.status = safeStatus;
  }
}

function configuredModelId(): string | undefined {
  return process.env.SOLID_VISION_GATEWAY_MODEL_ID?.trim() || undefined;
}

/** Explicit provider selection only; this does not imply credentials or readiness. */
export function isGatewayConfigured(): boolean {
  return configuredModelId() !== undefined;
}

function credential(ctx: GatewayContext): string | undefined {
  const apiKey = process.env.AI_GATEWAY_API_KEY?.trim();
  if (apiKey) return apiKey;
  // This must be the current trusted Function request, never client input or a
  // copied/environment OIDC token. Vercel Gateway validates the invocation JWT.
  // Outside Vercel, caller-injected headers are never accepted as credentials.
  if (process.env.VERCEL !== "1") return undefined;
  const token = ctx.req.headers["x-vercel-oidc-token"];
  return typeof token === "string" && token.trim() ? token.trim() : undefined;
}

function unavailable(
  reason: Exclude<GatewayStatus["reason"], "ready">
): GatewayStatus {
  return { available: false, reason, model: null };
}

function record(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

function includes(value: unknown, item: string): boolean {
  return Array.isArray(value) && value.includes(item);
}

function eligible(model: GatewayModel): boolean {
  if (
    !includes(model.modalities?.input, "image") ||
    !includes(model.modalities?.output, "text") ||
    !includes(model.supported_parameters, "response_format") ||
    !includes(model.supported_parameters, "structured_outputs")
  )
    return false;
  if (model.deprecated === true || model.superseded === true || model.shutdown_date)
    return false;
  // Capability tags or a familiar model name alone are not eligibility evidence.
  // Explicitly retired/unavailable metadata fails closed, even in descriptions.
  const lifecycle = `${typeof model.status === "string" ? model.status : ""} ${
    typeof model.description === "string" ? model.description : ""
  }`;
  return !/deprecated|superseded|shutdown|shut[ _-]?down|unavailable|retired|discontinued|sunset|disabled|inactive|obsolete|removed/i.test(
    lifecycle
  );
}

async function discardBody(response: Response): Promise<void> {
  try {
    await response.body?.cancel();
  } catch {
    // No upstream diagnostics are retained or logged.
  }
}

async function boundedJson(
  response: Response,
  maxBytes: number,
  signal: AbortSignal
): Promise<unknown> {
  const length = response.headers.get("content-length");
  if (length && Number(length) > maxBytes) {
    await discardBody(response);
    throw new GatewayProviderError(502);
  }
  if (!response.body) throw new GatewayProviderError(502);
  const reader = response.body.getReader();
  let rejectAbort!: (reason: unknown) => void;
  const aborted = new Promise<never>((_, reject) => {
    rejectAbort = reject;
  });
  const onAbort = () => {
    // The same signal also aborts fetch itself, not merely a caller-side timer.
    rejectAbort(new GatewayProviderError(504));
    void reader.cancel().catch(() => {});
  };
  signal.addEventListener("abort", onAbort, { once: true });
  const chunks: Uint8Array[] = [];
  let bytes = 0;
  try {
    if (signal.aborted) throw new GatewayProviderError(504);
    while (true) {
      const chunk = await Promise.race([reader.read(), aborted]);
      if (chunk.done) break;
      bytes += chunk.value.byteLength;
      if (bytes > maxBytes) {
        void reader.cancel().catch(() => {});
        throw new GatewayProviderError(502);
      }
      chunks.push(chunk.value);
    }
    return JSON.parse(Buffer.concat(chunks, bytes).toString("utf8")) as unknown;
  } finally {
    signal.removeEventListener("abort", onAbort);
    reader.releaseLock();
  }
}

async function fetchCatalog(): Promise<CatalogOutcome> {
  try {
    const signal = AbortSignal.timeout(CATALOG_TIMEOUT_MS);
    // Public metadata only: deliberately no authorization or incoming headers.
    const response = await fetch(CATALOG_URL, {
      method: "GET",
      headers: { accept: "application/json" },
      redirect: "error",
      signal,
    });
    if (!response.ok) {
      await discardBody(response);
      return { failed: true };
    }
    const result = await boundedJson(response, MAX_CATALOG_BYTES, signal);
    if (
      !record(result) ||
      "error" in result ||
      !Array.isArray(result.data) ||
      result.data.some(model => !record(model) || typeof model.id !== "string")
    )
      return { failed: true };
    return { models: result.data as GatewayModel[] };
  } catch {
    return { failed: true };
  }
}

async function catalog(): Promise<CatalogOutcome> {
  if (catalogCache && catalogCache.expiresAt > Date.now())
    return catalogCache.outcome;
  if (!catalogFlight) {
    const flight = fetchCatalog();
    catalogFlight = flight;
    void flight.then(outcome => {
      // Cache successes and failures to avoid unbounded public catalog traffic.
      catalogCache = { outcome, expiresAt: Date.now() + CATALOG_TTL_MS };
      if (catalogFlight === flight) catalogFlight = undefined;
    });
  }
  return catalogFlight;
}

async function approvedModel(
  ctx: GatewayContext
): Promise<{ model: GatewayModel } | { status: GatewayStatus }> {
  const id = configuredModelId();
  if (!id || !credential(ctx)) return { status: unavailable("not-configured") };
  const result = await catalog();
  if ("failed" in result)
    return { status: unavailable("catalog-unavailable") };
  const matches = result.models.filter(model => model.id === id);
  if (matches.length !== 1 || !eligible(matches[0]))
    return { status: unavailable("no-vision-model") };
  return { model: matches[0] };
}

/** Status never includes credentials, upstream diagnostics, or raw metadata. */
export async function gatewayAvailability(
  ctx: GatewayContext
): Promise<GatewayStatus> {
  const result = await approvedModel(ctx);
  if ("status" in result) return result.status;
  return { available: true, reason: "ready", model: result.model.id };
}

/** Single, abortable request; caller must strictly validate the unknown chat body. */
export async function invokeGateway(
  ctx: GatewayContext,
  params: GatewayInvokeParams
): Promise<unknown> {
  let signal: AbortSignal | undefined;
  try {
    if (params.signal?.aborted) throw new GatewayProviderError(504);
    const approved = await approvedModel(ctx);
    if ("status" in approved)
      throw new GatewayProviderError(
        approved.status.reason === "not-configured" ? 412 : 503
      );
    const auth = credential(ctx);
    if (!auth) throw new GatewayProviderError(412);
    const responseFormat = params.response_format ?? params.responseFormat;
    if (
      responseFormat?.type !== "json_schema" ||
      responseFormat.json_schema?.strict !== true ||
      !responseFormat.json_schema.name?.trim() ||
      !record(responseFormat.json_schema.schema)
    )
      throw new GatewayProviderError(400);
    const timeout = AbortSignal.timeout(INVOCATION_TIMEOUT_MS);
    signal = params.signal
      ? AbortSignal.any([params.signal, timeout])
      : timeout;
    signal.throwIfAborted();
    const model = approved.model;
    const payload = {
      model: model.id,
      messages: params.messages,
      response_format: responseFormat,
      max_tokens: 4096,
      stream: false,
      tool_choice: "none",
      ...(includes(model.supported_parameters, "reasoning") &&
      Array.isArray(model.reasoning_options) &&
      model.reasoning_options.some(option => record(option) && option.type === "effort" && includes(option.values, "minimal"))
        ? { reasoning: { effort: "minimal" } }
        : {}),
    };
    // No retry, redirects, provider fallback, or Manus helper/credentials.
    const response = await fetch(COMPLETIONS_URL, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        authorization: `Bearer ${auth}`,
      },
      redirect: "error",
      body: JSON.stringify(payload),
      signal,
    });
    if (!response.ok) {
      await discardBody(response);
      throw new GatewayProviderError(response.status);
    }
    const result = await boundedJson(response, MAX_COMPLETION_BYTES, signal);
    if (!record(result) || "error" in result) throw new GatewayProviderError(502);
    // Do not guess at, coerce, or accept analysis here. The router's strict
    // parseAnalysis gate is responsible for choices, completion, and schema.
    return result;
  } catch (error) {
    if (error instanceof GatewayProviderError) throw error;
    throw new GatewayProviderError(signal?.aborted ? 504 : 502);
  }
}
