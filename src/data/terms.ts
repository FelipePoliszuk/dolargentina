/** A government of Argentina. The charts shade its days. */
export interface Term {
  /** Name under the chart. */
  name: string;
  /** Name over the chart, where there is less room. */
  short: string;
  /** First day. It lasts until the next one begins. */
  start: string;
  /** One of the --term colors of src/styles/global.css. */
  color: string;
}

const DICTATORSHIP = { name: "Dictadura", short: "Dictadura", color: "gray" };
const PERON = { name: "Juan Domingo Perón", short: "Perón", color: "cyan" };

/**
 * Every government since the first inflation of the charts, in 1944. Each
 * one has a different color from the ones before and after it, and warm
 * colors take turns with cold ones. The colors of the last four are not
 * used for anyone else.
 */
export const TERMS: readonly Term[] = [
  { ...DICTATORSHIP, start: "1943-06-04" },
  { ...PERON, start: "1946-06-04" },
  { ...DICTATORSHIP, start: "1955-09-21" },
  { name: "Arturo Frondizi", short: "Frondizi", start: "1958-05-01", color: "orange" },
  { name: "José María Guido", short: "Guido", start: "1962-03-29", color: "teal" },
  { name: "Arturo Illia", short: "Illia", start: "1963-10-12", color: "pink" },
  { ...DICTATORSHIP, start: "1966-06-28" },
  { name: "Cámpora y Lastiri", short: "Cámpora", start: "1973-05-25", color: "orange" },
  { ...PERON, start: "1973-10-12" },
  { name: "Isabel Perón", short: "Isabel", start: "1974-07-01", color: "pink" },
  { ...DICTATORSHIP, start: "1976-03-24" },
  { name: "Raúl Alfonsín", short: "Alfonsín", start: "1983-12-10", color: "red" },
  { name: "Carlos Menem", short: "Menem", start: "1989-07-08", color: "teal" },
  { name: "Fernando de la Rúa", short: "De la Rúa", start: "1999-12-10", color: "orange" },
  // Three presidents in twelve days, less than a pixel each in the charts.
  { name: "Puerta, Rodríguez Saá y Camaño", short: "", start: "2001-12-21", color: "pink" },
  { name: "Eduardo Duhalde", short: "Duhalde", start: "2002-01-02", color: "cyan" },
  { name: "Néstor Kirchner", short: "Kirchner", start: "2003-05-25", color: "red" },
  { name: "Cristina Fernández", short: "Cristina", start: "2007-12-10", color: "blue" },
  { name: "Mauricio Macri", short: "Macri", start: "2015-12-10", color: "yellow" },
  { name: "Alberto Fernández", short: "Alberto", start: "2019-12-10", color: "green" },
  { name: "Javier Milei", short: "Milei", start: "2023-12-10", color: "violet" },
];
