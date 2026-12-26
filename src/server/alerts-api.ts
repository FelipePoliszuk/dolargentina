// What the page asks the server about its alerts. The address of the
// notifications of a browser is a secret that only it knows, so it also
// proves whose alerts they are. It goes in the body of each request: a URL
// would stay in the logs.

import {
  MAX_ALERTS,
  parseEndpoint,
  parseNewAlert,
  parseSubscription,
  welcomeMessage,
  type Alert,
} from "../lib/alerts";
import type { AlertStore } from "./alert-store";
import type { Send } from "./check-alerts";

const MAX_BODY = 4000;

const answer = (status: number, body: { alerts: Alert[] } | { error: string }) =>
  Response.json(body, { status, headers: { "Cache-Control": "no-store" } });

const wrongRequest = () => answer(400, { error: "The request is not valid" });

/** The fields of a JSON body, or none if it is something else. */
async function readBody(request: Request): Promise<Record<string, unknown>> {
  // Another site cannot send this type without asking first, and it gets a no.
  if (!request.headers.get("Content-Type")?.startsWith("application/json")) return {};
  const text = await request.text();
  if (text.length > MAX_BODY) return {};
  try {
    const body: unknown = JSON.parse(text);
    return typeof body === "object" && body !== null ? { ...body } : {};
  } catch {
    return {};
  }
}

/** { endpoint } → the alerts of that browser. */
export async function listAlerts(request: Request, store: AlertStore): Promise<Response> {
  const endpoint = parseEndpoint((await readBody(request)).endpoint);
  if (!endpoint) return wrongRequest();
  return answer(200, { alerts: await store.list(endpoint) });
}

/** { subscription, alert } → the alerts of that browser, with the new one. */
export async function createAlert(request: Request, store: AlertStore, send: Send): Promise<Response> {
  const body = await readBody(request);
  const subscription = parseSubscription(body.subscription);
  const alert = parseNewAlert(body.alert);
  if (!subscription || !alert) return wrongRequest();

  const { endpoint } = subscription;
  const alerts = await store.list(endpoint);
  if (alerts.length >= MAX_ALERTS) return answer(409, { error: "Too many alerts" });
  // The first notification checks that the browser exists before keeping
  // anything of it, and lets its owner see that they arrive.
  if (alerts.length === 0) {
    const result = await send(subscription, welcomeMessage(alert));
    // Google says this for a while after a browser subscribes, so the page tries again.
    if (result === "gone") return answer(503, { error: "The notification service does not know the browser yet" });
    if (result === "failed") return answer(502, { error: "The notification service failed" });
  }
  await store.add(subscription, alert);
  return answer(201, { alerts: await store.list(endpoint) });
}

/** { endpoint, id } → the alerts that are left. */
export async function deleteAlert(request: Request, store: AlertStore): Promise<Response> {
  const { endpoint: address, id } = await readBody(request);
  const endpoint = parseEndpoint(address);
  if (!endpoint || typeof id !== "string") return wrongRequest();
  await store.remove(endpoint, id);
  return answer(200, { alerts: await store.list(endpoint) });
}
