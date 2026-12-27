// The price of the dollar and the country risk on each day, and the inflation
// of each year and each month, from ArgentinaDatos (https://argentinadatos.com).

import { DAY, extendTo, monthOf, monthStart, type Month, type Point } from "./chart";
import { chainInflation, type Inflation, type PriceIndex } from "./price-index";
import { areClose, fetchJson, type Quote } from "./rates";
import type { DollarType } from "../data/rates";

export const DOLLAR_HISTORY_URL = "https://api.argentinadatos.com/v1/cotizaciones/dolares";
export const dollarPricesUrl = (id: DollarType) => `${DOLLAR_HISTORY_URL}/${id}`;
export const YEARLY_INFLATION_URL = "https://api.argentinadatos.com/v1/finanzas/indices/inflacionInteranual";
export const MONTHLY_INFLATION_URL = "https://api.argentinadatos.com/v1/finanzas/indices/inflacion";
export const COUNTRY_RISK_URL = "https://api.argentinadatos.com/v1/finanzas/indices/riesgo-pais";
export const DEPOSIT_RATES_URL = "https://api.argentinadatos.com/v1/finanzas/tasas/depositos30Dias";

/** The price of a dollar type on a day. `value` is the "venta" one: what it costs. */
export interface DollarPoint extends Point {
  /** The "compra" price: what someone who sells the dollar gets. */
  buy?: number;
}

/** The prices of each day, oldest first, keyed by `casa`: oficial, blue... */
export type DollarHistory = Map<string, DollarPoint[]>;

/**
 * ArgentinaDatos repeats an old price of the wholesale dollar for weeks,
 * which in December 2023 hid a devaluation of 118%. That one comes from the
 * Central Bank: fetchWholesaleDollar() in central-bank.ts.
 */
const WHOLESALE = "mayorista";

/** The dollars whose prices come from here. */
export type HistoryDollar = Exclude<DollarType, typeof WHOLESALE>;

export const isDay = (value: unknown): value is string =>
  typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value) && !Number.isNaN(Date.parse(value));

/** Who answers, for the errors. */
const SOURCE = "ArgentinaDatos";

const rows = (data: unknown, source = SOURCE): Record<string, unknown>[] => {
  if (!Array.isArray(data) || data.length === 0) {
    throw new Error(`${source} returned an unexpected response`);
  }
  return data.filter((row) => typeof row === "object" && row !== null);
};

const isPositive = (value: unknown): value is number =>
  typeof value === "number" && Number.isFinite(value) && value > 0;

const byTime = (a: Point, b: Point) => a.time - b.time;

/**
 * Turns [{"casa":"blue","compra":1685,"venta":1705,"fecha":"2026-12-23"}, ...]
 * into one series per dollar type, without the wholesale one.
 */
export function parseDollarHistory(data: unknown): DollarHistory {
  const history: DollarHistory = new Map();
  for (const { casa, fecha, compra, venta } of rows(data)) {
    if (typeof casa !== "string" || casa === WHOLESALE || !isDay(fecha) || !isPositive(venta)) continue;
    const points = history.get(casa) ?? [];
    points.push({ time: Date.parse(fecha), value: venta, ...(isPositive(compra) && { buy: compra }) });
    history.set(casa, points);
  }
  if (history.size === 0) throw new Error("ArgentinaDatos returned no dollar prices");
  for (const points of history.values()) points.sort(byTime);
  return history;
}

/** Turns [{"valor":791,"fecha":"2026-12-24"}, ...] into a series. */
export function parseSeries(data: unknown, source = SOURCE): Point[] {
  const points = rows(data, source).flatMap(({ fecha, valor }) =>
    isDay(fecha) && isPositive(valor) ? [{ time: Date.parse(fecha), value: valor }] : [],
  );
  if (points.length === 0) throw new Error(`${source} returned an empty series`);
  return points.sort(byTime);
}

