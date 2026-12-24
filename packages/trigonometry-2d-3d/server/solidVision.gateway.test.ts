import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { TrpcContext } from "./_core/context";

// Mock-only contract tests, not image-recognition accuracy measurements.
const gateway = vi.hoisted(() => ({ gatewayAvailability: vi.fn(), invokeGateway: vi.fn() }));
const builtin = vi.hoisted(() => ({ invokeLLM: vi.fn(), listLLMModels: vi.fn() }));
vi.mock("./_core/llm", () => builtin);
vi.mock("./_core/env", () => ({ ENV: { forgeApiKey: "mock-not-used", forgeApiUrl: "" } }));
vi.mock("./visionGateway", () => ({
  ...gateway,
  isGatewayConfigured: () => Boolean(process.env.SOLID_VISION_GATEWAY_MODEL_ID?.trim()),
  GatewayProviderError: class GatewayProviderError extends Error {
    constructor(public readonly status: number) { super(`AI Gateway failed (${status}).`); }
  },
}));
const PNG = "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAIAAACQd1PeAAAADElEQVR4nGP4//8/AAX+Av4N70a4AAAAAElFTkSuQmCC";
const candidate = {
  version: 1, solidKind: "unknown", baseShape: "unknown", baseLabels: [], topLabels: [],
  apexLabel: null, rightPrism: false, apexLocation: "unknown", apexFootLabel: null,
  height: null, parameterK: "", layoutEvidence: "No marked conditions", layoutConfidence: 0,
  lengths: [], angles: [], relations: [], dashedEdges: [], warnings: ["Unclear image"],
};
const input = { imageDataUrl: PNG, language: "zh" as const, consent: true as const };
const ctx = {
  user: null,
  req: { ip: "192.0.2.50", headers: { "x-vercel-oidc-token": "mock-token" }, socket: { remoteAddress: "192.0.2.50" } },
  res: {},
} as unknown as TrpcContext;
const response = (data = candidate) => ({ choices: [{ finish_reason: "stop", message: { content: JSON.stringify(data) } }] });
async function caller() { return (await import("./solidVision")).solidVisionRouter.createCaller(ctx); }
beforeEach(() => {
  vi.resetModules(); vi.clearAllMocks();
  vi.stubEnv("SOLID_VISION_ENABLED", "true");
  vi.stubEnv("SOLID_VISION_GATEWAY_MODEL_ID", "google/gemini-3-flash");
  gateway.gatewayAvailability.mockResolvedValue({ available: true, reason: "ready", model: "google/gemini-3-flash" });
  gateway.invokeGateway.mockResolvedValue(response());
});
afterEach(() => { vi.unstubAllEnvs(); });

describe("configured Vercel image gateway integration", () => {
  it("pauses before gateway catalog or inference despite configured credentials", async () => {
    delete process.env.SOLID_VISION_ENABLED;
    const c = await caller();
    expect(await c.status()).toEqual({ available: false, reason: "paused", model: null });
    await expect(c.analyze(input)).rejects.toMatchObject({ code: "PRECONDITION_FAILED" });
    expect(gateway.gatewayAvailability).not.toHaveBeenCalled();
    expect(gateway.invokeGateway).not.toHaveBeenCalled();
    expect(builtin.listLLMModels).not.toHaveBeenCalled();
    expect(builtin.invokeLLM).not.toHaveBeenCalled();
  });
  it("reports the selected gateway without invoking a model or using Manus credentials", async () => {
    expect(await (await caller()).status()).toEqual({ available: true, reason: "ready", model: "google/gemini-3-flash" });
    expect(gateway.gatewayAvailability).toHaveBeenCalledWith(ctx);
    expect(gateway.invokeGateway).not.toHaveBeenCalled();
    expect(builtin.listLLMModels).not.toHaveBeenCalled();
  });
  it.each(["not-configured", "no-vision-model", "catalog-unavailable"])("does not fall back when gateway is %s", async reason => {
    gateway.gatewayAvailability.mockResolvedValue({ available: false, reason, model: null });
    await expect((await caller()).analyze(input)).rejects.toMatchObject({ code: "PRECONDITION_FAILED" });
    expect(gateway.invokeGateway).not.toHaveBeenCalled();
    expect(builtin.invokeLLM).not.toHaveBeenCalled();
    expect(builtin.listLLMModels).not.toHaveBeenCalled();
  });
  it("sends validated inline pixels and coordinate-free strict extraction schema", async () => {
    expect(await (await caller()).analyze(input)).toEqual(candidate);
    const [context, params] = gateway.invokeGateway.mock.calls[0];
    expect(context).toBe(ctx);
    expect(params.model).toBe("google/gemini-3-flash");
    expect(params.messages[1].content[1]).toEqual({ type: "image_url", image_url: { url: PNG, detail: "high" } });
    expect(params.messages[0].content).toContain("standalone plane triangle");
    expect(params.messages[0].content).toContain("never quietly omit essential constraints");
    expect(params.response_format.json_schema.strict).toBe(true);
    expect(params.response_format.json_schema.schema.additionalProperties).toBe(false);
    expect(JSON.stringify(params.response_format.json_schema.schema)).not.toContain('"coordinates"');
    expect(builtin.invokeLLM).not.toHaveBeenCalled();
  });
  it("requires explicit consent before forwarding pixels", async () => {
    await expect((await caller()).analyze({ ...input, consent: false } as never)).rejects.toMatchObject({ code: "BAD_REQUEST" });
    expect(gateway.invokeGateway).not.toHaveBeenCalled();
  });
  it("rejects external URLs before forwarding", async () => {
    await expect((await caller()).analyze({ ...input, imageDataUrl: "https://example.com/private.jpg" })).rejects.toMatchObject({ code: "BAD_REQUEST" });
    expect(gateway.invokeGateway).not.toHaveBeenCalled();
  });
  it("does not accept a truncated or invalid provider result", async () => {
    gateway.invokeGateway.mockResolvedValue({ choices: [{ finish_reason: "length", message: { content: JSON.stringify(candidate) } }] });
    await expect((await caller()).analyze(input)).rejects.toMatchObject({ code: "BAD_GATEWAY" });
  });
  it("explains an exhausted hard budget without retries or automatic recharge", async () => {
    const { GatewayProviderError } = await import("./visionGateway");
    gateway.invokeGateway.mockRejectedValue(new GatewayProviderError(402));
    await expect((await caller()).analyze(input)).rejects.toMatchObject({ code: "PRECONDITION_FAILED", message: expect.stringContaining("no automatic top-up") });
    expect(gateway.invokeGateway).toHaveBeenCalledTimes(1);
    expect(builtin.invokeLLM).not.toHaveBeenCalled();
  });
  it("does not expose provider errors or trigger a Manus login for gateway auth failures", async () => {
    gateway.invokeGateway.mockRejectedValue(new Error("401 internal private token and image content"));
    try { await (await caller()).analyze(input); throw new Error("Expected rejection"); }
    catch (error) {
      expect(error).toMatchObject({ code: "SERVICE_UNAVAILABLE" });
      expect((error as Error).message).not.toMatch(/private|token|image content/);
    }
  });
});
