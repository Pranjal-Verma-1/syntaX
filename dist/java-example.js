const feature = document.querySelector("#features");
const controls = [...feature.querySelectorAll(".example-control")];
const operator = feature.querySelector("#loop-operator");
const access = feature.querySelector("#loop-access");
const printLine = feature.querySelector("#loop-print-line");
const context = feature.querySelector("#loop-context");
const title = feature.querySelector("#loop-title");
const explanation = feature.querySelector("#loop-explanation");
const output = feature.querySelector("#loop-output");
const error = feature.querySelector("#loop-error");
const actions = feature.querySelector("#loop-actions");
const stepButton = feature.querySelector("#loop-step");
const progress = feature.querySelector("#loop-progress");

const names = ["Ada", "Linus"];
const exception = "ArrayIndexOutOfBoundsException";
const lastStep = names.length;

let mode = "trace";
let step = 0;

function render() {
  const tracing = mode === "trace";
  const findingBug = mode === "bug";
  const fixed = mode === "fix";
  const crashed = tracing && step === lastStep;

  for (const control of controls) {
    control.setAttribute("aria-pressed", String(control.dataset.mode === mode));
  }

  operator.textContent = fixed ? "<" : "<=";
  operator.classList.toggle("loop-token-bug", findingBug);
  operator.classList.toggle("loop-token-fix", fixed);
  access.classList.toggle("loop-token-error", crashed);
  printLine.classList.toggle("code-line-active", tracing);

  if (findingBug) {
    context.textContent = "Off-by-one error";
    title.textContent = "The loop goes one step too far";
    explanation.textContent = "An array of length 2 has valid indices 0 and 1. The <= condition allows i = 2, so the names[i] access on that iteration throws.";
  } else if (fixed) {
    context.textContent = "Corrected condition";
    title.textContent = "Stop at the array length";
    explanation.textContent = "With <, the loop ends when i reaches 2. Both names print, and every access is within bounds.";
  } else {
    context.textContent = `Iteration ${step + 1} · i = ${step}`;
    title.textContent = crashed ? "The array access throws" : `Printing ${names[step]}`;
    explanation.textContent = crashed
      ? "2 <= 2 is true. Java tries names[2], which is outside the array, and throws before printing a third name."
      : `The condition is true. Java reads names[${step}] and prints ${names[step]}.`;
  }

  output.textContent = (tracing ? names.slice(0, step + 1) : names).join("\n");
  error.textContent = crashed || findingBug ? exception : "";
  error.hidden = !error.textContent;
  actions.hidden = !tracing;
  stepButton.textContent = crashed ? "Replay loop" : "Next iteration";
  progress.textContent = `Step ${step + 1} of ${lastStep + 1}`;
}

for (const control of controls) {
  control.addEventListener("click", () => {
    if (control.dataset.mode === mode) return;
    mode = control.dataset.mode;
    step = 0;
    render();
  });
}

stepButton.addEventListener("click", () => {
  step = step === lastStep ? 0 : step + 1;
  render();
});

render();
