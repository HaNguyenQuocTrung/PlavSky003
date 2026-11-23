import { expect, test, type Browser, type Page } from "@playwright/test";
import fs from "node:fs";
import path from "node:path";

const auditRoot = path.resolve("playwright-report/ui-audit");
const viewports = [
  { name: "desktop", width: 1440, height: 900 },
  { name: "mobile", width: 390, height: 844 },
] as const;
const themes = ["dark", "light"] as const;
const locales = ["VI", "EN"] as const;
type Theme = (typeof themes)[number];
type Locale = (typeof locales)[number];
type Viewport = (typeof viewports)[number];

type Finding = {
  page: string;
  viewport: string;
  theme: Theme;
  locale: Locale;
  issue: string;
};

function combinations() {
  return viewports.flatMap((viewport) =>
    themes.flatMap((theme) =>
      locales.map((locale) => ({ viewport, theme, locale })),
    ),
  );
}

async function configurePage(
  page: Page,
  options: { theme: Theme; locale: Locale },
) {
  await page.addInitScript(({ theme, language }) => {
    localStorage.setItem(
      "plavsky-ui-preferences",
      JSON.stringify({ schemaVersion: 1, language, theme }),
    );
  }, { theme: options.theme, language: options.locale });
}

function monitorPage(page: Page, label: string, config: {
  viewport: Viewport;
  theme: Theme;
  locale: Locale;
}, findings: Finding[]) {
  page.on("console", (message) => {
    if (message.type() === "error") {
      findings.push({
        page: label, viewport: config.viewport.name, theme: config.theme,
        locale: config.locale, issue: `console error: ${message.text()}`,
      });
    }
  });
  page.on("pageerror", (error) => findings.push({
    page: label, viewport: config.viewport.name, theme: config.theme,
    locale: config.locale, issue: `page error: ${error.message}`,
  }));
  page.on("requestfailed", (request) => {
    if (request.url().startsWith("http")) {
      findings.push({
        page: label, viewport: config.viewport.name, theme: config.theme,
        locale: config.locale, issue: `request failed: ${request.url()} (${request.failure()?.errorText || "unknown"})`,
      });
    }
  });
}

