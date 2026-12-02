import { spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, readdirSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(fileURLToPath(new URL("..", import.meta.url)));
const outDir = mkdtempSync(join(tmpdir(), "plavsky-aws-bundle-"));
try {
  const build = spawnSync(process.execPath, ["node_modules/vite/bin/vite.js", "build", "--outDir", outDir, "--emptyOutDir"], {
    cwd: root,
    env: { ...process.env, VITE_APP_DATA_MODE: "aws" },
    encoding: "utf8",
  });
  if (build.status !== 0) throw new Error(`${build.stdout}\n${build.stderr}`);
  const files = [];
  const walk = (directory) => {
    for (const entry of readdirSync(directory, { withFileTypes: true })) {
      const path = join(directory, entry.name);
      if (entry.isDirectory()) walk(path);
      else files.push(path);
    }
  };
  walk(outDir);
  const assets = files.filter((path) => /\.(?:js|mjs)$/.test(path));
  const payload = assets.map((path) => readFileSync(path, "utf8")).join("\n");
  const forbidden = [
    "demoAnswerKeys",
    "demoCodeEvaluator",
    "The main element identifies the dominant content of the document.",
    "The anchor element, <a>, creates a hyperlink.",
    "A period targets an HTML class.",
    "Declare a greet function.",
  ];
  const leaked = forbidden.filter((marker) => payload.includes(marker));
  if (leaked.length) throw new Error(`AWS production bundle contains demo answer-key material: ${leaked.join(", ")}`);
  process.stdout.write("AWS production bundle verified: demo answer-key module and payload are absent.\n");
} finally {
  rmSync(outDir, { recursive: true, force: true });
}
