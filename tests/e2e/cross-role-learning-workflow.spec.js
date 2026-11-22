import { expect, test } from "@playwright/test";

const teacher = { id: "teacher-loop", name: "Taylor Teacher", email: "teacher-loop@example.test", role: "Teacher" };
const student = { id: "student-loop", name: "Sam Student", email: "student-loop@example.test", role: "Student", studentId: "PPSE260321" };
const parent = { id: "parent-loop", name: "Pat Parent", email: "parent-loop@example.test", role: "Parent" };

function account(profile) {
  return {
    email: profile.email,
    role: profile.role,
    profile,
    status: "active",
    registeredAt: "2026-11-01T00:00:00.000Z",
    progress: {},
    xp: 0,
    history: [],
    quizResults: {},
    preferences: { compact: false, reminders: true },
  };
}

async function seedTeacherWorkspace(page) {
  await page.addInitScript(({ teacherProfile, studentProfile, parentProfile }) => {
    if (localStorage.getItem("plavsky-demo")) return;
    localStorage.setItem("plavsky-demo", JSON.stringify({
      profile: teacherProfile,
      authenticated: true,
      accounts: [account(studentProfile), account(parentProfile)],
      progress: {}, xp: 0, history: [], quizResults: {},
      preferences: { compact: false, reminders: true },
      classrooms: [{
        id: "coding-class-loop",
        teacherEmail: teacherProfile.email,
        name: "Web Development Foundations",
        subject: "Programming",
        gradeLevel: "6",
        description: "End-to-end learning workflow test class",
        status: "active",
        createdAt: "2026-11-01T00:00:00.000Z",
        members: [studentProfile.email],
        joinRequests: [],
        invitations: [],
      }],
      parentStudentConnections: [{
        id: `${parentProfile.email}:${studentProfile.email}`,
        parentEmail: parentProfile.email,
        studentEmail: studentProfile.email,
        studentId: studentProfile.studentId,
        studentFirstName: "Sam",
        status: "approved",
        requestedAt: "2026-11-01T00:00:00.000Z",
        statusHistory: [],
      }],
      teacherRegistrationCodes: [],
      questionBank: [{
        id: "short-answer-loop-question",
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
        creator: { email: teacherProfile.email, name: teacherProfile.name },
        createdAt: "2026-11-01T00:00:00.000Z",
        updatedAt: "2026-11-01T00:00:00.000Z",
        archived: false,
        archivedAt: null,
      }],
      assignments: [],
      assignmentSubmissions: [],
      feedback: [],
      parentGoals: [],
      adminActivity: [],
    }));

    function account(profile) {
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
  }, { teacherProfile: teacher, studentProfile: student, parentProfile: parent });
}

async function switchAccount(page, profile) {
  await page.addInitScript((nextProfile) => {
    const workspace = JSON.parse(localStorage.getItem("plavsky-demo") || "{}");
    const saved = (workspace.accounts || []).find((item) => item.email === nextProfile.email);
    workspace.profile = saved?.profile || nextProfile;
    workspace.progress = saved?.progress || {};
    workspace.xp = saved?.xp || 0;
    workspace.history = saved?.history || [];
    workspace.quizResults = saved?.quizResults || {};
    workspace.authenticated = true;
    localStorage.setItem("plavsky-demo", JSON.stringify(workspace));
  }, profile);
  await page.reload();
}

test("Teacher assignment flows through Student submission, Teacher grading, Student Progress and Parent dashboard", async ({ page }) => {
  await seedTeacherWorkspace(page);
  await page.goto("/assignments");
  await page.getByRole("button", { name: "Create assignment" }).click();
  await page.getByRole("combobox", { name: "Class" }).selectOption("coding-class-loop");
  await page.getByLabel("Assignment title").fill("HTML checkpoint");
  await page.getByLabel("Instructions").fill("Answer the addition question.");
  await page.locator(".assignment-question-row input[type='checkbox']").check();
  await page.getByRole("button", { name: "Save draft" }).click();
  await expect(page.getByText("Draft saved.")).toBeVisible();
  await expect(page.getByRole("dialog", { name: "Create assignment draft" })).toHaveCount(0);
  page.on("dialog", (dialog) => dialog.accept());
  const assignmentCard = page.locator(".assignment-card").filter({ hasText: "HTML checkpoint" });
  await assignmentCard.getByRole("button", { name: "Publish" }).click();
  await expect(assignmentCard.locator(".feedback-status")).toContainText("published");
  await expect.poll(async () => page.evaluate(() => JSON.parse(localStorage.getItem("plavsky-notifications") || "[]").some((item) => item.userId === "student-loop@example.test" && item.type === "assignment"))).toBe(true);

  const assignmentId = await page.evaluate(() => {
    const state = JSON.parse(localStorage.getItem("plavsky-demo") || "{}");
    return state.assignments.find((item) => item.title === "HTML checkpoint")?.id;
  });
  expect(assignmentId).toBeTruthy();

  await switchAccount(page, student);
  await page.goto("/assignments");
  const studentAssignment = page.locator(".assignment-card").filter({ hasText: "HTML checkpoint" });
  await studentAssignment.getByRole("link", { name: "Open assignment" }).click();
  await page.getByRole("button", { name: "Start assignment" }).click();
  await page.getByLabel("Your answer").fill("4");
  await page.getByRole("button", { name: "Submit assignment" }).click();
  await expect(page.getByRole("heading", { name: "Submission received" })).toBeVisible();
  await expect.poll(async () => page.evaluate(() => {
    const notifications = JSON.parse(localStorage.getItem("plavsky-notifications") || "[]");
    return notifications.some((item) => item.userId === "teacher-loop@example.test" && item.type === "submitted") &&
      notifications.some((item) => item.userId === "parent-loop@example.test" && item.type === "completed");
  })).toBe(true);

  await switchAccount(page, teacher);
  await page.goto("/assignments");
  const teacherCard = page.locator(".assignment-card").filter({ hasText: "HTML checkpoint" });
  await teacherCard.getByRole("button", { name: "Edit" }).click();
  const assignmentDialog = page.getByRole("dialog", { name: "Edit assignment" });
  await expect(assignmentDialog).toBeVisible();
  await expect(page.locator(".editor-modal-backdrop")).toHaveCSS("position", "fixed");
  await expect(assignmentDialog.locator(".assignment-question-picker input[type='checkbox']").first()).toBeDisabled();
  await expect(assignmentDialog.locator(".assignment-lock-note")).toContainText("Question selection and point values are locked");
  await assignmentDialog.getByLabel("Assignment title").fill("HTML checkpoint revised");
  await assignmentDialog.getByLabel("Instructions").fill("Updated instructions after submission.");
  await assignmentDialog.getByLabel("Allow submissions after the due date").check();
  await assignmentDialog.getByRole("button", { name: "Save changes" }).click();
  await expect(page.getByText("Assignment changes saved.")).toBeVisible();
  await expect(page.locator(".assignment-card").filter({ hasText: "HTML checkpoint revised" })).toContainText("Updated instructions after submission.");

  await page.goto(`/assignments/${assignmentId}/submissions`);
  await expect(page.getByRole("heading", { name: "Review submissions" })).toBeVisible();
  await page.getByLabel(/Mark \(0–1\)/).fill("1");
  await page.getByLabel("Overall feedback").fill("Correct. Well done.");
  await page.getByRole("button", { name: "Save grading" }).click();
  await expect.poll(async () => page.evaluate(() => JSON.parse(localStorage.getItem("plavsky-notifications") || "[]").some((item) => item.userId === "student-loop@example.test" && item.type === "graded"))).toBe(true);
  await expect(page).toHaveURL(/\/assignments$/);
  await expect(page.getByRole("status").filter({ hasText: "Grading saved." })).toBeVisible();
  await expect(page.locator(".assignment-card").filter({ hasText: "HTML checkpoint revised" })).toBeVisible();

  await switchAccount(page, student);
  await page.goto("/progress");
  await expect(page.getByText("HTML checkpoint revised", { exact: true })).toBeVisible();
  await expect(page.getByText("1/1", { exact: true })).toBeVisible();

  await switchAccount(page, parent);
  await page.goto("/parent/assignments");
  await expect(page.getByRole("heading", { name: "Assignments", exact: true })).toBeVisible();
  await expect(page.getByText("HTML checkpoint revised", { exact: true })).toBeVisible();
  await expect(page.getByText("Score: 1/1", { exact: true })).toBeVisible();
  await expect(page.getByText(/Teacher feedback: Correct\. Well done\./)).toBeVisible();
});

test("Teacher Question Bank Edit opens in a floating dialog", async ({ page }) => {
  await seedTeacherWorkspace(page);
  await page.goto("/question-bank");
  const question = page.locator(".question-bank-record").filter({ hasText: "What does the HTML main element represent?" });
  await question.getByRole("button", { name: "Edit" }).click();
  await expect(page.getByRole("dialog", { name: "Edit question" })).toBeVisible();
  await expect(page.locator(".editor-modal-backdrop")).toHaveCSS("position", "fixed");
});
