import { test as base, expect } from "@playwright/test";
import { NOW, RESPONSES } from "./responses";

export { expect };

/**
 * A page with the sources of RESPONSES instead of the real ones. A test can
 * add the URL of one to `down`, and it stops answering. Any error in the
 * page, or a request to somewhere else, makes the test fail.
 */
export const test = base.extend<{ down: Set<string> }>({
  down: [
    async ({ page }, use) => {
      const down = new Set<string>();
      const problems: string[] = [];
      page.on("pageerror", ({ message }) => problems.push(message));

      await page.clock.setFixedTime(NOW);
      await page.route(
        ({ hostname }) => hostname !== "localhost",
        async (route) => {
          const url = route.request().url();
          if (!RESPONSES.has(url)) problems.push(`Request to ${url}`);
          if (!RESPONSES.has(url) || down.has(url)) return route.abort();
          await route.fulfill({
            json: RESPONSES.get(url),
            headers: { "access-control-allow-origin": "*" },
          });
        },
      );

      await use(down);
      expect(problems).toEqual([]);
    },
    { auto: true },
  ],
});
