import { workspaceAuth } from "./account.js";
import { setupProjectSave } from "./project-save.js";
import { codeLanguages, earlyReturnExample, languageForFilename } from "./code-languages.js";
import { setupWorkspaceLayout, showPanelFor } from "./workspace-layout.js";
import { enableCodeSearch } from "./workspace-code-search.js";
import { changedLineGroups, renderWorkspaceChanges } from "./workspace-changes.js";
import { describeRange, enhanceCodeEditor, replaceEditorSelection, revealEditorSelection } from "./workspace-code-editor.js";
import { buggyLoop, javaExamples, missingSymbolExample, originalMarks } from "./java-examples.js";
import { consumeWorkspaceHandoff, readWorkspaceDraft, writeWorkspaceDraft } from "./workspace-draft.js";
import { compilerLineTargets } from "./compiler-line-targets.js";
import { isAnswerLanguage, readAnswerLanguage, saveAnswerLanguage } from "./answer-language.js";
import { setupWorkspaceUpdate } from "./workspace-update.js";

const form = document.querySelector("#workspace-form");
const editor = form.elements.code;
const sourceFilename = document.querySelector("#source-filename");
const viewChanges = document.querySelector("#view-changes");
const changesPanel = document.querySelector("#workspace-changes");
const changesTitle = document.querySelector("#workspace-changes-title");
const changesEmpty = document.querySelector("#workspace-changes-empty");
const changesList = document.querySelector("#workspace-changes-list");
const changesFeedback = document.querySelector("#workspace-changes-feedback");
const changesDisclosure = document.querySelector("#workspace-changes-disclosure");
const stopChange = document.querySelector("#stop-change-explanation");
const retryChange = document.querySelector("#retry-change-explanation");
const changeExplanationStatus = document.querySelector("#change-explanation-status");
const changeExplanation = document.querySelector("#change-explanation");
const changeExplanationTitle = document.querySelector("#change-explanation-title");
const changeLocationText = document.querySelector("#change-explanation-location-text");
const returnChangeLocation = document.querySelector("#return-change-location");
const editorReturnSlot = document.querySelector("#workspace-editor-return");
const backToExplanation = document.createElement("button");
backToExplanation.type = "button";
backToExplanation.className = "load-example workspace-change-return";
backToExplanation.textContent = "Back to explanation";
const changeExplanationStale = document.querySelector("#change-explanation-stale");
const changeExplanationSummary = document.querySelector("#change-explanation-summary");
const changeExplanationBody = document.querySelector("#change-explanation-body");
const draftPrompt = document.querySelector("#draft-prompt");
const draftQuestion = document.querySelector("#draft-question");
const sourceFileInput = document.querySelector("#java-file-input");
const downloadButton = document.querySelector("#download-java-file");
const downloadName = document.querySelector("#download-name");
const downloadNameField = document.querySelector("#download-name-field");
const fileFeedback = document.querySelector("#editor-file-feedback");
const loadExample = document.querySelector("#load-example");
const examplePicker = document.querySelector("#java-example-picker");
const codeLanguage = document.querySelector("#code-language");
const answerLanguage = document.querySelector("#answer-language");
const compilerErrorToggle = document.querySelector("#compiler-error-toggle");
const compilerErrorPanel = document.querySelector("#compiler-error-panel");
const compilerError = document.querySelector("#compiler-error");
const compilerErrorValidation = document.querySelector("#compiler-error-validation");
const compilerErrorFreshness = document.querySelector("#compiler-error-freshness");
const exampleCompilerOutput = document.querySelector("#example-compiler-output");
const compilerErrorLines = document.querySelector("#compiler-error-lines");
const analyze = document.querySelector("#analyze-code");
const stopAnalysis = document.querySelector("#stop-analysis");
const retryAnalysis = document.querySelector("#retry-analysis");
const explainSelection = document.querySelector("#explain-selection");
const selectionDescription = document.querySelector("#selection-description");
const selectionLabel = document.querySelector("#analysis-selection");
const returnSelection = document.querySelector("#return-selection");
const staleSelectionRange = document.querySelector("#stale-selection-range");
const status = document.querySelector("#analysis-status");
const connectionStatus = document.querySelector("#workspace-connection-status");
const connectionError = "Couldn’t connect. Check your connection and try again.";
const isOffline = () => navigator.onLine === false;
const answer = document.querySelector("#analysis-answer");
const answerSummary = document.querySelector("#analysis-summary");
const stale = document.querySelector("#analysis-stale");
const placeholder = document.querySelector("#analysis-placeholder");
const readyTitle = document.querySelector("#ready-title");
const readyHint = document.querySelector("#ready-hint");
const findingLabel = document.querySelector("#finding-label");
const findingLocation = document.querySelector("#finding-location");
let findingRange;
const fix = document.querySelector("#analysis-fix");
const applyPreview = document.querySelector("#analysis-apply");
const applyButton = document.querySelector("#apply-fix");
const applyStatus = document.querySelector("#apply-status");
const editorFeedback = document.querySelector("#editor-fix-feedback");
const changedMessage = "Code changed. Analyze again to apply this fix.";
const diagnosticChangedMessage = "Compiler error changed. Analyze again to apply this fix.";
let lastAnalysis;
let pendingChangeExplanation;
let pendingAnalysis;
let workspaceUpdate;
let displayedChangeExplanation;
let explanationReturn;
let selectionAnalysisBaseline;
let selectedRange;
let editorRange;
let sourceFile;
let activeProject;
let projectControls;
let projectDocumentVersion = 0;
let pendingEdit;
let bundledCompilerError;
let compilerErrorSnapshot;
let appliedSource = null;
let applyError = "";

function createRequestRetry(button, sync, announceReady) {
  let snapshot;
  let deadline = 0;
  let timer;
  let announceWhenReady = false;
  const remaining = () => Math.max(0, Math.ceil((deadline - Date.now()) / 1000));

  function tick() {
    clearTimeout(timer);
    if (!deadline) return;
    sync();
    if (remaining()) {
      timer = setTimeout(tick, Math.max(1, (deadline - Date.now()) % 1000 || 1000));
    } else {
      deadline = 0;
    }
  }

  function clear() {
    const previous = snapshot;
    snapshot = undefined;
    deadline = 0;
    announceWhenReady = false;
    clearTimeout(timer);
    return previous;
  }

  document.addEventListener("visibilitychange", tick);
  return {
    get snapshot() { return snapshot; },
    get waiting() { return remaining() > 0; },
    clear,
    remember(next, response, result) {
      clear();
      snapshot = next;
      const seconds = result?.retryAfterSeconds;
      if (response?.status === 429 && Number.isSafeInteger(seconds) && seconds > 0 &&
          seconds <= (8.64e15 - Date.now()) / 1000) {
        deadline = Date.now() + seconds * 1000;
        announceWhenReady = true;
        timer = setTimeout(tick, 1000);
      }
    },
    label(ready) {
      const seconds = remaining();
      const label = seconds ? `Retry in ${seconds}s` : ready;
      if (button.textContent !== label) button.textContent = label;
      if (announceWhenReady && !seconds && !button.disabled && !button.hidden) {
        announceWhenReady = false;
        announceReady();
      }
    },
  };
}

const analysisRetry = createRequestRetry(retryAnalysis, syncAnalysisRetry, () => {
  if (!retryAnalysis.hidden) setStatus(status.textContent + " Retry is available.", true);
});
const changeRetry = createRequestRetry(retryChange, syncChangeRetry, () => {
  if (!retryChange.hidden) setChangeExplanationStatus(changeExplanationStatus.textContent + " Retry is available.");
});

