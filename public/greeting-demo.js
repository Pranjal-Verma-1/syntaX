import { greetingExample } from "./java-examples.js";
import { bindPreviewLanguage } from "./answer-language.js";

const heroEditor = document.querySelector("#workspace");
const step = heroEditor.querySelector("#greeting-step");
const nameValue = heroEditor.querySelector("#greeting-name");
const output = heroEditor.querySelector("#greeting-output");
const announcement = heroEditor.querySelector("#greeting-announcement");
const loopLines = heroEditor.querySelectorAll("[data-greeting-loop]");
const printLine = heroEditor.querySelector("#greeting-print-line");
const language = heroEditor.querySelector("#greeting-language");
const explanation = heroEditor.querySelector("#greeting-explanation");
const { names, prefix } = greetingExample;
const intro = {
  en: explanation.innerHTML,
  hinglish: "<code>for</code> loop array ke har naam par chalta hai. Har baar <code>name</code> mein us waqt ka naam hota hai aur <code>println</code> uski greeting print karta hai.",
};
let index = -1;

function updateExplanation() {
  const hinglish = language.value === "hinglish";
  explanation.lang = hinglish ? "hi-Latn" : "en";
  if (index < 0) {
    explanation.innerHTML = intro[language.value];
    return;
  }
  const name = names[index];
  explanation.innerHTML = hinglish
    ? `Ab <code>name</code> ki value ${name} hai. <code>println</code> ${index === 0 ? "pehli" : "doosri"} greeting print karta hai.`
    : `The current value of <code>name</code> is ${name}. <code>println</code> prints the ${index === 0 ? "first" : "second"} greeting.`;
}

bindPreviewLanguage(language, false, updateExplanation);

step.addEventListener("click", () => {
  index = (index + 1) % names.length;
  const greetings = names.slice(0, index + 1).map((name) => prefix + name);

  for (const line of loopLines) line.classList.toggle("code-line-active", line === printLine);
  nameValue.textContent = `name = ${JSON.stringify(names[index])}`;
  output.textContent = greetings.join("\n");
  step.textContent = index === names.length - 1 ? "Replay" : "Next name";
  updateExplanation();
  announcement.textContent = greetings.at(-1);
});
