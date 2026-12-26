import { PUBLIC_VAPID_KEY } from "astro:env/client";
import { DATABASE_URL, VAPID_PRIVATE_KEY } from "astro:env/server";
import { openAlertStore, type AlertStore } from "./alert-store";
import { openDatabase } from "./database";
import { createSender } from "./push";

let store: Promise<AlertStore> | undefined;

/** The store of the site. It stays open while the server keeps running. */
export function getStore(): Promise<AlertStore> {
  store ??= openDatabase(DATABASE_URL).then(openAlertStore);
  // The next request tries again.
  store.catch(() => (store = undefined));
  return store;
}

/** Sends the notifications of the site. */
export function getSender(site: URL | undefined) {
  if (!PUBLIC_VAPID_KEY || !VAPID_PRIVATE_KEY || !site) throw new Error("The keys of the notifications are missing");
  return createSender({ publicKey: PUBLIC_VAPID_KEY, privateKey: VAPID_PRIVATE_KEY, subject: site.origin });
}