async function inspectRenderedPage(
  page: Page,
  label: string,
  config: { viewport: Viewport; theme: Theme; locale: Locale },
  findings: Finding[],
) {
  await page.waitForLoadState("domcontentloaded");
  await expect(page.locator("body")).toBeVisible();
  await page.waitForTimeout(250);

  const rendered = await page.evaluate(() => {
    const root = document.documentElement;
    const brokenImages = Array.from(document.images)
      .filter((image) => image.currentSrc && (!image.complete || image.naturalWidth === 0))
      .map((image) => image.currentSrc);
    const rawKeys = document.body.innerText
      .split(/\n+/)
      .map((line) => line.trim())
      .filter((line) => /^[a-z][A-Za-z0-9]*(?:[._-][A-Za-z0-9]+)+$/.test(line));
    const overlaps = (first, second) => {
      if (!first || !second) return false;
      const a = first.getBoundingClientRect();
      const b = second.getBoundingClientRect();
      return a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top;
    };
    const feedbackTrigger = document.querySelector(".global-feedback-trigger");
    const feedbackOverlap = [
      document.querySelector(".hero-visual"),
      document.querySelector(".auth-form .button.primary"),
    ].some((target) => overlaps(feedbackTrigger, target));
    const topbarChildren = Array.from(document.querySelectorAll(".topbar-tools > *"));
    const topbarOverlap = topbarChildren.some((element, index) =>
      index > 0 && overlaps(topbarChildren[index - 1], element),
    );
    return {
      overflow: Math.max(root.scrollWidth, document.body.scrollWidth) > window.innerWidth + 2,
      documentWidth: Math.max(root.scrollWidth, document.body.scrollWidth),
      viewportWidth: window.innerWidth,
      theme: root.dataset.theme || "",
      brokenImages,
      rawKeys,
      bodyText: document.body.innerText,
      feedbackOverlap,
      topbarOverlap,
    };
  });

  if (rendered.overflow) findings.push({
    page: label, viewport: config.viewport.name, theme: config.theme,
    locale: config.locale,
    issue: `horizontal overflow: document ${rendered.documentWidth}px / viewport ${rendered.viewportWidth}px`,
  });
  if (rendered.theme !== (label === "Public/Auth" ? "light" : config.theme)) {
    findings.push({
      page: label, viewport: config.viewport.name, theme: config.theme,
      locale: config.locale, issue: `theme mismatch: expected ${label === "Public/Auth" ? "light" : config.theme}, got ${rendered.theme}`,
    });
  }
  for (const src of rendered.brokenImages) findings.push({
    page: label, viewport: config.viewport.name, theme: config.theme,
    locale: config.locale, issue: `broken image: ${src}`,
  });
  for (const key of rendered.rawKeys) findings.push({
    page: label, viewport: config.viewport.name, theme: config.theme,
    locale: config.locale, issue: `raw i18n key: ${key}`,
  });
  if (rendered.feedbackOverlap) findings.push({
    page: label, viewport: config.viewport.name, theme: config.theme,
    locale: config.locale, issue: "floating Feedback trigger overlaps a primary content surface",
  });
  if (label === "Student" && config.viewport.width <= 620 && rendered.topbarOverlap) findings.push({
    page: label, viewport: config.viewport.name, theme: config.theme,
    locale: config.locale, issue: "mobile topbar controls overlap",
  });
  if (config.locale === "VI" && label === "Student") {
    const untranslatedCopy = [
      "Parent connections",
      "Approve a Parent before sharing your learning overview.",
      "No Parent connection requests",
      "Requests will appear here when a Parent enters your Student ID.",
    ];
    for (const copy of untranslatedCopy) {
      if (rendered.bodyText.includes(copy)) findings.push({
        page: label, viewport: config.viewport.name, theme: config.theme,
        locale: config.locale, issue: `untranslated English copy in Vietnamese UI: ${copy}`,
      });
    }
  }
  if (config.locale === "VI" && label === "Public/Auth") {
    const untranslatedCopy = [
      "A CALMER WAY TO LEARN CODE",
      "Find your flow.",
      "Build what’s next.",
      "Learn web fundamentals",
      "Start learning",
      "Guided lessons",
      "Active practice",
      "Your pace",
      "Three steps from curiosity to confidence.",
      "Ready to find your starting point?",
      "Explore Curriculum",
      "Home",
      "About",
      "Contact",
      "Sign up",
      "Back to home",
      "Learn with clarity.",
      "Build with confidence.",
      "Explore a practical learning space",
      "Name",
      "Account role",
      "Enrollment year",
      "Learning focus",
      "Choose a learning focus",
      "Web development",
      "Programming fundamentals",
      "Command line",
      "School or organization",
      "Admin-issued Teacher Registration Code",
      "Relationship to learner",
      "Confirm password",
      "This demo stores profile details in this browser.",
      "New to PlavSky?",
      "Create a demo profile",
      "First-time demo setup?",
      "Initialize Demo Admin",
    ];
    for (const copy of untranslatedCopy) {
      if (rendered.bodyText.includes(copy)) findings.push({
        page: label, viewport: config.viewport.name, theme: config.theme,
        locale: config.locale, issue: `untranslated English copy in Vietnamese UI: ${copy}`,
      });
    }
  }
}

async function saveScreenshot(
  page: Page,
  label: string,
  config: { viewport: Viewport; theme: Theme; locale: Locale },
) {
  const directory = path.join(auditRoot, label.toLowerCase().replace(/[^a-z]+/g, "-"));
  fs.mkdirSync(directory, { recursive: true });
  const filename = `${config.viewport.name}-${config.theme}-${config.locale.toLowerCase()}.png`;
  await page.screenshot({
    path: path.join(directory, filename),
    fullPage: true,
    animations: "disabled",
  });
}

async function auditAuthenticatedRoute(
  browser: Browser,
  page: Page,
  label: string,
  route: string,
  project: string,
) {
  test.skip(test.info().project.name !== project, `${label} screenshots use the ${project} storageState project`);
  const findings: Finding[] = [];
  for (const config of combinations()) {
    const context = await browser.newContext({
      viewport: config.viewport,
      storageState: `playwright/.auth/${project}.json`,
    });
    const auditPage = await context.newPage();
    await configurePage(auditPage, { theme: config.theme, locale: config.locale });
    monitorPage(auditPage, label, config, findings);
    await auditPage.goto(route);
    await inspectRenderedPage(auditPage, label, config, findings);
    await saveScreenshot(auditPage, label, config);
    await context.close();
  }
  await test.info().attach(`${label.toLowerCase()}-findings.json`, {
    body: JSON.stringify(findings, null, 2),
    contentType: "application/json",
  });
  expect(findings, `${label} UI audit findings`).toEqual([]);
}

