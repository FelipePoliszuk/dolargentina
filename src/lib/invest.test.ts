import { describe, expect, it } from "vitest";
import { DAY } from "./chart";
import { compareInvestments, depositValues, dollarValues, priceValues } from "./invest";
import type { PriceIndex } from "./price-index";

const START = Date.UTC(2026, 0, 15);
const day = (n: number) => START + n * DAY;

describe("depositValues", () => {
  // Multiples of 36,5% a year, which is 0,1% a day.
  const rates = [
    { time: day(-3), value: 0.365 },
    { time: day(29), value: 0.73 },
    { time: day(45), value: 3.65 },
  ];

  it("adds the interest of each day", () => {
    const values = depositValues(rates, 1000, START, day(29));
    expect(values).toHaveLength(30);
    expect(values[0]).toEqual({ time: START, value: 1000 });
    expect(values[1].value).toBeCloseTo(1001);
    expect(values[29].value).toBeCloseTo(1029);
  });

  it("renews with the interest, at the rate of that day", () => {
    const values = depositValues(rates, 1000, START, day(61));
    expect(values[30].value).toBeCloseTo(1030);
    // The new rate gives 0,2% a day of what there was at the renewal.
    expect(values[31].value).toBeCloseTo(1030 * 1.002);
    // The rate of day 45 does not count until the next renewal.
    expect(values[59].value).toBeCloseTo(1030 * 1.058);
    expect(values[60].value).toBeCloseTo(1030 * 1.06);
    expect(values[61].value).toBeCloseTo(1030 * 1.06 * 1.01);
  });

  it("keeps the last rate when there is no newer one", () => {
    const values = depositValues([{ time: day(-20), value: 0.365 }], 1000, START, day(90));
    expect(values[90].value).toBeCloseTo(1000 * 1.03 ** 3);
  });

  it("is empty before the first rate", () => {
    expect(depositValues(rates, 1000, day(-10), day(5))).toEqual([]);
  });
});

describe("dollarValues", () => {
  const prices = [
    { time: day(-1), value: 50, buy: 45 },
    { time: day(0), value: 100, buy: 95 },
    { time: day(1), value: 110 },
    { time: day(2), value: 220, buy: 200 },
    { time: day(3), value: 300, buy: 290 },
  ];

  it("buys at one price and sells at the other", () => {
    expect(dollarValues(prices, 1000, START, day(2))).toEqual([
      // Selling right away already loses the difference.
      { time: day(0), value: 950 },
      { time: day(2), value: 2000 },
    ]);
  });

  it("buys at the last price when the first day has none", () => {
    const [first] = dollarValues([prices[0], prices[3]], 1000, START, day(3));
    expect(first).toEqual({ time: day(2), value: (1000 / 50) * 200 });
  });

  it("is empty before the first price", () => {
    expect(dollarValues(prices, 1000, day(-5), day(3))).toEqual([]);
  });
});

describe("priceValues", () => {
  // Prices double from the middle of January to the middle of February.
  const index: PriceIndex = { first: 2026 * 12, levels: [1, 2] };

  it("follows prices from the first day", () => {
    const [january, february] = [Date.UTC(2026, 0, 17), Date.UTC(2026, 1, 15)];
    const values = priceValues(index, 1000, january, february);
    expect(values).toHaveLength(30);
    expect(values[0]).toEqual({ time: january, value: 1000 });
    expect(values[29].value).toBeCloseTo(1000 * 2 ** (29 / 29.5));
  });

  it("is empty before the first level", () => {
    expect(priceValues(index, 1000, Date.UTC(2025, 11, 1), START)).toEqual([]);
  });
});

describe("compareInvestments", () => {
  const end = Date.UTC(2026, 2, 31);
  const dollar = (first: number) =>
    Array.from({ length: (end - first) / DAY + 1 }, (_, i) => ({ time: first + i * DAY, value: 100, buy: 90 }));
  const data = {
    dollars: new Map([
      ["blue", dollar(Date.UTC(2026, 0, 1))],
      ["bolsa", dollar(Date.UTC(2026, 1, 1))],
    ]),
    rates: [{ time: Date.UTC(2026, 0, 1), value: 0.365 }],
    // Prices double in February, and nothing is known about March.
    index: { first: 2026 * 12, levels: [1, 2] },
  };

  it("follows an amount from the 15th of the month to the last day with prices", () => {
    const { start, end: last, values } = compareInvestments(data, 1000, 2026 * 12);
    expect([start, last]).toEqual([START, end]);
    expect(values.deposito).toHaveLength(76);
    expect(values.blue.at(-1)).toEqual({ time: end, value: 900 });
  });

  it("keeps the last price of a dollar while its market is closed", () => {
    const closed = new Map(data.dollars).set("bolsa", dollar(Date.UTC(2026, 1, 1)).slice(0, -3));
    const { values } = compareInvestments({ ...data, dollars: closed }, 1000, 2026 * 12 + 1);
    expect(values.bolsa.at(-1)).toEqual({ time: end, value: 900 });
  });

  it("leaves empty what did not exist yet", () => {
    expect(compareInvestments(data, 1000, 2026 * 12).values.bolsa).toEqual([]);
    expect(compareInvestments(data, 1000, 2026 * 12 + 1).values.bolsa).not.toEqual([]);
  });

  it("estimates the prices after the last month that was published", () => {
    const { estimated, values } = compareInvestments(data, 1000, 2026 * 12 + 1);
    expect(estimated).toBe(Date.UTC(2026, 1, 15));
    // They keep doubling: from the middle of February to the one of March.
    const march = values.inflacion.find(({ time }) => time === Date.UTC(2026, 2, 16));
    expect(march?.value).toBeCloseTo(1000 * 2 ** (29 / 29.5));
  });
});
