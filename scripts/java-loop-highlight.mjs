import { buggyLoop } from "../public/java-loop-examples.js";

const tokens = /"[^"\r\n]*"|<=|names\[i\]|\b(?:public|class|static|void|for|int|Main|String|main|println)\b/g;
const keyword = /^(?:public|class|static|void|for|int)$/;
const type = /^(?:Main|String)$/;

function escapeHtml(text) {
  return text.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;");
}

function highlightLine(line) {
  let end = 0;
  let html = "";
  let lineAttributes = 'class="code-line"';
  for (const match of line.matchAll(tokens)) {
    const token = match[0];
    let attributes;
    if (token === buggyLoop.operator) {
      attributes = 'id="loop-operator"';
      lineAttributes += ' id="loop-condition-line"';
    } else if (token === "names[i]") {
      attributes = 'id="loop-access"';
      lineAttributes = 'class="code-line code-line-active" id="loop-print-line"';
    } else if (token.startsWith('"')) {
      attributes = 'class="syntax-string" data-loop-name';
    } else {
      const style = keyword.test(token) ? "keyword" : type.test(token) ? "type" : "function";
      attributes = `class="syntax-${style}"`;
    }
    html += escapeHtml(line.slice(end, match.index)) + `<span ${attributes}>${escapeHtml(token)}</span>`;
    end = match.index + token.length;
  }
  return `<span ${lineAttributes}>${html}${escapeHtml(line.slice(end))}</span>`;
}

export const highlightedJavaLoop = buggyLoop.source.split("\n").map(highlightLine).join("\n");
