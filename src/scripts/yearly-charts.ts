import { monthStart, yearTicks } from "../lib/chart";
import { fetchBudget, fetchGrowth, type Budget, type Growth } from "../lib/economy";
import {
  describeBalance,
  describeChange,
  formatDollars,
  formatLongMonth,
  formatMillions,
  formatNumber,
  formatPercent,
} from "../lib/format";
import { drawBars, type Bar } from "./bar-chart";
import { setupChartCard, type Table } from "./chart-card";

interface Options<Year> {
  id: string;
  load: (options: { retry: boolean }) => Promise<Year[]>;
  /** The percentage of the bar. It can be under zero. */
  value: (item: Year) => number;
  /** What it means in a few words, for example "Déficit de 3,8%". */
  title: (item: Year) => string;
  /** When it was, after the title: "en 2025". */
  when: (item: Year) => string;
  /** Something else about the year, as a sentence. */
  example: (item: Year) => string;
  /** Heads of the table after the one of the year, and what goes under them. */
  heads: string[];
  cells: (item: Year) => string[];
  /** Name of the year in the table, if it needs more than the number. */
  name?: (item: Year) => string;
}

/** A chart with a bar for each year, over or under zero. Its ranges are how many years it shows. */
function setupYearlyChart<Year extends { year: number }>({
  id,
  load,
  value,
  title,
  when,
  example,
  heads,
  cells,
  name = ({ year }) => String(year),
}: Options<Year>) {
  const card = document.getElementById(id);
  const valueText = card?.querySelector<HTMLElement>("[data-value]");
  const period = card?.querySelector<HTMLElement>("[data-period]");
  const exampleText = card?.querySelector<HTMLElement>("[data-example]");
  if (!valueText || !period || !exampleText) return;

  const inRange = (years: Year[], range: string) => (range === "all" ? years : years.slice(-Number(range)));

  setupChartCard<Year[]>({
    id,
    load,
    draw(data, view) {
      const items = inRange(data, view.range).map(
        (item): Bar & { item: Year } => ({ month: item.year * 12, value: value(item), item }),
      );
      return drawBars(view, {
        items,
        months: 12,
        signed: true,
        ticks: (slot) =>
          yearTicks(items.map(({ item }) => item.year), slot, 40).map((year) => ({
            time: monthStart(year * 12),
            label: String(year),
          })),
        name: ({ item }) => String(item.year),
        show({ item }) {
          valueText.textContent = title(item);
          period.textContent = when(item);
          exampleText.textContent = example(item);
        },
        describe: ({ item }) => `${title(item)} ${when(item)}. ${example(item).slice(0, -1)}`,
      });
    },
    table: (data, range): Table => ({
      head: ["Año", ...heads],
      rows: inRange(data, range)
        .map((item) => [name(item), ...cells(item)])
        .toReversed(),
    }),
    onError() {
      valueText.textContent = "Sin datos";
      period.textContent = "";
      exampleText.textContent = "";
    },
  });
}

const isWholeYear = ({ quarters }: Growth) => quarters === 4;
/** The last month that a year covers: "junio". */
const lastMonth = ({ year, quarters }: Growth) => formatLongMonth(monthStart(year * 12 + quarters * 3 - 1));

/** The charts with the growth of the economy, and with what the government had left or lacked. */
export function setupYearlyCharts() {
  setupYearlyChart<Growth>({
    id: "gdp-chart",
    load: fetchGrowth,
    value: ({ growth }) => growth,
    title: ({ growth }) => describeChange(growth),
    when: (item) => (isWholeYear(item) ? `en ${item.year}` : `entre enero y ${lastMonth(item)} de ${item.year}`),
    example(item) {
      if (!isWholeYear(item)) return `Contra los mismos meses de ${item.year - 1}.`;
      const { dollars, perPerson } = item;
      if (dollars === undefined || perPerson === undefined) return "El tamaño en dólares está desde 2004.";
      return `El PBI fue de ${formatMillions(dollars)}, unos ${formatDollars(perPerson)} por habitante.`;
    },
    heads: ["Cambio", "Millones de US$", "US$ por habitante"],
    cells: ({ growth, dollars, perPerson }) => [
      formatPercent(growth),
      ...[dollars, perPerson].map((value) => (value === undefined ? "-" : formatNumber(Math.round(value)))),
    ],
    name: (item) => (isWholeYear(item) ? String(item.year) : `${item.year} (a ${lastMonth(item)})`),
  });

  setupYearlyChart<Budget>({
    id: "budget-chart",
    load: fetchBudget,
    value: ({ balance }) => balance,
    title: ({ balance }) => describeBalance(balance),
    // "Equilibrio" stands on its own; the others are a part of something.
    when: ({ year, balance }) =>
      describeBalance(balance) === describeBalance(0) ? `en ${year}` : `del PBI en ${year}`,
    example: ({ primary }) => `Sin contar los intereses de la deuda: ${describeBalance(primary).toLowerCase()}.`,
    heads: ["Resultado", "Sin intereses"],
    cells: ({ balance, primary }) => [formatPercent(balance), formatPercent(primary)],
  });
}
