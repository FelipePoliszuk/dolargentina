import { failureMessage, fetchRates, type Rates } from "../lib/rates";
import { setupCalculator } from "./calculator";
import { checkMemory } from "./check-memory";
import { setupDailyCharts } from "./daily-charts";
import { setupDollarChart } from "./dollar-chart";
import { setupExpectedInflationChart } from "./expected-inflation-chart";
import { setupInflationCharts } from "./inflation-chart";
import { setupFeaturedChart } from "./featured-chart";
import { renderQuotes, renderStatus } from "./quotes";
import { keepFresh } from "./refresh";
import { setupTabs } from "./tabs";
import { setupYearlyCharts } from "./yearly-charts";

const tabs = setupTabs();
const featuredChart = setupFeaturedChart();
setupDollarChart();
setupInflationCharts();
setupExpectedInflationChart();
setupDailyCharts();
setupYearlyCharts();
const calculator = setupCalculator(tabs);

// Last quotes that arrived. A failed refresh keeps the previous ones.
const rates: Rates = { dollars: new Map(), currencies: new Map(), ecb: null };

keepFresh(async () => {
  const result = await fetchRates(fetch, checkMemory);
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
});
