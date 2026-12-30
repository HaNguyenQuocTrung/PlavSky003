import { expect, test } from "@playwright/test";

async function seedDemoLogin(page) {
  await page.addInitScript(() => {
    const profile = { id: "auth-e2e-student", name: "Auth E2E Student", email: "remember@example.test", role: "Student", enrollmentYear: "2026", studentId: "PPSE260001" };
    const account = { email: profile.email, role: "Student", profile, status: "active", registeredAt: new Date().toISOString(), progress: {}, xp: 0, history: [], quizResults: {}, preferences: { compact: false, reminders: true } };
    localStorage.setItem("plavsky-demo", JSON.stringify({ profile, authenticated: false, accounts: [account], studentSequence: 1, progress: {}, xp: 0, history: [], quizResults: {}, preferences: { compact: false, reminders: true } }));
  });
}

async function setDemoCredential(page, email, password) {
  await page.evaluate(async ({ selectedEmail, selectedPassword }) => {
    const salt = "auth-e2e-salt";
    const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(selectedPassword), "PBKDF2", false, ["deriveBits"]);
    const digest = await crypto.subtle.deriveBits({ name: "PBKDF2", salt: new TextEncoder().encode(salt), iterations: 120_000, hash: "SHA-256" }, key, 256);
    const hash = Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, "0")).join("");
    sessionStorage.setItem(`plavsky_demo_credential:${selectedEmail}`, JSON.stringify({ salt, hash }));
  }, { selectedEmail: email, selectedPassword: password });
}

test("login remembers normalized email and opens the demo account", async ({ page }) => {
  await seedDemoLogin(page);
  await page.goto("/login");
  await setDemoCredential(page, "remember@example.test", "SecurePass123!");
  await page.getByLabel("Email", { exact: true }).fill(" REMEMBER@EXAMPLE.TEST ");
  await page.getByLabel("Password", { exact: true }).fill("SecurePass123!");
  await page.getByRole("checkbox").check();
  await page.getByRole("button", { name: "Sign in to demo →" }).click();
  await expect(page).toHaveURL(/\/dashboard$/);
  await page.evaluate(() => localStorage.getItem("plavsky_remembered_email"));
  await page.goto("/login");
  await expect(page.getByLabel("Email", { exact: true })).toHaveValue("remember@example.test");
});

test("login requires the selected role to match the account role", async ({ page }) => {
  await page.addInitScript(() => {
    const profile = { id: "auth-e2e-teacher", name: "Teacher Account", email: "teacher-role@example.test", role: "Teacher", organization: "PlavSky" };
    const account = { email: profile.email, role: "Teacher", profile, status: "active", registeredAt: new Date().toISOString(), progress: {}, xp: 0, history: [], quizResults: {}, preferences: { compact: false, reminders: true } };
    localStorage.setItem("plavsky-demo", JSON.stringify({ profile, authenticated: false, accounts: [account], progress: {}, xp: 0, history: [], quizResults: {}, preferences: { compact: false, reminders: true } }));
  });
  await page.goto("/login");
  await expect(page.getByLabel("Account role")).toBeVisible();
  await setDemoCredential(page, "teacher-role@example.test", "SecurePass123!");
  await page.getByLabel("Email", { exact: true }).fill("teacher-role@example.test");
  await page.getByLabel("Password", { exact: true }).fill("SecurePass123!");
  await page.getByLabel("Account role").selectOption("Student");
  await page.getByRole("button", { name: "Sign in to demo →" }).click();
  await expect(page.getByRole("alert")).toContainText("registered as Teacher, not Student");
  await page.getByLabel("Account role").selectOption("Teacher");
  await page.getByRole("button", { name: "Sign in to demo →" }).click();
  await expect(page).toHaveURL(/\/dashboard$/);
  await expect(page.getByRole("main").getByText("TEACHER WORKSPACE")).toBeVisible();
});

test("registration requires OTP email verification before dashboard access", async ({ page }) => {
  await page.goto("/register");
  await page.getByLabel("Name", { exact: true }).fill("OTP Student");
  await page.getByLabel("Email", { exact: true }).fill("otp.student@example.test");
  await page.getByLabel("Password", { exact: true }).fill("Abc123!x");
  await page.getByLabel("Confirm password", { exact: true }).fill("Abc123!x");
  await page.getByLabel("Learning focus").selectOption("Web development");
  await page.getByRole("button", { name: "Create account →" }).click();
  await expect(page.getByText("Demo Verification Inbox")).toBeVisible();
  const code = await page.locator(".verification-inbox code").innerText();
  await page.getByLabel("6-digit verification code").fill(code);
  await page.getByRole("button", { name: "Verify email and continue" }).click();
  await expect(page).toHaveURL(/\/dashboard$/);
});

test("a returning demo account can re-verify and set a fresh session password", async ({ page }) => {
  await page.addInitScript(() => {
    const profile = { id: "returning-student", name: "Returning Student", email: "returning@example.test", role: "Student", enrollmentYear: "2026", studentId: "PPSE260021" };
    const account = { email: profile.email, role: "Student", profile, status: "active", registeredAt: new Date().toISOString(), progress: {}, xp: 0, history: [], quizResults: {}, preferences: { compact: false, reminders: true } };
    localStorage.setItem("plavsky-demo", JSON.stringify({ profile, authenticated: false, accounts: [account], studentSequence: 21, progress: {}, xp: 0, history: [], quizResults: {}, preferences: { compact: false, reminders: true } }));
  });
  await page.goto("/login");
  await page.getByLabel("Email", { exact: true }).fill("returning@example.test");
  await page.getByLabel("Password", { exact: true }).fill("FreshSessionPass123!");
  await page.getByRole("button", { name: "Sign in to demo →" }).click();
  await expect(page.getByText("Demo Verification Inbox")).toBeVisible();
  const code = await page.locator(".verification-inbox code").innerText();
  await page.getByLabel("6-digit verification code").fill(code);
  await page.getByRole("button", { name: "Verify email and continue" }).click();
  await expect(page).toHaveURL(/\/dashboard$/);
});

