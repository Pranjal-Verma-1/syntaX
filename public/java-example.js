import { buggyLoop, fixedLoop, missingSymbolExample, fixedSymbolExample } from "./java-examples.js";
import { compilerLineTargets } from "./compiler-line-targets.js";
import { bindCopyExampleLink, homepageLink } from "./copy-example-link.js";
import { bindPreviewLanguage } from "./answer-language.js";
import { compilerExplanations } from "./compiler-explanations.js";

const feature = document.querySelector("#features");
const exampleButtons = [...feature.querySelectorAll("[data-feature-example]")];
const arrayView = ["#loop-description", "#loop-controls", "#loop-preview"].map((id) => feature.querySelector(id));
const compilerView = ["#compiler-description", "#compiler-language-control", "#compiler-preview"]
  .map((id) => feature.querySelector(id));
const compilerCode = feature.querySelector("#compiler-preview-source");
const compilerDiagnostic = feature.querySelector("#compiler-preview-diagnostic");
const compilerResultTitle = feature.querySelector("#compiler-result-title");
const compilerStatus = feature.querySelector("#compiler-preview-status");
const showCompilerTypo = feature.querySelector("#show-compiler-typo");
const toggleCompilerFix = feature.querySelector("#toggle-compiler-fix");
const compilerWorkspaceLink = feature.querySelector("#compiler-workspace-link");
const compilerDescription = feature.querySelector("#compiler-description");
const compilerLanguage = feature.querySelector("#compiler-language");
const shareControl = feature.querySelector("#feature-share");
const copyButton = feature.querySelector("#loop-copy-link");
const shareLabel = feature.querySelector("label[for='loop-link-url']");
const sharedHighlight = compilerCode.querySelector("mark");
let compilerTarget = sharedHighlight ? {
  highlight: sharedHighlight,
  identifier: missingSymbolExample.identifier,
  line: Number(sharedHighlight.dataset.line),
} : undefined;
let compilerState = feature.dataset.compilerState;
let compilerActive = !feature.querySelector("#compiler-preview").hidden;
let compilerHighlightTimer;

for (const button of exampleButtons) {
  button.addEventListener("click", () => {
    const showCompiler = button.dataset.featureExample === "compiler";
    if (showCompiler === compilerActive) return;
    compilerActive = showCompiler;
    for (const control of exampleButtons) control.setAttribute("aria-pressed", String(control === button));
    for (const element of arrayView) element.hidden = showCompiler;
    for (const element of compilerView) element.hidden = !showCompiler;
    feature.querySelector(showCompiler ? "#compiler-share-slot" : "#array-share-slot").append(shareControl);
    copyButton.textContent = showCompiler ? "Copy example link" : "Copy trace link";
    shareLabel.textContent = showCompiler ? "Example link" : "Trace link";
    resetCopy();
    if (showCompiler && compilerState === "typo") selectCompilerTarget(false);
  });
}

function highlightCompilerTarget() {
  const targets = compilerLineTargets(compilerCode.textContent, missingSymbolExample.filename, compilerDiagnostic.textContent);
  for (const [line, { start, end, identifier }] of targets) {
    if (!identifier) continue;
    const nodes = document.createTreeWalker(compilerCode, NodeFilter.SHOW_TEXT);
    let offset = 0;
    for (let node = nodes.nextNode(); node; node = nodes.nextNode()) {
      const next = offset + node.length;
      if (offset <= start && end <= next) {
        const highlight = document.createElement("mark");
        highlight.className = "loop-token-error";
        const range = document.createRange();
        range.setStart(node, start - offset);
        range.setEnd(node, end - offset);
        range.surroundContents(highlight);
        return { highlight, identifier, line };
      }
      offset = next;
    }
  }
}

function selectCompilerTarget(scroll = true) {
  const { highlight } = compilerTarget;
  window.getSelection()?.selectAllChildren(highlight);
  if (scroll) highlight.scrollIntoView({ block: "nearest", inline: "nearest" });
}

