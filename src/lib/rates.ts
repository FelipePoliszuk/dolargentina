// Fetching and parsing quotes from DolarAPI (https://dolarapi.com).

export const DOLLARS_URL = "https://dolarapi.com/v1/dolares";
export const CURRENCIES_URL = "https://dolarapi.com/v1/cotizaciones";

/**
 * A quote in Argentine pesos. `buy` is the "compra" price (what the
 * exchange pays for one unit) and `sell` is the "venta" price (what it
 * charges). Either can be missing.
 */
export interface Quote {
  buy: number | null;
  sell: number | null;
  updatedAt: Date | null;
}

export type QuoteMap = Map<string, Quote>;

export interface Rates {
  /** Keyed by `casa`: oficial, blue, bolsa, contadoconliqui... */
  dollars: QuoteMap;
  /** Keyed by `moneda`: USD, EUR, BRL, UYU, CLP. */
  currencies: QuoteMap;
}

const toNumber = (value: unknown): number | null =>
  typeof value === "number" && Number.isFinite(value) ? value : null;

const toDate = (value: unknown): Date | null => {
  if (typeof value !== "string") return null;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
};

/** Turns a DolarAPI response into quotes keyed by `casa` or `moneda`. */
export function parseQuotes(data: unknown, key: "casa" | "moneda"): QuoteMap {
  if (!Array.isArray(data)) {
    throw new Error("DolarAPI returned an unexpected response");
  }
  const quotes: QuoteMap = new Map();
  for (const item of data) {
    const id: unknown = item?.[key];
    if (typeof id !== "string") continue;
    quotes.set(id, {
      buy: toNumber(item.compra),
      sell: toNumber(item.venta),
      updatedAt: toDate(item.fechaActualizacion),
    });
  }
  return quotes;
}

async function fetchJson(url: string): Promise<unknown> {
  const response = await fetch(url);
  return response.json();
}

export async function fetchRates(): Promise<Rates> {
  const [dollars, currencies] = await Promise.all([
    fetchJson(DOLLARS_URL),
    fetchJson(CURRENCIES_URL),
  ]);
  return {
    dollars: parseQuotes(dollars, "casa"),
    currencies: parseQuotes(currencies, "moneda"),
  };
}
