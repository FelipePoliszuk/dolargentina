import { failureMessage, fetchRates, type Rates } from "../lib/rates";
import { setupCalculator } from "./calculator";
import { setupDollarChart } from "./dollar-chart";
import { setupInflationCharts } from "./inflation-chart";
import { setupFeaturedChart } from "./featured-chart";
import { renderQuotes, renderStatus } from "./quotes";
import { setupRiskChart } from "./risk-chart";
import { setupTabs } from "./tabs";

const REFRESH_MS = 60_000;

const tabs = setupTabs();
const featuredChart = setupFeaturedChart();
setupDollarChart();
setupInflationCharts();
setupRiskChart();
const calculator = setupCalculator(tabs);
const retryButton = document.querySelector<HTMLButtonElement>("#rates-retry");

// Last quotes that arrived. A failed refresh keeps the previous ones.
const rates: Rates = { dollars: new Map(), currencies: new Map(), ecb: null };
let busy = false;
let lastAttempt = 0;
let timer: number | undefined;

async function refresh() {
  if (busy) return;
  busy = true;
  lastAttempt = Date.now();
  window.clearTimeout(timer);
  if (retryButton) retryButton.disabled = true;

  const result = await fetchRates();
  if (result.dollars) rates.dollars = result.dollars;
  if (result.currencies) rates.currencies = result.currencies;
  if (result.ecb) rates.ecb = result.ecb;
  if (result.errors.length > 0) {
    console.error("No se pudieron obtener algunas cotizaciones:", ...result.errors);
  }

  renderQuotes(rates);
  featuredChart.update(rates);
  calculator.update(rates);
  renderStatus(failureMessage(result, rates));

  if (retryButton) retryButton.disabled = false;
  busy = false;
  if (document.visibilityState === "visible") {
    timer = window.setTimeout(refresh, REFRESH_MS);
  }
}

// Refresh only while the tab is visible, and catch up when it comes back.
document.addEventListener("visibilitychange", () => {
  window.clearTimeout(timer);
  if (document.visibilityState !== "visible") return;
  const wait = Math.max(0, lastAttempt + REFRESH_MS - Date.now());
  timer = window.setTimeout(refresh, wait);
});

retryButton?.addEventListener("click", refresh);
refresh();
