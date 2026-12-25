import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  COUNTRY_RISK_URL,
  DOLLAR_HISTORY_URL,
  INFLATION_URL,
  MONTHLY_INFLATION_URL,
  fetchCountryRisk,
  fetchDollarHistory,
  fetchInflation,
  fetchPriceIndex,
  lastDay,
  parseCountryRisk,
  parseDollarHistory,
  parseInflation,
  parsePriceIndex,
} from "./history";
import { monthOf } from "./chart";
import { lastMonth } from "./price-index";

const price = (casa: string, fecha: string, venta: unknown) => ({ casa, compra: 1, venta, fecha });

describe("parseDollarHistory", () => {
  it("makes one series per dollar type, oldest first", () => {
    const history = parseDollarHistory([
      price("blue", "2026-12-23", 1705),
      price("oficial", "2026-12-22", 1650),
      price("blue", "2026-12-22", 1700),
    ]);
    expect([...history.keys()]).toEqual(["blue", "oficial"]);
    expect(history.get("blue")).toEqual([
      { time: Date.UTC(2026, 11, 22), value: 1700 },
      { time: Date.UTC(2026, 11, 23), value: 1705 },
    ]);
  });

  it("skips the rows without a usable day or price", () => {
    const history = parseDollarHistory([
      price("blue", "2026-12-23", 1705),
      price("blue", "2026-12-24", null),
      price("blue", "2026-12-25", 0),
      price("blue", "2026-13-45", 1705),
      price("blue", "ayer", 1705),
      { venta: 1705, fecha: "2026-12-26" },
      null,
    ]);
    expect(history.get("blue")).toHaveLength(1);
  });

  it("leaves out the days when the source repeats an old wholesale price", () => {
    const days = ["2023-12-12", "2023-12-13", "2024-01-10", "2024-01-11"];
    const history = parseDollarHistory(
      days.flatMap((day) => [price("mayorista", day, 366.45), price("oficial", day, 400)]),
    );
    expect(history.get("mayorista")?.map(({ time }) => time)).toEqual([
      Date.UTC(2023, 11, 12),
      Date.UTC(2024, 0, 11),
    ]);
    expect(history.get("oficial")).toHaveLength(4);
  });

  it.each([null, {}, [], "error", [{ casa: "blue" }]])("rejects %j", (data) => {
    expect(() => parseDollarHistory(data)).toThrow("ArgentinaDatos");
  });
});

describe("parseCountryRisk", () => {
  it("makes a series, oldest first, with the usable rows", () => {
    const points = parseCountryRisk([
      { valor: 791, fecha: "2026-12-24" },
      { valor: 0, fecha: "2026-12-23" },
      { valor: "793", fecha: "2026-12-22" },
      { valor: 785, fecha: "2026-12-21" },
      { valor: 785, fecha: "21/12/2026" },
      null,
    ]);
    expect(points).toEqual([
      { time: Date.UTC(2026, 11, 21), value: 785 },
      { time: Date.UTC(2026, 11, 24), value: 791 },
    ]);
  });

  it.each([null, {}, [], [{ fecha: "2026-12-24" }]])("rejects %j", (data) => {
    expect(() => parseCountryRisk(data)).toThrow("ArgentinaDatos");
  });
});

describe("parseInflation", () => {
  it("keeps the last month of each year", () => {
    expect(
      parseInflation([
        { fecha: "2026-11-30", valor: 31.9 },
        { fecha: "2025-11-30", valor: 31.4 },
        { fecha: "2025-12-31", valor: 31.5 },
        { fecha: "2026-10-31", valor: 31.3 },
      ]),
    ).toEqual([
      { year: 2025, month: 12, value: 31.5 },
      { year: 2026, month: 11, value: 31.9 },
    ]);
  });

  it("keeps the years when prices went down", () => {
    expect(parseInflation([{ fecha: "2001-12-31", valor: -1.5 }])).toEqual([
      { year: 2001, month: 12, value: -1.5 },
    ]);
  });

  it.each([null, {}, [], [{ fecha: "2025-12-31", valor: null }]])("rejects %j", (data) => {
    expect(() => parseInflation(data)).toThrow("ArgentinaDatos");
  });
});

describe("parsePriceIndex", () => {
  const inflation = (fecha: string, valor: unknown) => ({ fecha, valor });

  it("chains the inflation of each month, in any order", () => {
    const index = parsePriceIndex([
      inflation("2026-11-30", 10),
      inflation("2026-09-30", 25),
      inflation("2026-10-31", 50),
    ]);
    expect(index.first).toBe(monthOf(Date.UTC(2026, 8)));
    expect(index.levels).toEqual([1, 1.5, 1.5 * 1.1]);
  });

  it("starts after a missing month", () => {
    const index = parsePriceIndex([
      inflation("2026-06-30", 80),
      inflation("2026-07-31", null),
      inflation("2026-08-31", 90),
      inflation("2026-09-30", 100),
    ]);
    expect(index.first).toBe(monthOf(Date.UTC(2026, 7)));
    expect(index.levels).toEqual([1, 2]);
  });

  it.each([null, {}, [], [{ fecha: "2026-11-30", valor: "1.5" }], [{ fecha: "2026-11-30", valor: -100 }]])(
    "rejects %j",
    (data) => {
      expect(() => parsePriceIndex(data)).toThrow("ArgentinaDatos");
    },
  );
});

describe("lastDay", () => {
  it("is the most recent day of any dollar type", () => {
    const history = parseDollarHistory([
      price("solidario", "2023-12-13", 700),
      price("blue", "2026-12-23", 1705),
      price("oficial", "2026-12-22", 1650),
    ]);
    expect(lastDay(history)).toBe(Date.UTC(2026, 11, 23));
  });
});

