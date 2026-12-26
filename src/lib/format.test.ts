import { describe, expect, it } from "vitest";
import {
  currencySymbol,
  describeBalance,
  describeChange,
  describeDifference,
  describeEcbRates,
  describeGrowth,
  describeIncome,
  describeRatio,
  formatAmount,
  formatDateTime,
  formatDay,
  formatDayMonth,
  formatLongDay,
  formatLongMonth,
  formatLongMonthYear,
  formatMillions,
  formatMonth,
  formatMonthYear,
  formatNumber,
  formatNumericDay,
  formatPercent,
  formatPerDollar,
  formatPesos,
  formatShortPesos,
  parseAmount,
} from "./format";

// Intl separates the symbol with a no-break space. Most checks compare
// with a normal space, so they read like what the page shows.
const plain = (text: string) => text.replace(/\s/g, " ");

describe("formatMillions", () => {
  it("has no decimals", () => {
    expect(plain(formatMillions(52115))).toBe("US$ 52.115 millones");
    expect(plain(formatMillions(9478.6))).toBe("US$ 9.479 millones");
  });
});

describe("describeDifference", () => {
  it.each([
    [21, 31.9, "10,9 puntos más"],
    [213, 117.8, "95,2 puntos menos"],
    [51.2, 50.2, "1 punto menos"],
    [52.1, 52.1, "Igual a la esperada"],
  ])("from %d to %d", (expected, actual, text) => {
    expect(describeDifference(expected, actual)).toBe(text);
  });
});

describe("describeBalance", () => {
  it.each([
    [1.8, "Superávit de 1,8%"],
    [-3.77, "Déficit de 3,8%"],
    [0, "Equilibrio"],
    // 0,0% has no sign.
    [-0.03, "Equilibrio"],
    [0.04, "Equilibrio"],
  ])("%d", (value, text) => {
    expect(describeBalance(value)).toBe(text);
  });
});

describe("describeChange", () => {
  it.each([
    [4.48, "Creció 4,5%"],
    [-10.9, "Cayó 10,9%"],
    [-0.04, "Quedó igual"],
  ])("%d", (value, text) => {
    expect(describeChange(value)).toBe(text);
  });
});

describe("formatPesos", () => {
  it("uses the Argentine separators", () => {
    expect(plain(formatPesos(1645))).toBe("$ 1.645,00");
    expect(plain(formatPesos(1_234_567.891))).toBe("$ 1.234.567,89");
  });

  it("can show more decimals", () => {
    expect(plain(formatPesos(1.5695, 4))).toBe("$ 1,5695");
  });

  it("keeps the symbol and the number on the same line", () => {
    expect(formatPesos(1)).toBe("$ 1,00");
  });
});

describe("formatAmount", () => {
  it("shows each currency with its symbol or code", () => {
    expect(plain(formatAmount(1234.5, "USD"))).toBe("US$ 1.234,50");
    expect(plain(formatAmount(0.94, "EUR"))).toBe("€ 0,94");
    expect(plain(formatAmount(5.79, "BRL"))).toBe("R$ 5,79");
    expect(plain(formatAmount(41.44, "UYU"))).toBe("UYU 41,44");
    expect(plain(formatAmount(637.4, "CLP"))).toBe("CLP 637");
    expect(plain(formatAmount(78.28, "GBP"))).toBe("£ 78,28");
    expect(plain(formatAmount(411.91, "PLN"))).toBe("zł 411,91");
  });

  it("shows three significant digits below the smallest unit", () => {
    expect(plain(formatAmount(0.000608, "USD"))).toBe("US$ 0,000608");
    expect(plain(formatAmount(0.637, "CLP"))).toBe("CLP 0,637");
    expect(plain(formatAmount(0, "USD"))).toBe("US$ 0,00");
  });
});

describe("formatNumber", () => {
  it("keeps every decimal", () => {
    expect(formatNumber(1500.5)).toBe("1.500,5");
    expect(formatNumber(0.000001)).toBe("0,000001");
  });

  it.each([0, 1.125, 1500, 1500.5, 1_234_567.891, 1e21])("writes %d in a way that parseAmount reads", (value) => {
    expect(parseAmount(formatNumber(value))).toBe(value);
  });
});

describe("currencySymbol", () => {
  it("returns the symbol that formatAmount uses", () => {
    const codes = ["ARS", "USD", "EUR", "BRL", "UYU", "CLP", "GBP", "PLN"] as const;
    expect(codes.map(currencySymbol)).toEqual(["$", "US$", "€", "R$", "UYU", "CLP", "£", "zł"]);
  });
});

describe("formatDateTime", () => {
  it("shows the time in Argentina", () => {
    expect(plain(formatDateTime(new Date("2026-12-04T21:00:00Z")))).toBe("vie, 4 dic, 18:00");
  });
});

describe("formatDay", () => {
  it("shows the same day in any time zone", () => {
    expect(formatDay("2026-12-04")).toBe("4 de diciembre");
    expect(formatDay("2027-01-01")).toBe("1 de enero");
  });
});

describe("the dates of the charts", () => {
  const time = Date.UTC(2026, 11, 23);

  it("write the same day in every length", () => {
    expect(formatLongDay(time)).toBe("23 de diciembre de 2026");
    expect(formatNumericDay(time)).toBe("23/12/2026");
    expect(formatDayMonth(time)).toBe("23 dic");
    expect(formatMonthYear(time)).toBe("dic 2026");
    expect(formatLongMonthYear(time)).toBe("diciembre de 2026");
    expect(formatMonth(time)).toBe("dic");
    expect(formatLongMonth(time)).toBe("diciembre");
  });
});

