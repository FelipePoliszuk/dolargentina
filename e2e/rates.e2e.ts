import type { Page } from "@playwright/test";
import { CURRENCIES_URL, DOLLARS_URL, ECB_URL } from "../src/lib/rates";
import { expect, test } from "./site";

/** The card of a dollar or a currency. */
const card = (page: Page, name: string) =>
  page.getByRole("article").filter({ has: page.getByRole("heading", { name, exact: true }) });

test("shows both prices of each dollar, in the time of Argentina", async ({ page }) => {
  await page.goto("/");

  await expect(page.getByRole("article")).toHaveCount(7);
  await expect(card(page, "Dólar blue").getByRole("definition")).toHaveText(["$ 300,00", "$ 400,00"]);
  await expect(card(page, "Dólar MEP").getByRole("definition")).toHaveText(["$ 200,00", "$ 250,00"]);
  await expect(card(page, "Dólar blue")).toContainText("11:30");
});

test("prices the pound and the zloty with the official dollar", async ({ page }) => {
  await page.goto("/#monedas");

  await expect(card(page, "Euro").getByRole("definition")).toHaveText(["$ 330,00", "$ 440,00"]);
  // A pound is 1 / 0.8 dollars, and a zloty is 1 / 4.
  await expect(card(page, "Libra esterlina").getByRole("definition")).toHaveText(["$ 375,00", "$ 500,00"]);
  await expect(card(page, "Zloty polaco").getByRole("definition")).toHaveText(["$ 75,00", "$ 100,00"]);
});

test("says that the prices could not load, and tries again", async ({ page, down }) => {
  for (const url of [DOLLARS_URL, CURRENCIES_URL, ECB_URL]) down.add(url);
  await page.goto("/");

  const warning = page.getByRole("alert");
  await expect(warning).toContainText("No se pudieron cargar las cotizaciones.");
  await expect(card(page, "Dólar blue").getByRole("definition")).toHaveText(["Sin datos", "Sin datos"]);

  down.clear();
  await warning.getByRole("button", { name: "Reintentar" }).click();
  await expect(card(page, "Dólar blue").getByRole("definition")).toHaveText(["$ 300,00", "$ 400,00"]);
  await expect(warning).toBeHidden();
});

test("shows what arrived when one source fails", async ({ page, down }) => {
  down.add(ECB_URL);
  await page.goto("/#monedas");

  await expect(page.getByRole("alert")).toContainText("No se pudieron cargar algunas cotizaciones.");
  await expect(card(page, "Euro").getByRole("definition")).toHaveText(["$ 330,00", "$ 440,00"]);
  await expect(card(page, "Zloty polaco").getByRole("definition")).toHaveText(["Sin datos", "Sin datos"]);
});
