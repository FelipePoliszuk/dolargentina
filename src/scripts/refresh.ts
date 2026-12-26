const REFRESH_MS = 60_000;

/**
 * Calls `load` now and every minute, and when the reader asks for it with
 * the button of RatesStatus.astro. It stops while the browser tab is
 * hidden, and catches up when it comes back.
 */
export function keepFresh(load: () => Promise<void>) {
  const retryButton = document.querySelector<HTMLButtonElement>("#rates-retry");
  let busy = false;
  let lastAttempt = 0;
  let timer: number | undefined;

  const refresh = async () => {
    if (busy) return;
    busy = true;
    lastAttempt = Date.now();
    window.clearTimeout(timer);
    if (retryButton) retryButton.disabled = true;

    await load();

    if (retryButton) retryButton.disabled = false;
    busy = false;
    if (document.visibilityState === "visible") {
      timer = window.setTimeout(refresh, REFRESH_MS);
    }
  };

  document.addEventListener("visibilitychange", () => {
    window.clearTimeout(timer);
    if (document.visibilityState !== "visible") return;
    const wait = Math.max(0, lastAttempt + REFRESH_MS - Date.now());
    timer = window.setTimeout(refresh, wait);
  });

  retryButton?.addEventListener("click", refresh);
  refresh();
}
