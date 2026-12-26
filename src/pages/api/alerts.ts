import type { APIRoute } from "astro";
import { createAlert, deleteAlert } from "../../server/alerts-api";
import { getSender, getStore } from "../../server/services";

export const prerender = false;

export const POST: APIRoute = async ({ request, site }) => createAlert(request, await getStore(), getSender(site));

export const DELETE: APIRoute = async ({ request }) => deleteAlert(request, await getStore());
