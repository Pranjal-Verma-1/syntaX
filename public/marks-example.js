import { fixedMarks, originalMarks } from "./java-examples.js";

const code = document.querySelector("#marks-code");
const output = document.querySelector("#marks-output");
const toggle = document.querySelector("#marks-toggle");
const workspace = document.querySelector("#marks-workspace");
const originalCode = document.createDocumentFragment();
originalCode.append(...Array.from(code.childNodes, (node) => node.cloneNode(true)));
const fixedCode = document.querySelector("#marks-fixed-code").content;
let fixed = false;

toggle.addEventListener("click", () => {
  fixed = !fixed;
  const example = fixed ? fixedMarks : originalMarks;
  code.replaceChildren((fixed ? fixedCode : originalCode).cloneNode(true));
  output.textContent = example.output;
  toggle.textContent = fixed ? "Undo" : "Apply fix";
  workspace.href = `/workspace?example=${example.id}`;
});
