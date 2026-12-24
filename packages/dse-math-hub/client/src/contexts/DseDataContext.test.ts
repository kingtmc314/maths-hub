import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { afterEach, describe, expect, it, vi } from "vitest";
import snapshot from "../data/dseData.json";
import {
  BUNDLED_STATISTICS_SHA256,
  fetchDseStatistics,
  getDseYears,
  isDseData,
  isStatisticsResponse,
  type DseData,
} from "./DseDataContext";

const payload = (data: unknown = snapshot) => ({
  data,
  sha256: BUNDLED_STATISTICS_SHA256,
  updatedAt: "2026-12-07T12:00:00.000Z",
  source: "supabase",
});
const jsonResponse = (data: unknown) =>
  new Response(JSON.stringify(data), {
    status: 200,
    headers: { "Content-Type": "application/json; charset=utf-8" },
  });

afterEach(() => vi.useRealTimers());

describe("full statistics response compatibility", () => {
  it("keeps the exact original bundled file checksum", () => {
    const original = readFileSync(new URL("../data/dseData.json", import.meta.url));
    expect(createHash("sha256").update(original).digest("hex")).toBe(
      BUNDLED_STATISTICS_SHA256
    );
  });

  it("accepts every original section without transformation", () => {
    expect(isDseData(snapshot)).toBe(true);
    expect(isStatisticsResponse(payload())).toBe(true);
  });

  it.each(Object.keys(snapshot))("rejects missing original section %s", section => {
    const data = structuredClone(snapshot) as Record<string, unknown>;
    delete data[section];
    expect(isStatisticsResponse(payload(data))).toBe(false);
  });

  it.each([
    { source: "bundled" },
    { sha256: "not-a-checksum" },
    { updatedAt: "invalid" },
    { data: null },
  ])("rejects invalid metadata or data %j", invalid => {
    expect(isStatisticsResponse({ ...payload(), ...invalid })).toBe(false);
  });

  it("rejects invalid question fields that would crash statistics rendering", () => {
    const data = structuredClone(snapshot);
    data.paper2["2026"][0].A = "52" as unknown as number;
    expect(isDseData(data)).toBe(false);
    data.paper2["2026"][0].A = 52;
    data.paper2["2026"][0].ans = "E";
    expect(isDseData(data)).toBe(false);
  });

  it("accepts new/deleted years and preserves unknown added sections", () => {
    const data: DseData = structuredClone(snapshot);
    delete data.paper1["2026"];
    data.paper1["2027"] = [{ q: "1", full: 5, mean: 1, pct: 20 }];
    data.newSection = { retained: true };
    expect(isDseData(data)).toBe(true);
    expect(getDseYears(data, "paper1")).toContain("2027");
    // Deliberately stale available_years must not resurrect deleted 2026.
    expect(getDseYears(data, "paper1")).not.toContain("2026");
    expect(getDseYears(data, "paper1").at(-1)).toBe("2027");
    expect(data.newSection).toEqual({ retained: true });
  });

  it("accepts intentionally empty question maps for graceful no-data views", () => {
    const data: DseData = structuredClone(snapshot);
    data.paper1 = {};
    expect(isDseData(data)).toBe(true);
    expect(getDseYears(data, "paper1")).toEqual([]);
  });
});

describe("public same-origin statistics fetch", () => {
  it("returns the full API dataset with changed values, not the bundled import", async () => {
    const data: DseData = structuredClone(snapshot);
    data.paper1["2026"][0].pct = 12.345;
    const fetcher = vi.fn().mockResolvedValue(jsonResponse(payload(data)));
    const result = await fetchDseStatistics(new AbortController().signal, 1000, fetcher);
    expect(result.data).toEqual(data);
    expect(result.data).not.toBe(snapshot);
    expect(result.data.paper1["2026"][0].pct).toBe(12.345);
    expect(snapshot.paper1["2026"][0].pct).not.toBe(12.345);
    expect(fetcher).toHaveBeenCalledWith(
      "/api/statistics",
      expect.objectContaining({
        headers: { Accept: "application/json" },
        cache: "no-store",
        credentials: "omit",
        signal: expect.any(AbortSignal),
      })
    );
  });

  it("rejects local static HTML even when status is 200", async () => {
    const fetcher = vi.fn().mockResolvedValue(
      new Response("<!doctype html><html>Vite app</html>", {
        headers: { "Content-Type": "text/html" },
      })
    );
    await expect(
      fetchDseStatistics(new AbortController().signal, 1000, fetcher)
    ).rejects.toThrow("statistics-not-json");
  });

  it.each([404, 500, 503])("rejects unavailable endpoint HTTP %s", async status => {
    const fetcher = vi.fn().mockResolvedValue(new Response("Unavailable", { status }));
    await expect(
      fetchDseStatistics(new AbortController().signal, 1000, fetcher)
    ).rejects.toThrow(`statistics-http-${status}`);
  });

  it("rejects malformed JSON", async () => {
    const fetcher = vi.fn().mockResolvedValue(
      new Response("not json", { headers: { "Content-Type": "application/json" } })
    );
    await expect(
      fetchDseStatistics(new AbortController().signal, 1000, fetcher)
    ).rejects.toThrow();
  });

  it("rejects partial JSON without losing current usable data", async () => {
    const fetcher = vi.fn().mockResolvedValue(jsonResponse(payload({ paper1: {} })));
    await expect(
      fetchDseStatistics(new AbortController().signal, 1000, fetcher)
    ).rejects.toThrow("statistics-invalid-data");
  });

  it("times out and aborts even when the fetch implementation never resolves", async () => {
    vi.useFakeTimers();
    let signal: AbortSignal | undefined;
    const fetcher = vi.fn((_url, options) => {
      signal = options.signal;
      return new Promise<Response>(() => {});
    });
    const request = fetchDseStatistics(new AbortController().signal, 100, fetcher);
    const assertion = expect(request).rejects.toThrow("statistics-timeout");
    await vi.advanceTimersByTimeAsync(100);
    await assertion;
    expect(signal?.aborted).toBe(true);
    expect(vi.getTimerCount()).toBe(0);
  });

  it("aborts a pending request on provider cleanup", async () => {
    const controller = new AbortController();
    let requestSignal: AbortSignal | undefined;
    const fetcher = vi.fn((_url, options) => {
      requestSignal = options.signal;
      return new Promise<Response>(() => {});
    });
    const request = fetchDseStatistics(controller.signal, 1000, fetcher);
    const assertion = expect(request).rejects.toMatchObject({ name: "AbortError" });
    controller.abort();
    await assertion;
    expect(requestSignal?.aborted).toBe(true);
  });

  it("does not fetch when the caller is already aborted", async () => {
    const controller = new AbortController();
    controller.abort();
    const fetcher = vi.fn();
    await expect(fetchDseStatistics(controller.signal, 1000, fetcher)).rejects.toMatchObject({
      name: "AbortError",
    });
    expect(fetcher).not.toHaveBeenCalled();
  });
});
