import { setupCopyLink } from "./copy-link";
import { get } from "./dom";

/** Wires a Result.astro, with the link that its button copies. Returns how to show a result. */
export function setupResult(id: string, link: () => string) {
  const output = get<HTMLOutputElement>(id);
  const explanation = get(`${id}-detail`);
  setupCopyLink(`${id}-link`, link);

  return (value: string, detail = "") => {
    output.textContent = value;
    // Long amounts use a smaller font so they fit on one line on phones.
    output.toggleAttribute("data-long", value.length > 13);
    explanation.textContent = detail;
  };
}