/** Reads [{"fecha":"2026-11-30","valor":1.5}, ...], oldest first. */
export function parseInflation(data: unknown, source = SOURCE): Inflation[] {
  const months = new Map<Month, number>();
  for (const { fecha, valor } of rows(data, source)) {
    // Prices can go down, but not to less than nothing.
    if (!isDay(fecha) || typeof valor !== "number" || !Number.isFinite(valor) || valor <= -100) continue;
    months.set(monthOf(Date.parse(fecha)), valor);
  }
  if (months.size === 0) throw new Error(`${source} returned no inflation`);
  return [...months].map(([month, value]) => ({ month, value })).sort((a, b) => a.month - b.month);
}

/**
 * Keeps the last month of each year from a series where every month has
 * the inflation of the twelve that end in it. It is December, except in
 * the current year.
 */
export const parseYearlyInflation = (data: unknown): Inflation[] =>
  parseInflation(data).filter(({ month }, i, months) => {
    const next = months[i + 1];
    return !next || Math.floor(next.month / 12) > Math.floor(month / 12);
  });

/** The inflation of each month. If one is missing, the series starts after it. */
export function parseMonthlyInflation(data: unknown): Inflation[] {
  const months = parseInflation(data);
  const gap = months.findLastIndex(({ month }, i) => i > 0 && month - months[i - 1].month > 1);
  return months.slice(Math.max(gap, 0));
}

/** The whole history is about 200 KB, so it gets more time than the quotes. */
const TIMEOUT_MS = 30_000;

export interface Options {
  /** Skips the copy in the browser, for a second attempt after a failure. */
  retry?: boolean;
  fetchFn?: typeof fetch;
}

/** Requests on their way, by URL and use of the cache. */
const pending = new Map<string, Promise<unknown>>();

/** Asks for a URL once, even if two charts that open together need it. */
function shareJson(url: string, fetchFn: typeof fetch, cache: RequestCache): Promise<unknown> {
  const key = `${cache} ${url}`;
  let request = pending.get(key);
  if (!request) {
    request = fetchJson(url, fetchFn, { cache, signal: AbortSignal.timeout(TIMEOUT_MS) }).finally(() =>
      pending.delete(key),
    );
    pending.set(key, request);
  }
  return request;
}

/**
 * Asks for a series, but first looks at the copy the browser kept from an
 * earlier visit. These series change once a day or once a month, and
 * ArgentinaDatos asks not to repeat the same request more than every few
 * hours, while its responses expire in a minute. Those of the Central Bank
 * do not say when they expire.
 */
export async function fetchSeries<T>(
  url: string,
  parse: (data: unknown) => T,
  isCurrent: (series: T) => boolean,
  { retry = false, fetchFn = fetch }: Options,
): Promise<T> {
  const request = async (cache: RequestCache) => parse(await shareJson(url, fetchFn, cache));

  if (retry) return request("reload");
  // Any copy, even an expired one, or a normal request if there is none.
  const saved = await request("force-cache");
  if (isCurrent(saved)) return saved;
  // An old copy is still better than an error.
  return request("default").catch(() => saved);
}

/** Last day with a price of any dollar type. */
export const lastDay = (history: ReadonlyMap<string, readonly Point[]>): number =>
  Math.max(...[...history.values()].map((points) => points[points.length - 1].time));

/** The day of a moment in Buenos Aires, at UTC-3. */
const dayOf = (time: number) => Math.floor((time - DAY / 8) / DAY) * DAY;

/** The last day that is over there. */
const yesterday = () => dayOf(Date.now()) - DAY;

/** Some days before today, without counting Saturdays and Sundays. */
export function weekdaysAgo(count: number): number {
  let day = dayOf(Date.now());
  for (let left = count; left > 0; ) {
    day -= DAY;
    if (![0, 6].includes(new Date(day).getUTCDay())) left--;
  }
  return day;
}

/**
 * Leaves out the days with a wrong price. The MEP dollar costs almost what
 * it pays. Both prices were only far apart from December 24, 2026, when the
 * source had it 16% too high for days. This does not work for the others:
 * the ones of the CCL were far apart in October 2023, and right.
 *
 * It goes after fetchSeries(): a copy that ends in a wrong day is not old.
 */
const withoutErrors = (id: string, points: DollarPoint[]): DollarPoint[] =>
  id === "bolsa" ? points.filter(({ value, buy }) => buy === undefined || areClose(value, buy)) : points;

