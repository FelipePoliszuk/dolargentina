import type { TimeTick, ValueAxis } from "../lib/chart";

/** Creates an SVG element with its attributes and content. */
export function svg<Name extends keyof SVGElementTagNameMap>(
  name: Name,
  attributes: Record<string, string | number> = {},
  ...content: (Node | string)[]
): SVGElementTagNameMap[Name] {
  const element = document.createElementNS("http://www.w3.org/2000/svg", name);
  for (const [key, value] of Object.entries(attributes)) element.setAttribute(key, String(value));
  element.append(...content);
  return element;
}

const label = "fill-gray-600 text-xs dark:fill-gray-300";

/** Horizontal lines of the grid, each with its value on the left. */
export const valueGrid = (
  { ticks, y }: ValueAxis,
  { left, right }: { left: number; right: number },
  format: (value: number) => string,
) =>
  svg(
    "g",
    {},
    ...ticks.flatMap((tick) => [
      svg("line", {
        x1: left,
        x2: right,
        y1: y(tick),
        y2: y(tick),
        class: "stroke-gray-950/10 dark:stroke-white/10",
      }),
      svg("text", { x: left - 8, y: y(tick), dy: "0.32em", "text-anchor": "end", class: label }, format(tick)),
    ]),
  );

/** Labels under the plot. */
export const bottomLabels = (ticks: { x: number; label: string }[], { bottom }: { bottom: number }) =>
  svg(
    "g",
    { "text-anchor": "middle" },
    ...ticks.map(({ x, label: text }) => svg("text", { x, y: bottom + 20, class: label }, text)),
  );

/** Dates of an axis with their position, for `bottomLabels`. */
export const placeTicks = (ticks: TimeTick[], x: (time: number) => number) =>
  ticks.map(({ time, label }) => ({ x: x(time), label }));
