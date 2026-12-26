// Fetching and parsing quotes from DolarAPI (https://dolarapi.com), and
// the European Central Bank rates that Frankfurter serves
// (https://frankfurter.dev) for the currencies DolarAPI does not have.

import { ECB_CURRENCIES } from "../data/rates";

export const DOLLARS_URL = "https://dolarapi.com/v1/dolares";
export const CURRENCIES_URL = "https://dolarapi.com/v1/cotizaciones";
export const ECB_URL = `https://api.frankfurter.dev/v1/latest?base=USD&symbols=${ECB_CURRENCIES.map(({ id }) => id).join(",")}`;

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

/** ECB reference rates: how many units of each currency one US dollar buys. */
export interface EcbRates {
  /** Business day the ECB published the rates, as "2026-12-04". */
  date: string | null;
  /** Keyed by ISO code: GBP, PLN... Always greater than zero. */
  perDollar: Map<string, number>;
}

export interface Rates {
  /** Keyed by `casa`: oficial, blue, bolsa, contadoconliqui... */
  dollars: QuoteMap;
  /** Keyed by `moneda`: USD, EUR, BRL, UYU, CLP. */
  currencies: QuoteMap;
  /** null until the ECB rates load. */
  ecb: EcbRates | null;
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

/**
 * Turns a Frankfurter response, such as
 * {"base":"USD","date":"2026-12-04","rates":{"PLN":4.1191}}, into ECB rates.
 */
export function parseEcbRates(data: unknown): EcbRates {
  const { base, date, rates } = (data ?? {}) as Record<string, unknown>;
  if (base !== "USD" || typeof rates !== "object" || rates === null) {
    throw new Error("Frankfurter returned an unexpected response");
  }
  const perDollar = new Map<string, number>();
  for (const [code, value] of Object.entries(rates)) {
    const rate = toNumber(value);
    if (rate !== null && rate > 0) perDollar.set(code, rate);
  }
  return {
    date: typeof date === "string" && /^\d{4}-\d{2}-\d{2}$/.test(date) ? date : null,
    perDollar,
  };
}

/**
 * Price in pesos of a currency the ECB prices in dollars: what a dollar of
 * the given type costs, divided by the units of the currency it buys.
 */
export function crossQuote(rates: Rates, currency: string, dollar: string): Quote | undefined {
  const usd = rates.dollars.get(dollar);
  const perDollar = rates.ecb?.perDollar.get(currency);
  if (!usd || perDollar === undefined) return undefined;
  const divide = (price: number | null) => (price === null ? null : price / perDollar);
  return { buy: divide(usd.buy), sell: divide(usd.sell), updatedAt: usd.updatedAt };
}

/** The quote a `data-quote` attribute points to, see quoteKey(). */
export function quoteByKey(rates: Rates, key: string): Quote | undefined {
  const [source, id = "", dollar = ""] = key.split(":");
  if (source === "dollar") return rates.dollars.get(id);
  if (source === "currency") return rates.currencies.get(id);
  if (source === "ecb") return crossQuote(rates, id, dollar);
  return undefined;
}

/**
 * Most recent `fechaActualizacion` among the DolarAPI quotes, or null. The
 * ECB date is left out: it is a day, with no time.
 */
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

export async function fetchJson(
  url: string,
  fetchFn: typeof fetch,
  options: RequestInit = {},
): Promise<unknown> {
  const response = await fetchFn(url, { signal: AbortSignal.timeout(TIMEOUT_MS), ...options });
  if (!response.ok) {
    throw new Error(`${new URL(url).host} responded ${response.status} for ${url}`);
  }
  return response.json();
}

export interface FetchResult {
  /** null when the request failed. */
  dollars: QuoteMap | null;
  /** null when the request failed. */
  currencies: QuoteMap | null;
  /** null when the request failed. */
  ecb: EcbRates | null;
  errors: unknown[];
}

/** The quotes of the dollars alone. Throws if they do not arrive. */
export const fetchDollars = async (fetchFn: typeof fetch = fetch): Promise<QuoteMap> =>
  parseQuotes(await fetchJson(DOLLARS_URL, fetchFn), "casa");

/**
 * Fetches the three sources in parallel. One failing does not hide the
 * others: its result comes back as null and its error is in `errors`.
 *
 * The ECB publishes one rate per business day, and Frankfurter lets the
 * browser cache it for a day, so most refreshes do not reach its server.
 */
export async function fetchRates(fetchFn: typeof fetch = fetch): Promise<FetchResult> {
  const [dollars, currencies, ecb] = await Promise.allSettled([
    fetchDollars(fetchFn),
    fetchJson(CURRENCIES_URL, fetchFn).then((data) => parseQuotes(data, "moneda")),
    fetchJson(ECB_URL, fetchFn).then(parseEcbRates),
  ]);
  const value = <T>(result: PromiseSettledResult<T>): T | null =>
    result.status === "fulfilled" ? result.value : null;
  return {
    dollars: value(dollars),
    currencies: value(currencies),
    ecb: value(ecb),
    errors: [dollars, currencies, ecb]
      .filter((result) => result.status === "rejected")
      .map((result) => result.reason),
  };
}

const OUTDATED = "No se pudieron actualizar las cotizaciones. Se muestran los últimos datos obtenidos.";
const NOTHING = "No se pudieron cargar las cotizaciones. Revisá tu conexión y probá de nuevo.";

/** Message for the status banner when fetchDollars() fails. */
export const dollarsFailureMessage = (rates: Rates): string => (rates.dollars.size > 0 ? OUTDATED : NOTHING);

/**
 * Message for the status banner after a refresh, or null if everything
 * loaded. `rates` must already include whatever this refresh brought.
 */
export function failureMessage(result: FetchResult, rates: Rates): string | null {
  const dollars = { failed: result.dollars === null, loaded: rates.dollars.size > 0 };
  const currencies = { failed: result.currencies === null, loaded: rates.currencies.size > 0 };
  const ecb = { failed: result.ecb === null, loaded: rates.ecb !== null };
  const failed = [dollars, currencies, ecb].filter((source) => source.failed);

  if (failed.length === 0) return null;
  if (failed.every((source) => source.loaded)) {
    return OUTDATED;
  }
  // Without DolarAPI there is nothing to show: the ECB currencies also
  // need the price of the dollar.
  if (dollars.failed && currencies.failed && !dollars.loaded && !currencies.loaded) {
    return NOTHING;
  }
  return "No se pudieron cargar algunas cotizaciones.";
}
