import { expect, test } from "@playwright/test";

async function useRole(page, role, preserveExisting = false) {
  await page.addInitScript(({ selectedRole, preserve }) => {
    if (preserve && localStorage.getItem("plavsky-demo")) return;
    const profile = {
      id: `acct-${selectedRole.toLowerCase()}-studio-e2e`,
      name: `${selectedRole} Studio Test`,
      email: `${selectedRole.toLowerCase()}-studio@example.test`,
      role: selectedRole,
    };
    const teacherProfile = {
      id: "acct-teacher-admin-e2e",
      name: "Teacher Account",
      email: "teacher@example.test",
      role: "Teacher",
    };
    const teacherAccount = {
      email: teacherProfile.email,
      role: teacherProfile.role,
      profile: teacherProfile,
      status: "active",
      registeredAt: "2026-01-01T00:00:00.000Z",
      progress: {},
      xp: 0,
      history: [],
      quizResults: {},
      preferences: { compact: false, reminders: true },
    };
    localStorage.setItem("plavsky-demo", JSON.stringify({
      profile,
      authenticated: true,
      accounts: selectedRole === "Admin" ? [teacherAccount] : [],
      progress: {},
      xp: 0,
      history: [],
      quizResults: {},
      preferences: { compact: false, reminders: true },
      classrooms: [],
      parentStudentConnections: [],
      questionBank: [],
      assignments: selectedRole === "Teacher" ? [{
        id: "studio-review-assignment",
        teacherEmail: profile.email,
        classId: "studio-class",
        className: "Studio Class",
        title: "Studio Assignment",
        status: "published",
        questions: [],
        totalPoints: 0,
      }] : [],
      assignmentSubmissions: [],
      feedback: [],
      teacherRegistrationCodes: [],
      adminActivity: [],
    }));
  }, { selectedRole: role, preserve: preserveExisting });
}

const teacherRoutes = [
  ["/dashboard", "Welcome"],
  ["/classrooms", "Classrooms"],
  ["/question-bank", "Question Bank"],
  ["/assignments", "Assignments"],
  ["/assignments/studio-review-assignment/submissions", "Review submissions"],
  ["/teacher-analytics", "Analytics & Performance"],
];

const adminRoutes = [
  ["/dashboard", "Management overview"],
  ["/admin/accounts", "Accounts"],
  ["/admin/classrooms", "Classroom management"],
  ["/admin/connections", "Parent–Student connections"],
  ["/admin/questions", "Questions"],
  ["/admin/assignments", "Assignment oversight"],
  ["/admin/feedback", "Feedback"],
  ["/admin/registration-codes", "Teacher Registration Codes"],
  ["/admin/activity", "Administrative activity"],
];

for (const [role, routes] of [["Teacher", teacherRoutes], ["Admin", adminRoutes]]) {
  for (const viewport of [{ width: 1440, height: 900 }, { width: 390, height: 844 }]) {
    test(`${role} routes render without horizontal overflow at ${viewport.width}px`, async ({ page }) => {
      await page.setViewportSize(viewport);
      await useRole(page, role);
      for (const [path, heading] of routes) {
        await page.goto(path);
        await expect(page.locator(".app-shell"), `${role} ${path} did not render the authenticated workspace. URL: ${page.url()} Body: ${await page.locator("body").innerText()}`).toBeVisible({ timeout: 15000 });
        await expect(page.locator("h1").first()).toContainText(heading, { timeout: 10000 });
        if (role === "Teacher" && path === "/assignments") {
          await expect(page.getByText("No due date set")).toBeVisible();
          await expect(page.getByText("Due Invalid Date")).toHaveCount(0);
        }
        const hasOverflow = await page.evaluate(() =>
          document.documentElement.scrollWidth > window.innerWidth,
        );
        expect(hasOverflow, `${role} ${path} overflows at ${viewport.width}px`).toBe(false);
        const screenshotRoute = path.replace(/[^a-z0-9]+/gi, "-").replace(/^-|-$/g, "home");
        await page.screenshot({
          path: `test-results/visual-${role.toLowerCase()}-${viewport.width}-${screenshotRoute}.png`,
          fullPage: true,
        });
        await page.reload();
        await expect(page.locator("h1").first()).toContainText(heading, { timeout: 15000 });
      }
    });
  }
}

