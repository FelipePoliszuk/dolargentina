import { CALCULATOR_CURRENCIES, type CurrencyCode } from "../data/rates";
import { convert, sellRates } from "../lib/convert";
import type { Rates } from "../lib/rates";

/** Wires the calculator form. Call update() whenever new rates arrive. */
export function setupCalculator() {
  const amount = document.querySelector<HTMLInputElement>("#amount");
  const from = document.querySelector<HTMLSelectElement>("#from");
  const to = document.querySelector<HTMLSelectElement>("#to");
  const result = document.querySelector<HTMLElement>("#result");
  let rates: Rates | null = null;

  const render = () => {
    if (!amount || !from || !to || !result) return;
    if (!rates) {
      result.textContent = "Cargando datos...";
      return;
    }
    const target = CALCULATOR_CURRENCIES.find(({ code }) => code === to.value);
    const value = convert(
      Number.parseFloat(amount.value) || 0,
      from.value as CurrencyCode,
      to.value as CurrencyCode,
      sellRates(rates),
    );
    result.textContent =
      value === null || !target
        ? "Conversión no disponible"
        : `${target.symbol} ${value.toFixed(4)}`;
  };

  amount?.addEventListener("input", render);
  from?.addEventListener("change", render);
  to?.addEventListener("change", render);

  return {
    update(next: Rates) {
      rates = next;
      render();
    },
  };
}
