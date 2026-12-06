import { enhanceCodeEditor, replaceEditorSelection, revealEditorSelection } from "./workspace-code-editor.js";
import { buggyLoop, javaLoopExamples } from "./java-loop-examples.js";

const form = document.querySelector("#workspace-form");
const editor = form.elements.code;
const sourceFilename = document.querySelector("#source-filename");
const javaFileInput = document.querySelector("#java-file-input");
const downloadButton = document.querySelector("#download-java-file");
const downloadName = document.querySelector("#download-name");
const downloadNameField = document.querySelector("#download-name-field");
const fileFeedback = document.querySelector("#editor-file-feedback");
const analyze = document.querySelector("#analyze-code");
const explainSelection = document.querySelector("#explain-selection");
const selectionDescription = document.querySelector("#selection-description");
const selectionLabel = document.querySelector("#analysis-selection");
const returnSelection = document.querySelector("#return-selection");
const staleSelectionRange = document.querySelector("#stale-selection-range");
const status = document.querySelector("#analysis-status");
const answer = document.querySelector("#analysis-answer");
const stale = document.querySelector("#analysis-stale");
const placeholder = document.querySelector("#analysis-placeholder");
const fix = document.querySelector("#analysis-fix");
const applyPreview = document.querySelector("#analysis-apply");
const applyButton = document.querySelector("#apply-fix");
const applyStatus = document.querySelector("#apply-status");
const editorFeedback = document.querySelector("#editor-fix-feedback");
const changedMessage = "Code changed. Analyze again to apply this fix.";
let lastAnalysis;
let selectedRange;
let editorRange;
let sourceFile;
let pendingEdit;
let appliedSource = null;
let applyError = "";

const javaExample = buggyLoop.source;
const requestedExample = javaLoopExamples.get(new URLSearchParams(window.location.search).get("example"));
if (requestedExample) {
  editor.value = requestedExample.source;
  showFilename("Main.java");
  form.elements.action.value = requestedExample.action;
}
let loadedSource = editor.value;
let fileChoice = 0;
enhanceCodeEditor(editor);

function showFilename(name, lineEnding = "\n") {
  sourceFile = { name, lineEnding };
  sourceFilename.textContent = name;
  sourceFilename.title = name;
  sourceFilename.hidden = !name;
}

function loadEditorSource(code, name, lineEnding) {
  const changed = editor.value !== code;
  if (changed && editor.value !== loadedSource &&
      !window.confirm(`Replace your edited code with ${name}?`)) return false;

  loadedSource = code;
  showFilename(name, lineEnding);
  fileFeedback.textContent = "";
  if (changed) {
    editor.value = code;
    editor.setSelectionRange(0, 0);
    editor.scrollTop = 0;
    editor.scrollLeft = 0;
    editor.dispatchEvent(new Event("input"));
  }
  syncDownload();
  editor.focus();
  return true;
}

function describeRange(code, start, end) {
  const first = code.slice(0, start).split("\n").length;
  const last = code.slice(0, end - 1).split("\n").length;
  return first === last ? `Line ${first}` : `Lines ${first}–${last}`;
}

function readSelection() {
  const { value: code, selectionStart: start, selectionEnd: end, selectionDirection: direction } = editor;
  editorRange = { code, start, end, direction };
  selectedRange = code.slice(start, end).trim() ? editorRange : null;
  explainSelection.disabled = !selectedRange;
  selectionDescription.textContent = selectedRange
    ? `${describeRange(code, start, end)} selected.`
    : "Select text in the editor.";
}

function readFocusedSelection() {
  if (document.activeElement === editor) readSelection();
}

function preserveSelection() {
  if (!editorRange || editorRange.code !== editor.value) return;
  const { start, end, direction } = editorRange;
  if (editor.selectionStart !== start || editor.selectionEnd !== end || editor.selectionDirection !== direction) {
    editor.setSelectionRange(start, end, direction);
  }
}

