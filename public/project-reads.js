// Firestore checks the signed-in user's ID token. List only metadata, then
// fetch the selected document's source when the visitor asks to open it.
function ownerCollection(auth, owner) {
  const project = encodeURIComponent(auth.app.options.projectId);
  return "https://firestore.googleapis.com/v1/projects/" + project +
    "/databases/(default)/documents/users/" + encodeURIComponent(owner.uid) + "/projects";
}

async function read(auth, owner, url, signal) {
  const token = await owner.getIdToken();
  if (signal.aborted || auth.currentUser?.uid !== owner.uid) throw new Error("Account changed");
  const response = await fetch(url, {
    signal, cache: "no-store", credentials: "omit", headers: { Authorization: "Bearer " + token },
  });
  if (!response.ok) throw new Error("Project read failed");
  return response.json();
}

export async function listProjects(auth, owner, signal) {
  const url = new URL(ownerCollection(auth, owner));
  for (const key of ["name", "filename", "language", "updatedAt", "revision"]) url.searchParams.append("mask.fieldPaths", key);
  url.searchParams.set("pageSize", "100");
  const projects = [];
  let page;
  do {
    if (page) url.searchParams.set("pageToken", page);
    const result = await read(auth, owner, url, signal);
    for (const { name, fields, updateTime } of result.documents ?? []) {
      projects.push({
        updateTime, revision: Number(fields.revision?.integerValue ?? 0),
        id: name.slice(name.lastIndexOf("/") + 1),
        name: fields.name.stringValue, filename: fields.filename.stringValue,
        language: fields.language.stringValue, updatedAt: fields.updatedAt.timestampValue,
      });
    }
    page = result.nextPageToken;
  } while (page);
  // Firestore returns UTC timestamps with optional fractional seconds. Strip
  // the trailing Z so a fractional second sorts after the same whole second.
  return projects.sort((a, b) => b.updatedAt.slice(0, -1).localeCompare(a.updatedAt.slice(0, -1)));
}

export async function readProject(auth, owner, id, signal) {
  const url = ownerCollection(auth, owner) + "/" + encodeURIComponent(id);
  const { fields, updateTime } = await read(auth, owner, url, signal);
  const source = fields.source.stringValue;
  return {
    name: fields.filename.stringValue, codeLanguage: fields.language.stringValue, origin: "import",
    project: { id, uid: owner.uid, name: fields.name.stringValue, updateTime, revision: Number(fields.revision?.integerValue ?? 0),
      saved: { filename: fields.filename.stringValue, language: fields.language.stringValue, source: source.replace(/\r\n?/g, "\n") } },
    code: source.replace(/\r\n?/g, "\n"), lineEnding: source.includes("\r\n") ? "\r\n" : "\n",
  };
}
