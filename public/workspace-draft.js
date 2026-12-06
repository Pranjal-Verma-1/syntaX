const key = "syntax.workspace.draft.v1";
const origins = new Set(["import", "paste", "example"]);

export function readWorkspaceDraft(limit) {
  try {
    const data = JSON.parse(window.sessionStorage.getItem(key));
    if (!data) return null;
    const { code, name, origin, lineEnding } = data;
    if (typeof code !== "string" || !code.trim() || code.length > limit || code.includes("\r") ||
        typeof name !== "string" || !/\.java$/i.test(name) || !origins.has(origin) ||
        (lineEnding !== "\n" && lineEnding !== "\r\n")) return null;
    return { code, name, origin, lineEnding };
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
