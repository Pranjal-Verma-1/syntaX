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
  for (const key of ["name", "filename", "language", "updatedAt"]) url.searchParams.append("mask.fieldPaths", key);
  url.searchParams.set("orderBy", "updatedAt desc");
  url.searchParams.set("pageSize", "100");
  const projects = [];
  let page;
  do {
    if (page) url.searchParams.set("pageToken", page);
    // The REST transcoder expects a percent-encoded space in orderBy.
    const result = await read(auth, owner, url.href.replaceAll("+", "%20"), signal);
    for (const { name, fields } of result.documents ?? []) {
      projects.push({
        id: name.slice(name.lastIndexOf("/") + 1),
        name: fields.name.stringValue, filename: fields.filename.stringValue,
        language: fields.language.stringValue, updatedAt: fields.updatedAt.timestampValue,
      });
    }
    page = result.nextPageToken;
  } while (page);
  return projects;
}

export async function readProject(auth, owner, id, signal) {
  const url = ownerCollection(auth, owner) + "/" + encodeURIComponent(id);
  const { fields } = await read(auth, owner, url, signal);
  const source = fields.source.stringValue;
  return {
    name: fields.filename.stringValue, codeLanguage: fields.language.stringValue, origin: "import",
    code: source.replace(/\r\n?/g, "\n"), lineEnding: source.includes("\r\n") ? "\r\n" : "\n",
  };
}
