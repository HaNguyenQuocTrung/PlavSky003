import { expect, test } from "@playwright/test";

async function solveCaptcha(page) {
  const challenge = await page.locator(".captcha-widget label strong").innerText();
  const [a, b] = challenge.match(/\d+/g).map(Number);
  await page.getByLabel(/Verify: solve|Xác minh: giải/).locator("..").getByRole("textbox").fill(String(a + b));
}

async function fillCommonRegistration(page, email) {
  await page.getByLabel("Name", { exact: true }).fill("Spec 015 Account");
  await page.getByLabel("Email", { exact: true }).fill(email);
  await page.getByLabel("Password", { exact: true }).fill("SecurePass123!");
  await page.getByLabel("Confirm password", { exact: true }).fill("SecurePass123!");
}

test("public primary CTAs use crisp blue and contain no arrow glyph", async ({ page }) => {
  await page.goto("/");
  const start = page.locator("main").getByRole("link", { name: "Start learning", exact: true });
  await expect(start).toBeVisible();
  await expect(start).not.toContainText("→");
  for (const button of [start, page.getByRole("link", { name: "Explore Curriculum" })]) {
    await expect(button).toHaveCSS("background-color", "rgb(3, 105, 161)");
    await expect(button).toHaveCSS("color", "rgb(255, 255, 255)");
  }
  await page.goto("/contact");
  const prepare = page.getByRole("button", { name: "Prepare message", exact: true });
  await expect(prepare).toBeVisible();
  await expect(prepare).not.toContainText("→");
  await expect(prepare).toHaveCSS("background-color", "rgb(3, 105, 161)");
  await expect(prepare).toHaveCSS("color", "rgb(255, 255, 255)");
});

test("About page renders three structured feature cards and localized tech pills", async ({ page }) => {
  await page.goto("/about");
  await expect(page.locator(".about-feature-card")).toHaveCount(3);
  for (const label of ["HTML & CSS", "JavaScript", "Python", "Terminal & Git"]) await expect(page.getByText(label, { exact: true })).toBeVisible();
  await expect(page.locator(".about-feature-icon svg")).toHaveCount(3);
});

test("Share feedback closes immediately after an outside click", async ({ page }) => {
  await page.addInitScript(() => {
    const profile = { id: "spec015-student", name: "Feedback Student", email: "feedback@example.test", role: "Student", studentId: "PPSE260099" };
    localStorage.setItem("plavsky-demo", JSON.stringify({ profile, authenticated: true, accounts: [], progress: {}, xp: 0, history: [], quizResults: {}, preferences: { compact: false, reminders: true } }));
  });
  await page.goto("/dashboard");
  await page.getByRole("button", { name: /Feedback/ }).click();
  const panel = page.getByRole("dialog", { name: "Share feedback" });
  await expect(panel).toBeVisible();
  await page.locator("main").click({ position: { x: 8, y: 8 } });
  await expect(panel).toHaveCount(0);
});

test("Teacher registration rejects missing or invalid Admin-issued code before OTP", async ({ page }) => {
  await page.goto("/register");
  await page.getByLabel("Account role").selectOption("Teacher");
  await fillCommonRegistration(page, "spec015.teacher@example.test");
  await page.getByLabel("School or organization").fill("PlavSky Academy");
  await page.getByLabel("Admin-issued Teacher Registration Code").fill("NOT-A-VALID-CODE");
  await solveCaptcha(page);
  await page.getByRole("button", { name: "Create account →" }).click();
  await expect(page.getByRole("alert")).toContainText("valid, active Admin-issued Teacher Registration Code");
  await expect(page.getByText("Demo Verification Inbox")).toHaveCount(0);
});

test("Parent registration requires an existing Student email or Student ID", async ({ page }) => {
  await page.goto("/register");
  await page.getByLabel("Account role").selectOption("Parent");
  await fillCommonRegistration(page, "spec015.parent@example.test");
  await page.getByLabel("Student email or Student ID").fill("missing.student@example.test");
  await page.getByLabel("Relationship to learner").selectOption("Parent");
  await solveCaptcha(page);
  await page.getByRole("button", { name: "Create account →" }).click();
  await expect(page.getByRole("alert")).toContainText("No existing Student account matches");
  await expect(page.getByText("Demo Verification Inbox")).toHaveCount(0);
});

