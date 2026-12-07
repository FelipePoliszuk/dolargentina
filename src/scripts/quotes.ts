import { formatPrice } from "../lib/format";
import type { Rates } from "../lib/rates";

/**
 * Fills every element that has a data-quote attribute. Called after each
 * refresh, so a quote that is still missing at this point has no data.
 */
export function renderQuotes(rates: Rates) {
  for (const element of document.querySelectorAll<HTMLElement>("[data-quote]")) {
    const [source, id = ""] = (element.dataset.quote ?? "").split(":");
    const quote = (source === "dollar" ? rates.dollars : rates.currencies).get(id);
    const value = element.dataset.field === "buy" ? quote?.buy : quote?.sell;
    element.toggleAttribute("data-missing", value == null);
    element.textContent = value == null ? "Sin datos" : formatPrice(value);
  }

  const lastUpdate = document.getElementById("last-update");
  if (lastUpdate) lastUpdate.textContent = new Date().toLocaleString();
}

/** Shows or hides the banner above the tabs. */
export function renderStatus(message: string | null) {
  const banner = document.getElementById("rates-status");
  const text = document.getElementById("rates-status-text");
  if (!banner || !text) return;
  text.textContent = message ?? "";
  banner.hidden = message === null;
}