/** Every dollar type but the wholesale one. The price of each day is added when it ends. */
export async function fetchDollarHistory(options: Options = {}): Promise<DollarHistory> {
  const isCurrent = (history: DollarHistory) => lastDay(history) >= yesterday();
  const history = await fetchSeries(DOLLAR_HISTORY_URL, parseDollarHistory, isCurrent, options);
  return new Map([...history].map(([id, points]) => [id, withoutErrors(id, points)]));
}

/** The same for a single dollar type, which is a tenth of the size. */
export async function fetchDollarPrices(id: HistoryDollar, options: Options = {}): Promise<DollarPoint[]> {
  const parse = (data: unknown) => {
    const points = parseDollarHistory(data).get(id);
    if (!points) throw new Error(`ArgentinaDatos returned no prices of the dollar "${id}"`);
    return points;
  };
  const isCurrent = (points: DollarPoint[]) => points[points.length - 1].time >= yesterday();
  return withoutErrors(id, await fetchSeries(dollarPricesUrl(id), parse, isCurrent, options));
}

/**
 * Adds the wholesale dollar, which comes from another source, and ends every
 * series on the last day of the others. A market that closed repeats its last
 * price, and the one of today waits: the others get it when the day ends.
 */
export function withWholesale(history: DollarHistory, wholesale: readonly Point[] | null): DollarHistory {
  const end = lastDay(history);
  const all = new Map(history);
  if (wholesale) all.set(WHOLESALE, wholesale.filter(({ time }) => time <= end));
  return new Map([...all].map(([id, points]) => [id, extendTo(points, end)]));
}

/** Ends a series with the current price, which takes the place of the one of its day. */
export function withQuote(points: readonly Point[], quote: Quote | undefined): Point[] {
  if (!quote?.sell || !quote.updatedAt) return [...points];
  const time = dayOf(quote.updatedAt.getTime());
  // On a day without a new quote, the series may already go further.
  if (points.some((point) => point.time > time)) return [...points];
  return [...points.filter((point) => point.time < time), { time, value: quote.sell }];
}

/**
 * The country risk of each day, in points of the index. Since 2025 the
 * source adds no values on weekends, when the markets are closed.
 */
export const fetchCountryRisk = (options: Options = {}): Promise<Point[]> =>
  fetchSeries(
    COUNTRY_RISK_URL,
    parseSeries,
    (points) => points[points.length - 1].time >= weekdaysAgo(1),
    options,
  );

/**
 * What banks pay on average for deposits in pesos of 30 days. It is the
 * yearly rate, as a fraction: 0.2244 is 22,44%. The Central Bank publishes
 * it some days later, and a copy that lacks a few of them does as well.
 */
export const fetchDepositRates = (options: Options = {}): Promise<Point[]> =>
  fetchSeries(
    DEPOSIT_RATES_URL,
    parseSeries,
    (points) => points[points.length - 1].time >= yesterday() - 7 * DAY,
    options,
  );

/**
 * Whether the inflation of a month is still the last one. The INDEC
 * publishes it around the middle of the next month.
 */
const isLastPublished = (month: Month) => Date.now() - monthStart(month + 1) < 40 * DAY;

const endsInLastPublished = (series: Inflation[]) => isLastPublished(series[series.length - 1].month);

export const fetchYearlyInflation = (options: Options = {}): Promise<Inflation[]> =>
  fetchSeries(YEARLY_INFLATION_URL, parseYearlyInflation, endsInLastPublished, options);

/** The inflation of the twelve months that end in each month, not only in December. */
export const fetchTwelveMonthInflation = (options: Options = {}): Promise<Inflation[]> =>
  fetchSeries(YEARLY_INFLATION_URL, (data) => parseInflation(data), endsInLastPublished, options);

export const fetchMonthlyInflation = (options: Options = {}): Promise<Inflation[]> =>
  fetchSeries(MONTHLY_INFLATION_URL, parseMonthlyInflation, endsInLastPublished, options);

export const fetchPriceIndex = async (options: Options = {}): Promise<PriceIndex> =>
  chainInflation(await fetchMonthlyInflation(options));
