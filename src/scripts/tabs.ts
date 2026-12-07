const ACTIVE = ["bg-gray-100", "dark:bg-gray-600"];
const INACTIVE = ["bg-white", "dark:bg-gray-800"];

/** Shows the panel of the clicked tab button and hides the others. */
export function setupTabs() {
  const buttons = [...document.querySelectorAll<HTMLButtonElement>("[data-tab]")];

  const select = (selected: HTMLButtonElement) => {
    for (const button of buttons) {
      const active = button === selected;
      button.classList.remove(...(active ? INACTIVE : ACTIVE));
      button.classList.add(...(active ? ACTIVE : INACTIVE));
      const panel = document.getElementById(button.dataset.tab ?? "");
      panel?.classList.toggle("hidden", !active);
    }
  };

  for (const button of buttons) {
    button.addEventListener("click", () => select(button));
  }
}
