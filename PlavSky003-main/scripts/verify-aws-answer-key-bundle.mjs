import { spawnSync } from "node:child_process";
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(fileURLToPath(new URL("..", import.meta.url)));
const outDir = join(root, "dist-aws");
// Invoke the package's build entry point through the current Node executable.
// On Windows, `npm` may resolve to npm.ps1, which spawnSync cannot execute directly.
const build = spawnSync(process.execPath, [join(root, "scripts", "build-aws.mjs")], { cwd: root, encoding: "utf8" });
if (build.status !== 0) throw new Error(`${build.stdout}\n${build.stderr}`);
if (!existsSync(outDir)) throw new Error("build:aws completed without creating dist-aws/.");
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
if (!assets.length) throw new Error("AWS build output contains no JavaScript assets.");
const payload = assets.map((path) => readFileSync(path, "utf8")).join("\n");
const forbidden = [
  "demoAnswerKeys",
  "demoCodeEvaluator",
  "checkDemoAnswer",
  "gradeDemoQuizAttempt",
  "loadDemoAnswerKeys",
  "loadDemoCodeEvaluator",
  "The main element identifies the dominant content of the document.",
  "The anchor element, <a>, creates a hyperlink.",
  "A period targets an HTML class.",
  "Declare a greet function.",
];
const leaked = forbidden.filter((marker) => payload.includes(marker));
if (leaked.length) throw new Error(`AWS production bundle contains forbidden demo grading material: ${leaked.join(", ")}`);
process.stdout.write(`AWS production bundle verified: ${assets.length} JavaScript assets in dist-aws/ contain no demo grading modules or markers.\n`);