function readAnalysisResponse(response) {
  return response.json().catch(() => null);
}

function requestError(result, fallback) {
  return typeof result?.error === "string" && result.error.trim() ? result.error : fallback;
}

function exampleFile(example) {
  return { name: example.filename, origin: "example", lineEnding: "\n" };
}
const params = new URLSearchParams(window.location.search);
const examples = new Map(javaExamples).set(earlyReturnExample.id, earlyReturnExample);
const requestedExample = examples.get(params.get("example"));
const linkedLanguage = params.get("language");
answerLanguage.value = readAnswerLanguage() ?? "en";
if (requestedExample && isAnswerLanguage(linkedLanguage)) {
  answerLanguage.value = linkedLanguage;
}
answerLanguage.addEventListener("change", () => saveAnswerLanguage(answerLanguage.value));

const pastedHandoff = requestedExample ? null : consumeWorkspaceHandoff();
if (requestedExample) {
  editor.value = requestedExample.source;
  showSourceFile(exampleFile(requestedExample));
  form.elements.action.value = requestedExample.action;
  if (requestedExample.diagnostic) setBundledCompilerError(requestedExample.diagnostic, editor.value);
} else if (pastedHandoff) {
  editor.value = pastedHandoff.code;
  showSourceFile(pastedHandoff);
  form.elements.action.value = "explain";
  if (pastedHandoff.language) answerLanguage.value = pastedHandoff.language;
}
let loadedSource = editor.value;
let documentBaseline = { code: loadedSource, kind: "open" };
let fileChoice = 0;
let savedDraft = readWorkspaceDraft(editor.maxLength);
let draftAttached = Boolean(pastedHandoff);
let draftReplacementDeclined = false;
const renderHighlighting = enhanceCodeEditor(editor, () => codeLanguage.value);
syncLanguageControls();
setupWorkspaceLayout();
syncDraftPrompt();
syncCompilerError();

function acceptsCompilerError(action) {
  return action === "find-bug" || action === "suggest-fix";
}

function diagnosticFor(action) {
  return acceptsCompilerError(action) && compilerError.value.trim() && !compilerErrorIsStale()
    ? compilerError.value : undefined;
}

function compilerErrorIsStale() {
  return compilerErrorSnapshot && (editor.value !== compilerErrorSnapshot.code || codeLanguage.value !== compilerErrorSnapshot.language);
}

function syncCompilerErrorFreshness() {
  const kind = codeLanguage.value === "python" ? "Traceback" : "Compiler output";
  const message = compilerErrorIsStale()
    ? kind + " may be out of date. The next analysis will use only the current code."
    : "";
  if (compilerErrorFreshness.textContent !== message) compilerErrorFreshness.textContent = message;
}

function syncCompilerError() {
  compilerErrorToggle.hidden = !acceptsCompilerError(form.elements.action.value);
  compilerErrorPanel.hidden = compilerErrorToggle.hidden ||
    compilerErrorToggle.getAttribute("aria-expanded") !== "true";
  syncCompilerErrorFreshness();
  syncCompilerErrorLines();
}

function syncCompilerErrorLines() {
  compilerErrorLines.replaceChildren();
  compilerErrorLines.hidden = true;
  if (compilerErrorPanel.hidden || !compilerError.value || !editor.value) return;

  const targets = currentCompilerLineTargets();
  for (const [line, target] of targets) {
    const button = document.createElement("button");
    button.type = "button";
    button.className = "button example-control";
    button.textContent = "Go to line " + line;
    if (target.identifier) {
      button.setAttribute("aria-label", button.textContent + ", select " + target.identifier);
    }
    button.addEventListener("click", () => {
      const current = currentCompilerLineTargets().get(line);
      if (!current) return;
      showPanelFor(editor);
      revealEditorSelection(editor, current.start, current.end);
      readSelection();
    });
    compilerErrorLines.append(button);
  }
  compilerErrorLines.hidden = !targets.size;
}

function currentCompilerLineTargets() {
  return compilerLineTargets(editor.value, sourceFile?.name ?? draftFilename(), compilerError.value, codeLanguage.value);
}

function validateCompilerError() {
  const showsExample = bundledCompilerError === compilerError.value;
  exampleCompilerOutput.hidden = !showsExample;
  compilerError.setAttribute("aria-describedby", showsExample
    ? "example-compiler-output compiler-error-help compiler-error-validation compiler-error-freshness"
    : "compiler-error-help compiler-error-validation compiler-error-freshness");
  const valid = compilerError.value.length <= Number(compilerError.dataset.limit);
  if (valid) compilerError.removeAttribute("aria-invalid");
  else compilerError.setAttribute("aria-invalid", "true");
  compilerErrorValidation.textContent = valid ? "" : "Use up to 4,000 characters for the diagnostic.";
  return valid;
}

function diagnosticChanged(analysis) {
  return analysis.diagnostic !== diagnosticFor(form.elements.action.value);
}

function analysisInputChanged(analysis) {
  return analysis.codeLanguage !== codeLanguage.value || analysis.code !== editor.value || diagnosticChanged(analysis);
}

function syncLanguageControls() {
  const { extension, label } = codeLanguages[codeLanguage.value];
  document.querySelector(".untitled").textContent = "Untitled" + extension;
  editor.placeholder = "Paste or type your " + label + " code…";
  const suffix = sourceFile ? sourceFile.name.slice(sourceFile.name.lastIndexOf(".")) : extension;
  downloadButton.title = "Download " + suffix;
  downloadButton.setAttribute("aria-label", downloadButton.title);
  const python = codeLanguage.value === "python";
  compilerErrorToggle.textContent = python ? "Add traceback" : "Add compiler error";
  document.querySelector('label[for="compiler-error"]').textContent = python ? "Python traceback (optional)" : "Compiler error (optional)";
}

codeLanguage.addEventListener("change", () => {
  const { defaultName, extension } = codeLanguages[codeLanguage.value];
  if (!sourceFile) {
    downloadName.value = Object.values(codeLanguages).some(language => language.defaultName === downloadName.value)
      ? defaultName : downloadName.value.replace(/\.(?:py|java)$/i, "") + extension;
  }
  clearExplanationReturn();
  syncLanguageControls();
  renderHighlighting();
  syncCompilerError();
  syncChanges();
  markAnswer();
  if (editor.value.trim()) saveEditorDraft({ metadataChanged: true });
});

function showSourceFile(file) {
  projectDocumentVersion++;
  activeProject = file.project;
  codeLanguage.value = file.codeLanguage ?? languageForFilename(file.name);
  const { origin, lineEnding } = file;
  const name = origin === "paste" ? "" : file.name;
  sourceFile = name ? { name, origin, lineEnding } : undefined;
  sourceFilename.textContent = name;
  sourceFilename.title = name;
  document.querySelector("#eol-status").textContent = lineEnding === "\r\n" ? "CRLF" : "LF";
  sourceFilename.hidden = !name;
  if (!sourceFile) downloadName.value = file.name;
}

function setBundledCompilerError(diagnostic, code) {
  bundledCompilerError = diagnostic;
  compilerError.value = diagnostic ?? "";
  compilerErrorSnapshot = compilerError.value.trim() ? { code, language: codeLanguage.value } : undefined;
  validateCompilerError();
  compilerErrorToggle.setAttribute("aria-expanded", String(diagnostic !== undefined));
}

