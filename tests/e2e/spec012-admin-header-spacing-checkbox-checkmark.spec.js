import { expect, test } from "@playwright/test";

async function seedRole(page, role, extra = {}) {
  await page.goto("/login");
  await page.evaluate(({ role, extra }) => {
    const profile = {
      id: `spec012-${role.toLowerCase()}`,
      name: `Spec 012 ${role}`,
      email: `spec012-${role.toLowerCase()}@example.test`,
      role,
      ...(role === "Student" ? { studentId: "PPSE260321" } : {}),
    };
    localStorage.setItem("plavsky-ui-preferences", JSON.stringify({ schemaVersion: 1, language: "EN", theme: "dark" }));
    localStorage.setItem("plavsky-demo", JSON.stringify({
      profile,
      authenticated: true,
      accounts: extra.accounts || [],
      progress: {}, xp: 0,
      history: extra.history || [{ id: 1, label: "Lesson completed", detail: "HTML foundations", date: "2026-11-19T10:00:00.000Z" }],
      quizResults: {},
      preferences: { compact: false, reminders: true },
      parentStudentConnections: [], classrooms: [], assignments: [],
      assignmentSubmissions: [], parentGoals: [], questionBank: [], feedback: [],
      adminActivity: extra.adminActivity || [], teacherRegistrationCodes: [],
    }));
  }, { role, extra });
  await page.reload();
}

async function expectVisibleCheckmark(checkbox) {
  await checkbox.check();
  const backgroundImage = await checkbox.evaluate((element) => getComputedStyle(element).backgroundImage);
  expect(backgroundImage).toContain("data:image/svg+xml");
  expect(backgroundImage).not.toBe("none");
}

test("checked login and History checkboxes render the SVG checkmark in both themes", async ({ page }) => {
  const errors = [];
  page.on("console", (message) => { if (message.type() === "error") errors.push(message.text()); });
  page.on("pageerror", (error) => errors.push(error.message));

  await page.goto("/login");
  const remember = page.getByRole("checkbox", { name: "Save this address" });
  await expectVisibleCheckmark(remember);

  await seedRole(page, "Student");
  await page.goto("/history");
  const historyCheckbox = page.locator(".history-entry-checkbox").first();
  await expect(historyCheckbox).toBeVisible();
  await expectVisibleCheckmark(historyCheckbox);
  await page.evaluate(() => {
    document.documentElement.dataset.theme = "light";
  });
  const lightImage = await historyCheckbox.evaluate((element) => getComputedStyle(element).backgroundImage);
  expect(lightImage).toContain("data:image/svg+xml");
  expect(errors).toEqual([]);
});

test("Admin Overview keeps View history aligned to the activity card right edge", async ({ page }) => {
  const errors = [];
  page.on("console", (message) => { if (message.type() === "error") errors.push(message.text()); });
  page.on("pageerror", (error) => errors.push(error.message));
  await seedRole(page, "Admin", {
    adminActivity: [{ id: "activity-1", summary: "Updated a demo record", actorName: "Admin", timestamp: "2026-11-20T08:00:00.000Z" }],
  });
  await page.goto("/dashboard");
  const card = page.locator(".admin-recent-activity");
  const header = card.locator(":scope > .section-head");
  const button = header.getByRole("link", { name: "View history" });
  await expect(button).toBeVisible();
  const geometry = await Promise.all([card.boundingBox(), button.boundingBox()]);
  expect(geometry[1].x + geometry[1].width).toBeGreaterThanOrEqual(geometry[0].x + geometry[0].width - 36);
  const layout = await header.evaluate((element) => {
    const style = getComputedStyle(element);
    return { display: style.display, justifyContent: style.justifyContent, alignItems: style.alignItems };
  });
  expect(layout).toEqual({ display: "flex", justifyContent: "space-between", alignItems: "center" });
  expect(errors).toEqual([]);
});

test("Parent connection feedback clears the Student ID input without overlap", async ({ page }) => {
  const errors = [];
  page.on("console", (message) => { if (message.type() === "error") errors.push(message.text()); });
  page.on("pageerror", (error) => errors.push(error.message));
  await seedRole(page, "Parent");
  await page.goto("/parent/connections");
  const studentId = page.getByLabel("Student ID");
  await studentId.fill("invalid-id");
  await page.getByRole("button", { name: "Send request" }).click();
  const alert = page.getByRole("alert");
  await expect(alert).toBeVisible();
  const [inputBox, alertBox] = await Promise.all([studentId.boundingBox(), alert.boundingBox()]);
  expect(alertBox.y).toBeGreaterThanOrEqual(inputBox.y + inputBox.height + 6);
  expect(alertBox.y).toBeGreaterThanOrEqual(inputBox.y + inputBox.height);
  expect(errors).toEqual([]);
});
