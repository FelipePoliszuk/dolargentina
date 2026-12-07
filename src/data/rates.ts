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

/** Other currencies, keyed by the `moneda` field of /v1/cotizaciones. */
export const CURRENCIES = [
  { id: "EUR", name: "Euro" },
  { id: "BRL", name: "Real Brasileño" },
  { id: "UYU", name: "Peso Uruguayo" },
  { id: "CLP", name: "Peso Chileno" },
] as const;

export type CurrencyCode = "ARS" | "USD" | (typeof CURRENCIES)[number]["id"];

/** Currencies offered by the calculator. USD uses the official rate. */
export const CALCULATOR_CURRENCIES: readonly {
  code: CurrencyCode;
  name: string;
  symbol: string;
}[] = [
  { code: "USD", name: "Dólar Oficial", symbol: "$" },
  { code: "EUR", name: "Euro", symbol: "€" },
  { code: "BRL", name: "Real Brasileño", symbol: "R$" },
  { code: "UYU", name: "Peso Uruguayo", symbol: "$U" },
  { code: "CLP", name: "Peso Chileno", symbol: "CLP$" },
  { code: "ARS", name: "Peso Argentino", symbol: "$" },
];

/** Value for the `data-quote` attribute that links an element to a quote. */
export const quoteKey = (source: "dollar" | "currency", id: string) =>
  `${source}:${id}`;