for (const event of ["selectionchange", "select", "focus", "pointerup"]) {
  editor.addEventListener(event, readFocusedSelection);
}
editor.addEventListener("keydown", (event) => {
  if (event.key === "Tab") readFocusedSelection();
});
explainSelection.addEventListener("pointerdown", preserveSelection);
explainSelection.addEventListener("focus", preserveSelection);
for (const control of [downloadButton, downloadName]) {
  control.addEventListener("pointerdown", preserveSelection);
  control.addEventListener("focus", preserveSelection);
}
window.addEventListener("pageshow", () => {
  readSelection();
  syncDownload();
});
readSelection();
syncDownload();

function syncDownload() {
  const hasCode = Boolean(editor.value.trim());
  downloadButton.disabled = !hasCode;
  downloadNameField.hidden = !hasCode || Boolean(sourceFile);
}

function draftFilename() {
  const name = downloadName.value.trim().replace(/[\\/:*?"<>|\u0000-\u001f]/g, "_") || "Main.java";
  return /\.java$/i.test(name) ? name : `${name}.java`;
}

downloadButton.addEventListener("click", () => {
  const code = editor.value;
  if (!code.trim()) return;
  preserveSelection();

  const exported = sourceFile?.lineEnding === "\r\n" ? code.replaceAll("\n", "\r\n") : code;
  const url = URL.createObjectURL(new Blob([exported], { type: "text/x-java-source;charset=utf-8" }));
  const link = document.createElement("a");
  link.href = url;
  link.download = sourceFile?.name ?? draftFilename();
  document.body.append(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 30_000);
});

downloadName.addEventListener("keydown", (event) => {
  if (event.key === "Enter" && !event.isComposing) {
    event.preventDefault();
    downloadButton.click();
  }
});

function uniqueEditStart(edit, source) {
  const { original, replacement } = edit ?? {};
  if (typeof original !== "string" || !original ||
      typeof replacement !== "string" || original === replacement ||
      replacement.includes("\r") ||
      source.length - original.length + replacement.length > editor.maxLength) return -1;

  const start = source.indexOf(original);
  return start === source.lastIndexOf(original) ? start : -1;
}

function updateApplyPreview(changedCode, changedAction) {
  const applied = appliedSource !== null;
  applyPreview.hidden = !pendingEdit || changedCode || changedAction || applied;
  editorFeedback.textContent = applied && editor.value === appliedSource ? "Fix applied" : "";
  if (pendingEdit && changedCode && editor.value !== appliedSource) {
    applyStatus.textContent = changedMessage;
  } else if (applied && !changedCode) {
    applyStatus.textContent = "Fix undone. Analyze again to apply a new fix.";
  } else {
    applyStatus.textContent = applyError;
  }
}

applyButton.addEventListener("click", () => {
  if (!lastAnalysis || !pendingEdit || appliedSource !== null) return;
  if (editor.value !== lastAnalysis.code || form.elements.action.value !== lastAnalysis.action) {
    markAnswer();
    return;
  }

  const start = uniqueEditStart(pendingEdit, editor.value);
  if (start < 0) return;
  const { original, replacement } = pendingEdit;
  const updated = editor.value.slice(0, start) + replacement + editor.value.slice(start + original.length);
  appliedSource = updated;
  applyError = "";
  replaceEditorSelection(editor, start, start + original.length, replacement);
  if (editor.value !== updated) {
    appliedSource = null;
    applyError = "This browser couldn’t apply the edit. You can copy the fix manually.";
  }
  markAnswer();
});

function updateSelectionLabel(changedCode) {
  const { code, selection } = lastAnalysis;
  selectionLabel.hidden = !selection;
  if (!selection) return;

  const label = describeRange(code, selection.start, selection.end);
  returnSelection.textContent = label;
  returnSelection.setAttribute("aria-label", `Return to selected code, ${label.toLowerCase().replace("–", " to ")}`);
  returnSelection.hidden = changedCode;
  staleSelectionRange.textContent = label;
  staleSelectionRange.hidden = !changedCode;
}

returnSelection.addEventListener("click", () => {
  if (!lastAnalysis?.selection || lastAnalysis.code !== editor.value) {
    markAnswer();
    return;
  }

  const { start, end } = lastAnalysis.selection;
  revealEditorSelection(editor, start, end);
  readSelection();
});

function markAnswer() {
  if (!lastAnalysis) return;
  const changedCode = lastAnalysis.code !== editor.value;
  const changedAction = lastAnalysis.action !== form.elements.action.value;
  stale.hidden = !changedCode && !changedAction;
  stale.textContent = changedCode ? "Answer for an earlier snippet" : "Answer for the previous action";
  updateApplyPreview(changedCode, changedAction);
  updateSelectionLabel(changedCode);
}

function setStatus(message, error = false) {
  status.textContent = message;
  status.toggleAttribute("data-error", error);
}

function appendProse(container, text) {
  if (!text.trim()) return;
  const paragraph = document.createElement("p");
  paragraph.textContent = text.trim();
  container.append(paragraph);
}

function appendCode(container, text, canCopy) {
  if (!text.trim()) return;
  const block = document.createElement("div");
  block.className = "analysis-code-block";

  if (canCopy) {
    const toolbar = document.createElement("div");
    toolbar.className = "analysis-code-toolbar";
    const feedback = document.createElement("span");
    feedback.setAttribute("role", "status");
    const button = document.createElement("button");
    button.type = "button";
    button.className = "button example-control";
    button.textContent = "Copy code";
    let copying = false;
    button.addEventListener("click", async () => {
      if (copying) return;
      copying = true;
      feedback.textContent = "";
      button.textContent = "Copy code";
      try {
        await navigator.clipboard.writeText(text);
        button.textContent = "Copied";
        feedback.textContent = "Code copied.";
      } catch {
        feedback.textContent = "Couldn’t copy. Select the code to copy it manually.";
      } finally {
        copying = false;
      }
    });
    toolbar.append(button, feedback);
    block.append(toolbar);
  }

  const pre = document.createElement("pre");
  pre.tabIndex = 0;
  pre.setAttribute("aria-label", "Code block");
  const code = document.createElement("code");
  code.textContent = text;
  pre.append(code);
  block.append(pre);
  container.append(block);
}

function renderAnalysisText(container, text, canCopy, isCorrection = false) {
  container.replaceChildren();
  const fences = /^ {0,3}(`{3,}|~{3,})[^\r\n]*\r?\n([\s\S]*?)^ {0,3}\1[ \t]*(?=\r?$)/gm;
  let end = 0;
  for (const match of text.matchAll(fences)) {
    appendProse(container, text.slice(end, match.index));
    appendCode(container, match[2].replace(/\r?\n$/, ""), canCopy);
    end = match.index + match[0].length;
  }

  // A correction may also contain plain source without Markdown fences.
  const hasSourceSyntax = /[;{}][ \t]*$|^[ \t]*(?:return|import|throw|def|class|for|if)\b[^\r\n]*[(:]|^[ \t]*[\w.$()[\]]+[ \t]*(?:===?|!==?|[<>]=?|[+*/-]?=)[ \t]*[\w.$()[\]]+[ \t]*$/m;
  if (end === 0 && isCorrection && hasSourceSyntax.test(text)) {
    appendCode(container, text, canCopy);
  } else {
    appendProse(container, text.slice(end));
  }
}

editor.addEventListener("input", () => {
  readSelection();
  syncDownload();
  if (editor.hasAttribute("aria-invalid")) {
    editor.removeAttribute("aria-invalid");
    setStatus("");
  }
  markAnswer();
});
form.addEventListener("change", markAnswer);
document.querySelector("#load-example").addEventListener("click", () => {
  if (loadEditorSource(javaExample, "Main.java")) fileChoice++;
});

document.querySelector("#open-java-file").addEventListener("click", () => {
  fileChoice++;
  javaFileInput.value = "";
  javaFileInput.click();
});
javaFileInput.addEventListener("change", async () => {
  const file = javaFileInput.files[0];
  if (!file) return;
  const choice = ++fileChoice;
  const limit = editor.maxLength;
  const tooLong = `This file exceeds the workspace limit of ${limit.toLocaleString("en-US")} characters.`;
  if (!/\.java$/i.test(file.name)) {
    fileFeedback.textContent = "Choose a .java file.";
    return;
  }
  // A UTF-8 character takes at most four bytes. Allow space for an optional BOM.
  if (file.size > limit * 4 + 3) {
    fileFeedback.textContent = tooLong;
    return;
  }

  let code;
  let lineEnding;
  try {
    const source = new TextDecoder("utf-8", { fatal: true }).decode(await file.arrayBuffer());
    lineEnding = source.match(/\r\n|[\r\n]/)?.[0] === "\r\n" ? "\r\n" : "\n";
    code = source.replace(/\r\n?/g, "\n");
    if (code.includes("\0")) throw new Error("Expected plain source text");
  } catch {
    if (choice === fileChoice) fileFeedback.textContent = "Couldn’t read this file. Choose a UTF-8 .java file.";
    return;
  }
  if (choice !== fileChoice) return;
  if (code.length > limit) {
    fileFeedback.textContent = tooLong;
    return;
  }

  loadEditorSource(code, file.name, lineEnding);
});

form.addEventListener("submit", (event) => {
  event.preventDefault();
  runAnalysis({ code: editor.value, action: form.elements.action.value });
});

explainSelection.addEventListener("click", () => {
  if (analyze.disabled || !selectedRange || selectedRange.code !== editor.value) return;
  preserveSelection();
  const { code, start, end } = selectedRange;
  form.elements.action.value = "explain";
  markAnswer();
  runAnalysis({ code, action: "explain", selection: { start, end } });
});

async function runAnalysis(submission) {
  if (analyze.disabled) return;
  if (!submission.code.trim()) {
    editor.setAttribute("aria-invalid", "true");
    setStatus("Enter code or load the Java example first.", true);
    editor.focus();
    return;
  }

  analyze.disabled = true;
  explainSelection.setAttribute("aria-disabled", "true");
  analyze.textContent = "Analyzing…";
  setStatus(submission.selection ? "Explaining the selected code." : "Analyzing the submitted snippet.");

  try {
    const response = await fetch("/api/analyze", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(submission),
    });
    const result = await response.json();
    if (!response.ok && typeof result.error === "string") {
      setStatus(result.error, true);
      return;
    }
    if (!response.ok || typeof result.summary !== "string" ||
        typeof result.explanation !== "string" || typeof result.correction !== "string") {
      throw new Error("Invalid analysis response");
    }

    lastAnalysis = submission;
    document.querySelector("#analysis-summary").textContent = result.summary;
    const canCopy = submission.action === "suggest-fix";
    pendingEdit = canCopy && uniqueEditStart(result.edit, submission.code) >= 0 ? result.edit : null;
    appliedSource = null;
    applyError = "";
    document.querySelector("#edit-before").textContent = pendingEdit?.original ?? "";
    document.querySelector("#edit-after").textContent = pendingEdit ? pendingEdit.replacement || "(remove)" : "";
    renderAnalysisText(document.querySelector("#analysis-explanation"), result.explanation, canCopy);
    const correction = document.querySelector("#analysis-correction");
    renderAnalysisText(correction, result.correction, canCopy, true);
    fix.hidden = !correction.childElementCount;
    placeholder.hidden = true;
    answer.hidden = false;
    markAnswer();
    setStatus("");
  } catch {
    setStatus("Analysis couldn’t load. Try again in a moment. Your code is still in the editor.", true);
  } finally {
    analyze.disabled = false;
    explainSelection.removeAttribute("aria-disabled");
    analyze.textContent = "Analyze code";
  }
}
