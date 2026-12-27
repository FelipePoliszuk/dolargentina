import type { Page } from "@playwright/test";
import { CHECK_URL, DOLLARS_URL } from "../src/lib/rates";
import { createAlert, deleteAlert, listAlerts } from "../src/server/alerts-api";
import type { Delivery } from "../src/server/check-alerts";
import { browser, openTestStore } from "../src/server/test-store";
import { expect, test } from "./site";

// The alerts need a server with a database, a notification service and a
// reader who accepts. Here the server is the real code with a database in
// memory, and the browser has invented versions of the rest.

const FORM = "/dolar-oficial#alertas";

/** Sets what a dollar costs and pays, with nothing to check it. */
async function setPrice(page: Page, casa: string, compra: number, venta: number) {
  for (const [url, json] of [[DOLLARS_URL, [{ casa, compra, venta }]], [CHECK_URL, []]] as const) {
    await page.route(url, (route) => route.fulfill({ json, headers: { "access-control-allow-origin": "*" } }));
  }
}

/** Notifications that work in any browser, for a reader who gives an answer to the question. */
const setNotifications = (page: Page, answer: NotificationPermission) =>
  page.addInitScript(
    ({ answer, subscription }) => {
      // It survives a reload, like the real one.
      const get = () => (sessionStorage.subscribed ? { ...subscription, toJSON: () => subscription } : null);
      const subscribe = async () => {
        sessionStorage.subscribed = "yes";
        return get();
      };
      const registration = { pushManager: { getSubscription: async () => get(), subscribe } };
      const define = (target: object, name: string, value: unknown) =>
        Object.defineProperty(target, name, { value, configurable: true });
      define(window, "PushManager", class {});
      const notification = {
        permission: sessionStorage.subscribed ? "granted" : "default",
        requestPermission: async () => (notification.permission = answer),
      };
      define(window, "Notification", notification);
      define(navigator, "serviceWorker", {
        ready: Promise.resolve(registration),
        register: async () => registration,
        getRegistration: async () => registration,
      });
    },
    { answer, subscription: browser("e2e") },
  );

/**
 * Answers what the page asks, as the server does. The notifications have the
 * results of the list, and the last one repeats. Gives the titles it sends.
 */
async function setServer(page: Page, ...results: Delivery[]): Promise<string[]> {
  const store = await openTestStore();
  const sent: string[] = [];
  await page.route("**/api/**", async (route) => {
    const asked = route.request();
    const request = new Request(asked.url(), {
      method: "POST",
      headers: { "Content-Type": asked.headers()["content-type"] ?? "" },
      body: asked.postData(),
    });
    const send = async (_: unknown, { title }: { title: string }) => {
      sent.push(title);
      return (results.length > 1 ? results.shift() : results[0]) ?? "sent";
    };
    const response = await (asked.url().endsWith("/my-alerts")
      ? listAlerts(request, store)
      : asked.method() === "DELETE"
        ? deleteAlert(request, store)
        : createAlert(request, store, send));
    await route.fulfill({ status: response.status, json: await response.json() });
  });
  return sent;
}

test("creates alerts, keeps them and deletes them", async ({ page }) => {
  await setPrice(page, "oficial", 1605, 1655);
  await setNotifications(page, "granted");
  const sent = await setServer(page);
  await page.goto("/");
  await expect(page.getByRole("link", { name: "Crear una alerta" })).toHaveAttribute("href", "/dolar-blue#alertas");
  await page.goto("/dolar-oficial");
  await page.getByRole("link", { name: "Avisarme cuando llegue a un precio" }).click();

  const price = page.getByRole("textbox", { name: "Precio de venta" });
  const submit = page.getByRole("button", { name: "Avisarme" });
  await expect(price).toHaveAccessibleDescription(/^Ahora está a \$\s1\.655,00\./);
  await expect(submit).toBeDisabled();
  await price.fill("1.700");
  await expect(price).toHaveAccessibleDescription(/^Te avisamos cuando suba a \$\s1\.700, un 2,7\s?% más que ahora\./);
  await submit.click();

  const status = page.locator("#alert-status");
  await expect(status).toContainText("Te mandamos una notificación de prueba.");
  await expect(price).toHaveValue("");
  await price.fill("1300,50");
  await price.press("Enter");
  await expect(status).toHaveText(/^Listo\. Te avisamos cuando baje a \$\s1\.300,50\.$/);
  expect(sent).toEqual(["Las alertas funcionan"]);

  await page.reload();
  const alerts = page.locator("#alert-list").getByRole("listitem");
  await expect(alerts).toHaveText([/^Dólar oficial: cuando suba a \$\s1\.700/, /^Dólar oficial: cuando baje a/]);
  await page.getByRole("button", { name: /^Borrar la alerta: Dólar oficial: cuando suba/ }).click();
  await expect(alerts).toHaveText([/cuando baje a/]);
  await alerts.getByRole("button").click();
  await expect(page.locator("#alert-list")).toBeHidden();
  await expect(status).toHaveText("Alerta borrada.");
});

