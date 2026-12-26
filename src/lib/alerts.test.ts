import { describe, expect, it } from "vitest";
import {
  alertMessage,
  describeAlert,
  describePlan,
  isReliable,
  parseAlerts,
  parseEndpoint,
  parseNewAlert,
  parseSubscription,
  planAlert,
  reliablePrices,
  welcomeMessage,
  type NewAlert,
} from "./alerts";

/** Prices have a space that does not break the line. */
const plain = (text: string) => text.replace(/\s/g, " ");
const quote = (buy: number | null, sell: number | null) => ({ buy, sell, updatedAt: null });

const ALERT: NewAlert = { dollar: "bolsa", direction: "up", price: 1700 };
const ENDPOINT = "https://fcm.googleapis.com/fcm/send/abc:123";
const KEYS = { p256dh: "B".repeat(87), auth: "a".repeat(22) };

describe("planAlert", () => {
  it("waits for the price to go up or down to the target", () => {
    expect(planAlert("oficial", 1700, 1655)).toEqual({ dollar: "oficial", direction: "up", price: 1700 });
    expect(planAlert("oficial", 1300, 1655)).toEqual({ dollar: "oficial", direction: "down", price: 1300 });
  });

  it("has nothing to wait for at the current price, also after rounding to cents", () => {
    expect(planAlert("oficial", 1655, 1655)).toBeNull();
    expect(planAlert("oficial", 1655.001, 1655)).toBeNull();
    expect(planAlert("oficial", 1655.01, 1655)?.direction).toBe("up");
  });

  it.each([0, 0.001, 1e9])("does not take a price of %d", (price) => {
    expect(planAlert("oficial", price, 1655)).toBeNull();
  });
});

describe("isReliable", () => {
  it("takes the usual gaps, also when it pays more than it costs", () => {
    expect(isReliable(quote(1605, 1655))).toBe(true);
    expect(isReliable(quote(1751, 1749))).toBe(true);
  });

  it("does not take the wrong price of the MEP dollar on December 24, 2026", () => {
    expect(isReliable(quote(1597, 1928.8))).toBe(false);
  });

  it("does not take a quote without one of its prices", () => {
    expect(isReliable(quote(null, 1655))).toBe(false);
    expect(isReliable(quote(1605, null))).toBe(false);
    expect(isReliable(quote(0, 1655))).toBe(false);
    expect(isReliable(quote(1605, 0))).toBe(false);
  });
});

it("reliablePrices keeps what each known dollar costs, without the wrong ones", () => {
  const quotes = new Map([
    ["oficial", quote(1605, 1655)],
    ["bolsa", quote(1597, 1928.8)],
    ["blue", quote(null, 1705)],
    ["otro", quote(100, 101)],
  ]);
  expect([...reliablePrices(quotes)]).toEqual([["oficial", 1655]]);
});

describe("texts", () => {
  it("describes an alert, with cents only if it has them", () => {
    expect(plain(describeAlert(ALERT))).toBe("Dólar MEP: cuando suba a $ 1.700");
    expect(plain(describeAlert({ ...ALERT, direction: "down", price: 1690.5 }))).toBe(
      "Dólar MEP: cuando baje a $ 1.690,50",
    );
  });

  it("says how far the price is", () => {
    expect(plain(describePlan(ALERT, 1655))).toBe("Te avisamos cuando suba a $ 1.700, un 2,7% más que ahora.");
    expect(plain(describePlan({ ...ALERT, direction: "down", price: 1300 }, 1655))).toBe(
      "Te avisamos cuando baje a $ 1.300, un 21,5% menos que ahora.",
    );
  });

  it("notifies the price, and opens the page of the dollar", () => {
    const message = alertMessage({ ...ALERT, id: "7" }, 1702.5);
    expect(plain(message.title)).toBe("Dólar MEP a $ 1.702,50");
    expect(plain(message.body)).toBe("Pediste que te avisemos cuando suba a $ 1.700. Esta alerta ya se apagó.");
    expect(message).toMatchObject({ tag: "7", url: "/dolar-mep" });
  });

  it("the first notification keeps the capital letters of the name", () => {
    expect(plain(welcomeMessage(ALERT).body)).toBe(
      "Te avisamos cuando el dólar MEP suba a $ 1.700, aunque cierres la página.",
    );
  });
});

describe("parseNewAlert", () => {
  it("rounds the price to cents, and drops what it does not know", () => {
    expect(parseNewAlert({ ...ALERT, price: 1700.129, extra: true })).toEqual({ ...ALERT, price: 1700.13 });
  });

  it.each([
    null,
    "bolsa",
    { ...ALERT, dollar: "otro" },
    { ...ALERT, direction: "sideways" },
    { ...ALERT, price: "1700" },
    { ...ALERT, price: NaN },
    { ...ALERT, price: -1 },
    { ...ALERT, price: 1e9 },
  ])("does not take %o", (data) => {
    expect(parseNewAlert(data)).toBeNull();
  });
});

it("parseAlerts skips the alerts it does not understand", () => {
  const alert = { ...ALERT, id: "7" };
  expect(parseAlerts([alert, ALERT, { ...alert, dollar: "otro" }])).toEqual([alert]);
  expect(() => parseAlerts({ error: "no" })).toThrow("unexpected list");
});

describe("parseSubscription", () => {
  it.each([
    ENDPOINT,
    "https://updates.push.services.mozilla.com/wpush/v2/abc",
    "https://web.push.apple.com/abc",
    "https://wns2-bl2p.notify.windows.com/w/?token=abc",
  ])("takes the service of a browser: %s", (endpoint) => {
    expect(parseSubscription({ endpoint, expirationTime: null, keys: KEYS })).toEqual({ endpoint, keys: KEYS });
  });

  // The server sends requests to this address, so it cannot be any other.
  it.each([
    "http://fcm.googleapis.com/abc",
    "https://fcm.googleapis.com:8080/abc",
    "https://user@fcm.googleapis.com/abc",
    "https://fcm.googleapis.com.example.com/abc",
    "https://googleapis.com.evil.test/",
    "https://localhost/",
    "https://169.254.169.254/latest",
    "fcm.googleapis.com",
    `https://fcm.googleapis.com/${"a".repeat(1000)}`,
    7,
  ])("does not send to another place: %s", (endpoint) => {
    expect(parseEndpoint(endpoint)).toBeNull();
    expect(parseSubscription({ endpoint, keys: KEYS })).toBeNull();
  });

  it("needs both keys with their size", () => {
    expect(parseSubscription({ endpoint: ENDPOINT })).toBeNull();
    expect(parseSubscription({ endpoint: ENDPOINT, keys: { ...KEYS, auth: "corta" } })).toBeNull();
    expect(parseSubscription({ endpoint: ENDPOINT, keys: { ...KEYS, p256dh: "ñ".repeat(87) } })).toBeNull();
  });
});
