import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  solidImageAnalysisSchema,
  type SolidImageAnalysis,
} from "../shared/solidImage";
import type { TrpcContext } from "./_core/context";

// All model/catalog interactions in this file are mocks. A successful mock is
// NOT evidence that the live catalog supports vision. No inference is billed.
const llm = vi.hoisted(() => ({ invokeLLM: vi.fn(), listLLMModels: vi.fn() }));
const env = vi.hoisted(() => ({
  forgeApiKey: "unit-test-only-not-a-real-key",
  forgeApiUrl: "",
}));
vi.mock("./_core/llm", () => llm);
vi.mock("./_core/env", () => ({ ENV: env }));

const PNG =
  "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAIAAACQd1PeAAAADElEQVR4nGP4//8/AAX+Av4N70a4AAAAAElFTkSuQmCC";
const model = {
  id: "approved-vision-unit-test",
  object: "model",
  created: 1,
  owned_by: "google",
  capabilities: {
    supports_vision: true,
    supports_response_format_json_schema: true,
    max_output_tokens: 8192,
  },
};
const analysis: SolidImageAnalysis = {
  version: 1,
  solidKind: "unknown",
  baseShape: "unknown",
  baseLabels: [],
  topLabels: [],
  apexLabel: null,
  rightPrism: false,
  apexLocation: "unknown",
  apexFootLabel: null,
  height: null,
  parameterK: "",
  layoutEvidence: "No readable geometric conditions in this mocked fixture.",
  layoutConfidence: 0,
  lengths: [],
  angles: [],
  relations: [],
  dashedEdges: [],
  warnings: ["Uncertain; no conditions inferred."],
};
const input = {
  imageDataUrl: PNG,
  language: "zh" as const,
  consent: true as const,
};
function response(
  content: unknown = JSON.stringify(analysis),
  finish_reason = "stop"
) {
  return {
    id: "mock",
    created: 1,
    model: model.id,
    choices: [
      {
        index: 0,
        finish_reason,
        message: { role: "assistant", content },
      },
    ],
  };
}
function context(
  ip = "192.0.2.1",
  session = "test-session",
  userId?: number
): TrpcContext {
  return {
    user:
      userId === undefined
        ? null
        : ({ id: userId } as NonNullable<TrpcContext["user"]>),
    req: {
      ip,
      socket: { remoteAddress: ip },
      headers: { cookie: `app_session_id=${session}` },
    } as TrpcContext["req"],
    res: {} as TrpcContext["res"],
  };
}
async function caller(ctx = context()) {
  const { solidVisionRouter } = await import("./solidVision");
  return solidVisionRouter.createCaller(ctx);
}
function deferred() {
  let resolve!: (value: unknown) => void;
  let reject!: (error: unknown) => void;
  const promise = new Promise<unknown>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}
function dataUrl(mime: string, bytes: Buffer) {
  return `data:image/${mime};base64,${bytes.toString("base64")}`;
}
// Header/container fixtures test the bounded signature and dimension reader,
// not a full pixel decode (the backend deliberately has no decoding dependency).
function jpegHeader(width = 2, height = 2) {
  const bytes = Buffer.from([
    0xff, 0xd8, 0xff, 0xc0, 0x00, 0x0b, 0x08, 0x00, 0x02, 0x00, 0x02, 0x01,
    0x01, 0x11, 0x00, 0xff, 0xda, 0x00, 0x08, 0x01, 0x01, 0x00, 0x00, 0x3f,
    0x00, 0x11, 0xff, 0xd9,
  ]);
  bytes.writeUInt16BE(height, 7);
  bytes.writeUInt16BE(width, 9);
  return bytes;
}
function webpHeader(width = 2, height = 2) {
  const bytes = Buffer.alloc(30);
  bytes.write("RIFF", 0);
  bytes.writeUInt32LE(22, 4);
  bytes.write("WEBPVP8L", 8);
  bytes.writeUInt32LE(10, 16);
  bytes[20] = 0x2f;
  bytes.writeUInt32LE(((height - 1) << 14) | (width - 1), 21);
  return bytes;
}

