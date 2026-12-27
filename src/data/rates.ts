// Single source for every rate the site shows: the cards, the calculator
// options and the calculator table are all built from these lists.

/**
 * US dollar rates, keyed by the `casa` field of DolarAPI's /v1/dolares.
 * Each one has a page of its own at `path`. `origin` is the same dollar in
 * MonedAPI, which checks the price.
 */
export const DOLLAR_RATES = [
  { id: "oficial", name: "Dólar oficial", path: "/dolar-oficial", origin: "BNA" },
  { id: "blue", name: "Dólar blue", path: "/dolar-blue", origin: "BLUE" },
  { id: "bolsa", name: "Dólar MEP", path: "/dolar-mep", origin: "BOLSA" },
  { id: "contadoconliqui", name: "Dólar CCL", path: "/dolar-ccl", origin: "CCL" },
  { id: "tarjeta", name: "Dólar tarjeta", path: "/dolar-tarjeta", origin: "TARJETA" },
  { id: "mayorista", name: "Dólar mayorista", path: "/dolar-mayorista", origin: "MAYORISTA" },
  { id: "cripto", name: "Dólar cripto", path: "/dolar-cripto", origin: "CRIPTO" },
] as const;

/**
 * Other currencies, keyed by the `moneda` field of /v1/cotizaciones.
 * `decimals` is used to show their price in pesos: a Chilean peso is
 * worth about 1.57 pesos, so two decimals would hide most of the change.
 */
export const CURRENCIES = [
  { id: "EUR", name: "Euro", decimals: 2 },
  { id: "BRL", name: "Real brasileño", decimals: 2 },
  { id: "UYU", name: "Peso uruguayo", decimals: 2 },
  { id: "CLP", name: "Peso chileno", decimals: 4 },
] as const;

/**
 * Currencies that DolarAPI does not have. The European Central Bank
 * publishes how many units of each one a US dollar buys, so their price
 * in pesos is the price of a dollar divided by that rate. Keyed by ISO
 * code, as Frankfurter (https://frankfurter.dev) serves the ECB rates.
 */
export const ECB_CURRENCIES = [
  { id: "GBP", name: "Libra esterlina", decimals: 2 },
  { id: "PLN", name: "Zloty polaco", decimals: 2 },
] as const;

/**
 * Dollar types with a price for each day, for the history chart, keyed by
 * the `casa` field of ArgentinaDatos. The wholesale one comes from the
 * Central Bank. The line color of each one is --dollar-<id> in
 * src/styles/global.css. The names are short to fit in the legend, and the
 * last one is only here: its prices end in 2023.
 */
export const DOLLAR_HISTORY = [
  { id: "oficial", name: "Oficial" },
  { id: "blue", name: "Blue" },
  { id: "bolsa", name: "MEP" },
  { id: "contadoconliqui", name: "CCL" },
  { id: "tarjeta", name: "Tarjeta" },
  { id: "mayorista", name: "Mayorista" },
  { id: "cripto", name: "Cripto" },
  { id: "solidario", name: "Solidario" },
] as const;

export type DollarType = (typeof DOLLAR_RATES)[number]["id"];
export type EcbCurrency = (typeof ECB_CURRENCIES)[number]["id"];
export type CurrencyCode = "ARS" | "USD" | (typeof CURRENCIES)[number]["id"] | EcbCurrency;

/** Currencies offered by the calculator. USD uses the dollar type chosen there. */
export const CALCULATOR_CURRENCIES: readonly { code: CurrencyCode; name: string }[] = [
  { code: "ARS", name: "Peso argentino" },
  { code: "USD", name: "Dólar estadounidense" },
  ...CURRENCIES.map(({ id, name }) => ({ code: id, name })),
  ...ECB_CURRENCIES.map(({ id, name }) => ({ code: id, name })),
];

/**
 * Value for the `data-quote` attribute that links an element to a quote.
 * An ECB currency also names the dollar type its price in pesos uses.
 */
export const quoteKey = (source: "dollar" | "currency" | "ecb", id: string, dollar?: DollarType) =>
  [source, id, dollar].filter(Boolean).join(":");
