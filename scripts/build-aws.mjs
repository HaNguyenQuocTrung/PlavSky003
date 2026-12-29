import { spawnSync } from "node:child_process";
import { loadEnv } from "vite";

const buildEnv = { ...loadEnv("production", process.cwd(), ""), ...process.env };
const required = [
  "VITE_API_BASE_URL",
  "VITE_COGNITO_USER_POOL_ID",
  "VITE_COGNITO_CLIENT_ID",
  "VITE_COGNITO_DOMAIN",
];
const missing = required.filter((name) => !String(buildEnv[name] || "").trim());
const apiBaseUrl = String(buildEnv.VITE_API_BASE_URL || "").trim();
const hasVersionedApiPath = /\/api\/v1\/?$/i.test(apiBaseUrl);

if (process.env.ALLOW_MISSING_AWS_ENV !== "1") {
  if (missing.length || hasVersionedApiPath) {
    const problems = [];
    if (missing.length) problems.push(`missing required variables: ${missing.join(", ")}`);
    if (hasVersionedApiPath) problems.push("VITE_API_BASE_URL must be the API Gateway root URL without /api/v1");
    console.error(`AWS build blocked: ${problems.join("; ")}. Set ALLOW_MISSING_AWS_ENV=1 only for offline contract checks.`);
    process.exit(1);
  }
}

const result = spawnSync(process.execPath, ["node_modules/vite/bin/vite.js", "build", "--outDir", "dist-aws", "--emptyOutDir"], {
  cwd: process.cwd(),
  env: { ...process.env, VITE_APP_DATA_MODE: "aws" },
  stdio: "inherit",
});

if (result.error) throw result.error;
process.exitCode = result.status ?? 1;
