import { describeRange, hasJavaIdentifierBoundaries, highlightEditorSearchMatch, isJavaIdentifier, replaceEditorSelection, revealEditorSelection } from "./workspace-code-editor.js";
import { batchReplacementParts, renderReplacePreview } from "./workspace-replace-preview.js";

function searchMatches(source, query, wholeIdentifier, scope) {
  const matches = [];
  if (!query || (wholeIdentifier && !isJavaIdentifier(query))) return matches;
  const end = scope?.end ?? source.length;
  for (let start = source.indexOf(query, scope?.start ?? 0); start !== -1 && start + query.length <= end;
    start = source.indexOf(query, start + query.length)) {
    if (!wholeIdentifier || hasJavaIdentifierBoundaries(source, start, start + query.length)) matches.push(start);
  }
  return matches;
}

export function enableCodeSearch(editor, readSelection) {
  const toolbar = document.querySelector("#find-in-code");
  const bar = document.querySelector("#code-search");
  const query = document.querySelector("#code-search-query");
  const wholeIdentifier = document.querySelector("#code-search-identifier");
  const inSelection = document.querySelector("#code-search-selection");
  const scopeStatus = document.querySelector("#code-search-scope-status");
  const review = document.querySelector("#code-search-review");
  const count = document.querySelector("#code-search-count");
  const prev = document.querySelector("#code-search-prev");
  const next = document.querySelector("#code-search-next");
  const close = document.querySelector("#code-search-close");
  const replaceToggle = document.querySelector("#code-replace-toggle");
  const replaceRow = document.querySelector("#code-replace");
  const replacement = document.querySelector("#code-replace-text");
  const replaceButton = document.querySelector("#code-replace-match");
  const replaceAllButton = document.querySelector("#code-replace-all");
  const replaceResult = document.querySelector("#code-replace-result");
  const preview = document.querySelector("#code-replace-preview");
  const previewContent = document.querySelector("#code-replace-preview-content");
  let matches = [];
  let active = -1;
  let matchedSource;
  let matchedQuery;
  let matchedWholeIdentifier;
  let scope;
  let scopeMessage = "";
  let needsReview = false;
  let selectionCandidate;
  let lastMatchSelection;
  let observedSource = editor.value;
  let pendingScopeEdit;
  const scopeUndo = [];
  const scopeRedo = [];

  function syncScope() {
    inSelection.checked = Boolean(scope);
    review.hidden = !needsReview;
    const label = scope ? "Selection: " + describeRange(editor.value, scope.start, scope.end).toLowerCase() : scopeMessage;
    if (scopeStatus.textContent !== label) scopeStatus.textContent = label;
  }

  function trackSource(inputType) {
    const source = editor.value;
    if (source === observedSource) return;
    const previous = observedSource;
    observedSource = source;
    selectionCandidate = undefined;
    lastMatchSelection = undefined;

    if (pendingScopeEdit?.before === previous && pendingScopeEdit.after === source) {
      scopeUndo.push(pendingScopeEdit);
      scopeRedo.length = 0;
      scope = pendingScopeEdit.scopeAfter;
      return;
    }

    const undoing = inputType === "historyUndo";
    const redoing = inputType === "historyRedo";
    const history = undoing ? scopeUndo : scopeRedo;
    const edit = history.at(-1);
    if ((undoing || redoing) && edit &&
        previous === (undoing ? edit.after : edit.before) && source === (undoing ? edit.before : edit.after)) {
      history.pop();
      (undoing ? scopeRedo : scopeUndo).push(edit);
      scope = undoing ? edit.scopeBefore : edit.scopeAfter;
      needsReview = false;
      scopeMessage = "";
      return;
    }
    if (!undoing && !redoing) scopeRedo.length = 0;
    if (!scope) return;
    scope = undefined;
    needsReview = true;
    scopeMessage = "Selection cleared because the code changed. Review the full match count before replacing all.";
  }

  function captureSelection() {
    const { value: source, selectionStart: start, selectionEnd: end } = editor;
    if (lastMatchSelection?.source === source && lastMatchSelection.start === start && lastMatchSelection.end === end) return;
    selectionCandidate = start < end ? { source, start, end } : undefined;
  }

  function syncReplace() {
    const identical = replacement.value === query.value;
    replaceButton.disabled = active < 0 || identical;
    replaceAllButton.disabled = !query.value || !matches.length || identical || needsReview;
    replaceAllButton.textContent = "Replace all (" + matches.length + ")";
    preview.hidden = replaceAllButton.disabled;
  }

  function exceedsBatchLimit(source, originalMatches, text, insert) {
    const updatedLength = source.length + originalMatches.length * (insert.length - text.length);
    return editor.maxLength >= 0 && updatedLength > editor.maxLength;
  }

  function syncPreview() {
    if (!preview.open || preview.hidden || replaceRow.hidden || bar.hidden) return;
    const insert = replacement.value;
    if (exceedsBatchLimit(matchedSource, matches, matchedQuery, insert)) {
      previewContent.textContent = "Replacement exceeds the code limit.";
      return;
    }
    renderReplacePreview(previewContent, matchedSource, matches, matchedQuery.length, insert);
  }

  function render() {
    syncScope();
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
    trackSource();
    const source = editor.value;
    const text = query.value;
    matchedSource = source;
    matchedQuery = text;
    matchedWholeIdentifier = wholeIdentifier.checked;
    matches = searchMatches(source, text, matchedWholeIdentifier, scope);
    replaceResult.textContent = "";
    active = -1;
    if (preferredStart !== undefined && !needsReview) {
      const outsideInsertion = (start) => !inserted || start >= inserted.end || start + text.length <= inserted.start;
      active = matches.findIndex((start) => start >= preferredStart && outsideInsertion(start));
      if (active < 0) active = matches.findIndex(outsideInsertion);
    }
    render();
    syncPreview();
  }

  function selectMatch(focus) {
    const start = matches[active];
    if (start === undefined) {
      if (focus) editor.focus({ preventScroll: true });
      return;
    }
    const end = start + query.value.length;
    lastMatchSelection = { source: editor.value, start, end };
    revealEditorSelection(editor, start, end, { focus });
    readSelection();
  }

  function openSearch() {
    if (!bar.hidden) {
      query.focus();
      query.select();
      return;
    }

    const start = editor.selectionStart;
    captureSelection();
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
    if (source !== matchedSource || text !== matchedQuery || wholeIdentifier.checked !== matchedWholeIdentifier ||
        source.slice(start, end) !== text) {
      findMatches();
      if (matches.length) count.textContent = "Code changed. Choose a match again.";
      return;
    }
    if (!applyReplacement(source, start, end, insert, count)) return;

    const insertedEnd = start + insert.length;
    findMatches(insertedEnd, insert ? { start, end: insertedEnd } : undefined);
    selectMatch(false);
  }

  function applyReplacement(source, start, end, insert, feedback) {
    const updated = source.slice(0, start) + insert + source.slice(end);
    if (editor.maxLength >= 0 && updated.length > editor.maxLength) {
      feedback.textContent = "Replacement exceeds the code limit.";
      return false;
    }
    if (scope) {
      pendingScopeEdit = {
        before: source,
        after: updated,
        scopeBefore: scope,
        scopeAfter: { start: scope.start, end: scope.end + updated.length - source.length },
      };
    }
    try {
      replaceEditorSelection(editor, start, end, insert);
    } finally {
      pendingScopeEdit = undefined;
    }
    if (editor.value === updated) return true;
    feedback.textContent = "Couldn’t replace the selected text.";
    return false;
  }

  function replaceAll() {
    if (replaceAllButton.disabled) return;
    const source = editor.value;
    const text = query.value;
    if (source !== matchedSource || text !== matchedQuery || wholeIdentifier.checked !== matchedWholeIdentifier) {
      findMatches(0);
      replaceResult.textContent = "Code or query changed. Review the match count and try again.";
      return;
    }

    const originalMatches = matches;
    const insert = replacement.value;
    if (!originalMatches.length || insert === text) return;
    if (exceedsBatchLimit(source, originalMatches, text, insert)) {
      replaceResult.textContent = "Replacement exceeds the code limit.";
      return;
    }
    const start = originalMatches[0];
    const end = originalMatches.at(-1) + text.length;
    const parts = batchReplacementParts(source, start, end, originalMatches, text.length, insert);
    const nextText = parts.map((part) => part.after).join("");
    if (!applyReplacement(source, start, end, nextText, replaceResult)) return;

    findMatches();
    const total = originalMatches.length;
    replaceResult.textContent = "Replaced " + total + (total === 1 ? " match." : " matches.");
  }

  toolbar.addEventListener("click", openSearch);
  close.addEventListener("click", closeSearch);
  prev.addEventListener("click", () => step(-1));
  next.addEventListener("click", () => step(1));
  replaceToggle.addEventListener("click", () => {
    replaceRow.hidden = !replaceRow.hidden;
    replaceToggle.setAttribute("aria-expanded", String(!replaceRow.hidden));
    if (!replaceRow.hidden) replacement.focus();
    syncPreview();
  });
  replaceButton.addEventListener("click", replaceMatch);
  replaceAllButton.addEventListener("click", replaceAll);
  replacement.addEventListener("input", () => {
    syncReplace();
    syncPreview();
  });
  preview.addEventListener("toggle", syncPreview);
  replacement.addEventListener("keydown", (event) => {
    if (event.key !== "Enter" || event.isComposing) return;
    event.preventDefault();
    replaceMatch();
  });
  query.addEventListener("input", () => {
    findMatches(0);
    selectMatch(false);
  });
  wholeIdentifier.addEventListener("change", () => {
    findMatches(matches[active] ?? 0);
    selectMatch(false);
  });
  inSelection.addEventListener("change", () => {
    trackSource();
    captureSelection();
    if (inSelection.checked && selectionCandidate?.source !== editor.value) {
      scopeMessage = "Select code in the editor before turning on Find in selection.";
      syncScope();
      return;
    }
    scope = inSelection.checked ? { start: selectionCandidate.start, end: selectionCandidate.end } : undefined;
    needsReview = false;
    scopeMessage = "";
    scopeUndo.length = scopeRedo.length = 0;
    findMatches(scope?.start ?? 0);
    selectMatch(false);
  });
  review.addEventListener("click", () => {
    needsReview = false;
    scopeMessage = "";
    findMatches(0);
    query.focus();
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
  const refreshMatches = (event) => {
    trackSource(event.inputType);
    if (!bar.hidden) findMatches(event.inputType === "historyRedo" ? undefined : matches[active] ?? 0);
  };
  editor.addEventListener("blur", captureSelection);
  editor.addEventListener("input", refreshMatches);
  editor.addEventListener("compositionend", refreshMatches);
  window.addEventListener("pageshow", () => {
    if (!bar.hidden) render();
  });
}
