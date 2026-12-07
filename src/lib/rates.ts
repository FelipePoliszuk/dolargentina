// Fetching and parsing quotes from DolarAPI (https://dolarapi.com).

export const DOLLARS_URL = "https://dolarapi.com/v1/dolares";
export const CURRENCIES_URL = "https://dolarapi.com/v1/cotizaciones";

/**
 * A quote in Argentine pesos. `buy` is the "compra" price (what the
 * exchange pays for one unit) and `sell` is the "venta" price (what it
 * charges). Either can be missing.
 */
export interface Quote {
  buy: number | null;
  sell: number | null;
  updatedAt: Date | null;
}

export type QuoteMap = Map<string, Quote>;

export interface Rates {
  /** Keyed by `casa`: oficial, blue, bolsa, contadoconliqui... */
  dollars: QuoteMap;
  /** Keyed by `moneda`: USD, EUR, BRL, UYU, CLP. */
  currencies: QuoteMap;
}

const toNumber = (value: unknown): number | null =>
  typeof value === "number" && Number.isFinite(value) ? value : null;

const toDate = (value: unknown): Date | null => {
  if (typeof value !== "string") return null;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
};

/** Turns a DolarAPI response into quotes keyed by `casa` or `moneda`. */
export function parseQuotes(data: unknown, key: "casa" | "moneda"): QuoteMap {
  if (!Array.isArray(data)) {
    throw new Error("DolarAPI returned an unexpected response");
  }
  const quotes: QuoteMap = new Map();
  for (const item of data) {
    const id: unknown = item?.[key];
    if (typeof id !== "string") continue;
    quotes.set(id, {
      buy: toNumber(item.compra),
      sell: toNumber(item.venta),
      updatedAt: toDate(item.fechaActualizacion),
    });
  }
  return quotes;
}

/** Most recent `fechaActualizacion` among all quotes, or null. */
export function latestUpdate(rates: Rates): Date | null {
  let latest: Date | null = null;
  for (const map of [rates.dollars, rates.currencies]) {
    for (const { updatedAt } of map.values()) {
      if (updatedAt && (!latest || updatedAt > latest)) latest = updatedAt;
    }
  }
  return latest;
}

/** Requests that take longer than this are aborted. */
export const TIMEOUT_MS = 10_000;

async function fetchJson(url: string, fetchFn: typeof fetch): Promise<unknown> {
  const response = await fetchFn(url, { signal: AbortSignal.timeout(TIMEOUT_MS) });
  if (!response.ok) {
    throw new Error(`DolarAPI responded ${response.status} for ${url}`);
  }
  return response.json();
}

export interface FetchResult {
  /** null when the request failed. */
  dollars: QuoteMap | null;
  /** null when the request failed. */
  currencies: QuoteMap | null;
  errors: unknown[];
}

/**
 * Fetches both endpoints in parallel. One failing does not hide the
 * other: its map comes back as null and its error is in `errors`.
 */
export async function fetchRates(fetchFn: typeof fetch = fetch): Promise<FetchResult> {
  const [dollars, currencies] = await Promise.allSettled([
    fetchJson(DOLLARS_URL, fetchFn).then((data) => parseQuotes(data, "casa")),
    fetchJson(CURRENCIES_URL, fetchFn).then((data) => parseQuotes(data, "moneda")),
  ]);
  return {
    dollars: dollars.status === "fulfilled" ? dollars.value : null,
    currencies: currencies.status === "fulfilled" ? currencies.value : null,
    errors: [dollars, currencies]
      .filter((result) => result.status === "rejected")
      .map((result) => result.reason),
  };
}

/**
 * Message for the status banner after a refresh, or null if everything
 * loaded. `rates` must already include whatever this refresh brought.
 */
export function failureMessage(result: FetchResult, rates: Rates): string | null {
  const failed = [
    result.dollars === null && rates.dollars,
    result.currencies === null && rates.currencies,
  ].filter((map): map is QuoteMap => map !== false);

  if (failed.length === 0) return null;
  if (failed.every((map) => map.size > 0)) {
    return "No se pudieron actualizar las cotizaciones. Se muestran los últimos datos obtenidos.";
  }
  if (failed.length === 2 && rates.dollars.size === 0 && rates.currencies.size === 0) {
    return "No se pudieron cargar las cotizaciones. Revisá tu conexión y probá de nuevo.";
  }
  return "No se pudieron cargar algunas cotizaciones.";
}