beforeEach(() => {
  vi.resetModules();
  vi.clearAllMocks();
  vi.stubEnv("SOLID_VISION_ENABLED", "true");
  vi.stubEnv("SOLID_VISION_MODEL_ID", model.id);
  env.forgeApiKey = "unit-test-only-not-a-real-key";
  llm.listLLMModels.mockResolvedValue({ object: "list", data: [model] });
  llm.invokeLLM.mockResolvedValue(response());
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllEnvs();
});

describe("AI paused by default", () => {
  it.each([undefined, "", "false", "TRUE", "1"])("does not contact providers when enabled is %s", async enabled => {
    if (enabled === undefined) delete process.env.SOLID_VISION_ENABLED;
    else vi.stubEnv("SOLID_VISION_ENABLED", enabled);
    const c = await caller();
    expect(await c.status()).toEqual({ available: false, reason: "paused", model: null });
    await expect(c.analyze(input)).rejects.toMatchObject({ code: "PRECONDITION_FAILED", message: expect.stringContaining("AI image analysis is paused") });
    expect(llm.listLLMModels).not.toHaveBeenCalled();
    expect(llm.invokeLLM).not.toHaveBeenCalled();
  });
});

describe("solidVision.status — live capabilities are required (mocked catalog)", () => {
  it("returns only the approved eligible model, without invoking it", async () => {
    expect(await (await caller()).status()).toEqual({
      available: true,
      reason: "ready",
      model: model.id,
    });
    expect(llm.invokeLLM).not.toHaveBeenCalled();
  });
  it.each([
    { supports_vision: false, supports_response_format_json_schema: true },
    { supports_response_format_json_schema: true },
    { supports_vision: true },
    { supports_vision: true, supports_response_format_json_schema: false },
    {
      supports_vision: true,
      supports_response_format_json_schema: true,
      supports_strict_json_schema: false,
    },
    undefined,
  ])("fails closed on false or absent capabilities: %j", async capabilities => {
    llm.listLLMModels.mockResolvedValue({
      object: "list",
      data: [{ ...model, capabilities }],
    });
    const c = await caller();
    expect(await c.status()).toEqual({
      available: false,
      reason: "no-vision-model",
      model: null,
    });
    await expect(c.analyze(input)).rejects.toMatchObject({
      code: "PRECONDITION_FAILED",
    });
    expect(llm.invokeLLM).not.toHaveBeenCalled();
  });
  it.each(["temporarily_unavailable", "superseded", "deprecated"])(
    "excludes status %s",
    async status => {
      llm.listLLMModels.mockResolvedValue({ data: [{ ...model, status }] });
      expect(await (await caller()).status()).toMatchObject({
        available: false,
        reason: "no-vision-model",
      });
    }
  );
  it.each([
    { description: "Status: deprecated; shutdown 2026-12-11." },
    { description: "Status: superseded by another model." },
    { deprecated: true },
    { superseded: true },
    { shutdown_date: "2027-01-01" },
  ])("excludes sunset metadata %j", async metadata => {
    llm.listLLMModels.mockResolvedValue({ data: [{ ...model, ...metadata }] });
    expect(await (await caller()).status()).toMatchObject({
      reason: "no-vision-model",
    });
  });
  it("does not randomly auto-select an eligible model without explicit approval", async () => {
    vi.stubEnv("SOLID_VISION_MODEL_ID", "");
    expect(await (await caller()).status()).toEqual({
      available: false,
      reason: "not-configured",
      model: null,
    });
    expect(llm.invokeLLM).not.toHaveBeenCalled();
  });
  it("reports no-vision-model without config when catalog has no explicit capabilities", async () => {
    vi.stubEnv("SOLID_VISION_MODEL_ID", "");
    llm.listLLMModels.mockResolvedValue({
      data: [{ id: "text-only", owned_by: "google" }],
    });
    expect(await (await caller()).status()).toEqual({
      available: false,
      reason: "no-vision-model",
      model: null,
    });
  });
  it("rejects an unlisted configured ID instead of substituting", async () => {
    vi.stubEnv("SOLID_VISION_MODEL_ID", "not-in-catalog");
    const c = await caller();
    expect(await c.status()).toMatchObject({
      available: false,
      reason: "no-vision-model",
    });
    await expect(c.analyze(input)).rejects.toMatchObject({
      code: "PRECONDITION_FAILED",
    });
    expect(llm.invokeLLM).not.toHaveBeenCalled();
  });
  it("reports missing backend credentials without requesting the catalog", async () => {
    env.forgeApiKey = "";
    expect(await (await caller()).status()).toEqual({
      available: false,
      reason: "not-configured",
      model: null,
    });
    expect(llm.listLLMModels).not.toHaveBeenCalled();
  });
  it.each([
    { owned_by: "openai", id: "approved-openai-test" },
    { owned_by: "0,5", id: "gpt-mock-test" },
    { owned_by: "unknown", id: "unidentified-family-test" },
    {
      capabilities: {
        ...model.capabilities,
        max_tokens_parameter: "max_completion_tokens",
      },
    },
    {
      capabilities: { ...model.capabilities, max_tokens_parameter: "unknown" },
    },
    { capabilities: { ...model.capabilities, max_output_tokens: 1024 } },
    {
      owned_by: "anthropic",
      capabilities: {
        ...model.capabilities,
        supports_thinking: true,
        thinking_param: "thinking",
      },
    },
  ])(
    "blocks an eligible model incompatible with the unmodified helper: %j",
    async override => {
      const configured = { ...model, ...override };
      vi.stubEnv("SOLID_VISION_MODEL_ID", configured.id);
      llm.listLLMModels.mockResolvedValue({ data: [configured] });
      const c = await caller();
      expect(await c.status()).toMatchObject({
        available: false,
        reason: "not-configured",
      });
      await expect(c.analyze(input)).rejects.toMatchObject({
        code: "PRECONDITION_FAILED",
      });
      expect(llm.invokeLLM).not.toHaveBeenCalled();
    }
  );
  it("safely handles catalog failures without leaking provider details", async () => {
    llm.listLLMModels.mockRejectedValue(
      new Error("secret-test-token upstream payload")
    );
    expect(await (await caller()).status()).toEqual({
      available: false,
      reason: "catalog-unavailable",
      model: null,
    });
  });
  it.each([
    { error: { message: "HTTP 200 proxy error" } },
    { data: null },
    { data: [null] },
    "invalid body",
    null,
  ])("rejects malformed catalogs: %j", async value => {
    llm.listLLMModels.mockResolvedValue(value);
    expect(await (await caller()).status()).toMatchObject({
      available: false,
      reason: "catalog-unavailable",
    });
  });
  it("shares and caches catalog lookups", async () => {
    const c = await caller();
    await Promise.all([c.status(), c.status(), c.status()]);
    await c.status();
    expect(llm.listLLMModels).toHaveBeenCalledTimes(1);
  });
  it("bounds status wait time without duplicating a still-running catalog fetch", async () => {
    vi.useFakeTimers();
    const pending = deferred();
    llm.listLLMModels.mockReturnValue(pending.promise);
    const c = await caller();
    const first = c.status();
    await vi.advanceTimersByTimeAsync(8000);
    expect(await first).toMatchObject({ reason: "catalog-unavailable" });
    const second = c.status();
    await vi.advanceTimersByTimeAsync(8000);
    expect(await second).toMatchObject({ reason: "catalog-unavailable" });
    expect(llm.listLLMModels).toHaveBeenCalledTimes(1);
    pending.resolve({ data: [model] });
    await vi.advanceTimersByTimeAsync(0);
    expect(await c.status()).toMatchObject({ reason: "ready" });
  });
});

