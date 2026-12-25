import { formatNumber, parseAmount } from "../lib/format";
import { get } from "./dom";

/** Reads and writes an AmountField.astro. */
export function amountField(id: string) {
  const input = get<HTMLInputElement>(id);
  const prefix = get(`${id}-prefix`);
  const error = get(`${id}-error`);
  return {
    input,
    prefix,
    /** The amount, or null if there is none. Shows the error if the text is not an amount. */
    read(): { value: number | null; invalid: boolean } {
      const text = input.value.trim();
      const value = parseAmount(text);
      const invalid = text !== "" && value === null;
      if (invalid) input.setAttribute("aria-invalid", "true");
      else input.removeAttribute("aria-invalid");
      error.hidden = !invalid;
      return { value, invalid };
    },
    write(value: number | null) {
      input.value = value === null ? "" : formatNumber(value);
    },
  };
}
