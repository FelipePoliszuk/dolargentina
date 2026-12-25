import { describe, expect, it } from "vitest";
import { convert, route, usesDollarType, type Conversion } from "./convert";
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
  ecb: {
    date: "2026-12-04",
    perDollar: new Map([
      ["GBP", 0.75],
      ["PLN", 4.1191],
    ]),
  },
};

/** The steps of a conversion as short labels, such as "USD buy" or "PLN ecb". */
const labels = (conversion: Conversion | null) =>
  conversion?.steps.map((step) =>
    step.kind === "pesos" ? `${step.currency} ${step.side}` : `${step.currency} ecb`,
  );

describe("convert", () => {
  it("uses the buy price to go to pesos", () => {
    expect(convert(100, "USD", "ARS", rates, "oficial")).toEqual({
      value: 159_500,
      steps: [{ kind: "pesos", currency: "USD", side: "buy", price: 1595 }],
    });
  });

  it("uses the sell price to go from pesos", () => {
    expect(convert(166_000, "ARS", "USD", rates, "blue")).toEqual({
      value: 100,
      steps: [{ kind: "pesos", currency: "USD", side: "sell", price: 1660 }],
    });
  });

  it("goes through pesos between two foreign currencies", () => {
    const result = convert(1, "EUR", "USD", rates, "oficial");
    expect(result?.value).toBeCloseTo(1743.54 / 1645);
    expect(labels(result)).toEqual(["EUR buy", "USD sell"]);
  });

  it("prices the zloty through the dollar, at the ECB rate", () => {
    const toPesos = convert(100, "PLN", "ARS", rates, "oficial");
    expect(toPesos?.value).toBeCloseTo((100 / 4.1191) * 1595);
    expect(toPesos?.steps).toEqual([
      { kind: "ecb", currency: "PLN", perDollar: 4.1191, date: "2026-12-04" },
      { kind: "pesos", currency: "USD", side: "buy", price: 1595 },
    ]);

    const fromPesos = convert(166_000, "ARS", "PLN", rates, "blue");
    expect(fromPesos?.value).toBeCloseTo(100 * 4.1191);
    expect(labels(fromPesos)).toEqual(["USD sell", "PLN ecb"]);
  });

  it("converts between the zloty and the dollar without pesos", () => {
    expect(convert(4.1191, "PLN", "USD", rates, "oficial")?.value).toBeCloseTo(1);
    expect(labels(convert(1, "USD", "PLN", rates, "oficial"))).toEqual(["PLN ecb"]);
  });

  it("converts between two ECB currencies through the dollar, without pesos", () => {
    const result = convert(3, "GBP", "PLN", rates, "oficial");
    expect(result?.value).toBeCloseTo((3 / 0.75) * 4.1191);
    expect(labels(result)).toEqual(["GBP ecb", "PLN ecb"]);
  });

  it("goes through the dollar and pesos between the zloty and another currency", () => {
    const result = convert(1, "EUR", "PLN", rates, "oficial");
    expect(result?.value).toBeCloseTo((1743.54 / 1645) * 4.1191);
    expect(labels(result)).toEqual(["EUR buy", "USD sell", "PLN ecb"]);
  });

  it("returns the same amount for the same currency", () => {
    expect(convert(42, "EUR", "EUR", rates, "oficial")).toEqual({ value: 42, steps: [] });
    expect(convert(42, "PLN", "PLN", rates, "oficial")).toEqual({ value: 42, steps: [] });
  });

  it("returns null when a price is missing or zero", () => {
    expect(convert(1, "USD", "ARS", rates, "tarjeta")).toBeNull();
    expect(convert(1, "BRL", "ARS", rates, "oficial")).toBeNull();
    expect(convert(1, "ARS", "UYU", rates, "oficial")).toBeNull();
    expect(convert(1, "PLN", "ARS", rates, "tarjeta")).toBeNull();
    expect(convert(1, "PLN", "USD", { ...rates, ecb: null }, "oficial")).toBeNull();
  });
});

describe("route", () => {
  it.each([
    ["USD", "ARS", "USD ARS"],
    ["EUR", "USD", "EUR ARS USD"],
    ["PLN", "ARS", "PLN USD ARS"],
    ["ARS", "PLN", "ARS USD PLN"],
    ["PLN", "USD", "PLN USD"],
    ["USD", "PLN", "USD PLN"],
    ["PLN", "EUR", "PLN USD ARS EUR"],
    ["GBP", "PLN", "GBP USD PLN"],
    ["EUR", "EUR", "EUR"],
  ] as const)("goes from %s to %s through %s", (from, to, path) => {
    expect(route(from, to).join(" ")).toBe(path);
  });
});

describe("usesDollarType", () => {
  it("is true when the conversion buys or sells dollars for pesos", () => {
    expect(usesDollarType("USD", "ARS")).toBe(true);
    expect(usesDollarType("PLN", "ARS")).toBe(true);
    expect(usesDollarType("EUR", "PLN")).toBe(true);
  });

  it("is false otherwise", () => {
    expect(usesDollarType("EUR", "BRL")).toBe(false);
    expect(usesDollarType("PLN", "USD")).toBe(false);
    expect(usesDollarType("GBP", "PLN")).toBe(false);
    expect(usesDollarType("USD", "USD")).toBe(false);
  });
});
