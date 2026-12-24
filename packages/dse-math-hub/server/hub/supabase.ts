/** Server-only public-data access. No service-role or GitHub token reaches the browser. */
export class HubDataError extends Error {
  constructor(public readonly status: number, message: string) {
    super(message);
  }
}

export async function selectHubRows<T>(table: string, query: URLSearchParams): Promise<T[]> {
  const base = process.env.SUPABASE_URL;
  const key = process.env.SUPABASE_ANON_KEY || process.env.SUPABASE_PUBLISHABLE_KEY;
  if (!base || !key) throw new HubDataError(503, "database-not-configured");
  const url = new URL(`/rest/v1/${table}`, base);
  if (url.protocol !== "https:" || !url.hostname.endsWith(".supabase.co")) {
    throw new HubDataError(503, "invalid-database-host");
  }
  if (!query.has("limit")) throw new HubDataError(500, "missing-query-limit");
  url.search = query.toString();
  const response = await fetch(url, {
    headers: { apikey: key, ...(key.startsWith("eyJ") ? { Authorization: `Bearer ${key}` } : {}) },
    signal: AbortSignal.timeout(15000),
  });
  if (!response.ok) throw new HubDataError(503, "database-unavailable");
  const result: unknown = await response.json();
  if (!Array.isArray(result)) throw new HubDataError(503, "invalid-database-response");
  return result as T[];
}
