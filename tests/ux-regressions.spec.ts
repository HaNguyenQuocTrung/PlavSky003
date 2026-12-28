import { expect, test, type Page } from "@playwright/test";

async function setPreferences(page: Page, preferences: { language?: "EN" | "VI"; theme?: "light" | "dark" }) {
  await page.addInitScript((nextPreferences) => {
    const current = JSON.parse(localStorage.getItem("plavsky-ui-preferences") || "{}");
    localStorage.setItem("plavsky-ui-preferences", JSON.stringify({ ...current, schemaVersion: 1, ...nextPreferences }));
  }, preferences);
}

async function openStudentWorkspace(
  page: Page,
  preferences: { language?: "EN" | "VI"; theme?: "light" | "dark" } = {},
) {
  await setPreferences(page, preferences);
  await page.goto("/dashboard");
  await expect(page.locator(".app-shell")).toBeVisible();
  const role = await page.evaluate(() => JSON.parse(localStorage.getItem("plavsky-demo") || "{}").profile?.role);
  expect(role, "The configured Playwright storageState must provide a profile").toBeTruthy();
  test.skip(role !== "Student", "This regression uses the pre-authenticated Student project");
}

async function openWorkspaceForRole(page: Page, expectedRole: "Student" | "Teacher" | "Parent", language: "EN" | "VI") {
  await setPreferences(page, { language, theme: "light" });
  await page.goto("/dashboard");
  await expect(page.locator(".app-shell")).toBeVisible();
  const role = await page.evaluate(() => JSON.parse(localStorage.getItem("plavsky-demo") || "{}").profile?.role);
  expect(role, "The configured Playwright storageState must provide a profile").toBeTruthy();
  test.skip(role !== expectedRole, `This case uses the pre-authenticated ${expectedRole} project`);
}

function contrastRatio(foreground: string, background: string) {
  const channels = (color: string) => color.match(/[\d.]+/g)?.slice(0, 3).map(Number) ?? [];
  const luminance = (color: string) => {
    const values = channels(color);
    if (values.length !== 3) return 0;
    const [red, green, blue] = values.map((value) => {
      const channel = value / 255;
      return channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4;
    });
    return red * 0.2126 + green * 0.7152 + blue * 0.0722;
  };
  const first = luminance(foreground);
  const second = luminance(background);
  return (Math.max(first, second) + 0.05) / (Math.min(first, second) + 0.05);
}

const quickSearchScenarios = [
  { role: "Student" as const, query: { EN: "Practice", VI: "Luyện tập" }, result: { EN: "Practice", VI: "Luyện tập" }, forbidden: { EN: ["Question Bank", "Learning overview"], VI: ["Ngân hàng câu hỏi", "Tổng quan học tập"] }, route: "/practice" },
  { role: "Teacher" as const, query: { EN: "Question Bank", VI: "Ngân hàng câu hỏi" }, result: { EN: "Question Bank", VI: "Ngân hàng câu hỏi" }, forbidden: { EN: ["Practice", "Learning overview"], VI: ["Luyện tập", "Tổng quan học tập"] }, route: "/question-bank" },
  { role: "Parent" as const, query: { EN: "Learning overview", VI: "Tổng quan học tập" }, result: { EN: "Learning overview", VI: "Tổng quan học tập" }, forbidden: { EN: ["Practice", "Question Bank"], VI: ["Luyện tập", "Ngân hàng câu hỏi"] }, route: "/parent/progress" },
];

for (const scenario of quickSearchScenarios) {
  for (const language of ["EN", "VI"] as const) {
    test(`Topbar Quick Search filters ${scenario.role} pages in ${language} and navigates`, async ({ page }) => {
      await openWorkspaceForRole(page, scenario.role, language);
      const modifier = process.platform === "darwin" ? "Meta" : "Control";
      await page.keyboard.press(`${modifier}+k`);

      const search = page.getByRole("combobox", { name: language === "EN" ? "Search workspace" : "Tìm kiếm không gian làm việc" });
      await expect(search).toBeFocused();
      await expect(search).toHaveAttribute("aria-expanded", "true");
      await expect(search).toHaveAttribute("aria-controls", "workspace-search-results");
      const results = page.getByRole("listbox", { name: language === "EN" ? "Global content search results" : "Kết quả tìm kiếm nội dung toàn hệ thống" });
      await expect(results).toBeVisible();
      await search.fill(scenario.forbidden[language][0]);
      await expect(results.getByRole("option")).toHaveCount(0);
      await expect(results).toContainText(language === "EN" ? "No matching content found" : "Không tìm thấy nội dung phù hợp");
      await search.fill(scenario.query[language]);
      await expect(results.getByRole("option")).not.toHaveCount(0);
      await expect(results.getByRole("option", { name: scenario.result[language], exact: true })).toBeVisible();
      await search.press("ArrowDown");
      await expect(search).toHaveAttribute("aria-activedescendant", /workspace-search-option-/);
      for (const forbiddenLabel of scenario.forbidden[language])
        await expect(results.getByRole("option", { name: forbiddenLabel, exact: true })).toHaveCount(0);

      await page.keyboard.press("Escape");
      await expect(results).toBeHidden();
      await expect(search).toHaveAttribute("aria-expanded", "false");
      await page.keyboard.press(`${modifier}+k`);
      await expect(results).toBeVisible();
      await page.locator(".sidebar-header").click();
      await expect(results).toBeHidden();
      await expect(search).toHaveAttribute("aria-expanded", "false");

      await page.keyboard.press(`${modifier}+k`);
      await search.fill(scenario.query[language]);
      if (language === "EN") await results.getByRole("option", { name: scenario.result[language], exact: true }).click();
      else await search.press("Enter");
      await expect(page).toHaveURL(new RegExp(`${scenario.route.replaceAll("/", "\\/")}$`));
      await expect(search).toHaveAttribute("aria-expanded", "false");
      await expect(results).toBeHidden();
    });
  }
}

