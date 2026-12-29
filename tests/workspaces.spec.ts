import { expect, test } from "@playwright/test";

async function collectRuntimeErrors(page: import("@playwright/test").Page) {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  page.on("console", (message) => {
    if (message.type() === "error") errors.push(message.text());
  });
  return errors;
}

test("@student dashboard, curriculum navigation, and VI/EN localization", async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== "student", "Student workspace coverage runs in the student storageState project");
  const errors = await collectRuntimeErrors(page);
  await page.goto("/dashboard");
  await expect(page).toHaveURL(/\/dashboard\/?$/);
  await expect(page.getByText("LEARN", { exact: true }).first()).toBeVisible();
  await expect(page.locator("main h1").first()).toBeVisible();

  for (const route of ["/learning-paths", "/goals", "/practice", "/quizzes", "/progress", "/history"]) {
    await expect(page.locator(`.sidebar a[href="${route}"]`)).toBeVisible();
  }
  await page.goto("/learning-paths");
  await expect(page.locator("main h1").first()).toBeVisible();
  const domainGroups = page.locator("details.curriculum-domain-group");
  for (let index = 0; index < await domainGroups.count(); index += 1) {
    const group = domainGroups.nth(index);
    if (!(await group.evaluate((element) => (element as HTMLDetailsElement).open))) {
      await group.locator("summary").first().click();
    }
    await expect(group).toHaveJSProperty("open", true);
  }
  for (const title of [
    "HTML & CSS Fundamentals",
    "JavaScript Fundamentals",
    "Programming Logic & Problem Solving",
    "Python Fundamentals",
    "Java Fundamentals",
  ]) await expect(page.getByText(title, { exact: true })).toBeVisible();

  await page.goto("/dashboard");
  await page.locator(".settings-top-trigger").click();
  const dialog = page.getByRole("dialog");
  await expect(dialog).toBeVisible();
  await dialog.getByRole("button", { name: /Tiếng Việt/ }).click();
  await expect.poll(() => page.evaluate(() => JSON.parse(localStorage.getItem("plavsky-ui-preferences") || "{}").language)).toBe("VI");
  await expect(page.locator(".sidebar-label")).toContainText("HỌC TẬP");
  await dialog.getByRole("button", { name: "English" }).click();
  await expect.poll(() => page.evaluate(() => JSON.parse(localStorage.getItem("plavsky-ui-preferences") || "{}").language)).toBe("EN");
  await dialog.getByRole("button", { name: "Done" }).click();
  expect(errors).toEqual([]);
});

test("@teacher dashboard KPIs and teacher navigation routes render without runtime errors", async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== "teacher", "Teacher workspace coverage runs in the teacher storageState project");
  const errors = await collectRuntimeErrors(page);
  await page.goto("/dashboard");
  await expect(page.locator(".sidebar-label").getByText("TEACHER WORKSPACE", { exact: true })).toBeVisible();
  await expect(page.locator("main h1").first()).toBeVisible();
  await expect(page.locator(".teacher-overview-kpis .teacher-kpi-card")).toHaveCount(4);
  for (const route of ["/classrooms", "/question-bank", "/assignments", "/teacher-analytics"]) {
    await expect(page.locator(`.sidebar a[href="${route}"]`)).toBeVisible();
    await page.goto(route);
    await expect(page).toHaveURL(new RegExp(`${route.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}/?$`));
    await expect(page.locator("main h1").first()).toBeVisible();
  }
  expect(errors).toEqual([]);
});

test("@parent dashboard and child progress overview render cleanly", async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== "parent", "Parent workspace coverage runs in the parent storageState project");
  const errors = await collectRuntimeErrors(page);
  await page.addInitScript(() => {
    const state = JSON.parse(localStorage.getItem("plavsky-demo") || "{}");
    const student = { id: "workspace-e2e-student", name: "Demo Student", email: "demo.student@example.test", role: "Student", studentId: "PPSE260001" };
    state.accounts = [...(state.accounts || []).filter((account: any) => account.email !== student.email), {
      email: student.email, role: "Student", profile: student, status: "active",
      progress: { "html-css": ["html-foundations"] }, xp: 20,
      history: [{ id: "workspace-activity", label: "Lesson completed", detail: "HTML foundations", date: new Date().toISOString() }],
      quizResults: {}, preferences: { compact: false, reminders: true },
    }];
    state.parentStudentConnections = [{
      id: `workspace-e2e-parent:${student.email}`, parentEmail: state.profile.email,
      studentEmail: student.email, studentId: student.studentId, studentFirstName: student.name,
      status: "approved", requestedAt: new Date().toISOString(), statusHistory: [],
    }];
    localStorage.setItem("plavsky-demo", JSON.stringify(state));
  });
  await page.goto("/dashboard");
  await expect(page.locator(".sidebar-label").getByText("PARENT WORKSPACE", { exact: true })).toBeVisible();
  await expect(page.locator("main h1").first()).toBeVisible();
  await expect(page.locator("main")).toContainText(/child|learning|progress/i);
  await page.goto("/parent/progress");
  await expect(page.locator("main h1").first()).toBeVisible();
  await expect(page.locator(".parent-mastery-card").first()).toBeVisible();
  expect(errors).toEqual([]);
});

test("@student student session cannot access teacher-only routes", async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== "student", "Role isolation coverage runs in the student storageState project");
  for (const route of ["/question-bank", "/teacher-analytics", "/assignments/example/submissions"]) {
    await page.goto(route);
    await expect(page).toHaveURL(/\/dashboard\/?$/);
    await expect(page.getByText("LEARN", { exact: true }).first()).toBeVisible();
  }
});

test("@teacher teacher session cannot access parent-only routes", async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== "teacher", "Reverse role isolation runs in the teacher storageState project");
  for (const route of ["/parent/connections", "/parent/progress", "/parent/assignments", "/parent/goals"]) {
    await page.goto(route);
    await expect(page).toHaveURL(/\/dashboard\/?$/);
    await expect(page.locator(".sidebar-label").getByText("TEACHER WORKSPACE", { exact: true })).toBeVisible();
  }
});

test("@parent parent session cannot access student-only and teacher-only routes", async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== "parent", "Reverse role isolation runs in the parent storageState project");
  const restrictedRoutes = [
    "/goals",
    "/learning-paths",
    "/practice",
    "/quizzes",
    "/progress",
    "/history",
    "/question-bank",
    "/teacher-analytics",
    "/assignments/example/submissions",
  ];
  for (const route of restrictedRoutes) {
    await page.goto(route);
    await expect(page).toHaveURL(/\/dashboard\/?$/);
    await expect(page.locator(".sidebar-label").getByText("PARENT WORKSPACE", { exact: true })).toBeVisible();
  }
});



test("@student clicking the authenticated workspace logo preserves the Student session", async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== "student", "Authenticated logo coverage uses the student storageState project");
  await page.goto("/dashboard");
  await expect(page.locator(".sidebar-label").getByText("LEARN", { exact: true })).toBeVisible();
  const logo = page.locator(".sidebar-header a.plavsky-logo-link");
  await expect(logo).toBeVisible();
  await logo.click();
  await expect(page).toHaveURL(/\/dashboard\/?$/);
  await expect(page.locator(".sidebar-label").getByText("LEARN", { exact: true })).toBeVisible();
  await expect.poll(() => page.evaluate(() => {
    const state = JSON.parse(localStorage.getItem("plavsky-demo") || "{}");
    return state.authenticated === true && state.profile?.role === "Student";
  })).toBe(true);
  await expect(page.locator(".notification-bell-trigger")).toBeVisible();
});
