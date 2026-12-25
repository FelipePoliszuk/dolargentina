import { describe, expect, it } from "vitest";
import { TERMS } from "../data/terms";
import { DAY } from "./chart";
import { termsBetween } from "./terms";

const at = (day: string) => Date.parse(day);
const names = (start: string, end: string) => termsBetween(at(start), at(end)).map(({ name }) => name);

describe("termsBetween", () => {
  it("cuts the first and the last term to the days of the chart", () => {
    const shown = termsBetween(at("2015-01-01"), at("2020-01-01"));
    expect(shown.map(({ name, from, to }) => [name, from, to])).toEqual([
      ["Cristina Fernández", at("2015-01-01"), at("2015-12-10")],
      ["Mauricio Macri", at("2015-12-10"), at("2019-12-10")],
      ["Alberto Fernández", at("2019-12-10"), at("2020-01-01")],
    ]);
  });

  it("gives the day of a handover to the one who takes office", () => {
    expect(names("2023-12-09", "2023-12-10")).toEqual(["Alberto Fernández"]);
    expect(names("2023-12-10", "2023-12-11")).toEqual(["Javier Milei"]);
  });

  it("goes on with the last one until any day", () => {
    const [term, ...rest] = termsBetween(at("2024-01-01"), at("2030-01-01"));
    expect(rest).toEqual([]);
    expect(term).toMatchObject({ from: at("2024-01-01"), to: at("2030-01-01") });
  });

  it("covers every day of the charts, with no gaps", () => {
    const shown = termsBetween(at("1944-01-01"), at("2026-12-25"));
    expect(shown[0].from).toBe(at("1944-01-01"));
    expect(shown.at(-1)?.to).toBe(at("2026-12-25"));
    for (let i = 1; i < shown.length; i++) expect(shown[i].from).toBe(shown[i - 1].to);
  });
});

describe("TERMS", () => {
  it("are in order, and each one lasts at least a day", () => {
    for (let i = 1; i < TERMS.length; i++) {
      expect(at(TERMS[i].start) - at(TERMS[i - 1].start)).toBeGreaterThanOrEqual(DAY);
    }
  });

  it("never repeat the color of the one before", () => {
    for (let i = 1; i < TERMS.length; i++) expect(TERMS[i].color).not.toBe(TERMS[i - 1].color);
  });

  it("have one color for each name", () => {
    const colors = new Map(TERMS.map(({ name, color }) => [name, color]));
    for (const { name, color } of TERMS) expect(color).toBe(colors.get(name));
  });
});
