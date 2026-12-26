import { monthsBefore, pointsBetween, tableDays, valueAt, type Point } from "../lib/chart";
import { formatLongDay, formatNumber, formatNumericDay } from "../lib/format";
import { fetchCountryRisk } from "../lib/history";
import { setupChartCard, type Cursor, type Table, type View } from "./chart-card";
import { drawLines } from "./line-chart";

/** First and last day of the chart. */
function daysOf(points: Point[], range: string): [number, number] {
  const end = points[points.length - 1].time;
  return [range === "all" ? points[0].time : monthsBefore(end, Number(range)), end];
}

/** The line chart with the country risk. */
export function setupRiskChart() {
  const card = document.getElementById("risk-chart");
  const valueText = card?.querySelector<HTMLElement>("[data-value]");
  const dateText = card?.querySelector<HTMLElement>("[data-date]");
  const example = card?.querySelector<HTMLElement>("[data-example]");
  if (!valueText || !dateText || !example) return;

  const draw = (points: Point[], view: View): Cursor => {
    const [start, end] = daysOf(points, view.range);
    const describe = (time: number) => {
      const value = valueAt(points, time);
      return value === undefined ? "Sin datos" : `${formatNumber(value)} puntos`;
    };
    return drawLines(view, {
      lines: [{ color: "var(--accent)", points: pointsBetween(points, start, end) }],
      start,
      end,
      format: formatNumber,
      show(time) {
        const value = valueAt(points, time);
        valueText.textContent = describe(time);
        dateText.textContent = `el ${formatLongDay(time)}`;
        example.textContent =
          value === undefined
            ? ""
            : `Son ${formatNumber(value / 100)} puntos porcentuales más por año que Estados Unidos.`;
      },
      describe: (time) => `${formatLongDay(time)}: ${describe(time)}`,
    }).cursor;
  };

  const table = (points: Point[], range: string): Table => ({
    head: ["Fecha", "Puntos"],
    rows: tableDays(...daysOf(points, range)).map((time) => {
      const value = valueAt(points, time);
      return [formatNumericDay(time), value === undefined ? "-" : formatNumber(value)];
    }),
  });

  setupChartCard<Point[]>({
    id: "risk-chart",
    load: fetchCountryRisk,
    draw,
    table,
    onError() {
      valueText.textContent = "Sin datos";
      dateText.textContent = "";
      example.textContent = "";
    },
  });
}