test("explains why an alert was not created", async ({ page }) => {
  await setPrice(page, "oficial", 1605, 1655);
  await setNotifications(page, "denied");
  await setServer(page);
  await page.goto(FORM);
  await page.getByRole("textbox", { name: "Precio de venta" }).fill("1700");
  await page.getByRole("button", { name: "Avisarme" }).click();
  await expect(page.locator("#alert-status")).toContainText("Las notificaciones de este sitio están bloqueadas.");
  await expect(page.locator("#alert-list")).toBeHidden();
  // What was written stays, to try again.
  await expect(page.getByRole("textbox", { name: "Precio de venta" })).toHaveValue("1700");
});

test("says that it failed if the notifications do not arrive", async ({ page }) => {
  await setPrice(page, "oficial", 1605, 1655);
  await setNotifications(page, "granted");
  await setServer(page, "failed");
  await page.goto(FORM);
  await page.getByRole("textbox", { name: "Precio de venta" }).fill("1700");
  await page.getByRole("button", { name: "Avisarme" }).click();
  await expect(page.locator("#alert-status")).toHaveText("No se pudo. Probá de nuevo en un rato.");
  await expect(page.getByRole("button", { name: "Avisarme" })).toBeEnabled();
});

test("tries again while the notification service does not know the browser", async ({ page }) => {
  await setPrice(page, "oficial", 1605, 1655);
  await setNotifications(page, "granted");
  const sent = await setServer(page, "gone", "sent");
  await page.goto(FORM);
  await page.getByRole("textbox", { name: "Precio de venta" }).fill("1700");
  await page.getByRole("button", { name: "Avisarme" }).click();
  await expect(page.locator("#alert-status")).toContainText("la primera vez puede tardar");
  await expect(page.locator("#alert-list").getByRole("listitem")).toHaveCount(1);
  expect(sent).toHaveLength(2);
});

test("does not compare with a price that looks wrong", async ({ page }) => {
  // The ones of the CCL dollar on December 24, 2024.
  await setPrice(page, "contadoconliqui", 1028.6, 1198.8);
  await setNotifications(page, "granted");
  await page.goto("/dolar-ccl#alertas");
  const price = page.getByRole("textbox", { name: "Precio de venta" });
  await expect(price).toHaveAccessibleDescription(/puede ser un error/);
  await price.fill("1300");
  await expect(page.getByRole("button", { name: "Avisarme" })).toBeDisabled();
});

test("tells who has an iPhone to add the page to the home screen", async ({ page }) => {
  await page.addInitScript(() => {
    // Safari there does not have it until then.
    Reflect.deleteProperty(window, "PushManager");
    Object.defineProperty(navigator, "standalone", { value: false });
  });
  await page.goto(FORM);
  await expect(page.locator("#alert-status")).toContainText("Agregar a inicio");
  await expect(page.getByRole("textbox", { name: "Precio de venta" })).toBeHidden();
});

test("the check of the prices needs the secret", async ({ request }) => {
  for (const Authorization of ["", "Bearer ", "Bearer undefined"]) {
    expect((await request.get("/api/check-alerts", { headers: { Authorization } })).status()).toBe(401);
  }
});

/** What the test replaces inside the service worker, to see it from here. */
interface Worker {
  registration: { showNotification(title: string, options: object): Promise<void> };
  clients: { openWindow(url: string): Promise<void> };
  shown: Promise<{ title: string; options: { data: unknown } }>;
  opened: Promise<string>;
}

// Only Chromium can deliver an invented notification to the service worker.
test("shows a notification, and opens the page of its dollar", async ({ page, context, baseURL, browserName }) => {
  test.skip(browserName !== "chromium");
  await page.goto("/");
  const devtools = await context.newCDPSession(page);
  const registered = new Promise<string>((resolve) => {
    devtools.on("ServiceWorker.workerRegistrationUpdated", ({ registrations: [first] }) => {
      if (first) resolve(first.registrationId);
    });
  });
  await devtools.send("ServiceWorker.enable");
  const starts = context.waitForEvent("serviceworker");
  await page.evaluate(async () => {
    await navigator.serviceWorker.register("/sw.js");
    const { active } = await navigator.serviceWorker.ready;
    // Until it is active, a notification can get lost.
    while (active?.state !== "activated") await new Promise((resolve) => setTimeout(resolve, 20));
  });
  const worker = await starts;

  await worker.evaluate(() => {
    const scope = self as unknown as Worker;
    scope.shown = new Promise((resolve) => {
      scope.registration.showNotification = async (title, options) => resolve({ title, options: { data: null, ...options } });
    });
    scope.opened = new Promise((resolve) => {
      scope.clients.openWindow = async (url) => resolve(url);
    });
  });
  await devtools.send("ServiceWorker.deliverPushMessage", {
    origin: baseURL!,
    registrationId: await registered,
    data: JSON.stringify({ title: "Dólar blue a $ 1.700", body: "Llegó", tag: "7", url: "/dolar-blue" }),
  });
  expect(await worker.evaluate(() => (self as unknown as Worker).shown)).toMatchObject({
    title: "Dólar blue a $ 1.700",
    options: { body: "Llegó", tag: "7" },
  });

  const opened = await worker.evaluate(async () => {
    const scope = self as unknown as Worker;
    const { options } = await scope.shown;
    const notification = { ...options, close: () => {} };
    self.dispatchEvent(Object.assign(new Event("notificationclick"), { notification, waitUntil: () => {} }));
    return scope.opened;
  });
  expect(opened).toBe("/dolar-blue");
});
