import { DOLLAR_RATES } from "../src/data/rates";
import { CHECK_URL, DOLLARS_URL } from "../src/lib/rates";
import { expect, test } from "./site";

test("opens the page of a dollar from its card, and goes back", async ({ page }) => {
  await page.goto("/");
  for (const { name, path } of DOLLAR_RATES.filter(({ id }) => id !== "blue")) {
    await expect(page.getByRole("link", { name, exact: true })).toHaveAttribute("href", path);
  }

  // The whole card is the link, not only the name.
  await page.getByRole("article").filter({ hasText: "Dólar MEP" }).click({ position: { x: 200, y: 90 } });
  await expect(page).toHaveURL(/\/dolar-mep\/?$/);
  await expect(page).toHaveTitle(/^Dólar MEP hoy/);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Dólar MEP hoy");
  await expect(page.getByRole("article").getByRole("definition")).toHaveText(["$ 250,00", "$ 240,00"]);
  await expect(page.getByRole("heading", { level: 2 })).toHaveText([
    "Avisarme cuando llegue a un precio",
    "Qué es",
    "Quién lo puede comprar",
    "MEP o CCL",
  ]);

  await page.goBack();
  await page.getByRole("link", { name: "Qué es y quién lo puede comprar" }).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Dólar blue hoy");
});

test("shows more years of a dollar", async ({ page }) => {
  await page.goto("/dolar-mep");
  const chart = page.getByRole("img", { name: /^Dólar MEP/ });
  await expect(chart).toHaveAccessibleName(/^Dólar MEP, último año: .* más bajo fue \$\s250,00 y el más alto, \$\s250,00/);

  // Before 2024 it was at 100 pesos.
  await page.getByRole("radio", { name: "5 años" }).check({ force: true });
  await expect(chart).toHaveAccessibleName(/^Dólar MEP, últimos 5 años: .* más bajo fue \$\s100,00/);
  await page.getByRole("radio", { name: "Todo" }).check({ force: true });
  await expect(chart).toHaveAccessibleName(/^Dólar MEP, desde 2019: /);

  await chart.hover({ position: { x: 5, y: 60 } });
  await expect(page.getByRole("article")).toContainText(/\d\d\/01\/2019: \$\s100,00/);
});

test("takes the history of the wholesale dollar from the Central Bank", async ({ page }) => {
  await page.goto("/dolar-mayorista");
  const chart = page.getByRole("img", { name: /^Dólar mayorista/ });
  await expect(chart).toHaveAccessibleName(/^Dólar mayorista, último año: .* más bajo fue \$\s400,00 /);
  await page.getByRole("radio", { name: "Todo" }).check({ force: true });
  await expect(chart).toHaveAccessibleName(/^Dólar mayorista, desde 2011: /);
});

test("goes from a dollar to another, and to the sections of the home page", async ({ page }) => {
  await page.goto("/dolar-oficial");
  const dollars = page.getByRole("navigation", { name: "Tipos de dólar" });
  await expect(dollars.getByRole("link")).toHaveCount(7);
  await expect(dollars.getByRole("link", { name: /^Oficial/ })).toHaveAttribute("aria-current", "page");

  await dollars.getByRole("link", { name: /^Cripto/ }).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Dólar cripto hoy");

  await page.getByRole("navigation", { name: "Secciones" }).getByRole("link", { name: "Calculadora" }).click();
  await expect(page.getByRole("tabpanel", { name: "Calculadora" })).toBeVisible();
});

test("explains a dollar without its price, and tries again", async ({ page, down }) => {
  for (const url of [DOLLARS_URL, CHECK_URL]) down.add(url);
  await page.goto("/dolar-ccl");
  const warning = page.getByRole("alert");
  await expect(warning).toContainText("No se pudieron cargar las cotizaciones.");
  await expect(page.getByRole("article").getByRole("definition")).toHaveText(["Sin datos", "Sin datos"]);
  await expect(page.getByRole("heading", { name: "Qué es" })).toBeVisible();

  down.clear();
  await warning.getByRole("button", { name: "Reintentar" }).click();
  await expect(page.getByRole("article").getByRole("definition")).toHaveText(["$ 400,00", "$ 300,00"]);
  await expect(warning).toBeHidden();
});

test("fits the page of each dollar in a small phone", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 });
  for (const { name, path } of DOLLAR_RATES) {
    await page.goto(path);
    await expect(page.getByRole("article").getByRole("definition").first()).toContainText("$");
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    expect(overflow, name).toBeLessThanOrEqual(0);
  }
});

test("lists every page for search engines", async ({ request }) => {
  const sitemap = await (await request.get("/sitemap.xml")).text();
  for (const { path } of DOLLAR_RATES) expect(sitemap).toContain(`<loc>https://dolargentina.vercel.app${path}</loc>`);
});
