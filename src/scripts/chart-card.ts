// What the chart cards share: they ask for their data when they are first
// seen, draw again when something changes, and let the reader move along
// the chart with the pointer or the keyboard. See ChartCard.astro.

import { setupTerms } from "./terms";

const MARGIN = { top: 12, right: 12, bottom: 28, left: 56 };

/** Pixels where the plot starts and ends. The labels of the axes go around it. */
export interface Plot {
  left: number;
  right: number;
  top: number;
  bottom: number;
}

/** What a chart needs to know to draw itself. */
export interface View {
  canvas: SVGSVGElement;
  plot: Plot;
  /** The option chosen in the range selector, or "all" if the chart has none. */
  range: string;
  /** Whether the logarithmic scale is on. */
  log: boolean;
}

/** The positions of a chart, such as days or years, from left to right. */
export interface Cursor {
  count: number;
  /** First day of a position, and the first one after it. */
  days(position: number): [start: number, end: number];
  /** First day after what is known, if the chart goes into the future. Nobody knows who will govern then. */
  future?: number;
  /** Horizontal pixel of a day. */
  x(time: number): number;
  /** The position closest to a horizontal pixel. It can be out of range. */
  nearest(x: number): number;
  /** Marks a position in the chart and shows its values. */
  show(position: number): void;
  /** The values of a position in a sentence, for screen readers. */
  describe(position: number): string;
}

export interface Table {
  head: string[];
  rows: string[][];
}

interface Options<Data> {
  id: string;
  load: (options: { retry: boolean }) => Promise<Data>;
  /** Draws the chart. Returns null if there is nothing to show. */
  draw: (data: Data, view: View) => Cursor | null;
  /** The same data as `draw`, for the table under the chart. */
  table: (data: Data, range: string) => Table;
  /** Whether the whole range needs the note that suggests another scale, if the chart has one. It does if left out. */
  hidesSmallValues?: () => boolean;
  /** Called when the data could not be loaded. */
  onError: () => void;
}

export function setupChartCard<Data>({
  id,
  load,
  draw,
  table,
  hidesSmallValues = () => true,
  onError,
}: Options<Data>) {
  const card = document.getElementById(id);
  if (!card) return { render: () => {} };

  const find = <T extends Element>(selector: string) => card.querySelector<T>(selector) as T;
  const area = find<HTMLElement>("[data-plot]");
  const canvas = find<SVGSVGElement>("[data-canvas]");
  const slider = find<HTMLElement>('[role="slider"]');
  const skeleton = find<HTMLElement>("[data-skeleton]");
  const empty = find<HTMLElement>("[data-empty]");
  const error = find<HTMLElement>("[data-error]");
  // Not every chart has a logarithmic scale, or notes about it.
  const log = card.querySelector<HTMLInputElement>("[data-log]");
  const logNote = card.querySelector<HTMLElement>("[data-log-note]");
  const allNote = card.querySelector<HTMLElement>("[data-all-note]");
  const details = find<HTMLDetailsElement>("details");
  const terms = setupTerms(card);

  let data: Data | null = null;
  let started = false;
  let cursor: Cursor | null = null;
  let position = 0;

  const range = () => card.querySelector<HTMLInputElement>("[data-range]:checked")?.value ?? "all";

  const moveTo = (next: number) => {
    if (!cursor) return;
    position = Math.min(Math.max(next, 0), cursor.count - 1);
    cursor.show(position);
    const governed = terms.mark(cursor.days(position));
    slider.setAttribute("aria-valuenow", String(position));
    slider.setAttribute("aria-valuetext", cursor.describe(position) + (governed && `. Gobierno: ${governed}`));
  };
  const moveToLast = () => moveTo(Number.POSITIVE_INFINITY);

  const renderTable = () => {
    if (data === null || !details.open) return;
    const { head, rows } = table(data, range());
    const row = (cells: string[], tag: "th" | "td") => {
      const line = document.createElement("tr");
      cells.forEach((text, i) => {
        // The first cell of each row is its heading: the date or the year.
        const cell = document.createElement(i === 0 ? "th" : tag);
        if (cell.tagName === "TH") cell.scope = tag === "th" ? "col" : "row";
        cell.textContent = text;
        line.append(cell);
      });
      return line;
    };
    find("thead").replaceChildren(row(head, "th"));
    find("tbody").replaceChildren(...rows.map((cells) => row(cells, "td")));
  };

  const render = () => {
    const { clientWidth: width, clientHeight: height } = area;
    if (data === null || width === 0) return;
    const isLog = log?.checked ?? false;
    if (logNote) logNote.hidden = !isLog;
    if (allNote) allNote.hidden = isLog || range() !== "all" || !hidesSmallValues();
    canvas.replaceChildren();
    const plot = {
      left: MARGIN.left,
      right: width - MARGIN.right,
      top: MARGIN.top + terms.height(),
      bottom: height - MARGIN.bottom,
    };
    cursor = draw(data, { canvas, plot, range: range(), log: isLog });
    terms.draw(canvas, cursor, plot);
    empty.hidden = cursor !== null;
    slider.hidden = cursor === null;
    details.hidden = cursor === null;
    if (cursor) slider.setAttribute("aria-valuemax", String(cursor.count - 1));
    moveToLast();
    renderTable();
  };

  const start = async (retry: boolean) => {
    started = true;
    error.hidden = true;
    skeleton.hidden = false;
    card.setAttribute("aria-busy", "true");
    try {
      data = await load({ retry });
      render();
    } catch (reason) {
      console.error("No se pudieron obtener los datos del gráfico:", reason);
      error.hidden = false;
      details.hidden = true;
      onError();
    }
    skeleton.hidden = true;
    card.removeAttribute("aria-busy");
  };

  // The plot has no size until its tab is open, so this is also what makes
  // the first request.
  new ResizeObserver(() => {
    if (area.clientWidth === 0) return;
    if (started) render();
    else start(false);
  }).observe(area);

  find("[data-retry]").addEventListener("click", () => start(true));
  details.addEventListener("toggle", renderTable);
  for (const input of card.querySelectorAll("[data-range], [data-log], [data-terms]")) {
    input.addEventListener("change", render);
  }

  const follow = (event: PointerEvent) => {
    if (cursor) moveTo(cursor.nearest(event.clientX - area.getBoundingClientRect().left));
  };
  // A finger on the chart may only want to scroll the page. The browser then
  // cancels the pointer, and the chart goes back to where it was.
  let before = 0;
  slider.addEventListener("pointerdown", () => (before = position));
  slider.addEventListener("pointermove", follow);
  slider.addEventListener("pointerup", follow);
  slider.addEventListener("pointercancel", () => moveTo(before));
  // A finger has to leave the screen to read what is under it, so only the
  // mouse goes back to the last value.
  slider.addEventListener("pointerleave", (event) => {
    if (event.pointerType === "mouse") moveToLast();
  });

  slider.addEventListener("keydown", (event) => {
    // With a modifier the arrows belong to the browser: Alt + left goes back.
    if (!cursor || event.altKey || event.ctrlKey || event.metaKey) return;
    const page = Math.max(1, Math.round(cursor.count / 10));
    const targets: Record<string, number> = {
      ArrowLeft: position - 1,
      ArrowDown: position - 1,
      ArrowRight: position + 1,
      ArrowUp: position + 1,
      PageDown: position - page,
      PageUp: position + page,
      Home: 0,
      End: cursor.count - 1,
    };
    if (!Object.hasOwn(targets, event.key)) return;
    event.preventDefault();
    moveTo(targets[event.key]);
  });
  slider.addEventListener("blur", moveToLast);

  return { render };
}
