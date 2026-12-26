import type { APIRoute } from "astro";
import { DOLLAR_RATES } from "../data/rates";

/** The pages of the site, for search engines. */
export const GET: APIRoute = ({ site }) => {
  const urls = ["/", ...DOLLAR_RATES.map(({ path }) => path)].map(
    (path) => `  <url><loc>${new URL(path, site)}</loc></url>`,
  );
  const xml = [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
    ...urls,
    "</urlset>",
    "",
  ].join("\n");
  return new Response(xml, { headers: { "Content-Type": "application/xml" } });
};
