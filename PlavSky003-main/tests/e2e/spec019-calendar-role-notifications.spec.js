import { expect, test } from "@playwright/test";

const teacher = { id: "spec019-teacher", name: "Terry Teacher", email: "spec019.teacher@example.test", role: "Teacher" };
const student = { id: "spec019-student", name: "Sasha Student", email: "spec019.student@example.test", role: "Student", studentId: "PPSE260919" };
const parent = { id: "spec019-parent", name: "Parker Parent", email: "spec019.parent@example.test", role: "Parent" };
const admin = { id: "spec019-admin", name: "Avery Admin", email: "spec019.admin@example.test", role: "Admin" };

async function seedRole(page, profile, theme = "dark") {
  await page.addInitScript(({ profile, theme, teacher, student, parent, admin }) => {
    const accounts = [teacher, student, parent, admin].filter((item) => item.email !== profile.email).map((item) => ({
      email: item.email, role: item.role, profile: item, status: "active", registeredAt: "2026-11-01T00:00:00.000Z",
      progress: {}, xp: 245, history: [], quizResults: {}, preferences: { compact: false, reminders: true },
    }));
    localStorage.setItem("plavsky-ui-preferences", JSON.stringify({ schemaVersion: 1, language: "EN", theme }));
    localStorage.setItem("plavsky-demo", JSON.stringify({
      profile, authenticated: true, accounts, progress: {}, xp: 245, history: [], quizResults: {},
      preferences: { compact: false, reminders: true },
      classrooms: [], teacherRegistrationCodes: [], feedback: [], questionBank: [], assignments: [],
      assignmentSubmissions: [], parentStudentConnections: [], parentGoals: [], adminActivity: [],
    }));
  }, { profile, theme, teacher, student, parent, admin });
}

function seedTeacherWithDraft(page) {
  const question = {
    id: "spec019-question", type: "Short Answer", question: "Explain the concept.", choices: [],
    correctAnswer: "A clear explanation", explanation: "Test question.", subject: "Mathematics",
    level: "Grade 8", topic: "Foundations", difficulty: "Easy", tags: [],
    creator: { email: teacher.email, name: teacher.name }, createdAt: "2026-11-01T00:00:00.000Z",
    updatedAt: "2026-11-01T00:00:00.000Z", archived: false,
  };
  const classroom = {
    id: "spec019-class", teacherEmail: teacher.email, name: "Spec 019 Class", subject: "Mathematics",
    gradeLevel: "Grade 8", description: "Regression classroom", status: "active",
    members: [student.email], joinRequests: [], invitations: [],
  };
  const assignment = {
    id: "spec019-draft", teacherEmail: teacher.email, classId: classroom.id, className: classroom.name,
    title: "Notification regression assignment", instructions: "Explain your answer.",
    questions: [{ ...question, questionId: question.id, points: 2 }], totalPoints: 2,
    startDate: "2026-11-01T00:00:00.000Z", dueDate: "2026-12-01T00:00:00.000Z",
    allowLateSubmissions: false, status: "draft", createdAt: "2026-11-01T00:00:00.000Z",
    updatedAt: "2026-11-01T00:00:00.000Z", publishedAt: null, archivedAt: null,
  };
  return page.addInitScript(({ classroom, question, assignment }) => {
    const demo = JSON.parse(localStorage.getItem("plavsky-demo"));
    demo.classrooms = [classroom]; demo.questionBank = [question]; demo.assignments = [assignment];
    localStorage.setItem("plavsky-demo", JSON.stringify(demo));
    localStorage.setItem("plavsky-classrooms", JSON.stringify([classroom]));
  }, { classroom, question, assignment });
}

