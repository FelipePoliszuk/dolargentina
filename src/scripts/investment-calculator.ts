import { INVESTMENTS, type InvestmentId } from "../data/investments";
import { monthStart, pointsBetween, tableDays, valueAt, type Month } from "../lib/chart";
import {
  describeRatio,
  formatLongDay,
  formatLongMonthYear,
  formatMonthYear,
  formatNumericDay,
  formatPercent,
  formatPesos,
  formatShortPesos,
} from "../lib/format";
import { fetchDepositRates, fetchDollarHistory, fetchPriceIndex } from "../lib/history";
import { compareInvestments, type Comparison, type InvestmentData } from "../lib/invest";
import { DEFAULT_INVESTED, FIRST_INVESTED_YEAR, readInvested, writeInvested } from "../lib/link";
import { lastMonth, usesDoubtfulData } from "../lib/price-index";
import { amountField } from "./amount-field";
import type { Calculator, CalculatorOptions } from "./calculator";
import { setupChartCard, type Cursor, type Table, type View } from "./chart-card";
import { get } from "./dom";
import { drawLines, type Line } from "./line-chart";
import { monthField } from "./month-field";
import { setupResult } from "./result";

const monthName = (month: Month) => formatLongMonthYear(monthStart(month));

/** An amount at the end of the comparison, or undefined if the investment did not exist. */
const finalValue = ({ values }: Comparison, id: InvestmentId) => values[id].at(-1)?.value;

/** Next to thousands of pesos the cents would mean nothing. */
const formatValue = (value: number, comparison: Comparison) =>
  formatPesos(value, (finalValue(comparison, "inflacion") ?? 0) < 1000 ? 2 : 0);

