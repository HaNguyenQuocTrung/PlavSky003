import { expect, test, type Page } from "@playwright/test";

const parentEmail = "demo.parent@gmail.com";
const studentEmail = "parent-flows-student@example.test";
const student = {
  id: "parent-flows-student",
  name: "Jordan Student",
  email: studentEmail,
  role: "Student",
  studentId: "PPSE260412",
};
const classroom = {
  id: "parent-flows-class",
  teacherEmail: "demo.teacher@gmail.com",
  name: "Parent E2E Programming",
  subject: "Programming",
  gradeLevel: "Beginner",
  description: "Parent workspace E2E classroom",
  status: "active",
  members: [studentEmail],
  joinRequests: [],
  invitations: [],
};
const assignment = {
  id: "parent-flows-assignment",
  teacherEmail: classroom.teacherEmail,
  classId: classroom.id,
  className: classroom.name,
  title: "Programming fundamentals report",
  instructions: "Review the programming fundamentals checkpoint.",
  questions: [],
  totalPoints: 10,
  startDate: "2026-11-01T00:00:00.000Z",
  dueDate: "2026-12-01T00:00:00.000Z",
  allowLateSubmissions: false,
  status: "published",
  createdAt: "2026-11-01T00:00:00.000Z",
  updatedAt: "2026-11-20T08:00:00.000Z",
  publishedAt: "2026-11-01T00:00:00.000Z",
  archivedAt: null,
};

async function seedParentWorkspace(page: Page) {
  await page.addInitScript(({ studentProfile, classData, assignmentData, email }) => {
    const state = JSON.parse(localStorage.getItem("plavsky-demo") || "{}");
    const studentAccount = {
      email: studentProfile.email,
      role: "Student",
      profile: studentProfile,
      status: "active",
      progress: { "html-css": ["html-foundations"] },
      xp: 120,
      history: [{
        id: "parent-flows-activity",
        label: "Completed HTML foundations",
        detail: "HTML & CSS Fundamentals",
        date: "2026-11-20T09:00:00.000Z",
      }],
      quizResults: {
        "html-css": { score: 8, total: 10, date: "2026-11-20T09:30:00.000Z" },
      },
      preferences: { compact: false, reminders: true },
    };
    state.accounts = [
      ...(state.accounts || []).filter((account) => account.email !== studentProfile.email),
      studentAccount,
    ];
    state.parentStudentConnections = [{
      id: `${email}:${studentProfile.email}`,
      parentEmail: email,
      studentEmail: studentProfile.email,
      studentId: studentProfile.studentId,
      studentFirstName: "Jordan",
      status: "approved",
      requestedAt: "2026-11-19T09:00:00.000Z",
      statusHistory: [],
    }];
    state.classrooms = [classData];
    state.assignments = [assignmentData];
    state.assignmentSubmissions = [{
      id: `${assignmentData.id}:${studentProfile.email}`,
      assignmentId: assignmentData.id,
      studentEmail: studentProfile.email,
      studentName: studentProfile.name,
      status: "graded",
      answers: {},
      questionSnapshots: [],
      autoScore: 8,
      score: 8,
      totalPoints: 10,
      feedback: "Strong progress. Keep practising JavaScript fundamentals.",
      manualGrades: {},
      startedAt: "2026-11-19T10:00:00.000Z",
      updatedAt: "2026-11-20T10:00:00.000Z",
      submittedAt: "2026-11-20T09:00:00.000Z",
      gradedAt: "2026-11-20T10:00:00.000Z",
    }];
    state.profile = { ...state.profile, email };
    localStorage.setItem("plavsky-demo", JSON.stringify(state));
    localStorage.setItem("plavsky-ui-preferences", JSON.stringify({
      schemaVersion: 1,
      theme: "dark",
      language: "EN",
    }));
    localStorage.setItem("plavsky-notifications", JSON.stringify([{
      id: "parent-flows-feedback-notification",
      userId: email,
      role: "Parent",
      type: "feedback",
      title: { en: "New feedback", vi: "Phản hồi mới" },
      body: {
        en: "Jordan Student received teacher feedback on Programming fundamentals report.",
        vi: "Jordan Student đã nhận nhận xét của giáo viên cho báo cáo nền tảng lập trình.",
      },
      route: "/parent/progress",
      targetId: assignmentData.id,
      createdAt: "2026-11-20T11:00:00.000Z",
      readAt: null,
    }]));
  }, {
    studentProfile: student,
    classData: classroom,
    assignmentData: assignment,
    email: parentEmail,
  });
}

