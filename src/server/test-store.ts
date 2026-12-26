import { PGlite } from "@electric-sql/pglite";
import type { Subscription } from "../lib/alerts";
import { openAlertStore } from "./alert-store";

/** A real Postgres that lives in memory. Each file of tests has its own. */
const database = new PGlite();

/** An empty store for a test. */
export async function openTestStore() {
  const store = await openAlertStore(
    async (query, ...values) => (await database.sql<Record<string, unknown>>(query, ...values)).rows,
  );
  await database.sql`truncate alerts`;
  return store;
}

/** The subscription of an invented browser. */
export const browser = (name: string): Subscription => ({
  endpoint: `https://fcm.googleapis.com/fcm/send/${name}`,
  keys: { p256dh: "B".repeat(87), auth: "a".repeat(22) },
});
