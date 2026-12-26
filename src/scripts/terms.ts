import { termsBetween, type ShownTerm } from "../lib/terms";
import type { Cursor, Plot } from "./chart-card";
import { svg } from "./svg";

/** Room over the plot for the names. */
const NAMES_HEIGHT = 20;

const list = new Intl.ListFormat("es", { type: "conjunction" });

const background = ({ color }: ShownTerm) => `var(--term-${color})`;

/** Draws a band behind the chart for each term, with its name on top if it fits. */
function drawBands(canvas: SVGSVGElement, terms: ShownTerm[], x: Cursor["x"], { right, bottom }: Plot) {
  const names = svg("g", { "text-anchor": "middle" });
  canvas.prepend(names);
  for (const term of terms) {
    const start = x(term.from);
    const end = Math.min(x(term.to), right);
    // One pixel of the card between two bands, but never less than one of the band.
    const width = term === terms.at(-1) ? end - start : Math.max(end - start - 1, 1);
    names.before(svg("rect", { x: start, width, height: bottom, style: `fill: ${background(term)}` }));

    const name = svg(
      "text",
      { x: (start + end) / 2, y: 15, class: "fill-gray-900 text-xs font-medium dark:fill-white" },
      term.short,
    );
    names.append(name);
    if (name.getComputedTextLength() > width - 5) name.remove();
  }
}

/** Shades the days of each government in a chart, and lists them under it. */
export function setupTerms(card: HTMLElement) {
  const toggle = card.querySelector<HTMLInputElement>("[data-terms]") as HTMLInputElement;
  const legend = card.querySelector<HTMLElement>("[data-legend]") as HTMLElement;
  let shown: ShownTerm[] = [];
  let items = new Map<string, HTMLElement>();

  return {
    /** Room that the names need over the plot. */
    height: () => (toggle.checked ? NAMES_HEIGHT : 0),

    /** Shades a chart, or empties the list if there is none. */
    draw(canvas: SVGSVGElement, cursor: Cursor | null, plot: Plot) {
      shown = [];
      if (cursor && toggle.checked) {
        const end = cursor.days(cursor.count - 1)[1];
        shown = termsBetween(cursor.days(0)[0], Math.min(end, cursor.future ?? end));
        drawBands(canvas, shown, cursor.x, plot);
      }
      // Someone who governed twice is listed once.
      items = new Map(
        shown.map((term) => {
          const item = document.createElement("li");
          item.className =
            "rounded-md px-2 py-0.5 data-active:ring-1 data-active:ring-gray-500 dark:data-active:ring-gray-400";
          item.style.background = background(term);
          item.textContent = term.name;
          return [term.name, item];
        }),
      );
      legend.replaceChildren(...items.values());
      legend.hidden = items.size === 0;
    },

    /** Marks in the list who governed on some days. Returns their names. */
    mark([start, end]: [number, number]): string {
      const names = new Set(shown.filter(({ from, to }) => from < end && to > start).map(({ name }) => name));
      for (const [name, item] of items) item.toggleAttribute("data-active", names.has(name));
      return list.format(names);
    },
  };
}
