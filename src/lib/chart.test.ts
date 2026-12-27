import { describe, expect, it } from "vitest";
import {
  DAY,
  barPath,
  extendTo,
  inflationAxis,
  lastPoint,
  linePath,
  linearTicks,
  logTicks,
  monthOf,
  monthStart,
  monthsBefore,
  pointsBetween,
  priceAxis,
  scale,
  segments,
  signedAxis,
  spaced,
  tableDays,
  thin,
  timeTicks,
  valueAt,
  yearTicks,
  type Point,
} from "./chart";

const at = (day: string) => Date.parse(day);
const days = (times: number[]) => times.map((time) => new Date(time).toISOString().slice(0, 10));
/** One point per day from January 1, 2026. */
const daily = (...values: number[]): Point[] =>
  values.map((value, i) => ({ time: at("2026-01-01") + i * DAY, value }));

const plot = { top: 0, bottom: 100 };

describe("scale", () => {
  it("maps a range to another, also backwards", () => {
    expect(scale([0, 10], [100, 200])(5)).toBe(150);
    expect(scale([0, 10], [200, 100])(2)).toBe(180);
  });
});

describe("linearTicks", () => {
  it("gives round values that enclose the range", () => {
    expect(linearTicks(108, 2151.5, 5)).toEqual([0, 500, 1000, 1500, 2000, 2500]);
    expect(linearTicks(1356, 2151.5, 5)).toEqual([1200, 1400, 1600, 1800, 2000, 2200]);
  });

  it("leaves room around a value that did not move", () => {
    const ticks = linearTicks(1520, 1520, 5);
    expect(ticks[0]).toBeLessThan(1520);
    expect(ticks[ticks.length - 1]).toBeGreaterThan(1520);
  });
});

describe("logTicks", () => {
  it("gives 1, 2 and 5 times each power of ten inside the range", () => {
    expect(logTicks(4, 600)).toEqual([5, 10, 20, 50, 100, 200, 500]);
    expect(logTicks(300, 400)).toEqual([]);
  });
});

describe("spaced", () => {
  it("drops the ticks that would overlap the previous one", () => {
    expect(spaced([0, 10, 20, 50], (value) => value, 20)).toEqual([0, 20, 50]);
  });
});

describe("priceAxis", () => {
  it("goes from the first tick to the last one", () => {
    const { ticks, y } = priceAxis(108, 2151.5, false, plot);
    expect([y(ticks[0]), y(ticks[ticks.length - 1])]).toEqual([100, 0]);
  });

  it("gives the same height to the same percentage in the logarithmic scale", () => {
    const { ticks, y } = priceAxis(4, 2151.5, true, { top: 0, bottom: 400 });
    expect(y(10) - y(20)).toBeCloseTo(y(1000) - y(2000));
    expect(ticks).toEqual([5, 10, 20, 50, 100, 200, 500, 1000, 2000]);
  });

  it("keeps every price inside the plot in the logarithmic scale", () => {
    const { y } = priceAxis(4, 2151.5, true, plot);
    expect(y(4)).toBeLessThan(100);
    expect(y(2151.5)).toBeGreaterThan(0);
  });

  it("does not run out of ticks when prices barely change", () => {
    const { ticks } = priceAxis(1577, 2151.5, true, plot);
    expect(ticks.length).toBeGreaterThanOrEqual(3);
  });
});

describe("inflationAxis", () => {
  it.each([false, true])("starts at zero when no year is negative (log: %s)", (log) => {
    const { ticks, y } = inflationAxis(24.8, 211.4, log, plot);
    expect(ticks[0]).toBe(0);
    expect(y(0)).toBe(100);
  });

  it.each([false, true])("leaves room below zero only for the lowest year (log: %s)", (log) => {
    const { ticks, y } = inflationAxis(-1.8, 211.4, log, plot);
    expect(ticks[0]).toBe(0);
    expect(y(0)).toBeLessThan(100);
    expect(y(-1.8)).toBeCloseTo(100);
  });

  it("lets a small year be seen next to hyperinflation in the logarithmic scale", () => {
    const height = (log: boolean) => 100 - inflationAxis(0, 4923.6, log, plot).y(31.5);
    expect(height(false)).toBeLessThan(1);
    expect(height(true)).toBeGreaterThan(6);
  });
});

