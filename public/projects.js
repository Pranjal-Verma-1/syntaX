import { observeWorkspaceAccount, openAccountDialog } from "./account.js";
import { listProjects, readProject } from "./project-reads.js";
import { codeLanguages } from "./code-languages.js";
import { readWorkspaceDraft, saveWorkspaceHandoff, writeWorkspaceDraft } from "./workspace-draft.js";

const element = id => document.getElementById(id);
const list = element("projects-list");
const filter = element("project-filter");
const search = element("project-search");
const status = element("projects-status");
const retry = element("projects-retry");
const signIn = element("projects-sign-in");
const dialog = element("replace-draft");
const dateFormat = new Intl.DateTimeFormat(undefined, { dateStyle: "medium", timeStyle: "short" });
let auth, owner, request, opening, pending;
let projects = [];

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
    row.append(icon, details, saved, open);
    return row;
  });
  list.replaceChildren(...rows);
  filter.hidden = !projects.length;
  status.textContent = !projects.length ? "No saved projects yet. Start in the workspace and choose Save project." :
    !rows.length ? "No projects match your search." : rows.length + (rows.length === 1 ? " project" : " projects");
}

function reset() {
  request?.abort();
  request = undefined;
  opening?.abort();
  opening = undefined;
  pending = undefined;
  if (dialog.open) dialog.close();
  element("replace-description").textContent = "";
  search.value = "";
  projects = [];
  list.replaceChildren();
  retry.hidden = signIn.hidden = filter.hidden = true;
  status.textContent = "Loading projects…";
}

function isCurrent(controller) {
  return !controller.signal.aborted && owner && auth?.currentUser?.uid === owner.uid;
}

async function refresh() {
  reset();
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
    status.textContent = "Couldn’t prepare the workspace in this tab. Your draft is still available.";
    return;
  }
  location.assign("/workspace");
}

async function openProject(id) {
  if (!owner || owner.uid !== auth?.currentUser?.uid) return;
  opening?.abort();
  const controller = opening = new AbortController();
  status.textContent = "Opening project…";
  try {
    const file = await readProject(auth, owner, id, controller.signal);
    if (!isCurrent(controller)) return;
    status.textContent = "";
    enterWorkspace(file);
  } catch {
    if (isCurrent(controller)) status.textContent = "Couldn’t open this project. Choose Open project to try again.";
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
  enterWorkspace(null);
});
search.addEventListener("input", renderList);
signIn.addEventListener("click", openAccountDialog);
retry.addEventListener("click", () => auth ? refresh() : location.reload());
observeWorkspaceAccount((nextAuth, nextOwner) => {
  auth = nextAuth;
  owner = nextOwner;
  refresh();
});
window.addEventListener("pagehide", reset);
window.addEventListener("pageshow", event => { if (event.persisted) location.reload(); });
