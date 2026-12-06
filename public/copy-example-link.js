export function homepageLink(anchor, params) {
  const url = new URL("/", window.location.origin);
  url.search = new URLSearchParams(params);
  url.hash = anchor;
  return url.href;
}

export function bindCopyExampleLink(button, status, fallback, field, getLink) {
  function reset() {
    status.textContent = "";
    fallback.hidden = true;
  }

  button.addEventListener("click", async () => {
    const url = getLink();
    reset();
    try {
      await navigator.clipboard.writeText(url);
      if (getLink() === url) status.textContent = "Link copied";
    } catch {
      if (getLink() !== url) return;
      status.textContent = "Clipboard unavailable. Copy the link below.";
      field.value = url;
      fallback.hidden = false;
      if (document.activeElement === button) {
        field.focus();
        field.select();
      }
    }
  });

  return reset;
}
