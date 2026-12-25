import type { Page } from "@playwright/test";
import { DOLLAR_HISTORY_URL } from "../src/lib/history";
import { expect, test } from "./site";

const chart = (page: Page, name: string) => page.getByRole("region", { name, exact: true });
const presidents = (page: Page, name: string) =>
  chart(page, name).getByRole("list", { name: "Quién gobernaba" }).getByRole("listitem");

test.beforeEach(({ page }) => page.goto("/#graficos"));

test("shows who governed in each period", async ({ page }) => {
  const dollar = chart(page, "Historial del dólar");
  await expect(presidents(page, "Historial del dólar")).toHaveText(["Alberto Fernández", "Javier Milei"]);

  await dollar.getByRole("radio", { name: "Todo" }).check({ force: true });
  await expect(presidents(page, "Historial del dólar")).toHaveText([
    "Mauricio Macri",
    "Alberto Fernández",
    "Javier Milei",
  ]);

  await dollar.getByRole("checkbox", { name: "Presidentes" }).uncheck();
  await expect(presidents(page, "Historial del dólar")).toHaveCount(0);
});

test("reads the price of another day with the keyboard", async ({ page }) => {
  const dollar = chart(page, "Historial del dólar");
  const slider = dollar.getByRole("slider", { name: "Fecha" });
  await expect(dollar.getByRole("button", { name: /^Blue/ })).toContainText("$ 400,00");
  await expect(slider).toHaveAttribute("aria-valuetext", /^24 de diciembre de 2026: .*Gobierno: Javier Milei$/);

  await slider.press("Home");
  await expect(slider).toHaveAttribute("aria-valuetext", /^24 de diciembre de 2021: .*Gobierno: Alberto Fernández$/);
  await expect(dollar.getByRole("button", { name: /^Blue/ })).toContainText("$ 100,00");
});

test("follows the mouse, and goes back to the last day", async ({ page }) => {
  const dollar = chart(page, "Historial del dólar");
  const slider = dollar.getByRole("slider", { name: "Fecha" });
  await slider.hover({ position: { x: 80, y: 100 } });
  await expect(dollar.getByRole("button", { name: /^Blue/ })).toContainText("$ 100,00");
  await page.mouse.move(0, 0);
  await expect(dollar.getByRole("button", { name: /^Blue/ })).toContainText("$ 400,00");
});

test("hides a dollar and adjusts the others by inflation", async ({ page }) => {
  const dollar = chart(page, "Historial del dólar");
  await dollar.getByRole("button", { name: /^MEP/ }).click();
  await expect(dollar.getByRole("button", { name: /^MEP/ })).toContainText("Oculto");

  await dollar.getByRole("checkbox", { name: "Ajustar por inflación" }).check();
  await dollar.getByRole("slider", { name: "Fecha" }).press("Home");
  // A dollar of $ 100 in 2021 is $ 250 of today.
  await expect(dollar.getByRole("button", { name: /^Blue/ })).toContainText("$ 250");
});

test("shows the inflation of each month and of each year", async ({ page }) => {
  const monthly = chart(page, "Inflación mes a mes");
  await expect(monthly).toContainText("0,0% en noviembre de 2026");

  const yearly = chart(page, "Inflación año por año");
  await yearly.getByRole("radio", { name: "Todo" }).check({ force: true });
  await yearly.getByRole("slider", { name: "Año" }).press("Home");
  await expect(yearly).toContainText("25,0% en 1944");
});

test("has the same data in a table", async ({ page }) => {
  const yearly = chart(page, "Inflación año por año");
  await yearly.getByText("Ver los datos en una tabla").click();
  await expect(yearly.getByRole("row", { name: "2024 150,0%" })).toBeVisible();
});

test("tries again when a chart does not load", async ({ page, down }) => {
  down.add(DOLLAR_HISTORY_URL);
  await page.reload();
  const dollar = chart(page, "Historial del dólar");
  await expect(dollar.getByRole("alert")).toContainText("No se pudieron cargar los datos.");
  // The others do not depend on it.
  await expect(chart(page, "Riesgo país")).toContainText("800");

  down.clear();
  await dollar.getByRole("button", { name: "Reintentar" }).click();
  await expect(dollar.getByRole("button", { name: /^Blue/ })).toContainText("$ 400,00");
  await expect(dollar.getByRole("alert")).toHaveCount(0);
});
