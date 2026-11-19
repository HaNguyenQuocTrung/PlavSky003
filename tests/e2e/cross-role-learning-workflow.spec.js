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
        id: "math-class-loop",
        teacherEmail: teacherProfile.email,
        name: "Grade 6 Mathematics",
        subject: "Mathematics",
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
        question: "What is 2 + 2?",
        choices: [],
        correctAnswer: "4",
        explanation: "Adding two and two gives four.",
        subject: "Mathematics",
        level: "Grade 6",
        topic: "Addition",
        difficulty: "Easy",
        tags: ["addition"],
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
  await page.getByRole("combobox", { name: "Class" }).selectOption("math-class-loop");
  await page.getByLabel("Assignment title").fill("Addition checkpoint");
  await page.getByLabel("Instructions").fill("Answer the addition question.");
  await page.locator(".assignment-question-row input[type='checkbox']").check();
  await page.getByRole("button", { name: "Save draft" }).click();
  await expect(page.getByText("Draft saved.")).toBeVisible();
  await page.getByRole("button", { name: "Cancel" }).click();
  page.on("dialog", (dialog) => dialog.accept());
  const assignmentCard = page.locator(".assignment-card").filter({ hasText: "Addition checkpoint" });
  await assignmentCard.getByRole("button", { name: "Publish" }).click();
  await expect(assignmentCard.locator(".feedback-status")).toContainText("published");

  const assignmentId = await page.evaluate(() => {
    const state = JSON.parse(localStorage.getItem("plavsky-demo") || "{}");
    return state.assignments.find((item) => item.title === "Addition checkpoint")?.id;
  });
  expect(assignmentId).toBeTruthy();

  await switchAccount(page, student);
  await page.goto("/assignments");
  const studentAssignment = page.locator(".assignment-card").filter({ hasText: "Addition checkpoint" });
  await studentAssignment.getByRole("link", { name: "Open assignment" }).click();
  await page.getByRole("button", { name: "Start assignment" }).click();
  await page.getByLabel("Your answer").fill("4");
  await page.getByRole("button", { name: "Submit assignment" }).click();
  await expect(page.getByRole("heading", { name: "Submission received" })).toBeVisible();

  await switchAccount(page, teacher);
  await page.goto(`/assignments/${assignmentId}/submissions`);
  await expect(page.getByRole("heading", { name: "Review submissions" })).toBeVisible();
  await page.getByLabel(/Mark \(0–1\)/).fill("1");
  await page.getByLabel("Overall feedback").fill("Correct. Well done.");
  await page.getByRole("button", { name: "Save grading" }).click();
  await expect(page.getByText("Grading saved.")).toBeVisible();
  await expect(page.locator(".assignment-review-card").getByText("1/1", { exact: true })).toBeVisible();

  await switchAccount(page, student);
  await page.goto("/progress");
  await expect(page.getByText("Addition checkpoint", { exact: true })).toBeVisible();
  await expect(page.getByText("1/1", { exact: true })).toBeVisible();

  await switchAccount(page, parent);
  await page.goto("/dashboard");
  await expect(page.getByRole("heading", { name: "Connected Students" })).toBeVisible();
  await expect(page.getByText("Addition checkpoint", { exact: true })).toBeVisible();
  await expect(page.getByText("Score 1/1", { exact: true })).toBeVisible();
  await expect(page.getByText(/Teacher feedback: Correct\. Well done\./)).toBeVisible();
});
