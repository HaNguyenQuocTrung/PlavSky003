import { expect, test } from "@playwright/test";

const parent = { id: "spec013-parent", name: "Pat Parent", email: "spec013.parent@example.test", role: "Parent" };
const student = { id: "spec013-student", name: "Sam Student", email: "spec013.student@example.test", role: "Student", studentId: "PPSE260313" };

test.beforeEach(async ({ page }) => {
  const errors = [];
  page.on("console", (message) => { if (message.type() === "error") errors.push(message.text()); });
  page.on("pageerror", (error) => errors.push(error.message));
  page.__spec013Errors = errors;
});

test.afterEach(async ({ page }) => {
  expect(page.__spec013Errors).toEqual([]);
});

async function seed(page, profile, preferences = { language: "EN", theme: "light" }) {
  await page.addInitScript(({ currentProfile, connectedStudent, uiPreferences }) => {
    localStorage.setItem("plavsky-demo", JSON.stringify({
      profile: currentProfile, authenticated: true, accounts: [{
        email: connectedStudent.email, role: connectedStudent.role, profile: connectedStudent,
        status: "active", registeredAt: "2026-11-01T00:00:00.000Z",
        progress: {}, xp: 0, history: [], quizResults: {},
        preferences: { compact: false, reminders: true },
      }], progress: {}, xp: 0,
      history: [], quizResults: {}, preferences: { compact: false, reminders: true },
      parentStudentConnections: [{
        id: `${currentProfile.email}:${connectedStudent.email}`,
        parentEmail: currentProfile.email, studentEmail: connectedStudent.email,
        studentId: connectedStudent.studentId, studentFirstName: "Sam", status: "approved",
        requestedAt: "2026-11-01T00:00:00.000Z", statusHistory: [],
      }],
      classrooms: [], teacherRegistrationCodes: [], questionBank: [], assignments: [],
      assignmentSubmissions: [], parentGoals: [], adminActivity: [],
    }));
    localStorage.setItem("plavsky-ui-preferences", JSON.stringify({ schemaVersion: 1, ...uiPreferences }));
  }, { currentProfile: profile, connectedStudent: student, uiPreferences: preferences });
}

