import { describe, expect, it } from "vitest";
import { DAY, monthOf } from "./chart";
import {
  adjustPrices,
  chainInflation,
  growthByYear,
  lastMonth,
  levelAt,
  projectIndex,
  usesDoubtfulData,
  type PriceIndex,
} from "./price-index";

const month = (year: number, number: number) => monthOf(Date.UTC(year, number - 1));

// Prices double in February and go up by half in March.
const index: PriceIndex = { first: month(2026, 1), levels: [1, 2, 3] };

const JANUARY = Date.UTC(2026, 0, 16, 12);
const FEBRUARY = Date.UTC(2026, 1, 15);
const MARCH = Date.UTC(2026, 2, 16, 12);

describe("chainInflation", () => {
  it("multiplies the inflation of each month", () => {
    const months = [25, 50, 10].map((value, i) => ({ month: month(2026, 9 + i), value }));
    expect(chainInflation(months)).toEqual({ first: month(2026, 9), levels: [1, 1.5, 1.5 * 1.1] });
  });
});

describe("lastMonth", () => {
  it("is the last one with a level", () => {
    expect(lastMonth(index)).toBe(month(2026, 3));
  });
});

describe("growthByYear", () => {
  // From November 2023 to February 2026, one more in each month.
  const long: PriceIndex = { first: month(2023, 11), levels: Array.from({ length: 28 }, (_, i) => i + 1) };

  it("goes from the month to the end of each year and the last month", () => {
    expect(growthByYear(long, month(2024, 1))).toEqual([
      { month: month(2024, 1), growth: 1 },
      { month: month(2024, 12), growth: 14 / 3 },
      { month: month(2025, 12), growth: 26 / 3 },
      { month: month(2026, 2), growth: 28 / 3 },
    ]);
  });

  it("does not repeat a month", () => {
    const months = (from: number) => growthByYear(long, from).map((step) => step.month);
    expect(months(month(2025, 12))).toEqual([month(2025, 12), month(2026, 2)]);
    expect(months(month(2026, 2))).toEqual([month(2026, 2)]);
  });

  it("keeps one of every few years in a long period", () => {
    const century: PriceIndex = { first: month(1927, 1), levels: Array.from({ length: 1199 }, (_, i) => 1.01 ** i) };
    const years = (from: number) =>
      growthByYear(century, from).map((step) => Math.floor(step.month / 12) + (step.month % 12 === 11 ? "" : "*"));
    // The first and the last month, with an asterisk, are not the end of a year.
    expect(years(month(2014, 1))).toEqual(["2014*", ...Array.from({ length: 12 }, (_, i) => `${2014 + i}`), "2026*"]);
    expect(years(month(2013, 1))).toEqual(["2013*", "2014", "2016", "2018", "2020", "2022", "2024", "2026*"]);
    expect(years(month(1992, 1))).toEqual(["1992*", "1995", "2000", "2005", "2010", "2015", "2020", "2025", "2026*"]);
    expect(years(month(1927, 1))).toEqual(["1927*", ...Array.from({ length: 10 }, (_, i) => `${1930 + i * 10}`), "2026*"]);
  });

  it("is empty outside the index", () => {
    expect(growthByYear(long, month(2023, 10))).toEqual([]);
    expect(growthByYear(long, month(2026, 3))).toEqual([]);
  });
});

describe("levelAt", () => {
  it("has the level of each month in the middle of it", () => {
    expect(levelAt(index, JANUARY)).toBeCloseTo(1);
    expect(levelAt(index, FEBRUARY)).toBeCloseTo(2);
    expect(levelAt(index, MARCH)).toBeCloseTo(3);
  });

  it("goes up at a steady rate in between", () => {
    expect(levelAt(index, (JANUARY + FEBRUARY) / 2)).toBeCloseTo(Math.SQRT2);
    const days = Array.from({ length: 29 }, (_, i) => levelAt(index, JANUARY + i * DAY) ?? 0);
    const rates = days.slice(1).map((level, i) => level / days[i]);
    expect(Math.max(...rates) - Math.min(...rates)).toBeLessThan(1e-9);
  });

  it("does not jump between the last day of a month and the first of the next one", () => {
    const [before, after] = [Date.UTC(2026, 0, 31), Date.UTC(2026, 1, 1)].map((time) => levelAt(index, time) ?? 0);
    expect(after / before).toBeCloseTo(2 ** (DAY / (FEBRUARY - JANUARY)));
  });

  it("stays at the last level when there is no newer data", () => {
    expect(levelAt(index, Date.UTC(2026, 2, 31))).toBe(3);
    expect(levelAt(index, Date.UTC(2026, 8, 1))).toBe(3);
  });

  it("has no level before the first one", () => {
    expect(levelAt(index, Date.UTC(2026, 0, 1))).toBeUndefined();
    expect(levelAt(index, Date.UTC(2020, 0, 1))).toBeUndefined();
  });
});

describe("projectIndex", () => {
  it("goes on at the pace of the last month until the day", () => {
    // Prices went up by half in March, and each later month does the same.
    const longer = projectIndex(index, Date.UTC(2026, 4, 20));
    expect(longer.first).toBe(index.first);
    expect(longer.levels).toEqual([1, 2, 3, 4.5, 6.75, 10.125]);
    const [middle, later] = [Date.UTC(2026, 4, 16, 12), Date.UTC(2026, 4, 20)].map((time) => levelAt(longer, time) ?? 0);
    expect(middle).toBeCloseTo(6.75);
    expect(later).toBeGreaterThan(middle);
  });

  it("does not change the days that already have a level", () => {
    const longer = projectIndex(index, Date.UTC(2026, 3, 1));
    for (const time of [JANUARY, FEBRUARY, MARCH]) expect(levelAt(longer, time)).toBe(levelAt(index, time));
  });

  it("stays the same with nothing to project", () => {
    expect(projectIndex(index, FEBRUARY)).toEqual(index);
    expect(projectIndex({ first: month(2026, 1), levels: [1] }, FEBRUARY).levels).toEqual([1, 1, 1]);
  });
});

describe("adjustPrices", () => {
  it("takes every price to pesos of the last month", () => {
    const prices = [JANUARY, FEBRUARY, MARCH, MARCH + 40 * DAY].map((time) => ({ time, value: 100 }));
    const adjusted = adjustPrices(index, prices);
    expect(adjusted.map(({ value }) => Math.round(value))).toEqual([300, 150, 100, 100]);
    expect(adjusted.map(({ time }) => time)).toEqual(prices.map(({ time }) => time));
  });

  it("does not touch the prices after the last month", () => {
    const long = { first: month(2026, 1), levels: [1, 1.1, 1.1 * 1.07, 1.1 * 1.07 * 1.013] };
    const prices = Array.from({ length: 200 }, (_, i) => ({ time: Date.UTC(2026, 3, 16 + i), value: 2000 + i / 2 }));
    expect(adjustPrices(long, prices)).toEqual(prices);
  });

  it("leaves out the days before the index", () => {
    expect(adjustPrices(index, [{ time: Date.UTC(2025, 5, 1), value: 100 }])).toEqual([]);
  });
});

describe("usesDoubtfulData", () => {
  it("is true for any month before the end of 2015", () => {
    expect(usesDoubtfulData(month(2001, 6))).toBe(true);
    expect(usesDoubtfulData(month(2015, 11))).toBe(true);
    // From December 2015 on, only the inflation of 2016 and later counts.
    expect(usesDoubtfulData(month(2015, 12))).toBe(false);
    expect(usesDoubtfulData(month(2020, 1))).toBe(false);
  });
});