test.describe("PlavSky UI aesthetic audit", () => {
  test("Public/Auth: landing and sign-in at all viewport, theme and locale combinations", async ({ browser }) => {
    test.skip(test.info().project.name !== "student", "Public/Auth audit runs once in the student project");
    const findings: Finding[] = [];
    for (const config of combinations()) {
      const context = await browser.newContext({ viewport: config.viewport });
      const page = await context.newPage();
      await configurePage(page, { theme: config.theme, locale: config.locale });
      monitorPage(page, "Public/Auth", config, findings);
      await page.goto("/");
      await inspectRenderedPage(page, "Public/Auth", config, findings);
      await saveScreenshot(page, "Public/Auth", config);
      await page.goto("/login");
      await expect(page.locator(".captcha-widget")).toHaveCount(0);
      await inspectRenderedPage(page, "Public/Auth", config, findings);
      if (config.viewport.width === 1440) {
        const loginHeight = await page.evaluate(() => ({ document: document.documentElement.scrollHeight, body: document.body.scrollHeight, viewport: window.innerHeight }));
        expect(loginHeight.document, `login vertical overflow ${config.locale}: ${loginHeight.document}px`).toBeLessThanOrEqual(loginHeight.viewport + 1);
        expect(loginHeight.body, `login body vertical overflow ${config.locale}: ${loginHeight.body}px`).toBeLessThanOrEqual(loginHeight.viewport + 1);
      }
      await saveScreenshot(page, "Public/Auth", {
        ...config,
        viewport: { ...config.viewport, name: `${config.viewport.name}-login` },
      });
      await page.goto("/register");
      await expect(page.locator(".captcha-widget")).toHaveCount(0);
      const passwordGuidance = page.locator(".password-strength");
      await expect(passwordGuidance).toBeHidden();
      await page.getByLabel(config.locale === "VI" ? "Mật khẩu" : "Password", { exact: true }).fill("weak");
      await page.getByLabel(config.locale === "VI" ? "Xác nhận mật khẩu" : "Confirm password", { exact: true }).blur();
      await expect(passwordGuidance).toBeVisible();
      if (config.viewport.width === 1440) {
        const registerHeight = await page.evaluate(() => ({ document: document.documentElement.scrollHeight, body: document.body.scrollHeight, viewport: window.innerHeight }));
        expect(registerHeight.document, `register vertical overflow ${config.locale}: ${registerHeight.document}px`).toBeLessThanOrEqual(registerHeight.viewport + 1);
        expect(registerHeight.body, `register body vertical overflow ${config.locale}: ${registerHeight.body}px`).toBeLessThanOrEqual(registerHeight.viewport + 1);
      }
      await inspectRenderedPage(page, "Public/Auth", config, findings);
      await saveScreenshot(page, "Public/Auth", {
        ...config,
        viewport: { ...config.viewport, name: `${config.viewport.name}-register` },
      });
      await context.close();
    }
    await test.info().attach("public-auth-findings.json", {
      body: JSON.stringify(findings, null, 2), contentType: "application/json",
    });
    expect(findings, "Public/Auth UI audit findings").toEqual([]);
  });

  test("Student workspace: dashboard in all viewport, theme and locale combinations", async ({ browser, page }) => {
    await auditAuthenticatedRoute(browser, page, "Student", "/dashboard", "student");
  });

  test("Teacher workspace: dashboard in all viewport, theme and locale combinations", async ({ browser, page }) => {
    await auditAuthenticatedRoute(browser, page, "Teacher", "/dashboard", "teacher");
  });

  test("Parent workspace: dashboard in all viewport, theme and locale combinations", async ({ browser, page }) => {
    await auditAuthenticatedRoute(browser, page, "Parent", "/dashboard", "parent");
  });

  test("Mejin: tutor workspace in all viewport, theme and locale combinations", async ({ browser, page }) => {
    await auditAuthenticatedRoute(browser, page, "Mejin", "/mejin", "student");
  });

  test("Settings controls update the active locale and theme", async ({ page }, testInfo) => {
    test.skip(testInfo.project.name !== "student", "Settings control audit runs once in the student project");
    await page.goto("/dashboard");
    await page.locator(".settings-top-trigger").click();
    const dialog = page.getByRole("dialog");
    await expect(dialog).toBeVisible();

    await dialog.getByRole("button", { name: /Tiếng Việt/ }).click();
    await expect.poll(() => page.evaluate(() =>
      JSON.parse(localStorage.getItem("plavsky-ui-preferences") || "{}").language,
    )).toBe("VI");
    await expect(dialog.getByRole("button", { name: /Tiếng Việt/ })).toHaveAttribute("aria-pressed", "true");

    await dialog.getByRole("group", { name: "Giao diện" }).getByRole("button", { name: "Sáng" }).click();
    await expect.poll(() => page.evaluate(() =>
      JSON.parse(localStorage.getItem("plavsky-ui-preferences") || "{}").theme,
    )).toBe("light");
    await expect(page.locator("html")).toHaveAttribute("data-theme", "light");
  });
});
