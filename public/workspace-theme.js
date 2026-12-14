// Parser-blocking in the workspace head so the first paint uses the saved theme.
(() => {
  const key = "syntax.workspace.theme";
  const root = document.documentElement;
  const systemDark = matchMedia("(prefers-color-scheme: dark)");
  const options = ["system", "light", "dark"];
  let preference = "system";
  try {
    const saved = localStorage.getItem(key);
    if (options.includes(saved)) preference = saved;
  } catch { /* Storage is optional. */ }

  function apply() {
    root.dataset.theme = preference === "system" ? (systemDark.matches ? "dark" : "light") : preference;
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta && location.pathname.startsWith("/workspace")) {
      meta.content = root.dataset.theme === "dark" ? "#101111" : "#f2f1ee";
    }
  }
  apply();
  systemDark.addEventListener("change", () => { if (preference === "system") apply(); });
  document.addEventListener("DOMContentLoaded", () => {
    const selector = document.getElementById("workspace-theme");
    if (!selector) return;
    selector.value = preference;
    selector.addEventListener("change", () => {
      preference = selector.value;
      apply();
      try { localStorage.setItem(key, preference); } catch { /* Keep the page choice. */ }
    });
  });
})();
