import { expect, test } from "@playwright/test";

const profile = { id: "spec020-student", name: "Spec 020 Student", email: "spec020.student@example.test", role: "Student", studentId: "PPSE260020" };
const goalId = "spec020-target-goal";

async function seed(page) {
  await page.addInitScript(({ profile, goalId }) => {
    localStorage.setItem("plavsky-ui-preferences", JSON.stringify({ schemaVersion: 1, language: "EN", theme: "light" }));
    localStorage.setItem("plavsky-demo", JSON.stringify({ profile, authenticated: true, accounts: [], progress: {}, xp: 0, history: [], quizResults: {}, preferences: { compact: false, reminders: true }, classrooms: [], assignments: [], assignmentSubmissions: [], parentStudentConnections: [], parentGoals: [], questionBank: [], feedback: [], adminActivity: [], teacherRegistrationCodes: [] }));
    localStorage.setItem(`plavsky-goals:${profile.id}`, JSON.stringify([{ id: goalId, title: "Notification target goal", description: "A seeded goal for deep-link coverage", type: "lessons", targetCount: 4, targetPathId: "", deadline: "", createdAt: new Date().toISOString(), completedAt: null }]));
    localStorage.setItem("plavsky-notifications", JSON.stringify([{ id: "spec020-notification", userId: profile.email, role: "Student", type: "completed", title: { en: "Goal completed", vi: "Hoàn thành mục tiêu" }, body: { en: "Open the goal", vi: "Mở mục tiêu" }, route: "/goals", entityId: goalId, targetId: goalId, focusId: goalId, createdAt: new Date().toISOString(), readAt: null }]));
  }, { profile, goalId });
}

test("Goal Delete action has balanced padding and rounded corners", async ({ page }) => {
  await seed(page);
  await page.goto("/goals");
  const deleteButton = page.locator(".goal-card .goal-actions .delete-btn");
  await expect(deleteButton).toBeVisible();
  const style = await deleteButton.evaluate((element) => getComputedStyle(element));
  expect(Number.parseFloat(style.paddingLeft)).toBeGreaterThanOrEqual(10);
  expect(Number.parseFloat(style.paddingRight)).toBeGreaterThanOrEqual(10);
  expect(style.borderRadius).not.toBe("0px");
});

test("Notification sound toggle persists and notification deep-links to and highlights its exact goal", async ({ page }) => {
  await seed(page);
  await page.goto("/goals");
  await page.getByRole("button", { name: /Notifications/ }).click();
  const popover = page.getByRole("dialog", { name: "Notifications" });
  await popover.getByRole("button", { name: "Mute" }).click();
  await expect(popover.getByRole("button", { name: "Unmute" })).toBeVisible();
  await page.reload();
  await page.getByRole("button", { name: /Notifications/ }).click();
  const reopened = page.getByRole("dialog", { name: "Notifications" });
  await expect(reopened.getByRole("button", { name: "Unmute" })).toBeVisible();
  await reopened.getByRole("button", { name: /Goal completed/ }).click();
  await expect(page).toHaveURL(/\/goals$/);
  const target = page.locator(`[data-notification-target="${goalId}"]`);
  await expect(target).toHaveClass(/notification-target-highlight/);
  await expect.poll(() => target.evaluate((element) => {
    const rect = element.getBoundingClientRect();
    return rect.top >= 0 && rect.bottom <= window.innerHeight;
  })).toBe(true);
});
