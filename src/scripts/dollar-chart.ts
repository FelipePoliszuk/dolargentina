import { DOLLAR_HISTORY } from "../data/rates";
import {
  DAY,
  linePath,
  monthOf,
  monthStart,
  monthsBefore,
  priceAxis,
  scale,
  tableDays,
  timeTicks,
  valueAt,
  type Point,
} from "../lib/chart";
import { formatLongDay, formatLongMonthYear, formatMonthYear, formatNumericDay, formatPesos } from "../lib/format";
import { fetchDollarHistory, fetchPriceIndex, lastDay, type DollarHistory } from "../lib/history";
import { adjustPrices, lastMonth, usesDoubtfulData, type PriceIndex } from "../lib/price-index";
import { setupChartCard, type Cursor, type Table, type View } from "./chart-card";
import { bottomLabels, placeTicks, svg, valueGrid } from "./svg";

const MARGIN = { top: 12, right: 12, bottom: 28, left: 56 };

interface Series {
  id: string;
  name: string;
  points: Point[];
}

/** The line chart with the price of every dollar type. */
export function setupDollarChart() {
  const card = document.getElementById("dollar-chart");
  if (!card) return;
  const find = <T extends HTMLElement>(selector: string) => card.querySelector<T>(selector) as T;
  const dateText = find("[data-date]");
  const unit = find("[data-unit]");
  const toggleAll = find<HTMLButtonElement>("[data-toggle-all]");
  const adjust = find<HTMLInputElement>("[data-adjust]");
  const adjustNote = find("[data-adjust-note]");
  const adjustDoubt = find("[data-adjust-doubt]");
  const adjustError = find("[data-adjust-error]");
  const toggles = [...card.querySelectorAll<HTMLButtonElement>("[data-series]")];
  const isOn = (toggle: HTMLButtonElement) => toggle.getAttribute("aria-pressed") === "true";
  const lines = new Map<string, SVGPathElement>();
  let highlighted: string | null = null;
  // They load the first time the prices are adjusted.
  let index: PriceIndex | null = null;
  let adjustedPrices: DollarHistory | null = null;

  const isAdjusted = () => adjust.checked && index !== null;

  /** The prices to show: as they were, or in pesos of the last month with inflation. */
  const pricesOf = (history: DollarHistory): DollarHistory => {
    if (!adjust.checked || !index) return history;
    const known = index;
    adjustedPrices ??= new Map([...history].map(([id, points]) => [id, adjustPrices(known, points)]));
    return adjustedPrices;
  };

  /** An adjusted price is an estimate, so its cents would mean nothing. */
  const formatPrice = (value: number) => formatPesos(value, isAdjusted() ? 0 : 2);

  /** Price on a day, or why there is none: some types began later or ended. */
  const priceText = (points: Point[], time: number): { text: string; missing: boolean } => {
    const value = valueAt(points, time);
    if (value !== undefined) return { text: formatPrice(value), missing: false };
    const [first, last] = [points[0].time, points[points.length - 1].time];
    if (time < first) return { text: `Desde ${formatMonthYear(first)}`, missing: true };
    if (time > last) return { text: `Hasta ${formatMonthYear(last)}`, missing: true };
    return { text: "Sin datos", missing: true };
  };

  /** Fades the other lines, to find one among the ones that run together. */
  const paintLines = () => {
    const fade = highlighted !== null && lines.has(highlighted);
    for (const [id, line] of lines) line.style.opacity = fade && id !== highlighted ? "0.15" : "";
  };
  const highlight = (id: string | null) => {
    highlighted = id;
    paintLines();
  };

  const seriesOf = (history: DollarHistory): Series[] =>
    DOLLAR_HISTORY.flatMap(({ id, name }) => {
      const points = history.get(id);
      const toggle = toggles.find(({ dataset }) => dataset.series === id);
      return points && toggle && isOn(toggle) ? [{ id, name, points }] : [];
    });

  /** First and last day of the chart. "all" fits the dollar types that are on. */
  const daysOf = (history: DollarHistory, series: Series[], range: string): [number, number] => {
    const end = lastDay(history);
    if (range !== "all") return [monthsBefore(end, Number(range)), end];
    return [
      Math.min(...series.map(({ points }) => points[0].time)),
      Math.max(...series.map(({ points }) => points[points.length - 1].time)),
    ];
  };

  const showValues = (history: DollarHistory | null, time?: number) => {
    for (const toggle of toggles) {
      const value = toggle.querySelector<HTMLElement>("[data-value]");
      const points = history?.get(toggle.dataset.series ?? "");
      if (!value) continue;
      const { text, missing } =
        points && time !== undefined ? priceText(points, time) : { text: "Sin datos", missing: true };
      value.textContent = isOn(toggle) ? text : "Oculto";
      value.toggleAttribute("data-missing", missing || !isOn(toggle));
    }
    dateText.textContent = time === undefined ? "Sin datos" : formatLongDay(time);
  };

  /** Says what an adjusted price means. `start` is the first day of the chart. */
  const showAdjustment = (start: number) => {
    const month = isAdjusted() && index ? formatLongMonthYear(monthStart(lastMonth(index))) : null;
    unit.hidden = adjustNote.hidden = month === null;
    adjustDoubt.hidden = !usesDoubtfulData(monthOf(start));
    unit.textContent = `a precios de ${month}`;
    find("[data-adjust-month]").textContent = month;
  };

  const draw = (data: DollarHistory, { canvas, width, height, range, log }: View): Cursor | null => {
    lines.clear();
    const history = pricesOf(data);
    const series = seriesOf(history);
    const [start, end] = daysOf(history, series, range);
    showAdjustment(start);
    const shown = series
      .map((item) => ({ ...item, points: item.points.filter(({ time }) => time >= start && time <= end) }))
      .filter(({ points }) => points.length > 0);
    if (shown.length === 0) {
      showValues(history, lastDay(history));
      return null;
    }

    let [min, max] = [Number.POSITIVE_INFINITY, 0];
    for (const { points } of shown) {
      for (const { value } of points) {
        min = Math.min(min, value);
        max = Math.max(max, value);
      }
    }
    const plot = { left: MARGIN.left, right: width - MARGIN.right, top: MARGIN.top, bottom: height - MARGIN.bottom };
    const axis = priceAxis(min, max, log, plot);
    const x = scale([start, end], [plot.left, plot.right]);
    const ticks = timeTicks(start, end, Math.min(16, Math.floor((plot.right - plot.left) / 52)));

    canvas.append(
      valueGrid(axis, plot, (value) => formatPesos(value, 0)),
      bottomLabels(placeTicks(ticks, x), height - 8),
    );
    // Backwards, so the first ones of the list end up on top.
    for (const { id, points } of shown.toReversed()) {
      const line = svg("path", {
        d: linePath(points, x, axis.y),
        style: `stroke: var(--dollar-${id})`,
        class: "fill-none stroke-2 transition-opacity [stroke-linecap:round] [stroke-linejoin:round]",
      });
      lines.set(id, line);
      canvas.append(line);
    }
    paintLines();

    const crosshair = svg("line", { y1: plot.top, y2: plot.bottom, class: "stroke-gray-500 dark:stroke-gray-400" });
    // The ring in the color of the card keeps the dots apart where lines meet.
    const dots = shown.map(({ id, points }) => ({
      points,
      dot: svg("circle", {
        r: 4,
        style: `fill: var(--dollar-${id})`,
        class: "stroke-white stroke-2 [paint-order:stroke] dark:stroke-gray-800",
      }),
    }));
    canvas.append(crosshair, ...dots.map(({ dot }) => dot).toReversed());

    const last = Math.round((end - start) / DAY);
    return {
      count: last + 1,
      nearest: (pixel) => Math.round(scale([plot.left, plot.right], [0, last])(pixel)),
      show(position) {
        const time = start + position * DAY;
        crosshair.setAttribute("x1", String(x(time)));
        crosshair.setAttribute("x2", String(x(time)));
        // At rest, on the last day, the dots alone mark the end of the lines.
        crosshair.style.display = position === last ? "none" : "";
        for (const { points, dot } of dots) {
          const value = valueAt(points, time);
          dot.style.display = value === undefined ? "none" : "";
          if (value === undefined) continue;
          dot.setAttribute("cx", String(x(time)));
          dot.setAttribute("cy", String(axis.y(value)));
        }
        showValues(history, time);
      },
      describe(position) {
        const time = start + position * DAY;
        const prices = shown.map(({ name, points }) => `${name} ${priceText(points, time).text}`);
        return `${formatLongDay(time)}: ${prices.join(", ")}`;
      },
    };
  };

  const table = (data: DollarHistory, range: string): Table => {
    const history = pricesOf(data);
    const series = seriesOf(history);
    if (series.length === 0) return { head: [], rows: [] };
    const [start, end] = daysOf(history, series, range);
    return {
      head: ["Fecha", ...series.map(({ name }) => name)],
      rows: tableDays(start, end).map((time) => [
        formatNumericDay(time),
        ...series.map(({ points }) => {
          const value = valueAt(points, time);
          return value === undefined ? "-" : formatPrice(value);
        }),
      ]),
    };
  };

  const { render } = setupChartCard<DollarHistory>({
    id: "dollar-chart",
    load(options) {
      // Some browsers keep the option checked after a reload.
      loadIndex();
      return fetchDollarHistory(options);
    },
    draw,
    table,
    // Adjusted, the old prices are as high as the current ones.
    hidesSmallValues: () => !isAdjusted(),
    onError: () => showValues(null),
  });

  /** Asks for the inflation of each month the first time the prices are adjusted. */
  const loadIndex = async () => {
    // After a failure, checking the option again is the way to retry.
    const retry = !adjustError.hidden;
    adjustError.hidden = true;
    if (!adjust.checked || index) return;
    const label = adjust.parentElement;
    label?.setAttribute("aria-busy", "true");
    try {
      index = await fetchPriceIndex({ retry });
    } catch (reason) {
      console.error("No se pudo obtener la inflación de cada mes:", reason);
      adjustError.hidden = !adjust.checked;
      adjust.checked = false;
    }
    label?.removeAttribute("aria-busy");
    render();
  };
  adjust.addEventListener("change", () => {
    render();
    loadIndex();
  });

  const syncToggleAll = () => {
    toggleAll.textContent = toggles.every(isOn) ? "Ocultar todos" : "Mostrar todos";
  };
  for (const toggle of toggles) {
    const id = toggle.dataset.series ?? "";
    toggle.addEventListener("click", () => {
      toggle.setAttribute("aria-pressed", String(!isOn(toggle)));
      syncToggleAll();
      render();
    });
    // Not after a touch: nothing tells that the finger moved on, and the
    // other lines would stay faded.
    toggle.addEventListener("pointerenter", ({ pointerType }) => {
      if (pointerType !== "touch") highlight(id);
    });
    toggle.addEventListener("focus", () => {
      if (toggle.matches(":focus-visible")) highlight(id);
    });
    toggle.addEventListener("pointerleave", () => highlight(null));
    toggle.addEventListener("blur", () => highlight(null));
  }
  toggleAll.addEventListener("click", () => {
    const next = String(!toggles.every(isOn));
    for (const toggle of toggles) toggle.setAttribute("aria-pressed", next);
    syncToggleAll();
    render();
  });
}
