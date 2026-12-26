import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { BUDGET_URL, fetchBudget, parseBudget } from "./budget";

type Row = [day: string, ...values: (number | null)[]];

const answer = (...data: Row[]) => ({ data, count: data.length });

/** A year of each method: its result, the one before interest and the two versions of the GDP. */
const from1993 = (year: number, balance: number, primary: number, gdp: number): Row => [
  `${year}-01-01`, balance, null, null, primary, null, null, null, gdp,
];
const from2007 = (year: number, balance: number, primary: number, gdp: number, oldGdp: number): Row => [
  `${year}-01-01`, null, balance, null, null, primary, null, gdp, oldGdp,
];
const from2015 = (year: number, balance: number, primary: number, gdp: number): Row => [
  `${year}-01-01`, null, null, balance, null, null, primary, gdp, null,
];

describe("parseBudget", () => {
  it("joins the three methods, as a percentage of the GDP", () => {
    const data = answer(from1993(2005, 18, 37, 1000), from2007(2008, 13, 28, 1000, 900), from2015(2023, -43, -27, 1000));
    expect(parseBudget(data)).toEqual([
      { year: 2005, balance: 1.8, primary: 3.7 },
      { year: 2008, balance: 1.3, primary: 2.8 },
      { year: 2023, balance: -4.3, primary: -2.7 },
    ]);
  });

  it("keeps a year in which nothing was left or missing", () => {
    expect(parseBudget(answer(from1993(1994, 0, 12, 1000)))).toEqual([{ year: 1994, balance: 0, primary: 1.2 }]);
  });

  it("sorts the years", () => {
    const data = answer(from2015(2025, 2, 14, 1000), from2015(2024, 3, 18, 1000));
    expect(parseBudget(data).map(({ year }) => year)).toEqual([2024, 2025]);
  });

  it("leaves out a year without its GDP or without one of the results", () => {
    const data = answer(
      from2015(2024, 3, 18, 1000),
      ["2025-01-01", null, null, 2, null, null, 14, null, null],
      ["2026-01-01", null, null, null, null, null, 14, 1000, null],
    );
    expect(parseBudget(data).map(({ year }) => year)).toEqual([2024]);
  });

  it.each([null, {}, { data: [] }, { data: [["2025"], null] }, { errors: [{ error: "Serie inválida" }] }])(
    "rejects an answer without data: %j",
    (data) => {
      expect(() => parseBudget(data)).toThrow("The Ministry of Economy");
    },
  );
});

describe("fetchBudget", () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date("2026-12-24T15:00:00Z"));
  });
  afterEach(() => vi.useRealTimers());

  /** Answers with a copy in the browser that ends in a year, and with a newer one from the network. */
  function server(savedYear: number) {
    const caches: (RequestCache | undefined)[] = [];
    const fetchFn = (async (url: string, options?: RequestInit) => {
      expect(url).toBe(BUDGET_URL);
      caches.push(options?.cache);
      const year = options?.cache === "force-cache" ? savedYear : 2025;
      return new Response(JSON.stringify(answer(from2015(year, 2, 14, 1000))));
    }) as typeof fetch;
    return { fetchFn, caches };
  }

  it("uses the copy of the browser while it has the last whole year", async () => {
    const { fetchFn, caches } = server(2025);
    expect(await fetchBudget({ fetchFn })).toHaveLength(1);
    expect(caches).toEqual(["force-cache"]);
  });

  it("asks again when a year is missing", async () => {
    const { fetchFn, caches } = server(2024);
    expect((await fetchBudget({ fetchFn }))[0].year).toBe(2025);
    expect(caches).toEqual(["force-cache", "default"]);
  });
});
