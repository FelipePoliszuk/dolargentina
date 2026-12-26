import { describe, expect, it } from "vitest";
import { countShort, joinForecasts } from "./forecast";

const series = (first: number, ...values: number[]) => values.map((value, i) => ({ month: first + i, value }));

describe("joinForecasts", () => {
  it("puts next to each forecast the inflation of the same months", () => {
    expect(joinForecasts(series(10, 20, 21, 22), series(8, 1, 2, 30, 31))).toEqual([
      { month: 10, expected: 20, actual: 30 },
      { month: 11, expected: 21, actual: 31 },
      { month: 12, expected: 22, actual: undefined },
    ]);
  });

  it("keeps the place of a month without a survey", () => {
    const expected = [...series(10, 20), ...series(12, 22)];
    expect(joinForecasts(expected, series(11, 31)).map(({ month }) => month)).toEqual([10, 11, 12]);
    expect(joinForecasts(expected, series(11, 31))[1]).toEqual({ month: 11, expected: undefined, actual: 31 });
  });
});

describe("countShort", () => {
  it("counts only the months with both values", () => {
    const forecasts = [
      { month: 1, expected: 20, actual: 30 },
      { month: 2, expected: 20, actual: 20 },
      { month: 3, expected: 20, actual: 10 },
      { month: 4, actual: 30 },
      { month: 5, expected: 20 },
    ];
    expect(countShort(forecasts)).toEqual({ compared: 3, short: 1 });
  });
});
