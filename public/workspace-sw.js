const version = "__WORKSPACE_OFFLINE_VERSION__";
const paths = "__WORKSPACE_OFFLINE_ASSETS__";
const cachePrefix = "syntax-workspace-shell-";
const cacheName = cachePrefix + version;
const workspacePath = "/workspace";
const workspacePages = new Set([workspacePath, "/workspace/", "/workspace.html"]);
const staticPaths = new Set(paths.filter((path) => path !== workspacePath));

self.addEventListener("install", (event) => {
  event.waitUntil(installWorkspace());
});

async function installWorkspace() {
  try {
    const cache = await caches.open(cacheName);
    const requests = paths.map((path) => new Request(new URL(path, self.location.origin), {
      cache: "reload",
      credentials: "omit",
      redirect: "error",
    }));
    await cache.addAll(requests);
    // A deployment can change while the downloads are in flight.
    const entries = await Promise.all(requests.map((request) => cache.match(request)));
    if (entries.some((entry) => entry?.headers.get("X-SyntaX-Workspace-Version") !== version)) {
      throw new Error("The workspace assets are from different releases.");
    }
  } catch (error) {
    await caches.delete(cacheName);
    throw error;
  }
}

self.addEventListener("activate", (event) => {
  event.waitUntil(activateWorkspace());
});

self.addEventListener("message", (event) => {
  const activate = event.data === "activate-workspace-update";
  if ((!activate && event.data !== "check-workspace-update") || !event.ports[0] ||
      event.source?.type !== "window" || !workspacePages.has(new URL(event.source.url).pathname)) return;
  event.waitUntil(handleUpdateRequest(event.source.id, event.ports[0], activate));
});

async function handleUpdateRequest(requester, reply, activate) {
  try {
    const windows = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
    if (!windows.some((client) => client.id === requester && workspacePages.has(new URL(client.url).pathname))) {
      reply.postMessage("unavailable");
      return;
    }
    if (windows.some((client) => client.id !== requester && workspacePages.has(new URL(client.url).pathname))) {
      reply.postMessage("other-tabs");
      return;
    }
    if (activate) await self.skipWaiting();
    else reply.postMessage("clear");
  } catch {
    reply.postMessage("unavailable");
  }
}

async function activateWorkspace() {
  const names = await caches.keys();
  await Promise.all(names.filter((name) => name.startsWith(cachePrefix) && name !== cacheName)
    .map((name) => caches.delete(name)));
  await self.clients.claim();
}

self.addEventListener("fetch", (event) => {
  const { request } = event;
  const { origin, pathname, search } = new URL(request.url);
  if (request.method !== "GET" || origin !== self.location.origin) return;
  if (request.mode === "navigate" && workspacePages.has(pathname)) {
    // The browser retains the navigation URL, including its example and language parameters.
    event.respondWith(workspacePage(request));
  } else if (!search && staticPaths.has(pathname)) {
    event.respondWith(cachedAsset(pathname, request));
  }
});

async function workspacePage(request) {
  if (self.navigator.onLine !== false) {
    try {
      const response = await fetch(request);
      if (response.ok && response.headers.get("X-SyntaX-Workspace-Version") === version) return response;
    } catch {
      // The shell can also serve a reload when the connection fails without an offline signal.
    }
  }
  return cachedAsset(workspacePath, request);
}

async function cachedAsset(path, request) {
  const cached = await caches.match(new URL(path, self.location.origin), { cacheName });
  return cached ?? fetch(request);
}
