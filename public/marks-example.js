import { fixedMarks, originalMarks } from "./java-examples.js";
import { readAnswerLanguage, saveAnswerLanguage } from "./answer-language.js";
import { marksExplanations } from "./marks-explanations.js";
import { bindCopyExampleLink, homepageLink } from "./copy-example-link.js";

const card = document.querySelector("#preview-a-fix");
const code = document.querySelector("#marks-code");
const output = document.querySelector("#marks-output");
const toggle = document.querySelector("#marks-toggle");
const workspace = document.querySelector("#marks-workspace");
const language = document.querySelector("#marks-language");
const explanation = document.querySelector("#marks-explanation");
const copyButton = document.querySelector("#marks-copy-link");
const copyStatus = document.querySelector("#marks-copy-status");
const linkFallback = document.querySelector("#marks-link-fallback");
const linkField = document.querySelector("#marks-link-url");
const resetCopy = bindCopyExampleLink(copyButton, copyStatus, linkFallback, linkField, () =>
  homepageLink(card.id, { example: exampleId(), lang: language.value }),
);
const originalCode = document.querySelector("#marks-original-code").content;
const fixedCode = document.querySelector("#marks-fixed-code").content;
const hasSharedLanguage = Boolean(card.dataset.sharedLanguage);
let fixed = card.dataset.example === fixedMarks.id;
let storedLanguage = false;

function exampleId() {
  return (fixed ? fixedMarks : originalMarks).id;
}

function updateLanguageState() {
  explanation.lang = language.value === "hinglish" ? "hi-Latn" : "en";
  explanation.innerHTML = marksExplanations[language.value][Number(fixed)];
  const params = new URLSearchParams({ example: exampleId() });
  if (!storedLanguage) params.set("language", language.value);
  workspace.href = `/workspace?${params}`;
  resetCopy();
}

function syncLanguage() {
  const saved = readAnswerLanguage();
  if (saved !== null) language.value = saved;
  storedLanguage = saved !== null;
  updateLanguageState();
}

if (!hasSharedLanguage) {
  syncLanguage();
  window.addEventListener("pageshow", (event) => {
    if (event.persisted) syncLanguage();
  });
}
language.addEventListener("change", () => {
  storedLanguage = !hasSharedLanguage && saveAnswerLanguage(language.value);
  updateLanguageState();
});

toggle.addEventListener("click", () => {
  fixed = !fixed;
  const example = fixed ? fixedMarks : originalMarks;
  code.replaceChildren((fixed ? fixedCode : originalCode).cloneNode(true));
  output.textContent = example.output;
  toggle.textContent = fixed ? "Undo" : "Apply fix";
  updateLanguageState();
});
