// What a link to the calculators carries. It goes after the name of their
// tab, as in #calculadora?monto=100&de=USD&a=ARS&dolar=blue for currencies,
// #calculadora?monto=1000&desde=2020-01 for inflation and
// #calculadora?monto=1000&invertido=2020-01 for investments. It never leaves
// the browser: the part of a URL after "#" is not sent to the server.

import { CALCULATOR_CURRENCIES, DOLLAR_RATES, type CurrencyCode, type DollarType } from "../data/rates";
import { monthOf, type Month } from "./chart";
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

/** Pesos of another time, to know how many they would be now. */
export interface PastAmount {
  /** null while there is no valid amount. */
  amount: number | null;
  month: Month;
  /** An income of today to compare with them, if there is one. */
  income: number | null;
}

/** The current peso began in January 1992. Before it, prices were in australes. */
export const FIRST_YEAR = 1992;

/** What the inflation calculator shows when nothing was chosen yet: $ 1.000 of January 2020. */
export const DEFAULT_PAST = { amount: 1000, month: 2020 * 12, income: null } as const satisfies PastAmount;

export function writePast({ amount, month, income }: PastAmount): string {
  const params = new URLSearchParams();
  if (amount !== null) params.set("monto", String(amount));
  params.set("desde", writeMonth(month));
  if (income !== null) params.set("sueldo", String(income));
  return params.toString();
}

/** A month as "2020-01". */
const writeMonth = (month: Month) => `${Math.floor(month / 12)}-${String((month % 12) + 1).padStart(2, "0")}`;

/** Any month from the first year to the end of the current one. */
function readMonth(text: string | null, firstYear: number): Month | null {
  const [, year, month] = (text?.match(/^(\d{4})-(0[1-9]|1[0-2])$/) ?? []).map(Number);
  const current = Math.floor(monthOf(Date.now()) / 12);
  return year >= firstYear && year <= current ? year * 12 + month - 1 : null;
}

/** Reads what writePast() wrote. Whatever is missing or unknown takes its default. */
export function readPast(text: string): PastAmount & { amount: number } {
  const params = new URLSearchParams(text);
  return {
    amount: readAmount(params.get("monto")) ?? DEFAULT_PAST.amount,
    month: readMonth(params.get("desde"), FIRST_YEAR) ?? DEFAULT_PAST.month,
    income: readAmount(params.get("sueldo")),
  };
}

/** Pesos invested some time ago. */
export interface Invested {
  /** null while there is no valid amount. */
  amount: number | null;
  month: Month;
}

/** The history of the dollar begins on January 3, 2011. */
export const FIRST_INVESTED_YEAR = 2011;

/** What the comparator shows when nothing was chosen yet: $ 100.000 of January 2020. */
export const DEFAULT_INVESTED = { amount: 100_000, month: 2020 * 12 } as const satisfies Invested;

export function writeInvested({ amount, month }: Invested): string {
  const params = new URLSearchParams();
  if (amount !== null) params.set("monto", String(amount));
  params.set("invertido", writeMonth(month));
  return params.toString();
}

/** Reads what writeInvested() wrote. Whatever is missing or unknown takes its default. */
export function readInvested(text: string): Invested & { amount: number } {
  const params = new URLSearchParams(text);
  return {
    amount: readAmount(params.get("monto")) ?? DEFAULT_INVESTED.amount,
    month: readMonth(params.get("invertido"), FIRST_INVESTED_YEAR) ?? DEFAULT_INVESTED.month,
  };
}

/** Which calculator a link is for. Two of them have a date, each under its own name. */
export function calculatorOf(text: string): "monedas" | "inflacion" | "inversion" {
  const params = new URLSearchParams(text);
  if (params.has("invertido")) return "inversion";
  return params.has("desde") ? "inflacion" : "monedas";
}
