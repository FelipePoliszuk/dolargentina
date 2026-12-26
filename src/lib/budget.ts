// Whether the national government spent less or more than it collected each
// year, from the open data of the Ministry of Economy
// (https://datos.gob.ar/series/api).

import { fetchSeries, isDay, type Options } from "./history";

const SOURCE = "The Ministry of Economy";

/** What was left, or missing, in a year, as a percentage of the GDP. */
export interface Budget {
  year: number;
  /** After paying the interest of the debt. A loan is not income. */
  balance: number;
  /** Before paying it. */
  primary: number;
}

/**
 * Numbers of the series, all in millions of pesos of each year. The
 * accounts changed their method in 2007 and in 2015, so each result comes in
 * three parts that do not overlap.
 */
const BALANCE = ["379.1_RESULTADO_006__23_58", "379.2_RESULTADO_014__23_28", "379.3_RESULTADO_017__18_83"];
const PRIMARY = ["379.1_SUPERAVIT_006__28_89", "379.2_SUPERAVIT_014__28_63", "379.3_SUPERAVIT_017__23_25"];
/** The GDP of the current method, which starts in 2006, and the one before it. */
const GDP = ["166.2_PPIB_0_0_3", "2.3_OGP_1993_A_17"];

/**
 * The GDP of the current method has a value for each quarter, at a yearly
 * rate, so the one of a year is their average. The source leaves out the
 * years that lack a quarter.
 */
export const BUDGET_URL =
  `https://apis.datos.gob.ar/series/api/series/?ids=${[...BALANCE, ...PRIMARY, ...GDP].join(",")}` +
  "&collapse=year&collapse_aggregation=avg&metadata=none&limit=1000";

const firstNumber = (values: unknown[]): number | undefined =>
  values.find((value): value is number => typeof value === "number" && Number.isFinite(value));

/**
 * Reads {"data":[["2025-01-01", null, null, 1453819, ...], ...]}, where each
 * row has a year and its values in the order of the URL, oldest first.
 */
export function parseBudget(data: unknown): Budget[] {
  const rows = (data as { data?: unknown } | null)?.data;
  if (!Array.isArray(rows)) throw new Error(`${SOURCE} returned an unexpected response`);
  const years = rows.flatMap((row): Budget[] => {
    if (!Array.isArray(row) || !isDay(row[0])) return [];
    const values = row.slice(1);
    const balance = firstNumber(values.slice(0, 3));
    const primary = firstNumber(values.slice(3, 6));
    const gdp = firstNumber(values.slice(6));
    if (balance === undefined || primary === undefined || !gdp) return [];
    const share = (value: number) => (value * 100) / gdp;
    return [{ year: Number(row[0].slice(0, 4)), balance: share(balance), primary: share(primary) }];
  });
  if (years.length === 0) throw new Error(`${SOURCE} returned no budget results`);
  return years.sort((a, b) => a.year - b.year);
}

/** The result of each whole year since 1993. The last one is added some months after it ends. */
export const fetchBudget = (options: Options = {}): Promise<Budget[]> =>
  fetchSeries(
    BUDGET_URL,
    parseBudget,
    (years) => years[years.length - 1].year >= new Date().getUTCFullYear() - 1,
    options,
  );
