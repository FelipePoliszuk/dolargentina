import { ECB_CURRENCIES } from "../data/rates";
import { describeEcbRates, formatDateTime, formatPesos, type PerDollar } from "../lib/format";
import { latestUpdate, quoteByKey, type Rates } from "../lib/rates";

/** Makes what follows the decimal comma smaller, to tell the pesos from afar. */
function shrinkCents(element: HTMLElement) {
  const [pesos, cents] = (element.textContent ?? "").split(",");
  if (!cents) return;
  const small = document.createElement("span");
  small.className = "text-[0.5em] tracking-tight";
  small.textContent = `,${cents}`;
  element.replaceChildren(pesos, small);
}

/**
 * Fills every element that has a data-quote attribute. Called after each
 * refresh, so a quote that is still missing at this point has no data.
 */
export function renderQuotes(rates: Rates) {
  for (const element of document.querySelectorAll<HTMLElement>("[data-quote]")) {
    const quote = quoteByKey(rates, element.dataset.quote ?? "");

    if (element.dataset.field === "updated") {
      element.toggleAttribute("data-missing", !quote?.updatedAt);
      element.textContent = quote?.updatedAt ? formatDateTime(quote.updatedAt) : "";
      continue;
    }

    const value = element.dataset.field === "buy" ? quote?.buy : quote?.sell;
    element.toggleAttribute("data-missing", value == null);
    element.textContent =
      value == null ? "Sin datos" : formatPesos(value, Number(element.dataset.decimals ?? 2));
    if (value != null && element.hasAttribute("data-small-cents")) shrinkCents(element);
  }

  // The note that says where the price of the ECB currencies comes from.
  // Until their rates arrive it keeps its generic text.
  const note = document.getElementById("ecb-rates");
  const ecbRates = ECB_CURRENCIES.flatMap(({ id }): PerDollar[] => {
    const perDollar = rates.ecb?.perDollar.get(id);
    return perDollar === undefined ? [] : [[id, perDollar]];
  });
  if (note && rates.ecb && ecbRates.length > 0) {
    note.textContent = describeEcbRates(ecbRates, rates.ecb.date);
  }

  // The time DolarAPI last updated a quote, not the time of this request:
  // on weekends and holidays the quotes stay at the last business day.
  const lastUpdate = document.getElementById("last-update");
  const latest = latestUpdate(rates);
  if (lastUpdate) lastUpdate.textContent = latest ? formatDateTime(latest) : "sin datos";
}

/** Shows or hides the banner above the tabs. */
export function renderStatus(message: string | null) {
  const banner = document.getElementById("rates-status");
  const text = document.getElementById("rates-status-text");
  if (!banner || !text) return;
  text.textContent = message ?? "";
  banner.hidden = message === null;
}
