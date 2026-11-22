import { expect, test } from "@playwright/test";

const student = {
  id: "student-flows-e2e",
  name: "Sam Student",
  email: "student-flows@example.test",
  role: "Student",
  studentId: "PPSE260321",
};

async function seedStudentAssignmentAndNotifications(page: import("@playwright/test").Page) {
  const classroom = {
    id: "student-flows-class",
    teacherEmail: "teacher-flows@example.test",
    name: "Web Development Foundations",
    subject: "Programming",
    gradeLevel: "Beginner",
    description: "Student E2E classroom",
    status: "active",
    members: [student.email],
    joinRequests: [],
    invitations: [],
  };
  const question = {
    id: "student-flows-question",
    type: "Short Answer",
    question: "What does the HTML main element represent?",
    choices: [],
    correctAnswer: "The primary content of the page",
    explanation: "The main element contains the primary content of a document.",
    subject: "Programming",
    level: "Beginner",
    topic: "HTML semantics",
    difficulty: "Easy",
    tags: ["html", "semantics"],
    creator: { email: classroom.teacherEmail, name: "Taylor Teacher" },
    createdAt: "2026-11-01T00:00:00.000Z",
    updatedAt: "2026-11-01T00:00:00.000Z",
    archived: false,
  };
  const assignment = {
    id: "student-flows-assignment",
    teacherEmail: classroom.teacherEmail,
    classId: classroom.id,
    className: classroom.name,
    title: "HTML semantics checkpoint",
    instructions: "Answer the question below.",
    questions: [{ ...question, questionId: question.id, points: 2 }],
    totalPoints: 2,
    startDate: "2026-11-01T00:00:00.000Z",
    dueDate: "2026-12-01T00:00:00.000Z",
    allowLateSubmissions: false,
    status: "published",
    createdAt: "2026-11-01T00:00:00.000Z",
    updatedAt: "2026-11-01T00:00:00.000Z",
    publishedAt: "2026-11-01T00:00:00.000Z",
    archivedAt: null,
  };

  await page.addInitScript(({ classroomData, questionData, assignmentData, email }) => {
    const demo = JSON.parse(localStorage.getItem("plavsky-demo") || "{}");
    const currentEmail = demo.profile?.email || email;
    classroomData.members = [currentEmail];
    demo.classrooms = [classroomData];
    demo.questionBank = [questionData];
    demo.assignments = [assignmentData];
    demo.assignmentSubmissions = [];
    localStorage.setItem("plavsky-demo", JSON.stringify(demo));
    localStorage.setItem("plavsky-classrooms", JSON.stringify([classroomData]));
    localStorage.setItem("plavsky-notifications", JSON.stringify([
      {
        id: "student-flows-notification",
        userId: currentEmail,
        role: "Student",
        type: "assignment",
        title: { en: "New assignment", vi: "Bài tập mới" },
        body: { en: "HTML semantics checkpoint is ready.", vi: "Bài tập HTML semantics checkpoint đã sẵn sàng." },
        route: "/assignments",
        createdAt: new Date().toISOString(),
        readAt: null,
      },
    ]));
  }, {
    classroomData: classroom,
    questionData: question,
    assignmentData: assignment,
    email: student.email,
  });
}

test("@student can browse programming courses and open a rendered lesson with code", async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== "student", "Student curriculum coverage uses the student storageState project");

  await page.goto("/learning-paths");
  await expect(page.locator("main h1").first()).toBeVisible();
  await expect(page.getByText("HTML & CSS Fundamentals", { exact: true })).toBeVisible();
  await expect(page.getByText("JavaScript Fundamentals", { exact: true })).toBeVisible();
  await expect(page.getByText("Programming Logic & Problem Solving", { exact: true })).toBeVisible();
  await expect(page.getByText("Python Fundamentals", { exact: true })).toBeVisible();
  await expect(page.getByText("Java Fundamentals", { exact: true })).toBeVisible();

  const htmlCourse = page.locator(".curriculum-accordion").filter({ hasText: "HTML & CSS Fundamentals" }).first();
  await htmlCourse.locator("summary").click();
  await htmlCourse.getByRole("link", { name: /The structure of a webpage/ }).click();
  await expect(page).toHaveURL(/\/learning-paths\/html-css\/lessons\/html-foundations$/);
  await expect(page.getByRole("heading", { name: "Which element represents the main content of a page?" })).toBeVisible();
  await expect(page.locator(".lesson-workspace__option").first()).toBeVisible();
  await expect(page.locator(".lesson-page pre, .lesson-page code").filter({ hasText: "<main>" }).first()).toBeVisible();

  await page.locator(".lesson-workspace__option").first().click();
  await expect(page.locator(".lesson-workspace__option").first()).toHaveAttribute("aria-pressed", "true");
  await page.getByRole("button", { name: "SUBMIT [Enter]" }).click();
  await expect(page.locator(".lesson-feedback")).toBeVisible();
});

test("@student can start, save, and submit a published class assignment", async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== "student", "Student assignment coverage uses the student storageState project");
  await seedStudentAssignmentAndNotifications(page);

  await page.goto("/assignments");
  const assignmentCard = page.locator(".assignment-card").filter({ hasText: "HTML semantics checkpoint" });
  await expect(assignmentCard).toBeVisible();
  await assignmentCard.getByRole("link", { name: "Open assignment" }).click();
  await expect(page.getByRole("heading", { name: "HTML semantics checkpoint" })).toBeVisible();
  await page.getByRole("button", { name: "Start assignment" }).click();
  await expect(page.getByRole("status")).toContainText("Assignment started");
  await page.getByLabel("Your answer").fill("The primary content of the page");
  await page.getByRole("button", { name: "Save progress" }).click();
  await expect(page.getByRole("status")).toContainText("Progress saved.");

  page.once("dialog", (dialog) => dialog.accept());
  await page.getByRole("button", { name: "Submit assignment" }).click();
  await expect(page.getByRole("heading", { name: "Submission received" })).toBeVisible();
});

test("@student can open an assignment notification and mark it as read", async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== "student", "Student notification coverage uses the student storageState project");
  await seedStudentAssignmentAndNotifications(page);

  await page.goto("/dashboard");
  const bell = page.getByRole("button", { name: /Notifications, 1 unread/ });
  await expect(bell).toBeVisible();
  await bell.click();
  const notifications = page.getByRole("dialog", { name: "Notifications" });
  const notification = notifications.getByRole("button", { name: /New assignment/ });
  await expect(notification).toBeVisible();
  await notification.click();

  await expect(page).toHaveURL(/\/assignments$/);
  await expect(page.getByRole("heading", { name: "Assignments" })).toBeVisible();
  await expect.poll(() => page.evaluate(() => {
    const items = JSON.parse(localStorage.getItem("plavsky-notifications") || "[]");
    return items.find((item) => item.id === "student-flows-notification")?.readAt;
  })).not.toBeNull();
});