function updateCompilerExplanation() {
  const language = compilerLanguage.value;
  const example = compilerState === "fixed" ? fixedSymbolExample : missingSymbolExample;
  compilerDescription.lang = language === "hinglish" ? "hi-Latn" : "en";
  compilerDescription.innerHTML = compilerExplanations[language][compilerState];
  const params = new URLSearchParams({ example: example.id, language });
  compilerWorkspaceLink.href = `/workspace?${params}`;
  resetCopy();
}

showCompilerTypo.addEventListener("click", () => {
  compilerTarget ??= highlightCompilerTarget();
  if (!compilerTarget) return;
  const { identifier, line } = compilerTarget;
  compilerState = "typo";
  updateCompilerExplanation();
  toggleCompilerFix.hidden = false;
  compilerStatus.textContent = `Selected ${identifier} on line ${line}.`;
  selectCompilerTarget();
});

toggleCompilerFix.addEventListener("click", () => {
  if (!compilerTarget) return;
  const { highlight, identifier, line } = compilerTarget;
  const compilerFixed = compilerState !== "fixed";
  compilerState = compilerFixed ? "fixed" : "typo";
  const example = compilerFixed ? fixedSymbolExample : missingSymbolExample;
  const selection = window.getSelection();
  if (selection?.containsNode(highlight, true)) selection.removeAllRanges();
  clearTimeout(compilerHighlightTimer);

  highlight.textContent = example.identifier;
  compilerResultTitle.textContent = compilerFixed ? "Example output" : "Example compiler output";
  compilerDiagnostic.textContent = compilerFixed ? example.output : example.diagnostic;
  compilerDiagnostic.setAttribute("aria-label", compilerFixed ? "Program output" : "javac output");
  updateCompilerExplanation();
  showCompilerTypo.hidden = compilerFixed;
  toggleCompilerFix.textContent = compilerFixed ? "Undo" : "Apply fix";

  if (compilerFixed) {
    highlight.className = "loop-token-fix";
    highlight.scrollIntoView({ block: "nearest", inline: "nearest" });
    compilerHighlightTimer = setTimeout(() => {
      highlight.className = "compiler-fixed-identifier";
    }, 1100);
    compilerStatus.textContent = `Fix applied on line ${line}. The program prints ${example.output}.`;
  } else {
    highlight.className = "loop-token-error";
    compilerStatus.textContent = `Fix undone. Selected ${identifier} on line ${line}.`;
    selectCompilerTarget();
  }
});

const controls = [...feature.querySelectorAll(".example-controls [data-mode]")];
const operator = feature.querySelector("#loop-operator");
const access = feature.querySelector("#loop-access");
const printLine = feature.querySelector("#loop-print-line");
const conditionLine = feature.querySelector("#loop-condition-line");
const context = feature.querySelector("#loop-context");
const title = feature.querySelector("#loop-title");
const explanation = feature.querySelector("#loop-explanation");
const output = feature.querySelector("#loop-output");
const outputLabel = feature.querySelector("#loop-output-label");
const error = feature.querySelector("#loop-error");
const actions = feature.querySelector("#loop-actions");
const stepButton = feature.querySelector("#loop-step");
const progress = feature.querySelector("#loop-progress");
const workspaceLink = feature.querySelector("#loop-workspace-link");
const array = feature.querySelector(".loop-array");
const pointer = array.querySelector(".loop-pointer");
const cells = [...array.querySelectorAll("[data-loop-cell]")];

const names = [...feature.querySelectorAll("[data-loop-name]")]
  .map((literal) => JSON.parse(literal.textContent));
const lastStep = names.length;
const exception = "ArrayIndexOutOfBoundsException";

names.forEach((name, index) => {
  cells[index].querySelector("strong").textContent = name;
});

const iterations = ["first", "second", "crash"];
const sharedStates = new Map([
  ...iterations.map((id, step) => [id, { mode: "trace", step }]),
  ["bug", { mode: "bug", step: lastStep }],
  ["fix", { mode: "fix", step: lastStep }],
]);
const incomingTrace = new URLSearchParams(window.location.search).get("trace");
const defaultTrace = sharedStates.get("first");
// Restore the ordinary demo after a workspace round trip. Explicit links always win.
const initialTrace = incomingTrace === null
  ? history.state?.javaTrace ?? defaultTrace
  : sharedStates.get(incomingTrace) ?? defaultTrace;
