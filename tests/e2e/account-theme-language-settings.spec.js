import { expect, test } from "@playwright/test";

// The spec captures explicit screenshots; avoid flaky trace-artifact cleanup on its many UI states.
test.use({ trace: "off" });

async function useRole(page, role) {
  await page.addInitScript((selectedRole) => {
    const profile = {
      id: `settings-${selectedRole.toLowerCase()}-account`,
      name: `${selectedRole} Settings Test`,
      email: `${selectedRole.toLowerCase()}@settings.test`,
      role: selectedRole,
      ...(selectedRole === "Student" ? { studentId: "PPSE260123" } : {}),
    };
    localStorage.setItem("plavsky-demo", JSON.stringify({
      profile,
      authenticated: true,
      accounts: [],
      progress: {}, xp: 0, history: [], quizResults: {},
      preferences: { compact: false, reminders: true },
      parentStudentConnections: [], classrooms: [], teacherRegistrationCodes: [],
      feedback: [], questionBank: [], assignments: [], assignmentSubmissions: [],
      parentGoals: [], adminActivity: [],
    }));
  }, role);
}

for (const role of ["Student", "Teacher", "Parent", "Admin"]) {
  test(`${role} can open the shared settings from sidebar and topbar`, async ({ page }) => {
    await useRole(page, role);
    await page.goto("/dashboard");
    await page.locator(".settings-profile-trigger").click();
    const dialog = page.getByRole("dialog", { name: "Settings" });
    await expect(dialog).toBeVisible();
  await expect(dialog.getByLabel("Current password")).toBeFocused();
    await expect(dialog.getByText(`${role} Settings Test`)).toBeVisible();
    await expect(dialog.getByText("Demo Preview (client-side simulation)").first()).toBeVisible();
    await dialog.getByRole("button", { name: "Done" }).click();
    await page.locator(".settings-top-trigger").click();
    await expect(page.getByRole("dialog", { name: "Settings" })).toBeVisible();
  });
}

test("language and appearance preferences update live and persist after reload", async ({ page }) => {
  await useRole(page, "Student");
  await page.goto("/dashboard");
  await page.locator(".settings-top-trigger").click();
  const dialog = page.getByRole("dialog");
  await dialog.getByRole("button", { name: /Tiếng Việt/ }).click();
  await expect(dialog.getByRole("heading", { name: "Cài đặt" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Tiếp tục tiến về phía trước." })).toBeVisible();
  await dialog.getByRole("heading", { name: "Giao diện" }).waitFor();
  await dialog.getByRole("button", { name: "Sáng" }).click();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "light");
  await dialog.getByRole("button", { name: "Hoàn tất" }).click();
  await expect(page.getByRole("link", { name: /Lộ trình học/ }).first()).toBeVisible();
  await page.getByRole("button", { name: "Phản hồi" }).click();
  await expect(page.getByRole("dialog", { name: "Gửi phản hồi" })).toBeVisible();
  await page.getByRole("button", { name: "Đóng biểu mẫu phản hồi" }).click();
  await page.screenshot({ path: "test-results/settings-light-theme.png" });
  await page.reload();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "light");
  await page.locator(".settings-top-trigger").click();
  await expect(page.getByRole("heading", { name: "Cài đặt" })).toBeVisible();
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem("plavsky-ui-preferences")))).toEqual({
    schemaVersion: 1, language: "VI", theme: "light",
  });
});

test("Auto theme follows the emulated operating-system color scheme", async ({ page }) => {
  await page.emulateMedia({ colorScheme: "light" });
  await useRole(page, "Student");
  await page.goto("/dashboard");
  await page.locator(".settings-top-trigger").click();
  const dialog = page.getByRole("dialog");
  await dialog.getByRole("button", { name: "Auto" }).click();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "light");
  await page.emulateMedia({ colorScheme: "dark" });
  await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
});

