import { createHash } from "node:crypto";
import { mkdir, readFile, readdir, writeFile } from "node:fs/promises";
import { extname, join, relative } from "node:path";
import { fileURLToPath } from "node:url";
import { fixedMarks, originalMarks, missingSymbolExample, fixedSymbolExample } from "../public/java-examples.js";
import { marksExplanations } from "../public/marks-explanations.js";
import { compilerExplanations } from "../public/compiler-explanations.js";
import { traceException, traceExplanation, traceNames, traceStates, traceView } from "../public/array-trace.js";
import { workspaceCodeLimit } from "../public/workspace-draft.js";
import {
  escapeHtml, highlightedGreeting, highlightedTrace, highlightedMarks, highlightedFixedMarks,
  highlightedMissingSymbol, highlightedSelectedSymbol, highlightedFixedSymbol,
} from "./java-highlight.mjs";

const root = new URL("../", import.meta.url);
const compilerErrorLimit = 4_000;
const types = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".txt": "text/plain; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".woff2": "font/woff2",
};
const publicDir = fileURLToPath(new URL("public/", root));
const assets = {};
for (const name of (await readdir(publicDir, { recursive: true, withFileTypes: true }))
  .filter((entry) => entry.isFile())
  .map((entry) => relative(publicDir, join(entry.parentPath, entry.name)))
  .sort()) {
  const mime = types[extname(name)];
  if (!mime) throw new Error(`Unsupported asset: ${name}`);
  const bytes = await readFile(new URL(`public/${name}`, root));
  assets[`/${name}`] = mime.startsWith("text/")
    ? { mime, text: bytes.toString("utf8") }
    : { mime, base64: bytes.toString("base64") };
}
assets["/index.html"].text = assets["/index.html"].text
  .replace("<!--JAVA_GREETING_SOURCE-->", highlightedGreeting)
  .replace("<!--MARKS_ORIGINAL_SOURCE-->", highlightedMarks)
  .replace("<!--MARKS_FIXED_SOURCE-->", highlightedFixedMarks);
assets["/"] = assets["/index.html"];
assets["/visual-kit"] = assets["/visual-kit.html"];
assets["/projects"] = assets["/projects/"] = assets["/projects.html"];
assets["/workspace.html"].text = assets["/workspace.html"].text
  .replace("__WORKSPACE_CODE_LIMIT__", String(workspaceCodeLimit))
  .replace("__COMPILER_ERROR_LIMIT__", String(compilerErrorLimit));
assets["/workspace.html"].workspace = true;
assets["/workspace"] = assets["/workspace.html"];
assets["/workspace/"] = assets["/workspace.html"];

const workspaceAssets = [
  "/workspace", "/styles.css", "/workspace.css", "/workspace-theme.js", "/account.css", "/assets/mascot-small.png", "/assets/app-icon.svg", "/assets/manrope-latin.woff2",
];
const workspaceModules = new Set();
function collectWorkspaceModule(path) {
  if (workspaceModules.has(path)) return;
  const module = assets[path];
  if (!module?.text) throw new Error("Missing workspace module " + path);
  workspaceModules.add(path);
  for (const [, dependency] of module.text.matchAll(/^\s*(?:import|export)\b[^"';]*?from\s*["'](\.\.?\/[^"']+)["']/gm)) {
    collectWorkspaceModule(new URL(dependency, "https://workspace.invalid" + path).pathname);
  }
}
collectWorkspaceModule("/workspace.js");
collectWorkspaceModule("/account.js");
workspaceAssets.push(...workspaceModules);

const offlineWorker = assets["/workspace-sw.js"];
const versionHash = createHash("sha256").update(offlineWorker.text);
for (const path of workspaceAssets) {
  if (!assets[path]) throw new Error("Missing offline workspace asset " + path);
  versionHash.update(JSON.stringify([path, assets[path]]));
}
const offlineVersion = versionHash.digest("hex").slice(0, 24);
for (const path of workspaceAssets) assets[path].offlineVersion = offlineVersion;
offlineWorker.text = offlineWorker.text
  .replace("__WORKSPACE_OFFLINE_VERSION__", offlineVersion)
  .replace('"__WORKSPACE_OFFLINE_ASSETS__"', JSON.stringify(workspaceAssets));

const worker = await readFile(new URL("worker/index.js", root), "utf8");
const analysisQuota = await readFile(new URL("worker/analysis-quota.js", root), "utf8");
const tracePreview = {
  names: traceNames.map(escapeHtml),
  exception: traceException,
  states: Object.fromEntries(Object.entries(traceStates).map(([id, { mode, step }]) => {
    const { example, ...view } = traceView(mode, step);
    const copy = (language) => Object.fromEntries(Object.entries(traceExplanation(view, language))
      .map(([key, text]) => [key, escapeHtml(text)]));
    return [id, {
      ...view,
      output: escapeHtml(view.output),
      exampleId: example.id,
      source: highlightedTrace({ ...view, example }),
      copy: { en: copy("en"), hinglish: copy("hinglish") },
    }];
  })),
};
const compilerPreview = {
  explanations: compilerExplanations,
  sources: {
    original: highlightedMissingSymbol,
    typo: highlightedSelectedSymbol,
    fixed: highlightedFixedSymbol,
  },
  original: {
    id: missingSymbolExample.id,
    result: escapeHtml(missingSymbolExample.diagnostic),
  },
  fixed: {
    id: fixedSymbolExample.id,
    result: escapeHtml(fixedSymbolExample.output),
  },
};
const marksPreview = {
  defaultExample: originalMarks.id,
  examples: {
    [originalMarks.id]: { source: highlightedMarks, output: originalMarks.output, fixed: false },
    [fixedMarks.id]: { source: highlightedFixedMarks, output: fixedMarks.output, fixed: true },
  },
  explanations: marksExplanations,
};
const manifest = await readFile(new URL(".openai/hosting.json", root));
await mkdir(new URL("dist/server/", root), { recursive: true });
await mkdir(new URL("dist/.openai/", root), { recursive: true });
await Promise.all([
  writeFile(new URL("dist/server/index.js", root), `const assets = ${JSON.stringify(assets)};\nconst marksPreview = ${JSON.stringify(marksPreview)};\nconst compilerPreview = ${JSON.stringify(compilerPreview)};\nconst tracePreview = ${JSON.stringify(tracePreview)};\nconst maxCodeLength = ${workspaceCodeLimit};\nconst maxCompilerErrorLength = ${compilerErrorLimit};\n${analysisQuota}\n${worker}`),
  writeFile(new URL("dist/.openai/hosting.json", root), manifest),
]);