function loadEditorSource(code, file, { restoring = false, action, diagnostic } = {}) {
  const changed = editor.value !== code;
  const replacingDiagnostic = diagnostic !== undefined && diagnostic !== compilerError.value;
  if ((changed || replacingDiagnostic) && editor.value !== loadedSource &&
      !window.confirm(`Replace your edited code with ${file.name}?`)) return false;

  clearExplanationReturn();
  const resetDiagnostic = diagnostic !== undefined || changed || file.name !== sourceFile?.name ||
    file.origin !== sourceFile?.origin || file.lineEnding !== sourceFile?.lineEnding ||
    codeLanguage.value !== (file.codeLanguage ?? languageForFilename(file.name));
  draftAttached = restoring;
  draftReplacementDeclined = false;
  loadedSource = code;
  setDraftSaveProtection(false);
  documentBaseline = restoring ? file.baseline ?? { code, kind: "restore" } : { code, kind: "open" };
  showSourceFile(file);
  if (resetDiagnostic) setBundledCompilerError(diagnostic, code);
  syncLanguageControls();
  if (action) form.elements.action.value = action;
  fileFeedback.textContent = "";
  if (changed) {
    editor.value = code;
    editor.setSelectionRange(0, 0);
    editor.scrollTop = 0;
    editor.scrollLeft = 0;
    editor.dispatchEvent(new Event("input"));
  } else {
    renderHighlighting();
    if (restoring) saveEditorDraft();
    syncChanges();
  }
  syncCompilerError();
  syncDownload();
  syncDraftPrompt();
  markAnswer();
  updateReadyMessage();
  projectControls?.sync();
  editor.focus();
  return true;
}

function syncDraftPrompt() {
  draftPrompt.hidden = !savedDraft || draftAttached || Boolean(requestedExample);
  draftQuestion.textContent = savedDraft ? `Restore ${savedDraft.name}?` : "";
}

function warnAboutUnsavedDraft(event) {
  event.preventDefault();
  event.returnValue = true;
}

function setDraftSaveProtection(needsProtection) {
  if (needsProtection) window.addEventListener("beforeunload", warnAboutUnsavedDraft);
  else window.removeEventListener("beforeunload", warnAboutUnsavedDraft);
}

function saveEditorDraft({ forReload = false, metadataChanged = false } = {}) {
  const code = editor.value;
  if (!metadataChanged && !draftAttached && code === loadedSource && !(forReload && sourceFile?.origin === "import")) {
    setDraftSaveProtection(false);
    return true;
  }

  const file = sourceFile ?? { name: draftFilename(), origin: "paste", lineEnding: "\n" };
  const next = code.trim() ? {
    project: activeProject, code, codeLanguage: codeLanguage.value, name: file.name, origin: file.origin, lineEnding: file.lineEnding, baseline: documentBaseline,
  } : null;
  if (!draftAttached && savedDraft && !sameDraft(next, savedDraft)) {
    if (draftReplacementDeclined) {
      setDraftSaveProtection(true);
      return false;
    }
    if (!window.confirm(`Replace the saved draft ${savedDraft.name} with your current edits?`)) {
      draftReplacementDeclined = true;
      setDraftSaveProtection(true);
      fileFeedback.textContent = "Your previous draft is kept. These edits aren’t saved.";
      return false;
    }
  }

  draftAttached = true;
  const saved = writeWorkspaceDraft(next);
  setDraftSaveProtection(!saved);
  const storageMessage = "This tab couldn’t save your draft. Download your code to keep a copy.";
  if (saved) {
    savedDraft = next;
    if (fileFeedback.textContent === storageMessage) fileFeedback.textContent = "";
  } else {
    fileFeedback.textContent = storageMessage;
  }
  syncDraftPrompt();
  return saved;
}

function sameDraft(a, b) {
  return a?.project?.id === b?.project?.id && a?.project?.uid === b?.project?.uid && a?.project?.updateTime === b?.project?.updateTime &&
    a?.code === b?.code && a?.codeLanguage === b?.codeLanguage && a?.name === b?.name &&
    a?.origin === b?.origin && a?.lineEnding === b?.lineEnding &&
    a?.baseline?.code === b?.baseline?.code && a?.baseline?.kind === b?.baseline?.kind;
}

document.querySelector("#restore-draft").addEventListener("click", () => {
  if (savedDraft && loadEditorSource(savedDraft.code, savedDraft, { restoring: true })) fileChoice++;
});

document.querySelector("#discard-draft").addEventListener("click", () => {
  if (!writeWorkspaceDraft(null)) {
    fileFeedback.textContent = "Couldn’t discard the saved draft in this browser.";
    return;
  }
  savedDraft = null;
  draftReplacementDeclined = false;
  syncDraftPrompt();
  editor.focus();
});

function updateReadyMessage() {
  if (placeholder.hidden) return;
  const hasCode = Boolean(editor.value.trim());
  const name = sourceFile?.name || "Your snippet";
  const title = hasCode ? name + " is ready" : "Ready when you are.";
  let hint = "Paste code or open a Java or Python file to begin.";
  if (selectedRange) {
    const { code, start, end } = selectedRange;
    const count = code.slice(start, end).replace(/\n$/, "").split("\n").length;
    hint = count + (count === 1 ? " line selected" : " lines selected") + " · Choose Explain selection in the editor.";
  } else if (hasCode) {
    hint = "Choose a mode below, then select Analyze code.";
  }
  if (readyTitle.textContent !== title) readyTitle.textContent = title;
  if (readyHint.textContent !== hint) readyHint.textContent = hint;
}