test("password and two-step controls remain demo previews with validated inputs", async ({ page }) => {
  await useRole(page, "Student");
  await page.goto("/dashboard");
  await page.locator(".settings-profile-trigger").click();
  const dialog = page.getByRole("dialog");
  await expect(dialog.getByText("Demo Preview (client-side simulation)")).toHaveCount(3);
  await dialog.getByLabel("Current password").fill("current-demo-value");
  await expect(dialog.getByRole("textbox", { name: "New password", exact: true })).toHaveAttribute("minlength", "8");
  await expect(dialog.getByLabel("Confirm new password")).toHaveAttribute("minlength", "8");
  await dialog.getByRole("textbox", { name: "New password", exact: true }).fill("short");
  await dialog.getByRole("button", { name: "Preview password change" }).click();
  await expect(dialog.getByRole("status")).toContainText("at least 8 characters");
  await dialog.getByRole("textbox", { name: "New password", exact: true }).fill("Valid8!x");
  await dialog.getByLabel("Confirm new password").fill("Valid8!x");
  await dialog.getByRole("button", { name: "Preview password change" }).click();
  await expect(dialog.getByRole("status")).toContainText("No password was changed");
  const storedAfterPasswordPreview = await page.evaluate(() => JSON.stringify({
    local: Array.from({ length: localStorage.length }, (_, index) => [localStorage.key(index), localStorage.getItem(localStorage.key(index))]),
    session: Array.from({ length: sessionStorage.length }, (_, index) => [sessionStorage.key(index), sessionStorage.getItem(sessionStorage.key(index))]),
  }));
  expect(storedAfterPasswordPreview).not.toContain("current-demo-value");
  expect(storedAfterPasswordPreview).not.toContain("Valid8!x");
  await dialog.getByRole("checkbox").check();
  await expect(dialog.getByText("Simulated authenticator secret")).toBeVisible();
  await expect(dialog.locator(".settings-backup-codes code")).toHaveCount(8);
  const simulatedSecret = await dialog.locator(".settings-preview-panel > code").textContent();
  const simulatedBackupCodes = await dialog.locator(".settings-backup-codes code").allTextContents();
  const storedAfterTwoStepPreview = await page.evaluate(() => JSON.stringify({
    local: Array.from({ length: localStorage.length }, (_, index) => [localStorage.key(index), localStorage.getItem(localStorage.key(index))]),
    session: Array.from({ length: sessionStorage.length }, (_, index) => [sessionStorage.key(index), sessionStorage.getItem(sessionStorage.key(index))]),
  }));
  expect(storedAfterTwoStepPreview).not.toContain(simulatedSecret);
  for (const code of simulatedBackupCodes) expect(storedAfterTwoStepPreview).not.toContain(code);
  await dialog.getByRole("checkbox").uncheck();
  await expect(dialog.locator(".settings-backup-codes")).toHaveCount(0);
});

test("Vietnamese IME composition does not submit an intermediate password value", async ({ page }) => {
  await useRole(page, "Student");
  await page.goto("/dashboard");
  await page.locator(".settings-top-trigger").click();
  const dialog = page.getByRole("dialog");
  const passwordInput = dialog.getByRole("textbox", { name: "New password", exact: true });
  await passwordInput.dispatchEvent("compositionstart", { data: "m" });
  await passwordInput.dispatchEvent("keydown", { key: "Enter", bubbles: true, isComposing: true, keyCode: 229 });
  await passwordInput.dispatchEvent("compositionend", { data: "mật" });
  await page.evaluate(() => new Promise((resolve) => queueMicrotask(resolve)));
  await expect(dialog.getByRole("status")).toHaveCount(0);
  await expect(dialog).toBeVisible();
});

test("reset cancellation preserves data; confirmation clears workspace and retains preferences", async ({ page }) => {
  await useRole(page, "Student");
  await page.addInitScript(() => {
    localStorage.setItem("plavsky-ui-preferences", JSON.stringify({ schemaVersion: 1, language: "VI", theme: "light" }));
    localStorage.setItem("plavsky-goals", JSON.stringify([{ id: "reset-goal", title: "Clear me" }]));
  });
  await page.goto("/dashboard");
  await page.locator(".settings-profile-trigger").click();
  const dialog = page.getByRole("dialog");
  await dialog.getByRole("button", { name: "Đặt lại không gian demo" }).click();
  await dialog.getByRole("button", { name: "Hủy" }).click();
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem("plavsky-demo")).authenticated)).toBe(true);
  await dialog.getByRole("button", { name: "Đặt lại không gian demo" }).click();
  await dialog.getByRole("button", { name: "Xác nhận đặt lại" }).click();
  await expect(page).toHaveURL(/\/login$/);
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem("plavsky-demo")).authenticated)).toBe(false);
  expect(await page.evaluate(() => localStorage.getItem("plavsky-goals"))).toBeNull();
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem("plavsky-ui-preferences")))).toEqual({ schemaVersion: 1, language: "VI", theme: "light" });
});

for (const viewport of [{ width: 1440, height: 900 }, { width: 390, height: 844 }]) {
  test(`settings dialog has no horizontal overflow at ${viewport.width}px`, async ({ page }) => {
    await page.setViewportSize(viewport);
    await useRole(page, "Admin");
    await page.goto("/dashboard");
    await page.locator(".settings-top-trigger").click();
    await expect(page.getByRole("dialog")).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth)).toBe(false);
    await page.screenshot({ path: `test-results/settings-dialog-${viewport.width}.png` });
    await page.getByRole("button", { name: "Done" }).focus();
    await page.keyboard.press("Tab");
    await expect(page.getByRole("button", { name: "Close settings" })).toBeFocused();
    await page.keyboard.press("Escape");
    await expect(page.getByRole("dialog")).toHaveCount(0);
    if (viewport.width > 620) {
      await page.locator(".settings-top-trigger").click();
      await page.locator(".settings-backdrop").click({ position: { x: 1, y: 1 } });
      await expect(page.getByRole("dialog")).toHaveCount(0);
    }
  });
}
