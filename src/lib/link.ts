// What a link to the calculator carries. It goes after the name of its tab,
// as in #calculadora?monto=100&de=USD&a=ARS&dolar=blue, so it never leaves
// the browser: the part of a URL after "#" is not sent to the server.

import { CALCULATOR_CURRENCIES, DOLLAR_RATES, type CurrencyCode, type DollarType } from "../data/rates";
import { usesDollarType } from "./convert";

export interface Calculation {
  /** null while there is no valid amount. */
  amount: number | null;
  from: CurrencyCode;
  to: CurrencyCode;
  dollar: DollarType;
}

/** What the calculator shows when nothing was chosen yet. */
export const DEFAULT_CALCULATION = {
  amount: 1,
  from: "USD",
  to: "ARS",
  dollar: "oficial",
} as const satisfies Calculation;

function toParams({ amount, from, to, dollar }: Calculation): string {
  const params = new URLSearchParams();
  if (amount !== null) params.set("monto", String(amount));
  params.set("de", from);
  params.set("a", to);
  // The other conversions do not depend on it.
  if (usesDollarType(from, to)) params.set("dolar", dollar);
  return params.toString();
}

/** A conversion as text for the link, or an empty one if it is the default. */
export function writeCalculation(calculation: Calculation): string {
  const params = toParams(calculation);
  return params === toParams(DEFAULT_CALCULATION) ? "" : params;
}

/** An amount written with String(): "1500.5". Not one that was typed, see parseAmount(). */
function readAmount(text: string | null): number | null {
  const amount = Number(text || Number.NaN);
  return Number.isFinite(amount) && amount >= 0 ? amount : null;
}

/** Reads what writeCalculation() wrote. Whatever is missing or unknown takes its default. */
export function readCalculation(text: string): Calculation & { amount: number } {
  const params = new URLSearchParams(text);
  const currency = (name: string) =>
    CALCULATOR_CURRENCIES.find(({ code }) => code === params.get(name))?.code;
  return {
    amount: readAmount(params.get("monto")) ?? DEFAULT_CALCULATION.amount,
    from: currency("de") ?? DEFAULT_CALCULATION.from,
    to: currency("a") ?? DEFAULT_CALCULATION.to,
    dollar: DOLLAR_RATES.find(({ id }) => id === params.get("dolar"))?.id ?? DEFAULT_CALCULATION.dollar,
  };
}
