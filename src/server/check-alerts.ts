import { alertMessage, reliablePrices, type Message, type Subscription } from "../lib/alerts";
import type { QuoteMap } from "../lib/rates";
import type { AlertStore, PendingAlert } from "./alert-store";

/** What happened with a notification. "gone" is a browser that no longer takes them. */
export type Delivery = "sent" | "gone" | "failed";
export type Send = (subscription: Subscription, message: Message) => Promise<Delivery>;

/** Notifications of each check. The rest wait for the next one. */
const LIMIT = 500;
/** Notifications sent at the same time. */
const BATCH = 25;

/**
 * Notifies the alerts whose price has been reached. Each one is deleted
 * once it is sent, so it notifies only once. One that fails stays for the
 * next check.
 */
export async function checkAlerts(quotes: QuoteMap, store: AlertStore, send: Send): Promise<Record<Delivery, number>> {
  const prices = reliablePrices(quotes);
  const count = { sent: 0, gone: 0, failed: 0 };

  const notify = async ({ alert, subscription }: PendingAlert) => {
    const result = await send(subscription, alertMessage(alert, prices.get(alert.dollar)!));
    if (result === "sent") await store.remove(subscription.endpoint, alert.id);
    if (result === "gone") await store.removeAll(subscription.endpoint);
    count[result]++;
  };

  const pending = prices.size > 0 ? await store.reached(prices, LIMIT) : [];
  for (let i = 0; i < pending.length; i += BATCH) await Promise.all(pending.slice(i, i + BATCH).map(notify));
  return count;
}