describe("signedAxis", () => {
  it("has the same steps over and under zero", () => {
    const { ticks, y } = signedAxis(-8.4, 2.6, plot);
    expect(ticks).toEqual([-10, -5, 0, 5]);
    expect(y(-10)).toBe(100);
    expect(y(5)).toBe(0);
    expect(y(0)).toBeCloseTo(100 / 3);
  });

  it.each([
    [-5, -1],
    [1, 5],
  ])("includes zero when every value is on the same side: %d to %d", (min, max) => {
    expect(signedAxis(min, max, plot).ticks).toContain(0);
  });
});

describe("timeTicks", () => {
  const labels = (from: string, to: string, count: number) =>
    timeTicks(at(from), at(to), count).map(({ label }) => label);

  it("counts the days back from the last one in a short range", () => {
    expect(labels("2026-11-23", "2026-12-23", 5)).toEqual(["25 nov", "2 dic", "9 dic", "16 dic", "23 dic"]);
  });

  it("shows months in a longer range, and the year in January", () => {
    expect(labels("2025-10-15", "2026-03-20", 6)).toEqual(["nov", "dic", "2026", "feb", "mar"]);
  });

  it("shows only years when there is no room for months", () => {
    expect(labels("2011-01-03", "2026-12-23", 8)).toEqual([
      "2012",
      "2014",
      "2016",
      "2018",
      "2020",
      "2022",
      "2024",
      "2026",
    ]);
  });

  it.each([3, 5, 12, 16])("never gives more than %i", (count) => {
    for (const from of ["2011-01-03", "2021-12-23", "2025-12-23", "2026-06-23", "2026-11-23"]) {
      expect(timeTicks(at(from), at("2026-12-23"), count).length).toBeLessThanOrEqual(count);
    }
  });
});

describe("yearTicks", () => {
  it("skips years until the labels fit", () => {
    const years = Array.from({ length: 12 }, (_, i) => 2015 + i);
    expect(yearTicks(years, 50, 40)).toEqual(years);
    expect(yearTicks(years, 10, 40)).toEqual([2015, 2020, 2025]);
  });
});

describe("monthsBefore", () => {
  it.each([
    ["2026-12-23", 1, "2026-11-23"],
    ["2026-12-23", 60, "2021-12-23"],
    ["2026-01-15", 6, "2025-07-15"],
    ["2026-03-31", 1, "2026-02-28"],
    ["2028-03-31", 1, "2028-02-29"],
    ["2026-12-31", 6, "2026-06-30"],
  ])("%s, %i months earlier, is %s", (day, months, expected) => {
    expect(days([monthsBefore(at(day), months)])).toEqual([expected]);
  });
});

describe("tableDays", () => {
  it("lists every day of a short range, newest first", () => {
    expect(days(tableDays(at("2026-12-20"), at("2026-12-23")))).toEqual([
      "2026-12-23",
      "2026-12-22",
      "2026-12-21",
      "2026-12-20",
    ]);
  });

  it("lists the end of each month up to five years", () => {
    const list = days(tableDays(at("2021-12-23"), at("2026-12-23")));
    expect(list.slice(0, 3)).toEqual(["2026-12-23", "2026-11-30", "2026-10-31"]);
    expect(list.at(-1)).toBe("2021-12-31");
  });

  it("lists the end of each year in a longer range", () => {
    const list = days(tableDays(at("2011-01-03"), at("2026-12-23")));
    expect(list.slice(0, 3)).toEqual(["2026-12-23", "2025-12-31", "2024-12-31"]);
    expect(list.at(-1)).toBe("2011-12-31");
  });
});

describe("monthOf and monthStart", () => {
  it("take a day to its month and back to the first day", () => {
    const month = monthOf(Date.UTC(2026, 11, 24));
    expect(monthStart(month)).toBe(Date.UTC(2026, 11, 1));
    expect(monthStart(month + 1)).toBe(Date.UTC(2027, 0, 1));
  });

  it("put the last day of a month and the first of the next one in a row", () => {
    expect(monthOf(Date.UTC(2020, 1, 1)) - monthOf(Date.UTC(2020, 0, 31))).toBe(1);
  });
});