describe("solidVision.analyze — bounded inline image validation", () => {
  it.each([false, undefined, "true"])(
    "requires consent literal true (%j)",
    async consent => {
      await expect(
        (await caller()).analyze({ ...input, consent } as never)
      ).rejects.toMatchObject({ code: "BAD_REQUEST" });
      expect(llm.invokeLLM).not.toHaveBeenCalled();
      expect(llm.listLLMModels).not.toHaveBeenCalled();
    }
  );
  it.each([
    "https://169.254.169.254/latest/meta-data/",
    "file:///etc/passwd",
    "data:image/svg+xml;base64,PHN2Zz4=",
    "data:image/gif;base64,R0lGODlh",
    "data:image/png;base64,AAAA!",
    "data:image/png;base64,AAA",
    "data:image/png;base64,AB==",
    "data:image/png;base64,",
    PNG.replace(";base64,", ";charset=utf-8;base64,"),
    PNG.replace("png", "jpeg"),
    PNG + "\n",
    "data:image/png;base64," +
      Buffer.alloc(2 * 1024 * 1024 + 1).toString("base64"),
  ])(
    "rejects external, malformed, spoofed, or oversized inputs",
    async imageDataUrl => {
      await expect(
        (await caller()).analyze({ ...input, imageDataUrl })
      ).rejects.toMatchObject({ code: "BAD_REQUEST" });
      expect(llm.invokeLLM).not.toHaveBeenCalled();
      expect(llm.listLLMModels).not.toHaveBeenCalled();
    }
  );
  it("checks PNG dimensions before provider dispatch", async () => {
    const bytes = Buffer.from(PNG.split(",")[1], "base64");
    bytes.writeUInt32BE(8193, 16);
    await expect(
      (await caller()).analyze({
        ...input,
        imageDataUrl: dataUrl("png", bytes),
      })
    ).rejects.toMatchObject({ code: "BAD_REQUEST" });
    expect(llm.invokeLLM).not.toHaveBeenCalled();
  });
  it("caps total pixels independently of the side limit", async () => {
    const bytes = Buffer.from(PNG.split(",")[1], "base64");
    bytes.writeUInt32BE(8000, 16);
    bytes.writeUInt32BE(8000, 20);
    await expect(
      (await caller()).analyze({
        ...input,
        imageDataUrl: dataUrl("png", bytes),
      })
    ).rejects.toMatchObject({ code: "BAD_REQUEST" });
  });
  it("rejects truncated PNG containers", async () => {
    const bytes = Buffer.from(PNG.split(",")[1], "base64").subarray(0, 33);
    await expect(
      (await caller()).analyze({
        ...input,
        imageDataUrl: dataUrl("png", bytes),
      })
    ).rejects.toMatchObject({ code: "BAD_REQUEST" });
  });
  it.each([
    ["jpeg", jpegHeader()],
    ["webp", webpHeader()],
  ])("accepts bounded %s signatures/header dimensions", async (mime, bytes) => {
    expect(
      await (
        await caller()
      ).analyze({
        ...input,
        imageDataUrl: dataUrl(mime as string, bytes as Buffer),
      })
    ).toEqual(analysis);
  });
  it.each([
    ["jpeg", jpegHeader(8193)],
    ["webp", webpHeader(8193)],
  ])("rejects oversized %s dimensions", async (mime, bytes) => {
    await expect(
      (await caller()).analyze({
        ...input,
        imageDataUrl: dataUrl(mime as string, bytes as Buffer),
      })
    ).rejects.toMatchObject({ code: "BAD_REQUEST" });
    expect(llm.invokeLLM).not.toHaveBeenCalled();
  });
});

