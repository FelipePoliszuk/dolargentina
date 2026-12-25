import { barPath, inflationAxis, yearTicks } from "../lib/chart";
import { formatLongMonth, formatPercent, formatPesos } from "../lib/format";
import { fetchInflation, type YearInflation } from "../lib/history";
import { setupChartCard, type Cursor, type Table, type View } from "./chart-card";
import { bottomLabels, svg, valueGrid } from "./svg";

const MARGIN = { top: 24, right: 12, bottom: 28, left: 56 };
const MAX_BAR = 32;

const isWholeYear = ({ month }: YearInflation) => month === 12;
const lastMonth = ({ year, month }: YearInflation) => formatLongMonth(Date.UTC(year, month - 1));

/** "en 2025", or "en los 12 meses hasta noviembre de 2026" for the current year. */
const periodText = (item: YearInflation) =>
  isWholeYear(item) ? `en ${item.year}` : `en los 12 meses hasta ${lastMonth(item)} de ${item.year}`;

const inRange = (years: YearInflation[], range: string) =>
  range === "all" ? years : years.slice(-Number(range));

/** The bar chart with the inflation of each year. */
export function setupInflationChart() {
  const card = document.getElementById("inflation-chart");
  const valueText = card?.querySelector<HTMLElement>("[data-value]");
  const period = card?.querySelector<HTMLElement>("[data-period]");
  const example = card?.querySelector<HTMLElement>("[data-example]");
  if (!valueText || !period || !example) return;

  const draw = (years: YearInflation[], { canvas, width, height, range, log }: View): Cursor => {
    const shown = inRange(years, range);
    const values = shown.map(({ value }) => value);
    const highest = shown[values.indexOf(Math.max(...values))];
    const plot = { left: MARGIN.left, right: width - MARGIN.right, top: MARGIN.top, bottom: height - MARGIN.bottom };
    const axis = inflationAxis(Math.min(...values), highest.value, log, plot);
    const base = axis.y(0);

    const slot = (plot.right - plot.left) / shown.length;
    const barWidth = Math.min(MAX_BAR, slot > 6 ? slot - 2 : slot * 0.7);
    const center = (year: number) => plot.left + (year - shown[0].year + 0.5) * slot;
    const ticks = yearTicks(shown.map(({ year }) => year), slot, 40);

    const bars = shown.map(({ year, value }) => {
      // At least one pixel, so a year with almost no inflation is not a gap.
      const end = value < 0 ? Math.max(axis.y(value), base + 1) : Math.min(axis.y(value), base - 1);
      return svg("path", {
        d: barPath(center(year) - barWidth / 2, barWidth, base, end),
        class: "fill-gray-500 data-active:fill-gray-900 dark:fill-gray-400 dark:data-active:fill-white",
      });
    });
    // Kept away from the sides, where half of the text would not fit.
    const labelX = Math.min(Math.max(center(highest.year), plot.left + 50), plot.right - 50);
    canvas.append(
      valueGrid(axis, plot, (value) => formatPercent(value, 0)),
      bottomLabels(ticks.map((year) => ({ x: center(year), label: String(year) })), height - 8),
      ...bars,
      svg("line", {
        x1: plot.left,
        x2: plot.right,
        y1: base,
        y2: base,
        class: "stroke-gray-400 dark:stroke-gray-500",
      }),
      svg(
        "text",
        {
          x: labelX,
          y: axis.y(highest.value) - 8,
          "text-anchor": "middle",
          class: "fill-gray-900 text-xs font-semibold dark:fill-white",
        },
        `${highest.year}: ${formatPercent(highest.value)}`,
      ),
    );

    return {
      count: shown.length,
      nearest: (pixel) => Math.floor((pixel - plot.left) / slot),
      show(position) {
        bars.forEach((bar, i) => bar.toggleAttribute("data-active", i === position));
        const item = shown[position];
        valueText.textContent = formatPercent(item.value);
        period.textContent = periodText(item);
        example.textContent = `Lo que valía ${formatPesos(100, 0)} pasó a ${formatPesos(100 + item.value)}.`;
      },
      describe(position) {
        const item = shown[position];
        return `${formatPercent(item.value)} ${periodText(item)}`;
      },
    };
  };

  const table = (years: YearInflation[], range: string): Table => ({
    head: ["Año", "Inflación"],
    rows: inRange(years, range)
      .map((item) => [
        isWholeYear(item) ? String(item.year) : `${item.year} (a ${lastMonth(item)})`,
        formatPercent(item.value),
      ])
      .toReversed(),
  });

  setupChartCard<YearInflation[]>({
    id: "inflation-chart",
    load: fetchInflation,
    draw,
    table,
    onError() {
      valueText.textContent = "Sin datos";
      period.textContent = "";
      example.textContent = "";
    },
  });
}
