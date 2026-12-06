import { fixedMarks, originalMarks } from "./java-examples.js";
import { readAnswerLanguage, saveAnswerLanguage } from "./answer-language.js";

const explanations = {
  en: [
    "Both operands are integers, so 17 / 2 gives 8. Assigning 8 to a `double` gives 8.0.",
    "Casting `totalMarks` to `double` before division gives 8.5.",
  ],
  hinglish: [
    "Dono operands `int` hain, isliye 17 / 2 ka result 8 aata hai. `double` mein assign hone par woh 8.0 ban jaata hai.",
    "Division se pehle `totalMarks` ko `double` mein cast karne par result 8.5 aata hai.",
  ],
};

const code = document.querySelector("#marks-code");
const output = document.querySelector("#marks-output");
const toggle = document.querySelector("#marks-toggle");
const workspace = document.querySelector("#marks-workspace");
const language = document.querySelector("#marks-language");
const explanation = document.querySelector("#marks-explanation");
const originalCode = document.createDocumentFragment();
originalCode.append(...Array.from(code.childNodes, (node) => node.cloneNode(true)));
const fixedCode = document.querySelector("#marks-fixed-code").content;
let fixed = false;
let storedLanguage;

function updateExplanation() {
  const text = explanations[language.value][Number(fixed)];
  explanation.lang = language.value === "hinglish" ? "hi-Latn" : "en";
  explanation.replaceChildren(...text.split("`").map((part, index) => {
    if (index % 2 === 0) return part;
    const token = document.createElement("code");
    token.textContent = part;
    return token;
  }));
}

function updateWorkspaceLink() {
  const params = new URLSearchParams({ example: (fixed ? fixedMarks : originalMarks).id });
  if (!storedLanguage) params.set("language", language.value);
  workspace.href = `/workspace?${params}`;
}

function syncLanguage() {
  language.value = readAnswerLanguage() ?? language.value;
  storedLanguage = saveAnswerLanguage(language.value);
  updateExplanation();
  updateWorkspaceLink();
}

syncLanguage();
window.addEventListener("pageshow", (event) => {
  if (event.persisted) syncLanguage();
});
language.addEventListener("change", () => {
  storedLanguage = saveAnswerLanguage(language.value);
  updateExplanation();
  updateWorkspaceLink();
});

toggle.addEventListener("click", () => {
  fixed = !fixed;
  const example = fixed ? fixedMarks : originalMarks;
  code.replaceChildren((fixed ? fixedCode : originalCode).cloneNode(true));
  output.textContent = example.output;
  toggle.textContent = fixed ? "Undo" : "Apply fix";
  updateExplanation();
  updateWorkspaceLink();
});
