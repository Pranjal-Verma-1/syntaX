export function batchReplacementParts(source, start, end, matches, queryLength, replacement) {
  const parts = [];
  let cursor = start;
  for (const match of matches) {
    if (match > cursor) {
      const text = source.slice(cursor, match);
      parts.push({ before: text, after: text });
    }
    cursor = match + queryLength;
    parts.push({ before: source.slice(match, cursor), after: replacement, changed: true });
  }
  if (cursor < end) {
    const text = source.slice(cursor, end);
    parts.push({ before: text, after: text });
  }
  return parts;
}

function createVersion(label, parts, side) {
  const version = document.createElement("div");
  const heading = document.createElement("strong");
  heading.textContent = label;
  const code = document.createElement("pre");
  code.dataset.side = side;
  for (const part of parts) {
    const text = part[side];
    if (!part.changed) code.append(text);
    else if (text) {
      const mark = document.createElement("mark");
      mark.textContent = text;
      code.append(mark);
    }
  }
  version.append(heading, code);
  return version;
}

export function renderReplacePreview(container, source, matches, queryLength, replacement) {
  const list = document.createElement("ul");
  list.className = "code-replace-preview-list";
  let lineStart = 0;
  let matchIndex = 0;
  for (const [index, line] of source.split("\n").entries()) {
    const lineEnd = lineStart + line.length;
    const firstMatch = matchIndex;
    while (matches[matchIndex] < lineEnd) matchIndex++;
    if (firstMatch !== matchIndex) {
      const row = document.createElement("li");
      const heading = document.createElement("strong");
      heading.textContent = "Line " + (index + 1);
      const versions = document.createElement("div");
      versions.className = "code-replace-preview-versions";
      const parts = batchReplacementParts(
        source, lineStart, lineEnd, matches.slice(firstMatch, matchIndex), queryLength, replacement,
      );
      versions.append(createVersion("Before", parts, "before"), createVersion("After", parts, "after"));
      row.append(heading, versions);
      list.append(row);
    }
    if (matchIndex === matches.length) break;
    lineStart = lineEnd + 1;
  }

  const summary = document.createElement("p");
  const changes = matches.length;
  const lines = list.childElementCount;
  summary.textContent = changes + (changes === 1 ? " replacement" : " replacements") +
    " across " + lines + (lines === 1 ? " line" : " lines");
  container.replaceChildren(summary, list);
}
