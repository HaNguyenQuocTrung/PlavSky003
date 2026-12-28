import { expect, test } from "@playwright/test";

const teacher = {
  id: "spec018-teacher",
  name: "Taylor Teacher",
  email: "spec018.teacher@example.test",
  role: "Teacher",
};

test.beforeEach(async ({ page }) => {
  const errors = [];
  page.on("console", (message) => { if (message.type() === "error") errors.push(message.text()); });
  page.on("pageerror", (error) => errors.push(error.message));
  page.__spec018Errors = errors;
});

test.afterEach(async ({ page }) => {
  expect(page.__spec018Errors).toEqual([]);
});

function question(index) {
  return {
    id: `spec018-question-${index}`, type: "Short Answer",
    question: `Explain concept ${index}.`, choices: [], correctAnswer: "A clear explanation",
    explanation: "Seeded regression question.", subject: "Mathematics", level: "Grade 8",
    topic: "Foundations", difficulty: "Easy", tags: [],
    creator: { email: teacher.email, name: teacher.name },
    createdAt: "2026-11-01T00:00:00.000Z", updatedAt: "2026-11-01T00:00:00.000Z",
    archived: false, archivedAt: null,
  };
}

async function seedTeacher(page, { theme = "dark", language = "EN", questionCount = 10, withSubmission = false } = {}) {
  const studentEmail = "spec018.student@example.test";
  const classrooms = [{
    id: "spec018-class", teacherEmail: teacher.email, name: "Spec 018 Mathematics",
    subject: "Mathematics", gradeLevel: "Grade 8", description: "Regression classroom",
    status: "active", members: withSubmission ? [studentEmail] : [], joinRequests: [], invitations: [],
  }];
  const questions = Array.from({ length: questionCount }, (_, index) => question(index + 1));
  const assignments = withSubmission ? [{
    id: "spec018-published-assignment", teacherEmail: teacher.email, classId: "spec018-class",
    className: "Spec 018 Mathematics", title: "Needs grading assignment", instructions: "Explain the concept.",
    questions: [{ ...questions[0], questionId: questions[0].id, points: 2 }], totalPoints: 2,
    startDate: "2026-11-01T00:00:00.000Z", dueDate: "2026-12-01T00:00:00.000Z",
    allowLateSubmissions: false, status: "published", createdAt: "2026-11-01T00:00:00.000Z",
    updatedAt: "2026-11-01T00:00:00.000Z", publishedAt: "2026-11-01T00:00:00.000Z", archivedAt: null,
  }] : [];
  const assignmentSubmissions = withSubmission ? [{
    id: `spec018-published-assignment:${studentEmail}`, assignmentId: "spec018-published-assignment",
    studentEmail, status: "submitted", answers: {}, questionSnapshots: [{ ...questions[0], questionId: questions[0].id, points: 2 }],
    autoScore: 0, score: null, totalPoints: 2, feedback: "", manualGrades: {},
    startedAt: "2026-11-19T10:00:00.000Z", updatedAt: "2026-11-20T08:00:00.000Z",
    submittedAt: "2026-11-20T08:00:00.000Z", gradedAt: null,
  }] : [];
  await page.addInitScript(({ profile, ui, classrooms, questions, assignments, assignmentSubmissions }) => {
    localStorage.setItem("plavsky-ui-preferences", JSON.stringify({ schemaVersion: 1, ...ui }));
    localStorage.setItem("plavsky-demo", JSON.stringify({
      profile, authenticated: true, accounts: [], progress: {}, xp: 0, history: [], quizResults: {},
      preferences: { compact: false, reminders: true }, classrooms, questionBank: questions,
      assignments, assignmentSubmissions, parentStudentConnections: [], parentGoals: [],
      teacherRegistrationCodes: [], feedback: [], adminActivity: [],
    }));
    localStorage.setItem("plavsky-classrooms", JSON.stringify(classrooms));
  }, { profile: teacher, ui: { theme, language }, classrooms, questions, assignments, assignmentSubmissions });
}

function localDateTime(date) {
  const offset = date.getTimezoneOffset() * 60000;
  return new Date(date.getTime() - offset).toISOString().slice(0, 16);
}

test("Start learning opens Sign In while Sign up remains on registration", async ({ page }) => {
  await page.goto("/");
  await page.locator(".public-header").getByRole("link", { name: "Start learning", exact: true }).click();
  await expect(page).toHaveURL(/\/login$/);
  await page.goto("/");
  await page.locator(".public-header").getByRole("link", { name: "Sign up", exact: true }).click();
  await expect(page).toHaveURL(/\/register$/);
  await page.goto("/");
  await page.locator("main").getByRole("link", { name: "Start learning", exact: true }).click();
  await expect(page).toHaveURL(/\/login$/);
});