describe("pointsBetween", () => {
  it("includes both ends", () => {
    const points = [1, 2, 3, 4].map((day) => ({ time: day * DAY, value: day }));
    expect(pointsBetween(points, 2 * DAY, 3 * DAY)).toEqual(points.slice(1, 3));
    expect(pointsBetween(points, 5 * DAY, 9 * DAY)).toEqual([]);
  });
});

describe("lines", () => {
  const gap: Point[] = [
    { time: at("2026-01-01"), value: 10 },
    { time: at("2026-01-05"), value: 20 },
    { time: at("2026-02-01"), value: 30 },
  ];

  it("break where more than a week is missing", () => {
    expect(segments(gap).map((part) => part.length)).toEqual([2, 1]);
    expect(segments([])).toEqual([]);
  });

  it("start again after the gap", () => {
    const x = scale([at("2026-01-01"), at("2026-02-01")], [0, 310]);
    expect(linePath(gap, x, (value) => value)).toBe("M0.0,10.0L40.0,20.0M310.0,30.0");
  });

  it("can join values that are a month apart", () => {
    const months = gap.filter((_, i) => i !== 1);
    const x = scale([at("2026-01-01"), at("2026-02-01")], [0, 310]);
    expect(linePath(months, x, (value) => value, 31 * DAY)).toBe("M0.0,10.0L310.0,30.0");
  });

  it("keep the lowest and the highest value of each pixel, in order", () => {
    const points = daily(5, 9, 1, 4, 7, 7);
    // The first four days share a pixel and the other two share the next one.
    const x = scale([points[0].time, points[4].time], [0, 1]);
    expect(thin(points, x).map(({ value }) => value)).toEqual([9, 1, 7]);
    expect(thin([], x)).toEqual([]);
  });
});

describe("barPath", () => {
  it("rounds the end of the bar, above or below the baseline", () => {
    expect(barPath(10, 20, 100, 50)).toBe("M10,100V54Q10,50 14,50H26Q30,50 30,54V100Z");
    expect(barPath(10, 20, 100, 150)).toBe("M10,100V146Q10,150 14,150H26Q30,150 30,146V100Z");
  });

  it("rounds less when the bar is very short", () => {
    expect(barPath(0, 20, 100, 99)).toBe("M0,100V100Q0,99 1,99H19Q20,99 20,100V100Z");
  });
});

describe("valueAt", () => {
  const points: Point[] = [
    { time: at("2026-01-02"), value: 10 },
    { time: at("2026-01-05"), value: 20 },
    { time: at("2026-02-01"), value: 30 },
  ];

  it("takes the previous price on a day without one", () => {
    expect(valueAt(points, at("2026-01-02"))).toBe(10);
    expect(valueAt(points, at("2026-01-04"))).toBe(10);
    expect(valueAt(points, at("2026-01-05"))).toBe(20);
  });

  it("has no value outside the line or where it breaks", () => {
    expect(valueAt(points, at("2026-01-01"))).toBeUndefined();
    expect(valueAt(points, at("2026-01-06"))).toBeUndefined();
    expect(valueAt(points, at("2026-02-02"))).toBeUndefined();
    expect(valueAt([], at("2026-01-02"))).toBeUndefined();
  });
});

describe("extendTo", () => {
  const points = [{ time: at("2026-12-22"), value: 10 }, { time: at("2026-12-23"), value: 20, buy: 19 }];

  it("repeats the last price while the market is closed", () => {
    expect(extendTo(points, at("2026-12-27"))).toEqual([...points, { time: at("2026-12-27"), value: 20, buy: 19 }]);
    // As far as the line goes without a break.
    expect(extendTo(points, at("2026-12-30"))).toHaveLength(3);
  });

  it("leaves a series that ended before, or that gets there, as it is", () => {
    for (const day of ["2026-12-31", "2026-12-23", "2026-12-20"]) expect(extendTo(points, at(day))).toEqual(points);
    expect(extendTo([], at("2026-12-27"))).toEqual([]);
  });
});

describe("lastPoint", () => {
  it("is the one of the day or the closest before it, even after a long time", () => {
    const points = daily(10, 20);
    expect(lastPoint(points, at("2026-01-01"))?.value).toBe(10);
    expect(lastPoint(points, at("2026-06-01"))?.value).toBe(20);
    expect(lastPoint(points, at("2025-12-31"))).toBeUndefined();
  });
});
