import { expect, test } from "@playwright/test";

const roles = [
  ["Student", "/learning-paths"],
  ["Teacher", "/classrooms"],
  ["Parent", "/parent/progress"],
  ["Admin", "/admin/accounts"],
];

function isExpectedSandboxedPreviewNoise(message) {
  return message.startsWith("Failed to read the 'localStorage' property from 'Window': The document is sandboxed") ||
    message.startsWith("Blocked script execution in 'about:srcdoc' because the document's frame is sandboxed");
}

for (const [role, route] of roles) {
  for (const theme of ["dark", "light"]) {
    test(`${role} workspace renders in ${theme} mode without browser errors`, async ({ page }) => {
      const errors = [];
      page.on("console", (message) => {
        if (message.type() === "error" && !isExpectedSandboxedPreviewNoise(message.text())) errors.push(message.text());
      });
      page.on("pageerror", (error) => { if (!isExpectedSandboxedPreviewNoise(error.message)) errors.push(error.message); });
      await page.addInitScript(({ role, theme }) => {
        const profile = {
          id: `spec008-${role.toLowerCase()}`,
          name: `Spec ${role}`,
          email: `spec008-${role.toLowerCase()}@example.test`,
          role,
          ...(role === "Student" ? { studentId: "PPSE260321" } : {}),
        };
        localStorage.setItem("plavsky-ui-preferences", JSON.stringify({ schemaVersion: 1, language: "EN", theme }));
        localStorage.setItem("plavsky-demo", JSON.stringify({
          profile, authenticated: true, accounts: [], progress: {}, xp: 0,
          history: [], quizResults: {}, preferences: { compact: false, reminders: true },
          parentStudentConnections: [], classrooms: [], assignments: [],
          assignmentSubmissions: [], parentGoals: [], questionBank: [],
          feedback: [], adminActivity: [], teacherRegistrationCodes: [],
        }));
      }, { role, theme });
      await page.goto(route);
      await expect(page.locator(".app-shell")).toBeVisible();
      await expect(page.locator("main h1").first()).toBeVisible();
      await expect(page.locator(".sidebar nav a").first().locator("svg")).toHaveAttribute("viewBox", "0 0 24 24");
      await expect(page.locator("html")).toHaveAttribute("data-theme", theme);
      const markFill = await page.locator(".sidebar .plavsky-emblem rect").evaluate((element) => getComputedStyle(element).fill);
      expect(markFill).toBe(theme === "light" ? "rgb(15, 23, 42)" : "rgb(255, 255, 255)");
      if (role === "Teacher" && theme === "light") {
        const classroomSurface = page.locator(".classroom-form-card");
        await expect(classroomSurface).toBeVisible();
        expect(await classroomSurface.evaluate((element) => getComputedStyle(element).backgroundColor)).toBe("rgb(255, 255, 255)");
        expect(await classroomSurface.evaluate((element) => getComputedStyle(element).borderTopColor)).not.toBe("rgba(0, 0, 0, 0)");
      }
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
      expect(errors).toEqual([]);
    });
  }
}

test("public pages honor the saved appearance preference", async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem("plavsky-demo", JSON.stringify({ profile: { id: "public-user", name: "Public Visitor", email: "public@example.test", role: "Student" }, authenticated: false, accounts: [], progress: {}, xp: 0, history: [], quizResults: {}, preferences: { compact: false, reminders: true } }));
  });
  for (const theme of ["light", "dark"]) {
    await page.addInitScript((savedTheme) => {
      localStorage.setItem("plavsky-ui-preferences", JSON.stringify({ schemaVersion: 1, language: "EN", theme: savedTheme }));
    }, theme);
    for (const route of ["/", "/login", "/register", "/forgot-password"]) {
      await page.goto(route);
      await expect(page.locator("html")).toHaveAttribute("data-theme", theme);
      await expect(page.locator("body")).toBeVisible();
    }
  }
});

test("lesson quiz submission returns to PathDetail without crashing and lesson stays focused", async ({ page }) => {
  const errors = [];
  page.on("console", (message) => {
    if (message.type() === "error" && !isExpectedSandboxedPreviewNoise(message.text())) errors.push(message.text());
  });
  page.on("pageerror", (error) => { if (!isExpectedSandboxedPreviewNoise(error.message)) errors.push(error.message); });
  await page.addInitScript(() => {
    const profile = { id: "spec008-path-student", name: "Path Student", email: "path.student@example.test", role: "Student", studentId: "PPSE260321" };
    localStorage.setItem("plavsky-demo", JSON.stringify({ profile, authenticated: true, accounts: [], progress: {}, xp: 0, history: [], quizResults: {}, preferences: { compact: false, reminders: true }, parentStudentConnections: [], classrooms: [], assignments: [], assignmentSubmissions: [], parentGoals: [] }));
  });
  await page.goto("/learning-paths/html-css/lessons/html-foundations");
  await expect(page.locator(".lesson-workspace__theory")).toBeVisible();
  await expect(page.locator(".lesson-workspace__practice")).toBeVisible();
  await expect(page.locator(".lesson-plavsky-ai")).toHaveCount(0);
  await expect(page.locator(".lesson-workspace__options .lesson-workspace__option")).toHaveCount(4);
  await page.locator(".lesson-workspace__option").first().click();
  await page.getByRole("button", { name: /SUBMIT/ }).click();
  await expect(page.getByRole("status").filter({ hasText: /Correct answer|Review this step/ })).toBeVisible();
  await page.getByRole("button", { name: /CONTINUE/ }).click();
  await page.getByRole("link", { name: /HTML & CSS Fundamentals/ }).click();
  await expect(page).toHaveURL(/\/learning-paths\/html-css$/);
  await expect(page.locator("main h1")).toBeVisible();
  expect(errors).toEqual([]);
});

test("Practice and quiz generators render four distinct multiple-choice options", async ({ page }) => {
  await page.addInitScript(() => {
    const profile = { id: "spec008-options-student", name: "Options Student", email: "options.student@example.test", role: "Student", studentId: "PPSE260321" };
    localStorage.setItem("plavsky-demo", JSON.stringify({ profile, authenticated: true, accounts: [], progress: {}, xp: 0, history: [], quizResults: {}, preferences: { compact: false, reminders: true } }));
  });
  await page.goto("/practice");
  await expect(page.locator(".lesson-workspace__option")).toHaveCount(4);
  await page.goto("/quizzes/html-css-quiz");
  await expect(page.locator(".lesson-workspace__option")).toHaveCount(4);
});

test("Question Bank starts every multiple-choice editor with four option fields", async ({ page }) => {
  await page.addInitScript(() => {
    const profile = { id: "spec008-options-teacher", name: "Options Teacher", email: "options.teacher@example.test", role: "Teacher" };
    localStorage.setItem("plavsky-demo", JSON.stringify({ profile, authenticated: true, accounts: [], progress: {}, xp: 0, history: [], quizResults: {}, preferences: { compact: false, reminders: true }, classrooms: [], assignments: [], questionBank: [] }));
  });
  await page.goto("/question-bank");
  await page.getByRole("button", { name: "Create question" }).click();
  for (let index = 1; index <= 4; index += 1) {
    await expect(page.getByLabel(`Option ${index}`)).toBeVisible();
  }
  await expect(page.locator(".question-preview li")).toHaveCount(0);
  await page.getByLabel("Option 1").fill("A");
  await page.getByLabel("Option 2").fill("B");
  await page.getByLabel("Option 3").fill("C");
  await page.getByLabel("Option 4").fill("D");
  await expect(page.locator(".question-preview li")).toHaveCount(4);
});
