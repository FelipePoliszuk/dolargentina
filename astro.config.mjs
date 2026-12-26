// @ts-check
import node from "@astrojs/node";
import vercel from "@astrojs/vercel";
import tailwindcss from "@tailwindcss/vite";
import { defineConfig, envField } from "astro/config";

// Without its value the site works, only without alerts.
const secret = envField.string({ context: "server", access: "secret", optional: true });

// https://astro.build/config
export default defineConfig({
  site: "https://dolargentina.vercel.app",
  // The pages are static. The server is only for the alerts, in src/pages/api:
  // a function in Vercel, and Node to try the build in a computer.
  adapter: process.env.VERCEL ? vercel() : node({ mode: "standalone" }),
  env: {
    schema: {
      PUBLIC_VAPID_KEY: envField.string({ context: "client", access: "public", optional: true }),
      VAPID_PRIVATE_KEY: secret,
      DATABASE_URL: secret,
      CRON_SECRET: secret,
    },
  },
  vite: {
    plugins: [tailwindcss()],
  },
});
