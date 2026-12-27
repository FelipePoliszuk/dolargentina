import type { Page } from "@playwright/test";
import { wholesaleDollarUrls } from "../src/lib/central-bank";
import { DOLLAR_HISTORY_URL } from "../src/lib/history";
import { NOW } from "./responses";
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
    "Cristina Fernández",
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

test("compares the expected inflation with the real one", async ({ page }) => {
  const forecasts = chart(page, "Inflación esperada y la que fue");
  const slider = forecasts.getByRole("slider", { name: "Mes" });
  const value = (name: string) =>
    forecasts.getByRole("definition").filter({ has: page.locator(`xpath=../dt[normalize-space()="${name}"]`) });
  // At rest it shows the last forecast, which nobody can check yet.
  await expect(forecasts).toContainText("Inflación de los 12 meses hasta noviembre de 2027");
  await expect(value("Esperada")).toHaveText(["50,0%", "Encuesta de nov 2026"]);
  await expect(value("La que fue")).toHaveText(["Pendiente", "Sale en dic 2027"]);
  await expect(forecasts).toContainText("De los 114 pronósticos que ya se pueden comparar, 12 se quedaron cortos");

  await forecasts.getByRole("radio", { name: "2 años" }).check({ force: true });
  await slider.press("Home");
  await expect(value("La que fue")).toHaveText(["25,0%", "25 puntos menos"]);
  await expect(slider).toHaveAttribute(
    "aria-valuetext",
    "12 meses hasta diciembre de 2025: esperaban 50,0%, fue 25,0%. Gobierno: Javier Milei",
  );
  // The mouse finds the same months.
  const box = await slider.boundingBox();
  await slider.hover({ position: { x: (box?.width ?? 0) - 13, y: 100 } });
  await expect(value("La que fue")).toHaveText(["Pendiente", "Sale en dic 2027"]);
});

test("shows no government in the months to come", async ({ page }) => {
  const slider = chart(page, "Inflación esperada y la que fue").getByRole("slider", { name: "Mes" });
  await expect(slider).toHaveAttribute("aria-valuetext", /todavía no se sabe cuánto fue$/);
  await expect(presidents(page, "Inflación esperada y la que fue")).toHaveText(["Alberto Fernández", "Javier Milei"]);
});

test("puts what people look for the most first", async ({ page }) => {
  await expect(page.locator("#panel-graficos").getByRole("heading", { level: 2 })).toHaveText([
    "Historial del dólar",
    "Inflación año por año",
    "Riesgo país",
    "Reservas del Banco Central",
    "PBI: cuánto creció la economía",
    "Superávit y déficit del Estado",
    "Inflación mes a mes",
    "Inflación esperada y la que fue",
  ]);
});

test("shows how much the economy grew, with the months of the current year", async ({ page }) => {
  const gdp = chart(page, "PBI: cuánto creció la economía");
  const slider = gdp.getByRole("slider", { name: "Año" });
  await expect(gdp).toContainText("Creció 5,0% entre enero y junio de 2026");
  await expect(gdp).toContainText("Contra los mismos meses de 2025.");

  await slider.press("ArrowLeft");
  await expect(slider).toHaveAttribute(
    "aria-valuetext",
    /^Cayó 9,1% en 2025\. El PBI fue de US\$\s600\.000 millones, unos US\$\s13\.000 por habitante\. Gobierno: Javier Milei$/,
  );
  await slider.press("Home");
  await expect(gdp).toContainText("Quedó igual en 1994");
  await expect(gdp).toContainText("El tamaño en dólares está desde 2004.");

  await gdp.getByText("Ver los datos en una tabla").click();
  await expect(gdp.getByRole("row", { name: "2026 (a junio) 5,0% - -" })).toBeVisible();
  await expect(gdp.getByRole("row", { name: "2024 10,0% 600.000 13.000" })).toBeVisible();
});

test("shows the years with a surplus and with a deficit", async ({ page }) => {
  const budget = chart(page, "Superávit y déficit del Estado");
  const slider = budget.getByRole("slider", { name: "Año" });
  await expect(budget).toContainText("Superávit de 2,0% del PBI en 2025");
  await expect(budget).toContainText("Sin contar los intereses de la deuda: superávit de 3,0%.");

  await slider.press("ArrowLeft");
  await slider.press("ArrowLeft");
  await expect(slider).toHaveAttribute(
    "aria-valuetext",
    "Déficit de 3,0% del PBI en 2023. Sin contar los intereses de la deuda: déficit de 2,0%. Gobierno: Alberto Fernández y Javier Milei",
  );
  await slider.press("Home");
  await slider.press("ArrowRight");
  await expect(budget).toContainText("Equilibrio en 1994");

  await budget.getByRole("radio", { name: "10 años" }).check({ force: true });
  await expect(presidents(page, "Superávit y déficit del Estado")).toHaveText([
    "Mauricio Macri",
    "Alberto Fernández",
    "Javier Milei",
  ]);
  await budget.getByText("Ver los datos en una tabla").click();
  await expect(budget.getByRole("row")).toHaveCount(11);
  await expect(budget.getByRole("row", { name: "2020 -3,0% -2,0%" })).toBeVisible();
});

test("shows the reserves and how they changed in a year", async ({ page }) => {
  const reserves = chart(page, "Reservas del Banco Central");
  await expect(reserves).toContainText(/US\$\s30\.000 millones el 24 de diciembre de 2026/);
  await expect(reserves).toContainText("Lo mismo que un año antes.");

  await reserves.getByRole("radio", { name: "Todo" }).check({ force: true });
  await expect(presidents(page, "Reservas del Banco Central").first()).toHaveText("Carlos Menem");
  await reserves.getByText("Ver los datos en una tabla").click();
  await expect(reserves.getByRole("row", { name: "31/12/2023 20.000" })).toBeVisible();

  await reserves.getByRole("slider", { name: "Fecha" }).press("Home");
  await expect(reserves).toContainText("el 1 de enero de 1996");
  await expect(reserves).not.toContainText("un año antes");
});

test("has the same data in a table", async ({ page }) => {
  const yearly = chart(page, "Inflación año por año");
  await yearly.getByText("Ver los datos en una tabla").click();
  await expect(yearly.getByRole("row", { name: "2024 150,0%" })).toBeVisible();
});

test("shows the other dollars when the Central Bank does not answer", async ({ page, down }) => {
  const dollar = chart(page, "Historial del dólar");
  await expect(dollar.getByRole("button", { name: /^Mayorista/ })).toContainText("$ 400,00");

  for (const url of wholesaleDollarUrls(NOW.getTime())) down.add(url);
  await page.reload();
  await expect(dollar.getByRole("button", { name: /^Blue/ })).toContainText("$ 400,00");
  await expect(dollar.getByRole("button", { name: /^Mayorista/ })).toContainText("Sin datos");
  await expect(dollar.getByRole("alert")).toHaveCount(0);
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
