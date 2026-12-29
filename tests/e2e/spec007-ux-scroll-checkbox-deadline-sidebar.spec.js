import { expect, test } from "@playwright/test";

let browserErrors = [];

function isExpectedSandboxedPreviewNoise(message) {
  return message.startsWith("Failed to read the 'localStorage' property from 'Window': The document is sandboxed") ||
    message.startsWith("Blocked script execution in 'about:srcdoc' because the document's frame is sandboxed");
}

test.beforeEach(async ({ page }) => {
  browserErrors = [];
  page.on("console", (message) => {
    if (message.type() === "error" && !isExpectedSandboxedPreviewNoise(message.text())) browserErrors.push(message.text());
  });
  page.on("pageerror", (error) => { if (!isExpectedSandboxedPreviewNoise(error.message)) browserErrors.push(error.message); });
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
    name: "Web Development Foundations",
    subject: "Programming",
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
    choices: ["3", "4", "5", "6"],
    correctAnswer: "4",
    explanation: "Two plus two equals four.",
    subject: "Programming", level: "Beginner", topic: "HTML", difficulty: "Easy",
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
  await page.goto("/parent/goals");
  await page.getByRole("button", { name: /Create learning goal/ }).click();
  await page.getByLabel("Title").fill("Practice JavaScript");
  await page.getByLabel("Target").fill("Complete three lessons");
  const deadline = page.getByLabel(/Deadline/);
  const tomorrow = new Date(); tomorrow.setDate(tomorrow.getDate() + 1);
  await expect(deadline).toHaveAttribute("min", localDate(tomorrow));
  await deadline.fill(localDate(new Date(Date.now() - 24 * 60 * 60 * 1000)));
  await page.getByRole("button", { name: "Save goal" }).click();
  expect(await deadline.evaluate((element) => element.validity.valid)).toBe(false);
  await expect(page.getByLabel("Title")).toHaveValue("Practice JavaScript");
});

test("Parent sidebar navigation opens dedicated pages", async ({ page }) => {
  await seedWorkspace(page, parent, { accounts: [account(student)], parentStudentConnections: [{
    id: `${parent.email}:${student.email}`, parentEmail: parent.email, studentEmail: student.email,
    studentId: student.studentId, studentFirstName: "Sam", status: "approved", requestedAt: "2026-11-01T00:00:00.000Z", statusHistory: [],
  }] });
  await page.goto("/dashboard");
  const destinations = [
    ["Student connections", "/parent/connections"],
    ["Learning overview", "/parent/progress"],
    ["Assignments", "/parent/assignments"],
    ["Learning goals", "/parent/goals"],
  ];
  for (const [label, route] of destinations) {
    await page.getByRole("link", { name: label, exact: true }).first().click();
    await expect(page).toHaveURL(new RegExp(`${route.replaceAll("/", "\\/")}$`));
    await expect(page.locator("main h1")).toBeVisible();
  }
});
