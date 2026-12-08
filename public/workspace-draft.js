import { isAnswerLanguage } from "./answer-language.js";

export const workspaceCodeLimit = 12_000;

const key = "syntax.workspace.draft.v1";
const handoffKey = "syntax.workspace.snippet-handoff.v1";
const origins = new Set(["import", "paste", "example"]);

function parseDraft(data, limit) {
  if (!data) return null;
  const { code, name, origin, lineEnding, baseline } = data;
  if (typeof code !== "string" || !code.trim() || code.length > limit || code.includes("\r") ||
      typeof name !== "string" || !/\.java$/i.test(name) || !origins.has(origin) ||
      (lineEnding !== "\n" && lineEnding !== "\r\n")) return null;
  const draft = { code, name, origin, lineEnding };
  if (typeof baseline?.code === "string" && baseline.code.length <= limit && !baseline.code.includes("\r") &&
      (baseline.kind === "open" || baseline.kind === "restore")) {
    draft.baseline = { code: baseline.code, kind: baseline.kind };
  }
  return draft;
}

export function readWorkspaceDraft(limit = workspaceCodeLimit) {
  try {
    return parseDraft(JSON.parse(window.sessionStorage.getItem(key)), limit);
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

export function saveWorkspaceHandoff(draft, { language } = {}) {
  try {
    const storage = window.sessionStorage;
    const opening = { ...draft, baseline: { code: draft.code, kind: "open" } };
    const preferences = isAnswerLanguage(language) ? { language } : {};
    storage.setItem(handoffKey, JSON.stringify({ ...opening, ...preferences }));
    if (writeWorkspaceDraft(opening)) return true;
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
    const opening = JSON.parse(pending);
    const draft = parseDraft(opening, workspaceCodeLimit);
    return draft && (isAnswerLanguage(opening.language) ? { ...draft, language: opening.language } : draft);
  } catch {
    return null;
  }
}