describe("fetching the series", () => {
  /** Answers each request with the next body, or fails if it is an error. */
  const server = (...bodies: unknown[]) => {
    const requests: { url: string; cache?: RequestCache }[] = [];
    const fetchFn = (async (url: string, options?: RequestInit) => {
      requests.push({ url, cache: options?.cache });
      const body = bodies.shift();
      if (body instanceof Error) throw body;
      return new Response(JSON.stringify(body));
    }) as typeof fetch;
    return { fetchFn, requests };
  };
  const blue = (day: string) => [price("blue", day, 1705)];
  const inflation = (day: string) => [{ fecha: day, valor: 31.9 }];

  beforeEach(() => {
    vi.useFakeTimers({ toFake: ["Date"] });
    // Christmas Eve at two in the morning in Buenos Aires.
    vi.setSystemTime(new Date("2026-12-24T05:00:00Z"));
  });
  afterEach(() => vi.useRealTimers());

  it("uses the copy of the browser when it has yesterday's price", async () => {
    const { fetchFn, requests } = server(blue("2026-12-23"));
    expect(lastDay(await fetchDollarHistory({ fetchFn }))).toBe(Date.UTC(2026, 11, 23));
    expect(requests).toEqual([{ url: DOLLAR_HISTORY_URL, cache: "force-cache" }]);
  });

  it("asks again when the copy is from another day", async () => {
    const { fetchFn, requests } = server(blue("2026-12-20"), blue("2026-12-23"));
    expect(lastDay(await fetchDollarHistory({ fetchFn }))).toBe(Date.UTC(2026, 11, 23));
    expect(requests.map(({ cache }) => cache)).toEqual(["force-cache", "default"]);
  });

  it("keeps the old copy when the new request fails", async () => {
    const { fetchFn } = server(blue("2026-12-20"), new Error("offline"));
    expect(lastDay(await fetchDollarHistory({ fetchFn }))).toBe(Date.UTC(2026, 11, 20));
  });

  it("fails when there is no copy and no answer", async () => {
    const { fetchFn } = server(new Error("offline"));
    await expect(fetchDollarHistory({ fetchFn })).rejects.toThrow("offline");
  });

  it("skips the copy after a failure", async () => {
    const { fetchFn, requests } = server(blue("2026-12-23"));
    await fetchDollarHistory({ fetchFn, retry: true });
    expect(requests.map(({ cache }) => cache)).toEqual(["reload"]);
  });

  it("counts the days in Buenos Aires", async () => {
    // Still December 24 there: the price of the 23rd is the last one.
    vi.setSystemTime(new Date("2026-12-25T02:59:00Z"));
    const before = server(blue("2026-12-23"));
    await fetchDollarHistory({ fetchFn: before.fetchFn });
    expect(before.requests).toHaveLength(1);

    vi.setSystemTime(new Date("2026-12-25T03:00:00Z"));
    const after = server(blue("2026-12-23"), blue("2026-12-24"));
    await fetchDollarHistory({ fetchFn: after.fetchFn });
    expect(after.requests).toHaveLength(2);
  });

  it.each([
    ["Friday", "2026-12-18T15:00:00Z", "2026-12-17"],
    ["Saturday", "2026-12-19T15:00:00Z", "2026-12-18"],
    ["Sunday", "2026-12-20T15:00:00Z", "2026-12-18"],
    ["Monday", "2026-12-21T15:00:00Z", "2026-12-18"],
    ["Tuesday", "2026-12-22T15:00:00Z", "2026-12-21"],
  ])("on a %s it expects the country risk of the last weekday", async (_, now, last) => {
    vi.setSystemTime(new Date(now));
    const risk = (day: string) => [{ valor: 791, fecha: day }];
    const current = server(risk(last));
    await fetchCountryRisk({ fetchFn: current.fetchFn });
    expect(current.requests).toEqual([{ url: COUNTRY_RISK_URL, cache: "force-cache" }]);

    const old = server(risk("2026-12-16"), risk(last));
    expect(await fetchCountryRisk({ fetchFn: old.fetchFn })).toEqual([{ time: Date.parse(last), value: 791 }]);
    expect(old.requests.map(({ cache }) => cache)).toEqual(["force-cache", "default"]);
  });

  it("asks for the monthly inflation again only when another month may be out", async () => {
    const current = server(inflation("2026-11-30"));
    await fetchPriceIndex({ fetchFn: current.fetchFn });
    expect(current.requests).toEqual([{ url: MONTHLY_INFLATION_URL, cache: "force-cache" }]);

    const old = server(inflation("2026-10-31"), inflation("2026-11-30"));
    expect(lastMonth(await fetchPriceIndex({ fetchFn: old.fetchFn }))).toBe(monthOf(Date.UTC(2026, 10)));
    expect(old.requests.map(({ cache }) => cache)).toEqual(["force-cache", "default"]);
  });

  it("asks for the inflation again only when another month may be out", async () => {
    const current = server(inflation("2026-11-30"));
    await fetchInflation({ fetchFn: current.fetchFn });
    expect(current.requests).toEqual([{ url: INFLATION_URL, cache: "force-cache" }]);

    const old = server(inflation("2026-10-31"), inflation("2026-11-30"));
    expect(await fetchInflation({ fetchFn: old.fetchFn })).toEqual([{ year: 2026, month: 11, value: 31.9 }]);
    expect(old.requests.map(({ cache }) => cache)).toEqual(["force-cache", "default"]);
  });
});
