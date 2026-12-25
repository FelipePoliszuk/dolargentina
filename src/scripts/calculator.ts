import { calculatorOf } from "../lib/link";
import { setupCurrencyCalculator } from "./currency-calculator";
import { get } from "./dom";
import { setupInflationCalculator } from "./inflation-calculator";
import { setupInvestmentCalculator } from "./investment-calculator";
import type { Tabs } from "./tabs";

/** Name of its tab in the URL. */
const TAB = "calculadora";

/** What each calculator needs from the tab. */
export interface CalculatorOptions {
  /** Keeps in the URL what was chosen, to share it or to find it after a reload. */
  save: (state: string) => void;
  /** Link to what was chosen. */
  link: () => string;
}

export interface Calculator {
  /** Takes what a link says. */
  apply(state: string): void;
  /** Shows the result of what was chosen. */
  render(): void;
}

/** Wires the tab with the calculators, which share its place in the URL. */
export function setupCalculator(tabs: Tabs) {
  const modes = [...document.querySelectorAll<HTMLInputElement>("[data-calculator]")];
  const mode = () => modes.find(({ checked }) => checked)?.value;

  // The prices of the currencies arrive every minute, also while another
  // calculator is open. The URL belongs to the one that is open.
  const optionsFor = (name: string): CalculatorOptions => ({
    save: (state) => {
      if (mode() === name) tabs.setState(TAB, state);
    },
    link: () => tabs.linkTo(TAB),
  });
  const currencies = setupCurrencyCalculator(optionsFor("monedas"));
  const calculators = new Map<string, Calculator>([
    ["monedas", currencies],
    ["inflacion", setupInflationCalculator(optionsFor("inflacion"))],
    ["inversion", setupInvestmentCalculator(optionsFor("inversion"))],
  ]);

  const open = () => {
    for (const { value, checked } of modes) get(`calculator-${value}`).hidden = !checked;
    calculators.get(mode() ?? "")?.render();
  };
  for (const input of modes) input.addEventListener("change", open);

  // The first time it also clears what some browsers keep after a reload.
  tabs.onState(TAB, (state) => {
    const next = calculatorOf(state);
    for (const input of modes) input.checked = input.value === next;
    calculators.get(next)?.apply(state);
    open();
  });

  return { update: currencies.update };
}
