// Fetching and parsing quotes from DolarAPI (https://dolarapi.com), the
// same dollars from MonedAPI (https://monedapi.ar) to check them, and the
// European Central Bank rates that Frankfurter serves
// (https://frankfurter.dev) for the currencies DolarAPI does not have.

import { DOLLAR_RATES, ECB_CURRENCIES } from "../data/rates";

export const DOLLARS_URL = "https://dolarapi.com/v1/dolares";
export const CHECK_URL = "https://monedapi.ar/api/v2/usd";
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

/** What the second source says about a dollar. */
export interface Check {
  quote: Quote;
  /** What it cost at the end of the day before, if it is known. */
  lastClose: number | null;
}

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

/** The most recent date, or null if there are none. */
function latest(dates: (Date | null)[]): Date | null {
  let last: Date | null = null;
  for (const date of dates) if (date && (!last || date > last)) last = date;
  return last;
}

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

/** MonedAPI confirms its prices every five minutes. After an hour without that, they may be old. */
const CHECK_AGE_MS = 3_600_000;

/** Turns a MonedAPI response into checks keyed by the `casa` of DolarAPI. */
export function parseChecks(data: unknown, now: number): Map<string, Check> {
  if (!Array.isArray(data)) {
    throw new Error("MonedAPI returned an unexpected response");
  }
  const checks = new Map<string, Check>();
  for (const { id, origin } of DOLLAR_RATES) {
    const item = data.find((item) => item?.origin === origin);
    const confirmedAt = toDate(item?.lastScrapedAt);
    if (!confirmedAt || now - confirmedAt.getTime() > CHECK_AGE_MS) continue;
    checks.set(id, {
      quote: { buy: toNumber(item.buy), sell: toNumber(item.sell), updatedAt: toDate(item.updatedAt) },
      lastClose: toNumber(item.change?.referenceValue),
    });
  }
  return checks;
}

/** How many times the higher price is the lower one. */
const ratio = (a: number, b: number) => Math.max(a / b, b / a);

/**
 * Whether two prices can be of the same dollar on the same day: what it
 * costs and what it pays, or what two sources say. From 2024 to 2026 they
 * were at most 8% apart, except on the days when one was wrong.
 */
export const areClose = (a: number, b: number): boolean => a > 0 && b > 0 && ratio(a, b) <= 1.08;

/**
 * Chooses the quote of a dollar between DolarAPI and the second source. It
 * is the first one, unless it is missing or wrong. From December 24, 2026
 * it had the MEP dollar at $ 1.928,80 for days, and it was at $ 1.664,79.
 */
export function pickQuote(quote: Quote | undefined, check: Check | undefined): Quote | undefined {
  if (!check?.quote.sell) return quote;
  if (!quote?.sell) return check.quote;

  const { quote: other, lastClose } = check;
  const agree =
    areClose(quote.sell, check.quote.sell) &&
    (quote.buy === null || other.buy === null || areClose(quote.buy, other.buy));
  if (agree || !lastClose) return quote;

  // One of the two is wrong: the one with the price farthest from the last close.
  const distance = ({ buy, sell }: Quote) =>
    Math.max(...[buy, sell].map((price) => (price === null ? 1 : ratio(price, lastClose))));
  return distance(other) < distance(quote) ? other : quote;
}

/** Dollars of the stock market. While it is open, their prices change all the time. */
const STOCK_MARKET: readonly string[] = ["bolsa", "contadoconliqui"];

/**
 * When the market of a dollar last moved, as far as the second source knows:
 * it dates a price when it changes. DolarAPI gives the current time to the
 * blue, MEP and CCL dollars, even on a Sunday. The other ones have the time
 * of the bank, and the crypto one changes every day.
 */
function lastMove(id: string, checks: ReadonlyMap<string, Check>): Date | null {
  const changedAt = (id: string) => checks.get(id)?.quote.updatedAt ?? null;
  if (STOCK_MARKET.includes(id)) return changedAt(id);
  // The price of the blue one can be the same for days. The stock market
  // tells which was the last one with business.
  const lastClose = latest(STOCK_MARKET.map(changedAt));
  return id === "blue" && lastClose ? latest([lastClose, changedAt(id)]) : null;
}

/** The quote of each dollar after the check. Without a market, it has the date of the last close. */
export function checkDollars(dollars: QuoteMap, checks: ReadonlyMap<string, Check>): QuoteMap {
  const quotes = new Map(dollars);
  for (const { id } of DOLLAR_RATES) {
    const quote = pickQuote(dollars.get(id), checks.get(id));
    if (!quote) continue;
    const movedAt = lastMove(id, checks);
    const isOlder = movedAt && quote.updatedAt && movedAt < quote.updatedAt;
    quotes.set(id, isOlder ? { ...quote, updatedAt: movedAt } : quote);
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
 * Most recent update among the dollars and the currencies, or null. The ECB
 * date is left out: it is a day, with no time.
 */
export const latestUpdate = ({ dollars, currencies }: Rates): Date | null =>
  latest([...dollars.values(), ...currencies.values()].map(({ updatedAt }) => updatedAt));

/** Requests that take longer than this are aborted. */
export const TIMEOUT_MS = 10_000;
/** The check gets less time, because the prices wait for it. */
const CHECK_TIMEOUT_MS = 3_000;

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

const valueOf = <T>(result: PromiseSettledResult<T>): T | null =>
  result.status === "fulfilled" ? result.value : null;

/** The quotes of the dollars alone, checked. One source is enough: it throws if both fail. */
export async function fetchDollars(fetchFn: typeof fetch = fetch): Promise<QuoteMap> {
  const [dollars, checks] = await Promise.allSettled([
    fetchJson(DOLLARS_URL, fetchFn).then((data) => parseQuotes(data, "casa")),
    fetchJson(CHECK_URL, fetchFn, { signal: AbortSignal.timeout(CHECK_TIMEOUT_MS) }).then((data) =>
      parseChecks(data, Date.now()),
    ),
  ]);
  const quotes = checkDollars(valueOf(dollars) ?? new Map(), valueOf(checks) ?? new Map());
  if (dollars.status === "rejected" && quotes.size === 0) throw dollars.reason;
  return quotes;
}

/**
 * Fetches the dollars, the currencies and the ECB rates in parallel. One
 * failing does not hide the others: its result comes back as null and its
 * error is in `errors`.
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
  return {
    dollars: valueOf(dollars),
    currencies: valueOf(currencies),
    ecb: valueOf(ecb),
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
