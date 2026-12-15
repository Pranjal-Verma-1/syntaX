import { readWorkspaceDraft, saveWorkspaceHandoff, workspaceCodeLimit } from "./workspace-draft.js";

export function bindWorkspaceHandoff(root, readOpening, { keepMatchingFile = true } = {}) {
  const open = root.querySelector("[data-handoff-open]");
  const status = root.querySelector("[data-handoff-status]");
  const choice = root.querySelector("[data-handoff-choice]");
  const message = root.querySelector("[data-handoff-message]");
  const navigate = () => window.location.assign("/workspace");

  function reset() {
    choice.hidden = true;
    open.hidden = false;
    status.textContent = "";
  }

  function request(replace = false) {
    const opening = readOpening();
    if (!opening) return;
    const { language, selection, ...file } = opening;
    if (!file.code.trim()) {
      navigate();
      return;
    }
    if (file.code.length > workspaceCodeLimit) {
      status.textContent = `Use ${workspaceCodeLimit.toLocaleString("en-US")} characters or fewer.`;
      return;
    }

    const draft = readWorkspaceDraft();
    const matches = !draft?.project && draft?.code === file.code && draft.codeLanguage === (file.codeLanguage ?? "java") && (keepMatchingFile ||
      (draft.name === file.name && draft.origin === file.origin && draft.lineEnding === file.lineEnding));
    if (draft && !matches && !replace) {
      message.textContent = `You have a saved draft, ${draft.name}.`;
      choice.hidden = false;
      open.hidden = true;
      message.focus();
      return;
    }

    if (!saveWorkspaceHandoff(matches && keepMatchingFile ? draft : file, { language, selection })) {
      status.textContent = "Couldn’t transfer your snippet in this tab. Your code is still here.";
      return;
    }
    navigate();
  }

  root.querySelector("[data-handoff-replace]").addEventListener("click", () => request(true));
  root.querySelector("[data-handoff-keep]").addEventListener("click", navigate);
  root.querySelector("[data-handoff-cancel]")?.addEventListener("click", () => {
    reset();
    open.focus();
  });
  return { request, reset };
}
