import { formatPrice } from "../lib/format";
import type { Rates } from "../lib/rates";

/** Fills every element that has a data-quote attribute. */
export function renderQuotes(rates: Rates) {
  for (const element of document.querySelectorAll<HTMLElement>("[data-quote]")) {
    const [source, id = ""] = (element.dataset.quote ?? "").split(":");
    const quote = (source === "dollar" ? rates.dollars : rates.currencies).get(id);
    const value = element.dataset.field === "buy" ? quote?.buy : quote?.sell;
    element.textContent = formatPrice(value ?? null);
  }

  const lastUpdate = document.getElementById("last-update");
  if (lastUpdate) lastUpdate.textContent = new Date().toLocaleString();
}
