import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { GatewayContext, GatewayInvokeParams } from "./visionGateway";

// All fetches are stubbed. Metadata reflects the public gateway fields supplied
// for this task; these tests never contact a model or incur inference charges.
const MODEL_ID = "google/gemini-3-flash";
const CATALOG_URL = "https://ai-gateway.vercel.sh/v1/models";
const COMPLETIONS_URL = "https://ai-gateway.vercel.sh/v1/chat/completions";
const TEST_KEY = "synthetic-unit-test-key-not-a-real-credential";
const TEST_OIDC = "synthetic-invocation-token-not-a-real-jwt";
const PNG =
  "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAIAAACQd1PeAAAADElEQVR4nGP4//8/AAX+Av4N70a4AAAAAElFTkSuQmCC";
const validModel = {
  id: MODEL_ID,
  object: "model",
  owned_by: "google",
  name: "Gemini 3 Flash",
  description: "Fast multimodal model for reasoning and structured output.",
  modalities: { input: ["text", "image", "pdf"], output: ["text"] },
  tags: ["vision", "structured-output"],
  supported_parameters: [
    "max_tokens",
    "tools",
    "tool_choice",
    "reasoning",
    "response_format",
    "structured_outputs",
  ],
  reasoning_options: [{ type: "toggle" }, { type: "effort", values: ["minimal", "low", "medium", "high"] }],
};
const params: GatewayInvokeParams = {
  messages: [
    { role: "system", content: "Extract explicit conditions only." },
    {
      role: "user",
      content: [
        { type: "text", text: "Analyze this geometry image." },
        { type: "image_url", image_url: { url: PNG, detail: "high" } },
      ],
    },
  ],
  response_format: {
    type: "json_schema",
    json_schema: {
      name: "solid_image_analysis",
      strict: true,
      schema: {
        type: "object",
        properties: { version: { type: "integer", const: 1 } },
        required: ["version"],
        additionalProperties: false,
      },
    },
  },
};
const chat = {
  id: "mock-chat",
  model: MODEL_ID,
  choices: [
    {
      finish_reason: "stop",
      message: { role: "assistant", content: '{"version":1}' },
    },
  ],
};
const mockFetch = vi.fn<typeof fetch>();

function context(
  headers: GatewayContext["req"]["headers"] = {}
): GatewayContext {
  return { req: { headers } };
}
function json(value: unknown, status = 200): Response {
  return new Response(JSON.stringify(value), {
    status,
    headers: { "content-type": "application/json" },
  });
}
function catalogResponse(model: unknown = validModel) {
  mockFetch.mockImplementation(async url =>
    String(url) === CATALOG_URL ? json({ data: [model] }) : json(chat)
  );
}
async function gateway() {
  return import("./visionGateway");
}
function postCalls() {
  return mockFetch.mock.calls.filter(([url]) => String(url) === COMPLETIONS_URL);
}
function abortableFetch() {
  mockFetch.mockImplementation((url, init) => {
    if (String(url) === CATALOG_URL) return Promise.resolve(json({ data: [validModel] }));
    return new Promise<Response>((_, reject) => {
      const signal = init?.signal;
      if (signal?.aborted) reject(signal.reason);
      else signal?.addEventListener("abort", () => reject(signal.reason), { once: true });
    });
  });
}
function fakeTimeoutSignals() {
  vi.useFakeTimers();
  return vi.spyOn(AbortSignal, "timeout").mockImplementation(ms => {
    const controller = new AbortController();
    setTimeout(() => controller.abort(new DOMException("Timed out", "TimeoutError")), ms);
    return controller.signal;
  });
}
function expectSafeError(error: unknown, status: number) {
  expect(error).toBeInstanceOf(Error);
  expect(error).toMatchObject({ name: "GatewayProviderError", status });
  const result = error as Error & { status: number; cause?: unknown };
  expect(result.message).toBe(`Vision gateway request failed (HTTP ${status}).`);
  expect(result.cause).toBeUndefined();
  expect(`${result.message} ${result.stack} ${JSON.stringify(result)}`).not.toMatch(
    /synthetic-unit-test-key|synthetic-invocation-token|upstream-secret|imageDataUrl/
  );
}

beforeEach(() => {
  vi.resetModules();
  mockFetch.mockReset();
  vi.stubGlobal("fetch", mockFetch);
  vi.stubEnv("SOLID_VISION_GATEWAY_MODEL_ID", MODEL_ID);
  vi.stubEnv("AI_GATEWAY_API_KEY", TEST_KEY);
  vi.stubEnv("VERCEL", "");
  // Deliberately ignored alternate keys/tokens, all synthetic.
  vi.stubEnv("OPENAI_API_KEY", "synthetic-forbidden-manus-key");
  vi.stubEnv("VERCEL_OIDC_TOKEN", "synthetic-forbidden-environment-token");
  vi.stubEnv("SOLID_VISION_MODEL_ID", MODEL_ID);
  catalogResponse();
});
afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
  vi.useRealTimers();
});