test("Student and Parent cannot open Teacher or Admin workspaces", async ({ page }) => {
  for (const role of ["Student", "Parent"]) {
    await useRole(page, role);
    for (const path of ["/question-bank", "/teacher-analytics", "/admin/accounts", "/admin/activity"]) {
      await page.goto(path);
      await expect(page).toHaveURL(/\/dashboard$/);
    }
  }
});

test("Teacher and Admin filters remain keyboard-operable with visible focus", async ({ page }) => {
  for (const [role, path, label, query] of [
    ["Teacher", "/question-bank", "Search", "javascript loops"],
    ["Admin", "/admin/accounts", "Search accounts", "teacher@example.test"],
  ]) {
    await useRole(page, role);
    await page.goto(path);
    const search = page.getByLabel(label, { exact: true });
    await search.focus();
    await page.keyboard.press("Tab");
    await page.keyboard.press("Shift+Tab");
    const focus = await search.evaluate((element) => ({
      active: element === document.activeElement,
      visible: element.matches(":focus-visible"),
      outline: getComputedStyle(element).outlineStyle,
    }));
    expect(focus).toEqual({ active: true, visible: true, outline: "solid" });
    await page.keyboard.type(query);
    await expect(search).toHaveValue(query);
  }
});

test("Admin account status changes persist and can be reversed", async ({ page }) => {
  await useRole(page, "Admin", true);
  await page.goto("/admin/accounts");
  await expect(page.getByText("Teacher Account", { exact: true })).toBeVisible();
  const teacherRecord = page.locator(".admin-record").filter({ hasText: "Teacher Account" });
  page.on("dialog", (dialog) => dialog.accept());
  await teacherRecord.getByRole("button", { name: "Suspend account" }).click();
  await expect(teacherRecord.getByRole("button", { name: "Reactivate account" })).toBeVisible();
  await page.reload();
  const reloadedTeacherRecord = page.locator(".admin-record").filter({ hasText: "Teacher Account" });
  await expect(reloadedTeacherRecord.getByRole("button", { name: "Reactivate account" })).toBeVisible();
  await reloadedTeacherRecord.getByRole("button", { name: "Reactivate account" }).click();
  await expect(reloadedTeacherRecord.getByRole("button", { name: "Suspend account" })).toBeVisible();
});

for (const viewport of [{ width: 1440, height: 900 }, { width: 390, height: 844 }]) {
  test(`Student Browse classes filters remain padded and responsive at ${viewport.width}px`, async ({ page }) => {
    await page.setViewportSize(viewport);
    await useRole(page, "Student");
    await page.goto("/classrooms");
    const browse = page.locator(".classroom-browse");
    await expect(browse).toBeVisible();
    await expect(browse.getByRole("heading", { name: "Browse classes" })).toBeVisible();
    await expect(browse.getByLabel("Search classes")).toBeVisible();
    await expect(browse.getByLabel("Subject")).toBeVisible();
    await expect(browse.getByLabel("Grade level")).toBeVisible();
    const layout = await browse.evaluate((element) => {
      const section = getComputedStyle(element);
      const filters = getComputedStyle(element.querySelector(".classroom-filters"));
      return {
        sectionPadding: parseFloat(section.paddingLeft),
        filterPadding: parseFloat(filters.paddingLeft),
        overflow: document.documentElement.scrollWidth > window.innerWidth,
      };
    });
    expect(layout.sectionPadding).toBeGreaterThanOrEqual(18);
    expect(layout.filterPadding).toBeGreaterThanOrEqual(14);
    expect(layout.overflow).toBe(false);
    await page.screenshot({
      path: `test-results/visual-student-${viewport.width}-classroom-browse.png`,
      fullPage: true,
    });
    await page.reload();
    await expect(page.locator(".classroom-browse")).toBeVisible();
  });
}
