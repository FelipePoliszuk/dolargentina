/** Price in pesos with two decimals, or an empty string when missing. */
export const formatPrice = (value: number | null): string =>
  value === null ? "" : `$ ${value.toFixed(2)}`;

const dateTime = new Intl.DateTimeFormat("es-AR", {
  timeZone: "America/Argentina/Buenos_Aires",
  hourCycle: "h23",
  weekday: "short",
  day: "numeric",
  month: "short",
  hour: "2-digit",
  minute: "2-digit",
});

/** Date and time in Buenos Aires, for example "vie, 4 dic, 18:00". */
export const formatDateTime = (date: Date): string => dateTime.format(date);
