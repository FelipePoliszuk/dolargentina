import { expect, test } from "./site";

const TABS = ["Dólar", "Otras monedas", "Calculadora", "Gráficos"];

test("moves between tabs with the keyboard and keeps the tab in the URL", async ({ page }) => {
  await page.goto("/");
  const tab = (name: string) => page.getByRole("tab", { name, exact: true });

  await tab("Dólar").focus();
  await page.keyboard.press("ArrowRight");
  await expect(tab("Otras monedas")).toBeFocused();
  await expect(page.getByRole("tabpanel", { name: "Otras monedas" })).toBeVisible();
  await expect(page).toHaveURL(/#monedas$/);

  await page.keyboard.press("End");
  await expect(tab("Gráficos")).toHaveAttribute("aria-selected", "true");
  await page.reload();
  await expect(page.getByRole("tabpanel", { name: "Gráficos" })).toBeVisible();
});

test("gives each tab its own title", async ({ page }) => {
  const titles = [
    "Cotizaciones del dólar hoy",
    "Otras monedas en pesos",
    "Calculadoras",
    "Historial del dólar, inflación, cuentas del Estado, reservas y riesgo país",
  ];
  await page.goto("/");
  for (const [i, title] of titles.entries()) {
    await page.getByRole("tab", { name: TABS[i], exact: true }).click();
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(title);
  }
});

test("starts with the theme of the system and remembers the chosen one", async ({ page }) => {
  await page.emulateMedia({ colorScheme: "dark" });
  await page.goto("/");
  const toggle = page.getByRole("button", { name: "Modo oscuro" });
  const background = () => page.evaluate(() => getComputedStyle(document.body).backgroundColor);

  await expect(toggle).toHaveAttribute("aria-pressed", "true");
  const dark = await background();
  await toggle.click();
  await expect(toggle).toHaveAttribute("aria-pressed", "false");
  expect(await background()).not.toBe(dark);

  await page.reload();
  await expect(toggle).toHaveAttribute("aria-pressed", "false");
});

test("fits in a small phone", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 });
  await page.goto("/");

  for (const name of TABS) {
    await page.getByRole("tab", { name, exact: true }).click();
    const panel = page.getByRole("tabpanel", { name, exact: true });
    await expect(panel).toBeVisible();
    // The three calculators share a tab.
    const modes = await panel.getByRole("group", { name: "Calculadora" }).getByRole("radio").all();
    for (const mode of modes.length > 0 ? modes : [null]) {
      await mode?.check({ force: true });
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
      expect(overflow, name).toBeLessThanOrEqual(0);
    }
  }
});
