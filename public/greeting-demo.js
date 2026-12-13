import { greetingExample } from "./java-examples.js";
import { bindPreviewLanguage } from "./answer-language.js";
import { bindWorkspaceHandoff } from "./workspace-handoff.js";

const heroEditor = document.querySelector("#workspace");
const step = heroEditor.querySelector("#greeting-step");
const nameValue = heroEditor.querySelector("#greeting-name");
const output = heroEditor.querySelector("#greeting-output");
const announcement = heroEditor.querySelector("#greeting-announcement");
const loopLines = heroEditor.querySelectorAll("[data-greeting-loop]");
const printLine = heroEditor.querySelector("#greeting-print-line");
const language = heroEditor.querySelector("#greeting-language");
const explanation = heroEditor.querySelector("#greeting-explanation");
const edit = heroEditor.querySelector("#greeting-edit-names");
const namesForm = heroEditor.querySelector("#greeting-names-form");
const openWorkspace = heroEditor.querySelector("#greeting-open-workspace");
const source = heroEditor.querySelector(".editor-code pre code");
const fields = [...namesForm.querySelectorAll("input")];
const literals = [...heroEditor.querySelectorAll("[data-greeting-names] .syntax-string")];
const { prefix } = greetingExample;
const intro = {
  en: explanation.innerHTML,
  hinglish: "<code>for</code> loop array ke har naam par chalta hai. Har baar <code>name</code> mein us waqt ka naam hota hai aur <code>println</code> uski greeting print karta hai.",
};
let index = -1;
let names = greetingExample.names;

function codeWord(text) {
  const code = document.createElement("code");
  code.textContent = text;
  return code;
}

function updateExplanation() {
  const hinglish = language.value === "hinglish";
  explanation.lang = hinglish ? "hi-Latn" : "en";
  if (index < 0) {
    explanation.innerHTML = intro[language.value];
    return;
  }
  const name = names[index];
  explanation.replaceChildren(
    hinglish ? "Ab " : "The current value of ",
    codeWord("name"),
    hinglish ? ` ki value ${name} hai. ` : ` is ${name}. `,
    codeWord("println"),
    hinglish ? ` ${index === 0 ? "pehli" : "doosri"} greeting print karta hai.`
      : ` prints the ${index === 0 ? "first" : "second"} greeting.`,
  );
}

bindPreviewLanguage(language, false, updateExplanation);

function greetingSelection() {
  if (index < 0) return undefined;
  const before = document.createRange();
  before.selectNodeContents(source);
  before.setEndBefore(printLine);
  const line = printLine.textContent;
  const start = before.toString().length + line.length - line.trimStart().length;
  return { start, end: start + line.trim().length };
}

const handoff = bindWorkspaceHandoff(heroEditor, () => namesForm.hidden ? {
  code: source.textContent,
  name: "Main.java",
  origin: "example",
  lineEnding: "\n",
  language: language.value,
  selection: greetingSelection(),
} : null, { keepMatchingFile: false });
openWorkspace.addEventListener("click", () => handoff.request());

function renderTrace() {
  const greetings = names.slice(0, index + 1).map((name) => prefix + name);
  for (const line of loopLines) line.classList.toggle("code-line-active", index < 0 || line === printLine);
  nameValue.textContent = index < 0 ? "" : `name = ${JSON.stringify(names[index])}`;
  output.textContent = greetings.join("\n");
  step.textContent = index < 0 ? "Trace greeting" : index === names.length - 1 ? "Replay" : "Next name";
  updateExplanation();
}

step.addEventListener("click", () => {
  index = (index + 1) % names.length;
  renderTrace();
  announcement.textContent = prefix + names[index];
});

function closeNames() {
  namesForm.hidden = true;
  step.disabled = false;
  openWorkspace.disabled = false;
  edit.setAttribute("aria-expanded", "false");
  edit.focus();
}

edit.addEventListener("click", () => {
  if (!namesForm.hidden) {
    closeNames();
    return;
  }
  fields.forEach((field, position) => {
    field.value = names[position];
    field.setCustomValidity("");
  });
  namesForm.hidden = false;
  step.disabled = true;
  handoff.reset();
  openWorkspace.disabled = true;
  edit.setAttribute("aria-expanded", "true");
  fields[0].focus();
});

for (const field of fields) {
  field.addEventListener("input", () => field.setCustomValidity(""));
}
namesForm.querySelector("#greeting-cancel-names").addEventListener("click", closeNames);
namesForm.addEventListener("keydown", (event) => {
  if (event.key === "Escape" && !event.isComposing) {
    event.preventDefault();
    closeNames();
  }
});
namesForm.addEventListener("submit", (event) => {
  event.preventDefault();
  const blank = fields.find((field) => !field.value.trim());
  if (blank) {
    blank.setCustomValidity("Enter a name.");
    blank.reportValidity();
    return;
  }
  const next = fields.map((field) => field.value);
  if (next.some((name, position) => name !== names[position])) {
    names = next;
    literals.forEach((literal, position) => {
      literal.textContent = JSON.stringify(names[position]);
    });
    index = -1;
    announcement.textContent = "";
    renderTrace();
  }
  closeNames();
});
