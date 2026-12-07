import { fetchRates } from "../lib/rates";
import { setupCalculator } from "./calculator";
import { renderQuotes } from "./quotes";
import { setupTabs } from "./tabs";

const REFRESH_MS = 60_000;

setupTabs();
const calculator = setupCalculator();

async function refresh() {
  try {
    const rates = await fetchRates();
    renderQuotes(rates);
    calculator.update(rates);
  } catch (error) {
    console.error("No se pudieron obtener las cotizaciones:", error);
  }
}

refresh();
setInterval(refresh, REFRESH_MS);
