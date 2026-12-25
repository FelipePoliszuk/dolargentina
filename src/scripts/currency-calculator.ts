import { CURRENCIES, DOLLAR_RATES, type CurrencyCode, type DollarType } from "../data/rates";
import { convert, usesDollarType, type Step } from "../lib/convert";
import { currencySymbol, describeEcbRates, formatAmount, formatPesos } from "../lib/format";
import { readCalculation, writeCalculation } from "../lib/link";
import type { Rates } from "../lib/rates";
import { amountField } from "./amount-field";
import type { Calculator, CalculatorOptions } from "./calculator";
import { get } from "./dom";
import { setupResult } from "./result";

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

/** Wires the calculator of currencies. Call update() whenever new rates arrive. */
export function setupCurrencyCalculator({
  save,
  link,
}: CalculatorOptions): Calculator & { update(next: Rates): void } {
  const amount = amountField("amount");
  const from = get<HTMLSelectElement>("from");
  const to = get<HTMLSelectElement>("to");
  const dollar = get<HTMLSelectElement>("dollar");
  const dollarField = get("dollar-field");
  const dollarRows = document.querySelectorAll<HTMLElement>("[data-dollar]");
  const show = setupResult("result", link);
  let rates: Rates | null = null;

  const render = () => {
    const source = from.value as CurrencyCode;
    const target = to.value as CurrencyCode;
    const dollarType = dollar.value as DollarType;

    amount.prefix.textContent = currencySymbol(source);
    // The dollar type matters only when a conversion buys or sells dollars
    // for pesos, which includes the ECB currencies: they go through the dollar.
    dollarField.hidden = !usesDollarType(source, target);
    for (const row of dollarRows) row.hidden = row.dataset.dollar !== dollarType;

    const { value, invalid } = amount.read();
    save(writeCalculation({ amount: value, from: source, to: target, dollar: dollarType }));

    if (!rates) return show("Cargando cotizaciones...");
    if (value === null) return show("", invalid ? "" : "Ingresá un monto para convertir.");

    const conversion = convert(value, source, target, rates, dollarType);
    if (!conversion) {
      return show("Conversión no disponible", "Falta una de las cotizaciones que necesita.");
    }
    show(formatAmount(conversion.value, target), describeSteps(conversion.steps, dollarType));
  };

  amount.input.addEventListener("input", render);
  for (const select of [from, to, dollar]) select.addEventListener("change", render);
  get<HTMLButtonElement>("swap").addEventListener("click", () => {
    [from.value, to.value] = [to.value, from.value];
    render();
  });

  return {
    apply(state) {
      const calculation = readCalculation(state);
      amount.write(calculation.amount);
      from.value = calculation.from;
      to.value = calculation.to;
      dollar.value = calculation.dollar;
    },
    render,
    update(next) {
      rates = next;
      render();
    },
  };
}
