import { highlightEditorSearchMatch, revealEditorSelection } from "./workspace-code-editor.js";

export function enableCodeSearch(editor, readSelection) {
  const toolbar = document.querySelector("#find-in-code");
  const bar = document.querySelector("#code-search");
  const query = document.querySelector("#code-search-query");
  const count = document.querySelector("#code-search-count");
  const prev = document.querySelector("#code-search-prev");
  const next = document.querySelector("#code-search-next");
  const close = document.querySelector("#code-search-close");
  let matches = [];
  let active = 0;

  function render() {
    prev.disabled = next.disabled = matches.length === 0;
    const status = matches.length ? (active + 1) + " of " + matches.length
      : query.value ? "No matches" : "";
    if (count.textContent !== status) count.textContent = status;
    const start = matches[active];
    highlightEditorSearchMatch(editor, start, start + query.value.length);
  }

  function findMatches(preferredStart) {
    const text = query.value;
    matches = [];
    if (text) {
      for (let start = editor.value.indexOf(text); start !== -1;
        start = editor.value.indexOf(text, start + text.length)) {
        matches.push(start);
      }
    }
    const preferred = matches.findIndex((start) => start >= preferredStart);
    active = preferred < 0 ? 0 : preferred;
    render();
  }

  function selectMatch(focus) {
    const start = matches[active];
    if (start === undefined) {
      if (focus) editor.focus({ preventScroll: true });
      return;
    }
    revealEditorSelection(editor, start, start + query.value.length, { focus });
    readSelection();
  }

  function openSearch() {
    if (!bar.hidden) {
      query.focus();
      query.select();
      return;
    }

    const start = editor.selectionStart;
    const selected = editor.value.slice(start, editor.selectionEnd);
    const prefill = selected && !selected.includes("\n");
    if (prefill) query.value = selected;
    bar.hidden = false;
    toolbar.setAttribute("aria-expanded", "true");
    findMatches(prefill ? start : 0);
    query.focus();
    query.select();
    selectMatch(false);
  }

  function closeSearch() {
    bar.hidden = true;
    toolbar.setAttribute("aria-expanded", "false");
    highlightEditorSearchMatch(editor);
    selectMatch(true);
  }

  function step(direction) {
    if (!matches.length) return;
    active = (active + direction + matches.length) % matches.length;
    render();
    selectMatch(false);
  }

  toolbar.addEventListener("click", openSearch);
  close.addEventListener("click", closeSearch);
  prev.addEventListener("click", () => step(-1));
  next.addEventListener("click", () => step(1));
  query.addEventListener("input", () => {
    findMatches(0);
    selectMatch(false);
  });
  query.addEventListener("keydown", (event) => {
    if (event.key !== "Enter" || event.isComposing) return;
    event.preventDefault();
    step(event.shiftKey ? -1 : 1);
  });
  bar.addEventListener("keydown", (event) => {
    if (event.key !== "Escape" || event.isComposing) return;
    event.preventDefault();
    closeSearch();
  });
  editor.addEventListener("keydown", (event) => {
    if (event.isComposing) return;
    if ((event.metaKey || event.ctrlKey) && !event.altKey && !event.shiftKey && event.key.toLowerCase() === "f") {
      event.preventDefault();
      openSearch();
    } else if (event.key === "Escape" && !bar.hidden) {
      event.preventDefault();
      closeSearch();
    }
  });
  const refreshMatches = () => {
    if (!bar.hidden) findMatches(matches[active] ?? 0);
  };
  editor.addEventListener("input", refreshMatches);
  editor.addEventListener("compositionend", refreshMatches);
  window.addEventListener("pageshow", refreshMatches);
}
