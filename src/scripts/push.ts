// The notifications of this browser: whether it can have them, and the
// subscription that lets the server send them.

import { PUBLIC_VAPID_KEY } from "astro:env/client";
import { parseSubscription, type Subscription } from "../lib/alerts";

/** Why this browser cannot have notifications, or null if it can. */
export function missingSupport(): string | null {
  if ("serviceWorker" in navigator && "PushManager" in window && "Notification" in window) return null;
  // Safari on the iPhone and the iPad only has them for sites on the home screen.
  if ("standalone" in navigator || /iPhone|iPad/.test(navigator.userAgent)) {
    return "En el iPhone y el iPad primero hay que agregar la página al inicio: tocá Compartir, después “Agregar a inicio”, y abrila desde ese ícono.";
  }
  return "Este navegador no puede recibir notificaciones. Probá con Chrome, Firefox, Edge o Safari.";
}

/** The subscription that this browser already has, if any. */
export async function currentSubscription(): Promise<PushSubscription | null> {
  if (missingSupport() || Notification.permission !== "granted") return null;
  const registration = await navigator.serviceWorker.getRegistration();
  return (await registration?.pushManager.getSubscription()) ?? null;
}

/** Asks for permission. It has to be the first thing after a click, or some browsers do not ask. */
export const askPermission = (): Promise<NotificationPermission> => Notification.requestPermission();

/** Subscribes this browser, or gives the subscription it already has. */
export async function subscribe(): Promise<Subscription> {
  await navigator.serviceWorker.register("/sw.js");
  const { pushManager } = await navigator.serviceWorker.ready;
  const options = { userVisibleOnly: true, applicationServerKey: PUBLIC_VAPID_KEY };
  const pushSubscription = await pushManager.subscribe(options).catch(async (error: unknown) => {
    // One made with other keys of the site gets in the way, and no longer works.
    const old = await pushManager.getSubscription();
    if (!old) throw error;
    await old.unsubscribe();
    return pushManager.subscribe(options);
  });
  const subscription = parseSubscription(pushSubscription.toJSON());
  if (!subscription) throw new Error("The browser gave a subscription that the server does not take");
  return subscription;
}