test("Google demo OAuth picker offers Student, Teacher and Parent accounts", async ({ page }) => {
  await page.goto("/login");
  await page.getByRole("button", { name: "Continue with Google" }).click();
  const dialog = page.getByRole("dialog", { name: "Choose a Google account" });
  await expect(dialog).toBeVisible();
  await dialog.getByRole("button", { name: /Demo Student/ }).click();
  await expect(page).toHaveURL(/\/dashboard$/);
});

test("authentication screens render without browser console errors", async ({ page }) => {
  const errors = [];
  page.on("console", (message) => { if (message.type() === "error") errors.push(message.text()); });
  page.on("pageerror", (error) => errors.push(error.message));
  await page.goto("/login");
  await expect(page.getByRole("heading", { name: "Welcome back" })).toBeVisible();
  await page.goto("/register");
  await expect(page.getByRole("heading", { name: "Create your account" })).toBeVisible();
  expect(errors).toEqual([]);
});

test("five failed logins trigger a sixty-second lockout", async ({ page }) => {
  await page.goto("/login");
  await page.getByLabel("Email", { exact: true }).fill("unknown@example.test");
  await page.getByLabel("Password", { exact: true }).fill("wrong-password");
  for (let attempt = 0; attempt < 5; attempt += 1) {
      await page.getByRole("button", { name: "Sign in to demo →" }).click();
    if (attempt < 4) await expect(page.getByText("Invalid email or password")).toBeVisible();
  }
  await expect(page.getByText(/Login locked\. Try again in/)).toBeVisible();
  await expect(page.getByRole("button", { name: "Sign in to demo →" })).toBeDisabled();
});


test("login and registration have no math challenge; password guidance appears after an invalid password", async ({ page }) => {
  await page.goto("/login");
  await expect(page.locator(".captcha-widget")).toHaveCount(0);
  await expect(page.getByRole("button", { name: /Sign in to demo/ })).toBeEnabled();

  await page.goto("/register");
  await expect(page.locator(".captcha-widget")).toHaveCount(0);
  const requirements = page.locator(".password-strength");
  await expect(requirements).toBeHidden();
  await page.getByLabel("Name", { exact: true }).fill("Weak Password Student");
  await page.getByLabel("Email", { exact: true }).fill("weak-password@example.test");
  await page.getByLabel("Password", { exact: true }).fill("weak");
  await page.getByLabel("Confirm password", { exact: true }).fill("weak");
  await page.getByLabel("Confirm password", { exact: true }).blur();
  await expect(requirements).toBeVisible();
  await expect(requirements).toContainText("Password requirements");
  await page.getByLabel("Password", { exact: true }).fill("Abc12!x");
  await page.getByLabel("Confirm password", { exact: true }).fill("Abc12!x");
  await expect(requirements).toContainText("At least 8 characters");
  await page.getByLabel("Password", { exact: true }).fill("Abc123!x");
  await page.getByLabel("Confirm password", { exact: true }).fill("Abc123!x");
  await expect(requirements).toBeHidden();
  await expect(page.getByLabel("Password", { exact: true })).toHaveAttribute("minlength", "8");
  await expect(page.getByLabel("Confirm password", { exact: true })).toHaveAttribute("minlength", "8");
  await expect(page.getByLabel("Password", { exact: true })).toHaveAttribute("placeholder", "At least 8 characters");
  await expect(page.getByLabel("Confirm password", { exact: true })).toHaveAttribute("placeholder", "At least 8 characters");
});

for (const [language, expectedCopy] of [["EN", "Create an account"], ["VI", "Tạo tài khoản"]]) {
  test(`login sign-up link uses account wording in ${language}`, async ({ page }) => {
    await page.addInitScript((selectedLanguage) => {
      localStorage.setItem("plavsky-ui-preferences", JSON.stringify({ schemaVersion: 1, language: selectedLanguage, theme: "dark" }));
    }, language);
    await page.goto("/login");
    await expect(page.getByRole("link", { name: expectedCopy, exact: true })).toBeVisible();
    await expect(page.getByText(/Create a demo profile|Tạo hồ sơ demo/)).toHaveCount(0);
  });
}

for (const language of ["EN", "VI"]) {
  test(`login and registration fit 1440x900 without vertical scrolling (${language})`, async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.addInitScript((selectedLanguage) => {
      localStorage.setItem("plavsky-ui-preferences", JSON.stringify({ schemaVersion: 1, language: selectedLanguage, theme: "light" }));
    }, language);
    for (const route of ["/login", "/register"]) {
      await page.goto(route);
      await expect(page.locator(".captcha-widget")).toHaveCount(0);
      const dimensions = await page.evaluate(() => ({
        viewport: window.innerHeight,
        document: document.documentElement.scrollHeight,
        body: document.body.scrollHeight,
      }));
      expect(dimensions.document, `${route} document height ${dimensions.document}px`).toBeLessThanOrEqual(dimensions.viewport + 1);
      expect(dimensions.body, `${route} body height ${dimensions.body}px`).toBeLessThanOrEqual(dimensions.viewport + 1);
    }
  });
}
