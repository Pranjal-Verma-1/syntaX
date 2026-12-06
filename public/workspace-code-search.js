import { highlightEditorSearchMatch, replaceEditorSelection, revealEditorSelection } from "./workspace-code-editor.js";

export function enableCodeSearch(editor, readSelection) {
  const toolbar = document.querySelector("#find-in-code");
  const bar = document.querySelector("#code-search");
  const query = document.querySelector("#code-search-query");
  const count = document.querySelector("#code-search-count");
  const prev = document.querySelector("#code-search-prev");
  const next = document.querySelector("#code-search-next");
  const close = document.querySelector("#code-search-close");
  const replaceToggle = document.querySelector("#code-replace-toggle");
  const replaceRow = document.querySelector("#code-replace");
  const replacement = document.querySelector("#code-replace-text");
  const replaceButton = document.querySelector("#code-replace-match");
  let matches = [];
  let active = -1;
  let matchedSource;
  let matchedQuery;

  function syncReplace() {
    replaceButton.disabled = active < 0 || replacement.value === query.value;
  }

  function render() {
    prev.disabled = next.disabled = matches.length === 0;
    syncReplace();
    const status = active >= 0 ? (active + 1) + " of " + matches.length
      : matches.length ? matches.length + (matches.length === 1 ? " match" : " matches")
      : query.value ? "No matches" : "";
    if (count.textContent !== status) count.textContent = status;
    const start = matches[active];
    highlightEditorSearchMatch(editor, start, start + query.value.length);
  }

  function findMatches(preferredStart, inserted) {
    const source = editor.value;
    const text = query.value;
    matchedSource = source;
    matchedQuery = text;
    matches = [];
    if (text) {
      for (let start = source.indexOf(text); start !== -1;
        start = source.indexOf(text, start + text.length)) {
        matches.push(start);
      }
    }
    active = -1;
    if (preferredStart !== undefined) {
      const outsideInsertion = (start) => !inserted || start >= inserted.end || start + text.length <= inserted.start;
      active = matches.findIndex((start) => start >= preferredStart && outsideInsertion(start));
      if (active < 0) active = matches.findIndex(outsideInsertion);
    }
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
    active = active < 0 ? (direction > 0 ? 0 : matches.length - 1)
      : (active + direction + matches.length) % matches.length;
    render();
    selectMatch(false);
  }

  function replaceMatch() {
    if (replaceButton.disabled) return;
    const source = editor.value;
    const text = query.value;
    const insert = replacement.value;
    const start = matches[active];
    const end = start + text.length;
    if (source !== matchedSource || text !== matchedQuery || source.slice(start, end) !== text) {
      findMatches();
      if (matches.length) count.textContent = "Code changed. Choose a match again.";
      return;
    }
    const updated = source.slice(0, start) + insert + source.slice(end);
    if (editor.maxLength >= 0 && updated.length > editor.maxLength) {
      count.textContent = "Replacement exceeds the code limit.";
      return;
    }

    replaceEditorSelection(editor, start, end, insert);
    if (editor.value !== updated) {
      count.textContent = "Couldn’t replace this match.";
      return;
    }

    const insertedEnd = start + insert.length;
    findMatches(insertedEnd, insert ? { start, end: insertedEnd } : undefined);
    selectMatch(false);
  }

  toolbar.addEventListener("click", openSearch);
  close.addEventListener("click", closeSearch);
  prev.addEventListener("click", () => step(-1));
  next.addEventListener("click", () => step(1));
  replaceToggle.addEventListener("click", () => {
    replaceRow.hidden = !replaceRow.hidden;
    replaceToggle.setAttribute("aria-expanded", String(!replaceRow.hidden));
    if (!replaceRow.hidden) replacement.focus();
  });
  replaceButton.addEventListener("click", replaceMatch);
  replacement.addEventListener("input", syncReplace);
  replacement.addEventListener("keydown", (event) => {
    if (event.key !== "Enter" || event.isComposing) return;
    event.preventDefault();
    replaceMatch();
  });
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
  window.addEventListener("pageshow", () => {
    if (!bar.hidden) render();
  });
}
