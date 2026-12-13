import { FALLBACK_TWD_PER_UNIT } from "./settlement";
import type { FxQuote } from "./hub-public";

const TTL_MS = 15 * 60 * 1000;

let cache: { at: number; data: FxQuote } | null = null;

function fallback(): FxQuote {
  return { eur: FALLBACK_TWD_PER_UNIT.EUR, isk: FALLBACK_TWD_PER_UNIT.ISK, source: "fallback" };
}

async function readJson<T>(url: string): Promise<T> {
  const response = await fetch(url, { cache: "no-store", signal: AbortSignal.timeout(4000) });
  if (!response.ok) throw new Error(`fx ${response.status}`);
  return (await response.json()) as T;
}

async function loadFx(): Promise<FxQuote> {
  try {
    const data = await readJson<{ result?: string; rates?: Record<string, number> }>("https://open.er-api.com/v6/latest/TWD");
    const eur = data.rates?.EUR;
    const isk = data.rates?.ISK;
    if (data.result === "success" && eur && isk) {
      return { eur: 1 / eur, isk: 1 / isk, source: "live" };
    }
  } catch {
    // Try the second public source below.
  }
  const [eur, isk] = await Promise.all([
    readJson<{ rates?: { TWD?: number } }>("https://api.frankfurter.app/latest?from=EUR&to=TWD"),
    readJson<{ rates?: { TWD?: number } }>("https://api.frankfurter.app/latest?from=ISK&to=TWD"),
  ]);
  if (!eur.rates?.TWD || !isk.rates?.TWD) throw new Error("fx missing");
  return { eur: eur.rates.TWD, isk: isk.rates.TWD, source: "live" };
}

export async function getLiveFx(): Promise<FxQuote> {
  const now = Date.now();
  if (cache && now - cache.at < TTL_MS) return cache.data;
  try {
    const fresh = await loadFx();
    if (!Number.isFinite(fresh.eur) || !Number.isFinite(fresh.isk) || fresh.eur <= 0 || fresh.isk <= 0) throw new Error("fx bad");
    cache = { at: now, data: fresh };
    return fresh;
  } catch {
    return cache?.data ?? fallback();
  }
}
