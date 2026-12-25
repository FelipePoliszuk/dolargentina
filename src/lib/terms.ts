// Who governed on the days of a chart.

import { TERMS, type Term } from "../data/terms";

/** The part of a term inside a chart. `to` is the first day after it. */
export interface ShownTerm extends Term {
  from: number;
  to: number;
}

/** The governments from a day until another, which is not included. */
export function termsBetween(start: number, end: number): ShownTerm[] {
  return TERMS.flatMap((term, i) => {
    const next = i + 1 < TERMS.length ? Date.parse(TERMS[i + 1].start) : Number.POSITIVE_INFINITY;
    const from = Math.max(Date.parse(term.start), start);
    const to = Math.min(next, end);
    return from < to ? [{ ...term, from, to }] : [];
  });
}
