import type { Memory } from "../lib/rates";

const KEY = "monedapi";

/** Keeps the last answer of MonedAPI in the browser, for the next refresh or the next page. */
export const checkMemory: Memory = {
  read() {
    try {
      return JSON.parse(localStorage.getItem(KEY) ?? "null");
    } catch {
      return null;
    }
  },
  write(answer) {
    try {
      localStorage.setItem(KEY, JSON.stringify(answer));
    } catch {
      // The browser is full, or does not let the site keep anything.
    }
  },
};
