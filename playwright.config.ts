import { defineConfig, devices } from "@playwright/test";

const PORT = 4323;

// The tests of the whole site, in real browsers. The ones of src/lib run
// with Vitest, which ignores this folder because of the names of its files.
export default defineConfig({
  testDir: "e2e",
  testMatch: "*.e2e.ts",
  fullyParallel: true,
  use: {
    baseURL: `http://localhost:${PORT}`,
    locale: "es-AR",
    // Far from Buenos Aires: the site shows the time of Argentina anywhere.
    timezoneId: "Asia/Tokyo",
    // Kept by the report of the workflow, which retries once.
    trace: "on-first-retry",
  },
  projects: [
    { name: "chromium", use: devices["Desktop Chrome"] },
    { name: "firefox", use: devices["Desktop Firefox"] },
    // The engine of Safari.
    { name: "webkit", use: devices["Desktop Safari"] },
  ],
  webServer: {
    // It ignores the lock of Astro, so another preview can be open.
    command: `npx astro build && npx astro preview --port ${PORT} --ignore-lock`,
    url: `http://localhost:${PORT}`,
    // The site only has alerts with this key. The tests do not send any.
    env: { PUBLIC_VAPID_KEY: "tests" },
  },
});