/** Wires the calculator that compares investments, with its chart. */
export function setupInvestmentCalculator({ save, link }: CalculatorOptions): Calculator {
  const amount = amountField("invested-amount");
  const date = monthField("invested", FIRST_INVESTED_YEAR, DEFAULT_INVESTED.month);
  const rounding = get("invested-rounding");
  const doubt = get("invested-doubt");
  const estimate = get("invested-estimate");
  const day = get("invested-day");
  const cards = [...document.querySelectorAll<HTMLElement>("[data-investment]")];
  const show = setupResult("invested-result", link);
  let comparison: Comparison | null = null;

  /** Shows in the cards what each investment was worth on a day. */
  const showDay = (time: number, { dollars }: InvestmentData) => {
    if (!comparison) return;
    day.textContent = formatLongDay(time);
    const needed = valueAt(comparison.values.inflacion, time);
    for (const card of cards) {
      const id = card.dataset.investment as InvestmentId;
      const value = valueAt(comparison.values[id], time);
      const first = dollars.get(id)?.[0].time;
      const since = first !== undefined && first > comparison.start ? `Desde ${formatMonthYear(first)}` : "Sin datos";
      if (value === undefined || needed === undefined) write(card, since, "");
      else write(card, formatValue(value, comparison), `compra ${describeRatio(value / needed)}`);
    }
  };

  const write = (card: HTMLElement, value: string, detail: string) => {
    const [valueText, detailText] = card.querySelectorAll("dd");
    valueText.textContent = value;
    detailText.textContent = detail;
  };

  /** Shows a message instead of a comparison. */
  const clear = (message: string, detail = "") => {
    comparison = null;
    show(message, detail);
    day.textContent = "";
    for (const card of cards) write(card, "Sin datos", "");
    rounding.hidden = doubt.hidden = estimate.hidden = true;
    return null;
  };

  /** Says which one was the best, and whether it beat inflation. */
  const showBest = (comparison: Comparison, month: Month) => {
    const needed = finalValue(comparison, "inflacion") ?? 0;
    const [best] = INVESTMENTS.filter(({ id }) => id !== "inflacion")
      .map(({ id, name }) => ({ name, value: finalValue(comparison, id) ?? 0 }))
      .sort((a, b) => b.value - a.value);
    const [value, price] = [best.value, needed].map((pesos) => formatValue(pesos, comparison));
    show(
      best.name,
      best.value < needed
        ? `Hoy tendrías ${value}, pero perdías contra la inflación: para comprar lo mismo que en ${monthName(month)} hacen falta ${price}.`
        : `Hoy tendrías ${value} y le ganabas a la inflación: para comprar lo mismo que en ${monthName(month)} alcanza con ${price}.`,
    );
  };

  /** Says how exact the comparison is. */
  const showLimits = ({ start }: Comparison, { dollars, index }: InvestmentData, month: Month) => {
    const blue = valueAt(dollars.get("blue") ?? [], start) ?? 0;
    // At 25 pesos, half a peso is 2%.
    rounding.hidden = blue >= 25 || !Number.isInteger(blue);
    rounding.textContent = `En esa fecha el dólar blue figura redondeado a ${formatPesos(blue, 0)}, así que el resultado puede variar hasta un ${formatPercent(50 / blue, 0)}.`;
    doubt.hidden = !usesDoubtfulData(month);

    const pace = index.levels[index.levels.length - 1] / index.levels[index.levels.length - 2] - 1;
    estimate.hidden = false;
    estimate.textContent = `La inflación se publicó hasta ${monthName(lastMonth(index))}. Los días que siguen se estiman con la de ese mes, ${formatPercent(pace * 100)}.`;
  };

  const draw = (data: InvestmentData, view: View): Cursor | null => {
    const { value, invalid } = amount.read();
    const month = date.read();
    const published = lastMonth(data.index);
    if (!value) return clear("", invalid ? "" : "Ingresá un monto mayor que cero para comparar.");
    if (month > published) {
      return clear(
        "Sin resultado",
        `La inflación de ${monthName(month)} todavía no se publicó. La última es la de ${monthName(published)}.`,
      );
    }

    const current = compareInvestments(data, value, month);
    comparison = current;
    showBest(current, month);
    showLimits(current, data, month);
    const { start, end, estimated, values } = current;
    return drawLines(view, {
      lines: INVESTMENTS.flatMap(({ id, color }): Line[] => {
        if (id !== "inflacion") return [{ color, points: values[id] }];
        return [
          { color, points: pointsBetween(values[id], start, estimated) },
          { color, points: pointsBetween(values[id], estimated, end), dashed: true },
        ];
      }).filter(({ points }) => points.length > 0),
      start,
      end,
      format: formatShortPesos,
      show: (time) => showDay(time, data),
      describe(time) {
        const amounts = INVESTMENTS.flatMap(({ id, name }) => {
          const value = valueAt(values[id], time);
          return value === undefined ? [] : `${name} ${formatValue(value, current)}`;
        });
        return `${formatLongDay(time)}: ${amounts.join(", ")}`;
      },
    }).cursor;
  };

  const table = (): Table => {
    if (!comparison) return { head: [], rows: [] };
    const { start, end, values } = comparison;
    const current = comparison;
    return {
      head: ["Fecha", ...INVESTMENTS.map(({ name }) => name)],
      rows: tableDays(start, end).map((time) => [
        formatNumericDay(time),
        ...INVESTMENTS.map(({ id }) => {
          const value = valueAt(values[id], time);
          return value === undefined ? "-" : formatValue(value, current);
        }),
      ]),
    };
  };

  const chart = setupChartCard<InvestmentData>({
    id: "invested-chart",
    async load(options) {
      clear("Cargando los datos...");
      const [dollars, rates, index] = await Promise.all([
        fetchDollarHistory(options),
        fetchDepositRates(options),
        fetchPriceIndex(options),
      ]);
      return { dollars, rates, index };
    },
    draw,
    table,
    onError: () => clear("Sin resultado", "No se pudieron cargar los datos."),
  });

  const render = () => {
    save(writeInvested({ amount: amount.read().value, month: date.read() }));
    chart.render();
  };
  amount.input.addEventListener("input", render);
  for (const select of date.inputs) select.addEventListener("change", render);

  return {
    apply(state) {
      const invested = readInvested(state);
      amount.write(invested.amount);
      date.write(invested.month);
    },
    render,
  };
}
