import { CURRENCIES, DOLLAR_RATES, type CurrencyCode, type DollarType } from "../data/rates";
import { convert, usesDollarType, type Step } from "../lib/convert";
import {
  currencySymbol,
  describeEcbRates,
  formatAmount,
  formatNumber,
  formatPesos,
  parseAmount,
} from "../lib/format";
import { readCalculation, writeCalculation } from "../lib/link";
import type { Rates } from "../lib/rates";
import { setupCopyLink } from "./copy-link";
import type { Tabs } from "./tabs";

/** Name of its tab in the URL. */
const TAB = "calculadora";

const get = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;

/** "a", "a y b", "a, b y c". */
const list = new Intl.ListFormat("es", { type: "conjunction" });

/** "la compra del dólar blue ($ 1.640,00)" */
function describePrice({ currency, side, price }: Step & { kind: "pesos" }, dollar: DollarType): string {
  const currencyData = CURRENCIES.find(({ id }) => id === currency);
  const name =
    currency === "USD"
      ? DOLLAR_RATES.find(({ id }) => id === dollar)?.name
      : currencyData?.name;
  const sideName = side === "buy" ? "compra" : "venta";
  // Names start with a capital for titles: "Dólar MEP" reads "dólar MEP" here.
  const inText = name ? name[0].toLowerCase() + name.slice(1) : currency;
  return `la ${sideName} del ${inText} (${formatPesos(price, currencyData?.decimals ?? 2)})`;
}

/** The prices a conversion used, for the line under the result. */
function describeSteps(steps: Step[], dollar: DollarType): string {
  // Between the pound and the zloty there are two ECB rates. They were
  // published together, so they are named only once.
  const ecb = steps.filter((step) => step.kind === "ecb");
  const parts = steps.flatMap((step) => {
    if (step.kind === "pesos") return describePrice(step, dollar);
    if (step !== ecb[0]) return [];
    return describeEcbRates(ecb.map(({ currency, perDollar }) => [currency, perDollar]), step.date);
  });
  return parts.length > 0 ? `Se usa ${list.format(parts)}.` : "";
}

/**
 * Wires the calculator form. Call update() whenever new rates arrive. What
 * is chosen stays in the URL, to share it or to find it after a reload.
 */
export function setupCalculator(tabs: Tabs) {
  const amount = get<HTMLInputElement>("amount");
  const prefix = get<HTMLElement>("amount-prefix");
  const amountError = get<HTMLElement>("amount-error");
  const from = get<HTMLSelectElement>("from");
  const to = get<HTMLSelectElement>("to");
  const dollar = get<HTMLSelectElement>("dollar");
  const dollarField = get<HTMLElement>("dollar-field");
  const result = get<HTMLOutputElement>("result");
  const rateUsed = get<HTMLElement>("rate-used");
  const dollarRows = document.querySelectorAll<HTMLElement>("[data-dollar]");
  let rates: Rates | null = null;

  const show = (value: string, detail = "") => {
    result.textContent = value;
    // Long amounts use a smaller font so they fit on one line on phones.
    result.toggleAttribute("data-long", value.length > 13);
    rateUsed.textContent = detail;
  };

  const render = () => {
    const source = from.value as CurrencyCode;
    const target = to.value as CurrencyCode;
    const dollarType = dollar.value as DollarType;

    prefix.textContent = currencySymbol(source);
    // The dollar type matters only when a conversion buys or sells dollars
    // for pesos, which includes the ECB currencies: they go through the dollar.
    dollarField.hidden = !usesDollarType(source, target);
    for (const row of dollarRows) row.hidden = row.dataset.dollar !== dollarType;

    const text = amount.value.trim();
    const value = parseAmount(text);
    const invalid = text !== "" && value === null;
    if (invalid) amount.setAttribute("aria-invalid", "true");
    else amount.removeAttribute("aria-invalid");
    amountError.hidden = !invalid;
    tabs.setState(TAB, writeCalculation({ amount: value, from: source, to: target, dollar: dollarType }));

    if (!rates) return show("Cargando cotizaciones...");
    if (value === null) return show("", invalid ? "" : "Ingresá un monto para convertir.");

    const conversion = convert(value, source, target, rates, dollarType);
    if (!conversion) {
      return show("Conversión no disponible", "Falta una de las cotizaciones que necesita.");
    }
    show(formatAmount(conversion.value, target), describeSteps(conversion.steps, dollarType));
  };

  amount.addEventListener("input", render);
  for (const select of [from, to, dollar]) select.addEventListener("change", render);
  get<HTMLButtonElement>("swap").addEventListener("click", () => {
    [from.value, to.value] = [to.value, from.value];
    render();
  });
  tabs.onState(TAB, (state) => {
    const link = readCalculation(state);
    amount.value = formatNumber(link.amount);
    from.value = link.from;
    to.value = link.to;
    dollar.value = link.dollar;
    render();
  });
  setupCopyLink("copy-calculation", () => tabs.linkTo(TAB));
  render();

  return {
    update(next: Rates) {
      rates = next;
      render();
    },
  };
}
