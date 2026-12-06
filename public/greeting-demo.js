import { greetingExample } from "./java-examples.js";

const heroEditor = document.querySelector("#workspace");
const step = heroEditor.querySelector("#greeting-step");
const nameValue = heroEditor.querySelector("#greeting-name");
const output = heroEditor.querySelector("#greeting-output");
const announcement = heroEditor.querySelector("#greeting-announcement");
const loopLines = heroEditor.querySelectorAll("[data-greeting-loop]");
const printLine = heroEditor.querySelector("#greeting-print-line");
const { names, prefix } = greetingExample;
let index = -1;

step.addEventListener("click", () => {
  index = (index + 1) % names.length;
  const greetings = names.slice(0, index + 1).map((name) => prefix + name);

  for (const line of loopLines) line.classList.toggle("code-line-active", line === printLine);
  nameValue.textContent = `name = ${JSON.stringify(names[index])}`;
  output.textContent = greetings.join("\n");
  step.textContent = index === names.length - 1 ? "Replay" : "Next name";
  announcement.textContent = greetings.at(-1);
});
