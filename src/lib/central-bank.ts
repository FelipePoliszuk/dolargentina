// The reserves and the inflation that the market expects, from the Central
// Bank (https://www.bcra.gob.ar/apis-banco-central/).

import { DAY, monthStart, type Point } from "./chart";
import { fetchSeries, parseInflation, parseSeries, weekdaysAgo, type Options } from "./history";
import type { Inflation } from "./price-index";

const SOURCE = "The Central Bank";

/** Numbers of the series in the Central Bank. */
const RESERVES = 1;
const EXPECTED_INFLATION = 29;

/** It gives 3.000 values per request at most, which are twelve years of a daily series. */
const seriesUrl = (id: number, from: string, to?: string) =>
  `https://api.bcra.gob.ar/estadisticas/v4.0/Monetarias/${id}?desde=${from}${to ? `&hasta=${to}` : ""}&limit=3000`;

/** The survey stopped in 2012, and came back in June 2016 with another method. */
export const EXPECTED_INFLATION_URL = seriesUrl(EXPECTED_INFLATION, "2016-06-01");

/** The first year with daily reserves. */
const FIRST_YEAR = 1996;

/**
 * One request for every ten years of reserves, oldest first. Only the last
 * one changes, so the browser can keep the others for good. A new decade
 * waits a month for its own, because it has no data at the beginning.
 */
export function reservesUrls(now: number): string[] {
  const lastYear = new Date(now - 31 * DAY).getUTCFullYear();
  const urls: string[] = [];
  for (let year = FIRST_YEAR; year <= lastYear; year += 10) {
    const isLast = year + 10 > lastYear;
    urls.push(seriesUrl(RESERVES, `${year}-01-01`, isLast ? undefined : `${year + 9}-12-31`));
  }
  return urls;
}

/** Takes the values out of {"results":[{"idVariable":1,"detalle":[{"fecha":"2026-12-22","valor":52115}, ...]}]}. */
const values = (data: unknown): unknown =>
  (data as { results?: { detalle?: unknown }[] } | null)?.results?.[0]?.detalle;

/** The reserves of each business day, in millions of dollars. They are published some days later. */
export async function fetchReserves(options: Options = {}): Promise<Point[]> {
  const urls = reservesUrls(Date.now());
  const decades = await Promise.all(
    urls.map((url, i) =>
      fetchSeries(
        url,
        (data) => parseSeries(values(data), SOURCE),
        (points) => i < urls.length - 1 || points[points.length - 1].time >= weekdaysAgo(2),
        options,
      ),
    ),
  );
  return decades.flat();
}

/**
 * The inflation that banks and consultants expected, on median, for twelve
 * months. The one of a survey starts in the next month, so `month`, the last
 * of the twelve, is a year after the survey.
 */
export const fetchExpectedInflation = (options: Options = {}): Promise<Inflation[]> =>
  fetchSeries(
    EXPECTED_INFLATION_URL,
    (data) => parseInflation(values(data), SOURCE).map(({ month, value }) => ({ month: month + 12, value })),
    // Each survey is published in the first days of the next month.
    (series) => Date.now() - monthStart(series[series.length - 1].month - 11) < 33 * DAY,
    options,
  );