function readSelection() {
  const { value: code, selectionStart: start, selectionEnd: end, selectionDirection: direction } = editor;
  editorRange = { code, start, end, direction };
  selectedRange = code.slice(start, end).trim() ? editorRange : null;
  updateReadyMessage();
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
for (const control of [downloadButton, downloadName, viewChanges]) {
  control.addEventListener("pointerdown", preserveSelection);
  control.addEventListener("focus", preserveSelection);
}
window.addEventListener("pageshow", (event) => {
  if (event.persisted) {
    const current = readWorkspaceDraft(editor.maxLength);
    if (!sameDraft(current, savedDraft)) {
      savedDraft = current;
      draftAttached = false;
      draftReplacementDeclined = false;
      syncDraftPrompt();
    }
  }
  readSelection();
  syncDownload();
});
if (pastedHandoff?.selection && editor.value === pastedHandoff.code) {
  const { start, end } = pastedHandoff.selection;
  revealEditorSelection(editor, start, end);
}
readSelection();
syncDownload();
enableCodeSearch(editor, readSelection);

function syncChanges() {
  syncChangeExplanation();
  if (changesPanel.hidden) return;
  const baseline = documentBaseline;
  const source = editor.value;
  const groups = changedLineGroups(baseline.code, source);
  changesTitle.textContent = baseline.kind === "restore" ? "Changes since restore" : "Changes since opening";
  changesEmpty.hidden = groups.length > 0;
  changesDisclosure.hidden = !groups.length;
  changesList.hidden = !groups.length;
  changesFeedback.textContent = "";
  renderWorkspaceChanges(changesList, groups, {
    revert: (group, index) => revertWorkspaceChange(baseline, source, group, index),
    explain: (group, index, button) => explainWorkspaceChange(baseline, source, group, index, button),
  });
  syncChangeButtons();
  mountExplanationReturn();
}

function syncChangeButtons() {
  for (const button of changesList.querySelectorAll("[data-explain-change]")) {
    button.disabled = isOffline();
  }
}

function focusNextChange(index) {
  const next = changesList.querySelectorAll("[data-revert-change]")[index] ?? changesTitle;
  next.focus();
}

function isCurrentChange(change) {
  return change.codeLanguage === codeLanguage.value && change.baseline === documentBaseline && change.source === editor.value;
}

function setChangeExplanationStatus(message) {
  changeExplanationStatus.hidden = !message;
  changeExplanationStatus.textContent = message;
}

function syncChangeExplanation() {
  if (pendingChangeExplanation && !isCurrentChange(pendingChangeExplanation)) {
    const request = pendingChangeExplanation;
    pendingChangeExplanation = undefined;
    request.controller.abort();
    setChangeExplanationStatus("");
  }
  if (displayedChangeExplanation) {
    const current = isCurrentChange(displayedChangeExplanation);
    const { selection, location } = displayedChangeExplanation;
    changeExplanationStale.hidden = current;
    returnChangeLocation.hidden = !current;
    returnChangeLocation.textContent = current ? (selection ? location : "View deleted lines") : "";
    if (selection) returnChangeLocation.setAttribute("aria-label", "Return to changed code, " + location.replace("–", " to "));
    else returnChangeLocation.removeAttribute("aria-label");
    changeLocationText.textContent = !current || !selection ? location : "";
    followUpChangeLocation.hidden = !current;
  }
  if (explanationReturn && !hasCurrentExplanationReturn()) clearExplanationReturn();
  stopChange.hidden = !pendingChangeExplanation;
  syncChangeRetry();
  syncAnalysisControls();
  syncFollowUp();
}

function syncChangeRetry() {
  retryChange.hidden = Boolean(pendingChangeExplanation) || !changeRetry.snapshot || !isCurrentChange(changeRetry.snapshot);
  retryChange.disabled = isOffline() || changeRetry.waiting;
  changeRetry.label("Retry change explanation");
}

function changeLineLabel({ startLine, endLine }) {
  return startLine === endLine ? "line " + startLine : "lines " + startLine + "–" + endLine;
}

function explainWorkspaceChange(baseline, source, { explanation, selection }, index, button) {
  const request = { baseline, source, codeLanguage: codeLanguage.value };
  if (!isCurrentChange(request)) {
    syncChanges();
    changesFeedback.textContent = "Code or baseline changed. Review the refreshed diff.";
    focusNextChange(index);
    return;
  }
  const filename = sourceFile?.name ?? draftFilename();
  const submission = { action: "explain-change", codeLanguage: codeLanguage.value, language: answerLanguage.value, change: explanation };
  const { before, after } = explanation;
  const lines = after.endLine < after.startLine ? "original " + changeLineLabel(before) : changeLineLabel(after);
  startChangeExplanation({ ...request, filename, submission, index, selection, lines }, button);
}

async function startChangeExplanation(snapshot, button) {
  if (isOffline() || !isCurrentChange(snapshot)) return;
  const focusStop = document.activeElement === button;
  pendingChangeExplanation?.controller.abort();
  const request = { ...snapshot, controller: new AbortController() };
  const { baseline, source, index, selection, filename, lines, submission } = request;
  showPanelFor(stopChange);
  pendingChangeExplanation = request;
  changeRetry.clear();
  if (analysisRetry.clear()) setStatus("");
  clearExplanationReturn();
  cancelPendingFollowUps();
  setChangeExplanationStatus("Explaining change in " + filename + "…");
  syncChangeExplanation();
  if (focusStop) stopChange.focus();
  try {
    const response = await postAnalysis(submission, request.controller);
    const result = await readAnalysisResponse(response);
    if (pendingChangeExplanation !== request || !isCurrentChange(request)) return;
    if (!response.ok || typeof result?.explanation !== "string" || !result.explanation.trim()) {
      changeRetry.remember(snapshot, response, result);
      setChangeExplanationStatus(requestError(result, "Couldn’t explain this change. Try again."));
      return;
    }

    clearExplanationReturn();
    displayedChangeExplanation = { baseline, source, codeLanguage: submission.codeLanguage, index, selection, location: filename + " · " + lines };
    changeExplanationSummary.textContent = typeof result.summary === "string" ? result.summary : "";
    changeExplanationSummary.hidden = !changeExplanationSummary.textContent;
    diffFollowUp.reset({
      submission: { ...submission, filename },
      answer: { summary: changeExplanationSummary.textContent, explanation: result.explanation, correction: "" },
      isCurrent: () => isCurrentChange(request),
    });
    rememberAnalysis(filename, submission, result);
    renderAnalysisText(changeExplanationBody, result.explanation, false);
    changeExplanation.hidden = false;
    syncChangeExplanation();
    placeholder.hidden = true;
    setChangeExplanationStatus("");
    if (document.activeElement === stopChange) changeExplanationTitle.focus();
  } catch {
    if (pendingChangeExplanation === request && isCurrentChange(request)) {
      changeRetry.remember(snapshot);
      setChangeExplanationStatus(isOffline() ? "" : connectionError);
    }
  } finally {
    if (pendingChangeExplanation === request) {
      pendingChangeExplanation = undefined;
      const restoreFocus = document.activeElement === stopChange;
      if (!isCurrentChange(request)) setChangeExplanationStatus("");
      syncChangeExplanation();
      if (restoreFocus) {
        const originalButton = button?.isConnected && !button.hidden && !changesPanel.hidden ? button : viewChanges;
        (!retryChange.hidden && !retryChange.disabled ? retryChange : originalButton).focus();
      }
    }
  }
}

stopChange.addEventListener("click", () => {
  const request = pendingChangeExplanation;
  if (!request) return;
  pendingChangeExplanation = undefined;
  changeRetry.remember(request);
  request.controller.abort();
  setChangeExplanationStatus("Analysis stopped");
  syncChangeExplanation();
  if (!retryChange.hidden) retryChange.focus();
});

retryChange.addEventListener("click", () => {
  if (!pendingChangeExplanation && !changeRetry.waiting && changeRetry.snapshot) {
    startChangeExplanation(changeRetry.snapshot, retryChange);
  }
});

function revertWorkspaceChange(baseline, source, { start, end, replacement }, index) {
  if (baseline !== documentBaseline || source !== editor.value) {
    syncChanges();
    changesFeedback.textContent = "Code or baseline changed. Review the refreshed diff.";
    focusNextChange(index);
    return;
  }

  const updated = source.slice(0, start) + replacement + source.slice(end);
  if (updated.length > editor.maxLength) {
    changesFeedback.textContent = "Reverting this change would exceed the code limit.";
    return;
  }
  replaceEditorSelection(editor, start, end, replacement);
  changesFeedback.textContent = editor.value === updated ? "Change reverted." : "Couldn’t revert this change.";
  focusNextChange(index);
}

function showWorkspaceChanges(show) {
  changesPanel.hidden = !show;
  viewChanges.setAttribute("aria-expanded", String(show));
  syncChanges();
}

viewChanges.addEventListener("click", () => {
  showWorkspaceChanges(changesPanel.hidden);
  const trigger = document.querySelector("#more-tools");
  (changesPanel.hidden ? trigger : changesTitle).focus();
});

function hasCurrentExplanationReturn() {
  return explanationReturn?.isCurrent();
}

function clearExplanationReturn() {
  explanationReturn = undefined;
  backToExplanation.remove();
  editorReturnSlot.hidden = true;
}

function mountExplanationReturn() {
  if (!hasCurrentExplanationReturn()) return;
  const { deletedGroupIndex } = explanationReturn;
  const besideEditor = deletedGroupIndex === undefined;
  const destination = besideEditor ? editorReturnSlot
    : changesList.children[deletedGroupIndex]?.querySelector(".workspace-change-actions");
  if (destination && backToExplanation.parentElement !== destination) destination.append(backToExplanation);
  editorReturnSlot.hidden = !besideEditor;
}

function jumpToEditorSelection({ start, end }, target) {
  showPanelFor(editor);
  explanationReturn = target;
  mountExplanationReturn();
  revealEditorSelection(editor, start, end);
  readSelection();
}

function jumpToChange(origin, revealOrigin) {
  const change = displayedChangeExplanation;
  const isCurrent = () => change === displayedChangeExplanation && isCurrentChange(change);
  if (!change || !isCurrent()) {
    syncChangeExplanation();
    return;
  }
  if (change.selection) {
    jumpToEditorSelection(change.selection, { origin, revealOrigin, isCurrent });
    return;
  }
  explanationReturn = { origin, revealOrigin, isCurrent, deletedGroupIndex: change.index };
  showPanelFor(editor);
  showWorkspaceChanges(true);
  const group = changesList.children[change.index];
  if (group) {
    group.focus({ preventScroll: true });
    group.scrollIntoView({ block: "start", inline: "nearest", behavior: "instant" });
  }
}

returnChangeLocation.addEventListener("click", () => jumpToChange(returnChangeLocation));
backToExplanation.addEventListener("click", () => {
  if (!hasCurrentExplanationReturn()) {
    clearExplanationReturn();
    return;
  }
  const { origin, revealOrigin } = explanationReturn;
  clearExplanationReturn();
  showPanelFor(origin);
  revealOrigin?.();
  origin.focus({ preventScroll: true });
  origin.scrollIntoView({ block: "center", inline: "nearest", behavior: "instant" });
});

function syncDownload() {
  const hasCode = Boolean(editor.value.trim());
  downloadButton.disabled = !hasCode;
  downloadNameField.hidden = !hasCode || Boolean(sourceFile);
}

function draftFilename() {
  const { defaultName, extension } = codeLanguages[codeLanguage.value];
  const name = downloadName.value.trim().replace(/[\\/:*?"<>|\u0000-\u001f]/g, "_") || defaultName;
  return name.toLowerCase().endsWith(extension) ? name : name + extension;
}

downloadButton.addEventListener("click", () => {
  const code = editor.value;
  if (!code.trim()) return;
  preserveSelection();

  const exported = sourceFile?.lineEnding === "\r\n" ? code.replaceAll("\n", "\r\n") : code;
  const url = URL.createObjectURL(new Blob([exported], { type: "text/plain;charset=utf-8" }));
  const link = document.createElement("a");
  link.href = url;
  link.download = sourceFile?.name ?? draftFilename();
  document.body.append(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 30_000);
});

downloadName.addEventListener("input", () => {
  if (draftAttached && !sourceFile) saveEditorDraft();
  syncCompilerErrorLines();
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

function updateApplyPreview(changedCode, changedAction, changedDiagnostic) {
  const applied = appliedSource !== null;
  applyPreview.hidden = !pendingEdit || changedCode || changedAction || changedDiagnostic || applied;
  editorFeedback.textContent = applied && editor.value === appliedSource ? "Fix applied" : "";
  if (pendingEdit && changedCode && editor.value !== appliedSource) {
    applyStatus.textContent = changedMessage;
  } else if (pendingEdit && changedDiagnostic) {
    applyStatus.textContent = diagnosticChangedMessage;
  } else if (applied && !changedCode) {
    applyStatus.textContent = "Fix undone. Analyze again to apply a new fix.";
  } else {
    applyStatus.textContent = applyError;
  }
}

applyButton.addEventListener("click", () => {
  if (!lastAnalysis || !pendingEdit || appliedSource !== null) return;
  if (analysisInputChanged(lastAnalysis) || form.elements.action.value !== lastAnalysis.action) {
    markAnswer();
    return;
  }

  const start = uniqueEditStart(pendingEdit, editor.value);
  if (start < 0) return;
  const { original, replacement } = pendingEdit;
  const updated = editor.value.slice(0, start) + replacement + editor.value.slice(start + original.length);
  appliedSource = updated;
  applyError = "";
  showPanelFor(editor);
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
  followUpSelectionLocation.hidden = !selection || changedCode;
  if (!selection) return;

  const label = describeRange(code, selection.start, selection.end);
  returnSelection.textContent = label;
  returnSelection.setAttribute("aria-label", `Return to selected code, ${label.toLowerCase().replace("–", " to ")}`);
  returnSelection.hidden = changedCode;
  staleSelectionRange.textContent = label;
  staleSelectionRange.hidden = !changedCode;
}

function jumpToExplainedSelection(origin, revealOrigin) {
  const analysis = lastAnalysis;
  const baseline = selectionAnalysisBaseline;
  const isCurrent = () => analysis === lastAnalysis && !analysisInputChanged(analysis) && baseline === documentBaseline;
  if (!analysis?.selection || !isCurrent()) {
    markAnswer();
    return;
  }
  jumpToEditorSelection(analysis.selection, { origin, revealOrigin, isCurrent });
}

returnSelection.addEventListener("click", () => jumpToExplainedSelection(returnSelection));

function markAnswer() {
  syncAnalysisControls();
  if (!lastAnalysis) return;
  const changedCode = lastAnalysis.code !== editor.value ||
    Boolean(lastAnalysis.selection && selectionAnalysisBaseline !== documentBaseline);
  const changedAction = lastAnalysis.action !== form.elements.action.value;
  const changedDiagnostic = diagnosticChanged(lastAnalysis);
  const changedLanguage = lastAnalysis.codeLanguage !== codeLanguage.value;
  stale.hidden = !changedLanguage && !changedCode && !changedAction && !changedDiagnostic;
  stale.textContent = changedLanguage ? "Answer for the previous code language" : changedCode ? "Answer for an earlier snippet"
    : changedAction ? "Answer for the previous action" : "Answer for an earlier compiler error";
  findingLocation.hidden = !findingRange || !stale.hidden || selectionAnalysisBaseline !== documentBaseline;
  answer.toggleAttribute("data-applied", appliedSource !== null && editor.value === appliedSource);
  updateApplyPreview(changedCode, changedAction || changedLanguage, changedDiagnostic);
  updateSelectionLabel(changedCode || changedLanguage);
  syncFollowUp();
}

function presentFinding(submission, result) {
  const { action, code } = submission;
  const excerpt = action === "find-bug" ? result.bugSource : pendingEdit?.original;
  const start = typeof excerpt === "string" && excerpt.trim() ? code.indexOf(excerpt) : -1;
  findingRange = start >= 0 && start === code.lastIndexOf(excerpt)
    ? { start, end: start + excerpt.length } : null;
  answer.dataset.kind = pendingEdit ? "fix" : findingRange ? "bug" : "answer";
  findingLabel.textContent = pendingEdit ? "Suggested fix" : findingRange ? "Possible bug"
    : action === "explain" ? "Explanation" : "Code review";
  if (findingRange) findingLocation.textContent = describeRange(code, start, findingRange.end);
}

findingLocation.addEventListener("click", () => {
  const analysis = lastAnalysis;
  const isCurrent = () => analysis === lastAnalysis && selectionAnalysisBaseline === documentBaseline &&
    !analysisInputChanged(analysis) && analysis.action === form.elements.action.value;
  if (findingRange && isCurrent()) jumpToEditorSelection(findingRange, { origin: findingLocation, isCurrent });
});

function setStatus(message, error = false) {
  status.textContent = message;
  status.toggleAttribute("data-error", error && Boolean(message));
  status.toggleAttribute("data-thinking", Boolean(message && pendingAnalysis && !error));
  if (message && (pendingAnalysis || error) && status.getClientRects().length) {
    status.scrollIntoView({ block: "nearest" });
  }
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

const recentAnalysesKey = "syntax.workspace.recent-analyses.v1";
const recentAnalysesLimit = 5;
const recentAnalyses = readRecentAnalyses();

function readRecentAnalyses() {
  try {
    const entries = JSON.parse(sessionStorage.getItem(recentAnalysesKey));
    if (!Array.isArray(entries)) return [];
    return entries.filter(entry =>
      typeof entry?.label === "string" && entry.label.trim() &&
      typeof entry.summary === "string" &&
      typeof entry.explanation === "string" && entry.explanation.trim() &&
      typeof entry.correction === "string" &&
      (entry.suggestion === null || typeof entry.suggestion === "string")
    ).slice(0, recentAnalysesLimit).map(({ label, summary, explanation, correction, suggestion }) =>
      ({ label, summary, explanation, correction, suggestion })
    );
  } catch {
    return [];
  }
}
const historyTrigger = document.querySelector("#open-recent-analyses");
const historyDialog = document.querySelector("#recent-analyses");
const historyTitle = document.querySelector("#recent-analyses-title");
const historyPicker = document.querySelector("#recent-analyses-picker");
const historyList = document.querySelector("#recent-analyses-list");
const historyEmpty = document.querySelector("#recent-analyses-empty");
const clearHistory = document.querySelector("#clear-recent-analyses");
const historyStatus = document.querySelector("#recent-analyses-status");
const savedAnalysis = document.querySelector("#saved-analysis");
const savedTitle = document.querySelector("#saved-analysis-title");
const analysisModes = {
  explain: "Explain",
  "find-bug": "Find a bug",
  "suggest-fix": "Suggest a fix",
  "explain-change": "Explain this change",
};

function rememberAnalysis(filename, submission, { summary, explanation, correction, edit }) {
  const mode = submission.selection ? "Explain selection" : analysisModes[submission.action];
  const language = submission.language === "hinglish" ? "Hinglish" : "English";
  recentAnalyses.unshift({
    label: [filename, mode, language].join(" · "),
    summary: typeof summary === "string" ? summary : "",
    explanation,
    correction: typeof correction === "string" ? correction : "",
    suggestion: edit?.replacement ?? null,
  });
  if (recentAnalyses.length > recentAnalysesLimit) recentAnalyses.pop();
  try {
    sessionStorage.setItem(recentAnalysesKey, JSON.stringify(recentAnalyses));
    historyStatus.textContent = "";
  } catch {
    historyStatus.textContent = "History is available until you refresh this page.";
  }
}

function openSavedAnalysis(entry) {
  savedTitle.textContent = entry.label;
  const summary = document.querySelector("#saved-analysis-summary");
  summary.textContent = typeof entry.summary === "string" ? entry.summary : "";
  summary.hidden = !summary.textContent;
  renderAnalysisText(document.querySelector("#saved-analysis-explanation"), entry.explanation, false);
  const correction = document.querySelector("#saved-analysis-correction");
  renderAnalysisText(correction, entry.correction ?? "", false, true);
  if (entry.suggestion !== null && !correction.childElementCount) {
    if (entry.suggestion) appendCode(correction, entry.suggestion, false);
    else appendProse(correction, "Remove the indicated code.");
  }
  document.querySelector("#saved-analysis-fix").hidden = !correction.childElementCount;
  historyPicker.hidden = true;
  savedAnalysis.hidden = false;
  savedTitle.focus();
  historyDialog.scrollTop = 0;
}

function renderHistoryList() {
  historyList.replaceChildren();
  for (const entry of recentAnalyses) {
    const item = document.createElement("li");
    const button = document.createElement("button");
    button.className = "button example-control";
    button.type = "button";
    button.textContent = entry.label;
    button.addEventListener("click", () => openSavedAnalysis(entry));
    item.append(button);
    historyList.append(item);
  }
  historyEmpty.hidden = recentAnalyses.length > 0;
  clearHistory.hidden = !recentAnalyses.length;
}

clearHistory.addEventListener("click", () => {
  if (!window.confirm("Clear recent analyses for this tab?")) return;
  try {
    sessionStorage.removeItem(recentAnalysesKey);
    historyStatus.textContent = "Recent analyses cleared.";
  } catch {
    historyStatus.textContent = "This browser blocked access to saved history. The open list was cleared.";
  }
  recentAnalyses.length = 0;
  renderHistoryList();
  historyTitle.focus();
});

historyTrigger.addEventListener("click", () => {
  renderHistoryList();
  savedAnalysis.hidden = true;
  historyPicker.hidden = false;
  historyDialog.showModal();
  historyTitle.focus();
});

document.querySelector("#close-recent-analyses").addEventListener("click", () => historyDialog.close());
historyDialog.addEventListener("close", () => historyTrigger.focus({ preventScroll: true }));

editor.addEventListener("input", () => {
  saveEditorDraft();
  syncChanges();
  readSelection();
  syncDownload();
  syncCompilerErrorFreshness();
  syncCompilerErrorLines();
  if (editor.hasAttribute("aria-invalid")) {
    editor.removeAttribute("aria-invalid");
    editor.removeAttribute("aria-errormessage");
    fileFeedback.textContent = "";
    setStatus("");
  }
  markAnswer();
});
form.addEventListener("change", (event) => {
  if (event.target.name === "action") syncCompilerError();
  markAnswer();
});
compilerErrorToggle.addEventListener("click", () => {
  compilerErrorToggle.setAttribute("aria-expanded", String(compilerErrorPanel.hidden));
  syncCompilerError();
  if (!compilerErrorPanel.hidden) compilerError.focus();
});
compilerError.addEventListener("input", () => {
  compilerErrorSnapshot = compilerError.value.trim() ? { code: editor.value, language: codeLanguage.value } : undefined;
  validateCompilerError();
  syncCompilerErrorFreshness();
  syncCompilerErrorLines();
  markAnswer();
});

function closeExamplePicker() {
  examplePicker.close();
  loadExample.focus();
}

loadExample.addEventListener("click", () => examplePicker.showModal());
examplePicker.addEventListener("cancel", (event) => {
  event.preventDefault();
  closeExamplePicker();
});
document.querySelector("#cancel-java-example").addEventListener("click", closeExamplePicker);
for (const [button, example] of [
  ["#load-array-example", buggyLoop],
  ["#load-marks-example", originalMarks],
  ["#load-symbol-example", missingSymbolExample],
  ["#load-python-example", earlyReturnExample],
]) {
  document.querySelector(button).addEventListener("click", () => {
    closeExamplePicker();
    if (loadEditorSource(example.source, exampleFile(example), {
      action: example.action,
      diagnostic: example.diagnostic,
    })) {
      fileChoice++;
    }
  });
}

document.querySelector("#open-java-file").addEventListener("click", () => {
  fileChoice++;
  sourceFileInput.value = "";
  sourceFileInput.click();
});
sourceFileInput.addEventListener("change", async () => {
  const file = sourceFileInput.files[0];
  if (!file) return;
  const choice = ++fileChoice;
  const limit = editor.maxLength;
  const tooLong = `This file exceeds the workspace limit of ${limit.toLocaleString("en-US")} characters.`;
  if (!/\.(?:java|py)$/i.test(file.name)) {
    fileFeedback.textContent = "Choose a .java or .py file.";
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
    const source = new TextDecoder("utf-8", { fatal: true, ignoreBOM: true }).decode(await file.arrayBuffer());
    lineEnding = source.match(/\r\n|[\r\n]/)?.[0] === "\r\n" ? "\r\n" : "\n";
    code = source.replace(/\r\n?/g, "\n");
    if (code.includes("\0")) throw new Error("Expected plain source text");
  } catch {
    if (choice === fileChoice) fileFeedback.textContent = "Couldn’t read this file. Choose a UTF-8 .java or .py file.";
    return;
  }
  if (choice !== fileChoice) return;
  if (code.length > limit) {
    fileFeedback.textContent = tooLong;
    return;
  }

  loadEditorSource(code, { name: file.name, origin: "import", lineEnding });
});

form.addEventListener("submit", (event) => {
  event.preventDefault();
  runAnalysis({ code: editor.value, action: form.elements.action.value });
});

explainSelection.addEventListener("click", () => {
  if (isOffline() || analyze.disabled || !selectedRange || selectedRange.code !== editor.value) return;
  preserveSelection();
  const { code, start, end } = selectedRange;
  form.elements.action.value = "explain";
  syncCompilerError();
  markAnswer();
  runAnalysis({ code, action: "explain", selection: { start, end } });
});

const snippetFollowUpForm = answer.querySelector(".workspace-follow-up");
const changeFollowUpForm = snippetFollowUpForm.cloneNode(true);
for (const element of changeFollowUpForm.querySelectorAll("[id], [for], [aria-controls], [aria-describedby]")) {
  for (const attribute of ["id", "for", "aria-controls", "aria-describedby"]) {
    if (element.hasAttribute(attribute)) element.setAttribute(attribute, element.getAttribute(attribute) + "-change");
  }
}
changeFollowUpForm.querySelector("#follow-up-disclosure-change").textContent =
  "Google Gemini receives your question, the previous answer, the selected change and nearby unchanged lines, and the filename and line ranges.";
changeExplanation.append(changeFollowUpForm);
function addFollowUpLocation(form, suffix, label, jump) {
  const reply = form.querySelector("#follow-up-reply" + suffix);
  reply.tabIndex = -1;
  const button = document.createElement("button");
  button.type = "button";
  button.className = "chip chip-accent follow-up-location";
  button.textContent = label;
  button.hidden = true;
  button.addEventListener("click", () => jump(reply));
  reply.after(button);
  return button;
}

const followUpChangeLocation = addFollowUpLocation(changeFollowUpForm, "-change", "View change location",
  (reply) => jumpToChange(reply, diffFollowUp.reveal));
const followUpSelectionLocation = addFollowUpLocation(snippetFollowUpForm, "", "View selected code",
  (reply) => jumpToExplainedSelection(reply, snippetFollowUp.reveal));

function bindFollowUp(container, suffix = "") {
  const element = (id) => container.querySelector("#follow-up-" + id + suffix);
  const open = element("open");
  const panel = element("panel");
  const question = element("question");
  const send = element("send");
  const stop = element("stop");
  const status = element("status");
  const reply = element("reply");
  let target;
  let pending;
  const retry = createRequestRetry(send, sync, () => {
    if (!send.disabled && !send.hidden) status.textContent += " Retry is available.";
  });

  function abortPending() {
    const request = pending;
    pending = undefined;
    request?.controller.abort();
  }

  function sync() {
    const current = target?.isCurrent();
    if (!current) {
      const hadRetry = retry.clear();
      if (pending || hadRetry) status.textContent = "";
      abortPending();
    }
    const complete = !reply.hidden;
    question.readOnly = Boolean(pending) || complete;
    send.hidden = complete;
    stop.hidden = !pending;
    send.disabled = isOffline() || !current || Boolean(pending || pendingChangeExplanation) ||
      analyze.disabled || !question.value.trim() || retry.waiting;
    retry.label(retry.snapshot ? "Retry question" : "Send question");
    workspaceUpdate?.sync();
  }

  function show(showPanel) {
    panel.hidden = !showPanel;
    open.setAttribute("aria-expanded", String(showPanel));
  }

  open.addEventListener("click", () => {
    show(panel.hidden);
    if (!panel.hidden) question.focus();
  });
  question.addEventListener("input", sync);
  question.addEventListener("keydown", (event) => {
    if (event.key === "Enter" && !event.isComposing) {
      event.preventDefault();
      send.click();
    }
  });
  stop.addEventListener("click", () => {
    if (!pending) return;
    abortPending();
    status.textContent = "Follow-up stopped";
    sync();
    question.focus();
  });
  send.addEventListener("click", async () => {
    sync();
    if (send.disabled || send.hidden) return;
    const previous = retry.clear();
    const submission = previous?.followUp.question === question.value ? previous : {
      ...target.submission,
      followUp: { question: question.value, answer: target.answer },
    };
    const request = {
      controller: new AbortController(),
      submission,
    };
    pending = request;
    status.textContent = "Sending question…";
    sync();
    stop.focus();

    try {
      const response = await postAnalysis(request.submission, request.controller);
      const result = await readAnalysisResponse(response);
      if (pending !== request || !target.isCurrent()) return;
      if (!response.ok || typeof result?.reply !== "string" || !result.reply.trim()) {
        retry.remember(submission, response, result);
        status.textContent = requestError(result, "Couldn’t send your question. Try again.");
        return;
      }
      renderAnalysisText(reply, result.reply, false);
      reply.hidden = false;
      status.textContent = "";
    } catch {
      if (pending === request && target.isCurrent()) {
        retry.remember(submission);
        status.textContent = isOffline() ? "" : connectionError;
      }
    } finally {
      if (pending === request) {
        const restoreFocus = document.activeElement === stop;
        pending = undefined;
        if (!target.isCurrent()) status.textContent = "";
        sync();
        if (restoreFocus) question.focus();
      }
    }
  });

  return {
    sync,
    get busy() { return Boolean(pending); },
    get hasQuestion() { return Boolean(question.value); },
    reveal() { show(true); },
    cancel() {
      const hadRetry = retry.clear();
      if (pending || hadRetry) status.textContent = "";
      abortPending();
      sync();
    },
    reset(next) {
      abortPending();
      retry.clear();
      target = next;
      question.value = "";
      status.textContent = "";
      reply.replaceChildren();
      reply.hidden = true;
      show(false);
      sync();
    },
  };
}

const snippetFollowUp = bindFollowUp(snippetFollowUpForm);
const diffFollowUp = bindFollowUp(changeFollowUpForm, "-change");

function syncFollowUp() {
  snippetFollowUp.sync();
  diffFollowUp.sync();
}

function cancelPendingFollowUps() {
  snippetFollowUp.cancel();
  diffFollowUp.cancel();
}

async function postAnalysis(submission, controller) {
  const auth = await workspaceAuth();
  const user = auth?.currentUser;
  const token = user ? await user.getIdToken() : null;
  controller.signal.throwIfAborted();
  if (user !== auth?.currentUser) throw new Error("Account changed");
  return fetch("/api/analyze", {
    method: "POST",
    headers: { "Content-Type": "application/json", ...(token ? { Authorization: "Bearer " + token } : {}) },
    body: JSON.stringify(submission),
    signal: controller.signal,
  });
}

function syncAnalysisControls() {
  const busy = Boolean(pendingAnalysis);
  analyze.disabled = busy || isOffline();
  analyze.textContent = busy ? "Analyzing…" : "Analyze code";
  if (busy || isOffline()) explainSelection.setAttribute("aria-disabled", "true");
  else explainSelection.removeAttribute("aria-disabled");
  stopAnalysis.hidden = !busy;
  syncAnalysisRetry();
  workspaceUpdate?.sync();
}

function syncAnalysisRetry() {
  retryAnalysis.hidden = Boolean(pendingAnalysis) || !analysisRetry.snapshot || !isCurrentAnalysisRetry(analysisRetry.snapshot);
  retryAnalysis.disabled = isOffline() || analysisRetry.waiting;
  analysisRetry.label("Retry analysis");
}

function isCurrentAnalysisRetry({ baseline, submission }) {
  return submission.codeLanguage === codeLanguage.value && baseline === documentBaseline && submission.code === editor.value &&
    submission.diagnostic === diagnosticFor(submission.action);
}

function focusAfterAnalysis() {
  if (!retryAnalysis.hidden && !retryAnalysis.disabled) retryAnalysis.focus();
  else if (!analyze.disabled) analyze.focus();
  else connectionStatus.focus();
}

stopAnalysis.addEventListener("click", () => {
  const request = pendingAnalysis;
  if (!request) return;
  pendingAnalysis = undefined;
  analysisRetry.remember(request);
  request.controller.abort();
  syncAnalysisControls();
  syncFollowUp();
  setStatus("Analysis stopped");
  focusAfterAnalysis();
});

retryAnalysis.addEventListener("click", () => {
  if (!pendingAnalysis && !analysisRetry.waiting && analysisRetry.snapshot && isCurrentAnalysisRetry(analysisRetry.snapshot)) {
    startAnalysis(analysisRetry.snapshot);
  }
});

function runAnalysis(input) {
  if (isOffline() || analyze.disabled) return;
  if (acceptsCompilerError(input.action) && !compilerErrorIsStale() && !validateCompilerError()) {
    compilerErrorToggle.setAttribute("aria-expanded", "true");
    syncCompilerError();
    showPanelFor(compilerError);
    compilerError.focus();
    return;
  }
  const diagnostic = diagnosticFor(input.action);
  const submission = { ...input, codeLanguage: codeLanguage.value, language: answerLanguage.value, ...(diagnostic ? { diagnostic } : {}) };
  if (!submission.code.trim()) {
    editor.setAttribute("aria-invalid", "true");
    fileFeedback.textContent = "Enter code or load an example first.";
    editor.setAttribute("aria-errormessage", "editor-file-feedback");
    setStatus("Enter code or load an example first.", true);
    showPanelFor(editor);
    editor.focus();
    return;
  }

  startAnalysis({ baseline: documentBaseline, submission, filename: sourceFile?.name ?? draftFilename() });
}

async function startAnalysis(snapshot) {
  if (isOffline()) return;
  const request = { ...snapshot, controller: new AbortController(), trigger: document.activeElement };
  const { baseline, submission, trigger } = request;
  showPanelFor(analyze);
  pendingAnalysis = request;
  analysisRetry.clear();
  if (changeRetry.clear()) {
    setChangeExplanationStatus("");
    syncChangeRetry();
  }
  syncAnalysisControls();
  clearExplanationReturn();
  cancelPendingFollowUps();
  if ([analyze, explainSelection, retryAnalysis].includes(trigger)) stopAnalysis.focus();
  setStatus(submission.selection ? "Explaining the selected code." : "Analyzing your code");

  try {
    const response = await postAnalysis(submission, request.controller);
    const result = await readAnalysisResponse(response);
    if (pendingAnalysis !== request) return;
    if (!response.ok || typeof result?.explanation !== "string" || !result.explanation.trim()) {
      analysisRetry.remember(snapshot, response, result);
      setStatus(requestError(result, "Analysis couldn’t load. Try again in a moment. Your code is still in the editor."), true);
      return;
    }

    clearExplanationReturn();
    lastAnalysis = submission;
    selectionAnalysisBaseline = baseline;
    const { explanation } = result;
    const summary = typeof result.summary === "string" ? result.summary.trim() : "";
    const correctionText = typeof result.correction === "string" ? result.correction : "";
    snippetFollowUp.reset({
      submission,
      answer: { summary, explanation, correction: correctionText },
      isCurrent: () => !analysisInputChanged(submission) && (!submission.selection || baseline === documentBaseline),
    });
    answerSummary.textContent = summary;
    answerSummary.hidden = !summary;
    const canCopy = submission.action === "suggest-fix";
    pendingEdit = canCopy && uniqueEditStart(result.edit, submission.code) >= 0 ? result.edit : null;
    rememberAnalysis(request.filename, submission, { summary, explanation, correction: correctionText, edit: pendingEdit });
    presentFinding(submission, result);
    appliedSource = null;
    applyError = "";
    document.querySelector("#edit-before").textContent = pendingEdit?.original ?? "";
    document.querySelector("#edit-after").textContent = pendingEdit ? pendingEdit.replacement || "(remove)" : "";
    renderAnalysisText(document.querySelector("#analysis-explanation"), explanation, canCopy);
    const correction = document.querySelector("#analysis-correction");
    renderAnalysisText(correction, correctionText, canCopy, true);
    fix.hidden = !correction.childElementCount;
    placeholder.hidden = true;
    answer.hidden = false;
    if (document.body.dataset.pane === "assistant" || !matchMedia("(max-width: 799px)").matches) {
      document.querySelector(".response-scroll").scrollTop = 0;
      answer.scrollIntoView({ block: "nearest" });
    }
    markAnswer();
    setStatus("");
  } catch {
    if (pendingAnalysis === request) {
      analysisRetry.remember(snapshot);
      setStatus(isOffline() ? "" : connectionError, true);
    }
  } finally {
    if (pendingAnalysis === request) {
      const restoreFocus = document.activeElement === stopAnalysis;
      pendingAnalysis = undefined;
      syncAnalysisControls();
      syncFollowUp();
      if (restoreFocus) {
        focusAfterAnalysis();
      }
    }
  }
}

function syncConnection() {
  const message = isOffline() ? "You’re offline. You can keep editing." : "";
  if (connectionStatus.textContent !== message) connectionStatus.textContent = message;
  syncAnalysisControls();
  syncChangeRetry();
  syncChangeButtons();
  syncFollowUp();
}

window.addEventListener("offline", syncConnection);
window.addEventListener("online", syncConnection);
window.addEventListener("pageshow", syncConnection);
syncConnection();

workspaceUpdate = setupWorkspaceUpdate({
  isBusy: () => Boolean(pendingAnalysis || pendingChangeExplanation || snippetFollowUp.busy || diffFollowUp.busy),
  hasPageOnlyContent: () => Boolean(
    compilerError.value || lastAnalysis || displayedChangeExplanation || snippetFollowUp.hasQuestion || diffFollowUp.hasQuestion
  ),
  saveDraft: () => saveEditorDraft({ forReload: true }),
  lock(locked) {
    form.inert = locked;
    if (locked) fileChoice++;
  },
  reload() {
    if (requestedExample && draftAttached) history.replaceState(history.state, "", location.pathname);
    location.reload();
  },
  offerDownload() {
    if (!downloadButton.disabled) {
      showPanelFor(editor);
      downloadButton.focus();
    }
  },
});


projectControls = setupProjectSave({
  readDocument: () => ({
    filename: sourceFile?.name ?? draftFilename(),
    source: editor.value,
    language: codeLanguage.value,
  }),
  project: () => activeProject,
  documentVersion: () => projectDocumentVersion,
  attach(project) {
    activeProject = project;
    saveEditorDraft({ metadataChanged: true });
  },
});
editor.addEventListener("input", projectControls.sync);
downloadName.addEventListener("input", projectControls.sync);
codeLanguage.addEventListener("change", projectControls.sync);

// If tab storage failed or the visitor kept a different draft, give them a
// chance to stay with their edits before navigating to the dashboard.
document.querySelector(".account-projects").addEventListener("click", event => {
  if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
  saveEditorDraft({ forReload: true });
});
