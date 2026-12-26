import { fetchExpectedInflation } from "../lib/central-bank";
import { monthOf, monthStart, type Point } from "../lib/chart";
import { countShort, joinForecasts, type Forecast } from "../lib/forecast";
import { describeDifference, formatLongMonthYear, formatMonthYear, formatPercent } from "../lib/format";
import { fetchTwelveMonthInflation } from "../lib/history";
import { setupChartCard, type Table } from "./chart-card";
import { drawLines } from "./line-chart";

const inRange = (forecasts: Forecast[], range: string) =>
  range === "all" ? forecasts : forecasts.slice(-Number(range));

const monthName = (month: number) => formatLongMonthYear(monthStart(month));

const percent = (value: number | undefined) => (value === undefined ? "-" : formatPercent(value));

/** The line chart with the inflation that the market expected, and the real one. */
export function setupExpectedInflationChart() {
  const id = "expected-inflation-chart";
  const card = document.getElementById(id);
  if (!card) return;
  const find = (selector: string) => card.querySelector<HTMLElement>(selector) as HTMLElement;
  const period = find("[data-period]");
  const [expectedText, surveyText] = card.querySelectorAll<HTMLElement>("[data-expected] dd");
  const [actualText, differenceText] = card.querySelectorAll<HTMLElement>("[data-actual] dd");
  const record = find("[data-record]");

  const show = ({ month, expected, actual }: Forecast) => {
    period.textContent = `Inflación de los 12 meses hasta ${monthName(month)}`;
    expectedText.textContent = expected === undefined ? "Sin datos" : formatPercent(expected);
    surveyText.textContent = `Encuesta de ${formatMonthYear(monthStart(month - 12))}`;
    actualText.textContent = actual === undefined ? "Pendiente" : formatPercent(actual);
    if (actual === undefined) {
      // The INDEC publishes it in the middle of the next month.
      differenceText.textContent = `Sale en ${formatMonthYear(monthStart(month + 1))}`;
    } else {
      differenceText.textContent = expected === undefined ? "" : describeDifference(expected, actual);
    }
  };

  const showRecord = (forecasts: Forecast[]) => {
    const { compared, short } = countShort(forecasts);
    record.hidden = compared === 0;
    record.textContent = `De los ${compared} pronósticos que ya se pueden comparar, ${short} se quedaron cortos: la inflación fue más alta.`;
  };

  setupChartCard<Forecast[]>({
    id,
    async load(options) {
      const forecasts = joinForecasts(
        ...(await Promise.all([fetchExpectedInflation(options), fetchTwelveMonthInflation(options)])),
      );
      showRecord(forecasts);
      return forecasts;
    },
    draw(data, view) {
      const forecasts = inRange(data, view.range);
      const [first, last] = [forecasts[0].month, forecasts[forecasts.length - 1].month];
      const pointsOf = (key: "expected" | "actual") =>
        forecasts.flatMap(({ month, [key]: value }): Point[] =>
          value === undefined ? [] : [{ time: monthStart(month), value }],
        );
      const lastKnown = forecasts.findLast(({ actual }) => actual !== undefined);
      return drawLines(view, {
        lines: [
          { color: "var(--accent)", points: pointsOf("actual") },
          { color: "var(--expected)", points: pointsOf("expected"), dashed: true },
        ],
        start: monthStart(first),
        end: monthStart(last),
        monthly: true,
        future: monthStart((lastKnown?.month ?? first - 1) + 1),
        format: (value) => formatPercent(value, 0),
        show: (time) => show(forecasts[monthOf(time) - first]),
        describe(time) {
          const { month, expected, actual } = forecasts[monthOf(time) - first];
          const real = actual === undefined ? "todavía no se sabe cuánto fue" : `fue ${formatPercent(actual)}`;
          return `12 meses hasta ${monthName(month)}: esperaban ${percent(expected)}, ${real}`;
        },
      }).cursor;
    },
    table: (data, range): Table => ({
      head: ["12 meses hasta", "Esperada", "La que fue"],
      rows: inRange(data, range)
        .map(({ month, expected, actual }) => [monthName(month), percent(expected), percent(actual)])
        .toReversed(),
    }),
    onError() {
      period.textContent = "Sin datos";
      for (const text of [expectedText, actualText]) text.textContent = "Sin datos";
      for (const text of [surveyText, differenceText]) text.textContent = "";
      record.hidden = true;
    },
  });
}
