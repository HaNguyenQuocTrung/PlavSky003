import { expect, test, type Page } from "@playwright/test";

const accounts = {
  student: { role: "Student", email: "demo.student@gmail.com", name: "Demo Student", studentId: "PPSE260001" },
  teacher: { role: "Teacher", email: "demo.teacher@gmail.com", name: "Demo Teacher" },
  parent: { role: "Parent", email: "demo.parent@gmail.com", name: "Demo Parent" },
} as const;

// Isolated E2E-only local demo credential; the app stores its PBKDF2 record in sessionStorage.
const password = "SecurePass123!";
const states = {
  student: "playwright/.auth/student.json",
  teacher: "playwright/.auth/teacher.json",
  parent: "playwright/.auth/parent.json",
} as const;
type Role = keyof typeof accounts;

async function seedDemoAccount(page: Page, role: Role) {
  await page.addInitScript(async ({ account, password: demoPassword }) => {
    const profile = {
      id: `playwright-${account.role.toLowerCase()}`,
      name: account.name,
      email: account.email,
      role: account.role,
      ...(account.role === "Student" ? { enrollmentYear: "2026", studentId: account.studentId } : {}),
      ...(account.role === "Teacher" ? { organization: "PlavSky" } : {}),
    };
    const storedAccount = {
      email: account.email, role: account.role, profile, status: "active",
      registeredAt: new Date().toISOString(), progress: {}, xp: 0, history: [],
      quizResults: {}, preferences: { compact: false, reminders: true },
    };
    const salt = "plavsky-playwright-auth-salt";
    const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(demoPassword), "PBKDF2", false, ["deriveBits"]);
    const digest = await crypto.subtle.deriveBits(
      { name: "PBKDF2", salt: new TextEncoder().encode(salt), iterations: 120_000, hash: "SHA-256" }, key, 256,
    );
    const hash = Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, "0")).join("");
    localStorage.setItem("plavsky-demo", JSON.stringify({
      profile, authenticated: false, accounts: [storedAccount], studentSequence: 1,
      progress: {}, xp: 0, history: [], quizResults: {},
      preferences: { compact: false, reminders: true },
    }));
    sessionStorage.setItem(`plavsky_demo_credential:${account.email}`, JSON.stringify({ salt, hash }));
  }, { account: accounts[role], password });
}

async function solveMathCaptcha(page: Page) {
  const challenge = await page.locator(".captcha-widget label strong").innerText();
  const match = challenge.match(/(\d+)\s*\+\s*(\d+)/);
  expect(match, `Unexpected math CAPTCHA challenge: ${challenge}`).not.toBeNull();
  await page.locator("#captcha-answer").fill(String(Number(match![1]) + Number(match![2])));
}

async function authenticate(page: Page, role: Role) {
  const account = accounts[role];
  await seedDemoAccount(page, role);
  await page.goto("/login");
  await page.getByLabel("Account role").selectOption(account.role);
  await page.getByLabel("Email", { exact: true }).fill(account.email);
  await page.getByLabel("Password", { exact: true }).fill(password);
  await solveMathCaptcha(page);
  await page.getByRole("button", { name: /Sign in to demo/ }).click();
  await expect(page).toHaveURL(/\/dashboard\/?(?:[?#].*)?$/);
  const workspace = { student: "LEARN", teacher: "TEACHER WORKSPACE", parent: "PARENT WORKSPACE" }[role];
  await expect(page.getByText(workspace, { exact: true }).first()).toBeVisible();
  await page.context().storageState({ path: states[role] });
}

test("@student authenticate Student workspace", async ({ page }) => authenticate(page, "student"));
test("@teacher authenticate Teacher workspace", async ({ page }) => authenticate(page, "teacher"));
test("@parent authenticate Parent workspace", async ({ page }) => authenticate(page, "parent"));
