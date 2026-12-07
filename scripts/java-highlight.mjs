import { greetingExample, buggyLoop, originalMarks, fixedMarks, missingSymbolExample, fixedSymbolExample } from "../public/java-examples.js";
import { compilerLineTargets } from "../public/compiler-line-targets.js";

const tokens = /\(double\)|\b\d+\b|"[^"\r\n]*"|<=|names\[i\]|\b(?:public|class|static|void|for|int|double|Main|String|main|println)\b/g;
const keyword = /^(?:public|class|static|void|for|int)$/;
const type = /^(?:Main|String|double)$/;

export function escapeHtml(text) {
  return text.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;");
}

function highlightLine(line, trackLoop = false, extraAttributes = "", selected) {
  let end = 0;
  let html = "";
  let lineAttributes = 'class="code-line"';
  const matches = [...line.matchAll(tokens)];
  if (selected) {
    matches.push({ 0: selected.identifier, index: selected.column, mark: selected });
    matches.sort((a, b) => a.index - b.index);
  }
  for (const match of matches) {
    const token = match[0];
    if (match.mark) {
      const { lineNumber, className } = match.mark;
      html += escapeHtml(line.slice(end, match.index)) +
        `<mark class="${className}" data-line="${lineNumber}">${escapeHtml(token)}</mark>`;
      end = match.index + token.length;
      continue;
    }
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

const typoTargets = compilerLineTargets(missingSymbolExample.source, missingSymbolExample.filename, missingSymbolExample.diagnostic);
const [typoLine, typo] = [...typoTargets].find(([, target]) => target.identifier === missingSymbolExample.identifier) ?? [];
if (!typo) throw new Error("Missing the compiler demo’s caret target.");
const typoColumn = typo.start - missingSymbolExample.source.lastIndexOf("\n", typo.start) - 1;
function highlightedSymbol(example, className) {
  return example.source.split("\n").map((line, index) => highlightLine(line, false, "", index + 1 === typoLine
    ? { lineNumber: typoLine, column: typoColumn, identifier: example.identifier, className } : undefined)).join("\n");
}
export const highlightedSelectedSymbol = highlightedSymbol(missingSymbolExample, "loop-token-error");
export const highlightedFixedSymbol = highlightedSymbol(fixedSymbolExample, "compiler-fixed-identifier");

export const highlightedGreeting = greetingExample.source.split("\n").map((line) => {
  const printing = line.includes("System.out.println(");
  const loopLine = printing || line.includes("for (") || line === "    }";
  const attributes = printing ? ' id="greeting-print-line" data-greeting-loop' : loopLine ? " data-greeting-loop" : "";
  const html = highlightLine(line, false, attributes);
  return loopLine ? html.replace('class="code-line"', 'class="code-line code-line-active"') : html;
}).join("\n");
