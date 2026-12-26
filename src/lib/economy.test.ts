import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  BUDGET_URL,
  fetchBudget,
  fetchGrowth,
  GDP_URL,
  parseBudget,
  parseGrowth,
  parseQuarters,
  QUARTERS_URL,
  withQuarters,
} from "./economy";

type Row = [day: string, ...values: (number | null)[]];

const answer = (...data: Row[]) => ({ data, count: data.length });

/** A year of each method: its result, the one before interest and the two versions of the GDP, new and old. */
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

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date("2026-12-24T15:00:00Z"));
});
afterEach(() => vi.useRealTimers());

describe("fetchBudget", () => {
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

describe("parseGrowth", () => {
  /** A year at the prices of 2004 and of 1993, in dollars and per person. */
  const year = (number: number, ...values: (number | null)[]): Row => [`${number}-01-01`, ...values];

  it("compares each year with the one before, at the same prices", () => {
    const data = answer(
      year(2002, null, 200, null, null),
      year(2003, null, 220, null, null),
      // The first year at the prices of 2004 has nothing to compare with there.
      year(2004, 500, 231, 165_000, 4300),
      year(2005, 540, 300, 199_000, 5100),
    );
    expect(parseGrowth(data)).toEqual([
      { year: 2003, quarters: 4, growth: 10 },
      { year: 2004, quarters: 4, growth: 5, dollars: 165_000, perPerson: 4300 },
      { year: 2005, quarters: 4, growth: 8, dollars: 199_000, perPerson: 5100 },
    ]);
  });

  it("does not compare with a year that is missing", () => {
    const data = answer(year(2018, 100, null), year(2019, 98, null), year(2021, 100, null), year(2022, 106, null));
    expect(parseGrowth(data).map(({ year }) => year)).toEqual([2019, 2022]);
  });

  it.each([null, { data: [] }, answer(["2025-01-01", 100])])("rejects an answer without two years: %j", (data) => {
    expect(() => parseGrowth(data)).toThrow("The Ministry of Economy");
  });
});

describe("withQuarters", () => {
  const years = [{ year: 2025, quarters: 4, growth: 4.5 }];
  const of2025: Row[] = [
    ["2025-01-01", 100],
    ["2025-04-01", 110],
    ["2025-07-01", 105],
    ["2025-10-01", 105],
  ];
  const add = (...rows: Row[]) => withQuarters(years, parseQuarters(answer(...of2025, ...rows)));

  it("compares the quarters of the current year with the same ones of the year before", () => {
    expect(add(["2026-01-01", 102], ["2026-04-01", 108])).toEqual([...years, { year: 2026, quarters: 2, growth: 0 }]);
  });

  it("completes a year that only has quarters, and starts the next one", () => {
    const rows: Row[] = ["2026-01-01", "2026-04-01", "2026-07-01", "2026-10-01"].map((day) => [day, 126]);
    const all = add(...rows, ["2027-01-01", 63]);
    expect(all.map(({ year, quarters, growth }) => [year, quarters, growth])).toEqual([
      [2025, 4, 4.5],
      [2026, 4, 20],
      [2027, 1, -50],
    ]);
  });

  it("changes nothing without quarters of a new year", () => {
    expect(add()).toEqual(years);
  });
});

describe("fetchGrowth", () => {
  it("asks for the years and the quarters, and again only for what is old", async () => {
    const requests: string[] = [];
    const fetchFn = (async (url: string, options?: RequestInit) => {
      const name = url === GDP_URL ? "years" : url === QUARTERS_URL ? "quarters" : url;
      requests.push(`${name} ${options?.cache}`);
      return new Response(
        JSON.stringify(
          name === "years"
            ? answer(["2024-01-01", 100, null, 600, 13], ["2025-01-01", 104, null, 700, 14])
            : answer(["2025-01-01", 100], ["2025-04-01", 100], ["2026-01-01", 102], ["2026-04-01", 104]),
        ),
      );
    }) as typeof fetch;
    expect(await fetchGrowth({ fetchFn })).toEqual([
      { year: 2025, quarters: 4, growth: 4, dollars: 700, perPerson: 14 },
      { year: 2026, quarters: 2, growth: 3 },
    ]);
    // On December 24 the third quarter has been out for some days.
    expect(requests.toSorted()).toEqual(["quarters default", "quarters force-cache", "years force-cache"]);

    requests.length = 0;
    vi.setSystemTime(new Date("2026-12-10T15:00:00Z"));
    await fetchGrowth({ fetchFn });
    expect(requests.toSorted()).toEqual(["quarters force-cache", "years force-cache"]);
  });
});
