import { monthOf, type Month } from "../lib/chart";
import { get } from "./dom";

/** Reads and writes a MonthField.astro. Fills in its years, and chooses the month it starts with. */
export function monthField(id: string, firstYear: number, first: Month) {
  const month = get<HTMLSelectElement>(`${id}-month`);
  const year = get<HTMLSelectElement>(`${id}-year`);
  for (let option = Math.floor(monthOf(Date.now()) / 12); option >= firstYear; option--) {
    year.add(new Option(String(option)));
  }
  const write = (chosen: Month) => {
    month.value = String(chosen % 12);
    year.value = String(Math.floor(chosen / 12));
  };
  write(first);
  return {
    inputs: [month, year],
    read: (): Month => Number(year.value) * 12 + Number(month.value),
    write,
  };
}
