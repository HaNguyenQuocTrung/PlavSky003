import { expect, test } from "@playwright/test";

let browserErrors = [];

test.beforeEach(async ({ page }) => {
  browserErrors = [];
  page.on("console", (message) => {
    if (message.type() === "error") browserErrors.push(message.text());
  });
  page.on("pageerror", (error) => browserErrors.push(error.message));
});

test.afterEach(() => {
  expect(browserErrors).toEqual([]);
});

const student = {
  id: "spec007-student",
  name: "Sam Student",
  email: "spec007.student@example.test",
  role: "Student",
  studentId: "PPSE260321",
};
const parent = {
  id: "spec007-parent",
  name: "Pat Parent",
  email: "spec007.parent@example.test",
  role: "Parent",
};
const teacher = {
  id: "spec007-teacher",
  name: "Taylor Teacher",
  email: "spec007.teacher@example.test",
  role: "Teacher",
};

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

async function seedWorkspace(page, profile, extra = {}) {
  await page.addInitScript(({ currentProfile, state }) => {
    localStorage.setItem("plavsky-demo", JSON.stringify({
      profile: currentProfile,
      authenticated: true,
      accounts: state.accounts || [],
      progress: {}, xp: 0, history: [], quizResults: {},
      preferences: { compact: false, reminders: true },
      parentStudentConnections: [], classrooms: [], teacherRegistrationCodes: [],
      questionBank: [], assignments: [], assignmentSubmissions: [],
      parentGoals: [], adminActivity: [],
      ...state,
    }));
  }, { currentProfile: profile, state: extra });
}

function localDateTime(date) {
  const offset = date.getTimezoneOffset() * 60000;
  return new Date(date.getTime() - offset).toISOString().slice(0, 16);
}

function localDate(date) {
  return localDateTime(date).slice(0, 10);
}

test("Lesson and Practice answer interactions preserve the page scroll position", async ({ page }) => {
  await seedWorkspace(page, student);
  await page.setViewportSize({ width: 1365, height: 900 });
  await page.goto("/learning-paths/html-css/lessons/html-foundations");

  const lessonScroll = await page.evaluate(() => {
    window.scrollTo(0, 0);
    return window.scrollY;
  });
  await page.locator(".lesson-workspace__option").first().click();
  await expect(page.locator(".lesson-workspace__option").first()).toHaveAttribute("aria-pressed", "true");
  await page.getByRole("button", { name: "SUBMIT [Enter]" }).click();
  await expect(page.locator(".lesson-feedback")).toBeVisible();
  expect(await page.evaluate(() => window.scrollY)).toBe(lessonScroll);

  await page.goto("/practice");
  const practiceScroll = await page.evaluate(() => {
    window.scrollTo(0, 0);
    return window.scrollY;
  });
  await page.locator(".lesson-workspace__option").first().click();
  await page.getByRole("button", { name: "SUBMIT [Enter]" }).click();
  await expect(page.locator(".lesson-feedback")).toBeVisible();
  expect(await page.evaluate(() => window.scrollY)).toBe(practiceScroll);
});

