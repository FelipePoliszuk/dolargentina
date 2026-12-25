/** Safari allows 100 changes of the URL in 30 seconds, and typing makes one per key. */
const URL_DELAY_MS = 400;

/** How the content of a tab uses the URL. Tabs are named as in it: "calculadora". */
export interface Tabs {
  /**
   * Calls `apply` with what follows the tab in the URL: "monto=100" in
   * #calculadora?monto=100, or an empty text. It does so now and every
   * time a link changes it.
   */
  onState(name: string, apply: (state: string) => void): void;
  /** Changes what follows the tab in the URL. */
  setState(name: string, state: string): void;
  /** Link that opens the tab with its state. */
  linkTo(name: string): string;
}

/**
 * Tabs that follow the WAI-ARIA tabs pattern. A click selects a tab, and
 * the arrow keys, Home and End move between tabs and select them. Only
 * the selected tab is in the Tab order, so Tab goes on to its panel.
 *
 * The selected tab is kept in the URL hash (#monedas, #graficos), so
 * a link or a reload opens the same tab. The first tab has no hash. Each
 * tab can add its own state after its name.
 */
export function setupTabs(): Tabs {
  const tabs = [...document.querySelectorAll<HTMLButtonElement>('[role="tab"]')];
  const [first] = tabs;
  const nameOf = (tab: HTMLButtonElement) => tab.id.replace(/^tab-/, "");
  const states = new Map<string, string>();
  const listeners = new Map<string, (state: string) => void>();
  let selected = first;
  let timer: number | undefined;

  const hashOf = (name: string) => {
    if (name === nameOf(first)) return "";
    const state = states.get(name);
    return state ? `#${name}?${state}` : `#${name}`;
  };

  // replaceState, so the back button leaves the page instead of going
  // through every tab that was opened.
  const updateUrl = () => {
    const hash = hashOf(nameOf(selected));
    if (location.hash !== hash) history.replaceState(null, "", hash || location.pathname + location.search);
  };

  const select = (tab: HTMLButtonElement) => {
    selected = tab;
    for (const item of tabs) {
      const active = item === tab;
      item.setAttribute("aria-selected", String(active));
      item.tabIndex = active ? 0 : -1;
      const panel = document.getElementById(item.getAttribute("aria-controls") ?? "");
      if (panel) panel.hidden = !active;
    }
    updateUrl();
  };

  /** Opens the tab in the URL and takes the state that follows it. */
  const followUrl = () => {
    const [name, state = ""] = location.hash.slice(1).split("?");
    const tab = tabs.find((item) => nameOf(item) === name) ?? first;
    states.set(nameOf(tab), state);
    select(tab);
    listeners.get(nameOf(tab))?.(state);
  };

  tabs.forEach((tab, index) => {
    tab.addEventListener("click", () => select(tab));

    tab.addEventListener("keydown", (event) => {
      const targets: Record<string, number> = {
        ArrowLeft: index - 1,
        ArrowRight: index + 1,
        Home: 0,
        End: tabs.length - 1,
      };
      if (!Object.hasOwn(targets, event.key)) return;
      event.preventDefault();
      const next = tabs.at(targets[event.key] % tabs.length);
      if (!next) return;
      select(next);
      next.focus();
    });
  });

  followUrl();
  window.addEventListener("hashchange", () => {
    followUrl();
    // The link that was followed may be in the panel that closed.
    selected.focus();
  });

  return {
    onState(name, apply) {
      listeners.set(name, apply);
      apply(states.get(name) ?? "");
    },
    setState(name, state) {
      states.set(name, state);
      window.clearTimeout(timer);
      timer = window.setTimeout(updateUrl, URL_DELAY_MS);
    },
    linkTo: (name) => new URL(hashOf(name) || location.pathname, location.href).href,
  };
}
