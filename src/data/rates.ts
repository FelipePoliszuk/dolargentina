// Single source for every rate the site shows: the cards, the calculator
// options and the calculator table are all built from these lists.

/** US dollar rates, keyed by the `casa` field of DolarAPI's /v1/dolares. */
export const DOLLAR_RATES = [
  { id: "oficial", name: "Dólar Oficial" },
  { id: "blue", name: "Dólar Blue" },
  { id: "bolsa", name: "Dólar MEP" },
  { id: "tarjeta", name: "Dólar Tarjeta" },
  { id: "cripto", name: "Dólar Cripto" },
  { id: "mayorista", name: "Dólar Mayorista" },
  { id: "contadoconliqui", name: "Dólar CCL" },
] as const;

/**
 * Other currencies, keyed by the `moneda` field of /v1/cotizaciones.
 * `decimals` is used to show their price in pesos: a Chilean peso is
 * worth about 1.57 pesos, so two decimals would hide most of the change.
 */
export const CURRENCIES = [
  { id: "EUR", name: "Euro", decimals: 2 },
  { id: "BRL", name: "Real Brasileño", decimals: 2 },
  { id: "UYU", name: "Peso Uruguayo", decimals: 2 },
  { id: "CLP", name: "Peso Chileno", decimals: 4 },
] as const;

export type CurrencyCode = "ARS" | "USD" | (typeof CURRENCIES)[number]["id"];

/** Currencies offered by the calculator. USD uses the official rate. */
export const CALCULATOR_CURRENCIES: readonly { code: CurrencyCode; name: string }[] = [
  { code: "USD", name: "Dólar Oficial" },
  { code: "EUR", name: "Euro" },
  { code: "BRL", name: "Real Brasileño" },
  { code: "UYU", name: "Peso Uruguayo" },
  { code: "CLP", name: "Peso Chileno" },
  { code: "ARS", name: "Peso Argentino" },
];

/** Value for the `data-quote` attribute that links an element to a quote. */
export const quoteKey = (source: "dollar" | "currency", id: string) =>
  `${source}:${id}`;
