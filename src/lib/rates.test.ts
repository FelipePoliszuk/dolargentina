import { describe, expect, it } from "vitest";
import {
  CURRENCIES_URL,
  DOLLARS_URL,
  ECB_URL,
  crossQuote,
  dollarsFailureMessage,
  failureMessage,
  fetchDollars,
  fetchRates,
  latestUpdate,
  parseEcbRates,
  parseQuotes,
  quoteByKey,
  type FetchResult,
  type QuoteMap,
  type Rates,
} from "./rates";

// Trimmed copies of real DolarAPI and Frankfurter responses.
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
const ecb = { amount: 1, base: "USD", date: "2026-12-04", rates: { PLN: 4.1191 } };

const loaded = (): Rates => ({
  dollars: parseQuotes(dollars, "casa"),
  currencies: parseQuotes(currencies, "moneda"),
  ecb: parseEcbRates(ecb),
});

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

describe("parseEcbRates", () => {
  it("reads the rates per dollar and their date", () => {
    expect(parseEcbRates(ecb)).toEqual({
      date: "2026-12-04",
      perDollar: new Map([["PLN", 4.1191]]),
    });
  });

  it("skips invalid rates and dates", () => {
    const rates = parseEcbRates({ base: "USD", date: "4/12", rates: { PLN: "4.1", CZK: 0, HUF: 365.2 } });
    expect(rates).toEqual({ date: null, perDollar: new Map([["HUF", 365.2]]) });
  });

  it("throws when the rates are missing or not per dollar", () => {
    expect(() => parseEcbRates({ ...ecb, base: "EUR" })).toThrow("unexpected response");
    expect(() => parseEcbRates({ message: "not found" })).toThrow("unexpected response");
    expect(() => parseEcbRates(null)).toThrow("unexpected response");
  });
});

describe("crossQuote", () => {
  it("divides the price of the dollar type by the units it buys", () => {
    expect(crossQuote(loaded(), "PLN", "blue")).toEqual({
      buy: 1640 / 4.1191,
      sell: 1660 / 4.1191,
      updatedAt: new Date("2026-12-04T21:00:00.000Z"),
    });
  });

  it("keeps a missing price missing", () => {
    const rates = loaded();
    rates.dollars.set("tarjeta", { buy: null, sell: 2138.5, updatedAt: null });
    expect(crossQuote(rates, "PLN", "tarjeta")).toEqual({
      buy: null,
      sell: 2138.5 / 4.1191,
      updatedAt: null,
    });
  });

  it("returns undefined without the dollar type or the ECB rate", () => {
    expect(crossQuote(loaded(), "PLN", "cripto")).toBeUndefined();
    expect(crossQuote(loaded(), "CZK", "oficial")).toBeUndefined();
    expect(crossQuote({ ...loaded(), ecb: null }, "PLN", "oficial")).toBeUndefined();
  });
});

describe("quoteByKey", () => {
  it("finds the quote of each kind of key", () => {
    const rates = loaded();
    expect(quoteByKey(rates, "dollar:oficial")?.sell).toBe(1645);
    expect(quoteByKey(rates, "currency:EUR")?.buy).toBe(1743.54);
    expect(quoteByKey(rates, "ecb:PLN:oficial")?.sell).toBeCloseTo(1645 / 4.1191);
    expect(quoteByKey(rates, "other:PLN")).toBeUndefined();
  });
});

