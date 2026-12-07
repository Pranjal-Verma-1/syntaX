import { greetingExample, buggyLoop, originalMarks, fixedMarks, missingSymbolExample } from "../public/java-examples.js";

const tokens = /\(double\)|\b\d+\b|"[^"\r\n]*"|<=|names\[i\]|\b(?:public|class|static|void|for|int|double|Main|String|main|println)\b/g;
const keyword = /^(?:public|class|static|void|for|int)$/;
const type = /^(?:Main|String|double)$/;

export function escapeHtml(text) {
  return text.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;");
}

function highlightLine(line, trackLoop = false, extraAttributes = "") {
  let end = 0;
  let html = "";
  let lineAttributes = 'class="code-line"';
  for (const match of line.matchAll(tokens)) {
    const token = match[0];
    let attributes;
    if (trackLoop && token === buggyLoop.operator) {
      attributes = 'id="loop-operator"';
      lineAttributes += ' id="loop-condition-line"';
    } else if (trackLoop && token === "names[i]") {
      attributes = 'id="loop-access"';
      lineAttributes = 'class="code-line code-line-active" id="loop-print-line"';
    } else if (token === "(double)") {
      attributes = 'class="loop-token-fix marks-cast"';
    } else if (/^\d/.test(token)) {
      attributes = 'class="syntax-number"';
    } else if (token.startsWith('"')) {
      attributes = 'class="syntax-string" data-loop-name';
    } else {
      const style = keyword.test(token) ? "keyword" : type.test(token) ? "type" : "function";
      attributes = `class="syntax-${style}"`;
    }
    html += escapeHtml(line.slice(end, match.index)) + `<span ${attributes}>${escapeHtml(token)}</span>`;
    end = match.index + token.length;
  }
  return `<span ${lineAttributes}${extraAttributes}>${html}${escapeHtml(line.slice(end))}</span>`;
}

export const highlightedJavaLoop = buggyLoop.source.split("\n").map((line) => highlightLine(line, true)).join("\n");
export const highlightedMarks = originalMarks.statements.map((line) => highlightLine(line)).join("\n");
export const highlightedFixedMarks = fixedMarks.statements.map((line) => highlightLine(line)).join("\n");
export const highlightedMissingSymbol = missingSymbolExample.source.split("\n").map((line) => highlightLine(line)).join("\n");

export const highlightedGreeting = greetingExample.source.split("\n").map((line) => {
  const printing = line.includes("System.out.println(");
  const loopLine = printing || line.includes("for (") || line === "    }";
  const attributes = printing ? ' id="greeting-print-line" data-greeting-loop' : loopLine ? " data-greeting-loop" : "";
  const html = highlightLine(line, false, attributes);
  return loopLine ? html.replace('class="code-line"', 'class="code-line code-line-active"') : html;
}).join("\n");
