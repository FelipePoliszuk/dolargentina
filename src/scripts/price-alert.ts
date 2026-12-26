import type { DollarType } from "../data/rates";
import {
  describeAlert,
  describePlan,
  describeTarget,
  MAX_ALERTS,
  parseAlerts,
  planAlert,
  reliablePrices,
  type Alert,
} from "../lib/alerts";
import { formatPesos } from "../lib/format";
import { TIMEOUT_MS, type Rates } from "../lib/rates";
import { amountField } from "./amount-field";
import { get } from "./dom";
import { askPermission, currentSubscription, missingSupport, subscribe } from "./push";

/** A reason that the reader can understand. */
class Problem extends Error {}

/** Google can take ten seconds or more to know a browser that just subscribed. */
const RETRY_MS = 3000;
const RETRIES = 12;

/** Asks the server, which always answers with the alerts of this browser. */
async function request(method: string, path: string, body: unknown, retries = 0): Promise<Alert[]> {
  const response = await fetch(path, {
    method,
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
    // It waits for the notification service, so it takes longer than a price.
    signal: AbortSignal.timeout(2 * TIMEOUT_MS),
  });
  if (response.status === 503 && retries > 0) {
    await new Promise((resolve) => setTimeout(resolve, RETRY_MS));
    return request(method, path, body, retries - 1);
  }
  if (response.status === 409) {
    throw new Problem(`Ya tenés ${MAX_ALERTS} alertas, que es el máximo. Borrá una para agregar otra.`);
  }
  if (!response.ok) throw new Error(`${path} responded ${response.status}`);
  const { alerts } = await response.json();
  return parseAlerts(alerts);
}

/** The form and the list of PriceAlert.astro, if the page has them. */
export function setupPriceAlert() {
  const section = document.getElementById("alertas");
  if (!section) return null;

  const dollar = section.dataset.dollar as DollarType;
  const field = amountField("alert-price");
  const help = get("alert-price-help");
  const submit = get<HTMLButtonElement>("alert-submit");
  const status = get("alert-status");
  const list = get("alert-list");
  const items = list.querySelector("ul")!;
  const template = list.querySelector("template")!;

  /** What the dollar costs now. null while it loads, or if it is not reliable. */
  let current: number | null = null;
  let noPrice = "Cargando el precio de hoy…";
  let busy = false;

  /** Says what the alert would do, and lets it be created only if it would do something. */
  function renderPlan() {
    const { invalid } = field.read();
    const alert = readAlert();
    submit.disabled = busy || alert === null;
    help.hidden = invalid;
    if (current === null) help.textContent = noPrice;
    else if (alert) help.textContent = describePlan(alert, current);
    else help.textContent = `Ahora está a ${formatPesos(current)}. Poné un precio más alto o más bajo.`;
  }

  /** The alert that the form describes, or null if it is not ready. */
  function readAlert() {
    const { value } = field.read();
    return value === null || current === null ? null : planAlert(dollar, value, current);
  }

  function renderList(alerts: Alert[]) {
    items.replaceChildren(
      ...alerts.map((alert) => {
        const item = template.content.cloneNode(true) as DocumentFragment;
        const button = item.querySelector("button")!;
        const text = describeAlert(alert);
        item.querySelector("span")!.textContent = text;
        button.setAttribute("aria-label", `Borrar la alerta: ${text}`);
        button.addEventListener("click", () => run(() => remove(alert.id)));
        return item;
      }),
    );
    list.hidden = alerts.length === 0;
  }

  async function create() {
    const alert = readAlert();
    if (!alert) return "";

    const permission = await askPermission();
    if (permission === "denied") {
      throw new Problem(
        "Las notificaciones de este sitio están bloqueadas. Permitilas desde el ícono que está al lado de la dirección y probá de nuevo.",
      );
    }
    if (permission !== "granted") throw new Problem("Para avisarte hace falta que aceptes las notificaciones.");

    const first = list.hidden;
    if (first) status.textContent = "Un momento, la primera vez puede tardar hasta un minuto…";
    renderList(await request("POST", "/api/alerts", { subscription: await subscribe(), alert }, RETRIES));
    field.write(null);
    return first
      ? "Listo. Te mandamos una notificación de prueba. Si no la ves, revisá que tu dispositivo deje que el navegador las muestre."
      : `Listo. Te avisamos cuando ${describeTarget(alert)}.`;
  }

  async function remove(id: string) {
    const subscription = await currentSubscription();
    const { endpoint } = subscription ?? {};
    renderList(endpoint ? await request("DELETE", "/api/alerts", { endpoint, id }) : []);
    // The button that had the focus is gone.
    field.input.focus();
    return "Alerta borrada.";
  }

  /** Runs something that the reader asked for, one at a time, and says how it went. */
  async function run(action: () => Promise<string>) {
    if (busy) return;
    busy = true;
    submit.disabled = true;
    status.textContent = "Un momento…";
    try {
      status.textContent = await action();
    } catch (reason) {
      if (!(reason instanceof Problem)) console.error("No se pudo cambiar la alerta:", reason);
      status.textContent = reason instanceof Problem ? reason.message : "No se pudo. Probá de nuevo en un rato.";
    }
    busy = false;
    renderPlan();
  }

  async function loadList() {
    const subscription = await currentSubscription();
    if (!subscription) return;
    renderList(await request("POST", "/api/my-alerts", { endpoint: subscription.endpoint }));
  }

  const problem = missingSupport();
  if (problem) {
    status.textContent = problem;
    get("alert-form").hidden = true;
    return null;
  }

  field.input.addEventListener("input", renderPlan);
  get("alert-form").addEventListener("submit", (event) => {
    event.preventDefault();
    if (!submit.disabled) run(create);
  });
  loadList().catch((reason) => {
    console.error("No se pudieron cargar las alertas:", reason);
    status.textContent = "No se pudieron cargar tus alertas.";
  });

  return {
    /** Takes the prices that just arrived. */
    update({ dollars }: Rates) {
      current = reliablePrices(dollars).get(dollar) ?? null;
      noPrice = dollars.get(dollar)?.sell
        ? "El precio de venta de hoy está demasiado lejos del de compra y puede ser un error. Vas a poder crear la alerta cuando se corrija."
        : "Todavía no hay un precio de hoy para comparar.";
      renderPlan();
    },
  };
}
