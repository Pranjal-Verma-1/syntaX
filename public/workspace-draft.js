export const workspaceCodeLimit = 12_000;

const key = "syntax.workspace.draft.v1";
const handoffKey = "syntax.workspace.snippet-handoff.v1";
const origins = new Set(["import", "paste", "example"]);

function parseDraft(value, limit) {
  const data = JSON.parse(value);
  if (!data) return null;
  const { code, name, origin, lineEnding } = data;
  if (typeof code !== "string" || !code.trim() || code.length > limit || code.includes("\r") ||
      typeof name !== "string" || !/\.java$/i.test(name) || !origins.has(origin) ||
      (lineEnding !== "\n" && lineEnding !== "\r\n")) return null;
  return { code, name, origin, lineEnding };
}

export function readWorkspaceDraft(limit = workspaceCodeLimit) {
  try {
    return parseDraft(window.sessionStorage.getItem(key), limit);
  } catch {
    return null;
  }
}

export function writeWorkspaceDraft(draft) {
  try {
    if (draft) window.sessionStorage.setItem(key, JSON.stringify(draft));
    else window.sessionStorage.removeItem(key);
    return true;
  } catch {
    return false;
  }
}

export function saveWorkspaceHandoff(draft) {
  try {
    const storage = window.sessionStorage;
    storage.setItem(handoffKey, JSON.stringify(draft));
    if (writeWorkspaceDraft(draft)) return true;
    storage.removeItem(handoffKey);
    return false;
  } catch {
    return false;
  }
}

export function consumeWorkspaceHandoff() {
  try {
    const storage = window.sessionStorage;
    const pending = storage.getItem(handoffKey);
    if (pending === null) return null;

    storage.removeItem(handoffKey);
    return parseDraft(pending, workspaceCodeLimit);
  } catch {
    return null;
  }
}
