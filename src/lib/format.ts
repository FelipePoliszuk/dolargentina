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

// es-AR writes the euro and the real as codes by default; their symbols
// are unambiguous, so they read better. The other currencies keep "$",
// "US$" or their code, so no two of them share a symbol.
const NARROW_SYMBOL = new Set<CurrencyCode>(["EUR", "BRL"]);

/** An amount in any calculator currency, for example "US$ 1.234,56". */
export function formatAmount(value: number, currency: CurrencyCode): string {
  const options: Intl.NumberFormatOptions = {
    style: "currency",
    currency,
    currencyDisplay: NARROW_SYMBOL.has(currency) ? "narrowSymbol" : "symbol",
  };
  const { maximumFractionDigits = 2 } = new Intl.NumberFormat(LOCALE, options).resolvedOptions();
  // Below the smallest unit (a cent, or one Chilean peso) the amount would
  // round to zero, so show three significant digits instead.
  if (value !== 0 && Math.abs(value) < 10 ** -maximumFractionDigits) {
    options.maximumSignificantDigits = 3;
  }
  return new Intl.NumberFormat(LOCALE, options).format(value);
}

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
