// The page of a dollar only needs the prices of the dollars.

import { dollarsFailureMessage, fetchDollars, type Rates } from "../lib/rates";
import { checkMemory } from "./check-memory";
import { setupFeaturedChart } from "./featured-chart";
import { setupPriceAlert } from "./price-alert";
import { renderQuotes, renderStatus } from "./quotes";
import { keepFresh } from "./refresh";

const chart = setupFeaturedChart();
const alert = setupPriceAlert();
// Last quotes that arrived. A failed refresh keeps the previous ones.
const rates: Rates = { dollars: new Map(), currencies: new Map(), ecb: null };

keepFresh(async () => {
  let message: string | null = null;
  try {
    rates.dollars = await fetchDollars(fetch, checkMemory);
  } catch (reason) {
    console.error("No se pudieron obtener las cotizaciones:", reason);
    message = dollarsFailureMessage(rates);
  }

  renderQuotes(rates);
  chart.update(rates);
  alert?.update(rates);
  renderStatus(message);
});
