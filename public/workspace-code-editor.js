const identifierStart = /[\p{L}\p{Nl}\p{Sc}\p{Pc}]/u.source;
const identifierPart = /[\p{L}\p{Nl}\p{Sc}\p{Pc}\p{Nd}\p{Mn}\p{Mc}\p{Cf}\u0000-\u0008\u000e-\u001b\u007f-\u009f]/u.source;
const identifierPattern = identifierStart + identifierPart + "*";
const fullIdentifier = new RegExp("^" + identifierPattern + "(?![\\s\\S])", "u");
const partBeforeBoundary = new RegExp(identifierPart + "(?![\\s\\S])", "u");
const partAfterBoundary = new RegExp("^" + identifierPart, "u");
const otherTokens = /\/\*[\s\S]*?(?:\*\/|$)|\/\/[^\n]*|"""[\s\S]*?(?:"""|$)|"(?:\\[^\n]|[^"\\\n])*"?|'(?:\\[^\n]|[^'\\\n])*'?|\b(?:0[xX][\da-fA-F_]+|\d[\d_]*(?:\.[\d_]*)?(?:[eE][+-]?[\d_]+)?)(?:[fFdDlL])?\b/.source;
const tokens = new RegExp(otherTokens + "|" + identifierPattern, "gu");
const keywords = new Set("abstract assert break case catch class const continue default do else enum extends final finally for goto if implements import instanceof interface native new package private protected public record return sealed static strictfp super switch synchronized this throw throws transient try var void volatile while yield".split(" "));
const primitiveTypes = new Set("boolean byte char double float int long short".split(" "));

export function isJavaIdentifier(text) {
  return fullIdentifier.test(text);
}

export function hasJavaIdentifierBoundaries(source, start, end) {
  // Include both UTF-16 units when a neighboring character is supplementary.
  return !partBeforeBoundary.test(source.slice(Math.max(0, start - 2), start)) &&
    !partAfterBoundary.test(source.slice(end, end + 2));
}

export function javaIdentifierAt(source, offset) {
  for (const { 0: token, index } of source.matchAll(tokens)) {
    if (index > offset) break;
    if (offset >= index + token.length) continue;
    if (!isJavaIdentifier(token) || keywords.has(token) ||
        primitiveTypes.has(token) || /^(?:true|false|null)$/.test(token)) break;
    return { start: index, end: index + token.length, identifier: token };
  }
  return null;
}

