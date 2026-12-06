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

export function changedLines(original, source) {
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
  const aligned = [];
  if (beforeMiddle.some((line) => afterValues.has(line))) {
    alignLines(beforeMiddle, afterMiddle, start, start, aligned);
  }
  aligned.push([beforeEnd, afterEnd]);

  const changes = [];
  let previous = start;
  let current = start;
  for (const [beforeLine, afterLine] of aligned) {
    for (; previous < beforeLine; previous++) {
      changes.push({ kind: "removed", line: previous + 1, text: before[previous] });
    }
    for (; current < afterLine; current++) {
      changes.push({ kind: "added", line: current + 1, text: after[current] });
    }
    previous++;
    current++;
  }
  return changes;
}

export function renderWorkspaceChanges(list, changes) {
  const rows = document.createDocumentFragment();
  for (const { kind, line, text } of changes) {
    const row = document.createElement("li");
    row.dataset.change = kind;
    const label = document.createElement("span");
    label.className = "workspace-change-label";
    label.textContent = (kind === "added" ? "Added" : "Removed") + " · line " + line;
    const code = document.createElement("code");
    code.className = "workspace-change-text";
    code.textContent = text;
    row.append(label, code);
    rows.append(row);
  }
  list.replaceChildren(rows);
}
