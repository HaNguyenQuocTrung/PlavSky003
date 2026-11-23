import { expect, test } from "@playwright/test";

test("@student Quick Search supports Vietnamese labels and Ctrl+K navigation", async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== "student", "Student Quick Search coverage uses the student storageState project");
  await page.addInitScript(() => {
    localStorage.setItem("plavsky-ui-preferences", JSON.stringify({ schemaVersion: 1, language: "VI", theme: "dark" }));
  });
  await page.goto("/dashboard");
  const search = page.getByRole("searchbox", { name: "Tìm kiếm không gian làm việc" });
  await page.keyboard.press("Control+k");
  await expect(search).toBeFocused();
  await search.fill("lộ trình học");
  await expect(page.getByRole("option", { name: /Lộ trình học/ })).toBeVisible();
  await search.press("Enter");
  await expect(page).toHaveURL(/\/learning-paths\/?$/);
  await expect(page.locator(".sidebar-label")).toContainText("HỌC TẬP");
});

test("@teacher Quick Search only exposes Teacher workspace routes", async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== "teacher", "Teacher Quick Search coverage uses the teacher storageState project");
  await page.goto("/dashboard");
  const search = page.getByRole("searchbox", { name: "Search workspace" });
  await search.fill("Practice");
  await expect(page.getByText("No matching pages")).toBeVisible();
  await search.fill("analytics");
  await expect(page.getByRole("option", { name: /Analytics/ })).toBeVisible();
  await search.press("Enter");
  await expect(page).toHaveURL(/\/teacher-analytics\/?$/);
  await expect(page.locator(".sidebar-label")).toContainText("TEACHER WORKSPACE");
});

test("@parent Quick Search supports localized Parent workspace routes", async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== "parent", "Parent Quick Search coverage uses the parent storageState project");
  await page.addInitScript(() => {
    localStorage.setItem("plavsky-ui-preferences", JSON.stringify({ schemaVersion: 1, language: "VI", theme: "dark" }));
  });
  await page.goto("/dashboard");
  const search = page.getByRole("searchbox", { name: "Tìm kiếm không gian làm việc" });
  await search.fill("mục tiêu học tập");
  await expect(page.getByRole("option", { name: /Mục tiêu học tập/ })).toBeVisible();
  await search.press("Enter");
  await expect(page).toHaveURL(/\/parent\/goals\/?$/);
  await expect(page.locator(".sidebar-label")).toContainText("KHÔNG GIAN PHỤ HUYNH");
});
