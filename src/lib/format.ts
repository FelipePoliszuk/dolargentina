import type { CurrencyCode } from "../data/rates";

const LOCALE = "es-AR";

/**
 * Pesos in the Argentine format, for example "$ 1.645,00". Intl puts a
 * no-break space after the symbol, so "$" never ends a line on its own.
 */
export const formatPesos = (value: number, decimals = 2): string =>
  new Intl.NumberFormat(LOCALE, {
    style: "currency",
    currency: "ARS",
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  }).format(value);

const SHORT_UNITS = [
  [1e12, "B"],
  [1e9, "mil M"],
  [1e6, "M"],
  [1e3, "mil"],
] as const;

/** Pesos in few letters, for an axis: "$ 500", "$ 200 mil" or "$ 2,5 M". A "B" is a million millions. */
export function formatShortPesos(value: number): string {
  const [divisor, unit] = SHORT_UNITS.find(([size]) => value >= size) ?? [1, ""];
  return `$ ${formatNumber(value / divisor)} ${unit}`.trimEnd().replaceAll(" ", "\u00a0");
}

// es-AR writes the euro, the real, the pound and the zloty as codes by
// default; their symbols are unambiguous, so they read better. The other
// currencies keep "$", "US$" or their code, so no two of them share a symbol.
const NARROW_SYMBOL = new Set<CurrencyCode>(["EUR", "BRL", "GBP", "PLN"]);

const currencyOptions = (currency: CurrencyCode): Intl.NumberFormatOptions => ({
  style: "currency",
  currency,
  currencyDisplay: NARROW_SYMBOL.has(currency) ? "narrowSymbol" : "symbol",
});

/** The symbol formatAmount uses: "$", "US$", "€", "R$", "UYU", "CLP", "£" or "zł". */
export const currencySymbol = (currency: CurrencyCode): string =>
  new Intl.NumberFormat(LOCALE, currencyOptions(currency))
    .formatToParts(0)
    .find(({ type }) => type === "currency")?.value ?? currency;

/** An amount in any calculator currency, for example "US$ 1.234,56". */
export function formatAmount(value: number, currency: CurrencyCode): string {
  const options = currencyOptions(currency);
  const { maximumFractionDigits = 2 } = new Intl.NumberFormat(LOCALE, options).resolvedOptions();
  // Below the smallest unit (a cent, or one Chilean peso) the amount would
  // round to zero, so show three significant digits instead.
  if (value !== 0 && Math.abs(value) < 10 ** -maximumFractionDigits) {
    options.maximumSignificantDigits = 3;
  }
  return new Intl.NumberFormat(LOCALE, options).format(value);
}

/** A number with every decimal it has, as someone would type it: "1.500,5". */
export const formatNumber = (value: number): string =>
  new Intl.NumberFormat(LOCALE, { maximumFractionDigits: 20 }).format(value);

const wholeNumber = new Intl.NumberFormat(LOCALE, { maximumFractionDigits: 0 });

/** Dollars without cents, for example "US$ 14.730". */
export const formatDollars = (value: number): string => `US$\u00a0${wholeNumber.format(value)}`;

/** Millions of dollars, for example "US$ 52.115 millones". */
export const formatMillions = (value: number): string => `${formatDollars(value)} millones`;

const dateTime = new Intl.DateTimeFormat(LOCALE, {
  timeZone: "America/Argentina/Buenos_Aires",
  hourCycle: "h23",
  weekday: "short",
  day: "numeric",
  month: "short",
  hour: "2-digit",
  minute: "2-digit",
});

/** Date and time in Buenos Aires, for example "vie, 4 dic, 18:00". */
export const formatDateTime = (date: Date): string => dateTime.format(date);

// A day with no time, such as "2026-12-04", is read as midnight UTC, so it
// is formatted in UTC: in Buenos Aires that midnight is still the day before.
const day = new Intl.DateTimeFormat(LOCALE, { timeZone: "UTC", day: "numeric", month: "long" });

/** A day such as "2026-12-04" as "4 de diciembre". */
export const formatDay = (isoDate: string): string => day.format(new Date(`${isoDate}T00:00:00Z`));

// The charts work with days as numbers: the midnight, in UTC, that starts
// each one. The same rule as above applies.
const dayFormatter = (options: Intl.DateTimeFormatOptions) => {
  const format = new Intl.DateTimeFormat(LOCALE, { ...options, timeZone: "UTC" });
  return (time: number): string => format.format(time);
};

/** "23 de diciembre de 2026" */
export const formatLongDay = dayFormatter({ day: "numeric", month: "long", year: "numeric" });
/** "23/12/2026" */
export const formatNumericDay = dayFormatter({ day: "2-digit", month: "2-digit", year: "numeric" });
/** "23 dic" */
export const formatDayMonth = dayFormatter({ day: "numeric", month: "short" });
/** "dic 2026" */
export const formatMonthYear = dayFormatter({ month: "short", year: "numeric" });
/** "diciembre de 2026" */
export const formatLongMonthYear = dayFormatter({ month: "long", year: "numeric" });
/** "dic" */
export const formatMonth = dayFormatter({ month: "short" });
/** "diciembre" */
export const formatLongMonth = dayFormatter({ month: "long" });

/** A percentage in the Argentine format: 211.4 is "211,4%". */
export const formatPercent = (value: number, decimals = 1): string =>
  new Intl.NumberFormat(LOCALE, {
    style: "percent",
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  }).format(value / 100);

