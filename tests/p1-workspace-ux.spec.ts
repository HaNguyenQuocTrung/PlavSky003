import { expect, test, type Page } from "@playwright/test";

async function switchLanguage(page: Page, language: "VI" | "EN") {
  await page.locator(".settings-top-trigger").click();
  const dialog = page.getByRole("dialog");
  await expect(dialog).toBeVisible();
  await dialog.getByRole("button", { name: language === "VI" ? /Tiếng Việt/ : "English" }).click();
  await expect.poll(() => page.evaluate(() =>
    JSON.parse(localStorage.getItem("plavsky-ui-preferences") || "{}").language,
  )).toBe(language);
  await dialog.locator(".settings-footer .settings-secondary").click();
}

test("@student curriculum search, filters and collapsible groups work in EN/VI", async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== "student", "Student workspace coverage uses the student storageState project");
  await page.goto("/learning-paths");

  let search = page.getByRole("searchbox", { name: "Search learning paths and lessons" });
  await expect(search).toBeVisible();
  await search.fill("HTML");
  await expect(page.locator(".curriculum-result-count")).toContainText(/\d+ learning paths found/);
  await expect(page.locator(".curriculum-accordion").first()).toBeVisible();
  await page.getByLabel("Filter by level").selectOption("Beginner");
  await expect(page.locator(".curriculum-result-count")).toContainText(/\d+ learning paths found/);
  const domainGroup = page.locator("details.curriculum-domain-group").first();
  await expect(domainGroup).toHaveJSProperty("open", true);
  await domainGroup.locator(":scope > summary").click();
  await expect(domainGroup).toHaveJSProperty("open", false);

  await switchLanguage(page, "VI");
  search = page.getByRole("searchbox", { name: "Tìm lộ trình và bài học" });
  await expect(search).toBeVisible();
  await search.fill("HTML");
  await expect(page.locator(".curriculum-result-count")).toContainText(/Tìm thấy \d+ lộ trình học/);
  await expect(page.getByLabel("Lọc theo cấp độ")).toBeVisible();
});

test("@parent unlinked onboarding explains the three steps and opens Connect Student in EN/VI", async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== "parent", "Parent workspace coverage uses the parent storageState project");
  await page.goto("/dashboard");

  const onboarding = page.locator(".parent-onboarding");
  await expect(onboarding).toBeVisible();
  await expect(onboarding.getByText("Ask for their Student ID")).toBeVisible();
  await expect(onboarding.getByText("Send a connection request")).toBeVisible();
  await expect(onboarding.getByText("Wait for student approval")).toBeVisible();
  await expect(onboarding.getByRole("link", { name: /Connect Student/ })).toBeVisible();

  await switchLanguage(page, "VI");
  await expect(onboarding.getByRole("heading", { name: "Kết nối học sinh để theo dõi quá trình học tập" })).toBeVisible();
  const connectLink = onboarding.getByRole("link", { name: /Kết nối học sinh/ });
  await expect(connectLink).toBeVisible();
  await connectLink.click();
  await expect(page).toHaveURL(/\/parent\/connections$/);
});

test("@teacher empty classroom CTA focuses the create-class form in EN/VI", async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== "teacher", "Teacher workspace coverage uses the teacher storageState project");
  await page.goto("/classrooms");

  const emptyState = page.locator(".classroom-list");
  const createButton = emptyState.getByRole("button", { name: "Create Classroom" });
  await expect(createButton).toBeVisible();
  await createButton.click();
  await expect(page.locator("#owned input").first()).toBeFocused();

  await switchLanguage(page, "VI");
  await expect(emptyState.getByRole("button", { name: "Tạo lớp học" })).toBeVisible();
});

test("@student PlavSky AI shows contextual starter prompts only in an empty conversation and anchors mobile input", async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== "student", "PlavSky AI workspace coverage uses the student storageState project");
  await page.setViewportSize({ width: 390, height: 844 });
  await page.route("**/api/mejin/chat", async (route) => {
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({ message: "Here is a short explanation.", conversationId: "p1-workspace-plavsky-ai" }),
    });
  });
  await page.goto("/ai");

  const chips = page.locator(".prompt-chips button");
  await expect(chips).toHaveCount(4);
  await expect(chips.first()).toContainText(/^Explain /);
  await expect(page.locator(".plavsky-ai-compose textarea")).toBeVisible();
  const mobileLayout = await page.locator(".plavsky-ai-composer").evaluate((element) => ({
    position: getComputedStyle(element).position,
    inputFontSize: getComputedStyle(element.querySelector("textarea")!).fontSize,
    sendMinHeight: getComputedStyle(element.querySelector(".plavsky-ai-compose button")!).minHeight,
  }));
  expect(mobileLayout).toEqual({ position: "sticky", inputFontSize: "16px", sendMinHeight: "48px" });

  await switchLanguage(page, "VI");
  await expect(page.locator(".prompt-chips button").first()).toContainText(/^Giải thích /);
  await page.locator(".prompt-chips button").first().click();
  await expect(page.locator(".message.user")).toBeVisible();
  await expect(page.locator(".prompt-chips")).toHaveCount(0);
});
