/**
 * Tabs that follow the WAI-ARIA tabs pattern. A click selects a tab, and
 * the arrow keys, Home and End move between tabs and select them. Only
 * the selected tab is in the Tab order, so Tab goes on to its panel.
 *
 * The selected tab is kept in the URL hash (#monedas, #calculadora), so
 * a link or a reload opens the same tab. The first tab has no hash.
 */
export function setupTabs() {
  const tabs = [...document.querySelectorAll<HTMLButtonElement>('[role="tab"]')];
  const [first] = tabs;
  if (!first) return;

  const hashOf = (tab: HTMLButtonElement) => (tab === first ? "" : `#${tab.id.replace(/^tab-/, "")}`);
  const tabFor = (hash: string) => tabs.find((tab) => hash !== "" && hashOf(tab) === hash) ?? first;

  const select = (selected: HTMLButtonElement) => {
    for (const tab of tabs) {
      const active = tab === selected;
      tab.setAttribute("aria-selected", String(active));
      tab.tabIndex = active ? 0 : -1;
      const panel = document.getElementById(tab.getAttribute("aria-controls") ?? "");
      if (panel) panel.hidden = !active;
    }
    // replaceState, so the back button leaves the page instead of going
    // through every tab that was opened.
    if (location.hash !== hashOf(selected)) {
      history.replaceState(null, "", hashOf(selected) || location.pathname + location.search);
    }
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

  // Open the tab in the URL, and follow links to another tab.
  select(tabFor(location.hash));
  window.addEventListener("hashchange", () => select(tabFor(location.hash)));
}
