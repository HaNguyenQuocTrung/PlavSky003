import { defineConfig, devices } from "@playwright/test";

const authDir = "./playwright/.auth";
const desktop = { ...devices["Desktop Chrome"] };

export default defineConfig({
  testDir: "./tests",
  testMatch: /.*\.spec\.(?:js|ts)$/,
  fullyParallel: true,
  reporter: "list",
  use: {
    baseURL: "http://127.0.0.1:4173",
    trace: "retain-on-failure",
  },
  projects: [
    {
      name: "student-setup",
      testDir: "./tests",
      testMatch: /auth\.setup\.ts/,
      grep: /@student/,
      use: { ...desktop },
    },
    {
      name: "teacher-setup",
      testDir: "./tests",
      testMatch: /auth\.setup\.ts/,
      grep: /@teacher/,
      use: { ...desktop },
    },
    {
      name: "parent-setup",
      testDir: "./tests",
      testMatch: /auth\.setup\.ts/,
      grep: /@parent/,
      use: { ...desktop },
    },
    {
      name: "legacy-e2e",
      testDir: "./tests/e2e",
      testMatch: /.*\.spec\.js$/,
      use: { ...desktop },
    },
    {
      name: "student",
      testDir: "./tests",
      testMatch: /.*\.spec\.ts$/,
      dependencies: ["student-setup"],
      use: { ...desktop, storageState: `${authDir}/student.json` },
    },
    {
      name: "teacher",
      testDir: "./tests",
      testMatch: /.*\.spec\.ts$/,
      dependencies: ["teacher-setup"],
      use: { ...desktop, storageState: `${authDir}/teacher.json` },
    },
    {
      name: "parent",
      testDir: "./tests",
      testMatch: /.*\.spec\.ts$/,
      dependencies: ["parent-setup"],
      use: { ...desktop, storageState: `${authDir}/parent.json` },
    },
  ],
  webServer: {
    command: "VITE_APP_DATA_MODE=demo npm run dev -- --host 127.0.0.1 --port 4173",
    url: "http://127.0.0.1:4173",
    // Never attach to an already-running Vite process: its mode may be stale or AWS.
    reuseExistingServer: false,
    timeout: 30000,
  },
});
