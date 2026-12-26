import type { APIRoute } from "astro";
import { listAlerts } from "../../server/alerts-api";
import { getStore } from "../../server/services";

export const prerender = false;

// It only reads, but with POST the address of the browser goes in the body.
export const POST: APIRoute = async ({ request }) => listAlerts(request, await getStore());
