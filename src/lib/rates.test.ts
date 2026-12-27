import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  CHECK_URL,
  CURRENCIES_URL,
  DOLLARS_URL,
  ECB_URL,
  areClose,
  checkDollars,
  crossQuote,
  dollarsFailureMessage,
  failureMessage,
  fetchDollars,
  fetchRates,
  isWrong,
  latestUpdate,
  parseChecks,
  parseEcbRates,
  parseQuotes,
  pickQuote,
  quoteByKey,
  type Check,
  type FetchResult,
  type Memory,
  type Quote,
  type QuoteMap,
  type Rates,
} from "./rates";

// Trimmed copies of real DolarAPI, MonedAPI and Frankfurter responses.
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
const mep = {
  currency: "USD",
  name: "Dólar bolsa (MEP)",
  origin: "BOLSA",
  buy: 1664.79,
  sell: 1664.79,
  updatedAt: "2026-12-24T15:30:34.374-03:00",
  lastScrapedAt: "2026-12-27T15:29:33.918-03:00",
  change: { amount: 0, percent: 0, referenceValue: 1664.79 },
};
/** The time of that response, on a Sunday. */
const SUNDAY = Date.parse("2026-12-27T15:30:00-03:00");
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

describe("parseChecks", () => {
  it("gives each dollar its name in DolarAPI, and its last close", () => {
    const official = { ...mep, origin: "BNA", buy: 1605, sell: 1655, change: { referenceValue: 1650 } };
    expect(parseChecks([mep, official, { ...mep, origin: "FUTURO" }], SUNDAY)).toEqual(
      new Map([
        ["oficial", { quote: { buy: 1605, sell: 1655, updatedAt: new Date(mep.updatedAt) }, lastClose: 1650 }],
        ["bolsa", { quote: { buy: 1664.79, sell: 1664.79, updatedAt: new Date(mep.updatedAt) }, lastClose: 1664.79 }],
      ]),
    );
  });

  it("does not know the last close of a new price", () => {
    expect(parseChecks([{ ...mep, change: null }], SUNDAY).get("bolsa")?.lastClose).toBeNull();
  });

  it("skips the prices that nobody confirmed in the last hour", () => {
    expect(parseChecks([mep], SUNDAY + 59 * 60_000).size).toBe(1);
    expect(parseChecks([mep], SUNDAY + 61 * 60_000).size).toBe(0);
    expect(parseChecks([{ ...mep, lastScrapedAt: undefined }, null], SUNDAY).size).toBe(0);
  });

  it("throws when the response is not a list", () => {
    expect(() => parseChecks({ error: "rate limited" }, SUNDAY)).toThrow("unexpected response");
  });
});

describe("areClose", () => {
  it("takes up to 8%, in any order", () => {
    expect(areClose(1000, 1080)).toBe(true);
    expect(areClose(1080, 1000)).toBe(true);
    expect(areClose(1000, 1081)).toBe(false);
    expect(areClose(1081, 1000)).toBe(false);
  });

  it("does not take a price of zero", () => {
    expect(areClose(0, 1000)).toBe(false);
    expect(areClose(0, 0)).toBe(false);
  });
});

describe("isWrong", () => {
  it("finds a price of the MEP dollar that is far from the other one", () => {
    expect(isWrong("bolsa", { buy: 1597, sell: 1928.8 })).toBe(true);
    expect(isWrong("bolsa", { buy: 1660, sell: 1665 })).toBe(false);
    expect(isWrong("bolsa", { buy: null, sell: 1928.8 })).toBe(false);
  });

  it("does not know about the other dollars", () => {
    // The real prices of the CCL dollar on September 29, 2023.
    expect(isWrong("contadoconliqui", { buy: 692.94, sell: 813.37 })).toBe(false);
  });
});