test("Teacher assignment checkboxes stay square and past due dates are rejected", async ({ page }) => {
  const classroom = {
    id: "spec007-class",
    teacherEmail: teacher.email,
    name: "Grade 6 Mathematics",
    subject: "Mathematics",
    gradeLevel: "6",
    description: "Spec 007 test class",
    status: "active",
    createdAt: "2026-11-01T00:00:00.000Z",
    members: [student.email],
    joinRequests: [],
    invitations: [],
  };
  const question = {
    id: "spec007-question",
    type: "Multiple Choice",
    question: "What is 2 + 2?",
    choices: ["3", "4"],
    correctAnswer: "4",
    explanation: "Two plus two equals four.",
    subject: "Mathematics", level: "Grade 6", topic: "Addition", difficulty: "Easy",
    tags: ["addition"], creator: { email: teacher.email, name: teacher.name },
    createdAt: "2026-11-01T00:00:00.000Z", updatedAt: "2026-11-01T00:00:00.000Z",
    archived: false, archivedAt: null,
  };
  await seedWorkspace(page, teacher, {
    accounts: [account(student)],
    classrooms: [classroom],
    questionBank: [question],
  });
  await page.goto("/assignments");
  await page.getByRole("button", { name: "Create assignment" }).click();
  await page.getByRole("combobox", { name: "Class" }).selectOption(classroom.id);
  await page.getByLabel("Assignment title").fill("Spec 007 deadline check");
  await page.getByLabel("Instructions").fill("Complete the question.");

  const checkboxes = page.locator(".assignment-editor input[type='checkbox']");
  await expect(checkboxes).toHaveCount(2);
  for (const checkbox of await checkboxes.all()) {
    const bounds = await checkbox.boundingBox();
    expect(bounds.width).toBeGreaterThanOrEqual(17);
    expect(bounds.width).toBeLessThan(30);
    expect(bounds.height).toBeGreaterThanOrEqual(17);
    expect(bounds.height).toBeLessThan(30);
  }
  await page.locator(".assignment-question-row input[type='checkbox']").check();

  const dueDate = page.getByLabel("Due date and time");
  await expect(dueDate).toHaveAttribute("min", /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/);
  await dueDate.fill(localDateTime(new Date(Date.now() - 60 * 60 * 1000)));
  await page.getByRole("button", { name: "Save draft" }).click();
  await expect(page.getByRole("alert")).toContainText("cannot be in the past");
});

test("Parent learning goals reject past deadlines", async ({ page }) => {
  await seedWorkspace(page, parent, {
    accounts: [account(student)],
    parentStudentConnections: [{
      id: `${parent.email}:${student.email}`,
      parentEmail: parent.email,
      studentEmail: student.email,
      studentId: student.studentId,
      studentFirstName: "Sam",
      status: "approved",
      requestedAt: "2026-11-01T00:00:00.000Z",
      statusHistory: [],
    }],
  });
  await page.goto("/dashboard");
  await page.getByRole("button", { name: "Add goal" }).click();
  await page.getByLabel("Title").fill("Practice fractions");
  await page.getByLabel("Target").fill("Complete three lessons");
  const deadline = page.getByLabel("Deadline");
  await expect(deadline).toHaveAttribute("min", localDate(new Date()));
  await deadline.fill(localDate(new Date(Date.now() - 24 * 60 * 60 * 1000)));
  await page.getByRole("button", { name: "Save goal" }).click();
  await expect(page.getByRole("alert")).toContainText("deadline cannot be in the past");
  await expect(page.getByLabel("Title")).toHaveValue("Practice fractions");
});

test("Parent sidebar hash links smoothly scroll and remain active on repeat clicks", async ({ page }) => {
  await seedWorkspace(page, parent, {
    accounts: [account(student)],
    parentStudentConnections: [{
      id: `${parent.email}:${student.email}`,
      parentEmail: parent.email,
      studentEmail: student.email,
      studentId: student.studentId,
      studentFirstName: "Sam",
      status: "approved",
      requestedAt: "2026-11-01T00:00:00.000Z",
      statusHistory: [],
    }],
  });
  await page.addInitScript(() => {
    window.__smoothScrollCalls = [];
    const original = Element.prototype.scrollIntoView;
    Element.prototype.scrollIntoView = function (options) {
      window.__smoothScrollCalls.push({ id: this.id, options });
      return original.call(this, options);
    };
  });
  await page.goto("/dashboard");
  const link = page.getByRole("link", { name: "Learning overview" });
  await link.click();
  await expect(page).toHaveURL(/\/dashboard#learning-progress$/);
  await expect(link).toHaveClass(/active/);
  await expect.poll(() => page.evaluate(() => window.__smoothScrollCalls.length)).toBeGreaterThan(0);
  const firstCall = await page.evaluate(() => window.__smoothScrollCalls.at(-1));
  expect(firstCall).toMatchObject({
    id: "learning-progress",
    options: { behavior: "smooth", block: "start" },
  });

  const callCount = await page.evaluate(() => window.__smoothScrollCalls.length);
  await link.click();
  await expect.poll(() => page.evaluate(() => window.__smoothScrollCalls.length)).toBeGreaterThan(callCount);
  await expect(link).toHaveClass(/active/);
});
