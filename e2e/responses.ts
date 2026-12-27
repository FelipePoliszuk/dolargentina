// What the sources answer in the tests. The numbers are invented, and easy
// to follow: on January 1, 2024 the dollar goes up, and that month prices
// go up 150%. Before and after that day nothing changes.

import { DOLLAR_HISTORY, DOLLAR_RATES } from "../src/data/rates";
import { EXPECTED_INFLATION_URL, reservesUrls, wholesaleDollarUrls } from "../src/lib/central-bank";
import { DAY } from "../src/lib/chart";
import { BUDGET_URL, GDP_URL, QUARTERS_URL } from "../src/lib/economy";
import {
  COUNTRY_RISK_URL,
  DEPOSIT_RATES_URL,
  DOLLAR_HISTORY_URL,
  dollarPricesUrl,
  MONTHLY_INFLATION_URL,
  YEARLY_INFLATION_URL,
} from "../src/lib/history";
import { CHECK_URL, CURRENCIES_URL, DOLLARS_URL, ECB_URL } from "../src/lib/rates";

/** When the tests take place: a Thursday, at noon in Buenos Aires. */
export const NOW = new Date("2026-12-24T12:00:00-03:00");

const TODAY = Date.UTC(2026, 11, 24);
const RISE = Date.UTC(2024, 0, 1);

/** Pesos to buy a dollar and pesos for selling it, before and after the rise. */
const DOLLAR = { before: { venta: 100, compra: 90 }, after: { venta: 400, compra: 300 } };
/** The MEP dollar goes up less, and it pays almost what it costs. */
const MEP = { before: { venta: 100, compra: 95 }, after: { venta: 250, compra: 240 } };

const toDay = (time: number) => new Date(time).toISOString().slice(0, 10);

const daysSince = (first: number): number[] =>
  Array.from({ length: (TODAY - first) / DAY + 1 }, (_, i) => first + i * DAY);

const pricesOf = (casa: string) => (casa === "bolsa" ? MEP : DOLLAR);

/** The last day of every month from a year to November 2026. */
const monthsSince = (year: number): string[] =>
  Array.from({ length: (2026 - year) * 12 + 11 }, (_, i) => toDay(Date.UTC(year, i + 1, 0)));

const isRise = (fecha: string) => fecha === "2024-01-31";

/** The prices of a dollar type since 2019. The wholesale one stays at an old price, as in the real source. */
const historyOf = (casa: string) =>
  daysSince(Date.UTC(2019, 0, 1)).map((time) => ({
    casa,
    fecha: toDay(time),
    ...pricesOf(casa)[time < RISE || casa === "mayorista" ? "before" : "after"],
  }));

/** An answer of the Central Bank, which starts with the newest value. */
const centralBank = (values: { fecha: string; valor: number }[]) => ({ results: [{ detalle: values.toReversed() }] });

/** A daily series that changes with the rise, for each URL that asks for a part of it. */
const dailySeries = (urls: string[], before: number, after: number) =>
  urls.map((url): [string, unknown] => {
    const { searchParams } = new URL(url);
    const last = searchParams.get("hasta") ?? toDay(TODAY);
    const days = daysSince(Date.parse(searchParams.get("desde") ?? "")).filter((time) => toDay(time) <= last);
    return [url, centralBank(days.map((time) => ({ fecha: toDay(time), valor: time < RISE ? before : after })))];
  });

/** What the government had left in each year since 1993: 2% of the GDP, or -3% while Alberto Fernández governed. */
const budget = () => ({
  data: Array.from({ length: 2025 - 1993 + 1 }, (_, i) => {
    const year = 1993 + i;
    const balance = year >= 2020 && year <= 2023 ? -3 : year === 1994 ? 0 : 2;
    const method = year < 2007 ? 0 : year < 2015 ? 1 : 2;
    const inMethod = (value: number) => [0, 1, 2].map((part) => (part === method ? value : null));
    // Interest takes 1% of the GDP, which is 100.
    return [`${year}-01-01`, ...inMethod(balance), ...inMethod(balance + 1), 100, null];
  }),
});

/** An economy that is 110 in 2024 and 100 in the other years, the old prices included. */
const gdp = {
  data: Array.from({ length: 2025 - 1993 + 1 }, (_, i) => {
    const year = 1993 + i;
    return year < 2004
      ? [`${year}-01-01`, null, 100, null, null]
      : [`${year}-01-01`, year === 2024 ? 110 : 100, 100, 600_000, 13_000];
  }),
};

/** 2026 starts 5% over 2025. */
const quarters = {
  data: ["2025-01-01", "2025-04-01", "2025-07-01", "2025-10-01", "2026-01-01", "2026-04-01"].map((day) => [
    day,
    day < "2026" ? 100 : 105,
  ]),
};

export const RESPONSES = new Map<string, unknown>([
  [
    DOLLARS_URL,
    DOLLAR_RATES.map(({ id }) => ({ casa: id, ...pricesOf(id).after, fechaActualizacion: "2026-12-24T14:30:00.000Z" })),
  ],
  // The second source says the same.
  [
    CHECK_URL,
    DOLLAR_RATES.map(({ id, origin }) => {
      const { compra: buy, venta: sell } = pricesOf(id).after;
      const updatedAt = "2026-12-24T11:30:00-03:00";
      return { origin, buy, sell, updatedAt, lastScrapedAt: NOW, change: { referenceValue: sell } };
    }),
  ],
  [
    CURRENCIES_URL,
    [
      { moneda: "EUR", compra: 330, venta: 440 },
      { moneda: "BRL", compra: 60, venta: 80 },
      { moneda: "UYU", compra: 7, venta: 10 },
      { moneda: "CLP", compra: 0.3, venta: 0.4 },
    ],
  ],
  [ECB_URL, { base: "USD", date: "2026-12-23", rates: { GBP: 0.8, PLN: 4 } }],
  [DOLLAR_HISTORY_URL, DOLLAR_HISTORY.flatMap(({ id }) => historyOf(id))],
  ...DOLLAR_RATES.map(({ id }): [string, unknown] => [dollarPricesUrl(id), historyOf(id)]),
  [MONTHLY_INFLATION_URL, monthsSince(1992).map((fecha) => ({ fecha, valor: isRise(fecha) ? 150 : 0 }))],
  [YEARLY_INFLATION_URL, monthsSince(1944).map((fecha) => ({ fecha, valor: fecha.startsWith("2024") ? 150 : 25 }))],
  [COUNTRY_RISK_URL, daysSince(Date.UTC(1999, 0, 22)).map((time) => ({ fecha: toDay(time), valor: 800 }))],
  ...dailySeries(reservesUrls(NOW.getTime()), 20_000, 30_000),
  ...dailySeries(wholesaleDollarUrls(NOW.getTime()), DOLLAR.before.venta, DOLLAR.after.venta),
  // The survey came back in June 2016.
  [EXPECTED_INFLATION_URL, centralBank(monthsSince(2016).slice(5).map((fecha) => ({ fecha, valor: 50 })))],
  [BUDGET_URL, budget()],
  [GDP_URL, gdp],
  [QUARTERS_URL, quarters],
  // 3,65% a year: a deposit of 30 days pays 0,3%.
  [DEPOSIT_RATES_URL, daysSince(Date.UTC(2011, 0, 3)).map((time) => ({ fecha: toDay(time), valor: 0.0365 }))],
]);
