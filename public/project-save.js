import { openAccountDialog, workspaceAuth } from "./account.js";

// Each explicit save creates a private snapshot. Firestore applies both timestamps
// in the same commit and checks the Firebase ID token against the owner's path.
async function createProject(auth, owner, id, project) {
  const token = await owner.getIdToken();
  if (auth.currentUser?.uid !== owner.uid) throw new Error("Account changed");
  const database = "projects/" + auth.app.options.projectId + "/databases/(default)";
  const fields = Object.fromEntries(Object.entries(project).map(([key, value]) => [key, { stringValue: value }]));
  return fetch("https://firestore.googleapis.com/v1/" + database + "/documents:commit", {
    method: "POST",
    headers: { Authorization: "Bearer " + token, "Content-Type": "application/json" },
    body: JSON.stringify({ writes: [{
      update: { name: database + "/documents/users/" + owner.uid + "/projects/" + id, fields },
      currentDocument: { exists: false },
      updateTransforms: ["createdAt", "updatedAt"].map(fieldPath => ({ fieldPath, setToServerValue: "REQUEST_TIME" })),
    }] }),
  });
}

export function setupProjectSave(readDocument) {
  const open = document.querySelector("#save-project");
  const dialog = document.querySelector("#project-dialog");
  const form = document.querySelector("#project-form");
  const input = document.querySelector("#project-name");
  const status = document.querySelector("#project-status");
  const save = form.querySelector('[type="submit"]');
  const close = document.querySelector("#project-close");
  let auth;
  let owner;
  let id;
  let busy = false;

  open.addEventListener("click", async () => {
    auth = await workspaceAuth();
    owner = auth?.currentUser;
    if (!owner) return openAccountDialog();
    if (dialog.open) return;
    id = crypto.randomUUID();
    input.value = readDocument().filename.replace(/\.[^.]+$/, "").slice(0, input.maxLength);
    input.disabled = false;
    save.hidden = false;
    status.textContent = "";
    dialog.showModal();
    input.focus();
    input.select();
  });

  close.addEventListener("click", () => dialog.close());
  dialog.addEventListener("close", () => open.focus());
  form.addEventListener("submit", async event => {
    event.preventDefault();
    if (busy || save.hidden) return;
    const project = { name: input.value.trim(), ...readDocument() };
    if (!project.name || !project.source.trim()) {
      status.textContent = project.name ? "Enter code before saving a project." : "Enter a project name.";
      return;
    }
    if (auth.currentUser?.uid !== owner.uid) {
      status.textContent = "Your account changed. Close this dialog and choose Save project again.";
      return;
    }
    busy = true;
    open.disabled = save.disabled = input.disabled = true;
    status.textContent = "Saving…";
    try {
      const response = await createProject(auth, owner, id, project);
      if (!response.ok) {
        status.textContent = response.status === 403 ? "Firestore denied this save. Check your account and project access."
          : "Couldn’t save to Firestore. Your code is still in the editor.";
        return;
      }
      status.textContent = "Project saved.";
      save.hidden = true;
      if (dialog.open) close.focus();
    } catch {
      status.textContent = "Couldn’t confirm the save. Check your connection and account.";
    } finally {
      busy = false;
      open.disabled = save.disabled = false;
      input.disabled = save.hidden;
    }
  });
}