describe("explicit configuration and trusted invocation credentials", () => {
  it("isGatewayConfigured checks explicit gateway model selection, not readiness", async () => {
    const api = await gateway();
    expect(api.isGatewayConfigured()).toBe(true);
    vi.stubEnv("AI_GATEWAY_API_KEY", "");
    expect(api.isGatewayConfigured()).toBe(true);
    expect(await api.gatewayAvailability(context())).toEqual({
      available: false, reason: "not-configured", model: null,
    });
    expect(mockFetch).not.toHaveBeenCalled();
  });
  it.each([undefined, "", "   "])("never chooses a default model: %j", async configured => {
    vi.stubEnv("SOLID_VISION_GATEWAY_MODEL_ID", configured);
    const api = await gateway();
    expect(api.isGatewayConfigured()).toBe(false);
    expect(await api.gatewayAvailability(context())).toEqual({
      available: false, reason: "not-configured", model: null,
    });
    const error = await api.invokeGateway(context(), params).catch(error => error);
    expectSafeError(error, 412);
    expect(mockFetch).not.toHaveBeenCalled();
  });
  it.each([undefined, "", "0", "true", "development"])(
    "rejects injected OIDC headers outside the trusted Vercel runtime: %j", async runtime => {
      vi.stubEnv("AI_GATEWAY_API_KEY", "");
      vi.stubEnv("VERCEL", runtime);
      const api = await gateway();
      const ctx = context({ "x-vercel-oidc-token": TEST_OIDC, authorization: `Bearer ${TEST_KEY}` });
      expect(await api.gatewayAvailability(ctx)).toEqual({
        available: false, reason: "not-configured", model: null,
      });
      expectSafeError(await api.invokeGateway(ctx, params).catch(error => error), 412);
      expect(mockFetch).not.toHaveBeenCalled();
    }
  );
  it.each([undefined, "", "  ", [TEST_OIDC], [TEST_OIDC, TEST_OIDC]])(
    "rejects missing/ambiguous invocation tokens, ignoring environment OIDC: %j", async token => {
      vi.stubEnv("AI_GATEWAY_API_KEY", "");
      vi.stubEnv("VERCEL", "1");
      expect(await (await gateway()).gatewayAvailability(context({ "x-vercel-oidc-token": token }))).toMatchObject({
        available: false, reason: "not-configured",
      });
      expect(mockFetch).not.toHaveBeenCalled();
    }
  );
  it("accepts only the current Vercel invocation token and never caches it", async () => {
    vi.stubEnv("AI_GATEWAY_API_KEY", "");
    vi.stubEnv("VERCEL", "1");
    const api = await gateway();
    const first = context({ "x-vercel-oidc-token": TEST_OIDC });
    const second = context({ "x-vercel-oidc-token": "synthetic-second-invocation-token" });
    await api.invokeGateway(first, params);
    await api.invokeGateway(second, params);
    expect(postCalls()[0][1]?.headers).toEqual({
      "content-type": "application/json", authorization: `Bearer ${TEST_OIDC}`,
    });
    expect(postCalls()[1][1]?.headers).toEqual({
      "content-type": "application/json", authorization: "Bearer synthetic-second-invocation-token",
    });
    expect(await api.gatewayAvailability(context())).toMatchObject({ reason: "not-configured" });
    expect(mockFetch.mock.calls.filter(([url]) => String(url) === CATALOG_URL)).toHaveLength(1);
  });
  it("prefers the explicitly configured gateway API key over any request token", async () => {
    vi.stubEnv("VERCEL", "1");
    await (await gateway()).invokeGateway(context({ "x-vercel-oidc-token": TEST_OIDC }), params);
    expect(postCalls()[0][1]?.headers).toMatchObject({ authorization: `Bearer ${TEST_KEY}` });
  });
});