let { mode, step } = initialTrace;
const resetCopy = bindCopyExampleLink(
  copyButton,
  feature.querySelector("#loop-copy-status"),
  feature.querySelector("#loop-link-fallback"),
  feature.querySelector("#loop-link-url"),
  () => homepageLink(feature.id, compilerActive
    ? { compiler: compilerState, lang: compilerLanguage.value } : { trace: mode === "trace" ? iterations[step] : mode }),
);

function render() {
  resetCopy();
  const findingBug = mode === "bug";
  const fixed = mode === "fix";
  const ended = step === lastStep;
  const crashed = ended && !fixed;

  for (const control of controls) {
    control.setAttribute("aria-pressed", String(control.dataset.mode === mode));
  }

  array.dataset.index = String(step);
  array.dataset.state = ended ? (crashed ? "error" : "stopped") : "reading";
  pointer.textContent = `i = ${step}`;
  cells.forEach((cell, index) => {
    if (index === step) cell.setAttribute("aria-current", "true");
    else cell.removeAttribute("aria-current");
  });

  const example = fixed ? fixedLoop : buggyLoop;
  operator.textContent = example.operator;
  workspaceLink.href = `/workspace?example=${example.id}`;
  operator.classList.toggle("loop-token-bug", findingBug);
  operator.classList.toggle("loop-token-fix", fixed);
  access.classList.toggle("loop-token-error", crashed && !findingBug);
  printLine.classList.toggle("code-line-active", !findingBug && (!ended || crashed));
  conditionLine.classList.toggle("code-line-active", findingBug || (fixed && ended));
  feature.classList.toggle("loop-crashed", crashed && !findingBug);

  if (findingBug) {
    context.textContent = `Off-by-one error · i = ${step}`;
    title.textContent = "The loop goes one step too far";
    explanation.textContent = "An array of length 2 has valid indices 0 and 1. The <= condition allows i = 2, so the names[i] access on that iteration throws.";
  } else if (fixed && ended) {
    context.textContent = `Corrected condition · i = ${step}`;
    title.textContent = `${step} < ${lastStep} is false. Loop ends.`;
    explanation.textContent = `Both names printed successfully. Java never reads names[${step}].`;
  } else {
    context.textContent = `Iteration ${step + 1} · i = ${step}`;
    title.textContent = crashed ? "The array access throws" : `Printing ${names[step]}`;
    explanation.textContent = crashed
      ? `${step} <= ${lastStep} is true. Java tries names[${step}], which is outside the array, and throws before printing a third name.`
      : `The condition is true. Java reads names[${step}] and prints ${names[step]}.`;
  }

  outputLabel.textContent = fixed && ended ? "Successful output" : "Output";
  output.textContent = names.slice(0, step + 1).join("\n");
  error.textContent = crashed ? exception : "";
  error.hidden = !crashed;
  actions.hidden = findingBug;
  stepButton.textContent = ended ? "Replay loop" : "Next iteration";
  progress.textContent = `Step ${step + 1} of ${lastStep + 1}`;
}

workspaceLink.addEventListener("click", () => {
  history.replaceState({ ...history.state, javaTrace: { mode, step } }, "");
});

for (const control of controls) {
  control.addEventListener("click", () => {
    if (control.dataset.mode === mode) return;
    mode = control.dataset.mode;
    step = mode === "trace" ? 0 : lastStep;
    render();
  });
}

stepButton.addEventListener("click", () => {
  step = step === lastStep ? 0 : step + 1;
  render();
});

render();
bindPreviewLanguage(compilerLanguage, Boolean(feature.dataset.sharedLanguage), updateCompilerExplanation);
if (compilerActive && compilerState === "typo") selectCompilerTarget(false);