describe("pickQuote", () => {
  const quote = (buy: number | null, sell: number | null): Quote => ({ buy, sell, updatedAt: null });
  const check = (buy: number | null, sell: number | null, lastClose: number | null): Check => ({
    quote: quote(buy, sell),
    lastClose,
  });

  it("takes the first source when they agree", () => {
    const blue = quote(1685, 1705);
    expect(pickQuote(blue, check(1690, 1710, 1640))).toBe(blue);
    // The second one has a single price for some dollars.
    const card = quote(2086.5, 2151.5);
    expect(pickQuote(card, check(2151.5, 2151.5, 2151.5))).toBe(card);
  });

  // Real days. The number at the end is the last close.
  it.each([
    ["the MEP dollar of December 24, 2026", quote(1597, 1928.8), check(1664.79, 1664.79, 1664.79)],
    ["the CCL of December 24, 2024, which only paid too little", quote(1028.6, 1198.8), check(1174.55, 1174.55, 1172.9)],
    ["the old wholesale one of January 3, 2024", quote(365.45, 366.45), check(808.1, 811.1, 807.95)],
  ])("takes the second source when the first is wrong: %s", (_, first, second) => {
    expect(pickQuote(first, second)).toBe(second.quote);
  });

  it("keeps the first source when the wrong one is the second", () => {
    // The wholesale dollar of May 2, 2024.
    const wholesale = quote(875, 878);
    expect(pickQuote(wholesale, check(8773.5, 8776.5, 877))).toBe(wholesale);
  });

  it("keeps the first source when there is no way to know which one is wrong", () => {
    const first = quote(1597, 1928.8);
    expect(pickQuote(first, check(1664.79, 1664.79, null))).toBe(first);
  });

  it("takes the one that has a price", () => {
    const [full, empty] = [quote(1685, 1705), quote(1685, null)];
    expect(pickQuote(full, undefined)).toBe(full);
    expect(pickQuote(full, { quote: empty, lastClose: 1705 })).toBe(full);
    expect(pickQuote(undefined, { quote: full, lastClose: null })).toBe(full);
    expect(pickQuote(empty, { quote: full, lastClose: null })).toBe(full);
    expect(pickQuote(undefined, undefined)).toBeUndefined();
  });
});