for (const theme of ["light", "dark"]) {
  test(`Teacher assignment modal calendar icon, z-index and pinned footer in ${theme} theme`, async ({ page }) => {
    await seedTeacher(page, { theme, questionCount: 12 });
    await page.goto("/assignments");
    await page.getByRole("button", { name: "Create assignment" }).click();
    const dialog = page.getByRole("dialog", { name: "Create assignment draft" });
    await expect(dialog).toBeVisible();
    const date = dialog.locator('input[type="datetime-local"]').first();
    const indicator = await date.evaluate((element) => ({
      opacity: getComputedStyle(element, "::-webkit-calendar-picker-indicator").opacity,
      filter: getComputedStyle(element, "::-webkit-calendar-picker-indicator").filter,
      background: getComputedStyle(element).backgroundImage,
      scheme: getComputedStyle(element).colorScheme,
    }));
    expect(indicator.opacity).toBe("1");
    expect(indicator.scheme).toBe(theme);
    expect(indicator.filter).toBe("none");
    expect(indicator.background).toContain(theme === "dark" ? "%23FFFFFF" : "%230F172A");
    const layers = await dialog.evaluate((element) => ({
      modal: Number(getComputedStyle(element).zIndex),
      navbar: Number(getComputedStyle(document.querySelector(".topbar")).zIndex),
    }));
    expect(layers.modal).toBeGreaterThan(layers.navbar);

    const body = dialog.locator(".assignment-form-body");
    const footer = dialog.locator(".editor-modal-footer");
    const initialFooterY = (await footer.boundingBox()).y;
    await body.evaluate((element) => { element.scrollTop = element.scrollHeight; });
    await expect.poll(async () => Math.abs((await footer.boundingBox()).y - initialFooterY)).toBeLessThan(2);
    expect(await body.evaluate((element) => element.scrollHeight > element.clientHeight)).toBe(true);
    const bodyBox = await body.boundingBox();
    const footerBox = await footer.boundingBox();
    expect(bodyBox.y + bodyBox.height).toBeLessThanOrEqual(footerBox.y + 1);
    await expect(footer.getByRole("button", { name: "Save draft" })).toBeVisible();
    await expect(footer.getByRole("button", { name: "Cancel" })).toBeVisible();
  });
}

test("Teacher creates an assignment, closes the modal and sees the persisted draft", async ({ page }) => {
  await seedTeacher(page, { questionCount: 2 });
  await page.goto("/assignments");
  await page.getByRole("button", { name: "Create assignment" }).click();
  const dialog = page.getByRole("dialog", { name: "Create assignment draft" });
  await dialog.getByRole("combobox", { name: "Class" }).selectOption("spec018-class");
  await dialog.getByLabel("Assignment title").fill("Spec 018 persisted assignment");
  await dialog.getByLabel("Start date and time").fill(localDateTime(new Date(Date.now() + 60 * 60 * 1000)));
  await dialog.getByLabel("Due date and time").fill(localDateTime(new Date(Date.now() + 4 * 24 * 60 * 60 * 1000)));
  await dialog.getByLabel("Instructions").fill("Complete the selected question and explain your reasoning.");
  await dialog.locator(".assignment-question-row input[type='checkbox']").first().check();
  await dialog.getByRole("button", { name: "Save draft" }).click();
  await expect(dialog).toHaveCount(0);
  await expect(page.getByRole("status")).toContainText("Draft saved.");
  const card = page.locator(".assignment-card").filter({ hasText: "Spec 018 persisted assignment" });
  await expect(card).toBeVisible();
  await expect(card).toContainText("Spec 018 Mathematics");
  await page.reload();
  await expect(page.locator(".assignment-card").filter({ hasText: "Spec 018 persisted assignment" })).toBeVisible();
});

test("Teacher overview shows KPI metrics, classroom summary and grading queue links", async ({ page }) => {
  await seedTeacher(page, { withSubmission: true, questionCount: 1 });
  await page.goto("/dashboard");
  await expect(page.locator(".teacher-overview-kpis .teacher-kpi-card")).toHaveCount(4);
  await expect(page.locator(".teacher-kpi-card").filter({ hasText: "Classrooms" })).toContainText("1");
  await expect(page.locator(".teacher-kpi-card").filter({ hasText: "Total Students" })).toContainText("1");
  await expect(page.locator(".teacher-kpi-card").filter({ hasText: "Active Assignments" })).toContainText("1");
  await expect(page.locator(".teacher-kpi-card").filter({ hasText: "Pending Reviews" })).toContainText("1");
  await expect(page.getByText("Spec 018 Mathematics", { exact: true })).toBeVisible();
  const submission = page.locator(".teacher-submissions-panel").getByRole("link", { name: /spec018.student@example.test/ });
  await expect(submission).toHaveAttribute("href", "/assignments/spec018-published-assignment/submissions");
  for (const label of ["Create assignment", "Manage Question Bank", "Create classroom"]) await expect(page.getByRole("link", { name: new RegExp(label) })).toBeVisible();
});
