import { describe, expect, it } from "vitest";
import { convert } from "./convert";
import type { Quote, Rates } from "./rates";

const quote = (buy: number | null, sell: number | null): Quote => ({ buy, sell, updatedAt: null });

const rates: Rates = {
  dollars: new Map([
    ["oficial", quote(1595, 1645)],
    ["blue", quote(1640, 1660)],
    ["tarjeta", quote(null, 2138.5)],
  ]),
  currencies: new Map([
    ["EUR", quote(1743.54, 1757.33)],
    ["BRL", quote(0, 284.27)],
  ]),
};

describe("convert", () => {
  it("uses the buy price to go to pesos", () => {
    expect(convert(100, "USD", "ARS", rates, "oficial")).toEqual({
      value: 159_500,
      steps: [{ currency: "USD", side: "buy", price: 1595 }],
    });
  });

  it("uses the sell price to go from pesos", () => {
    expect(convert(166_000, "ARS", "USD", rates, "blue")).toEqual({
      value: 100,
      steps: [{ currency: "USD", side: "sell", price: 1660 }],
    });
  });

  it("goes through pesos between two foreign currencies", () => {
    const result = convert(1, "EUR", "USD", rates, "oficial");
    expect(result?.value).toBeCloseTo(1743.54 / 1645);
    expect(result?.steps.map(({ currency, side }) => `${currency} ${side}`)).toEqual([
      "EUR buy",
      "USD sell",
    ]);
  });

  it("returns the same amount for the same currency", () => {
    expect(convert(42, "EUR", "EUR", rates, "oficial")).toEqual({ value: 42, steps: [] });
  });

  it("returns null when a price is missing or zero", () => {
    expect(convert(1, "USD", "ARS", rates, "tarjeta")).toBeNull();
    expect(convert(1, "BRL", "ARS", rates, "oficial")).toBeNull();
    expect(convert(1, "ARS", "UYU", rates, "oficial")).toBeNull();
  });
});
