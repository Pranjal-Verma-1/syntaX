const form = document.querySelector("#workspace-form");
const editor = form.elements.code;
const analyze = document.querySelector("#analyze-code");
const status = document.querySelector("#analysis-status");
const answer = document.querySelector("#analysis-answer");
const stale = document.querySelector("#analysis-stale");
const placeholder = document.querySelector("#analysis-placeholder");
const fix = document.querySelector("#analysis-fix");
let lastAnalysis;

const javaExample = `public class Main {
  public static void main(String[] args) {
    String[] names = {"Ada", "Linus"};
    for (int i = 0; i <= names.length; i++) {
      System.out.println(names[i]);
    }
  }
}`;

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
    document.querySelector("#analysis-explanation").textContent = result.explanation;
    document.querySelector("#analysis-correction").textContent = result.correction;
    fix.hidden = !result.correction;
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