function tokenClass(token, following) {
  if (token.startsWith("/")) return "syntax-comment";
  if (token.startsWith('"') || token.startsWith("'")) return "syntax-string";
  if (/^\d/.test(token) || token === "true" || token === "false" || token === "null") return "syntax-number";
  if (keywords.has(token)) return "syntax-keyword";
  if (primitiveTypes.has(token) || /^[A-Z]/.test(token)) return "syntax-type";
  if (/^[ \t]*\(/.test(following)) return "syntax-function";
  return "";
}

const pythonKeywords = new Set("and as assert async await break class continue def del elif else except finally for from global if import in is lambda nonlocal not or pass raise return try while with yield match case".split(" "));
const pythonTokens = /#[^\n]*|(?:br|rb|fr|rf|[brfu])?(?:"""(?:\\[\s\S]|(?!""")[^\\])*(?:"""|$)|'''(?:\\[\s\S]|(?!''')[^\\])*(?:'''|$)|"(?:\\[^\n]|[^"\\\n])*"?|'(?:\\[^\n]|[^'\\\n])*'?)|\b(?:0[xob][\da-f_]+|\d[\d_]*(?:\.[\d_]*)?(?:e[+-]?[\d_]+)?j?)\b|[_\p{ID_Start}][_\p{ID_Continue}]*/giu;

function pythonTokenClass(token, following) {
  if (token.startsWith("#")) return "syntax-comment";
  if (/^(?:br|rb|fr|rf|[brfu])?["']/i.test(token)) return "syntax-string";
  if (/^\d|^(?:True|False|None)$/.test(token)) return "syntax-number";
  if (pythonKeywords.has(token)) return "syntax-keyword";
  if (/^[ \t]*\(/.test(following)) return "syntax-function";
  return "";
}

function highlightedLines(source, language) {
  const python = language === "python";
  const classify = python ? pythonTokenClass : tokenClass;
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
  for (const { 0: token, index } of source.matchAll(python ? pythonTokens : tokens)) {
    append(source.slice(end, index));
    end = index + token.length;
    append(token, classify(token, source.slice(end)));
  }
  append(source.slice(end));
  return result;
}

export function enhanceCodeEditor(editor, getLanguage) {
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

  const position = document.querySelector("#cursor-position");
  let activeLine;
  function syncCursor() {
    const offset = editor.selectionDirection === "backward" ? editor.selectionStart : editor.selectionEnd;
    const prefix = editor.value.slice(0, offset);
    const number = prefix.split("\n").length;
    const row = lines.children[number - 1];
    if (row !== activeLine) {
      activeLine?.classList.remove("is-active");
      row?.classList.add("is-active");
      activeLine = row;
    }
    position.textContent = `Ln ${number}, Col ${offset - prefix.lastIndexOf("\n")}`;
  }
  for (const event of ["selectionchange", "select", "keyup", "click", "focus"]) {
    editor.addEventListener(event, syncCursor);
  }
  function render() {
    lines.replaceChildren(highlightedLines(editor.value, getLanguage()));
    syncCursor();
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
  return render;
}

function characterPoint(lines, source, offset) {
  const preceding = source.slice(0, offset).split("\n");
  const row = lines.children[preceding.length - 1];
  if (!row) return null;
  let column = preceding.at(-1).length;
  const walker = document.createTreeWalker(row, NodeFilter.SHOW_TEXT);
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    if (column < node.length) {
      return { node, column, row };
    }
    column -= node.length;
  }

  return { row };
}

function characterRect(lines, source, offset) {
  const point = characterPoint(lines, source, offset);
  if (!point) return null;
  const range = document.createRange();
  if (point.node) {
    range.setStart(point.node, point.column);
    range.setEnd(point.node, point.column + 1);
    return range.getBoundingClientRect();
  }
  // An empty line or its ending newline has no glyph to measure.
  range.selectNodeContents(point.row);
  range.collapse(false);
  const rect = range.getBoundingClientRect();
  return rect.height ? rect : point.row.getBoundingClientRect();
}

function scrollEditorRange(editor, start, end, scrollPage = true) {
  const lines = editor.parentElement.querySelector(".workspace-source-lines");
  const first = characterRect(lines, editor.value, start);
  const last = characterRect(lines, editor.value, end > start ? end - 1 : end);
  if (!first?.height || !last?.height) {
    if (scrollPage) editor.scrollIntoView({ block: "nearest" });
    return;
  }

  const origin = lines.getBoundingClientRect().top;
  const top = first.top - origin;
  const bottom = last.bottom - origin;
  const inset = parseFloat(getComputedStyle(editor).paddingTop);
  const height = editor.clientHeight - 2 * inset;
  if (bottom - top > height || top < editor.scrollTop + inset) {
    editor.scrollTop = top - inset;
  } else if (bottom > editor.scrollTop + editor.clientHeight - inset) {
    editor.scrollTop = bottom - editor.clientHeight + inset;
  }

  if (!scrollPage) return;
  editor.scrollIntoView({ block: "nearest", inline: "nearest", behavior: "instant" });
  const editorTop = editor.getBoundingClientRect().top;
  const visibleTop = editorTop + top - editor.scrollTop;
  const visibleBottom = editorTop + Math.min(bottom, top + height) - editor.scrollTop;
  const viewport = window.visualViewport;
  const viewportTop = viewport?.offsetTop ?? 0;
  const viewportHeight = viewport?.height ?? window.innerHeight;
  if (visibleTop < viewportTop + inset || visibleBottom > viewportTop + viewportHeight - inset) {
    const margin = Math.max(inset, (viewportHeight - (visibleBottom - visibleTop)) / 2);
    window.scrollBy({ top: visibleTop - viewportTop - margin, behavior: "instant" });
  }
}

export function revealEditorSelection(editor, start, end, { focus = true } = {}) {
  if (focus) editor.focus({ preventScroll: true });
  editor.setSelectionRange(start, end);
  scrollEditorRange(editor, start, end, focus);
}

export function describeRange(code, start, end) {
  const first = code.slice(0, start).split("\n").length;
  const last = code.slice(0, Math.max(start, end - 1)).split("\n").length;
  return first === last ? `Line ${first}` : `Lines ${first}–${last}`;
}

export function highlightEditorSearchMatch(editor, start, end) {
  if (!globalThis.CSS?.highlights || typeof Highlight !== "function") return;
  const name = "workspace-code-match";
  CSS.highlights.delete(name);
  if (start === undefined) return;

  const lines = editor.parentElement.querySelector(".workspace-source-lines");
  const first = characterPoint(lines, editor.value, start);
  const last = characterPoint(lines, editor.value, end - 1);
  if (!first?.node || !last?.node) return;
  const range = document.createRange();
  range.setStart(first.node, first.column);
  range.setEnd(last.node, last.column + 1);
  CSS.highlights.set(name, new Highlight(range));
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

  const cursor = start + replacement.length;
  scrollEditorRange(editor, cursor, cursor);
}
