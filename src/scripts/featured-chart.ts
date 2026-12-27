import type { DollarType } from "../data/rates";
import { fetchWholesaleDollar } from "../lib/central-bank";
import { DAY, linePath, monthsBefore, pointsBetween, scale, segments, timeTicks, valueAt, type Point } from "../lib/chart";
import { formatDayMonth, formatNumericDay, formatPesos } from "../lib/format";
import { fetchDollarPrices, withQuote } from "../lib/history";
import type { Quote, Rates } from "../lib/rates";
import { svg } from "./svg";

/** The margins leave room for the dates and for the highest and lowest prices. */
const MARGIN = { top: 28, right: 12, bottom: 46, left: 2 };

/**
 * The price of the featured dollar in the last year, or in the period chosen
 * on its own page. It has no axis with values: it marks the highest and the
 * lowest price, and the pointer reads the others. The tab of the charts has
 * the same line with a keyboard.
 */
export function setupFeaturedChart(): { update(rates: Rates): void } {
  const card = document.getElementById("featured-chart");
  if (!card) return { update() {} };
  const find = <T extends Element>(selector: string) => card.querySelector<T>(selector) as T;
  const area = find<HTMLElement>("[data-plot]");
  const canvas = find<SVGSVGElement>("[data-canvas]");
  const caption = find<HTMLElement>("[data-caption]");
  const error = find<HTMLElement>("[data-error]");
  const ranges = [...card.querySelectorAll<HTMLInputElement>("[data-range]")];
  const id = card.dataset.casa as DollarType;

  let prices: Point[] | null = null;
  let quote: Quote | undefined;
  let loading = false;
  /** Marks the day under a horizontal pixel, or the last one. */
  let moveTo: (pixel: number | null) => void = () => {};

  const render = () => {
    const { clientWidth: width, clientHeight: height } = area;
    if (!prices || width === 0) return;
    const current = withQuote(prices, quote);
    const last = current[current.length - 1];
    const startOf = (months: string) => (months === "all" ? 0 : monthsBefore(last.time, Number(months)));
    // A period longer than the history would be the same as all of it.
    for (const { value, parentElement } of ranges) {
      if (parentElement) parentElement.hidden = value !== "all" && startOf(value) < current[0].time;
    }
    const range = ranges.find(({ checked }) => checked)?.value ?? "12";
    const points = pointsBetween(current, startOf(range), last.time);
    const period = describePeriod(range, points[0].time);
    const formatDate = range === "12" ? formatDayMonth : formatNumericDay;
    const lowest = points.reduce((a, b) => (b.value < a.value ? b : a));
    const highest = points.reduce((a, b) => (b.value > a.value ? b : a));

    const [left, right] = [MARGIN.left, width - MARGIN.right];
    const bottom = height - MARGIN.bottom;
    const x = scale([points[0].time, last.time], [left, right]);
    // A price that never changed is a line in the middle.
    const flat = highest.value === lowest.value;
    const y = flat
      ? () => (MARGIN.top + bottom) / 2
      : scale([lowest.value, highest.value], [bottom, MARGIN.top]);
    /** Keeps a label of some width inside the chart. */
    const inside = (pixel: number, labelWidth: number) =>
      Math.min(Math.max(pixel, labelWidth / 2), width - labelWidth / 2);
    const price = ({ time, value }: Point, offset: number) =>
      svg(
        "text",
        { x: inside(x(time), 60), y: y(value) + offset, class: "text-sm font-semibold" },
        formatPesos(value, 0),
      );

    const line = linePath(points, x, y);
    const floor = height - 20;
    // One for each part of the line, which stops where there is no data.
    const shade = segments(points)
      .map((part) => `${linePath(part, x, y)}V${floor}H${x(part[0].time)}Z`)
      .join("");
    const marker = svg("line", { y1: MARGIN.top - 20, y2: floor, class: "stroke-gray-900/50" });
    const dot = svg("circle", { r: 8, class: "fill-sol stroke-gray-900 stroke-3" });
    canvas.replaceChildren(
      // The shade fades away because the chart does not start at zero.
      svg(
        "linearGradient",
        { id: "featured-shade", x1: 0, x2: 0, y1: 0, y2: 1 },
        svg("stop", { offset: 0, class: "[stop-color:var(--color-gray-900)] [stop-opacity:0.22]" }),
        svg("stop", { offset: 1, class: "[stop-color:var(--color-gray-900)] [stop-opacity:0]" }),
      ),
      svg("path", { d: shade, fill: "url(#featured-shade)" }),
      svg("path", { d: line, class: "fill-none stroke-gray-900 stroke-3 [stroke-linejoin:round]" }),
      svg(
        "g",
        { "text-anchor": "middle", class: "fill-gray-900" },
        ...timeTicks(points[0].time, last.time, Math.min(7, Math.floor(width / 72))).map(({ time, label }) =>
          svg("text", { x: inside(x(time), 32), y: height - 4, class: "text-xs" }, label),
        ),
        price(highest, -14),
        ...(flat ? [] : [price(lowest, 22)]),
      ),
      marker,
      dot,
    );
    canvas.setAttribute(
      "aria-label",
      `${card.dataset.name}, ${period.toLowerCase()}: el precio de venta más bajo fue ${formatPesos(lowest.value)} y el más alto, ${formatPesos(highest.value)}.`,
    );

    const dayAt = scale([left, right], [points[0].time, last.time]);
    moveTo = (pixel) => {
      const day = pixel === null ? last.time : Math.round(dayAt(pixel) / DAY) * DAY;
      const time = Math.min(Math.max(day, points[0].time), last.time);
      const value = valueAt(points, time);
      if (value === undefined) return;
      marker.setAttribute("x1", String(x(time)));
      marker.setAttribute("x2", String(x(time)));
      marker.style.display = pixel === null ? "none" : "";
      dot.setAttribute("cx", String(x(time)));
      dot.setAttribute("cy", String(y(value)));
      caption.textContent = pixel === null ? period : `${formatDate(time)}: ${formatPesos(value)}`;
    };
    moveTo(null);
  };

  const load = async (retry: boolean) => {
    loading = true;
    try {
      prices = await (id === "mayorista" ? fetchWholesaleDollar({ retry }) : fetchDollarPrices(id, { retry }));
      render();
    } catch (reason) {
      console.error("No se pudo obtener el historial del dólar destacado:", reason);
    }
    error.hidden = prices !== null;
    loading = false;
  };

  // The chart has no size until its tab is open, so another tab does not ask
  // for what it does not show.
  new ResizeObserver(() => {
    if (prices) render();
    else if (!loading && area.clientWidth > 0) load(false);
  }).observe(area);

  for (const input of ranges) input.addEventListener("change", render);

  const follow = ({ clientX }: PointerEvent) => moveTo(clientX - area.getBoundingClientRect().left);
  area.addEventListener("pointerdown", follow);
  area.addEventListener("pointermove", follow);
  for (const event of ["pointerleave", "pointercancel"]) area.addEventListener(event, () => moveTo(null));

  return {
    update(rates) {
      quote = rates.dollars.get(id);
      if (prices) render();
      // Each refresh of the quotes is another chance.
      else if (!error.hidden && !loading && area.clientWidth > 0) load(true);
    },
  };
}

/** The period of the chart: "Último año", "Últimos 5 años" or "Desde 2018". */
function describePeriod(months: string, start: number): string {
  if (months === "all") return `Desde ${new Date(start).getUTCFullYear()}`;
  const years = Number(months) / 12;
  return years === 1 ? "Último año" : `Últimos ${years} años`;
}
