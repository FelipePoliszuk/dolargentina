/**
 * What the comparator puts side by side: two ways to invest pesos and, to
 * measure them, what it took to keep up with prices. The dollars are the
 * ones anybody can buy without a monthly limit.
 */
export const INVESTMENTS = [
  { id: "deposito", name: "Plazo fijo", color: "var(--deposit)" },
  { id: "blue", name: "Dólar blue", color: "var(--dollar-blue)" },
  { id: "bolsa", name: "Dólar MEP", color: "var(--dollar-bolsa)" },
  { id: "inflacion", name: "Inflación", color: "currentColor" },
] as const;

export type InvestmentId = (typeof INVESTMENTS)[number]["id"];
