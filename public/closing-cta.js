import { workspaceCodeLimit } from "./workspace-draft.js";
import { bindWorkspaceHandoff } from "./workspace-handoff.js";

const form = document.querySelector("#closing-form");
const editor = document.querySelector("#closing-source");
const status = document.querySelector("#closing-status");

function validate() {
  const tooLong = editor.value.length > workspaceCodeLimit;
  if (tooLong) editor.setAttribute("aria-invalid", "true");
  else editor.removeAttribute("aria-invalid");
  status.textContent = tooLong ? `Use ${workspaceCodeLimit.toLocaleString("en-US")} characters or fewer.` : "";
  return !tooLong;
}

const handoff = bindWorkspaceHandoff(form, () => {
  if (!validate()) {
    editor.focus();
    return null;
  }
  return { code: editor.value, name: "Main.java", origin: "paste", lineEnding: "\n" };
});

form.addEventListener("submit", (event) => {
  event.preventDefault();
  handoff.request();
});
editor.addEventListener("input", () => {
  handoff.reset();
  validate();
});
