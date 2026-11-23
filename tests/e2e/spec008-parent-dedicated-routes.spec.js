import { expect, test } from "@playwright/test";

const student = { id: "spec008-student", name: "Sam Student", email: "spec008.student@example.test", role: "Student", studentId: "PPSE260321" };
const parent = { id: "spec008-parent", name: "Pat Parent", email: "spec008.parent@example.test", role: "Parent" };
const account = (profile) => ({ email: profile.email, role: profile.role, profile, status: "active", registeredAt: "2026-11-01T00:00:00.000Z", progress: { "html-css": ["html-foundations"], javascript: [] }, xp: 25, history: [{ id: "activity-1", label: "Lesson completed", detail: "HTML foundations", date: "2026-11-19T10:00:00.000Z" }], quizResults: { "html-css-quiz": { score: 3, total: 4, date: "2026-11-18T10:00:00.000Z" } }, preferences: { compact: false, reminders: true } });
const routes = [
  ["Overview", "/dashboard"],
  ["Student connections", "/parent/connections"],
  ["Learning overview", "/parent/progress"],
  ["Assignments", "/parent/assignments"],
  ["Learning goals", "/parent/goals"],
];

for (const viewport of [{ width: 1440, height: 900 }, { width: 390, height: 844 }]) {
  for (const language of ["EN", "VI"]) {
    for (const theme of ["dark", "light"]) {
      test(`Parent routes render ${language}/${theme} at ${viewport.width}px`, async ({ page }) => {
        const errors = [];
        page.on("console", (message) => { if (message.type() === "error") errors.push(message.text()); });
        page.on("pageerror", (error) => errors.push(error.message));
        await page.setViewportSize(viewport);
        await page.addInitScript(({ language, theme }) => {
          const parentProfile = { id: "spec008-parent", name: "Pat Parent", email: "spec008.parent@example.test", role: "Parent" };
          const studentProfile = { id: "spec008-student", name: "Sam Student", email: "spec008.student@example.test", role: "Student", studentId: "PPSE260321" };
          const account = (profile) => ({ email: profile.email, role: profile.role, profile, status: "active", registeredAt: "2026-11-01T00:00:00.000Z", progress: { "html-css": ["html-foundations"], javascript: [] }, xp: 25, history: [{ id: "activity-1", label: "Lesson completed", detail: "HTML foundations", date: "2026-11-19T10:00:00.000Z" }], quizResults: { "html-css-quiz": { score: 3, total: 4, date: "2026-11-18T10:00:00.000Z" } }, preferences: { compact: false, reminders: true } });
          localStorage.setItem("plavsky-ui-preferences", JSON.stringify({ schemaVersion: 1, language, theme }));
          localStorage.setItem("plavsky-demo", JSON.stringify({ profile: parentProfile, authenticated: true, accounts: [account(studentProfile)], progress: {}, xp: 0, history: [], quizResults: {}, preferences: { compact: false, reminders: true }, parentStudentConnections: [{ id: `${parentProfile.email}:${studentProfile.email}`, parentEmail: parentProfile.email, studentEmail: studentProfile.email, studentId: studentProfile.studentId, studentFirstName: "Sam", status: "approved", requestedAt: "2026-11-01T00:00:00.000Z", statusHistory: [] }], classrooms: [], teacherRegistrationCodes: [], feedback: [], questionBank: [], assignments: [], assignmentSubmissions: [], parentGoals: [], adminActivity: [] }));
        }, { language, theme });
        await page.goto("/dashboard");
        await expect(page.locator("main h1")).toBeVisible();
        const viLabels = { "Student connections": "Kết nối học sinh", "Learning overview": "Tổng quan học tập", Assignments: "Bài tập", "Learning goals": "Mục tiêu học tập" };
        for (const [label, route] of routes.slice(1)) {
          await page.getByRole("link", { name: new RegExp(language === "VI" ? viLabels[label] : label, "i") }).first().click();
          await expect(page).toHaveURL(new RegExp(`${route}$`));
          await expect(page.locator("main h1")).toBeVisible();
        }
        await page.goto("/parent/progress");
        const track = page.locator(".parent-mastery-card .progress").first();
        await expect(track).toBeVisible();
        const trackColor = await track.evaluate((element) => getComputedStyle(element).backgroundColor);
        expect(trackColor).not.toBe("rgb(255, 255, 255)");
        expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
        expect(errors).toEqual([]);
      });
    }
  }
}

