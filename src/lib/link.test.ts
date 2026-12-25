import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { monthOf } from "./chart";
import {
  DEFAULT_CALCULATION,
  DEFAULT_INVESTED,
  DEFAULT_PAST,
  calculatorOf,
  readCalculation,
  readInvested,
  readPast,
  writeCalculation,
  writeInvested,
  writePast,
  type Calculation,
} from "./link";

const calculation = (changes: Partial<Calculation> = {}): Calculation => ({
  ...DEFAULT_CALCULATION,
  ...changes,
});

describe("writeCalculation", () => {
  it("writes the amount, both currencies and the dollar type", () => {
    expect(writeCalculation({ amount: 1500.5, from: "ARS", to: "USD", dollar: "blue" })).toBe(
      "monto=1500.5&de=ARS&a=USD&dolar=blue",
    );
  });

  it("leaves out the dollar type when the conversion does not use it", () => {
    expect(writeCalculation(calculation({ from: "EUR", to: "BRL", dollar: "blue" }))).toBe(
      "monto=1&de=EUR&a=BRL",
    );
  });

  it("leaves out an amount that is not valid", () => {
    expect(writeCalculation(calculation({ amount: null }))).toBe("de=USD&a=ARS&dolar=oficial");
  });

  it("adds nothing for the calculation shown at first", () => {
    expect(writeCalculation(calculation())).toBe("");
  });
});

describe("readCalculation", () => {
  it.each([0, 1, 1.125, 1500.5, 0.000001, 1_234_567.89, 1e21])("gets back an amount of %d", (amount) => {
    const written = calculation({ amount, from: "PLN", to: "GBP" });
    expect(readCalculation(writeCalculation(written))).toEqual(written);
  });

  it("gets back every part", () => {
    const written = calculation({ amount: 50, from: "ARS", to: "GBP", dollar: "contadoconliqui" });
    expect(readCalculation(writeCalculation(written))).toEqual(written);
  });

  it("takes the default of whatever is missing", () => {
    expect(readCalculation("")).toEqual(DEFAULT_CALCULATION);
    expect(readCalculation("de=EUR")).toEqual(calculation({ from: "EUR" }));
  });

  it("takes the default of whatever is not valid", () => {
    expect(readCalculation("monto=mucho&de=XYZ&a=eur&dolar=turista&otro=1")).toEqual(DEFAULT_CALCULATION);
  });

  it.each(["", "-5", "Infinity", "1e999", "1,5"])("does not take an amount of %j", (amount) => {
    expect(readCalculation(`monto=${amount}`).amount).toBe(DEFAULT_CALCULATION.amount);
  });
});

describe("links to the inflation calculator", () => {
  const month = (year: number, number: number) => monthOf(Date.UTC(year, number - 1));

  beforeEach(() => {
    vi.useFakeTimers({ now: Date.UTC(2026, 11, 25) });
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it("writes the amount and the month, also at first", () => {
    expect(writePast(DEFAULT_PAST)).toBe("monto=1000&desde=2020-01");
    expect(writePast({ amount: 0.5, month: month(1999, 12), income: null })).toBe("monto=0.5&desde=1999-12");
    expect(writePast({ amount: null, month: month(1999, 12), income: null })).toBe("desde=1999-12");
  });

  it("carries the income of today only when there is one", () => {
    const salary = { amount: 500_000, month: month(2023, 12), income: 2_000_000 };
    expect(writePast(salary)).toBe("monto=500000&desde=2023-12&sueldo=2000000");
    expect(readPast(writePast(salary))).toEqual(salary);
    expect(readPast("monto=500000&desde=2023-12&sueldo=mucho").income).toBeNull();
  });

  it.each([month(1992, 1), month(2019, 12), month(2026, 12)])("gets back month %d", (value) => {
    const written = { amount: 1500.5, month: value, income: null };
    expect(readPast(writePast(written))).toEqual(written);
  });

  it("takes the default of whatever is missing", () => {
    expect(readPast("")).toEqual(DEFAULT_PAST);
    expect(readPast("desde=2015-03")).toEqual({ amount: 1000, month: month(2015, 3), income: null });
  });

  it.each(["1991-12", "2027-01", "2020-00", "2020-13", "2020", "2020-1", "enero"])(
    "takes the default instead of the date %s",
    (date) => {
      expect(readPast(`monto=5&desde=${date}`)).toEqual({ ...DEFAULT_PAST, amount: 5 });
    },
  );

});

describe("links to the comparator of investments", () => {
  const month = (year: number, number: number) => monthOf(Date.UTC(year, number - 1));

  beforeEach(() => {
    vi.useFakeTimers({ now: Date.UTC(2026, 11, 25) });
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it("gets back what it wrote", () => {
    expect(writeInvested(DEFAULT_INVESTED)).toBe("monto=100000&invertido=2020-01");
    expect(writeInvested({ amount: null, month: month(2011, 1) })).toBe("invertido=2011-01");
    const written = { amount: 1500.5, month: month(2011, 1) };
    expect(readInvested(writeInvested(written))).toEqual(written);
  });

  it("takes the default of whatever is missing or came before the first price", () => {
    expect(readInvested("")).toEqual(DEFAULT_INVESTED);
    expect(readInvested("monto=5&invertido=2010-12")).toEqual({ ...DEFAULT_INVESTED, amount: 5 });
    expect(readInvested("monto=5&desde=2015-03")).toEqual({ ...DEFAULT_INVESTED, amount: 5 });
  });
});

describe("calculatorOf", () => {
  it("tells the calculators apart by the date of their links", () => {
    expect(calculatorOf(writePast(DEFAULT_PAST))).toBe("inflacion");
    expect(calculatorOf("desde=")).toBe("inflacion");
    expect(calculatorOf(writeInvested(DEFAULT_INVESTED))).toBe("inversion");
    expect(calculatorOf(writeCalculation(calculation({ amount: 5 })))).toBe("monedas");
    expect(calculatorOf("")).toBe("monedas");
  });
});