async function switchLanguage(page: Page, language: "VI" | "EN") {
  await page.locator(".settings-top-trigger").click();
  const dialog = page.getByRole("dialog");
  await expect(dialog).toBeVisible();
  await dialog.getByRole("button", { name: language === "VI" ? /Tiếng Việt/ : "English" }).click();
  await expect.poll(() => page.evaluate(() =>
    JSON.parse(localStorage.getItem("plavsky-ui-preferences") || "{}").language,
  )).toBe(language);
  await dialog.locator(".settings-footer .settings-secondary").click();
}

test("@parent linked student progress overview shows approved student activity", async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== "parent", "Parent workspace coverage uses the parent storageState project");
  await seedParentWorkspace(page);
  await page.goto("/dashboard");

  await expect(page.getByRole("heading", { name: "Learning at a glance" })).toBeVisible();
  await expect(page.getByLabel("Active student")).toHaveValue(studentEmail);
  await expect(page.locator(".parent-overview-activity")).toContainText("Jordan Student");
  await expect(page.locator(".parent-overview-activity")).toContainText("Completed HTML foundations");
  await expect(page.locator(".parent-overview-activity")).toContainText("Programming fundamentals report");

  await page.goto("/parent/progress");
  await expect(page.getByRole("heading", { name: "Subject & topic mastery" })).toBeVisible();
  await expect(page.locator(".parent-mastery-card").first()).toBeVisible();
  await expect(page.getByText("Teacher grading remarks")).toBeVisible();
  await expect(page.getByText("Strong progress. Keep practising JavaScript fundamentals.")).toBeVisible();
});

test("@parent notification and teacher report feedback are visible", async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== "parent", "Parent notification coverage uses the parent storageState project");
  await seedParentWorkspace(page);
  await page.goto("/parent/progress");

  await expect(page.getByText("Strong progress. Keep practising JavaScript fundamentals.")).toBeVisible();
  await page.locator(".notification-bell-trigger").click();
  const notifications = page.getByRole("dialog", { name: "Notifications" });
  await expect(notifications).toBeVisible();
  await expect(notifications.getByText("New feedback")).toBeVisible();
  await expect(notifications.getByText(/Jordan Student received teacher feedback/)).toBeVisible();
  await expect(notifications.getByRole("button", { name: "Mark all as read" })).toBeVisible();
});

test("@parent Parent workspace progress and notifications support VI and EN", async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== "parent", "Parent localization coverage uses the parent storageState project");
  await seedParentWorkspace(page);
  await page.goto("/parent/progress");

  await switchLanguage(page, "VI");
  await expect(page.getByRole("heading", { name: "Tổng quan tiến độ" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Mức độ thành thạo môn học & chủ đề" })).toBeVisible();
  await expect(page.getByText("Nhận xét chấm điểm của giáo viên")).toBeVisible();

  await page.locator(".notification-bell-trigger").click();
  const vietnameseNotifications = page.getByRole("dialog", { name: "Thông báo" });
  await expect(vietnameseNotifications.getByText("Phản hồi mới")).toBeVisible();
  await expect(vietnameseNotifications.getByText(/đã nhận nhận xét của giáo viên/)).toBeVisible();
  await page.keyboard.press("Escape");

  await switchLanguage(page, "EN");
  await expect(page.getByRole("heading", { name: "Learning overview" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Subject & topic mastery" })).toBeVisible();
  await expect(page.getByText("Teacher grading remarks")).toBeVisible();
});
