import { observeWorkspaceAccount, openAccountDialog } from "./account.js";
import { listProjects, readProject } from "./project-reads.js";
import { writeProject, deleteProject } from "./project-writes.js";
import { codeLanguages } from "./code-languages.js";
import { readWorkspaceDraft, saveWorkspaceHandoff, writeWorkspaceDraft } from "./workspace-draft.js";

const element = id => document.getElementById(id);
const list = element("projects-list");
const filter = element("project-filter");
const search = element("project-search");
const status = element("projects-status");
const openStatus = element("project-open-status");
const retry = element("projects-retry");
const signIn = element("projects-sign-in");
const dialog = element("replace-draft");
const dateFormat = new Intl.DateTimeFormat(undefined, { dateStyle: "medium", timeStyle: "short" });
let auth, owner, request, opening, pending;
let projects = [];
const manageDialog = element("manage-project");
const manageName = element("manage-name");
let managing;

function showManagement(action, project) {
  if (manageDialog.open || owner?.uid !== auth?.currentUser?.uid) return;
  managing = { action, project, owner, id: crypto.randomUUID(), controller: new AbortController() };
  element("manage-title").textContent = action + " project";
  element("manage-question").textContent = action === "Delete"
    ? "Permanently delete “" + project.name + "”? This cannot be undone."
    : action === "Rename" ? "Choose a name for “" + project.name + "”." : "Save a separate copy of “" + project.name + "”.";
  element("manage-label").hidden = action === "Delete";
  manageName.required = action !== "Delete";
  manageName.value = action === "Duplicate" ? project.name.slice(0, 93) + " (copy)" : project.name;
  element("manage-status").textContent = "";
  element("manage-submit").textContent = action;
  element("manage-submit").disabled = false;
  element("manage-cancel").disabled = false;
  manageDialog.showModal();
  if (action === "Delete") element("manage-cancel").focus();
  else { manageName.focus(); manageName.select(); }
}

element("manage-cancel").addEventListener("click", () => manageDialog.close());
manageDialog.addEventListener("cancel", event => { if (managing?.busy) event.preventDefault(); });
element("manage-form").addEventListener("submit", async event => {
  event.preventDefault();
  const job = managing;
  if (!job || job.busy || job.owner.uid !== auth?.currentUser?.uid) return;
  const name = manageName.value.trim();
  if (job.action !== "Delete" && !name) {
    element("manage-status").textContent = "Enter a project name.";
    return;
  }
  const { action, project, controller } = job;
  job.busy = true;
  element("manage-submit").disabled = element("manage-cancel").disabled = true;
  element("manage-status").textContent = "Saving changes…";
  try {
    if (action === "Delete") await deleteProject(auth, job.owner, project);
    else if (action === "Rename") await writeProject(auth, job.owner, project.id, { name }, project);
    else {
      const file = await readProject(auth, job.owner, project.id, controller.signal);
      if (!isCurrent(controller)) return;
      if (project.updateTime !== file.project.updateTime) throw new Error("This project changed. Refresh the list before duplicating it.");
      await writeProject(auth, job.owner, job.id, { name, ...file.project.saved });
    }
    if (managing !== job || !isCurrent(controller)) return;
    manageDialog.close();
    await refresh(true);
    if (!search.hidden && !filter.hidden) search.focus();
  } catch (cause) {
    if (managing !== job || !isCurrent(controller)) return;
    element("manage-status").textContent = cause.message;
    retry.hidden = false;
  } finally {
    if (managing === job) {
      job.busy = false;
      element("manage-submit").disabled = element("manage-cancel").disabled = false;
    }
  }
});


function node(tag, text, className) {
  const el = document.createElement(tag);
  el.textContent = text;
  if (className) el.className = className;
  return el;
}

function renderList() {
  const query = search.value.trim().toLocaleLowerCase();
  const matches = projects.filter(project =>
    [project.name, project.filename, project.language].some(value => value.toLocaleLowerCase().includes(query)));
  const rows = matches.map(project => {
    const row = node("li", "", "project-row");
    const icon = node("span", "{ }", "project-file-icon");
    icon.setAttribute("aria-hidden", "true");
    const details = node("div", "", "project-details");
    const meta = node("p", "");
    meta.append(node("code", project.filename), " · " + codeLanguages[project.language].label);
    details.append(node("h2", project.name), meta);
    const saved = node("time", "Saved " + dateFormat.format(new Date(project.updatedAt)));
    saved.dateTime = project.updatedAt;
    const open = node("button", "Open project", "project-secondary");
    open.setAttribute("aria-label", "Open project: " + project.name);
    open.addEventListener("click", () => openProject(project.id));
    const actions = node("div", "", "project-row-actions");
    const menu = node("details", "", "project-menu");
    const toggle = node("summary", "•••");
    toggle.setAttribute("aria-label", "Actions for " + project.name);
    const choices = node("div", "", "project-menu-items");
    for (const action of ["Rename", "Duplicate", "Delete"]) {
      const choice = node("button", action);
      choice.addEventListener("click", () => {
        menu.open = false;
        toggle.focus();
        showManagement(action, project);
      });
      choices.append(choice);
    }
    menu.addEventListener("keydown", event => {
      if (event.key === "Escape") { menu.open = false; toggle.focus(); }
    });
    menu.addEventListener("focusout", event => { if (!menu.contains(event.relatedTarget)) menu.open = false; });
    menu.append(toggle, choices);
    actions.append(open, menu);
    row.append(icon, details, saved, actions);
    return row;
  });
  list.replaceChildren(...rows);
  filter.hidden = !projects.length;
  status.textContent = !projects.length ? "No saved projects yet. Start in the workspace and choose Save project." :
    !rows.length ? "No projects match your search." : rows.length + (rows.length === 1 ? " project" : " projects");
}

