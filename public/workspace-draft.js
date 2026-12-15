import { codeLanguages } from "./code-languages.js";
import { isAnswerLanguage } from "./answer-language.js";

export const workspaceCodeLimit = 12_000;

const key = "syntax.workspace.draft.v1";
const handoffKey = "syntax.workspace.snippet-handoff.v1";
const origins = new Set(["import", "paste", "example"]);

function parseDraft(data, limit) {
  if (!data) return null;
  const { code, name, origin, lineEnding, baseline, codeLanguage = "java" } = data;
  if (typeof code !== "string" || !code.trim() || code.length > limit || code.includes("\r") ||
      typeof name !== "string" || !/\.(?:java|py)$/i.test(name) || !origins.has(origin) ||
      typeof codeLanguage !== "string" || !Object.hasOwn(codeLanguages, codeLanguage) ||
      (lineEnding !== "\n" && lineEnding !== "\r\n")) return null;
  const draft = { code, name, origin, lineEnding, codeLanguage };
  const project = data.project;
  if (project && typeof project.id === "string" && project.id && !project.id.includes("/") &&
      typeof project.uid === "string" && project.uid && typeof project.name === "string" &&
      typeof project.updateTime === "string" && Number.isSafeInteger(project.revision) && project.revision >= 0 &&
      typeof project.saved?.source === "string" && typeof project.saved.filename === "string" &&
      Object.hasOwn(codeLanguages, project.saved.language)) draft.project = project;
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

function handoffSelection(code, selection) {
  const { start, end } = selection ?? {};
  if (!Number.isInteger(start) || !Number.isInteger(end) ||
      start < 0 || end <= start || end > code.length || !code.slice(start, end).trim()) return undefined;
  return { start, end };
}

export function saveWorkspaceHandoff(draft, { language, selection } = {}) {
  try {
    const storage = window.sessionStorage;
    const opening = { ...draft, baseline: { code: draft.code, kind: "open" } };
    const preferences = isAnswerLanguage(language) ? { language } : {};
    storage.setItem(handoffKey, JSON.stringify({ ...opening, ...preferences, selection: handoffSelection(draft.code, selection) }));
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
    if (!draft) return null;
    return {
      ...draft,
      ...(isAnswerLanguage(opening.language) ? { language: opening.language } : {}),
      selection: handoffSelection(draft.code, opening.selection),
    };
  } catch {
    return null;
  }
}
