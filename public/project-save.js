import { observeWorkspaceAccount, openAccountDialog, workspaceAuth } from "./account.js";
import { writeProject } from "./project-writes.js";

export function setupProjectSave({ readDocument, project, documentVersion, attach }) {
  const el = id => document.getElementById(id);
  const dialog = el("project-dialog");
  const input = el("project-name");
  const status = el("project-status");
  const state = el("project-save-state");
  const submit = el("project-form").querySelector('[type="submit"]');
  let auth, account, operation, creating, error;
  function sync() {
    const doc = readDocument();
    const ref = project();
    const same = ref?.uid === account?.uid && ref?.saved && Object.keys(doc).every(k => doc[k] === ref.saved[k]);
    const busy = Boolean(operation);
    const failure = error?.version === documentVersion() && error.message;
    state.dataset.state = busy ? "saving" : failure ? "failed" : same ? "saved" : "unsaved";
    state.textContent = busy ? "Saving…" : failure ? "Save failed. " + failure :
      same ? "Saved · " + ref.name : ref && ref.uid !== account?.uid ? "Unsaved · Open the original account or save as a new project." : "Unsaved";
    state.hidden = !doc.source && !ref && !busy && !failure;
    el("save-project").disabled = busy;
    el("save-as-new").disabled = busy;
    submit.disabled = input.disabled = busy;
  }

  observeWorkspaceAccount((nextAuth, user) => {
    if (account?.uid !== user?.uid) {
      operation = creating = error = undefined;
      if (dialog.open) dialog.close();
    }
    auth = nextAuth;
    account = user;
    sync();
  });

  async function persist(owner, id, name, previous) {
    if (operation || auth?.currentUser?.uid !== owner.uid) return;
    const source = readDocument();
    const version = documentVersion();
    if (!source.source.trim() || !name) {
      error = { version, message: "Enter code and a project name before saving." };
      status.textContent = error.message;
      sync();
      return;
    }
    const job = operation = {};
    error = undefined;
    status.textContent = "Saving…";
    sync();
    try {
      const updateTime = await writeProject(auth, owner, id, { name, ...source }, previous);
      if (operation !== job || auth.currentUser?.uid !== owner.uid || version !== documentVersion()) return;
      attach({ uid: owner.uid, id, name, updateTime, revision: previous ? previous.revision + 1 : 0, saved: source });
      if (dialog.open) dialog.close();
      creating = undefined;
    } catch (cause) {
      if (operation !== job || auth.currentUser?.uid !== owner.uid || version !== documentVersion()) return;
      error = { version, message: cause.message };
      status.textContent = error.message;
    } finally {
      if (operation === job) {
        operation = undefined;
        sync();
      }
    }
  }

  async function start(asNew) {
    auth = await workspaceAuth();
    const owner = auth?.currentUser;
    if (!owner) return openAccountDialog();
    if (operation || dialog.open) return;
    const ref = project();
    if (ref && !asNew) {
      if (owner.uid !== ref.uid) {
        error = { version: documentVersion(), message: "Use the original account or choose Save as new project." };
        sync();
        return;
      }
      if (Object.entries(readDocument()).every(([key, value]) => value === ref.saved[key])) return;
      return persist(owner, ref.id, ref.name, ref);
    }
    if (!creating || creating.owner.uid !== owner.uid || creating.version !== documentVersion() || creating.asNew !== asNew) {
      creating = { id: crypto.randomUUID(), owner, version: documentVersion(), asNew };
    }
    el("project-title").textContent = asNew ? "Save as new project" : "Save project";
    input.value = ref?.uid === owner.uid ? (ref.name.slice(0, 93) + " (copy)") : readDocument().filename.replace(/\.[^.]+$/, "").slice(0,100);
    status.textContent = "";
    dialog.showModal();
    input.focus();
    input.select();
  }
  el("save-project").addEventListener("click", () => start(false));
  el("save-as-new").addEventListener("click", () => start(true));
  el("project-close").addEventListener("click", () => dialog.close());
  dialog.addEventListener("cancel", event => { if (operation) event.preventDefault(); });
  dialog.addEventListener("close", () => el("save-project").focus());
  el("project-form").addEventListener("submit", event => {
    event.preventDefault();
    if (creating && creating.version === documentVersion()) persist(creating.owner, creating.id, input.value.trim(), null);
  });
  sync();
  return { sync };
}