describe("latestUpdate", () => {
  it("returns the most recent update among the DolarAPI quotes", () => {
    const rates = { ...loaded(), ecb: { date: "2026-12-07", perDollar: new Map() } };
    expect(latestUpdate(rates)).toEqual(new Date("2026-12-04T21:00:00.000Z"));
  });

  it("returns null when there are no dates", () => {
    expect(latestUpdate({ dollars: new Map(), currencies: new Map(), ecb: null })).toBeNull();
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
  const serverError: Route = () => new Response("Internal Server Error", { status: 500 });

  it("asks Frankfurter for the ECB currencies per dollar", () => {
    expect(ECB_URL).toBe("https://api.frankfurter.dev/v1/latest?base=USD&symbols=GBP,PLN");
  });

  it("returns the three sources", async () => {
    const result = await fetchRates(
      fakeFetch({ [DOLLARS_URL]: json(dollars), [CURRENCIES_URL]: json(currencies), [ECB_URL]: json(ecb) }),
    );
    expect(result.dollars?.get("oficial")?.sell).toBe(1645);
    expect(result.currencies?.get("EUR")?.buy).toBe(1743.54);
    expect(result.ecb?.perDollar.get("PLN")).toBe(4.1191);
    expect(result.errors).toEqual([]);
  });

  it("keeps the other sources when one request fails", async () => {
    const result = await fetchRates(
      fakeFetch({ [DOLLARS_URL]: json(dollars), [CURRENCIES_URL]: serverError, [ECB_URL]: serverError }),
    );
    expect(result.dollars?.size).toBe(2);
    expect(result.currencies).toBeNull();
    expect(result.ecb).toBeNull();
    expect(result.errors.map(String)).toEqual([
      expect.stringContaining("dolarapi.com responded 500"),
      expect.stringContaining("api.frankfurter.dev responded 500"),
    ]);
  });

  it("reports network errors and unexpected bodies", async () => {
    const result = await fetchRates(
      fakeFetch({
        [DOLLARS_URL]: () => {
          throw new TypeError("Failed to fetch");
        },
        [CURRENCIES_URL]: json({ error: "rate limited" }),
        [ECB_URL]: json({ message: "not found" }),
      }),
    );
    expect(result.dollars).toBeNull();
    expect(result.currencies).toBeNull();
    expect(result.ecb).toBeNull();
    expect(result.errors).toHaveLength(3);
  });
});

describe("fetchDollars", () => {
  it("asks only for the dollars", async () => {
    const urls: string[] = [];
    const quotes = await fetchDollars(async (url) => {
      urls.push(String(url));
      return Response.json(dollars);
    });
    expect(urls).toEqual([DOLLARS_URL]);
    expect(quotes.get("blue")?.sell).toBe(parseQuotes(dollars, "casa").get("blue")?.sell);
  });

  it("fails if they do not arrive", async () => {
    await expect(fetchDollars(async () => new Response(null, { status: 500 }))).rejects.toThrow();
  });
});

describe("dollarsFailureMessage", () => {
  it("tells the first failure from the ones after some prices", () => {
    const rates: Rates = { dollars: new Map(), currencies: new Map(), ecb: null };
    expect(dollarsFailureMessage(rates)).toContain("Revisá tu conexión");
    expect(dollarsFailureMessage({ ...rates, dollars: parseQuotes(dollars, "casa") })).toContain("últimos datos");
  });
});

describe("failureMessage", () => {
  const some: QuoteMap = parseQuotes(dollars, "casa");
  const none: QuoteMap = new Map();
  const ecbRates = parseEcbRates(ecb);
  const result = (dollarsLoaded: boolean, currenciesLoaded: boolean, ecbLoaded = true): FetchResult => ({
    dollars: dollarsLoaded ? some : null,
    currencies: currenciesLoaded ? some : null,
    ecb: ecbLoaded ? ecbRates : null,
    errors: [],
  });
  const all: Rates = { dollars: some, currencies: some, ecb: ecbRates };
  const nothing: Rates = { dollars: none, currencies: none, ecb: null };

  it("returns null when everything loaded", () => {
    expect(failureMessage(result(true, true), all)).toBeNull();
  });

  it("says the last data is shown when a refresh fails", () => {
    expect(failureMessage(result(false, false, false), all)).toContain(
      "Se muestran los últimos datos obtenidos.",
    );
  });

  it("asks to check the connection when nothing ever loaded", () => {
    expect(failureMessage(result(false, false, false), nothing)).toContain("Revisá tu conexión");
  });

  it("asks to check the connection when only the ECB rate loaded", () => {
    expect(failureMessage(result(false, false), { ...nothing, ecb: ecbRates })).toContain(
      "Revisá tu conexión",
    );
  });

  it("mentions missing quotes when only part of them loaded", () => {
    expect(failureMessage(result(true, false), { ...all, currencies: none })).toBe(
      "No se pudieron cargar algunas cotizaciones.",
    );
    expect(failureMessage(result(true, true, false), { ...all, ecb: null })).toBe(
      "No se pudieron cargar algunas cotizaciones.",
    );
  });
});
