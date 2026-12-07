export function setupWorkspaceUpdate({ isBusy, hasPageOnlyContent, saveDraft, lock, reload, offerDownload }) {
  if (!("serviceWorker" in navigator)) return;

  const workers = navigator.serviceWorker;
  const workerPath = "/workspace-sw.js";
  const cacheStatus = document.querySelector("#workspace-cache-status");
  const status = document.querySelector("#workspace-update-status");
  const button = document.querySelector("#workspace-update-button");
  const observed = new WeakSet();
  let registration;
  let checking = false;
  let activation;
  let message = "";

  function sync() {
    const controlled = workers.controller?.scriptURL === new URL(workerPath, location.origin).href;
    const waiting = controlled && registration?.waiting?.state === "installed";
    const busy = isBusy();
    const readiness = controlled ? "Ready for offline reload." : "";
    if (cacheStatus.textContent !== readiness) cacheStatus.textContent = readiness;
    button.hidden = !waiting;
    button.disabled = busy || Boolean(activation);
    const feedback = activation ? "Updating workspace…"
      : waiting && busy ? "Update ready. Stop or finish the current request to update."
      : waiting ? message || "Update ready" : "";
    if (status.textContent !== feedback) status.textContent = feedback;
  }

  function finishActivation() {
    const previous = activation;
    activation = undefined;
    clearTimeout(previous.timeout);
    previous.port.close();
    lock(false);
    return previous;
  }

  workers.addEventListener("controllerchange", () => {
    if (activation && workers.controller === activation.worker) {
      finishActivation();
      reload();
      return;
    }
    sync();
  });

  function watch(worker) {
    if (!worker || observed.has(worker)) return;
    observed.add(worker);
    worker.addEventListener("statechange", sync);
  }

  async function checkForUpdate() {
    if (checking) return;
    checking = true;
    try {
      if (!registration) {
        registration = await workers.getRegistration(location.href);
        if (!registration && navigator.onLine !== false) {
          registration = await workers.register(workerPath, { scope: "/workspace" });
        }
        registration?.addEventListener("updatefound", () => watch(registration.installing));
      }
      watch(registration?.installing);
      watch(registration?.waiting);
      sync();
      if (registration && navigator.onLine !== false) await registration.update();
    } catch {
      // The active workspace can still be used when an update check fails.
    } finally {
      checking = false;
      sync();
    }
  }

  button.addEventListener("click", () => {
    const worker = registration?.waiting;
    if (activation || !workers.controller || worker?.state !== "installed" || isBusy()) return;
    if (hasPageOnlyContent() && !window.confirm(
      "Reloading clears compiler diagnostics, answers, and follow-up questions in this tab. Continue?"
    )) return;
    if (!saveDraft()) {
      message = "Your draft couldn’t be saved. Use Download .java to keep a copy of your code.";
      sync();
      offerDownload();
      return;
    }

    const channel = new MessageChannel();
    function onUnavailable(reason) {
      if (activation?.port !== channel.port1) return;
      finishActivation();
      message = reason === "other-tabs"
        ? "Update ready. Close other workspace tabs, then try again."
        : "The workspace couldn’t update. Try again.";
      sync();
      if (!button.hidden) button.focus();
    }
    const timeout = setTimeout(onUnavailable, 8000);
    activation = { worker, port: channel.port1, timeout };
    channel.port1.onmessage = ({ data }) => onUnavailable(data);
    message = "";
    sync();
    lock(true);
    try {
      worker.postMessage("activate-workspace-update", [channel.port2]);
    } catch {
      onUnavailable();
    }
  });

  document.addEventListener("visibilitychange", () => {
    if (!document.hidden) checkForUpdate();
  });
  window.addEventListener("online", checkForUpdate);
  window.addEventListener("pageshow", checkForUpdate);
  sync();
  checkForUpdate();
  return { sync };
}
