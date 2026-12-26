// Price alerts: "tell me when the MEP dollar goes up to $ 1.700". The page,
// the server and its scheduled check share these rules.

import { DOLLAR_RATES, type DollarType } from "../data/rates";
import { formatPercent, formatPesos } from "./format";
import type { Quote, QuoteMap } from "./rates";

export type Direction = "up" | "down";

export interface NewAlert {
  dollar: DollarType;
  direction: Direction;
  /** Pesos of the "venta" price, what a dollar costs. */
  price: number;
}

export interface Alert extends NewAlert {
  id: string;
}

/** Where a browser gets its notifications, as PushSubscription.toJSON() gives it. */
export interface Subscription {
  endpoint: string;
  keys: { p256dh: string; auth: string };
}

/** What the service worker (public/sw.js) shows. */
export interface Message {
  title: string;
  body: string;
  /** A message takes the place of another with the same tag. */
  tag: string;
  /** The page it opens. */
  url: string;
}

/** Alerts that a browser can have at the same time. */
export const MAX_ALERTS = 10;
/** The price has 12 digits in the database, two of them decimals. */
export const MAX_PRICE = 1e9;

/** The alert for when a dollar gets from its current price to another one, or null if there is nothing to wait for. */
export function planAlert(dollar: DollarType, target: number, current: number): NewAlert | null {
  const price = Math.round(target * 100) / 100;
  if (price === current) return null;
  return parseNewAlert({ dollar, price, direction: price > current ? "up" : "down" });
}

/** The largest usual ratio between the two prices of a dollar. */
const MAX_GAP = 1.08;

/**
 * Whether a price can set off an alert. On some holidays DolarAPI has a
 * wrong one: on December 24, 2026 the MEP dollar cost 16% more than the day
 * before, and 21% more than it paid. From 2024 to 2026 the gap went over 8%
 * on seven days, and four of them were December 24 or 25.
 */
export const isReliable = ({ buy, sell }: Quote): boolean =>
  buy !== null && sell !== null && sell / buy <= MAX_GAP && buy / sell <= MAX_GAP;

/** The price of each dollar that can set off an alert. */
export const reliablePrices = (quotes: QuoteMap): Map<DollarType, number> =>
  new Map(
    DOLLAR_RATES.flatMap(({ id }): [DollarType, number][] => {
      const quote = quotes.get(id);
      return quote?.sell && isReliable(quote) ? [[id, quote.sell]] : [];
    }),
  );

const dollarOf = (id: DollarType) => DOLLAR_RATES.find((dollar) => dollar.id === id)!;

/** The price of an alert, without the cents if there are none: "$ 1.700" or "$ 1.700,50". */
const formatTarget = (price: number) => formatPesos(price, Number.isInteger(price) ? 0 : 2);

/** "suba a $ 1.700" */
export const describeTarget = ({ direction, price }: Pick<NewAlert, "direction" | "price">): string =>
  `${direction === "up" ? "suba" : "baje"} a ${formatTarget(price)}`;

/** "Dólar MEP: cuando suba a $ 1.700" */
export const describeAlert = (alert: NewAlert): string =>
  `${dollarOf(alert.dollar).name}: cuando ${describeTarget(alert)}`;

/** What an alert does: "Te avisamos cuando suba a $ 1.700, un 2,7% más que ahora." */
export function describePlan(alert: NewAlert, current: number): string {
  const change = formatPercent(Math.abs(alert.price / current - 1) * 100);
  return `Te avisamos cuando ${describeTarget(alert)}, un ${change} ${alert.direction === "up" ? "más" : "menos"} que ahora.`;
}

/** The notification of an alert once the price got there. */
export function alertMessage(alert: Alert, price: number): Message {
  const { name, path } = dollarOf(alert.dollar);
  return {
    title: `${name} a ${formatPesos(price)}`,
    body: `Pediste que te avisemos cuando ${describeTarget(alert)}. Esta alerta ya se apagó.`,
    tag: alert.id,
    url: path,
  };
}

/** The first notification of a browser, which proves that they arrive. */
export function welcomeMessage(alert: NewAlert): Message {
  const { name, path } = dollarOf(alert.dollar);
  return {
    title: "Las alertas funcionan",
    body: `Te avisamos cuando el d${name.slice(1)} ${describeTarget(alert)}, aunque cierres la página.`,
    tag: "welcome",
    url: path,
  };
}

// What arrives from outside: a request, or the answer of the server.

const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === "object" && value !== null;

/** Reads what an alert needs, or null if something is wrong. */
export function parseNewAlert(data: unknown): NewAlert | null {
  if (!isRecord(data)) return null;
  const dollar = DOLLAR_RATES.find(({ id }) => id === data.dollar)?.id;
  const { direction, price } = data;
  if (!dollar || (direction !== "up" && direction !== "down")) return null;
  if (typeof price !== "number" || !(price >= 0.01 && price < MAX_PRICE)) return null;
  return { dollar, direction, price: Math.round(price * 100) / 100 };
}

/** Reads a list of alerts, without the ones it does not understand. */
export function parseAlerts(data: unknown): Alert[] {
  if (!Array.isArray(data)) throw new Error("The server returned an unexpected list of alerts");
  return data.flatMap((item): Alert[] => {
    const alert = parseNewAlert(item);
    return alert && typeof item.id === "string" ? [{ ...alert, id: item.id }] : [];
  });
}

/** The services of the browsers that deliver notifications. The server sends to no other place. */
const PUSH_HOSTS = [
  ".googleapis.com",
  ".google.com",
  ".push.services.mozilla.com",
  ".push.apple.com",
  ".notify.windows.com",
];

/** Reads the address of a notification service, or null if it is not one. */
export function parseEndpoint(data: unknown): string | null {
  if (typeof data !== "string" || data.length > 1000 || !URL.canParse(data)) return null;
  const { protocol, hostname, port, username } = new URL(data);
  const known = PUSH_HOSTS.some((host) => hostname.endsWith(host));
  return known && protocol === "https:" && port === "" && username === "" ? data : null;
}

/** Bytes in base64url. The keys have a fixed size: a point of the P-256 curve and 16 random bytes. */
const isKey = (value: unknown, bytes: number): value is string =>
  typeof value === "string" && new RegExp(`^[\\w-]{${Math.ceil((bytes * 4) / 3)}}=*$`).test(value);

export function parseSubscription(data: unknown): Subscription | null {
  if (!isRecord(data) || !isRecord(data.keys)) return null;
  const endpoint = parseEndpoint(data.endpoint);
  const { p256dh, auth } = data.keys;
  if (!endpoint || !isKey(p256dh, 65) || !isKey(auth, 16)) return null;
  return { endpoint, keys: { p256dh, auth } };
}
