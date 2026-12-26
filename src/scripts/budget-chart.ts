import { fetchBudget, type Budget } from "../lib/budget";
import { monthStart, yearTicks } from "../lib/chart";
import { describeBalance, formatPercent } from "../lib/format";
import { drawBars, type Bar } from "./bar-chart";
import { setupChartCard, type Table } from "./chart-card";

const inRange = (years: Budget[], range: string) => (range === "all" ? years : years.slice(-Number(range)));

const when = ({ year, balance }: Budget) =>
  // "Equilibrio" stands on its own; the others are a part of something.
  describeBalance(balance) === describeBalance(0) ? `en ${year}` : `del PBI en ${year}`;

const withoutInterest = ({ primary }: Budget) =>
  `Sin contar los intereses de la deuda: ${describeBalance(primary).toLowerCase()}.`;

/** The bar chart with what the government had left, or lacked, each year. */
export function setupBudgetChart() {
  const id = "budget-chart";
  const card = document.getElementById(id);
  if (!card) return;
  const find = (selector: string) => card.querySelector<HTMLElement>(selector) as HTMLElement;
  const valueText = find("[data-value]");
  const period = find("[data-period]");
  const exampleText = find("[data-example]");

  setupChartCard<Budget[]>({
    id,
    load: fetchBudget,
    draw(data, view) {
      const years = inRange(data, view.range);
      const items = years.map(({ year, balance }): Bar => ({ month: year * 12, value: balance }));
      const budgetOf = ({ month }: Bar) => years[month / 12 - years[0].year];
      return drawBars(view, {
        items,
        months: 12,
        signed: true,
        ticks: (slot) =>
          yearTicks(years.map(({ year }) => year), slot, 40).map((year) => ({
            time: monthStart(year * 12),
            label: String(year),
          })),
        name: ({ month }) => String(month / 12),
        show(item) {
          const budget = budgetOf(item);
          valueText.textContent = describeBalance(budget.balance);
          period.textContent = when(budget);
          exampleText.textContent = withoutInterest(budget);
        },
        describe(item) {
          const budget = budgetOf(item);
          return `${describeBalance(budget.balance)} ${when(budget)}. ${withoutInterest(budget).slice(0, -1)}`;
        },
      });
    },
    table: (data, range): Table => ({
      head: ["Año", "Resultado", "Sin intereses"],
      rows: inRange(data, range)
        .map(({ year, balance, primary }) => [String(year), formatPercent(balance), formatPercent(primary)])
        .toReversed(),
    }),
    onError() {
      valueText.textContent = "Sin datos";
      period.textContent = "";
      exampleText.textContent = "";
    },
  });
}
