const answerLanguageKey = "syntax-workspace-answer-language";
const previewLanguageChanges = new EventTarget();

export function isAnswerLanguage(value) {
  return value === "en" || value === "hinglish";
}

export function readAnswerLanguage() {
  try {
    const value = window.sessionStorage.getItem(answerLanguageKey);
    return isAnswerLanguage(value) ? value : "en";
  } catch {
    return null;
  }
}

export function saveAnswerLanguage(value) {
  if (!isAnswerLanguage(value)) return false;
  try {
    window.sessionStorage.setItem(answerLanguageKey, value);
    return true;
  } catch {
    return false;
  }
}

export function bindPreviewLanguage(select, shared, onChange) {
  function readPreference() {
    const saved = readAnswerLanguage();
    if (saved !== null) select.value = saved;
    onChange(saved !== null);
  }

  if (shared) onChange(false);
  else {
    readPreference();
    previewLanguageChanges.addEventListener("change", readPreference);
    window.addEventListener("pageshow", (event) => {
      if (event.persisted) readPreference();
    });
  }
  select.addEventListener("change", () => {
    if (!shared && saveAnswerLanguage(select.value)) previewLanguageChanges.dispatchEvent(new Event("change"));
    else onChange(false);
  });
}