describe("public bounded model catalog eligibility and singleton cache", () => {
  it("accepts the supplied live-shaped image + schema metadata without inference", async () => {
    const status = await (await gateway()).gatewayAvailability(context({ authorization: "foreign-header" }));
    expect(status).toEqual({ available: true, reason: "ready", model: MODEL_ID });
    expect(mockFetch).toHaveBeenCalledTimes(1);
    expect(mockFetch.mock.calls[0][0]).toBe(CATALOG_URL);
    expect(mockFetch.mock.calls[0][1]).toMatchObject({
      method: "GET", headers: { accept: "application/json" }, redirect: "error",
    });
    expect(mockFetch.mock.calls[0][1]?.signal).toBeInstanceOf(AbortSignal);
    expect(JSON.stringify(status)).not.toContain(TEST_KEY);
    expect(postCalls()).toHaveLength(0);
  });
  it("requires the exact configured ID and never substitutes a known eligible model", async () => {
    vi.stubEnv("SOLID_VISION_GATEWAY_MODEL_ID", "google/unlisted-vision-model");
    const api = await gateway();
    expect(await api.gatewayAvailability(context())).toEqual({ available: false, reason: "no-vision-model", model: null });
    expectSafeError(await api.invokeGateway(context(), params).catch(error => error), 503);
    expect(postCalls()).toHaveLength(0);
  });
  it.each([
    { modalities: undefined },
    { modalities: { input: ["text"], output: ["text"] } },
    { modalities: { input: "image", output: ["text"] } },
    { modalities: { input: ["image"], output: ["image"] } },
    { supported_parameters: undefined },
    { supported_parameters: ["response_format"] },
    { supported_parameters: ["structured_outputs"] },
    { supported_parameters: "response_format,structured_outputs" },
    { deprecated: true },
    { superseded: true },
    { shutdown_date: "2027-01-01" },
    { status: "deprecated" },
    { status: "temporarily_unavailable" },
    { status: "retired" },
    { description: "Deprecated: use the replacement model." },
    { description: "This model is currently unavailable." },
  ])("fails closed on ineligible metadata %j", async override => {
    catalogResponse({ ...validModel, ...override });
    const api = await gateway();
    expect(await api.gatewayAvailability(context())).toEqual({ available: false, reason: "no-vision-model", model: null });
    expectSafeError(await api.invokeGateway(context(), params).catch(error => error), 503);
    expect(postCalls()).toHaveLength(0);
  });
  it("does not require reasoning for otherwise eligible models", async () => {
    catalogResponse({ ...validModel, reasoning_options: undefined });
    expect(await (await gateway()).gatewayAvailability(context())).toMatchObject({ reason: "ready" });
  });
  it.each([null, "bad catalog", { error: { message: "upstream-secret" } }, { data: null }, { data: [null] }, { data: [{ id: 123 }] }])(
    "safely rejects malformed or error catalogs: %j", async value => {
      mockFetch.mockResolvedValue(json(value));
      expect(await (await gateway()).gatewayAvailability(context())).toEqual({ available: false, reason: "catalog-unavailable", model: null });
    }
  );
  it("rejects ambiguous duplicate configured IDs", async () => {
    mockFetch.mockResolvedValue(json({ data: [validModel, validModel] }));
    expect(await (await gateway()).gatewayAvailability(context())).toMatchObject({ reason: "no-vision-model" });
  });
  it("shares concurrent catalog fetches and refreshes only after 30 seconds", async () => {
    vi.useFakeTimers();
    const api = await gateway();
    await Promise.all(Array.from({ length: 12 }, () => api.gatewayAvailability(context())));
    await vi.advanceTimersByTimeAsync(29_999);
    await api.gatewayAvailability(context());
    expect(mockFetch).toHaveBeenCalledTimes(1);
    await vi.advanceTimersByTimeAsync(1);
    await api.gatewayAvailability(context());
    expect(mockFetch).toHaveBeenCalledTimes(2);
  });
  it("caches safe network/catalog failures instead of retrying per caller", async () => {
    mockFetch.mockRejectedValue(new Error(`upstream-secret ${TEST_KEY}`));
    const api = await gateway();
    await Promise.all([api.gatewayAvailability(context()), api.gatewayAvailability(context())]);
    expect(await api.gatewayAvailability(context())).toEqual({ available: false, reason: "catalog-unavailable", model: null });
    expect(mockFetch).toHaveBeenCalledTimes(1);
  });
  it("aborts the actual catalog fetch after 8 seconds and caches the failure", async () => {
    const timeout = fakeTimeoutSignals();
    mockFetch.mockImplementation((_url, init) => new Promise<Response>((_, reject) => {
      init?.signal?.addEventListener("abort", () => reject(new Error("upstream-secret")), { once: true });
    }));
    const api = await gateway();
    const pending = api.gatewayAvailability(context());
    await vi.advanceTimersByTimeAsync(8_000);
    expect(await pending).toEqual({ available: false, reason: "catalog-unavailable", model: null });
    expect(timeout).toHaveBeenCalledWith(8_000);
    expect(mockFetch.mock.calls[0][1]?.signal?.aborted).toBe(true);
    await api.gatewayAvailability(context());
    expect(mockFetch).toHaveBeenCalledTimes(1);
  });
  it("bounds catalog body bytes even when content-length is absent", async () => {
    const cancel = vi.fn();
    const stream = new ReadableStream<Uint8Array>({
      start(controller) { controller.enqueue(new Uint8Array(2 * 1024 * 1024 + 1)); },
      cancel,
    });
    mockFetch.mockResolvedValue(new Response(stream));
    expect(await (await gateway()).gatewayAvailability(context())).toMatchObject({ reason: "catalog-unavailable" });
    expect(cancel).toHaveBeenCalledOnce();
  });
  it("rejects oversized announced catalogs without consuming their body", async () => {
    const cancel = vi.fn();
    mockFetch.mockResolvedValue(new Response(new ReadableStream({ cancel }), {
      headers: { "content-length": String(2 * 1024 * 1024 + 1) },
    }));
    expect(await (await gateway()).gatewayAvailability(context())).toMatchObject({ reason: "catalog-unavailable" });
    expect(cancel).toHaveBeenCalledOnce();
  });
});

