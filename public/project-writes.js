import { readProject } from "./project-reads.js";

// Use the version the visitor actually saw. A stale write never falls back
// to an unconditional commit, including when the project has been deleted.
async function commit(auth, owner, id, makeWrite) {
  if (!id || id.includes("/") || owner.uid.includes("/")) throw new Error("Invalid project location.");
  const database = "projects/" + auth.app.options.projectId + "/databases/(default)";
  const document = database + "/documents/users/" + owner.uid + "/projects/" + id;
  const token = await owner.getIdToken();
  if (auth.currentUser?.uid !== owner.uid) throw new Error("Your account changed.");
  let response;
  try {
    response = await fetch("https://firestore.googleapis.com/v1/" + database + "/documents:commit", {
      method: "POST", credentials: "omit", cache: "no-store",
      headers: { Authorization: "Bearer " + token, "Content-Type": "application/json" },
      body: JSON.stringify({ writes: [makeWrite(document)] }),
    });
  } catch {
    throw new Error("Couldn’t confirm the change. Check your connection and My Projects.");
  }
  if (!response.ok) {
    const payload = await response.json().catch(() => null);
    if (["FAILED_PRECONDITION", "ABORTED", "NOT_FOUND", "ALREADY_EXISTS"].includes(payload?.error?.status))
      throw new Error("The project changed or was removed. Reopen it from My Projects or save a new copy.");
    throw new Error(response.status === 403 ? "Firestore denied this change. Check your account and project access." :
      "Couldn’t confirm the change. Check your connection and My Projects.");
  }
  const result = await response.json();
  return result.writeResults[0].updateTime;
}

export async function writeProject(auth, owner, id, changes, previous) {
  const fields = Object.fromEntries(Object.entries(changes).map(([key, value]) => [key, { stringValue: value }]));
  if (previous) fields.revision = { integerValue: String(previous.revision + 1) };
  const write = name => ({
    update: { name, fields },
    ...(previous ? { updateMask: { fieldPaths: Object.keys(fields) } } : {}),
    currentDocument: previous ? { updateTime: previous.updateTime } : { exists: false },
    updateTransforms: (previous ? ["updatedAt"] : ["createdAt", "updatedAt"]).map(fieldPath => ({
      fieldPath, setToServerValue: "REQUEST_TIME",
    })),
  });
  try {
    return await commit(auth, owner, id, write);
  } catch (failure) {
    // A commit may have succeeded even if the reply was lost. Inspect only
    // this document. Never replay a write using a freshly fetched version.
    if (auth.currentUser?.uid === owner.uid) {
      const file = await readProject(auth, owner, id, new AbortController().signal).catch(() => null);
      if (file && file.project.revision === (previous ? previous.revision + 1 : 0)) {
        const stored = { name: file.project.name, ...file.project.saved };
        if (Object.entries(changes).every(([key, value]) => value === stored[key])) return file.project.updateTime;
      }
    }
    throw failure;
  }
}

export function deleteProject(auth, owner, project) {
  return commit(auth, owner, project.id, name => ({
    delete: name, currentDocument: { updateTime: project.updateTime },
  }));
}
