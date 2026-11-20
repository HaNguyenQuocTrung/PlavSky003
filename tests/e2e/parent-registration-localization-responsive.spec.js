import { expect, test } from "@playwright/test";

const learner = {
  id: "parent-link-learner",
  name: "Lee Learner",
  email: "learner-link@example.test",
  role: "Student",
  studentId: "PPSE260741",
};

function savedAccount(profile) {
  return {
    email: profile.email,
    role: profile.role,
    profile,
    status: "active",
    registeredAt: "2026-11-01T00:00:00.000Z",
    progress: {}, xp: 0, history: [], quizResults: {},
    preferences: { compact: false, reminders: true },
  };
}

async function solveCaptcha(page) {
  const challenge = await page.locator(".captcha-widget label strong").innerText();
  const [left, right] = challenge.match(/\d+/g).map(Number);
  await page.getByLabel(/Verify: solve/).locator("..")
    .getByRole("textbox").fill(String(left + right));
}

test("Parent registration queues a pending connection request for the learner email", async ({ page }) => {
  await page.addInitScript((student) => {
    localStorage.setItem("plavsky-demo", JSON.stringify({
      profile: { id: "signed-out", name: "Visitor", email: "visitor@example.test", role: "Student" },
      authenticated: false,
      accounts: [savedAccount(student)],
      studentSequence: 741,
      progress: {}, xp: 0, history: [], quizResults: {},
      preferences: { compact: false, reminders: true },
      parentStudentConnections: [], classrooms: [], teacherRegistrationCodes: [],
      feedback: [], questionBank: [], assignments: [], assignmentSubmissions: [],
      parentGoals: [], adminActivity: [],
    }));
    function savedAccount(profile) {
      return {
        email: profile.email, role: profile.role, profile, status: "active",
        registeredAt: "2026-11-01T00:00:00.000Z", progress: {}, xp: 0,
        history: [], quizResults: {}, preferences: { compact: false, reminders: true },
      };
    }
  }, learner);
  await page.goto("/register");
  await page.getByLabel("Name", { exact: true }).fill("Pat Parent");
  await page.getByLabel("Email", { exact: true }).fill("pat.parent@example.test");
  await page.getByLabel("Account role").selectOption("Parent");
  await page.getByLabel("Student email or Student ID").fill(learner.email);
  await page.getByLabel("Relationship to learner").selectOption({ label: "Parent" });
  await page.getByLabel("Password", { exact: true }).fill("SecureParent123!");
  await page.getByLabel("Confirm password", { exact: true }).fill("SecureParent123!");
  await solveCaptcha(page);
  await page.getByRole("button", { name: "Create account →" }).click();
  await expect(page.getByText("Demo Verification Inbox")).toBeVisible();
  const code = await page.locator(".verification-inbox code").innerText();
  await page.getByLabel("6-digit verification code").fill(code);
  await page.getByRole("button", { name: "Verify email and continue" }).click();
  await expect(page).toHaveURL(/\/dashboard$/);
  const request = await page.evaluate(() => {
    const workspace = JSON.parse(localStorage.getItem("plavsky-demo"));
    return workspace.parentStudentConnections?.find((item) => item.parentEmail === "pat.parent@example.test");
  });
  expect(request).toMatchObject({
    parentEmail: "pat.parent@example.test",
    studentEmail: learner.email,
    studentId: learner.studentId,
    status: "pending",
  });

  await page.addInitScript(() => {
    const workspace = JSON.parse(localStorage.getItem("plavsky-demo"));
    workspace.profile = { id: "admin", name: "Admin", email: "admin@example.test", role: "Admin" };
    workspace.authenticated = true;
    localStorage.setItem("plavsky-demo", JSON.stringify(workspace));
  });
  await page.reload();
  await page.goto("/admin/connections");
  await expect(page.locator(".admin-record").getByText("pat.parent@example.test").first()).toBeVisible();
  await expect(page.locator(".admin-record .badge")).toHaveText("pending");
});

for (const viewport of [{ width: 1440, height: 900 }, { width: 390, height: 844 }]) {
  for (const language of ["EN", "VI"]) {
    for (const theme of ["dark", "light"]) {
      test(`core admin connections render ${language}/${theme} at ${viewport.width}px without console errors or overflow`, async ({ page }) => {
        const errors = [];
        page.on("console", (message) => { if (message.type() === "error") errors.push(message.text()); });
        page.on("pageerror", (error) => errors.push(error.message));
        await page.setViewportSize(viewport);
        await page.addInitScript(({ selectedLanguage, selectedTheme }) => {
          const profile = { id: "responsive-admin", name: "Responsive Admin", email: "admin@example.test", role: "Admin" };
          localStorage.setItem("plavsky-ui-preferences", JSON.stringify({ schemaVersion: 1, language: selectedLanguage, theme: selectedTheme }));
          localStorage.setItem("plavsky-demo", JSON.stringify({
            profile, authenticated: true,
            accounts: [{ email: profile.email, role: profile.role, profile, status: "active", registeredAt: "2026-11-01T00:00:00.000Z", progress: {}, xp: 0, history: [], quizResults: {}, preferences: { compact: false, reminders: true } }],
            progress: {}, xp: 0, history: [], quizResults: {},
            preferences: { compact: false, reminders: true }, parentStudentConnections: [],
            classrooms: [], teacherRegistrationCodes: [], feedback: [], questionBank: [],
            assignments: [], assignmentSubmissions: [], parentGoals: [], adminActivity: [],
          }));
        }, { selectedLanguage: language, selectedTheme: theme });
        await page.goto("/admin/connections");
        await page.locator(".settings-top-trigger").click();
        const settings = page.getByRole("dialog");
        await settings.getByRole("button", { name: language === "VI" ? /Tiếng Việt/ : /English/ }).click();
        if (language === "VI") await settings.getByRole("heading", { name: "Giao diện" }).waitFor();
        await settings.getByRole("button", { name: language === "VI" ? (theme === "light" ? "Sáng" : "Tối") : (theme === "light" ? "Light" : "Dark") }).click();
        await settings.getByRole("button", { name: language === "VI" ? "Hoàn tất" : "Done" }).click();
        await expect(page.locator("html")).toHaveAttribute("data-theme", theme);
        await expect(page.getByRole("heading", { name: language === "VI" ? "Kết nối Phụ huynh–Học sinh" : "Parent–Student connections" })).toBeVisible();
        expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
        for (const route of ["/admin/accounts", "/admin/classrooms", "/admin/questions", "/admin/assignments", "/admin/feedback", "/admin/registration-codes", "/admin/activity"]) {
          await page.goto(route);
          await expect(page.locator("main h1")).toBeVisible();
          expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), `${route} horizontal overflow`).toBe(true);
        }
        expect(errors).toEqual([]);
      });
    }
  }
}
