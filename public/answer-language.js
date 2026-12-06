const answerLanguageKey = "syntax-workspace-answer-language";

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
