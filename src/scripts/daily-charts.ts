import { monthsBefore, pointsBetween, tableDays, valueAt, type Point } from "../lib/chart";
import { fetchReserves } from "../lib/central-bank";
import { formatLongDay, formatMillions, formatNumber, formatNumericDay } from "../lib/format";
import { fetchCountryRisk } from "../lib/history";
import { setupChartCard, type Cursor, type Table, type View } from "./chart-card";
import { drawLines } from "./line-chart";

interface Options {
  id: string;
  load: (options: { retry: boolean }) => Promise<Point[]>;
  /** A value with its unit: "791 puntos". */
  format: (value: number) => string;
  /** The unit, for the head of the table, where the values go without it. */
  unit: string;
  /** What the value of a day means. */
  example: (value: number, points: Point[], time: number) => string;
}

/** First and last day of the chart. */
function daysOf(points: Point[], range: string): [number, number] {
  const end = points[points.length - 1].time;
  return [range === "all" ? points[0].time : monthsBefore(end, Number(range)), end];
}

/** A line chart with one value for each day. */
function setupDailyChart({ id, load, format, unit, example }: Options) {
  const card = document.getElementById(id);
  const valueText = card?.querySelector<HTMLElement>("[data-value]");
  const dateText = card?.querySelector<HTMLElement>("[data-date]");
  const exampleText = card?.querySelector<HTMLElement>("[data-example]");
  if (!valueText || !dateText || !exampleText) return;

  const draw = (points: Point[], view: View): Cursor => {
    const [start, end] = daysOf(points, view.range);
    const describe = (time: number) => {
      const value = valueAt(points, time);
      return value === undefined ? "Sin datos" : format(value);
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
        exampleText.textContent = value === undefined ? "" : example(value, points, time);
      },
      describe: (time) => `${formatLongDay(time)}: ${describe(time)}`,
    }).cursor;
  };

  const table = (points: Point[], range: string): Table => ({
    head: ["Fecha", unit],
    rows: tableDays(...daysOf(points, range)).map((time) => {
      const value = valueAt(points, time);
      return [formatNumericDay(time), value === undefined ? "-" : formatNumber(value)];
    }),
  });

  setupChartCard<Point[]>({
    id,
    load,
    draw,
    table,
    onError() {
      valueText.textContent = "Sin datos";
      dateText.textContent = "";
      exampleText.textContent = "";
    },
  });
}

/** The charts with the reserves of the Central Bank and the country risk. */
export function setupDailyCharts() {
  setupDailyChart({
    id: "reserves-chart",
    load: fetchReserves,
    format: formatMillions,
    unit: "Millones de US$",
    example(value, points, time) {
      const before = valueAt(points, monthsBefore(time, 12));
      if (before === undefined) return "";
      if (before === value) return "Lo mismo que un año antes.";
      return `${formatMillions(Math.abs(value - before))} ${value > before ? "más" : "menos"} que un año antes.`;
    },
  });

  setupDailyChart({
    id: "risk-chart",
    load: fetchCountryRisk,
    format: (value) => `${formatNumber(value)} puntos`,
    unit: "Puntos",
    example: (value) => `Son ${formatNumber(value / 100)} puntos porcentuales más por año que Estados Unidos.`,
  });
}
