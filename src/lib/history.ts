// The price of the dollar and the country risk on each day, and the inflation
// of each year and each month, from ArgentinaDatos (https://argentinadatos.com).

import { DAY, monthOf, monthStart, type Month, type Point } from "./chart";
import { lastMonth, type PriceIndex } from "./price-index";
import { fetchJson } from "./rates";

export const DOLLAR_HISTORY_URL = "https://api.argentinadatos.com/v1/cotizaciones/dolares";
export const INFLATION_URL = "https://api.argentinadatos.com/v1/finanzas/indices/inflacionInteranual";
export const MONTHLY_INFLATION_URL = "https://api.argentinadatos.com/v1/finanzas/indices/inflacion";
export const COUNTRY_RISK_URL = "https://api.argentinadatos.com/v1/finanzas/indices/riesgo-pais";

/** "Venta" price of each day, oldest first, keyed by `casa`: oficial, blue... */
export type DollarHistory = Map<string, Point[]>;

export interface YearInflation {
  year: number;
  /** Last month of the twelve that `value` covers. 12, except in the current year. */
  month: number;
  /** How much prices went up in those twelve months, in percent. */
  value: number;
}

/**
 * Days when ArgentinaDatos repeats an old price, first and last included.
 * The wholesale rate of the Central Bank was 22% higher in the first
 * stretch and 118% in the second, which hides the devaluation of December
 * 13, 2023. The chart leaves them out.
 */
const STALE_DAYS: Record<string, [from: string, to: string][]> = {
  mayorista: [
    ["2023-09-08", "2023-09-12"],
    ["2023-12-13", "2024-01-10"],
  ],
};

const isStale = (id: string, day: string) =>
  STALE_DAYS[id]?.some(([from, to]) => day >= from && day <= to) ?? false;

const isDay = (value: unknown): value is string =>
  typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value) && !Number.isNaN(Date.parse(value));

const rows = (data: unknown): Record<string, unknown>[] => {
  if (!Array.isArray(data) || data.length === 0) {
    throw new Error("ArgentinaDatos returned an unexpected response");
  }
  return data.filter((row) => typeof row === "object" && row !== null);
};

const isPositive = (value: unknown): value is number =>
  typeof value === "number" && Number.isFinite(value) && value > 0;

const byTime = (a: Point, b: Point) => a.time - b.time;

/** Turns [{"casa":"blue","venta":1705,"fecha":"2026-12-23"}, ...] into one series per dollar type. */
export function parseDollarHistory(data: unknown): DollarHistory {
  const history: DollarHistory = new Map();
  for (const { casa, fecha, venta } of rows(data)) {
    if (typeof casa !== "string" || !isDay(fecha) || isStale(casa, fecha) || !isPositive(venta)) continue;
    const points = history.get(casa) ?? [];
    points.push({ time: Date.parse(fecha), value: venta });
    history.set(casa, points);
  }
  if (history.size === 0) throw new Error("ArgentinaDatos returned no dollar prices");
  for (const points of history.values()) points.sort(byTime);
  return history;
}

/** Turns [{"valor":791,"fecha":"2026-12-24"}, ...] into a series, in points of the index. */
export function parseCountryRisk(data: unknown): Point[] {
  const points = rows(data).flatMap(({ fecha, valor }) =>
    isDay(fecha) && isPositive(valor) ? [{ time: Date.parse(fecha), value: valor }] : [],
  );
  if (points.length === 0) throw new Error("ArgentinaDatos returned no country risk");
  return points.sort(byTime);
}

/**
 * Keeps the last month of each year from [{"fecha":"2025-12-31","valor":31.5}, ...],
 * where every month has the inflation of the twelve that end in it.
 */
export function parseInflation(data: unknown): YearInflation[] {
  const years = new Map<number, YearInflation>();
  for (const { fecha, valor } of rows(data)) {
    if (!isDay(fecha) || typeof valor !== "number" || !Number.isFinite(valor)) continue;
    const [year, month] = fecha.split("-").map(Number);
    if (month > (years.get(year)?.month ?? 0)) years.set(year, { year, month, value: valor });
  }
  if (years.size === 0) throw new Error("ArgentinaDatos returned no inflation");
  return [...years.values()].sort((a, b) => a.year - b.year);
}