describe("checkDollars", () => {
  const MEP_CLOSE = "2026-12-24T15:30:34.374-03:00";
  const CCL_CLOSE = "2026-12-24T18:10:35.040-03:00";
  /** The second source on that Sunday. The blue dollar had the same price since the day before the close. */
  const second = (blue = "2026-12-23T15:25:30.367-03:00") => [
    { ...mep, updatedAt: MEP_CLOSE },
    { ...mep, origin: "CCL", updatedAt: CCL_CLOSE },
    { ...mep, origin: "BLUE", updatedAt: blue },
    { ...mep, origin: "BNA", updatedAt: "2026-12-21T11:45:22.249-03:00" },
    { ...mep, origin: "CRIPTO", updatedAt: "2026-12-27T10:00:00.000-03:00" },
  ];
  /** The date of each dollar after the check, if the first source gives them all the same. */
  const datesAt = (updatedAt: string, checks: object[]) => {
    const quote = { buy: 1660, sell: 1665, updatedAt: new Date(updatedAt) };
    const ids = ["oficial", "blue", "bolsa", "contadoconliqui", "cripto"];
    const quotes = checkDollars(new Map(ids.map((id) => [id, quote])), parseChecks(checks, SUNDAY));
    return Object.fromEntries([...quotes].map(([id, { updatedAt }]) => [id, updatedAt]));
  };
  const NOW = "2026-12-27T15:05:00-03:00";

  it("has the date of the last close on a day without a market", () => {
    expect(datesAt(NOW, second())).toEqual({
      bolsa: new Date(MEP_CLOSE),
      contadoconliqui: new Date(CCL_CLOSE),
      blue: new Date(CCL_CLOSE),
      // The bank gives its own time, and the crypto dollar changes every day.
      oficial: new Date(NOW),
      cripto: new Date(NOW),
    });
  });

  it("has a later date for the blue dollar if its price changed", () => {
    const changed = "2026-12-27T10:20:00-03:00";
    expect(datesAt(NOW, second(changed)).blue).toEqual(new Date(changed));
  });

  it("keeps an older date of the first source", () => {
    const wednesday = "2026-12-23T17:00:00-03:00";
    const dates = datesAt(wednesday, second());
    expect([dates.blue, dates.bolsa]).toEqual([new Date(wednesday), new Date(wednesday)]);
  });

  it("keeps the date of the blue dollar if nobody knows when the market closed", () => {
    expect(datesAt(NOW, second().slice(2)).blue).toEqual(new Date(NOW));
  });

  it("adds the dollars that only one source has", () => {
    const only = new Map([["tarjeta", { buy: 2086.5, sell: 2151.5, updatedAt: new Date(NOW) }]]);
    const quotes = checkDollars(only, parseChecks([mep], SUNDAY));
    expect([...quotes.keys()].sort()).toEqual(["bolsa", "tarjeta"]);
  });

  it("leaves out a wrong price that nobody can replace", () => {
    const quotes: QuoteMap = new Map([
      ["bolsa", { buy: 1597, sell: 1928.8, updatedAt: new Date(NOW) }],
      ["blue", { buy: 1685, sell: 1705, updatedAt: new Date(NOW) }],
    ]);
    expect([...checkDollars(quotes, new Map()).keys()]).toEqual(["blue"]);
    expect(checkDollars(quotes, parseChecks([mep], SUNDAY)).get("bolsa")?.sell).toBe(1664.79);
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
  it("returns the most recent update, without the day of the ECB", () => {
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

  /** The second source fails, and the other three do not need it. */
  const others = { [CHECK_URL]: serverError };

  it("asks Frankfurter for the ECB currencies per dollar", () => {
    expect(ECB_URL).toBe("https://api.frankfurter.dev/v1/latest?base=USD&symbols=GBP,PLN");
  });

  it("returns the three sources", async () => {
    const result = await fetchRates(
      fakeFetch({ ...others, [DOLLARS_URL]: json(dollars), [CURRENCIES_URL]: json(currencies), [ECB_URL]: json(ecb) }),
    );
    expect(result.dollars?.get("oficial")?.sell).toBe(1645);
    expect(result.currencies?.get("EUR")?.buy).toBe(1743.54);
    expect(result.ecb?.perDollar.get("PLN")).toBe(4.1191);
    expect(result.errors).toEqual([]);
  });

  it("keeps the other sources when one request fails", async () => {
    const result = await fetchRates(
      fakeFetch({ ...others, [DOLLARS_URL]: json(dollars), [CURRENCIES_URL]: serverError, [ECB_URL]: serverError }),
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
        ...others,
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
  beforeEach(() => {
    vi.useFakeTimers({ now: SUNDAY });
  });
  afterEach(() => {
    vi.useRealTimers();
  });
  const MINUTE = 60_000;

  /** The MEP dollar in each source. One without an answer is down, and the second one can take some time. */
  const sources =
    (answers: { first?: unknown; second?: unknown; delay?: number }): typeof fetch =>
    async (url) => {
      const isSecond = String(url) === CHECK_URL;
      if (isSecond && answers.delay) await new Promise((resolve) => setTimeout(resolve, answers.delay));
      const answer = isSecond ? answers.second : String(url) === DOLLARS_URL ? answers.first : null;
      return answer ? Response.json(answer) : new Response(null, { status: 500 });
    };
  const memoryWith = (kept: unknown = null): Memory => ({
    read: () => kept,
    write: (answer) => {
      kept = answer;
    },
  });
  const first = (compra: number, venta: number) => [
    { casa: "bolsa", compra, venta, fechaActualizacion: "2026-12-27T18:05:00.000Z" },
  ];
  const wrong = first(1597, 1928.8);
  const right = { buy: 1664.79, sell: 1664.79, updatedAt: new Date(mep.updatedAt) };

  it("checks the prices with the second source", async () => {
    const quotes = await fetchDollars(sources({ first: wrong, second: [mep] }));
    expect(quotes.get("bolsa")).toEqual(right);
  });

  it("works with only one of them", async () => {
    expect((await fetchDollars(sources({ first: first(1660, 1665) }))).get("bolsa")?.sell).toBe(1665);
    expect((await fetchDollars(sources({ second: [mep] }))).get("bolsa")?.sell).toBe(1664.79);
  });

  it("checks the prices with the last answer of the second source for an hour", async () => {
    const memory = memoryWith();
    await fetchDollars(sources({ first: wrong, second: [mep] }), memory);
    // The prices of that answer were confirmed half a minute before.
    vi.setSystemTime(SUNDAY + 59 * MINUTE);
    expect((await fetchDollars(sources({ first: wrong }), memory)).get("bolsa")).toEqual(right);
    vi.setSystemTime(SUNDAY + 60 * MINUTE);
    expect((await fetchDollars(sources({ first: wrong }), memory)).has("bolsa")).toBe(false);
  });

  it("does not wait for a late answer, and keeps it for the next time", async () => {
    const memory = memoryWith();
    const quotes = fetchDollars(sources({ first: wrong, second: [mep], delay: 5000 }), memory);
    await vi.advanceTimersByTimeAsync(3000);
    expect((await quotes).has("bolsa")).toBe(false);
    await vi.advanceTimersByTimeAsync(2000);
    expect((await fetchDollars(sources({ first: wrong }), memory)).get("bolsa")).toEqual(right);
  });

  it("ignores an answer that it does not understand", async () => {
    const memory = memoryWith([mep]);
    const quotes = await fetchDollars(sources({ first: wrong, second: { error: "rate limited" } }), memory);
    expect(quotes.get("bolsa")).toEqual(right);
    expect((await fetchDollars(sources({ first: wrong }), memoryWith("[")))?.has("bolsa")).toBe(false);
  });

  it("fails if there are no prices of now", async () => {
    const failure = "dolarapi.com responded 500";
    await expect(fetchDollars(sources({}))).rejects.toThrow(failure);
    await expect(fetchDollars(sources({}), memoryWith([mep]))).rejects.toThrow(failure);
    vi.setSystemTime(SUNDAY + 60 * MINUTE);
    await expect(fetchDollars(sources({ second: [mep] }))).rejects.toThrow(failure);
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