function luminance(color) {
  const channels = color.match(/[\d.]+/g).slice(0, 3).map(Number).map((value) => {
    const channel = value / 255;
    return channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * channels[0] + 0.7152 * channels[1] + 0.0722 * channels[2];
}

test("Light theme date and datetime inputs use native light controls without icon inversion", async ({ page }) => {
  await seed(page, parent);
  await page.goto("/parent/goals");
  await page.getByRole("button", { name: /Tạo mục tiêu học tập|Create learning goal/ }).click();
  await expect(page.getByRole("dialog", { name: "Create learning goal" })).toBeVisible();
  await expect(page.locator(".editor-modal-backdrop")).toHaveCSS("position", "fixed");
  const layer = await page.locator(".editor-modal-backdrop").evaluate((element) => ({ modal: Number(getComputedStyle(element).zIndex), navbar: Number(getComputedStyle(document.querySelector(".topbar")).zIndex) }));
  expect(layer.modal).toBeGreaterThan(layer.navbar);
  const date = page.locator('input[type="date"]').first();
  await expect(date).toBeVisible();
  const styles = await date.evaluate((element) => ({
    scheme: getComputedStyle(element).colorScheme,
    indicatorFilter: getComputedStyle(element, "::-webkit-calendar-picker-indicator").filter,
    indicatorOpacity: getComputedStyle(element, "::-webkit-calendar-picker-indicator").opacity,
  }));
  expect(styles.scheme).toBe("light");
  expect(styles.indicatorFilter).toBe("none");
  expect(styles.indicatorOpacity).toBe("1");
  expect(await page.locator("html").getAttribute("data-theme")).toBe("light");
});

test("Dark theme date controls use an explicit white calendar icon", async ({ page }) => {
  await seed(page, parent, { language: "EN", theme: "dark" });
  await page.goto("/parent/goals");
  await page.getByRole("button", { name: /Create learning goal|Tạo mục tiêu học tập/ }).click();
  await expect(page.getByRole("dialog", { name: "Create learning goal" })).toBeVisible();
  await expect(page.locator(".editor-modal-backdrop")).toHaveCSS("position", "fixed");
  const date = page.locator('input[type="date"]').first();
  await expect(date).toBeVisible();
  const styles = await date.evaluate((element) => ({
    scheme: getComputedStyle(element).colorScheme,
    indicatorOpacity: getComputedStyle(element, "::-webkit-calendar-picker-indicator").opacity,
    indicatorBackground: getComputedStyle(element).backgroundImage,
    indicatorFilter: getComputedStyle(element, "::-webkit-calendar-picker-indicator").filter,
  }));
  expect(styles.scheme).toBe("dark");
  expect(styles.indicatorOpacity).toBe("1");
  expect(styles.indicatorFilter).toBe("none");
  expect(styles.indicatorBackground).toContain("%23FFFFFF");
});

test("Student dashboard separates its recent activity and Parent connections sections", async ({ page }) => {
  await seed(page, student);
  await page.goto("/dashboard");
  const sections = page.locator(".student-dashboard-sections");
  await expect(sections.locator(".recent-ledger")).toBeVisible();
  await expect(sections.locator(".connection-list")).toBeVisible();
  const gap = await sections.evaluate((element) => Number.parseFloat(getComputedStyle(element).rowGap));
  expect(gap).toBeGreaterThanOrEqual(16);
});

test("Light theme PlavSky AI user bubble meets WCAG AA contrast", async ({ page }) => {
  await seed(page, student);
  await page.route("**/api/mejin/chat", (route) => route.fulfill({
    status: 200, contentType: "application/json",
    body: JSON.stringify({ message: "A helpful answer.", conversationId: "spec013-conversation" }),
  }));
  await page.goto("/ai");
  const composer = page.getByRole("textbox", { name: "Message PlavSky AI" });
  await composer.fill("Check my message bubble");
  await page.getByRole("button", { name: "Send" }).click();
  const bubble = page.locator(".plavsky-ai-chat .message.user p");
  await expect(bubble).toContainText("Check my message bubble");
  const colors = await bubble.evaluate((element) => ({
    foreground: getComputedStyle(element).color,
    background: getComputedStyle(element).backgroundColor,
  }));
  const ratio = (Math.max(luminance(colors.foreground), luminance(colors.background)) + 0.05)
    / (Math.min(luminance(colors.foreground), luminance(colors.background)) + 0.05);
  expect(colors.background).toBe("rgb(224, 242, 254)");
  expect(colors.foreground).toBe("rgb(15, 23, 42)");
  expect(ratio).toBeGreaterThanOrEqual(4.5);
});

test("PlavSky AI and shared conversation controls localize in Vietnamese", async ({ page }) => {
  await seed(page, student, { language: "EN", theme: "light" });
  await page.route("**/api/mejin/chat", (route) => route.fulfill({
    status: 200, contentType: "application/json", body: JSON.stringify({ message: "", conversationId: null }),
  }));
  await page.goto("/dashboard");
  await page.locator(".settings-top-trigger").click();
  await page.getByRole("dialog").getByRole("button", { name: /Tiếng Việt/ }).click();
  await expect.poll(() => page.evaluate(() => JSON.parse(localStorage.getItem("plavsky-ui-preferences") || "{}").language)).toBe("VI");
  await page.getByRole("dialog").getByRole("button", { name: "Hoàn tất" }).click();
  await page.locator('a[href="/ai"]').click();
  await expect(page.getByRole("button", { name: "Cuộc trò chuyện mới" })).toHaveCount(0);
  await expect(page.getByPlaceholder("Đặt câu hỏi cho PlavSky AI...")).toBeVisible();
  await expect(page.getByText("Nhấn Enter để gửi · Shift+Enter để xuống dòng")).toBeVisible();
  await page.getByPlaceholder("Đặt câu hỏi cho PlavSky AI...").fill("Xin chào PlavSky AI");
  await page.getByRole("button", { name: "Gửi" }).click();
  await expect(page.getByText("Xin chào PlavSky AI", { exact: true })).toBeVisible();
  await expect(page.getByText("Bạn", { exact: true })).toBeVisible();
  await expect(page.getByText("Hướng dẫn dự phòng cục bộ")).toBeVisible();
  await expect(page.getByRole("button", { name: "Thử lại" })).toBeVisible();
  await expect(page.getByText(/Hãy bắt đầu từ phần nhỏ nhất/)).toBeVisible();
  await expect(page.getByRole("button", { name: "Cuộc trò chuyện mới" })).toBeVisible();
});
