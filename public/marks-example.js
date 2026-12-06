import { fixedMarks, originalMarks } from "./java-examples.js";
import { readAnswerLanguage, saveAnswerLanguage } from "./answer-language.js";
import { marksExplanations } from "./marks-explanations.js";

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
  copyStatus.textContent = "";
  linkFallback.hidden = true;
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

function exampleUrl() {
  const url = new URL("/", window.location.origin);
  url.search = new URLSearchParams({ example: exampleId(), lang: language.value });
  url.hash = card.id;
  return url.href;
}

copyButton.addEventListener("click", async () => {
  const url = exampleUrl();
  copyStatus.textContent = "";
  linkFallback.hidden = true;
  try {
    await navigator.clipboard.writeText(url);
    if (exampleUrl() === url) copyStatus.textContent = "Link copied";
  } catch {
    if (exampleUrl() !== url) return;
    copyStatus.textContent = "Clipboard unavailable. Copy the link below.";
    linkField.value = url;
    linkFallback.hidden = false;
    if (document.activeElement === copyButton) {
      linkField.focus();
      linkField.select();
    }
  }
});
