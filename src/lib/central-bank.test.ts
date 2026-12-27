import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  EXPECTED_INFLATION_URL,
  fetchExpectedInflation,
  fetchReserves,
  fetchWholesaleDollar,
  reservesUrls,
  wholesaleDollarUrls,
} from "./central-bank";
import { monthOf } from "./chart";

type Row = [day: string, value: unknown];

const answer = (...rows: Row[]) => ({
  status: 200,
  results: [{ idVariable: 1, detalle: rows.map(([fecha, valor]) => ({ fecha, valor })) }],
});

/** Answers each request with what `respond` gives for its URL. */
function server(respond: (url: string, cache?: RequestCache) => unknown) {
  const requests: { url: string; cache?: RequestCache }[] = [];
  const fetchFn = (async (url: string, options?: RequestInit) => {
    requests.push({ url, cache: options?.cache });
    return new Response(JSON.stringify(respond(url, options?.cache)));
  }) as typeof fetch;
  return { fetchFn, requests };
}

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date("2026-12-24T15:00:00Z"));
});
afterEach(() => vi.useRealTimers());

describe("reservesUrls", () => {
  const periods = (day: string) =>
    reservesUrls(Date.parse(day)).map((url) => {
      const { searchParams } = new URL(url);
      return [searchParams.get("desde"), searchParams.get("hasta")];
    });

  it("asks for ten years at a time, and leaves the last ones open", () => {
    expect(periods("2026-12-24")).toEqual([
      ["1996-01-01", "2005-12-31"],
      ["2006-01-01", "2015-12-31"],
      ["2016-01-01", "2025-12-31"],
      ["2026-01-01", null],
    ]);
  });

  it("waits until a new decade has data", () => {
    expect(periods("2036-01-31").at(-1)).toEqual(["2026-01-01", null]);
    expect(periods("2036-02-01").slice(-2)).toEqual([
      ["2026-01-01", "2035-12-31"],
      ["2036-01-01", null],
    ]);
  });
});

describe("fetchReserves", () => {
  const [first, second, third, last] = reservesUrls(Date.parse("2026-12-24"));
  const old: Record<string, unknown> = {
    [first]: answer(["2005-12-30", 28077], ["1996-01-02", 17314]),
    [second]: answer(["2015-12-31", 25563]),
    [third]: answer(["2025-12-30", 41095]),
  };

  it("puts the decades together, oldest first", async () => {
    const { fetchFn, requests } = server((url) => old[url] ?? answer(["2026-12-22", 52115], ["2026-12-21", 52131]));
    expect((await fetchReserves({ fetchFn })).map(({ value }) => value)).toEqual([
      17314, 28077, 25563, 41095, 52131, 52115,
    ]);
    // Data of two weekdays ago is recent enough.
    expect(requests).toEqual([first, second, third, last].map((url) => ({ url, cache: "force-cache" })));
  });

  it("asks again only for the last years when the copy is old", async () => {
    const { fetchFn, requests } = server(
      (url, cache) => old[url] ?? answer([cache === "default" ? "2026-12-22" : "2026-12-18", 52115]),
    );
    expect((await fetchReserves({ fetchFn })).at(-1)).toEqual({ time: Date.UTC(2026, 11, 22), value: 52115 });
    expect(requests.filter(({ cache }) => cache === "default")).toEqual([{ url: last, cache: "default" }]);
  });

  it.each([null, {}, { results: [] }, { results: [{}] }, answer(), answer(["2026-12-22", "52115"])])(
    "rejects %j",
    async (data) => {
      const { fetchFn } = server(() => data);
      await expect(fetchReserves({ fetchFn })).rejects.toThrow("The Central Bank");
    },
  );
});

describe("fetchWholesaleDollar", () => {
  it("has another number in the Central Bank, and starts in 2011", async () => {
    const [first, last] = wholesaleDollarUrls(Date.parse("2026-12-24"));
    expect([first, last].map((url) => url.split("/").pop())).toEqual([
      "5?desde=2011-01-01&hasta=2020-12-31&limit=3000",
      "5?desde=2021-01-01&limit=3000",
    ]);

    const { fetchFn, requests } = server((url) =>
      url === first ? answer(["2020-12-30", 84.145]) : answer(["2026-12-23", 1629.2], ["2026-12-22", 1627.5]),
    );
    expect(await fetchWholesaleDollar({ fetchFn })).toEqual([
      { time: Date.UTC(2020, 11, 30), value: 84.145 },
      { time: Date.UTC(2026, 11, 22), value: 1627.5 },
      { time: Date.UTC(2026, 11, 23), value: 1629.2 },
    ]);
    expect(requests.map(({ url }) => url)).toEqual([first, last]);
  });
});

describe("fetchExpectedInflation", () => {
  const month = (year: number, number: number) => monthOf(Date.UTC(year, number - 1));

  it("places each forecast in the last of its twelve months", async () => {
    const { fetchFn, requests } = server(() => answer(["2026-11-30", 23.5], ["2026-10-31", 21.8]));
    expect(await fetchExpectedInflation({ fetchFn })).toEqual([
      { month: month(2027, 10), value: 21.8 },
      { month: month(2027, 11), value: 23.5 },
    ]);
    expect(requests).toEqual([{ url: EXPECTED_INFLATION_URL, cache: "force-cache" }]);
  });

  it("asks again when another survey may be out", async () => {
    vi.setSystemTime(new Date("2027-01-04T15:00:00Z"));
    const { fetchFn, requests } = server((_, cache) =>
      cache === "default" ? answer(["2026-12-31", 22]) : answer(["2026-11-30", 23.5]),
    );
    expect(await fetchExpectedInflation({ fetchFn })).toEqual([{ month: month(2027, 12), value: 22 }]);
    expect(requests.map(({ cache }) => cache)).toEqual(["force-cache", "default"]);
  });
});
