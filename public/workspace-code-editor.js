const tokens = /\/\*[\s\S]*?(?:\*\/|$)|\/\/[^\n]*|"""[\s\S]*?(?:"""|$)|"(?:\\[^\n]|[^"\\\n])*"?|'(?:\\[^\n]|[^'\\\n])*'?|\b(?:0[xX][\da-fA-F_]+|\d[\d_]*(?:\.[\d_]*)?(?:[eE][+-]?[\d_]+)?)(?:[fFdDlL])?\b|[\p{ID_Start}_$][\p{ID_Continue}$]*/gu;
const keywords = new Set("abstract assert break case catch class const continue default do else enum extends final finally for goto if implements import instanceof interface native new package private protected public record return sealed static strictfp super switch synchronized this throw throws transient try var void volatile while yield".split(" "));
const primitiveTypes = new Set("boolean byte char double float int long short".split(" "));

function tokenClass(token, following) {
  if (token.startsWith("/")) return "syntax-comment";
  if (token.startsWith('"') || token.startsWith("'")) return "syntax-string";
  if (/^\d/.test(token) || token === "true" || token === "false" || token === "null") return "syntax-number";
  if (keywords.has(token)) return "syntax-keyword";
  if (primitiveTypes.has(token) || /^[A-Z]/.test(token)) return "syntax-type";
  if (/^[ \t]*\(/.test(following)) return "syntax-function";
  return "";
}

function highlightedLines(source) {
  const result = document.createDocumentFragment();
  let line;

  function startLine() {
    line = document.createElement("div");
    line.className = "workspace-source-line";
    result.append(line);
  }

  function append(text, style) {
    const parts = text.split("\n");
    parts.forEach((part, index) => {
      if (index) startLine();
      if (!part) return;

      if (style) {
        const span = document.createElement("span");
        span.className = style;
        span.textContent = part;
        line.append(span);
      } else {
        line.append(part);
      }
    });
  }

  startLine();
  let end = 0;
  for (const { 0: token, index } of source.matchAll(tokens)) {
    append(source.slice(end, index));
    end = index + token.length;
    append(token, tokenClass(token, source.slice(end)));
  }
  append(source.slice(end));
  return result;
}

export function enhanceCodeEditor(editor) {
  const surface = editor.closest(".workspace-source");
  const preview = surface.querySelector(".workspace-source-preview");
  const lines = preview.querySelector(".workspace-source-lines");

  function syncScroll() {
    lines.style.transform = `translate(${-editor.scrollLeft}px, ${-editor.scrollTop}px)`;
  }

  function syncViewport() {
    preview.style.width = `${editor.clientWidth}px`;
    preview.style.height = `${editor.clientHeight}px`;
    syncScroll();
  }

  function render() {
    lines.replaceChildren(highlightedLines(editor.value));
    syncViewport();
  }

  render();
  preview.hidden = false;
  surface.classList.add("has-highlight");
  editor.addEventListener("input", render);
  editor.addEventListener("scroll", syncScroll, { passive: true });
  editor.addEventListener("compositionstart", () => surface.classList.add("is-composing"));
  editor.addEventListener("compositionend", () => {
    render();
    surface.classList.remove("is-composing");
  });
  window.addEventListener("pageshow", render);
  if ("ResizeObserver" in window) {
    new ResizeObserver(syncViewport).observe(editor);
  } else {
    window.addEventListener("resize", syncViewport);
  }
}

export function replaceEditorSelection(editor, start, end, replacement) {
  const { selectionStart, selectionEnd, selectionDirection } = editor;
  const source = editor.value;
  editor.focus({ preventScroll: true });
  editor.setSelectionRange(start, end);
  // Native editing commands retain the textarea's undo history and fire input.
  document.execCommand?.(replacement ? "insertText" : "delete", false, replacement);
  if (editor.value === source) {
    editor.setSelectionRange(selectionStart, selectionEnd, selectionDirection);
    return;
  }

  const rowNumber = editor.value.slice(0, start + replacement.length).split("\n").length - 1;
  const row = editor.parentElement.querySelectorAll(".workspace-source-line")[rowNumber];
  if (row) {
    const inset = parseFloat(getComputedStyle(editor).paddingTop);
    const top = row.offsetTop;
    const bottom = top + row.offsetHeight;
    if (top < editor.scrollTop + inset) editor.scrollTop = top - inset;
    else if (bottom > editor.scrollTop + editor.clientHeight - inset) {
      editor.scrollTop = bottom - editor.clientHeight + inset;
    }
  }
  editor.scrollIntoView({ block: "nearest" });
}
