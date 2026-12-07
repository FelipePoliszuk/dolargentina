import type { CurrencyCode, DollarType } from "../data/rates";
import type { Quote, Rates } from "./rates";

/** A price in pesos used by a conversion. */
export interface Step {
  currency: Exclude<CurrencyCode, "ARS">;
  side: "buy" | "sell";
  price: number;
}

export interface Conversion {
  value: number;
  /** The prices used, in the order they were applied. */
  steps: Step[];
}

/** The quote that prices a currency in pesos. USD uses the chosen dollar type. */
function quoteFor(
  currency: Exclude<CurrencyCode, "ARS">,
  rates: Rates,
  dollar: DollarType,
): Quote | undefined {
  return currency === "USD" ? rates.dollars.get(dollar) : rates.currencies.get(currency);
}

const usable = (price: number | null | undefined): price is number =>
  typeof price === "number" && price > 0;

/**
 * Converts an amount the way an exchange office would. Selling a currency
 * for pesos uses its buy price (compra), and buying a currency with pesos
 * uses its sell price (venta). Between two foreign currencies the amount
 * goes through pesos. Returns null when a price it needs is missing.
 */
export function convert(
  amount: number,
  from: CurrencyCode,
  to: CurrencyCode,
  rates: Rates,
  dollar: DollarType,
): Conversion | null {
  if (from === to) return { value: amount, steps: [] };

  const steps: Step[] = [];
  let pesos = amount;
  if (from !== "ARS") {
    const price = quoteFor(from, rates, dollar)?.buy;
    if (!usable(price)) return null;
    steps.push({ currency: from, side: "buy", price });
    pesos = amount * price;
  }
  if (to === "ARS") return { value: pesos, steps };

  const price = quoteFor(to, rates, dollar)?.sell;
  if (!usable(price)) return null;
  steps.push({ currency: to, side: "sell", price });
  return { value: pesos / price, steps };
}