describe("formatPercent", () => {
  it("uses the Argentine separators", () => {
    expect(plain(formatPercent(211.4))).toBe("211,4%");
    expect(plain(formatPercent(4923.6))).toBe("4.923,6%");
    expect(plain(formatPercent(-1.8))).toBe("-1,8%");
  });

  it("can leave the decimals out", () => {
    expect(plain(formatPercent(2000, 0))).toBe("2.000%");
  });
});

describe("describeGrowth", () => {
  it.each([
    [1.319, "subieron 31,9%"],
    [1, "subieron 0,0%"],
    [0.997, "bajaron 0,3%"],
    [1.99, "subieron 99,0%"],
    [2, "se multiplicaron por 2"],
    [44.609, "se multiplicaron por 44,6"],
    [201.71, "se multiplicaron por 202"],
    [4912.4, "se multiplicaron por 4.912"],
  ])("says what prices did when they multiplied by %d", (growth, text) => {
    expect(plain(describeGrowth(growth))).toBe(text);
  });
});

describe("describeIncome", () => {
  const compare = (income: number, needed: number) => plain(describeIncome(income, needed, "enero de 2020"));

  it("says how much more it buys", () => {
    expect(compare(2_000_000, 1_835_620)).toBe("Le ganaste a la inflación: comprás 9,0% más que en enero de 2020.");
    expect(compare(5_000_000, 2_000_000)).toBe(
      "Le ganaste a la inflación: comprás 2,5 veces lo que comprabas en enero de 2020.",
    );
    expect(compare(2_000_000, 1_000_000)).toContain("comprás 2 veces lo que comprabas");
  });

  it("says how much is missing to buy the same", () => {
    expect(compare(1_600_000, 1_835_620)).toBe(
      "Perdiste contra la inflación: comprás 12,8% menos que en enero de 2020. Para empatar te faltan $ 235.620.",
    );
    expect(compare(700, 800)).toContain("Para empatar te faltan $ 100,00.");
  });

  it("calls a tie what rounds to zero", () => {
    const tie = "Empataste con la inflación: comprás lo mismo que en enero de 2020.";
    expect(compare(1_835_620, 1_835_620)).toBe(tie);
    expect(compare(1_835_000, 1_835_620)).toBe(tie);
    expect(compare(1_834_000, 1_835_620)).toContain("comprás 0,1% menos");
  });
});

describe("describeRatio", () => {
  it.each([
    [0.515, "48,5% menos"],
    [1.04, "4,0% más"],
    [2.5, "150,0% más"],
    [1.0004, "lo mismo"],
    [0.9996, "lo mismo"],
  ])("compares two amounts whose ratio is %d", (ratio, text) => {
    expect(plain(describeRatio(ratio))).toBe(text);
  });
});

describe("formatShortPesos", () => {
  it.each([
    [0, "$ 0"],
    [0.5, "$ 0,5"],
    [800, "$ 800"],
    [1500, "$ 1,5 mil"],
    [200_000, "$ 200 mil"],
    [2_500_000, "$ 2,5 M"],
    [40_000_000, "$ 40 M"],
    [60_000_000_000, "$ 60 mil M"],
    [2_000_000_000_000, "$ 2 B"],
  ])("writes %d in few letters", (value, text) => {
    expect(plain(formatShortPesos(value))).toBe(text);
  });
});

describe("formatPerDollar", () => {
  it("shows what one dollar buys, with four decimals", () => {
    expect(plain(formatPerDollar([["PLN", 4.1191]]))).toBe("US$ 1 = zł 4,1191");
  });

  it("can show several currencies", () => {
    const rates = [["GBP", 0.78278], ["PLN", 4.1368]] as const;
    expect(plain(formatPerDollar(rates))).toBe("US$ 1 = £ 0,7828 = zł 4,1368");
  });

  it("never breaks in two lines", () => {
    expect(formatPerDollar([["GBP", 0.5]])).toBe("US$\u00a01\u00a0=\u00a0£\u00a00,5000");
  });
});

describe("describeEcbRates", () => {
  it("names the ECB, the day and the rate", () => {
    expect(plain(describeEcbRates([["PLN", 4.1191]], "2026-12-04"))).toBe(
      "el cambio del Banco Central Europeo del 4 de diciembre (US$ 1 = zł 4,1191)",
    );
  });

  it("leaves out the day when it is unknown", () => {
    expect(plain(describeEcbRates([["PLN", 4.1191]], null))).toBe(
      "el cambio del Banco Central Europeo (US$ 1 = zł 4,1191)",
    );
  });
});

describe("parseAmount", () => {
  it.each([
    ["1.500,50", 1500.5],
    ["1500,50", 1500.5],
    ["1500.50", 1500.5],
    ["1,234.56", 1234.56],
    ["1.500", 1500],
    ["1.234.567", 1_234_567],
    ["0.125", 0.125],
    ["1,5", 1.5],
    ["5,", 5],
    [",5", 0.5],
    [" 2 500 ", 2500],
    ["0", 0],
  ])("reads %j as %s", (text, expected) => {
    expect(parseAmount(text)).toBe(expected);
  });

  it.each(["", "-5", "abc", "1e3", "1.2.3", "1,2,3", "1.23,4.5"])("rejects %j", (text) => {
    expect(parseAmount(text)).toBeNull();
  });
});