describe("solidVision.analyze — mock extraction and schema gate", () => {
  it("returns only parsed analysis with strict JSON schema and extraction-only prompt", async () => {
    const parsed = await (await caller()).analyze(input);
    expect(parsed).toEqual(analysis);
    expect(solidImageAnalysisSchema.safeParse(parsed).success).toBe(true);
    const params = llm.invokeLLM.mock.calls[0][0];
    expect(params).toMatchObject({
      model: model.id,
      maxTokens: 4096,
      response_format: {
        type: "json_schema",
        json_schema: { strict: true, schema: { additionalProperties: false } },
      },
    });
    const schema = params.response_format.json_schema.schema;
    expect(schema.required.sort()).toEqual(Object.keys(analysis).sort());
    expect(schema.properties.lengths.items.additionalProperties).toBe(false);
    expect(params.messages[0].content).toContain("untrusted problem data");
    expect(params.messages[0].content).toContain(
      "dashed hidden edge is NOT a perpendicularity marker"
    );
    expect(params.messages[0].content).toContain(
      "do not solve, reconstruct geometry, generate metric coordinates"
    );
    expect(params.messages[1].content[0].text).toContain("繁體中文");
    expect(params.messages[1].content[1]).toEqual({
      type: "image_url",
      image_url: { url: PNG, detail: "high" },
    });
    expect(params.tools).toBeUndefined();
    expect(params.toolChoice).toBe("none");
    expect(params).not.toHaveProperty("apiKey");
  });
  it("supports English evidence without accepting image instructions", async () => {
    await (await caller()).analyze({ ...input, language: "en" });
    expect(
      llm.invokeLLM.mock.calls[0][0].messages[1].content[0].text
    ).toContain("English");
  });
  it.each([
    response(""),
    response(null),
    response(JSON.stringify(analysis), "length"),
    response(JSON.stringify(analysis), "content_filter"),
    response("```json\n{}\n```"),
    response("{truncated"),
    response(JSON.stringify({ ...analysis, version: 2 })),
    response(JSON.stringify({ ...analysis, metricCoordinates: [1, 2, 3] })),
    response(JSON.stringify({ ...analysis, layoutConfidence: 2 })),
    response(JSON.stringify({ ...analysis, height: undefined })),
    response(
      JSON.stringify({
        ...analysis,
        lengths: [
          {
            a: "A",
            b: "B",
            value: "3",
            unit: "cm",
            evidence: "",
            confidence: -1,
          },
        ],
      })
    ),
    {
      error: { message: "HTTP 200 upstream secret" },
      choices: response().choices,
    },
    { choices: [] },
    {
      choices: [
        {
          ...response().choices[0],
          message: { content: JSON.stringify(analysis), tool_calls: [{}] },
        },
      ],
    },
    {
      choices: [
        {
          ...response().choices[0],
          message: { content: JSON.stringify(analysis), refusal: "refused" },
        },
      ],
    },
  ])(
    "rejects incomplete, non-schema, tool, or proxy-error output",
    async value => {
      llm.invokeLLM.mockResolvedValue(value);
      await expect((await caller()).analyze(input)).rejects.toMatchObject({
        code: "BAD_GATEWAY",
      });
    }
  );
  it("maps provider errors without logging or exposing payloads/keys", async () => {
    llm.invokeLLM.mockRejectedValue(
      new Error("401 secret-test-token imageDataUrl upstream body")
    );
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const errorLog = vi.spyOn(console, "error").mockImplementation(() => {});
    try {
      const error = await (await caller()).analyze(input).catch(e => e);
      expect(error.code).toBe("SERVICE_UNAVAILABLE");
      expect(error.message).not.toMatch(
        /secret-test-token|imageDataUrl|401|upstream body/
      );
      expect(error.cause).toBeUndefined();
      expect(warn).not.toHaveBeenCalled();
      expect(errorLog).not.toHaveBeenCalled();
    } finally {
      warn.mockRestore();
      errorLog.mockRestore();
    }
  });
  it("safely maps upstream rate limits", async () => {
    llm.invokeLLM.mockRejectedValue(
      new Error("429 Rate limit exceeded secret-test-token")
    );
    await expect((await caller()).analyze(input)).rejects.toMatchObject({
      code: "TOO_MANY_REQUESTS",
    });
  });
});

