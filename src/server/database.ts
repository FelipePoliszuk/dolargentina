/** Runs a query written as a template. Its values travel apart from the text, so they cannot change it. */
export type Sql = (query: TemplateStringsArray, ...values: unknown[]) => Promise<Record<string, unknown>[]>;

/**
 * The Postgres of the site, in Neon. `npm run dev` does not need one: it
 * keeps the alerts in a folder, with a Postgres that runs inside Node.
 */
export async function openDatabase(url: string | undefined): Promise<Sql> {
  if (url) {
    const { neon } = await import("@neondatabase/serverless");
    return neon(url);
  }
  // The build removes this part, so PGlite is not published.
  if (import.meta.env.DEV) {
    const { PGlite } = await import("@electric-sql/pglite");
    const database = new PGlite("./.data");
    return async (query, ...values) => (await database.sql<Record<string, unknown>>(query, ...values)).rows;
  }
  throw new Error("DATABASE_URL is missing");
}
