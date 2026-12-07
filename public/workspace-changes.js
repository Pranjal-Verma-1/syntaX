// Hirschberg's LCS keeps the line alignment in linear space.
function lcsLengths(before, after) {
  const lengths = new Uint16Array(after.length + 1);
  for (const line of before) {
    let diagonal = 0;
    for (let column = 1; column <= after.length; column++) {
      const above = lengths[column];
      lengths[column] = line === after[column - 1] ? diagonal + 1 : Math.max(above, lengths[column - 1]);
      diagonal = above;
    }
  }
  return lengths;
}

function alignLines(before, after, beforeStart, afterStart, aligned) {
  if (!before.length || !after.length) return;
  if (before.length === 1) {
    const match = after.indexOf(before[0]);
    if (match !== -1) aligned.push([beforeStart, afterStart + match]);
    return;
  }

  const middle = Math.floor(before.length / 2);
  const left = before.slice(0, middle);
  const right = before.slice(middle);
  const forward = lcsLengths(left, after);
  const backward = lcsLengths(right.toReversed(), after.toReversed());
  let split = 0;
  let best = 0;
  for (let column = 0; column <= after.length; column++) {
    const score = forward[column] + backward[after.length - column];
    if (score > best) {
      best = score;
      split = column;
    }
  }
  if (!best) return;
  alignLines(left, after.slice(0, split), beforeStart, afterStart, aligned);
  alignLines(right, after.slice(split), beforeStart + middle, afterStart + split, aligned);
}

function lineOffsets(lines) {
  let offset = 0;
  return lines.map((line) => {
    const start = offset;
    offset += line.length + 1;
    return start;
  });
}

function revertRange(source, lines, offsets, start, end, restored) {
  if (end < lines.length) {
    return {
      start: offsets[start],
      end: offsets[end],
      replacement: restored.length ? restored.join("\n") + "\n" : "",
    };
  }

  // At EOF the separator belongs to the change only when a previous line remains.
  const hasPrevious = start > 0;
  return {
    start: start === lines.length ? source.length : offsets[start] - Number(hasPrevious),
    end: source.length,
    replacement: (hasPrevious && restored.length ? "\n" : "") + restored.join("\n"),
  };
}

function alignedContext(lines, aligned, index, before, after, direction) {
  const context = [];
  while (context.length < 3 && before >= 0 && before < lines.length &&
      aligned[index]?.[0] === before && aligned[index]?.[1] === after) {
    context.push(lines[before]);
    index += direction;
    before += direction;
    after += direction;
  }
  return direction < 0 ? context.reverse() : context;
}

export function changedLineGroups(original, source) {
  if (original === source) return [];
  const before = original === "" ? [] : original.split("\n");
  const after = source === "" ? [] : source.split("\n");
  let start = 0;
  while (start < Math.min(before.length, after.length) && before[start] === after[start]) start++;
  let beforeEnd = before.length;
  let afterEnd = after.length;
  while (beforeEnd > start && afterEnd > start && before[beforeEnd - 1] === after[afterEnd - 1]) {
    beforeEnd--;
    afterEnd--;
  }

  const beforeMiddle = before.slice(start, beforeEnd);
  const afterMiddle = after.slice(start, afterEnd);
  const afterValues = new Set(afterMiddle);
  const aligned = Array.from({ length: start }, (_, index) => [index, index]);
  if (beforeMiddle.some((line) => afterValues.has(line))) {
    alignLines(beforeMiddle, afterMiddle, start, start, aligned);
  }
  for (let offset = 0; beforeEnd + offset <= before.length; offset++) {
    aligned.push([beforeEnd + offset, afterEnd + offset]);
  }

  const offsets = lineOffsets(after);
  const groups = [];
  let previous = 0;
  let current = 0;
  for (const [index, [beforeLine, afterLine]] of aligned.entries()) {
    if (previous === beforeLine && current === afterLine) {
      previous++;
      current++;
      continue;
    }
    const restored = before.slice(previous, beforeLine);
    const edit = revertRange(source, after, offsets, current, afterLine, restored);
    const explanation = {
      before: { startLine: previous + 1, endLine: beforeLine, text: restored.join("\n") },
      after: { startLine: current + 1, endLine: afterLine, text: after.slice(current, afterLine).join("\n") },
      contextBefore: alignedContext(before, aligned, index - 1, previous - 1, current - 1, -1),
      contextAfter: alignedContext(before, aligned, index, beforeLine, afterLine, 1),
    };
    const changes = [];
    for (; previous < beforeLine; previous++) {
      changes.push({ kind: "removed", line: previous + 1, text: before[previous] });
    }
    for (; current < afterLine; current++) {
      changes.push({ kind: "added", line: current + 1, text: after[current] });
    }
    const selection = explanation.after.endLine >= explanation.after.startLine
      ? { start: offsets[explanation.after.startLine - 1], end: offsets[afterLine - 1] + after[afterLine - 1].length }
      : null;
    groups.push({ changes, explanation, selection, ...edit });
    previous++;
    current++;
  }
  return groups;
}

function changeLine({ kind, line, text }) {
  const row = document.createElement("li");
  row.dataset.change = kind;
  const label = document.createElement("span");
  label.className = "workspace-change-label";
  label.textContent = (kind === "added" ? "Added" : "Removed") + " · line " + line;
  const code = document.createElement("code");
  code.className = "workspace-change-text";
  code.textContent = text;
  row.append(label, code);
  return row;
}

export function renderWorkspaceChanges(list, groups, { revert, explain }) {
  const rows = document.createDocumentFragment();
  groups.forEach((group, index) => {
    const item = document.createElement("div");
    item.className = "workspace-change-group";
    item.setAttribute("role", "listitem");
    item.tabIndex = -1;
    if (!group.selection) {
      const { startLine, endLine } = group.explanation.before;
      item.setAttribute("aria-label", startLine === endLine ? `Deleted line ${startLine}` : `Deleted lines ${startLine} to ${endLine}`);
    }
    const changes = document.createElement("ul");
    changes.append(...group.changes.map(changeLine));
    const button = document.createElement("button");
    button.className = "load-example";
    button.type = "button";
    button.textContent = "Revert this change";
    button.dataset.revertChange = "";
    button.addEventListener("click", () => revert(group, index));
    const explainButton = document.createElement("button");
    explainButton.className = "load-example";
    explainButton.type = "button";
    explainButton.textContent = "Explain this change";
    explainButton.dataset.explainChange = "";
    explainButton.setAttribute("aria-describedby", "workspace-changes-disclosure");
    explainButton.addEventListener("click", () => explain(group, index, explainButton));
    const actions = document.createElement("div");
    actions.className = "workspace-change-actions";
    actions.append(button, explainButton);
    item.append(changes, actions);
    rows.append(item);
  });
  list.replaceChildren(rows);
}