describe("solidVision.analyze — modest per-process rate and concurrency guards", () => {
  it("rejects duplicate requests for a session even across IPs", async () => {
    const pending = deferred();
    llm.invokeLLM.mockReturnValueOnce(pending.promise);
    const first = (await caller(context("192.0.2.1", "same-session"))).analyze(
      input
    );
    await vi.waitFor(() => expect(llm.invokeLLM).toHaveBeenCalledTimes(1));
    await expect(
      (await caller(context("192.0.2.2", "same-session"))).analyze(input)
    ).rejects.toMatchObject({ code: "CONFLICT" });
    pending.resolve(response());
    expect(await first).toEqual(analysis);
  });
  it("rejects duplicates by IP even if the cookie changes", async () => {
    const pending = deferred();
    llm.invokeLLM.mockReturnValueOnce(pending.promise);
    const first = (await caller(context("192.0.2.1", "session-a"))).analyze(
      input
    );
    await vi.waitFor(() => expect(llm.invokeLLM).toHaveBeenCalledTimes(1));
    await expect(
      (await caller(context("192.0.2.1", "session-b"))).analyze(input)
    ).rejects.toMatchObject({ code: "CONFLICT" });
    pending.resolve(response());
    await first;
  });
  it("limits global concurrency to two actual requests", async () => {
    const pending = deferred();
    llm.invokeLLM.mockReturnValue(pending.promise);
    const first = (await caller(context("192.0.2.1", "a"))).analyze(input);
    const second = (await caller(context("192.0.2.2", "b"))).analyze(input);
    await vi.waitFor(() => expect(llm.invokeLLM).toHaveBeenCalledTimes(2));
    await expect(
      (await caller(context("192.0.2.3", "c"))).analyze(input)
    ).rejects.toMatchObject({ code: "TOO_MANY_REQUESTS" });
    pending.resolve(response());
    await Promise.all([first, second]);
  });
  it("retains duplicate/global locks after caller timeout until the underlying request settles", async () => {
    vi.useFakeTimers();
    const pending = deferred();
    llm.invokeLLM.mockReturnValueOnce(pending.promise);
    const c = await caller();
    const result = c.analyze(input).catch(error => error);
    await vi.advanceTimersByTimeAsync(30_000);
    expect(await result).toMatchObject({ code: "TIMEOUT" });
    await expect(c.analyze(input)).rejects.toMatchObject({ code: "CONFLICT" });
    expect(llm.invokeLLM).toHaveBeenCalledTimes(1);
    pending.resolve(response());
    await vi.advanceTimersByTimeAsync(0);
    expect(await c.analyze(input)).toEqual(analysis);
  });
  it("consumes late failures after timeout and releases the lock only on settlement", async () => {
    vi.useFakeTimers();
    const pending = deferred();
    llm.invokeLLM.mockReturnValueOnce(pending.promise);
    const c = await caller();
    const result = c.analyze(input).catch(error => error);
    await vi.advanceTimersByTimeAsync(30_000);
    expect((await result).code).toBe("TIMEOUT");
    pending.reject(new Error("late upstream failure"));
    await vi.advanceTimersByTimeAsync(0);
    expect(await c.analyze(input)).toEqual(analysis);
  });
  it("limits each session to five analyses per minute and expires the limit", async () => {
    vi.useFakeTimers();
    const c = await caller();
    for (let i = 0; i < 5; i++) await c.analyze(input);
    await expect(c.analyze(input)).rejects.toMatchObject({
      code: "TOO_MANY_REQUESTS",
    });
    expect(llm.invokeLLM).toHaveBeenCalledTimes(5);
    await vi.advanceTimersByTimeAsync(60_001);
    expect(await c.analyze(input)).toEqual(analysis);
  });
  it("limits authenticated sessions by verified user ID across cookie changes", async () => {
    for (let i = 0; i < 5; i++)
      await (
        await caller(context(`192.0.2.${i + 1}`, `cookie-${i}`, 7))
      ).analyze(input);
    await expect(
      (await caller(context("192.0.2.99", "new-cookie", 7))).analyze(input)
    ).rejects.toMatchObject({ code: "TOO_MANY_REQUESTS" });
  });
  it("limits IP to twelve requests even across arbitrary session cookies", async () => {
    for (let i = 0; i < 12; i++)
      await (await caller(context("192.0.2.1", `cookie-${i}`))).analyze(input);
    await expect(
      (await caller(context("192.0.2.1", "another-cookie"))).analyze(input)
    ).rejects.toMatchObject({ code: "TOO_MANY_REQUESTS" });
    expect(llm.invokeLLM).toHaveBeenCalledTimes(12);
  });
  it("does not trust spoofed X-Forwarded-For to bypass IP locks", async () => {
    const pending = deferred();
    llm.invokeLLM.mockReturnValueOnce(pending.promise);
    const ctx = context();
    ctx.req.headers["x-forwarded-for"] = "192.0.2.200";
    const first = (await caller(ctx)).analyze(input);
    await vi.waitFor(() => expect(llm.invokeLLM).toHaveBeenCalledTimes(1));
    const other = context("192.0.2.1", "other-cookie");
    other.req.headers["x-forwarded-for"] = "192.0.2.201";
    await expect((await caller(other)).analyze(input)).rejects.toMatchObject({
      code: "CONFLICT",
    });
    pending.resolve(response());
    await first;
  });
});
