import { describe, expect, it } from "vitest";
import {
  CURRENCIES_URL,
  DOLLARS_URL,
  failureMessage,
  fetchRates,
  latestUpdate,
  parseQuotes,
  type FetchResult,
  type QuoteMap,
} from "./rates";

// Trimmed copies of real DolarAPI responses.
const dollars = [
  {
    moneda: "USD",
    casa: "oficial",
    nombre: "Oficial",
    compra: 1595,
    venta: 1645,
    fechaActualizacion: "2026-12-04T18:00:00.000Z",
  },
  {
    moneda: "USD",
    casa: "blue",
    nombre: "Blue",
    compra: 1640,
    venta: 1660,
    fechaActualizacion: "2026-12-04T21:00:00.000Z",
  },
];
const currencies = [
  {
    moneda: "EUR",
    casa: "oficial",
    nombre: "Euro",
    compra: 1743.54,
    venta: 1757.33,
    fechaActualizacion: "2026-12-04T17:54:00.000Z",
  },
];

describe("parseQuotes", () => {
  it("keys the quotes by the given field", () => {
    const quotes = parseQuotes(dollars, "casa");
    expect([...quotes.keys()]).toEqual(["oficial", "blue"]);
    expect(quotes.get("blue")).toEqual({
      buy: 1640,
      sell: 1660,
      updatedAt: new Date("2026-12-04T21:00:00.000Z"),
    });
    expect(parseQuotes(currencies, "moneda").get("EUR")?.sell).toBe(1757.33);
  });

  it("turns missing or invalid fields into null", () => {
    const quotes = parseQuotes(
      [{ casa: "tarjeta", compra: null, venta: "2138.5", fechaActualizacion: "ayer" }],
      "casa",
    );
    expect(quotes.get("tarjeta")).toEqual({ buy: null, sell: null, updatedAt: null });
  });

  it("skips items without the key", () => {
    expect(parseQuotes([{ compra: 1 }, null, { casa: 3 }], "casa").size).toBe(0);
  });

  it("throws when the response is not a list", () => {
    expect(() => parseQuotes({ error: "rate limited" }, "casa")).toThrow("unexpected response");
  });
});

describe("latestUpdate", () => {
  it("returns the most recent update among all quotes", () => {
    const rates = {
      dollars: parseQuotes(dollars, "casa"),
      currencies: parseQuotes(currencies, "moneda"),
    };
    expect(latestUpdate(rates)).toEqual(new Date("2026-12-04T21:00:00.000Z"));
  });

  it("returns null when there are no dates", () => {
    expect(latestUpdate({ dollars: new Map(), currencies: new Map() })).toBeNull();
  });
});

describe("fetchRates", () => {
  type Route = () => Response;
  const fakeFetch =
    (routes: Record<string, Route>): typeof fetch =>
    async (input) => {
      const route = routes[String(input)];
      if (!route) throw new Error(`Unexpected request to ${String(input)}`);
      return route();
    };
  const json = (data: unknown): Route => () => Response.json(data);

  it("returns both lists", async () => {
    const result = await fetchRates(
      fakeFetch({ [DOLLARS_URL]: json(dollars), [CURRENCIES_URL]: json(currencies) }),
    );
    expect(result.dollars?.get("oficial")?.sell).toBe(1645);
    expect(result.currencies?.get("EUR")?.buy).toBe(1743.54);
    expect(result.errors).toEqual([]);
  });

  it("keeps one list when the other request fails", async () => {
    const result = await fetchRates(
      fakeFetch({
        [DOLLARS_URL]: json(dollars),
        [CURRENCIES_URL]: () => new Response("Internal Server Error", { status: 500 }),
      }),
    );
    expect(result.dollars?.size).toBe(2);
    expect(result.currencies).toBeNull();
    expect(String(result.errors[0])).toContain("responded 500");
  });

  it("reports network errors and unexpected bodies", async () => {
    const result = await fetchRates(
      fakeFetch({
        [DOLLARS_URL]: () => {
          throw new TypeError("Failed to fetch");
        },
        [CURRENCIES_URL]: json({ error: "rate limited" }),
      }),
    );
    expect(result.dollars).toBeNull();
    expect(result.currencies).toBeNull();
    expect(result.errors).toHaveLength(2);
  });
});

describe("failureMessage", () => {
  const some: QuoteMap = parseQuotes(dollars, "casa");
  const none: QuoteMap = new Map();
  const result = (dollarsLoaded: boolean, currenciesLoaded: boolean): FetchResult => ({
    dollars: dollarsLoaded ? some : null,
    currencies: currenciesLoaded ? some : null,
    errors: [],
  });

  it("returns null when everything loaded", () => {
    expect(failureMessage(result(true, true), { dollars: some, currencies: some })).toBeNull();
  });

  it("says the last data is shown when a refresh fails", () => {
    expect(failureMessage(result(false, false), { dollars: some, currencies: some })).toContain(
      "Se muestran los últimos datos obtenidos.",
    );
  });

  it("asks to check the connection when nothing ever loaded", () => {
    expect(failureMessage(result(false, false), { dollars: none, currencies: none })).toContain(
      "Revisá tu conexión",
    );
  });

  it("mentions missing quotes when only part of them loaded", () => {
    expect(failureMessage(result(true, false), { dollars: some, currencies: none })).toBe(
      "No se pudieron cargar algunas cotizaciones.",
    );
  });
});