/** What was left or missing, for example "Superávit de 1,8%", "Déficit de 3,8%" or, if it rounds to zero, "Equilibrio". */
export function describeBalance(value: number): string {
  const size = formatPercent(Math.abs(value));
  if (size === formatPercent(0)) return "Equilibrio";
  return `${value > 0 ? "Superávit" : "Déficit"} de ${size}`;
}

/** How much something changed, for example "Creció 4,5%", "Cayó 1,4%" or, if it rounds to zero, "Quedó igual". */
export function describeChange(value: number): string {
  const size = formatPercent(Math.abs(value));
  if (size === formatPercent(0)) return "Quedó igual";
  return `${value > 0 ? "Creció" : "Cayó"} ${size}`;
}

/** How far a percentage ended up from the expected one, for example "10,9 puntos más". */
export function describeDifference(expected: number, actual: number): string {
  // With one decimal, as they are published: 31.9 - 21 is 10.899999999999999.
  const difference = Math.round((actual - expected) * 10) / 10;
  if (difference === 0) return "Igual a la esperada";
  const points = Math.abs(difference);
  return `${formatNumber(points)} ${points === 1 ? "punto" : "puntos"} ${difference > 0 ? "más" : "menos"}`;
}

/**
 * What prices did when they multiplied by `growth`: "subieron 31,9%", or
 * "se multiplicaron por 44,6" from the double on, where a percentage is
 * harder to picture.
 */
export function describeGrowth(growth: number): string {
  if (growth >= 2) return `se multiplicaron por ${formatTimes(growth)}`;
  return `${growth < 1 ? "bajaron" : "subieron"} ${formatPercent(Math.abs(growth - 1) * 100)}`;
}

/** How many times something multiplied, for example "44,6". */
const formatTimes = (times: number): string =>
  new Intl.NumberFormat(LOCALE, { maximumFractionDigits: times < 100 ? 1 : 0 }).format(times);

/**
 * Whether an income beat inflation, for example "Perdiste contra la
 * inflación: comprás 12,8% menos que en diciembre de 2023. Para empatar te
 * faltan $ 235.620." `needed` is what the old income would be today.
 */
export function describeIncome(income: number, needed: number, since: string): string {
  const ratio = income / needed;
  if (ratio >= 2) {
    return `Le ganaste a la inflación: comprás ${formatTimes(ratio)} veces lo que comprabas en ${since}.`;
  }
  const difference = describeRatio(ratio);
  const buys = `comprás ${difference} que en ${since}.`;
  if (difference === SAME) return `Empataste con la inflación: ${buys}`;
  if (ratio > 1) return `Le ganaste a la inflación: ${buys}`;
  const missing = formatPesos(needed - income, needed < 1000 ? 2 : 0);
  return `Perdiste contra la inflación: ${buys} Para empatar te faltan ${missing}.`;
}

const SAME = "lo mismo";

/** How an amount compares with another: "12,8% menos", "9,0% más" or, if it rounds to zero, "lo mismo". */
export function describeRatio(ratio: number): string {
  const change = formatPercent(Math.abs(ratio - 1) * 100);
  if (change === formatPercent(0)) return SAME;
  return `${change} ${ratio < 1 ? "menos" : "más"}`;
}

/** A currency and how many units of it one dollar buys. */
export type PerDollar = readonly [currency: CurrencyCode, perDollar: number];

/** What one dollar buys of each currency, for example "US$ 1 = £ 0,7828 = zł 4,1368". */
export function formatPerDollar(rates: readonly PerDollar[]): string {
  const amounts = rates.map(([currency, perDollar]) => {
    const options = { ...currencyOptions(currency), minimumFractionDigits: 4, maximumFractionDigits: 4 };
    return new Intl.NumberFormat(LOCALE, options).format(perDollar);
  });
  // With no-break spaces, so the line never ends in the middle of it.
  return [`${currencySymbol("USD")}\u00a01`, ...amounts].join("\u00a0=\u00a0");
}

/**
 * The ECB rates in a sentence, for example "el cambio del Banco Central
 * Europeo del 24 de diciembre (US$ 1 = £ 0,7828 = zł 4,1368)".
 */
export function describeEcbRates(rates: readonly PerDollar[], date: string | null): string {
  const when = date ? ` del ${formatDay(date)}` : "";
  return `el cambio del Banco Central Europeo${when} (${formatPerDollar(rates)})`;
}

// "1.234,56": dots group thousands and the comma separates the decimals.
const ARGENTINE = /^[1-9]\d{0,2}(\.\d{3})+(,\d*)?$/;
// "1234,56" or "1234.56", also "5," while typing and ",5".
const PLAIN = /^(\d+[.,]?\d*|[.,]\d+)$/;
// "1,234.56": commas group thousands and the dot separates the decimals.
const ENGLISH = /^[1-9]\d{0,2}(,\d{3})+(\.\d*)?$/;

/**
 * Reads an amount typed in the Argentine style ("1.500,50"), and also
 * with a dot for the decimals ("1500.50"), since many keyboards only
 * offer a dot. Like in Argentina, "1.500" is fifteen hundred. Returns
 * null for anything that is not a number of zero or more.
 */
export function parseAmount(text: string): number | null {
  const compact = text.replace(/\s/g, "");
  let normalized: string;
  if (ARGENTINE.test(compact)) normalized = compact.replaceAll(".", "").replace(",", ".");
  else if (PLAIN.test(compact)) normalized = compact.replace(",", ".");
  else if (ENGLISH.test(compact)) normalized = compact.replaceAll(",", "");
  else return null;
  const value = Number(normalized);
  return Number.isFinite(value) ? value : null;
}
