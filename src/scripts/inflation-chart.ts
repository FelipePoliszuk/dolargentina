import { monthStart, timeTicks, yearTicks, type Month, type TimeTick } from "../lib/chart";
import { formatLongMonth, formatLongMonthYear, formatMonthYear, formatPercent, formatPesos } from "../lib/format";
import { fetchMonthlyInflation, fetchYearlyInflation } from "../lib/history";
import type { Inflation } from "../lib/price-index";
import { drawBars } from "./bar-chart";
import { setupChartCard, type Table } from "./chart-card";

interface Options {
  id: string;
  /** How many months each bar covers. */
  months: number;
  load: (options: { retry: boolean }) => Promise<Inflation[]>;
  /** Dates for the axis, given the width of the space for each bar. */
  ticks: (items: Inflation[], slot: number) => TimeTick[];
  /** What each bar is, for the table: "Año". */
  head: string;
  /** Name of a period in the table. */
  name: (item: Inflation) => string;
  /** The same in fewer letters, for the label of the highest bar. */
  shortName: (item: Inflation) => string;
  /** When it was, after its value: "en 2025". */
  when: (item: Inflation) => string;
  /** What the value means. */
  example: (item: Inflation) => string;
}

/** A bar chart with inflation. Its ranges are how many bars it shows. */
function setupInflationChart({ id, months, load, ticks, head, name, shortName, when, example }: Options) {
  const card = document.getElementById(id);
  const valueText = card?.querySelector<HTMLElement>("[data-value]");
  const period = card?.querySelector<HTMLElement>("[data-period]");
  const exampleText = card?.querySelector<HTMLElement>("[data-example]");
  if (!valueText || !period || !exampleText) return;

  const inRange = (items: Inflation[], range: string) => (range === "all" ? items : items.slice(-Number(range)));

  setupChartCard<Inflation[]>({
    id,
    load,
    draw(data, view) {
      const items = inRange(data, view.range);
      return drawBars(view, {
        items,
        months,
        ticks: (slot) => ticks(items, slot),
        name: shortName,
        show(item) {
          valueText.textContent = formatPercent(item.value);
          period.textContent = when(item);
          exampleText.textContent = example(item);
        },
        describe: (item) => `${formatPercent(item.value)} ${when(item)}`,
      });
    },
    table: (data, range): Table => ({
      head: [head, "Inflación"],
      rows: inRange(data, range)
        .map((item) => [name(item), formatPercent(item.value)])
        .toReversed(),
    }),
    onError() {
      valueText.textContent = "Sin datos";
      period.textContent = "";
      exampleText.textContent = "";
    },
  });
}

const yearOf = (month: Month) => Math.floor(month / 12);
/** Whether the twelve months are those of a year, which is not so in the current one. */
const isWholeYear = ({ month }: Inflation) => month % 12 === 11;

/** The charts with the inflation of each month and of each year. */
export function setupInflationCharts() {
  setupInflationChart({
    id: "monthly-inflation-chart",
    months: 1,
    load: fetchMonthlyInflation,
    ticks: (items, slot) =>
      timeTicks(
        monthStart(items[0].month),
        monthStart(items[items.length - 1].month),
        Math.min(16, Math.floor((items.length * slot) / 52)),
      ),
    head: "Mes",
    name: ({ month }) => formatLongMonthYear(monthStart(month)),
    shortName: ({ month }) => formatMonthYear(monthStart(month)),
    when: ({ month }) => `en ${formatLongMonthYear(monthStart(month))}`,
    example: ({ value }) => `Doce meses así acumulan ${formatPercent(((1 + value / 100) ** 12 - 1) * 100)}.`,
  });

  setupInflationChart({
    id: "inflation-chart",
    months: 12,
    load: fetchYearlyInflation,
    ticks: (items, slot) =>
      yearTicks(items.map(({ month }) => yearOf(month)), slot, 40).map((year) => ({
        time: monthStart(year * 12),
        label: String(year),
      })),
    head: "Año",
    name: (item) =>
      isWholeYear(item)
        ? String(yearOf(item.month))
        : `${yearOf(item.month)} (a ${formatLongMonth(monthStart(item.month))})`,
    shortName: ({ month }) => String(yearOf(month)),
    when: (item) =>
      isWholeYear(item)
        ? `en ${yearOf(item.month)}`
        : `en los 12 meses hasta ${formatLongMonthYear(monthStart(item.month))}`,
    example: ({ value }) => `Lo que valía ${formatPesos(100, 0)} pasó a ${formatPesos(100 + value)}.`,
  });
}
