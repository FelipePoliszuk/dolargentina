import type { CurrencyCode } from "../data/rates";
import type { Rates } from "./rates";

export type PesoRates = Partial<Record<CurrencyCode, number>>;

/** Pesos per unit of each calculator currency, using the sell price. */
export function sellRates(rates: Rates): PesoRates {
  const result: PesoRates = { ARS: 1 };
  const usd = rates.dollars.get("oficial")?.sell;
  if (usd) result.USD = usd;
  for (const code of ["EUR", "BRL", "UYU", "CLP"] as const) {
    const sell = rates.currencies.get(code)?.sell;
    if (sell) result[code] = sell;
  }
  return result;
}

/** Converts through pesos. Returns null when a rate is missing. */
export function convert(
  amount: number,
  from: CurrencyCode,
  to: CurrencyCode,
  pesoRates: PesoRates,
): number | null {
  const fromRate = pesoRates[from];
  const toRate = pesoRates[to];
  if (!fromRate || !toRate) return null;
  return (amount * fromRate) / toRate;
}
