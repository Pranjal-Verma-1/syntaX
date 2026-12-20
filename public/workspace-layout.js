const narrow = matchMedia("(max-width: 799px)");
const tabs = [...document.querySelectorAll(".studio-tabs button[role=tab]")].filter(tab => tab instanceof HTMLButtonElement);
const panels = tabs.map(tab => document.getElementById(tab.getAttribute("aria-controls")));
let activePanel = panels[0];

export function showPanelFor(element) {
  const panel = panels.find(item => item.contains(element));
  if (!panel) return;
  const moveFocus = narrow.matches && activePanel !== panel && activePanel.contains(document.activeElement);
  activePanel = panel;
  document.body.dataset.pane = panel === panels[0] ? "code" : "assistant";
  tabs.forEach((tab, index) => {
    const active = panels[index] === panel;
    tab.setAttribute("aria-selected", String(active));
    tab.tabIndex = active ? 0 : -1;
    if (active && moveFocus) tab.focus({ preventScroll: true });
  });
}

export function setupWorkspaceLayout() {
  const body = /** @type {HTMLElement | null} */ (document.querySelector(".editor-body"));
  const divider = /** @type {HTMLElement | null | undefined} */ (body?.querySelector(".splitter"));
  const more = document.querySelector("#more-tools");
  const extras = /** @type {HTMLElement | null} */ (document.querySelector("#extra-tools"));
  if (!(body instanceof HTMLElement && divider instanceof HTMLElement &&
      more instanceof HTMLButtonElement && extras instanceof HTMLElement)) return;

  let preferredShare = 0.6;
  let share = preferredShare;
  let dragOffset = 0;

  function syncSize(fraction = preferredShare) {
    if (narrow.matches) return;
    const width = body.clientWidth - divider.offsetWidth;
    if (!width) return;
    const min = Math.min(.55, 360 / width);
    const max = Math.max(.55, 1 - 300 / width);
    share = Math.max(min, Math.min(max, fraction));
    body.style.setProperty("--code-width", share + "fr");
    body.style.setProperty("--assistant-width", (1 - share) + "fr");
    divider.setAttribute("aria-valuemin", String(Math.round(min * 100)));
    divider.setAttribute("aria-valuemax", String(Math.round(max * 100)));
    divider.setAttribute("aria-valuenow", String(Math.round(share * 100)));
    divider.setAttribute("aria-valuetext", Math.round(share * 100) + "% code editor");
  }
  function resizeTo(fraction) {
    syncSize(fraction);
    preferredShare = share;
  }
  new ResizeObserver(() => syncSize()).observe(body);
  divider.addEventListener("pointerdown", event => {
    if (event.button !== 0) return;
    dragOffset = event.clientX - divider.getBoundingClientRect().left;
    divider.setPointerCapture(event.pointerId);
    divider.focus();
    event.preventDefault();
  });
  divider.addEventListener("pointermove", event => {
    if (!divider.hasPointerCapture(event.pointerId)) return;
    resizeTo((event.clientX - body.getBoundingClientRect().left - dragOffset) /
      (body.clientWidth - divider.offsetWidth));
  });
  divider.addEventListener("keydown", event => {
    const targets = { ArrowLeft: share - .025, ArrowRight: share + .025, Home: 0, End: 1 };
    if (!Object.hasOwn(targets, event.key)) return;
    event.preventDefault();
    resizeTo(targets[event.key]);
  });

  function syncTabs() {
    panels.forEach((panel, index) => {
      if (narrow.matches) {
        panel.setAttribute("role", "tabpanel");
        panel.setAttribute("aria-labelledby", tabs[index].id);
      } else {
        panel.removeAttribute("role");
        panel.setAttribute("aria-labelledby", index ? "assistant-label" : "editor-heading");
      }
    });
    showPanelFor(panels.find(panel => panel.contains(document.activeElement)) || activePanel);
  }
  syncTabs();
  narrow.addEventListener("change", syncTabs);
  tabs.forEach((tab, index) => {
    tab.addEventListener("click", () => showPanelFor(panels[index]));
    tab.addEventListener("keydown", event => {
      const target = { ArrowLeft: 1 - index, ArrowRight: 1 - index, Home: 0, End: 1 }[event.key];
      if (target === undefined) return;
      event.preventDefault();
      showPanelFor(panels[target]);
      tabs[target].focus();
    });
  });

  function expand(open) {
    more.setAttribute("aria-expanded", String(open));
    extras.hidden = !open;
  }
  more.addEventListener("click", () => expand(extras.hidden));
  document.addEventListener("pointerdown", event => {
    if (!(event.target instanceof Node && more.parentElement.contains(event.target))) expand(false);
  });
  more.parentElement.addEventListener("focusout", event => {
    if (!(event.relatedTarget instanceof Node && more.parentElement.contains(event.relatedTarget))) expand(false);
  });
  more.parentElement.addEventListener("keydown", event => {
    if (event.key === "Escape" && !extras.hidden) {
      expand(false);
      more.focus();
      event.preventDefault();
    }
  });
  const viewport = window.visualViewport;
  function fitKeyboard() {
    if (narrow.matches && viewport?.scale === 1 && window.innerHeight - viewport.height > 90) {
      document.body.style.height = viewport.height + "px";
    } else {
      document.body.style.removeProperty("height");
    }
  }
  viewport?.addEventListener("resize", fitKeyboard);
  fitKeyboard();
}
