import type { Page } from "@playwright/test";
import { dollarPricesUrl } from "../src/lib/history";
import { CHECK_URL, CURRENCIES_URL, DOLLARS_URL, ECB_URL } from "../src/lib/rates";
import { NOW } from "./responses";
import { expect, test } from "./site";

/** The card of a dollar or a currency. */
const card = (page: Page, name: string) =>
  page.getByRole("article").filter({ has: page.getByRole("heading", { name, exact: true }) });

test("shows both prices of each dollar, in the time of Argentina", async ({ page }) => {
  await page.goto("/");

  await expect(page.getByRole("article")).toHaveCount(7);
  await expect(card(page, "Dólar oficial").getByRole("definition")).toHaveText(["$ 300,00", "$ 400,00"]);
  await expect(card(page, "Dólar MEP").getByRole("definition")).toHaveText(["$ 240,00", "$ 250,00"]);
  await expect(card(page, "Dólar MEP")).toContainText("11:30");
  // The featured one starts with what it costs.
  await expect(card(page, "Dólar blue").getByRole("definition")).toHaveText(["$ 400,00", "$ 300,00"]);
  await expect(card(page, "Dólar blue")).toContainText("11:30");
});

/** The first source has a wrong MEP dollar, as the one of December 24, 2026: 16% over the last close. */
const setWrongPrice = (page: Page) =>
  page.route(DOLLARS_URL, (route) =>
    route.fulfill({
      json: [
        { casa: "bolsa", compra: 230, venta: 290 },
        { casa: "blue", compra: 310, venta: 410 },
      ],
      headers: { "access-control-allow-origin": "*" },
    }),
  );

test("does not show a wrong price of the first source", async ({ page }) => {
  await setWrongPrice(page);
  await page.goto("/");
  await expect(card(page, "Dólar MEP").getByRole("definition")).toHaveText(["$ 240,00", "$ 250,00"]);
  // A small difference is not an error.
  await expect(card(page, "Dólar blue").getByRole("definition")).toHaveText(["$ 410,00", "$ 310,00"]);
});

test("remembers the second source for an hour, in every page", async ({ page, down }) => {
  await setWrongPrice(page);
  await page.goto("/");
  await expect(card(page, "Dólar MEP")).toContainText("$ 250,00");

  down.add(CHECK_URL);
  await card(page, "Dólar MEP").getByRole("link").click();
  const mep = page.getByRole("article").filter({ has: page.getByRole("heading", { level: 1 }) });
  await expect(mep).toContainText("$ 250,00");

  await page.clock.setFixedTime(NOW.getTime() + 61 * 60_000);
  await page.reload();
  await expect(mep).toContainText("Sin datos");
  await expect(mep.getByRole("img", { name: /^Dólar MEP, último año: .* el más alto, \$\s250,00/ })).toBeVisible();
  await page.goto("/");
  await expect(card(page, "Dólar MEP").getByRole("definition")).toHaveText(["Sin datos", "Sin datos"]);
  await expect(card(page, "Dólar blue").getByRole("definition")).toHaveText(["$ 410,00", "$ 310,00"]);
});

test("needs only one of the two sources of the dollar", async ({ page, down }) => {
  for (const url of [DOLLARS_URL, CHECK_URL]) {
    down.clear();
    down.add(url);
    await page.goto("/");
    await expect(card(page, "Dólar MEP").getByRole("definition")).toHaveText(["$ 240,00", "$ 250,00"]);
    await expect(page.getByRole("alert")).toBeHidden();
  }
});

test("does not wait long for the second source", async ({ page }) => {
  // It never answers.
  await page.route(CHECK_URL, () => {});
  await page.goto("/");
  await expect(card(page, "Dólar MEP").getByRole("definition")).toHaveText(["$ 240,00", "$ 250,00"], { timeout: 8000 });
});

test("shows the last year of the featured dollar", async ({ page }) => {
  await page.goto("/");
  const blue = card(page, "Dólar blue");
  const chart = blue.getByRole("img", { name: /^Dólar blue, último año: .* más bajo fue \$ 400,00 / });
  await expect(chart).toBeVisible();

  await chart.hover({ position: { x: 5, y: 60 } });
  await expect(blue).toContainText(/\d+ (dic|ene): \$\s400,00/);
  await page.mouse.move(0, 0);
  await expect(blue).toContainText("Último año");

  await blue.getByRole("link", { name: "Ver todo el historial" }).click();
  await expect(page.getByRole("region", { name: "Historial del dólar" })).toBeVisible();
});

test("does not ask for the last year in another tab", async ({ page }) => {
  const requests: string[] = [];
  page.on("request", (request) => requests.push(request.url()));
  await page.goto("/#monedas");
  await expect(card(page, "Euro").getByRole("definition")).toHaveText(["$ 330,00", "$ 440,00"]);
  expect(requests).not.toContain(dollarPricesUrl("blue"));

  await page.getByRole("tab", { name: "Dólar", exact: true }).click();
  await expect(card(page, "Dólar blue").getByRole("img", { name: /^Dólar blue, último año/ })).toBeVisible();
});

test("prices the pound and the zloty with the official dollar", async ({ page }) => {
  await page.goto("/#monedas");

  await expect(card(page, "Euro").getByRole("definition")).toHaveText(["$ 330,00", "$ 440,00"]);
  // A pound is 1 / 0.8 dollars, and a zloty is 1 / 4.
  await expect(card(page, "Libra esterlina").getByRole("definition")).toHaveText(["$ 375,00", "$ 500,00"]);
  await expect(card(page, "Zloty polaco").getByRole("definition")).toHaveText(["$ 75,00", "$ 100,00"]);
});

test("says that the prices could not load, and tries again", async ({ page, down }) => {
  for (const url of [DOLLARS_URL, CHECK_URL, CURRENCIES_URL, ECB_URL, dollarPricesUrl("blue")]) down.add(url);
  await page.goto("/");

  const warning = page.getByRole("alert");
  await expect(warning).toContainText("No se pudieron cargar las cotizaciones.");
  await expect(card(page, "Dólar blue").getByRole("definition")).toHaveText(["Sin datos", "Sin datos"]);
  const noChart = page.getByText("No se pudo cargar el gráfico.");
  await expect(noChart).toBeVisible();

  down.clear();
  await warning.getByRole("button", { name: "Reintentar" }).click();
  await expect(card(page, "Dólar blue").getByRole("definition")).toHaveText(["$ 400,00", "$ 300,00"]);
  await expect(card(page, "Dólar blue").getByRole("img", { name: /^Dólar blue, último año/ })).toBeVisible();
  await expect(noChart).toBeHidden();
  await expect(warning).toBeHidden();
});

test("shows what arrived when one source fails", async ({ page, down }) => {
  down.add(ECB_URL);
  await page.goto("/#monedas");

  await expect(page.getByRole("alert")).toContainText("No se pudieron cargar algunas cotizaciones.");
  await expect(card(page, "Euro").getByRole("definition")).toHaveText(["$ 330,00", "$ 440,00"]);
  await expect(card(page, "Zloty polaco").getByRole("definition")).toHaveText(["Sin datos", "Sin datos"]);
});