function reset(keepSearch = false) {
  managing?.controller.abort();
  managing = undefined;
  if (manageDialog.open) manageDialog.close();
  manageName.value = "";
  element("manage-question").textContent = "";
  request?.abort();
  request = undefined;
  opening?.abort();
  opening = undefined;
  pending = undefined;
  if (dialog.open) dialog.close();
  element("replace-description").textContent = "";
  if (!keepSearch) search.value = "";
  projects = [];
  openStatus.textContent = "";
  list.replaceChildren();
  retry.hidden = signIn.hidden = filter.hidden = true;
  status.textContent = "Loading projects…";
}

function isCurrent(controller) {
  return !controller.signal.aborted && owner && auth?.currentUser?.uid === owner.uid;
}

async function refresh(keepSearch = false) {
  reset(keepSearch);
  if (!auth) {
    status.textContent = "Couldn’t connect to sign-in. Check your connection and try again.";
    retry.hidden = false;
    return;
  }
  if (!owner) {
    status.textContent = "Sign in to see your saved projects.";
    signIn.hidden = false;
    return;
  }
  const controller = request = new AbortController();
  try {
    const result = await listProjects(auth, owner, controller.signal);
    if (!isCurrent(controller)) return;
    projects = result;
    renderList();
  } catch {
    if (!isCurrent(controller)) return;
    status.textContent = "Couldn’t load your projects. Check your connection and try again.";
    retry.hidden = false;
  }
}

function enterWorkspace(file, replace = false) {
  const draft = readWorkspaceDraft();
  if (draft && !replace && !(draft.code === file?.code && draft.name === file.name &&
      draft.project?.uid === file.project?.uid && draft.project?.id === file.project?.id &&
      draft.codeLanguage === file.codeLanguage && draft.lineEnding === file.lineEnding)) {
    pending = { file, draft };
    element("replace-description").textContent = file
      ? "Open " + file.name + " in place of your draft, " + draft.name + "?"
      : "Start a blank project in place of your draft, " + draft.name + "?";
    dialog.showModal();
    return;
  }
  const saved = file ? saveWorkspaceHandoff(file) : !draft || writeWorkspaceDraft(null);
  if (!saved) {
    openStatus.textContent = "Couldn’t prepare the workspace in this tab. Your draft is still available.";
    return;
  }
  location.assign("/workspace");
}

async function openProject(id) {
  if (!owner || owner.uid !== auth?.currentUser?.uid) return;
  opening?.abort();
  const controller = opening = new AbortController();
  openStatus.textContent = "Opening project…";
  try {
    const file = await readProject(auth, owner, id, controller.signal);
    if (!isCurrent(controller)) return;
    openStatus.textContent = "";
    enterWorkspace(file);
  } catch {
    if (isCurrent(controller)) openStatus.textContent = "Couldn’t open this project. Choose Open project to try again.";
  }
}

element("replace-confirm").addEventListener("click", () => {
  const choice = pending;
  pending = undefined;
  dialog.close();
  if (!choice || (choice.file && auth?.currentUser?.uid !== owner?.uid)) return;
  const latest = readWorkspaceDraft();
  enterWorkspace(choice.file, JSON.stringify(latest) === JSON.stringify(choice.draft));
});
element("keep-draft").addEventListener("click", () => dialog.close());
dialog.addEventListener("close", () => { if (!dialog.open) pending = undefined; });
element("new-project").addEventListener("click", () => {
  // Cancel an in-flight open so it cannot replace a later choice.
  opening?.abort();
  openStatus.textContent = "";
  enterWorkspace(null);
});
search.addEventListener("input", renderList);
signIn.addEventListener("click", openAccountDialog);
retry.addEventListener("click", () => {
  if (!auth) return location.reload();
  status.focus({ preventScroll: true });
  refresh(true);
});
observeWorkspaceAccount((nextAuth, nextOwner) => {
  auth = nextAuth;
  owner = nextOwner;
  refresh();
});
window.addEventListener("pagehide", () => reset());
window.addEventListener("pageshow", event => { if (event.persisted) location.reload(); });
