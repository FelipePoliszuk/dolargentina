import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  COUNTRY_RISK_URL,
  DEPOSIT_RATES_URL,
  DOLLAR_HISTORY_URL,
  MONTHLY_INFLATION_URL,
  YEARLY_INFLATION_URL,
  dollarPricesUrl,
  fetchCountryRisk,
  fetchDepositRates,
  fetchDollarHistory,
  fetchDollarPrices,
  fetchMonthlyInflation,
  fetchPriceIndex,
  fetchTwelveMonthInflation,
  fetchYearlyInflation,
  lastDay,
  parseDollarHistory,
  parseMonthlyInflation,
  parseSeries,
  parseYearlyInflation,
  weekdaysAgo,
  withQuote,
  withWholesale,
} from "./history";
import { monthOf } from "./chart";
import { lastMonth } from "./price-index";

const price = (casa: string, fecha: string, venta: unknown, compra: unknown = 1) => ({ casa, compra, venta, fecha });

describe("parseDollarHistory", () => {
  it("makes one series per dollar type, oldest first", () => {
    const history = parseDollarHistory([
      price("blue", "2026-12-23", 1705),
      price("oficial", "2026-12-22", 1650),
      price("blue", "2026-12-22", 1700),
    ]);
    expect([...history.keys()]).toEqual(["blue", "oficial"]);
    expect(history.get("blue")).toEqual([
      { time: Date.UTC(2026, 11, 22), value: 1700, buy: 1 },
      { time: Date.UTC(2026, 11, 23), value: 1705, buy: 1 },
    ]);
  });

  it("keeps the days without a usable buying price", () => {
    const days = [1685, null, 0, "1685"].map((compra, i) => price("blue", `2026-12-0${i + 1}`, 1705, compra));
    expect(parseDollarHistory(days).get("blue")?.map(({ value, buy }) => [value, buy])).toEqual([
      [1705, 1685],
      [1705, undefined],
      [1705, undefined],
      [1705, undefined],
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

  it("leaves out the wholesale dollar, which has old prices", () => {
    const history = parseDollarHistory([price("mayorista", "2024-01-10", 366.45), price("blue", "2024-01-10", 1120)]);
    expect([...history.keys()]).toEqual(["blue"]);
  });

  it.each([null, {}, [], "error", [{ casa: "blue" }]])("rejects %j", (data) => {
    expect(() => parseDollarHistory(data)).toThrow("ArgentinaDatos");
  });
});

describe("parseSeries", () => {
  it("makes a series, oldest first, with the usable rows", () => {
    const points = parseSeries([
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
    expect(() => parseSeries(data)).toThrow("ArgentinaDatos");
  });
});

describe("the inflation", () => {
  const inflation = (fecha: string, valor: unknown) => ({ fecha, valor });
  const month = (year: number, number: number) => monthOf(Date.UTC(year, number - 1));

  it("of each year is that of its last month", () => {
    expect(
      parseYearlyInflation([
        inflation("2026-11-30", 31.9),
        inflation("2025-11-30", 31.4),
        inflation("2025-12-31", 31.5),
        inflation("2026-10-31", 31.3),
      ]),
    ).toEqual([
      { month: month(2025, 12), value: 31.5 },
      { month: month(2026, 11), value: 31.9 },
    ]);
  });

  it("of each month comes oldest first", () => {
    expect(
      parseMonthlyInflation([inflation("2026-11-30", 1.5), inflation("2026-10-31", 2.2)]),
    ).toEqual([
      { month: month(2026, 10), value: 2.2 },
      { month: month(2026, 11), value: 1.5 },
    ]);
  });

  it("of each month starts after a missing one", () => {
    const months = parseMonthlyInflation([
      inflation("2026-04-30", 70),
      inflation("2026-06-30", 80),
      inflation("2026-07-31", null),
      inflation("2026-08-31", 90),
      inflation("2026-09-30", 100),
    ]);
    expect(months.map(({ value }) => value)).toEqual([90, 100]);
  });

  it("can be negative", () => {
    const row = [inflation("2001-12-31", -1.5)];
    const expected = [{ month: month(2001, 12), value: -1.5 }];
    expect(parseYearlyInflation(row)).toEqual(expected);
    expect(parseMonthlyInflation(row)).toEqual(expected);
  });

  it.each([null, {}, [], [inflation("2026-11-30", "1.5")], [inflation("2026-11-30", -100)]])(
    "rejects %j",
    (data) => {
      expect(() => parseYearlyInflation(data)).toThrow("ArgentinaDatos");
      expect(() => parseMonthlyInflation(data)).toThrow("ArgentinaDatos");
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

describe("withWholesale", () => {
  const history = parseDollarHistory([price("blue", "2026-12-24", 1705), price("blue", "2026-12-27", 1705)]);
  const day = (number: number, value: number) => ({ time: Date.UTC(2026, 11, number), value });

  it("ends on the last day of the others", () => {
    // It has no price on Christmas nor on the weekend.
    const closed = withWholesale(history, [day(23, 1629.2), day(24, 1629.9)]);
    expect(closed.get("mayorista")).toEqual([day(23, 1629.2), day(24, 1629.9), day(27, 1629.9)]);
    // On the evening of Monday it already has the one of that day.
    const early = withWholesale(history, [day(24, 1629.9), day(28, 1631)]);
    expect(early.get("mayorista")).toEqual([day(24, 1629.9), day(27, 1629.9)]);
    expect(early.get("blue")).toEqual(history.get("blue"));
  });

  it("keeps the others without it", () => {
    expect(withWholesale(history, null)).toEqual(history);
  });
});

describe("withQuote", () => {
  const points = [
    { time: Date.UTC(2026, 11, 22), value: 1700 },
    { time: Date.UTC(2026, 11, 23), value: 1705 },
  ];
  const quote = (updatedAt: string | null, sell: number | null = 1720) => ({
    buy: 1690,
    sell,
    updatedAt: updatedAt === null ? null : new Date(updatedAt),
  });

  it("adds the price of a new day", () => {
    expect(withQuote(points, quote("2026-12-24T15:00:00Z"))).toEqual([
      ...points,
      { time: Date.UTC(2026, 11, 24), value: 1720 },
    ]);
  });

  it("takes the place of the price of the same day in Buenos Aires", () => {
    // Already December 24 in UTC, but not there.
    expect(withQuote(points, quote("2026-12-24T02:59:00Z"))).toEqual([
      points[0],
      { time: Date.UTC(2026, 11, 23), value: 1720 },
    ]);
  });

  it("leaves the series as it is when the quote is older or incomplete", () => {
    for (const old of [quote("2026-12-22T15:00:00Z"), quote(null), quote("2026-12-24T15:00:00Z", null), undefined]) {
      expect(withQuote(points, old)).toEqual(points);
    }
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

  it("asks for the prices of a single dollar type", async () => {
    const { fetchFn, requests } = server(blue("2026-12-20"), blue("2026-12-23"));
    expect(await fetchDollarPrices("blue", { fetchFn })).toMatchObject([{ time: Date.UTC(2026, 11, 23) }]);
    expect(requests).toEqual([
      { url: dollarPricesUrl("blue"), cache: "force-cache" },
      { url: dollarPricesUrl("blue"), cache: "default" },
    ]);
  });

  it("leaves out the days when the price of the MEP dollar is wrong", async () => {
    const mep = [
      price("bolsa", "2026-12-21", 1660, null),
      price("bolsa", "2026-12-22", 1663.1, 1655.9),
      // The one that the source had from December 24.
      price("bolsa", "2026-12-23", 1928.8, 1597),
    ];
    // The CCL had a gap like that before an election, and it was right.
    const ccl = price("contadoconliqui", "2023-10-04", 868.54, 775.19);
    const all = await fetchDollarHistory({ fetchFn: server([...mep, ccl]).fetchFn });
    expect(all.get("bolsa")?.map(({ value }) => value)).toEqual([1660, 1663.1]);
    expect(all.get("contadoconliqui")).toHaveLength(1);

    const { fetchFn, requests } = server(mep);
    expect((await fetchDollarPrices("bolsa", { fetchFn })).map(({ value }) => value)).toEqual([1660, 1663.1]);
    // The source has nothing newer, so it does not ask again.
    expect(requests).toHaveLength(1);
  });

  it("fails when the answer has another dollar type", async () => {
    const { fetchFn } = server(blue("2026-12-23"));
    await expect(fetchDollarPrices("oficial", { fetchFn })).rejects.toThrow('"oficial"');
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

  it("takes the deposit rates of the last days as good, even if some are missing", async () => {
    const rates = (day: string) => [{ fecha: day, valor: 0.2244 }];
    const recent = server(rates("2026-12-16"));
    await fetchDepositRates({ fetchFn: recent.fetchFn });
    expect(recent.requests).toEqual([{ url: DEPOSIT_RATES_URL, cache: "force-cache" }]);

    const old = server(rates("2026-12-15"), rates("2026-12-22"));
    expect(await fetchDepositRates({ fetchFn: old.fetchFn })).toEqual([{ time: Date.UTC(2026, 11, 22), value: 0.2244 }]);
    expect(old.requests.map(({ cache }) => cache)).toEqual(["force-cache", "default"]);
  });

  it("asks for the monthly inflation again only when another month may be out", async () => {
    const current = server(inflation("2026-11-30"));
    await fetchMonthlyInflation({ fetchFn: current.fetchFn });
    expect(current.requests).toEqual([{ url: MONTHLY_INFLATION_URL, cache: "force-cache" }]);

    const old = server(inflation("2026-10-31"), inflation("2026-11-30"));
    expect(lastMonth(await fetchPriceIndex({ fetchFn: old.fetchFn }))).toBe(monthOf(Date.UTC(2026, 10)));
    expect(old.requests.map(({ cache }) => cache)).toEqual(["force-cache", "default"]);
  });

  it("asks for the yearly inflation again only when another month may be out", async () => {
    const current = server(inflation("2026-11-30"));
    await fetchYearlyInflation({ fetchFn: current.fetchFn });
    expect(current.requests).toEqual([{ url: YEARLY_INFLATION_URL, cache: "force-cache" }]);

    const old = server(inflation("2026-10-31"), inflation("2026-11-30"));
    expect(await fetchYearlyInflation({ fetchFn: old.fetchFn })).toEqual([
      { month: monthOf(Date.UTC(2026, 10)), value: 31.9 },
    ]);
    expect(old.requests.map(({ cache }) => cache)).toEqual(["force-cache", "default"]);
  });

  it("keeps every month of the inflation of twelve months", async () => {
    const { fetchFn, requests } = server([...inflation("2026-11-30"), ...inflation("2026-10-31")]);
    expect((await fetchTwelveMonthInflation({ fetchFn })).map(({ month }) => month)).toEqual([
      monthOf(Date.UTC(2026, 9)),
      monthOf(Date.UTC(2026, 10)),
    ]);
    expect(requests).toEqual([{ url: YEARLY_INFLATION_URL, cache: "force-cache" }]);
  });

  it("shares a request between two charts that need it at the same time", async () => {
    const { fetchFn, requests } = server(inflation("2026-11-30"), inflation("2026-11-30"));
    const [years, months] = await Promise.all([
      fetchYearlyInflation({ fetchFn }),
      fetchTwelveMonthInflation({ fetchFn }),
    ]);
    expect(years).toEqual(months);
    expect(requests).toHaveLength(1);

    await fetchYearlyInflation({ fetchFn });
    expect(requests).toHaveLength(2);
  });

  it("does not keep a request that failed", async () => {
    const { fetchFn } = server(new Error("offline"), inflation("2026-11-30"));
    await expect(fetchYearlyInflation({ fetchFn })).rejects.toThrow("offline");
    await expect(fetchYearlyInflation({ fetchFn })).resolves.toHaveLength(1);
  });

  it("counts weekdays back from today", () => {
    // It is Thursday, December 24.
    expect([1, 3, 4].map(weekdaysAgo)).toEqual([
      Date.UTC(2026, 11, 23),
      Date.UTC(2026, 11, 21),
      Date.UTC(2026, 11, 18),
    ]);
  });
});
