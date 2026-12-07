import { ECB_CURRENCIES, type CurrencyCode, type DollarType, type EcbCurrency } from "../data/rates";
import type { Quote, Rates } from "./rates";

/** Currencies priced in pesos: the dollar and the DolarAPI currencies. */
type PesoCurrency = Exclude<CurrencyCode, "ARS" | EcbCurrency>;

/** A price used by a conversion. */
export type Step =
  /** A price in pesos: buy (compra) or sell (venta). */
  | { kind: "pesos"; currency: PesoCurrency; side: "buy" | "sell"; price: number }
  /** The ECB rate: units of `currency` that one US dollar buys, on `date`. */
  | { kind: "ecb"; currency: EcbCurrency; perDollar: number; date: string | null };

export interface Conversion {
  value: number;
  /** The prices used, in the order they were applied. */
  steps: Step[];
}

const ECB_CODES = new Set<CurrencyCode>(ECB_CURRENCIES.map(({ id }) => id));
const isEcb = (currency: CurrencyCode): currency is EcbCurrency => ECB_CODES.has(currency);

/** What a currency is priced in: pesos, or dollars for the ECB currencies. */
const pricedIn = (currency: CurrencyCode): CurrencyCode | null =>
  currency === "ARS" ? null : isEcb(currency) ? "USD" : "ARS";

/** A currency and what it is priced in, up to pesos: PLN, USD, ARS. */
function chainToPesos(currency: CurrencyCode): CurrencyCode[] {
  const chain = [currency];
  for (let next = pricedIn(currency); next; next = pricedIn(next)) chain.push(next);
  return chain;
}

/**
 * The currencies a conversion goes through, both ends included: from
 * `from` towards pesos until it meets the way down to `to`. EUR to USD is
 * EUR, ARS, USD; PLN to EUR is PLN, USD, ARS, EUR; PLN to USD is PLN, USD.
 */
export function route(from: CurrencyCode, to: CurrencyCode): CurrencyCode[] {
  const up = chainToPesos(from);
  const down = chainToPesos(to);
  // Both chains end in ARS, so they always meet.
  const meet = up.findIndex((currency) => down.includes(currency));
  return [...up.slice(0, meet + 1), ...down.slice(0, down.indexOf(up[meet])).reverse()];
}

/** Whether a conversion buys or sells dollars for pesos, so the dollar type matters. */
export function usesDollarType(from: CurrencyCode, to: CurrencyCode): boolean {
  const path = route(from, to);
  return path.some((currency, i) => {
    const previous = path[i - 1];
    return (previous === "ARS" && currency === "USD") || (previous === "USD" && currency === "ARS");
  });
}

/** The quote that prices a currency in pesos. USD uses the chosen dollar type. */
function quoteFor(currency: PesoCurrency, rates: Rates, dollar: DollarType): Quote | undefined {
  return currency === "USD" ? rates.dollars.get(dollar) : rates.currencies.get(currency);
}

const usable = (price: number | null | undefined): price is number =>
  typeof price === "number" && price > 0;

/**
 * Converts an amount the way an exchange office would. Selling a currency
 * for pesos uses its buy price (compra), and buying a currency with pesos
 * uses its sell price (venta). Between two foreign currencies the amount
 * goes through pesos, and an ECB currency goes through the dollar at the
 * ECB rate (see route()). Returns null when a price it needs is missing.
 */
export function convert(
  amount: number,
  from: CurrencyCode,
  to: CurrencyCode,
  rates: Rates,
  dollar: DollarType,
): Conversion | null {
  const path = route(from, to);
  const steps: Step[] = [];
  let value = amount;

  for (let i = 1; i < path.length; i++) {
    const source = path[i - 1];
    const target = path[i];
    if (source === "ARS" || target === "ARS") {
      // route() only pairs pesos with a currency priced in pesos.
      const currency = (source === "ARS" ? target : source) as PesoCurrency;
      const side = source === "ARS" ? "sell" : "buy";
      const price = quoteFor(currency, rates, dollar)?.[side];
      if (!usable(price)) return null;
      steps.push({ kind: "pesos", currency, side, price });
      value = side === "buy" ? value * price : value / price;
    } else {
      // The other pairs are the dollar and an ECB currency.
      const currency = (source === "USD" ? target : source) as EcbCurrency;
      const perDollar = rates.ecb?.perDollar.get(currency);
      if (!usable(perDollar)) return null;
      steps.push({ kind: "ecb", currency, perDollar, date: rates.ecb?.date ?? null });
      value = source === "USD" ? value * perDollar : value / perDollar;
    }
  }
  return { value, steps };
}
