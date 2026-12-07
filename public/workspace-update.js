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
  let candidate;
  let eligibility;
  let probe;
  let fallback;

  function sync() {
    const controlled = workers.controller?.scriptURL === new URL(workerPath, location.origin).href;
    const waiting = controlled && registration?.waiting?.state === "installed" ? registration.waiting : undefined;
    if (waiting !== candidate) {
      cancelProbe();
      candidate = waiting;
      eligibility = undefined;
      message = "";
      recheckTabs();
    }
    const blocked = eligibility === "other-tabs";
    const busy = isBusy();
    const readiness = controlled ? "Ready for offline reload." : "";
    if (cacheStatus.textContent !== readiness) cacheStatus.textContent = readiness;
    button.hidden = !waiting;
    button.disabled = busy || Boolean(activation) || !eligibility || blocked;
    const feedback = activation ? "Updating workspace…"
      : waiting && blocked ? "Close the other workspace tab to update"
      : waiting && busy ? "Update ready. Stop or finish the current request to update."
      : waiting && eligibility ? message || "Update ready" : "";
    if (status.textContent !== feedback) status.textContent = feedback;
    if (blocked && waiting && !activation && !document.hidden) {
      if (!probe && !fallback) fallback = setTimeout(recheckTabs, 2000);
    } else {
      clearTimeout(fallback);
      fallback = undefined;
    }
  }

  function cancelProbe() {
    clearTimeout(fallback);
    fallback = undefined;
    if (!probe) return;
    clearTimeout(probe.timeout);
    probe.port.close();
    probe = undefined;
  }

  function recheckTabs() {
    if (!candidate || candidate.state !== "installed" || activation || probe) return;
    cancelProbe();
    const channel = new MessageChannel();
    function finish(result) {
      if (probe?.port !== channel.port1) return;
      cancelProbe();
      if (result === "clear" || result === "other-tabs") {
        eligibility = result;
        if (result === "other-tabs") message = "";
      } else {
        // Older waiting workers still recheck clients on explicit activation.
        eligibility ??= "unavailable";
      }
      sync();
    }
    probe = { port: channel.port1, timeout: setTimeout(finish, 4000) };
    channel.port1.onmessage = ({ data }) => finish(data);
    try {
      candidate.postMessage("check-workspace-update", [channel.port2]);
    } catch {
      queueMicrotask(finish);
    }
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
    if (button.disabled || activation || !workers.controller || worker?.state !== "installed" || isBusy()) return;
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
      if (reason === "other-tabs") eligibility = reason;
      else message = "The workspace couldn’t update. Try again.";
      sync();
      if (!button.hidden && !button.disabled) button.focus();
    }
    const timeout = setTimeout(onUnavailable, 8000);
    activation = { worker, port: channel.port1, timeout };
    channel.port1.onmessage = ({ data }) => onUnavailable(data);
    message = "";
    cancelProbe();
    sync();
    lock(true);
    try {
      worker.postMessage("activate-workspace-update", [channel.port2]);
    } catch {
      onUnavailable();
    }
  });

  document.addEventListener("visibilitychange", () => {
    sync();
    if (!document.hidden) {
      recheckTabs();
      checkForUpdate();
    }
  });
  window.addEventListener("focus", recheckTabs);
  window.addEventListener("online", checkForUpdate);
  window.addEventListener("pageshow", checkForUpdate);
  sync();
  checkForUpdate();
  return { sync };
}
