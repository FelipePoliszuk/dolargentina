import { beforeEach, expect, it, vi } from "vitest";
import { MAX_ALERTS, type Message } from "../lib/alerts";
import type { AlertStore } from "./alert-store";
import { createAlert, deleteAlert, listAlerts } from "./alerts-api";
import type { Delivery } from "./check-alerts";
import { browser, openTestStore } from "./test-store";

const ana = browser("ana");
const beto = browser("beto");
const alert = { dollar: "oficial", direction: "up", price: 1700.5 };

let store: AlertStore;
const send = vi.fn(async (_subscription: unknown, _message: Message): Promise<Delivery> => "sent");

beforeEach(async () => {
  store = await openTestStore();
  send.mockClear();
});

const request = (body: unknown, type = "application/json") =>
  new Request("https://example.com/api/alerts", {
    method: "POST",
    headers: { "Content-Type": type },
    body: typeof body === "string" ? body : JSON.stringify(body),
  });

const create = (body: unknown) => createAlert(request(body), store, send);
const alertsOf = async (response: Response) => (await response.json()).alerts;

it("creates, lists and deletes the alerts of a browser", async () => {
  const created = await create({ subscription: ana, alert });
  expect(created.status).toBe(201);
  expect(created.headers.get("Cache-Control")).toBe("no-store");
  const [first] = await alertsOf(created);
  expect(first).toEqual({ ...alert, id: expect.any(String) });
  await create({ subscription: ana, alert: { ...alert, dollar: "blue" } });

  const list = await alertsOf(await listAlerts(request({ endpoint: ana.endpoint }), store));
  expect(list).toMatchObject([alert, { ...alert, dollar: "blue" }]);

  const left = await alertsOf(await deleteAlert(request({ endpoint: ana.endpoint, id: first.id }), store));
  expect(left).toMatchObject([{ dollar: "blue" }]);
});

it("a browser cannot see or delete the alerts of another", async () => {
  const [mine] = await alertsOf(await create({ subscription: ana, alert }));
  expect(await alertsOf(await listAlerts(request({ endpoint: beto.endpoint }), store))).toEqual([]);
  await deleteAlert(request({ endpoint: beto.endpoint, id: mine.id }), store);
  expect(await store.list(ana.endpoint)).toHaveLength(1);
});

it("sends a notification only with the first alert, and does not repeat an alert", async () => {
  await create({ subscription: ana, alert });
  expect(await alertsOf(await create({ subscription: ana, alert }))).toHaveLength(1);
  expect(send).toHaveBeenCalledTimes(1);
  expect(send.mock.calls[0]?.[1].title).toBe("Las alertas funcionan");
});

it.each([
  { result: "gone", status: 503 },
  { result: "failed", status: 502 },
] as const)("keeps nothing of a browser if its first notification is $result", async ({ result, status }) => {
  send.mockResolvedValueOnce(result);
  expect((await create({ subscription: ana, alert })).status).toBe(status);
  expect(await store.list(ana.endpoint)).toEqual([]);
});

it("has a limit of alerts for each browser", async () => {
  for (let i = 1; i <= MAX_ALERTS; i++) await create({ subscription: ana, alert: { ...alert, price: 1700 + i } });
  expect((await create({ subscription: ana, alert })).status).toBe(409);
  expect(await store.list(ana.endpoint)).toHaveLength(MAX_ALERTS);
  expect((await create({ subscription: beto, alert })).status).toBe(201);
});

it("does not take a request that is wrong", async () => {
  const body = { subscription: ana, alert };
  const requests = [
    request("{"),
    request("null"),
    request({}),
    request({ ...body, alert: { ...alert, price: 0 } }),
    request({ ...body, subscription: { ...ana, endpoint: "https://example.com/" } }),
    request({ ...body, extra: "x".repeat(4000) }),
    // What a form of another site can send.
    request(body, "text/plain"),
  ];
  for (const wrong of requests) expect((await createAlert(wrong, store, send)).status).toBe(400);
  expect((await listAlerts(request({}), store)).status).toBe(400);
  expect((await deleteAlert(request({ endpoint: ana.endpoint }), store)).status).toBe(400);
  expect(send).not.toHaveBeenCalled();
});

it("an id that is not one, or that has SQL, deletes nothing", async () => {
  await create({ subscription: ana, alert });
  for (const id of ["7", "' or true --"]) {
    expect((await deleteAlert(request({ endpoint: ana.endpoint, id }), store)).status).toBe(200);
  }
  expect(await store.list(ana.endpoint)).toHaveLength(1);
});
