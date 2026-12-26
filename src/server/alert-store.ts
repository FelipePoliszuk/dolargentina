import type { DollarType } from "../data/rates";
import { parseAlerts, type Alert, type NewAlert, type Subscription } from "../lib/alerts";
import type { Sql } from "./database";

/** An alert with the browser to notify. */
export interface PendingAlert {
  alert: Alert;
  subscription: Subscription;
}

/** The alerts of every browser, which are known only by the address of its notifications. */
export interface AlertStore {
  list(endpoint: string): Promise<Alert[]>;
  /** An alert that is already there is not added again. */
  add(subscription: Subscription, alert: NewAlert): Promise<void>;
  remove(endpoint: string, id: string): Promise<void>;
  /** Forgets a browser that no longer takes notifications. */
  removeAll(endpoint: string): Promise<void>;
  /** Alerts whose price has been reached, the oldest ones first. */
  reached(prices: ReadonlyMap<DollarType, number>, limit: number): Promise<PendingAlert[]>;
}

const toAlert = ({ id, dollar, direction, price }: Record<string, unknown>) => ({
  id,
  dollar,
  direction,
  // Postgres gives exact numbers as text.
  price: Number(price),
});

/** Opens the store, and creates its table the first time. */
export async function openAlertStore(sql: Sql): Promise<AlertStore> {
  await sql`
    create table if not exists alerts (
      id uuid primary key default gen_random_uuid(),
      endpoint text not null,
      p256dh text not null,
      auth text not null,
      dollar text not null,
      direction text not null check (direction in ('up', 'down')),
      price numeric(12, 2) not null check (price > 0),
      created_at timestamptz not null default now(),
      unique (endpoint, dollar, direction, price)
    )`;

  return {
    async list(endpoint) {
      return parseAlerts(
        (
          await sql`
            select id, dollar, direction, price from alerts
            where endpoint = ${endpoint} order by created_at, id`
        ).map(toAlert),
      );
    },

    async add({ endpoint, keys }, { dollar, direction, price }) {
      await sql`
        insert into alerts (endpoint, p256dh, auth, dollar, direction, price)
        values (${endpoint}, ${keys.p256dh}, ${keys.auth}, ${dollar}, ${direction}, ${price})
        on conflict do nothing`;
    },

    async remove(endpoint, id) {
      // As text, so an id that is not a UUID finds nothing instead of failing.
      await sql`delete from alerts where endpoint = ${endpoint} and id::text = ${id}`;
    },

    async removeAll(endpoint) {
      await sql`delete from alerts where endpoint = ${endpoint}`;
    },

    async reached(prices, limit) {
      const current = JSON.stringify([...prices].map(([dollar, price]) => ({ dollar, current: price })));
      const rows = await sql`
        select id, endpoint, p256dh, auth, dollar, direction, price
        from alerts
        join jsonb_to_recordset(${current}::jsonb) as prices (dollar text, current numeric) using (dollar)
        where (direction = 'up' and current >= price) or (direction = 'down' and current <= price)
        order by created_at, id
        limit ${limit}`;
      return rows.flatMap((row) =>
        parseAlerts([toAlert(row)]).map((alert) => ({
          alert,
          subscription: {
            endpoint: String(row.endpoint),
            keys: { p256dh: String(row.p256dh), auth: String(row.auth) },
          },
        })),
      );
    },
  };
}
