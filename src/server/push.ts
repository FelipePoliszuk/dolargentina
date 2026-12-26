import { sendNotification, WebPushError } from "web-push";
import type { Send } from "./check-alerts";

/** After a day the price is old, so a device that was off does not get the notification. */
const TTL_SECONDS = 24 * 60 * 60;
const TIMEOUT_MS = 10_000;

/** The keys that prove to the browsers that a notification comes from this site. */
export interface VapidKeys {
  publicKey: string;
  privateKey: string;
  /** Where the notification services can find who sends them. */
  subject: string;
}

/** Sends notifications through the service of each browser, encrypted so that it cannot read them. */
export const createSender =
  (vapidDetails: VapidKeys): Send =>
  async (subscription, message) => {
    try {
      await sendNotification(subscription, JSON.stringify(message), {
        vapidDetails,
        TTL: TTL_SECONDS,
        urgency: "high",
        timeout: TIMEOUT_MS,
      });
      return "sent";
    } catch (error) {
      const status = error instanceof WebPushError ? error.statusCode : null;
      if (status === 404 || status === 410) return "gone";
      console.error("A notification could not be sent:", status ?? error);
      return "failed";
    }
  };