describe("single-attempt bounded and abortable multimodal requests", () => {
  it("posts exactly the approved model/image/schema payload and returns unknown chat JSON", async () => {
    const result = await (await gateway()).invokeGateway(context(), params);
    expect(result).toEqual(chat);
    expect(postCalls()).toHaveLength(1);
    const [url, init] = postCalls()[0];
    expect(url).toBe(COMPLETIONS_URL);
    expect(init).toMatchObject({ method: "POST", redirect: "error", headers: {
      "content-type": "application/json", authorization: `Bearer ${TEST_KEY}`,
    } });
    expect(init?.signal).toBeInstanceOf(AbortSignal);
    const payload = JSON.parse(String(init?.body));
    expect(payload).toEqual({
      model: MODEL_ID, messages: params.messages, response_format: params.response_format,
      max_tokens: 4096, stream: false, tool_choice: "none", reasoning: { effort: "minimal" },
    });
    expect(JSON.stringify(payload)).not.toMatch(/synthetic-|apiKey|authorization/);
    expect(payload.tools).toBeUndefined();
  });
  it.each([
    { reasoning_options: undefined },
    { reasoning_options: { effort: ["low", "medium", "high"] } },
    { reasoning_options: { effort: "minimal" } },
    { supported_parameters: ["response_format", "structured_outputs", "max_tokens", "tool_choice"] },
  ])("omits reasoning unless minimal effort is explicitly advertised: %j", async override => {
    catalogResponse({ ...validModel, ...override });
    await (await gateway()).invokeGateway(context(), params);
    expect(JSON.parse(String(postCalls()[0][1]?.body))).not.toHaveProperty("reasoning");
  });
  it.each([401, 402, 429, 500, 503])("retains only HTTP %s and never retries or logs upstream bodies", async status => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const errorLog = vi.spyOn(console, "error").mockImplementation(() => {});
    const info = vi.spyOn(console, "info").mockImplementation(() => {});
    const log = vi.spyOn(console, "log").mockImplementation(() => {});
    const cancel = vi.fn();
    mockFetch.mockImplementation(async url => String(url) === CATALOG_URL
      ? json({ data: [validModel] })
      : new Response(new ReadableStream<Uint8Array>({
          start(controller) { controller.enqueue(new TextEncoder().encode(`upstream-secret ${TEST_KEY} imageDataUrl`)); },
          cancel,
        }), { status }));
    const error = await (await gateway()).invokeGateway(context(), params).catch(error => error);
    expectSafeError(error, status);
    expect(postCalls()).toHaveLength(1);
    expect(cancel).toHaveBeenCalledOnce();
    expect(warn).not.toHaveBeenCalled();
    expect(errorLog).not.toHaveBeenCalled();
    expect(info).not.toHaveBeenCalled();
    expect(log).not.toHaveBeenCalled();
  });
  it.each([
    { error: { message: `upstream-secret ${TEST_KEY}` }, choices: chat.choices },
    { error: null }, null, [], "invalid chat",
  ])("rejects success-status error envelopes/malformed bodies without leaking them: %j", async body => {
    mockFetch.mockImplementation(async url => String(url) === CATALOG_URL ? json({ data: [validModel] }) : json(body));
    expectSafeError(await (await gateway()).invokeGateway(context(), params).catch(error => error), 502);
    expect(postCalls()).toHaveLength(1);
  });
  it("leaves completion/refusal/schema validation to the parent's strict parser", async () => {
    const unaccepted = { choices: [{ finish_reason: "length", message: { content: "{incomplete" } }] };
    mockFetch.mockImplementation(async url => String(url) === CATALOG_URL ? json({ data: [validModel] }) : json(unaccepted));
    expect(await (await gateway()).invokeGateway(context(), params)).toEqual(unaccepted);
  });
  it("sanitizes network exceptions and does not retry", async () => {
    mockFetch.mockImplementation(async url => {
      if (String(url) === CATALOG_URL) return json({ data: [validModel] });
      throw new Error(`upstream-secret ${TEST_KEY} ${TEST_OIDC}`);
    });
    expectSafeError(await (await gateway()).invokeGateway(context(), params).catch(error => error), 502);
    expect(postCalls()).toHaveLength(1);
  });
  it("rejects non-JSON completion bodies safely", async () => {
    mockFetch.mockImplementation(async url => String(url) === CATALOG_URL ? json({ data: [validModel] }) : new Response(`upstream-secret ${TEST_KEY}`));
    expectSafeError(await (await gateway()).invokeGateway(context(), params).catch(error => error), 502);
  });
  it("caps completion body bytes and cancels the body stream", async () => {
    const cancel = vi.fn();
    mockFetch.mockImplementation(async url => String(url) === CATALOG_URL
      ? json({ data: [validModel] })
      : new Response(new ReadableStream<Uint8Array>({
          start(controller) { controller.enqueue(new Uint8Array(256 * 1024 + 1)); },
          cancel,
        })));
    expectSafeError(await (await gateway()).invokeGateway(context(), params).catch(error => error), 502);
    expect(cancel).toHaveBeenCalledOnce();
    expect(postCalls()).toHaveLength(1);
  });
  it("aborts the actual POST after 40 seconds, with no billing-cancellation claim or retry", async () => {
    const timeout = fakeTimeoutSignals();
    abortableFetch();
    const pending = (await gateway()).invokeGateway(context(), params).catch(error => error);
    await vi.advanceTimersByTimeAsync(40_000);
    expectSafeError(await pending, 504);
    expect(timeout).toHaveBeenCalledWith(40_000);
    expect(postCalls()).toHaveLength(1);
    expect(postCalls()[0][1]?.signal?.aborted).toBe(true);
    expect((await pending).message).not.toMatch(/billing|refund|cancel/i);
  });
  it("aborts a stalled response-body read at the invocation deadline", async () => {
    fakeTimeoutSignals();
    const cancel = vi.fn();
    mockFetch.mockImplementation(async url => String(url) === CATALOG_URL
      ? json({ data: [validModel] })
      : new Response(new ReadableStream<Uint8Array>({ cancel })));
    const pending = (await gateway()).invokeGateway(context(), params).catch(error => error);
    await vi.advanceTimersByTimeAsync(40_000);
    expectSafeError(await pending, 504);
    expect(cancel).toHaveBeenCalledOnce();
    expect(postCalls()[0][1]?.signal?.aborted).toBe(true);
  });
  it("propagates an explicit cancellation signal into fetch without retrying", async () => {
    abortableFetch();
    const controller = new AbortController();
    const pending = (await gateway()).invokeGateway(context(), { ...params, signal: controller.signal }).catch(error => error);
    await vi.waitFor(() => expect(postCalls()).toHaveLength(1));
    controller.abort(new Error(`upstream-secret ${TEST_KEY}`));
    expectSafeError(await pending, 504);
    expect(postCalls()[0][1]?.signal?.aborted).toBe(true);
    expect(postCalls()).toHaveLength(1);
  });
  it("never starts work for a previously aborted caller", async () => {
    const controller = new AbortController();
    controller.abort();
    expectSafeError(await (await gateway()).invokeGateway(context(), { ...params, signal: controller.signal }).catch(error => error), 504);
    expect(mockFetch).not.toHaveBeenCalled();
  });
  it.each([
    undefined,
    { type: "json_object" },
    { type: "json_schema", json_schema: { ...params.response_format.json_schema, strict: false } },
    { type: "json_schema", json_schema: { ...params.response_format.json_schema, schema: null } },
  ])("rejects missing/non-strict schema formats before any POST: %j", async format => {
    expectSafeError(await (await gateway()).invokeGateway(context(), { ...params, response_format: format } as GatewayInvokeParams).catch(error => error), 400);
    expect(postCalls()).toHaveLength(0);
  });
  it.each([0, 200, 999, NaN, Infinity])("normalizes invalid public error statuses: %j", async status => {
    const { GatewayProviderError } = await gateway();
    expectSafeError(new GatewayProviderError(status), 502);
  });
});
