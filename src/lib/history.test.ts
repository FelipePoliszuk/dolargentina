import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  DOLLAR_HISTORY_URL,
  INFLATION_URL,
  fetchDollarHistory,
  fetchInflation,
  lastDay,
  parseDollarHistory,
  parseInflation,
} from "./history";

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

  it("asks for the inflation again only when another month may be out", async () => {
    const current = server(inflation("2026-11-30"));
    await fetchInflation({ fetchFn: current.fetchFn });
    expect(current.requests).toEqual([{ url: INFLATION_URL, cache: "force-cache" }]);

    const old = server(inflation("2026-10-31"), inflation("2026-11-30"));
    expect(await fetchInflation({ fetchFn: old.fetchFn })).toEqual([{ year: 2026, month: 11, value: 31.9 }]);
    expect(old.requests.map(({ cache }) => cache)).toEqual(["force-cache", "default"]);
  });
});
