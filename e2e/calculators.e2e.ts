import type { Page } from "@playwright/test";
import { MONTHLY_INFLATION_URL } from "../src/lib/history";
import { expect, test } from "./site";

// The calculators have fields with the same names, and only one is open. A
// role finds what is on the screen, unlike a label.
const amount = (page: Page) => page.getByRole("textbox", { name: "Cantidad" });
const choose = (page: Page, field: string, option: string) =>
  page.getByRole("combobox", { name: field, exact: true }).selectOption({ label: option });

test("starts the calculators with a date in January 2020", async ({ page }) => {
  await page.goto("/#calculadora");
  for (const name of ["Inflación", "¿Qué convenía?"]) {
    await page.getByRole("radio", { name }).check({ force: true });
    await expect(page.getByRole("combobox", { name: "Mes", exact: true })).toHaveValue("0");
    await expect(page.getByRole("combobox", { name: "Año", exact: true })).toHaveValue("2020");
  }
});

test.describe("currencies", () => {
  test("converts with the price of each direction", async ({ page }) => {
    await page.goto("/#calculadora");
    const result = page.getByRole("status", { name: "Equivale a" });

    await amount(page).fill("1.500,50");
    await choose(page, "De", "Dólar estadounidense");
    await choose(page, "A", "Peso argentino");
    await choose(page, "Tipo de dólar", "Dólar blue");
    await expect(result).toHaveText("$ 450.150,00");

    await page.getByRole("button", { name: "Invertir" }).click();
    await amount(page).fill("1000");
    await expect(result).toHaveText("US$ 2,50");
  });

  test("keeps the calculation in the URL", async ({ page }) => {
    await page.goto("/#calculadora?monto=100&de=EUR&a=ARS");
    await expect(page.getByRole("status", { name: "Equivale a" })).toHaveText("$ 33.000,00");

    await amount(page).fill("200");
    await expect(page).toHaveURL(/monto=200&de=EUR&a=ARS/);
    await page.reload();
    await expect(page.getByRole("status", { name: "Equivale a" })).toHaveText("$ 66.000,00");
  });

  test("explains what is wrong with an amount", async ({ page }) => {
    await page.goto("/#calculadora");
    await amount(page).fill("mil");
    await expect(amount(page)).toHaveAccessibleDescription(/Ingresá un número mayor o igual a cero/);
    await expect(amount(page)).toHaveAttribute("aria-invalid", "true");
  });
});

test.describe("inflation", () => {
  test("brings pesos to the last month and compares an income", async ({ page }) => {
    await page.goto("/#calculadora?monto=1000&desde=2020-01");
    // Prices went up 150% since then.
    await expect(page.getByRole("status", { name: "Equivale a" })).toHaveText("$ 2.500");

    const income = page.getByRole("textbox", { name: /Cuánto ganás ahora/ });
    await income.fill("2000");
    await expect(page.getByText("Perdiste contra la inflación")).toContainText("20,0% menos");
    await income.fill("3000");
    await expect(page.getByText("Le ganaste a la inflación")).toContainText("20,0% más");
  });

  test("tries again when the data does not load", async ({ page, down }) => {
    down.add(MONTHLY_INFLATION_URL);
    await page.goto("/#calculadora?monto=1000&desde=2020-01");
    const error = page.getByRole("alert").filter({ hasText: "No se pudo cargar la inflación." });
    await expect(error).toBeVisible();

    down.clear();
    await error.getByRole("button", { name: "Reintentar" }).click();
    await expect(page.getByRole("status", { name: "Equivale a" })).toHaveText("$ 2.500");
    await expect(error).toBeHidden();
  });
});

test.describe("investments", () => {
  test("says what was better and compares it with inflation", async ({ page }) => {
    await page.goto("/#calculadora");
    await page.getByRole("radio", { name: "¿Qué convenía?" }).check({ force: true });
    // A thousand dollars, bought at $ 100 and sold at $ 300. The MEP ones are sold at $ 240.
    await expect(page.getByRole("status", { name: "Convenía" })).toHaveText("Dólar blue");
    await expect(page.getByText("Hoy tendrías $ 300.000 y le ganabas a la inflación")).toContainText("$ 250.000");
    const panel = page.getByRole("tabpanel", { name: "Calculadora" });
    await expect(panel.getByRole("definition").filter({ hasText: "$ 300.000" })).toBeVisible();
    await expect(panel.getByRole("definition").filter({ hasText: "compra 20,0% más" })).toBeVisible();
    await expect(panel.getByRole("definition").filter({ hasText: "compra 4,0% menos" })).toBeVisible();

    await choose(page, "Año", "2025");
    await expect(page.getByRole("status", { name: "Convenía" })).toHaveText("Plazo fijo");
    await expect(page).toHaveURL(/monto=100000&invertido=2025-01$/);
  });

  test("does not compare months without inflation", async ({ page }) => {
    await page.goto("/#calculadora?monto=100000&invertido=2026-12");
    await expect(page.getByRole("status", { name: "Convenía" })).toHaveText("Sin resultado");
    await expect(page.getByText("La inflación de diciembre de 2026 todavía no se publicó.")).toBeVisible();
    await expect(page.getByText("Elegí un monto y una fecha para ver el gráfico.")).toBeVisible();
  });
});
