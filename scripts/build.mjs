#!/usr/bin/env node
// Usage: node scripts/build.mjs [chrome|edge|firefox|all] [--zip]
import { build } from "esbuild";
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
process.chdir(root);

const TARGETS = { chrome: "dist", edge: "dist-edge", firefox: "dist-firefox" };
const JS = ["popup/popup.js", "content/content-script.js", "library/library.js"];
const CSS = ["popup/popup.css", "content/content-script.css", "library/library.css"];
const COPY = [
  "popup/popup.html",
  "library/library.html",
  "icons/icon16.png",
  "icons/icon48.png",
  "icons/icon128.png",
];

const args = process.argv.slice(2);
const zip = args.includes("--zip");
const arg = args.find((a) => !a.startsWith("--")) || "all";
if (arg !== "all" && !TARGETS[arg]) {
  console.error(`Unknown target "${arg}". Use chrome, edge, firefox or all.`);
  process.exit(1);
}
const targets = arg === "all" ? Object.keys(TARGETS) : [arg];

const readJson = (f) => JSON.parse(fs.readFileSync(f, "utf8"));
const isObj = (v) => v && typeof v === "object" && !Array.isArray(v);
function deepMerge(a, b) {
  const out = { ...a };
  for (const [k, v] of Object.entries(b)) {
    out[k] = isObj(v) && isObj(a[k]) ? deepMerge(a[k], v) : v;
  }
  return out;
}

const version = readJson("manifest.json").version;

async function buildTarget(target) {
  const out = TARGETS[target];
  const minify = target !== "firefox";
  fs.rmSync(out, { recursive: true, force: true });
  fs.mkdirSync(out, { recursive: true });

  for (const f of [...JS, ...CSS]) {
    if (minify) {
      await build({ entryPoints: [f], minify: true, outfile: path.join(out, f), logLevel: "warning" });
    } else {
      fs.mkdirSync(path.dirname(path.join(out, f)), { recursive: true });
      fs.copyFileSync(f, path.join(out, f));
    }
  }
  for (const f of COPY) {
    fs.mkdirSync(path.dirname(path.join(out, f)), { recursive: true });
    fs.copyFileSync(f, path.join(out, f));
  }

  if (target === "firefox") {
    const merged = deepMerge(readJson("manifest.json"), readJson("manifest.firefox.json"));
    fs.writeFileSync(path.join(out, "manifest.json"), JSON.stringify(merged, null, 2) + "\n");
    const id = merged.browser_specific_settings?.gecko?.id || "";
    if (id.includes("REPLACE-ME")) {
      console.warn("\n!!! WARNING: gecko id in manifest.firefox.json still contains REPLACE-ME (" + id + ") !!!");
      console.warn("!!! Set a real extension id before submitting to AMO.\n");
    }
  } else {
    fs.copyFileSync("manifest.json", path.join(out, "manifest.json"));
  }
  console.log(`Built ${target} -> ${out}/`);

  if (zip) {
    fs.mkdirSync("releases", { recursive: true });
    const zipPath = path.resolve("releases", `excerpt-${target}-${version}.zip`);
    fs.rmSync(zipPath, { force: true });
    execFileSync("zip", ["-r", "-X", "-D", zipPath, ".", "-x", "*.DS_Store"], { cwd: path.resolve(out), stdio: "pipe" });
    console.log(`Zipped ${path.relative(root, zipPath)}`);
  }
}

for (const t of targets) await buildTarget(t);
