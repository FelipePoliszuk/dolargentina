import type { APIRoute } from "astro";
import { CRON_SECRET } from "astro:env/server";
import { fetchDollars } from "../../lib/rates";
import { checkAlerts } from "../../server/check-alerts";
import { getSender, getStore } from "../../server/services";

export const prerender = false;

/** Vercel calls it every 15 minutes, as vercel.json says, and sends the secret. */
export const GET: APIRoute = async ({ request, site, url }) => {
  const allowed = CRON_SECRET && request.headers.get("Authorization") === `Bearer ${CRON_SECRET}`;
  if (!allowed && !import.meta.env.DEV) return new Response("Unauthorized", { status: 401 });

  const quotes = await fetchDollars();
  // Only with `npm run dev`: /api/check-alerts?oficial=1700 tries an alert
  // without waiting for the price.
  if (import.meta.env.DEV) {
    for (const [id, price] of url.searchParams) {
      quotes.set(id, { buy: Number(price), sell: Number(price), updatedAt: new Date() });
    }
  }
  return Response.json(await checkAlerts(quotes, await getStore(), getSender(site)));
};