test("@student Goals load failures show a recoverable error and Retry action", async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== "student", "Goals retry coverage uses the pre-authenticated Student project");
  await page.addInitScript(() => {
    const profile = JSON.parse(localStorage.getItem("plavsky-demo") || "{}").profile || {};
    const accountKey = String(profile.id || profile.email || "anonymous").trim().toLowerCase();
    localStorage.setItem(`plavsky-goals:${accountKey}`, "{");
  });
  await page.goto("/goals");
  await expect(page.getByRole("alert")).toContainText("Stored data is not valid JSON.");
  const retry = page.getByRole("button", { name: "Retry" });
  await expect(retry).toBeVisible();
  await page.evaluate(() => {
    const profile = JSON.parse(localStorage.getItem("plavsky-demo") || "{}").profile || {};
    const accountKey = String(profile.id || profile.email || "anonymous").trim().toLowerCase();
    localStorage.setItem(`plavsky-goals:${accountKey}`, "[]");
  });
  await retry.click();
  await expect(page.getByText("No goals yet", { exact: true })).toBeVisible();
});

for (const theme of ["light", "dark"] as const) {
  test(`PlavSky AI quick chat popover remains readable in ${theme} mode`, async ({ page }) => {
    await openStudentWorkspace(page, { language: "EN", theme });
    await expect(page.locator("html")).toHaveAttribute("data-theme", theme);

    const trigger = page.getByRole("button", { name: "Open PlavSky AI quick chat" });
    await trigger.click();
    const popover = page.locator(".topbar .plavsky-ai-compact");
    await expect(popover).toBeVisible();
    await expect(page.getByRole("button", { name: "Close PlavSky AI quick chat" })).toHaveAttribute("aria-expanded", "true");
    await expect(popover.getByRole("link", { name: "Open full PlavSky AI page" })).toBeVisible();
    const closeChat = popover.getByRole("button", { name: "Close PlavSky AI chat" });
    await expect(closeChat).toBeVisible();

    const colors = await popover.evaluate((element) => {
      const panelBackground = getComputedStyle(element).backgroundColor;
      const header = element.querySelector(".plavsky-ai-chat-head")!;
      const headerBackground = getComputedStyle(header).backgroundColor;
      const effectiveBackground = (color: string, fallback: string) => color === "rgba(0, 0, 0, 0)" ? fallback : color;
      const hint = element.querySelector(".plavsky-ai-keyboard-hint")!;
      const textarea = element.querySelector(".plavsky-ai-compose textarea")!;
      return {
        panelBackground,
        heading: getComputedStyle(element.querySelector(".plavsky-ai-chat-head b")!).color,
        keyboardHint: getComputedStyle(hint).color,
        keyboardHintBackground: effectiveBackground(getComputedStyle(hint).backgroundColor, panelBackground),
        placeholder: getComputedStyle(textarea, "::placeholder").color,
        textareaBackground: getComputedStyle(textarea).backgroundColor,
        controls: [...header.querySelectorAll("a, button")].map((control) => ({
          foreground: getComputedStyle(control).color,
          background: effectiveBackground(getComputedStyle(control).backgroundColor, headerBackground === "rgba(0, 0, 0, 0)" ? panelBackground : headerBackground),
        })),
      };
    });
    expect(colors.panelBackground).toBe(theme === "dark" ? "rgb(32, 35, 39)" : "rgb(255, 255, 255)");
    expect(contrastRatio(colors.heading, colors.panelBackground)).toBeGreaterThanOrEqual(4.5);
    expect(contrastRatio(colors.keyboardHint, colors.keyboardHintBackground)).toBeGreaterThanOrEqual(4.5);
    expect(contrastRatio(colors.placeholder, colors.textareaBackground)).toBeGreaterThanOrEqual(4.5);
    expect(colors.controls).toHaveLength(2);
    for (const control of colors.controls)
      expect(contrastRatio(control.foreground, control.background)).toBeGreaterThanOrEqual(4.5);
    await closeChat.click();
    await expect(popover).toHaveCount(0);
  });
}

const logoScenarios = [
  { role: "Student" as const, start: "/practice" },
  { role: "Teacher" as const, start: "/question-bank" },
  { role: "Parent" as const, start: "/parent/progress" },
];

for (const scenario of logoScenarios) {
  test(`Authenticated PlavSky logo navigation preserves the ${scenario.role} session`, async ({ page }) => {
    await openWorkspaceForRole(page, scenario.role, "EN");
    await page.goto(scenario.start);

    const logo = page.locator(".sidebar-header a.plavsky-logo-link");
    await expect(logo).toHaveAttribute("href", "/dashboard");
    await logo.click();
    await expect(page).toHaveURL(/\/dashboard$/);

    const session = await page.evaluate(() => JSON.parse(localStorage.getItem("plavsky-demo") || "{}"));
    expect(session.authenticated).toBe(true);
    expect(session.profile.role).toBe(scenario.role);
  });
}

test("Practice withholds KEY POINT until the answer is submitted", async ({ page }) => {
  await openStudentWorkspace(page, { language: "EN", theme: "light" });
  await page.goto("/practice");

  const summary = page.locator(".practice-workspace .lesson-summary");
  await expect(summary).not.toContainText("KEY POINT");
  await expect(summary).toContainText("EXPLANATION AVAILABLE AFTER SUBMIT");

  await page.locator(".practice-workspace .lesson-workspace__option").first().click();
  await page.locator(".practice-workspace .lesson-workspace__submit").click();
  await expect(summary).toContainText("KEY POINT");
});
