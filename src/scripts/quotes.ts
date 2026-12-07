import { formatDateTime, formatPesos } from "../lib/format";
import { latestUpdate, type Rates } from "../lib/rates";

/**
 * Fills every element that has a data-quote attribute. Called after each
 * refresh, so a quote that is still missing at this point has no data.
 */
export function renderQuotes(rates: Rates) {
  for (const element of document.querySelectorAll<HTMLElement>("[data-quote]")) {
    const [source, id = ""] = (element.dataset.quote ?? "").split(":");
    const quote = (source === "dollar" ? rates.dollars : rates.currencies).get(id);

    if (element.dataset.field === "updated") {
      element.textContent = quote?.updatedAt
        ? `Actualizado: ${formatDateTime(quote.updatedAt)}`
        : "";
      continue;
    }

    const value = element.dataset.field === "buy" ? quote?.buy : quote?.sell;
    element.toggleAttribute("data-missing", value == null);
    element.textContent =
      value == null ? "Sin datos" : formatPesos(value, Number(element.dataset.decimals ?? 2));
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
