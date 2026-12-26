import type { DollarType } from "../data/rates";
import { DAY, linePath, monthsBefore, pointsBetween, scale, timeTicks, valueAt, type Point } from "../lib/chart";
import { formatDayMonth, formatPesos } from "../lib/format";
import { fetchDollarPrices, withQuote } from "../lib/history";
import type { Quote, Rates } from "../lib/rates";
import { svg } from "./svg";

const MONTHS = 12;
/** The margins leave room for the dates and for the highest and lowest prices. */
const MARGIN = { top: 28, right: 12, bottom: 46, left: 2 };

/**
 * The price of the featured dollar in the last year. It has no axis with
 * values: it marks the highest and the lowest price, and the pointer reads
 * the others. The tab of the charts has the same line with a keyboard.
 */
export function setupFeaturedChart(): { update(rates: Rates): void } {
  const card = document.getElementById("featured-chart");
  if (!card) return { update() {} };
  const find = <T extends Element>(selector: string) => card.querySelector<T>(selector) as T;
  const area = find<HTMLElement>("[data-plot]");
  const canvas = find<SVGSVGElement>("[data-canvas]");
  const caption = find<HTMLElement>("[data-caption]");
  const error = find<HTMLElement>("[data-error]");
  const period = caption.textContent;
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
    const points = pointsBetween(current, monthsBefore(last.time, MONTHS), last.time);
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
      svg("path", { d: `${line}V${floor}H${x(points[0].time)}Z`, fill: "url(#featured-shade)" }),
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
      `${card.dataset.name} en el último año: el precio de venta más bajo fue ${formatPesos(lowest.value)} y el más alto, ${formatPesos(highest.value)}.`,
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
      caption.textContent = pixel === null ? period : `${formatDayMonth(time)}: ${formatPesos(value)}`;
    };
    moveTo(null);
  };

  const load = async (retry: boolean) => {
    loading = true;
    try {
      prices = await fetchDollarPrices(id, { retry });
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
