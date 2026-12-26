// The accounts of the national government and the GDP of each year, from the
// open data of the Ministry of Economy (https://datos.gob.ar/series/). The
// GDP is the one of the INDEC.

import { DAY } from "./chart";
import { fetchSeries, isDay, type Options } from "./history";

const SOURCE = "The Ministry of Economy";

const seriesUrl = (...ids: string[]) =>
  `https://apis.datos.gob.ar/series/api/series/?ids=${ids.join(",")}&metadata=none&limit=1000`;

type Row = [day: string, ...values: unknown[]];

/**
 * Reads {"data":[["2025-01-01", null, 1453819, ...], ...]}: each row has the
 * first day of a period, and its values in the order of the URL.
 */
function rowsOf(data: unknown): Row[] {
  const rows = (data as { data?: unknown } | null)?.data;
  if (!Array.isArray(rows)) throw new Error(`${SOURCE} returned an unexpected response`);
  return rows
    .filter((row): row is Row => Array.isArray(row) && isDay(row[0]))
    .sort(([a], [b]) => a.localeCompare(b));
}

const yearOf = (day: string) => Number(day.slice(0, 4));

const isNumber = (value: unknown): value is number => typeof value === "number" && Number.isFinite(value);

/** Whether a series has the last year that is over. It is added some months after it ends. */
const hasLastYear = (years: { year: number }[]) => years[years.length - 1].year >= new Date().getUTCFullYear() - 1;

/** What was left, or missing, in a year, as a percentage of the GDP. */
export interface Budget {
  year: number;
  /** After paying the interest of the debt. A loan is not income. */
  balance: number;
  /** Before paying it. */
  primary: number;
}

/**
 * All in millions of pesos of each year. The accounts changed their method
 * in 2007 and in 2015, so each result comes in three parts that do not
 * overlap. The GDP has the current method since 2004, and the one before it.
 */
export const BUDGET_URL = seriesUrl(
  ...["379.1_RESULTADO_006__23_58", "379.2_RESULTADO_014__23_28", "379.3_RESULTADO_017__18_83"],
  ...["379.1_SUPERAVIT_006__28_89", "379.2_SUPERAVIT_014__28_63", "379.3_SUPERAVIT_017__23_25"],
  ...["4.3_OGP_2004_A_17", "2.3_OGP_1993_A_17"],
);

export function parseBudget(data: unknown): Budget[] {
  const years = rowsOf(data).flatMap(([day, ...values]): Budget[] => {
    const balance = values.slice(0, 3).find(isNumber);
    const primary = values.slice(3, 6).find(isNumber);
    const gdp = values.slice(6).find(isNumber);
    if (balance === undefined || primary === undefined || !gdp) return [];
    const share = (value: number) => (value * 100) / gdp;
    return [{ year: yearOf(day), balance: share(balance), primary: share(primary) }];
  });
  if (years.length === 0) throw new Error(`${SOURCE} returned no budget results`);
  return years;
}

/** The result of each whole year since 1993. */
export const fetchBudget = (options: Options = {}): Promise<Budget[]> =>
  fetchSeries(BUDGET_URL, parseBudget, hasLastYear, options);

/** How much the economy grew in a year. */
export interface Growth {
  year: number;
  /** How many quarters of the year it covers: four, except in the current one. */
  quarters: number;
  /** Change of the GDP without inflation, in percent, from the same quarters of the year before. */
  growth: number;
  /** The GDP in millions of dollars, at the official rate of the year, and in dollars per person. */
  dollars?: number;
  perPerson?: number;
}

/** The GDP at the prices of 2004 and of 1993, in dollars and per person. */
export const GDP_URL = seriesUrl(
  "9.1_PP2_2004_A_16",
  "2.1_OGP_1993_A_17",
  "9.1_PDPC_2004_A_30",
  "9.1_PPCDC_2004_A_33",
);

/** The one at the prices of 2004 for each quarter, to know how the current year is going. */
export const QUARTERS_URL = seriesUrl("9.2_PP2_2004_T_16");

const change = (now: number, before: number) => (now * 100) / before - 100;

/** Two years are only compared at the same prices, so 2004 is the last one with those of 1993. */
export function parseGrowth(data: unknown): Growth[] {
  const rows = rowsOf(data);
  const years = rows.slice(1).flatMap(([day, ...values], i): Growth[] => {
    const [previousDay, ...before] = rows[i];
    const base = [0, 1].find((prices) => isNumber(values[prices]) && isNumber(before[prices]));
    if (base === undefined || yearOf(day) - yearOf(previousDay) !== 1) return [];
    const [dollars, perPerson] = values.slice(2);
    return [
      {
        year: yearOf(day),
        quarters: 4,
        growth: change(values[base] as number, before[base] as number),
        ...(isNumber(dollars) && isNumber(perPerson) && { dollars, perPerson }),
      },
    ];
  });
  if (years.length === 0) throw new Error(`${SOURCE} returned no GDP`);
  return years;
}

/** A quarter as a number: how many passed since the year zero. */
type Quarter = number;

export function parseQuarters(data: unknown): Map<Quarter, number> {
  const quarters = new Map<Quarter, number>();
  for (const [day, value] of rowsOf(data)) {
    if (isNumber(value) && value > 0) quarters.set(yearOf(day) * 4 + Math.floor((Number(day.slice(5, 7)) - 1) / 3), value);
  }
  if (quarters.size === 0) throw new Error(`${SOURCE} returned no quarters`);
  return quarters;
}

/** Adds the years that only have quarters, each one against the same quarters of the year before. */
export function withQuarters(years: readonly Growth[], quarters: ReadonlyMap<Quarter, number>): Growth[] {
  const all = [...years];
  for (let year = years[years.length - 1].year + 1; quarters.has(year * 4); year++) {
    let count = 0;
    let [now, before] = [0, 0];
    for (; count < 4; count++) {
      const [value, old] = [quarters.get(year * 4 + count), quarters.get((year - 1) * 4 + count)];
      if (value === undefined || old === undefined) break;
      now += value;
      before += old;
    }
    if (count === 0) break;
    all.push({ year, quarters: count, growth: change(now, before) });
  }
  return all;
}

/** The first day after a quarter. */
const quarterEnd = (quarter: Quarter) => Date.UTC(Math.floor(quarter / 4), (quarter % 4) * 3 + 3);

/** The growth of each year since 1994, with what is known of the current one. */
export async function fetchGrowth(options: Options = {}): Promise<Growth[]> {
  const [years, quarters] = await Promise.all([
    fetchSeries(GDP_URL, parseGrowth, hasLastYear, options),
    fetchSeries(
      QUARTERS_URL,
      parseQuarters,
      // The INDEC publishes a quarter about 80 days after it ends.
      (known) => Date.now() - quarterEnd(Math.max(...known.keys()) + 1) < 80 * DAY,
      options,
    ),
  ]);
  return withQuarters(years, quarters);
}
