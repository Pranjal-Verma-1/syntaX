import { enhanceCodeEditor } from "./workspace-code-editor.js";
import { buggyLoop, javaLoopExamples } from "./java-loop-examples.js";

const form = document.querySelector("#workspace-form");
const editor = form.elements.code;
const analyze = document.querySelector("#analyze-code");
const status = document.querySelector("#analysis-status");
const answer = document.querySelector("#analysis-answer");
const stale = document.querySelector("#analysis-stale");
const placeholder = document.querySelector("#analysis-placeholder");
const fix = document.querySelector("#analysis-fix");
let lastAnalysis;

const javaExample = buggyLoop.source;
const requestedExample = javaLoopExamples.get(new URLSearchParams(window.location.search).get("example"));
if (requestedExample) {
  editor.value = requestedExample.source;
  form.elements.action.value = requestedExample.action;
}
enhanceCodeEditor(editor);

function markAnswer() {
  if (!lastAnalysis) return;
  const changedCode = lastAnalysis.code !== editor.value;
  const changedAction = lastAnalysis.action !== form.elements.action.value;
  stale.hidden = !changedCode && !changedAction;
  stale.textContent = changedCode ? "Answer for an earlier snippet" : "Answer for the previous action";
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
  if (editor.hasAttribute("aria-invalid")) {
    editor.removeAttribute("aria-invalid");
    setStatus("");
  }
  markAnswer();
});
form.addEventListener("change", markAnswer);
document.querySelector("#load-example").addEventListener("click", () => {
  if (editor.value.trim() && editor.value !== javaExample &&
      !window.confirm("Replace the code in the editor with the Java example?")) return;
  editor.value = javaExample;
  editor.dispatchEvent(new Event("input"));
  editor.focus();
});

form.addEventListener("submit", async (event) => {
  event.preventDefault();
  if (analyze.disabled) return;
  const submission = { code: editor.value, action: form.elements.action.value };
  if (!submission.code.trim()) {
    editor.setAttribute("aria-invalid", "true");
    setStatus("Enter code or load the Java example first.", true);
    editor.focus();
    return;
  }

  analyze.disabled = true;
  analyze.textContent = "Analyzing…";
  setStatus("Analyzing the submitted snippet.");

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
    analyze.textContent = "Analyze code";
  }
});
