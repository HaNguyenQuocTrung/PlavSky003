import { spawnSync } from "node:child_process";

const result = spawnSync(process.execPath, ["node_modules/vite/bin/vite.js", "build", "--outDir", "dist-aws", "--emptyOutDir"], {
  cwd: process.cwd(),
  env: { ...process.env, VITE_APP_DATA_MODE: "aws" },
  stdio: "inherit",
});

if (result.error) throw result.error;
process.exitCode = result.status ?? 1;