/**
 * Chains the inflation of each month, from [{"fecha":"2026-11-30","valor":1.5}, ...],
 * into levels of prices. A missing month would hide its inflation, so the
 * levels start after it.
 */
export function parsePriceIndex(data: unknown): PriceIndex {
  const inflation = new Map<Month, number>();
  for (const { fecha, valor } of rows(data)) {
    if (!isDay(fecha) || typeof valor !== "number" || !Number.isFinite(valor) || valor <= -100) continue;
    inflation.set(monthOf(Date.parse(fecha)), valor);
  }
  if (inflation.size === 0) throw new Error("ArgentinaDatos returned no monthly inflation");

  const last = Math.max(...inflation.keys());
  let first = last;
  while (inflation.has(first - 1)) first--;
  const levels = [1];
  for (let month = first + 1; month <= last; month++) {
    levels.push(levels[levels.length - 1] * (1 + (inflation.get(month) ?? 0) / 100));
  }
  return { first, levels };
}

/** The whole history is about 200 KB, so it gets more time than the quotes. */
const TIMEOUT_MS = 30_000;

interface Options {
  /** Skips the copy in the browser, for a second attempt after a failure. */
  retry?: boolean;
  fetchFn?: typeof fetch;
}

/**
 * Asks for a series, but first looks at the copy the browser kept from an
 * earlier visit. These series change once a day or once a month, and
 * ArgentinaDatos asks not to repeat the same request more than every few
 * hours, while its responses expire in a minute.
 */
async function fetchSeries<T>(
  url: string,
  parse: (data: unknown) => T,
  isCurrent: (series: T) => boolean,
  { retry = false, fetchFn = fetch }: Options,
): Promise<T> {
  const request = async (cache: RequestCache) =>
    parse(await fetchJson(url, fetchFn, { cache, signal: AbortSignal.timeout(TIMEOUT_MS) }));

  if (retry) return request("reload");
  // Any copy, even an expired one, or a normal request if there is none.
  const saved = await request("force-cache");
  if (isCurrent(saved)) return saved;
  // An old copy is still better than an error.
  return request("default").catch(() => saved);
}

/** Last day with a price of any dollar type. */
export const lastDay = (history: DollarHistory): number =>
  Math.max(...[...history.values()].map((points) => points[points.length - 1].time));

/** The last day that is over in Buenos Aires, at UTC-3. */
const yesterday = () => (Math.floor((Date.now() - DAY / 8) / DAY) - 1) * DAY;

/** The same, without counting Saturdays and Sundays. */
function lastWeekday(): number {
  let day = yesterday();
  while ([0, 6].includes(new Date(day).getUTCDay())) day -= DAY;
  return day;
}

/** The price of each day is added when it ends. */
export const fetchDollarHistory = (options: Options = {}): Promise<DollarHistory> =>
  fetchSeries(DOLLAR_HISTORY_URL, parseDollarHistory, (history) => lastDay(history) >= yesterday(), options);

/** Since 2025 the source adds no values on weekends, when the markets are closed. */
export const fetchCountryRisk = (options: Options = {}): Promise<Point[]> =>
  fetchSeries(
    COUNTRY_RISK_URL,
    parseCountryRisk,
    (points) => points[points.length - 1].time >= lastWeekday(),
    options,
  );

/**
 * Whether the inflation of a month is still the last one. The INDEC
 * publishes it around the middle of the next month.
 */
const isLastPublished = (month: Month) => Date.now() - monthStart(month + 1) < 40 * DAY;

export const fetchInflation = (options: Options = {}): Promise<YearInflation[]> =>
  fetchSeries(
    INFLATION_URL,
    parseInflation,
    (years) => {
      const { year, month } = years[years.length - 1];
      return isLastPublished(monthOf(Date.UTC(year, month - 1)));
    },
    options,
  );

export const fetchPriceIndex = (options: Options = {}): Promise<PriceIndex> =>
  fetchSeries(MONTHLY_INFLATION_URL, parsePriceIndex, (index) => isLastPublished(lastMonth(index)), options);