test("Parent learning goals require a future deadline", async ({ page }) => {
  await page.addInitScript(() => {
    const parent = { id: "p", name: "Pat", email: "parent@example.test", role: "Parent" };
    const student = { id: "s", name: "Sam", email: "student@example.test", role: "Student", studentId: "PPSE260321" };
    localStorage.setItem("plavsky-demo", JSON.stringify({ profile: parent, authenticated: true, accounts: [{ email: student.email, role: student.role, profile: student, status: "active", progress: {}, xp: 0, history: [], quizResults: {} }], parentStudentConnections: [{ id: "link", parentEmail: parent.email, studentEmail: student.email, studentId: student.studentId, status: "approved" }], progress: {}, xp: 0, history: [], quizResults: {}, preferences: {}, classrooms: [], assignments: [], assignmentSubmissions: [], parentGoals: [] }));
  });
  await page.goto("/parent/goals");
  await page.getByRole("button", { name: /Create learning goal/ }).click();
  await page.getByLabel("Title").fill("JavaScript practice");
  await page.getByLabel("Target").fill("Complete three lessons");
  const deadline = page.getByLabel(/Deadline/);
  await expect(deadline).toHaveAttribute("min", /^\d{4}-\d{2}-\d{2}$/);
  await deadline.fill("2020-01-01");
  await page.getByRole("button", { name: "Save goal" }).click();
  expect(await deadline.evaluate((element) => element.validity.valid)).toBe(false);
});


for (const language of ["EN", "VI"]) {
  test(`Coding and programming paths remain available in ${language}`, async ({ page }) => {
    await page.addInitScript((selectedLanguage) => {
      const profile = { id: "curriculum-student", name: "Coding Student", email: "coding.student@example.test", role: "Student", studentId: "PPSE260321" };
      localStorage.setItem("plavsky-ui-preferences", JSON.stringify({ schemaVersion: 1, language: selectedLanguage, theme: "dark" }));
      localStorage.setItem("plavsky-demo", JSON.stringify({ profile, authenticated: true, accounts: [], progress: {}, xp: 0, history: [], quizResults: {}, preferences: {}, parentStudentConnections: [], classrooms: [], assignments: [], assignmentSubmissions: [], parentGoals: [] }));
    }, language);
    await page.goto("/learning-paths");
    const webDomainLabel = language === "VI" ? "Phát triển Web" : "Web Development";
    const generalDomainLabel = language === "VI" ? "Lập trình tổng quát" : "General Programming";
    const webDomain = page.locator(".curriculum-domain-group").filter({ hasText: webDomainLabel });
    const generalDomain = page.locator(".curriculum-domain-group").filter({ hasText: generalDomainLabel });
    await webDomain.locator(".curriculum-domain-summary").click();
    await expect(webDomain).toHaveJSProperty("open", true);
    await generalDomain.locator(".curriculum-domain-summary").click();
    await expect(generalDomain).toHaveJSProperty("open", true);
    for (const title of (language === "VI" ? ["HTML & CSS Fundamentals", "JavaScript Fundamentals", "Programming Logic & Problem Solving", "Python Fundamentals", "Java Fundamentals"] : ["HTML & CSS Fundamentals", "JavaScript Fundamentals", "Programming Logic & Problem Solving", "Python Fundamentals", "Java Fundamentals"])) {
      await expect(page.getByText(title, { exact: true })).toBeVisible();
    }
    const firstTrack = page.locator(".curriculum-accordion").first();
    await firstTrack.locator(":scope > summary").click();
    await firstTrack.getByRole("link", { name: new RegExp("The structure of a webpage") }).click();
    await expect(page.getByRole("heading", { name: "Which element represents the main content of a page?" })).toBeVisible();
  });
}