test("calendar indicator uses exact black in Parent goal modal and exact white in Teacher assignment modal", async ({ page }) => {
  await seedRole(page, parent, "light");
  await page.addInitScript(({ student, parentEmail }) => {
    const demo = JSON.parse(localStorage.getItem("plavsky-demo"));
    demo.parentStudentConnections = [{ id: `${parentEmail}:${student.email}`, parentEmail, studentEmail: student.email, studentId: student.studentId, studentFirstName: "Sasha", status: "approved", requestedAt: "2026-11-01T00:00:00.000Z", statusHistory: [] }];
    localStorage.setItem("plavsky-demo", JSON.stringify(demo));
  }, { student, parentEmail: parent.email });
  await page.goto("/parent/goals");
  await page.getByRole("button", { name: "Create learning goal" }).click();
  const parentDate = page.locator('.editor-modal-backdrop input[type="date"]');
  await expect(parentDate).toBeVisible();
  const lightIcon = await parentDate.evaluate((element) => getComputedStyle(element).backgroundImage);
  expect(lightIcon).toContain("%230F172A");
  expect(await parentDate.evaluate((element) => getComputedStyle(element, "::-webkit-calendar-picker-indicator").filter)).toBe("none");

  await seedRole(page, teacher, "dark");
  await seedTeacherWithDraft(page);
  await page.goto("/assignments");
  await page.getByRole("button", { name: "Create assignment" }).click();
  const teacherDate = page.locator('[role="dialog"] input[type="datetime-local"]').first();
  await expect(teacherDate).toBeVisible();
  const darkIcon = await teacherDate.evaluate((element) => getComputedStyle(element).backgroundImage);
  expect(darkIcon).toContain("%23FFFFFF");
  expect(await teacherDate.evaluate((element) => getComputedStyle(element, "::-webkit-calendar-picker-indicator").filter)).toBe("none");
});

test("XP is exclusive to Student workspace dashboard and profile", async ({ page }) => {
  for (const roleProfile of [teacher, parent, admin]) {
    await seedRole(page, roleProfile);
    await page.goto("/dashboard");
    await expect(page.locator(".app-shell")).not.toContainText(/\b(?:total\s+)?XP\b|XP earned|\bstreak\b/i);
    await page.goto("/profile");
    await expect(page.locator(".app-shell")).not.toContainText(/\b(?:total\s+)?XP\b|XP earned|\bstreak\b/i);
  }
  await seedRole(page, student);
  await page.goto("/dashboard");
  await expect(page.locator(".stat-strip")).toContainText("TOTAL XP");
  await page.goto("/profile");
  await expect(page.locator(".profile-xp-summary")).toContainText("XP earned");
});

test("notification bell shows unread count, marks all read, and Teacher publishing notifies enrolled Student", async ({ page }) => {
  await seedRole(page, teacher);
  await seedTeacherWithDraft(page);
  await page.addInitScript(({ student }) => {
    localStorage.setItem("plavsky-notifications", JSON.stringify([
      { id: "seed-unread-1", userId: "spec019.teacher@example.test", role: "Teacher", type: "submitted", title: { en: "Assignment submitted", vi: "Đã nộp bài" }, body: { en: "A student submitted work.", vi: "Học sinh đã nộp bài." }, route: "/assignments", createdAt: new Date().toISOString(), readAt: null },
      { id: "seed-unread-2", userId: "spec019.teacher@example.test", role: "Teacher", type: "classroom", title: { en: "Classroom activity", vi: "Hoạt động lớp học" }, body: { en: "A student joined.", vi: "Học sinh đã tham gia." }, route: "/classrooms", createdAt: new Date().toISOString(), readAt: null },
    ]));
  }, { student });
  await page.goto("/assignments");
  const bell = page.getByRole("button", { name: /Notifications, 2 unread/ });
  await expect(bell).toBeVisible();
  await bell.click();
  const popover = page.getByRole("dialog", { name: "Notifications" });
  await expect(popover.getByText("Assignment submitted")).toBeVisible();
  await popover.getByRole("button", { name: "Mark all as read" }).click();
  await expect(page.getByRole("button", { name: "Notifications" })).toBeVisible();
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem("plavsky-notifications")).filter((item) => item.userId === "spec019.teacher@example.test" && !item.readAt).length)).toBe(0);
  await page.getByRole("dialog", { name: "Notifications" }).getByRole("button", { name: /Classroom activity/ }).click();
  await expect(page).toHaveURL(/\/classrooms$/);

  await page.goto("/assignments");
  page.once("dialog", (dialog) => dialog.accept());
  await page.getByRole("button", { name: "Publish" }).click();
  await expect.poll(async () => page.evaluate(() => JSON.parse(localStorage.getItem("plavsky-notifications") || "[]").some((item) => item.userId === "spec019.student@example.test" && item.type === "assignment"))).toBe(true);
});
