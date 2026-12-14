import { javaIdentifierAt } from "./workspace-code-editor.js";

const javacHeader = /^[ \t]*([^\r\n]+?\.java):([0-9]+):[ \t]*(?:error|warning|note):/i;
const tracebackFrame = /^\s*File "([^"\r\n]+\.py)", line ([1-9]\d*)(?:, in [^\r\n]+)?\s*$/i;
const caretLine = /^[ \t]*\^[ \t]*$/;
const tabWidth = 8;

function expandTabs(text) {
  let added = 0;
  return text.replace(/\t/g, (_, index) => {
    const width = tabWidth - (index + added) % tabWidth;
    added += width - 1;
    return " ".repeat(width);
  });
}

function caretTarget(source, line, excerpt, caret) {
  if (excerpt === undefined || javacHeader.test(excerpt) || !caretLine.test(caret ?? "") ||
      expandTabs(excerpt) !== expandTabs(line.text)) return null;

  const caretColumn = expandTabs(caret.slice(0, caret.indexOf("^"))).length;
  let column = 0;
  for (let offset = 0; offset < line.text.length; offset++) {
    if (column === caretColumn) return javaIdentifierAt(source, line.start + offset);
    if (column > caretColumn) break;
    column += line.text[offset] === "\t" ? tabWidth - column % tabWidth : 1;
  }
  return null;
}

export function compilerLineTargets(source, filename, diagnostic, codeLanguage = "java") {
  let offset = 0;
  const sourceLines = source.split("\n").map((text) => {
    const line = { text, start: offset, end: offset + text.length };
    offset = line.end + 1;
    return line;
  });
  const diagnosticLines = diagnostic.split(/\r\n?|\n/);
  const targets = new Map();

  for (const [index, header] of diagnosticLines.entries()) {
    const match = (codeLanguage === "python" ? tracebackFrame : javacHeader).exec(header);
    if (!match) continue;
    const [, path, digits] = match;
    const number = Number(digits);
    const line = sourceLines[number - 1];
    if (path.split(/[\\/]/).at(-1) !== filename || !line) continue;

    // javac prints the excerpt and caret immediately below this header.
    const token = codeLanguage === "java" && caretTarget(source, line, diagnosticLines[index + 1], diagnosticLines[index + 2]);
    const previous = targets.get(number);
    const agrees = !previous || (previous.start === token?.start && previous.end === token?.end && previous.identifier);
    targets.set(number, token && agrees ? token : { start: line.start, end: line.end });
  }
  return targets;
}
