// Single source for every rate the site shows: the cards, the calculator
// options and the calculator table are all built from these lists.

/** US dollar rates, keyed by the `casa` field of DolarAPI's /v1/dolares. */
export const DOLLAR_RATES = [
  { id: "oficial", name: "Dólar oficial" },
  { id: "blue", name: "Dólar blue" },
  { id: "bolsa", name: "Dólar MEP" },
  { id: "contadoconliqui", name: "Dólar CCL" },
  { id: "tarjeta", name: "Dólar tarjeta" },
  { id: "mayorista", name: "Dólar mayorista" },
  { id: "cripto", name: "Dólar cripto" },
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

export type DollarType = (typeof DOLLAR_RATES)[number]["id"];
export type CurrencyCode = "ARS" | "USD" | (typeof CURRENCIES)[number]["id"];

/** Currencies offered by the calculator. USD uses the dollar type chosen there. */
export const CALCULATOR_CURRENCIES: readonly { code: CurrencyCode; name: string }[] = [
  { code: "ARS", name: "Peso argentino" },
  { code: "USD", name: "Dólar estadounidense" },
  ...CURRENCIES.map(({ id, name }) => ({ code: id, name })),
];

/** Value for the `data-quote` attribute that links an element to a quote. */
export const quoteKey = (source: "dollar" | "currency", id: string) =>
  `${source}:${id}`;
