import { monthOf, monthStart, type Month } from "../lib/chart";
import { describeGrowth, describeIncome, formatLongMonthYear, formatPesos } from "../lib/format";
import { fetchPriceIndex } from "../lib/history";
import { DEFAULT_PAST, FIRST_YEAR, readPast, writePast } from "../lib/link";
import { growthByYear, lastMonth, usesDoubtfulData, type PriceIndex } from "../lib/price-index";
import { amountField } from "./amount-field";
import type { Calculator, CalculatorOptions } from "./calculator";
import { get } from "./dom";
import { setupResult } from "./result";

const monthName = (month: Month) => formatLongMonthYear(monthStart(month));

/** Wires the calculator that takes pesos of another time to pesos of the last month. */
export function setupInflationCalculator({ save, link }: CalculatorOptions): Calculator {
  const amount = amountField("past-amount");
  const month = get<HTMLSelectElement>("past-month");
  const year = get<HTMLSelectElement>("past-year");
  const income = amountField("past-income");
  const comparison = get("past-comparison");
  const doubt = get("past-doubt");
  const error = get("past-error");
  const years = get("past-years");
  const show = setupResult("past-result", link);
  let index: PriceIndex | null = null;
  let loading = false;

  const choose = (chosen: Month) => {
    month.value = String(chosen % 12);
    year.value = String(Math.floor(chosen / 12));
  };

  const showYears = (rows: { month: Month; value: string }[]) => {
    years.hidden = rows.length === 0;
    years.querySelector("tbody")?.replaceChildren(
      ...rows.map(({ month, value }) => {
        const row = document.createElement("tr");
        const date = document.createElement("th");
        date.scope = "row";
        date.className = "text-left font-normal first-letter:uppercase";
        date.textContent = monthName(month);
        row.append(date);
        row.insertCell().textContent = value;
        return row;
      }),
    );
  };

  const load = async (retry: boolean) => {
    loading = true;
    error.hidden = true;
    try {
      index = await fetchPriceIndex({ retry });
    } catch (reason) {
      console.error("No se pudo obtener la inflación de cada mes:", reason);
      error.hidden = false;
    }
    loading = false;
    render();
  };

  const render = () => {
    const from = Number(year.value) * 12 + Number(month.value);
    const { value, invalid } = amount.read();
    const { value: earned } = income.read();
    save(writePast({ amount: value, month: from, income: earned }));
    comparison.textContent = "";
    doubt.hidden = true;
    showYears([]);

    if (!index) {
      // It asks for the data when it is first open. After a failure, the button does.
      if (!loading && error.hidden) load(false);
      return show(loading ? "Cargando la inflación..." : "");
    }
    if (value === null) return show("", invalid ? "" : "Ingresá un monto para calcular.");

    const last = lastMonth(index);
    const steps = growthByYear(index, from);
    const total = steps.at(-1)?.growth;
    if (total === undefined) {
      const reason =
        from > last
          ? `La inflación de ${monthName(from)} todavía no se publicó. La última es la de ${monthName(last)}.`
          : `Faltan datos de la inflación desde ${monthName(from)}.`;
      return show("Sin resultado", reason);
    }

    // Next to thousands of pesos the cents would mean nothing.
    const format = (growth: number) => formatPesos(value * growth, value * total < 1000 ? 2 : 0);
    const detail =
      from === last
        ? "Es el último mes con inflación publicada, así que todavía no cambia."
        : `En pesos de ${monthName(last)}, el último mes con inflación publicada. Desde ${monthName(from)} los precios ${describeGrowth(total)}.`;
    show(format(total), detail);
    // There is nothing to compare with an old income of zero.
    if (earned !== null && value > 0) {
      comparison.textContent = describeIncome(earned, value * total, monthName(from));
    }
    doubt.hidden = !usesDoubtfulData(from);
    showYears(steps.map(({ month, growth }) => ({ month, value: format(growth) })));
  };

  const current = Math.floor(monthOf(Date.now()) / 12);
  for (let option = current; option >= FIRST_YEAR; option--) year.add(new Option(String(option)));
  choose(DEFAULT_PAST.month);

  for (const { input } of [amount, income]) input.addEventListener("input", render);
  for (const select of [month, year]) select.addEventListener("change", render);
  error.querySelector("button")?.addEventListener("click", () => {
    load(true);
    render();
  });

  return {
    apply(state) {
      const past = readPast(state);
      amount.write(past.amount);
      choose(past.month);
      income.write(past.income);
    },
    render,
  };
}
