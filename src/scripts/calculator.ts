import { CURRENCIES, DOLLAR_RATES, type CurrencyCode, type DollarType } from "../data/rates";
import { convert, type Step } from "../lib/convert";
import { currencySymbol, formatAmount, formatPesos, parseAmount } from "../lib/format";
import type { Rates } from "../lib/rates";

const get = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;

/** "la compra del dólar blue ($ 1.640,00)", for the line under the result. */
function describeStep({ currency, side, price }: Step, dollar: DollarType): string {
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

/** Wires the calculator form. Call update() whenever new rates arrive. */
export function setupCalculator() {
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
    // The dollar type matters only when a conversion involves dollars.
    dollarField.hidden = source === target || (source !== "USD" && target !== "USD");
    for (const row of dollarRows) row.hidden = row.dataset.dollar !== dollarType;

    const text = amount.value.trim();
    const value = parseAmount(text);
    const invalid = text !== "" && value === null;
    if (invalid) amount.setAttribute("aria-invalid", "true");
    else amount.removeAttribute("aria-invalid");
    amountError.hidden = !invalid;

    if (!rates) return show("Cargando cotizaciones...");
    if (value === null) return show("", invalid ? "" : "Ingresá un monto para convertir.");

    const conversion = convert(value, source, target, rates, dollarType);
    if (!conversion) {
      return show("Conversión no disponible", "Falta una de las cotizaciones que necesita.");
    }
    const steps = conversion.steps.map((step) => describeStep(step, dollarType));
    show(
      formatAmount(conversion.value, target),
      steps.length > 0 ? `Se usa ${steps.join(" y ")}.` : "",
    );
  };

  amount.addEventListener("input", render);
  for (const select of [from, to, dollar]) select.addEventListener("change", render);
  get<HTMLButtonElement>("swap").addEventListener("click", () => {
    [from.value, to.value] = [to.value, from.value];
    render();
  });
  render();

  return {
    update(next: Rates) {
      rates = next;
      render();
    },
  };
}
