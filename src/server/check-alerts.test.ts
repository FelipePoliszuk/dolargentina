import { expect, it, vi } from "vitest";
import type { DollarType } from "../data/rates";
import type { Message, NewAlert } from "../lib/alerts";
import { checkAlerts, type Delivery } from "./check-alerts";
import { browser, openTestStore } from "./test-store";

const ana = browser("ana");
const beto = browser("beto");

const up = (dollar: DollarType, price: number): NewAlert => ({ dollar, direction: "up", price });
const down = (dollar: DollarType, price: number): NewAlert => ({ dollar, direction: "down", price });

/** The quotes of some dollars, by what they cost. */
const quotes = (prices: Partial<Record<DollarType, number>>) =>
  new Map(Object.entries(prices).map(([id, sell]) => [id, { buy: sell * 0.98, sell, updatedAt: null }]));

const createSend = (result: Delivery = "sent") =>
  vi.fn(async (_subscription: unknown, _message: Message): Promise<Delivery> => result);

const titles = (send: ReturnType<typeof createSend>) => send.mock.calls.map(([, { title }]) => title.replace(/\s/g, " "));

it("notifies the alerts whose price was reached, and only once", async () => {
  const store = await openTestStore();
  await store.add(ana, up("oficial", 1700));
  await store.add(ana, up("oficial", 1800));
  await store.add(ana, down("blue", 1650));
  await store.add(beto, down("oficial", 1600));
  const send = createSend();

  expect(await checkAlerts(quotes({ oficial: 1699.99, blue: 1650.01 }), store, send)).toMatchObject({ sent: 0 });
  // The exact price is enough, in both directions.
  expect(await checkAlerts(quotes({ oficial: 1700, blue: 1650 }), store, send)).toMatchObject({ sent: 2 });
  expect(titles(send)).toEqual(["Dólar oficial a $ 1.700,00", "Dólar blue a $ 1.650,00"]);
  expect(send.mock.calls[0]?.[0]).toEqual(ana);

  expect(await checkAlerts(quotes({ oficial: 1700, blue: 1650 }), store, send)).toMatchObject({ sent: 0 });
  expect(await store.list(ana.endpoint)).toMatchObject([up("oficial", 1800)]);
  expect(await store.list(beto.endpoint)).toHaveLength(1);
});

it("does not trust a price that is too far from the other one", async () => {
  const store = await openTestStore();
  await store.add(ana, up("bolsa", 1700));
  const send = createSend();
  await checkAlerts(new Map([["bolsa", { buy: 1597, sell: 1928.8, updatedAt: null }]]), store, send);
  expect(send).not.toHaveBeenCalled();
  expect(await store.list(ana.endpoint)).toHaveLength(1);
});

it("tries again with a notification that failed", async () => {
  const store = await openTestStore();
  await store.add(ana, up("oficial", 1700));
  expect(await checkAlerts(quotes({ oficial: 1710 }), store, createSend("failed"))).toMatchObject({ failed: 1 });
  expect(await checkAlerts(quotes({ oficial: 1710 }), store, createSend())).toMatchObject({ sent: 1 });
});

it("forgets a browser that is gone, and not the others", async () => {
  const store = await openTestStore();
  await store.add(ana, up("oficial", 1700));
  await store.add(ana, up("blue", 9000));
  await store.add(beto, up("blue", 9000));
  expect(await checkAlerts(quotes({ oficial: 1710 }), store, createSend("gone"))).toMatchObject({ gone: 1 });
  expect(await store.list(ana.endpoint)).toEqual([]);
  expect(await store.list(beto.endpoint)).toHaveLength(1);
});

it("sends many notifications, a few at a time", async () => {
  const store = await openTestStore();
  for (let i = 0; i < 60; i++) await store.add(browser(`browser-${i}`), up("oficial", 1700));
  let open = 0;
  let most = 0;
  const count = await checkAlerts(quotes({ oficial: 1700 }), store, async () => {
    most = Math.max(most, ++open);
    await new Promise((resolve) => setTimeout(resolve, 1));
    open--;
    return "sent";
  });
  expect(count.sent).toBe(60);
  expect(most).toBe(25);
});
