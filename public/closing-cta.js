import { readWorkspaceDraft, saveWorkspaceHandoff, workspaceCodeLimit } from "./workspace-draft.js";

const form = document.querySelector("#closing-form");
const editor = document.querySelector("#closing-source");
const open = document.querySelector("#closing-open");
const status = document.querySelector("#closing-status");
const choice = document.querySelector("#closing-draft-choice");
const question = document.querySelector("#closing-draft-message");

function validate() {
  const tooLong = editor.value.length > workspaceCodeLimit;
  if (tooLong) editor.setAttribute("aria-invalid", "true");
  else editor.removeAttribute("aria-invalid");
  status.textContent = tooLong ? `Use ${workspaceCodeLimit.toLocaleString("en-US")} characters or fewer.` : "";
  return !tooLong;
}

function showChoice(show) {
  choice.hidden = !show;
  open.hidden = show;
}

function openWorkspace(usePastedCode = false) {
  if (!validate()) {
    editor.focus();
    return;
  }

  const code = editor.value;
  if (!code.trim()) {
    window.location.assign("/workspace");
    return;
  }

  const draft = readWorkspaceDraft();
  if (draft && draft.code !== code && !usePastedCode) {
    question.textContent = `You have a saved draft, ${draft.name}.`;
    showChoice(true);
    question.focus();
    return;
  }

  const handoff = draft?.code === code
    ? draft
    : { code, name: "Main.java", origin: "paste", lineEnding: "\n" };
  if (!saveWorkspaceHandoff(handoff)) {
    status.textContent = "Couldn’t transfer your snippet in this tab. Your code is still here.";
    return;
  }
  window.location.assign("/workspace");
}

form.addEventListener("submit", (event) => {
  event.preventDefault();
  openWorkspace();
});
editor.addEventListener("input", () => {
  showChoice(false);
  validate();
});
document.querySelector("#closing-use-paste").addEventListener("click", () => openWorkspace(true));
document.querySelector("#closing-keep-draft").addEventListener("click", () => window.location.assign("/workspace"));
