import { describe, expect, it } from "vitest";
import { DEFAULT_CALCULATION, readCalculation, writeCalculation, type Calculation } from "./link";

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
