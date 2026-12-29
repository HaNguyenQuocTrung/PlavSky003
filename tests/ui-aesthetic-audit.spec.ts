import { expect, test, type Browser, type Page } from "@playwright/test";
import fs from "node:fs";
import path from "node:path";

// Audit runs create many isolated browser contexts; screenshots and findings JSON provide the evidence.
test.use({ trace: "off" });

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

function isExpectedSandboxedPreviewNoise(message: string) {
  // The opaque srcDoc sandbox intentionally blocks script execution and localStorage access.
  return message.startsWith("Failed to read the 'localStorage' property from 'Window': The document is sandboxed") ||
    message.startsWith("Blocked script execution in 'about:srcdoc' because the document's frame is sandboxed");
}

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
    if (message.type() === "error" && !isExpectedSandboxedPreviewNoise(message.text())) {
      findings.push({
        page: label, viewport: config.viewport.name, theme: config.theme,
        locale: config.locale, issue: `console error: ${message.text()}`,
      });
    }
  });
  page.on("pageerror", (error) => {
    if (!isExpectedSandboxedPreviewNoise(error.message)) findings.push({
      page: label, viewport: config.viewport.name, theme: config.theme,
      locale: config.locale, issue: `page error: ${error.message}`,
    });
  });
  page.on("requestfailed", (request) => {
    if (request.url().startsWith("http") && request.failure()?.errorText !== "net::ERR_ABORTED") {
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
    const codeVocabulary = new Set(["align-items", "flex-wrap", "font-style", "gemini-2.5-flash", "gemini-2.5-flash-lite", "justify-content", "text-color"]);
    const rawKeys = document.body.innerText
      .split(/\n+/)
      .map((line) => line.trim())
      .filter((line) => /^[a-z][A-Za-z0-9]*(?:[._-][A-Za-z0-9]+)+$/.test(line) && !line.startsWith("playwright-") && !codeVocabulary.has(line));
    const isVisible = (element) => {
      const style = getComputedStyle(element);
      const rect = element.getBoundingClientRect();
      return rect.width > 0 && rect.height > 0 && style.display !== "none" &&
        style.visibility !== "hidden" && Number(style.opacity) > 0 && element.getClientRects().length > 0;
    };
    const parseColor = (value) => {
      const srgb = value.match(/color\(\s*srgb\s+([\d.]+)\s+([\d.]+)\s+([\d.]+)(?:\s*\/\s*([\d.]+))?\s*\)/i);
      if (srgb) {
        return {
          r: Number(srgb[1]) * 255,
          g: Number(srgb[2]) * 255,
          b: Number(srgb[3]) * 255,
          a: srgb[4] === undefined ? 1 : Number(srgb[4]),
        };
      }
      const match = value.match(/[\d.]+/g);
      if (!match || match.length < 3) return null;
      return { r: Number(match[0]), g: Number(match[1]), b: Number(match[2]), a: match.length > 3 ? Number(match[3]) : 1 };
    };
    const blend = (foreground, background) => {
      const alpha = foreground.a;
      return {
        r: foreground.r * alpha + background.r * (1 - alpha),
        g: foreground.g * alpha + background.g * (1 - alpha),
        b: foreground.b * alpha + background.b * (1 - alpha),
        a: 1,
      };
    };
    const effectiveBackground = (element) => {
      const chain = [];
      for (let node = element; node && node instanceof Element; node = node.parentElement) chain.push(node);
      let background = { r: 255, g: 255, b: 255, a: 1 };
      for (const node of chain.reverse()) {
        const color = parseColor(getComputedStyle(node).backgroundColor);
        if (color && color.a > 0) background = blend(color, background);
      }
      return background;
    };
    const contrastRatio = (foreground, background) => {
      const composite = foreground.a < 1 ? blend(foreground, background) : foreground;
      const luminance = (color) => {
        const channels = [color.r, color.g, color.b].map((channel) => {
          const value = channel / 255;
          return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
        });
        return 0.2126 * channels[0] + 0.7152 * channels[1] + 0.0722 * channels[2];
      };
      const first = luminance(composite);
      const second = luminance(background);
      return (Math.max(first, second) + 0.05) / (Math.min(first, second) + 0.05);
    };
    const textSelector = "h1,h2,h3,h4,h5,h6,p,li,label,button,a,[role=button],.badge,[class*=badge],.quiz-row,.lesson-card,[class*=lesson-card],.card";
    const textElements = Array.from(document.querySelectorAll(textSelector)).filter((element) =>
      isVisible(element) && (element.innerText || element.getAttribute("aria-label") || "").trim(),
    );
    const contrastIssues = [];
    for (const element of textElements) {
      const style = getComputedStyle(element);
      const foreground = parseColor(style.color);
      if (!foreground || foreground.a === 0) continue;
      const background = effectiveBackground(element);
      const size = Number.parseFloat(style.fontSize) || 16;
      const weight = Number.parseInt(style.fontWeight, 10) || 400;
      const largeText = size >= 24 || (size >= 18.67 && weight >= 700);
      const ratio = contrastRatio(foreground, background);
      const threshold = largeText ? 3 : 4.5;
      if (ratio + 0.01 < threshold) {
        const selector = `${element.tagName.toLowerCase()}${element.className && typeof element.className === "string" ? `.${element.className.trim().replace(/\s+/g, ".")}` : ""}`;
        const sample = (element.innerText || element.getAttribute("aria-label") || "").trim().replace(/\s+/g, " ").slice(0, 54);
        const colorText = (color) => `rgb(${Math.round(color.r)}, ${Math.round(color.g)}, ${Math.round(color.b)})`;
        contrastIssues.push(`${selector} “${sample}”: ${ratio.toFixed(2)}:1 (minimum ${threshold}:1; fg ${colorText(foreground)}, bg ${colorText(background)})`);
      }
    }
    const spacingIssues = [];
    const interactiveSelector = "button,input,select,textarea,a[href],[role=button],.card,.quiz-row,.lesson-card,[class*=lesson-card]";
    const interactive = Array.from(document.querySelectorAll(interactiveSelector)).filter(isVisible);
    const rects = new Map(interactive.map((element) => [element, element.getBoundingClientRect()]));
    for (let index = 0; index < interactive.length; index += 1) {
      const first = interactive[index];
      for (let next = index + 1; next < interactive.length; next += 1) {
        const second = interactive[next];
        if (first.parentElement !== second.parentElement) continue;
        const a = rects.get(first);
        const b = rects.get(second);
        if (a.left < b.right - 1 && a.right > b.left + 1 && a.top < b.bottom - 1 && a.bottom > b.top + 1) {
          spacingIssues.push(`overlapping sibling controls/cards: ${first.tagName.toLowerCase()}.${String(first.className).slice(0, 48)} and ${second.tagName.toLowerCase()}.${String(second.className).slice(0, 48)}`);
        }
        if (first.matches("button,[role=button]") && second.matches("button,[role=button]")) {
          const horizontal = Math.min(Math.abs(a.right - b.left), Math.abs(b.right - a.left));
          const vertical = Math.min(Math.abs(a.bottom - b.top), Math.abs(b.bottom - a.top));
          const alignedHorizontally = Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) > 0;
          const alignedVertically = Math.min(a.right, b.right) - Math.max(a.left, b.left) > 0;
          if ((alignedHorizontally && horizontal <= 0.5) || (alignedVertically && vertical <= 0.5)) {
            spacingIssues.push(`adjacent action buttons have no breathing room: ${String(first.className).slice(0, 40)} / ${String(second.className).slice(0, 40)}`);
          }
        }
      }
    }
    for (const element of textElements) {
      const textStyle = getComputedStyle(element);
      const clipsHorizontally = ["hidden", "clip"].includes(textStyle.overflowX) && element.scrollWidth > element.clientWidth + 2;
      const clipsVertically = ["hidden", "clip"].includes(textStyle.overflowY) && element.scrollHeight > element.clientHeight + 2;
      if (clipsHorizontally || clipsVertically) {
        spacingIssues.push(`clipped text in ${element.tagName.toLowerCase()}.${String(element.className).slice(0, 48)}`);
      }
      const container = element.closest(".card,.quiz-row,.lesson-card,[class*=lesson-card]");
      if (container && container !== element) {
        const parentStyle = getComputedStyle(container);
        const border = [parentStyle.borderTopWidth, parentStyle.borderRightWidth, parentStyle.borderBottomWidth, parentStyle.borderLeftWidth].map((value) => Number.parseFloat(value) || 0);
        const rect = element.getBoundingClientRect();
        const bounds = container.getBoundingClientRect();
        if (rect.left < bounds.left + border[3] + 2 - 1 || rect.right > bounds.right - border[1] - 2 + 1 || rect.top < bounds.top + border[0] + 2 - 1 || rect.bottom > bounds.bottom - border[2] - 2 + 1) {
          spacingIssues.push(`text touches container border: ${element.tagName.toLowerCase()}.${String(element.className).slice(0, 48)}`);
        }
      }
    }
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
      contrastIssues,
      spacingIssues,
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
  if (rendered.theme !== config.theme) {
    findings.push({
      page: label, viewport: config.viewport.name, theme: config.theme,
      locale: config.locale, issue: `theme mismatch: expected ${config.theme}, got ${rendered.theme}`,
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
  for (const issue of rendered.contrastIssues) findings.push({
    page: label, viewport: config.viewport.name, theme: config.theme,
    locale: config.locale, issue: `WCAG contrast: ${issue}`,
  });
  for (const issue of rendered.spacingIssues) findings.push({
    page: label, viewport: config.viewport.name, theme: config.theme,
    locale: config.locale, issue: `spacing/collision: ${issue}`,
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


const routeMatrix = {
  student: ["/dashboard", "/classrooms", "/assignments", "/goals", "/learning-paths", "/learning-paths/html-css", "/learning-paths/html-css/lessons/html-foundations", "/ai", "/practice", "/quizzes", "/quizzes/html-css-quiz", "/quizzes/html-css-quiz/result", "/progress", "/history", "/profile", "/settings", "/assignments/student-aesthetic-audit-assignment"],
  teacher: ["/dashboard", "/ai", "/classrooms", "/question-bank", "/assignments", "/assignments/teacher-flows-published-assignment/submissions", "/teacher-analytics", "/profile", "/settings"],
  parent: ["/dashboard", "/ai", "/parent/connections", "/parent/progress", "/parent/assignments", "/parent/goals", "/profile", "/settings"],
  admin: ["/dashboard", "/admin/accounts", "/admin/classrooms", "/admin/connections", "/admin/questions", "/admin/assignments", "/admin/feedback", "/admin/registration-codes", "/admin/activity", "/admin/ai", "/profile", "/settings"],
};

async function createAdminAuditState(browser: Browser) {
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const page = await context.newPage();
  await page.goto("/admin-bootstrap");
  await page.getByLabel("Admin name").fill("UI Audit Admin");
  await page.getByLabel("Admin email").fill("ui.audit.admin@plavsky.test");
  await page.getByRole("button", { name: "Initialize Demo Admin" }).click();
  await expect(page).toHaveURL(/\/dashboard\/?$/);
  const storageState = "playwright/.auth/admin-ui-audit.json";
  await context.storageState({ path: storageState });
  await context.close();
  return storageState;
}

async function auditRouteMatrix(browser: Browser, project: "student" | "teacher" | "parent" | "admin", routes: readonly string[], storageState?: string) {
  test.setTimeout(180_000);
  test.skip(test.info().project.name !== (project === "admin" ? "student" : project), `${project} route matrix runs once`);
  const findings: Finding[] = [];
  for (const config of combinations()) {
    const context = await browser.newContext({ viewport: config.viewport, storageState: storageState || `playwright/.auth/${project}.json` });
    const page = await context.newPage();
    await configurePage(page, { theme: config.theme, locale: config.locale });
    if (project === "student") {
      await page.addInitScript(() => {
        const demo = JSON.parse(localStorage.getItem("plavsky-demo") || "{}");
        const classroom = { id: "student-aesthetic-audit-class", teacherEmail: "teacher@example.test", name: "Audit Classroom", subject: "Programming", gradeLevel: "Beginner", description: "Route audit fixture", status: "active", members: [demo.profile?.email], joinRequests: [], invitations: [] };
        const question = { id: "student-aesthetic-audit-question", type: "Short Answer", question: "What does HTML main represent?", choices: [], correctAnswer: "Primary content", explanation: "The main element contains primary page content.", subject: "Programming", level: "Beginner", topic: "HTML", difficulty: "Easy", tags: ["html"], creator: { email: "teacher@example.test", name: "Audit Teacher" }, createdAt: new Date().toISOString(), updatedAt: new Date().toISOString(), archived: false };
        demo.classrooms = [classroom];
        demo.assignments = [{ id: "student-aesthetic-audit-assignment", teacherEmail: "teacher@example.test", classId: classroom.id, className: classroom.name, title: "Aesthetic audit assignment", instructions: "Answer the question.", questions: [{ ...question, questionId: question.id, points: 2 }], totalPoints: 2, startDate: "2026-11-01T00:00:00.000Z", dueDate: "2026-12-01T00:00:00.000Z", allowLateSubmissions: false, status: "published", createdAt: new Date().toISOString(), updatedAt: new Date().toISOString(), publishedAt: new Date().toISOString(), archivedAt: null }];
        localStorage.setItem("plavsky-demo", JSON.stringify(demo));
      });
    }
    monitorPage(page, `${project} route matrix`, config, findings);
    for (const route of routes) {
      await page.goto(route);
      const expectedRoute = route === "/settings" ? "/profile" : route;
      if (route === "/settings") await page.waitForURL((url) => url.pathname === expectedRoute);
      const actualRoute = new URL(page.url()).pathname;
      if (actualRoute !== expectedRoute) findings.push({ page: `${project} ${route}`, viewport: config.viewport.name, theme: config.theme, locale: config.locale, issue: `route resolved to ${actualRoute} (expected ${expectedRoute})` });
      await inspectRenderedPage(page, `${project}:${route}`, config, findings);
      if (config.viewport.name === "desktop" && config.theme === "dark" && config.locale === "EN") await saveScreenshot(page, `${project}-${route}`, config);
    }
    await context.close();
  }
  fs.mkdirSync(auditRoot, { recursive: true });
  fs.writeFileSync(path.join(auditRoot, `${project}-route-matrix-findings.json`), JSON.stringify(findings, null, 2));
  console.log(`[UI_AUDIT] ${project} findings: ${findings.length}`, JSON.stringify(findings.slice(0, 70)));
  await test.info().attach(`${project}-route-matrix-findings.json`, { body: JSON.stringify(findings, null, 2), contentType: "application/json" });
  expect(findings, `${project} route matrix findings`).toEqual([]);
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

  test("Learning paths: catalog in all viewport, theme and locale combinations", async ({ browser, page }) => {
    await auditAuthenticatedRoute(browser, page, "Learning Paths", "/learning-paths", "student");
  });

  test("Quizzes: catalog in all viewport, theme and locale combinations", async ({ browser, page }) => {
    await auditAuthenticatedRoute(browser, page, "Quizzes", "/quizzes", "student");
  });

  test("PlavSky AI: tutor workspace in all viewport, theme and locale combinations", async ({ browser, page }) => {
    await auditAuthenticatedRoute(browser, page, "PlavSky AI", "/ai", "student");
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

  test("Public routes: every public and fallback route in Light/Dark and VI/EN", async ({ browser }, testInfo) => {
    test.setTimeout(180_000);
    test.skip(testInfo.project.name !== "student", "Public route matrix runs once");
    const routes = ["/", "/about", "/contact", "/admin-bootstrap", "/login", "/register", "/forgot-password", "/ui-audit-not-found"];
    const findings: Finding[] = [];
    for (const config of combinations()) {
      const context = await browser.newContext({ viewport: config.viewport });
      const page = await context.newPage();
      await configurePage(page, { theme: config.theme, locale: config.locale });
      monitorPage(page, "Public routes", config, findings);
      for (const route of routes) {
        await page.goto(route);
        await inspectRenderedPage(page, `Public:${route}`, config, findings);
        if (config.viewport.name === "desktop" && config.theme === "dark" && config.locale === "EN") await saveScreenshot(page, `public-${route}`, config);
      }
      await context.close();
    }
    fs.mkdirSync(auditRoot, { recursive: true });
    fs.writeFileSync(path.join(auditRoot, "public-route-matrix-findings.json"), JSON.stringify(findings, null, 2));
    await test.info().attach("public-route-matrix-findings.json", { body: JSON.stringify(findings, null, 2), contentType: "application/json" });
    expect(findings, "Public route matrix findings").toEqual([]);
  });

  test("Student route matrix: all Student routes in Light/Dark and VI/EN", async ({ browser }) => { await auditRouteMatrix(browser, "student", routeMatrix.student); });
  test("Teacher route matrix: all Teacher routes in Light/Dark and VI/EN", async ({ browser }) => { await auditRouteMatrix(browser, "teacher", routeMatrix.teacher); });
  test("Parent route matrix: all Parent routes in Light/Dark and VI/EN", async ({ browser }) => { await auditRouteMatrix(browser, "parent", routeMatrix.parent); });
  test("Admin route matrix: all Admin routes in Light/Dark and VI/EN", async ({ browser }, testInfo) => {
    test.skip(testInfo.project.name !== "student", "Admin route matrix runs once with an isolated bootstrapped Admin");
    const storageState = await createAdminAuditState(browser);
    await auditRouteMatrix(browser, "admin", routeMatrix.admin, storageState);
  });

  test("Interactive states: settings, feedback, notifications, quiz filters and submitted practice/quiz", async ({ browser }, testInfo) => {
    test.setTimeout(180_000);
    test.skip(testInfo.project.name !== "student", "Interactive aesthetic states run once with Student storageState");
    const findings: Finding[] = [];
    for (const config of combinations()) {
      const context = await browser.newContext({ viewport: config.viewport, storageState: "playwright/.auth/student.json" });
      const page = await context.newPage();
      await configurePage(page, { theme: config.theme, locale: config.locale });
      monitorPage(page, "Interactive states", config, findings);
      await page.goto("/dashboard");
      await page.locator(".settings-top-trigger").click();
      await expect(page.getByRole("dialog")).toBeVisible();
      await inspectRenderedPage(page, "Student:settings dialog", config, findings);
      await page.keyboard.press("Escape");
      await page.locator(".notification-bell-trigger").click();
      await expect(page.getByRole("dialog", { name: config.locale === "VI" ? "Thông báo" : "Notifications" })).toBeVisible();
      await inspectRenderedPage(page, "Student:notification popover", config, findings);
      await page.keyboard.press("Escape");
      await page.locator(".global-feedback-trigger").click();
      await expect(page.locator(".global-feedback-panel")).toBeVisible();
      await inspectRenderedPage(page, "Student:feedback modal", config, findings);
      await page.locator(".global-feedback-close").click();
      await page.goto("/assignments");
      const assignmentTabs = page.getByRole("tablist", { name: config.locale === "VI" ? "Trạng thái bài tập" : "Assignment status" });
      await expect(assignmentTabs).toBeVisible();
      await assignmentTabs.getByRole("tab").nth(1).click();
      await inspectRenderedPage(page, "Student:assignment status tab", config, findings);
      await page.goto("/learning-paths");
      const curriculumDomain = page.locator(".curriculum-domain-group").first();
      await curriculumDomain.locator("summary").first().click();
      await expect(curriculumDomain).toHaveJSProperty("open", true);
      await inspectRenderedPage(page, "Student:curriculum domain disclosure", config, findings);
      const curriculumPath = curriculumDomain.locator(".curriculum-accordion").first();
      await curriculumPath.locator("summary").click();
      await expect(curriculumPath).toHaveJSProperty("open", true);
      await inspectRenderedPage(page, "Student:curriculum path disclosure", config, findings);
      await page.goto("/classrooms");
      const classDisclosure = page.locator(".classroom-details").first();
      if (await classDisclosure.count()) {
        await classDisclosure.locator("summary").click();
        await expect(classDisclosure).toHaveJSProperty("open", true);
        await inspectRenderedPage(page, "Student:classroom details disclosure", config, findings);
      }
      await page.goto("/quizzes");
      await page.locator(".quiz-catalog-filters").getByRole("button").nth(1).click();
      await inspectRenderedPage(page, "Student:quiz topic filter", config, findings);
      await page.goto("/practice");
      await expect(page.locator(".lesson-summary")).toContainText(
        config.locale === "VI"
          ? "Phần giải thích sẽ xuất hiện tại đây sau khi bạn nộp câu trả lời."
          : "Your explanation will appear here after you submit your answer.",
      );
      await expect(page.locator(".lesson-summary")).not.toContainText("KEY POINT");
      await page.locator(".lesson-workspace__option").first().click();
      await page.locator(".lesson-workspace__submit").click();
      await expect(page.locator(".lesson-feedback")).toBeVisible();
      await expect(page.locator(".lesson-summary")).toContainText("KEY POINT");
      await inspectRenderedPage(page, "Student:practice submitted", config, findings);
      await page.goto("/quizzes/html-css-quiz");
      while (true) {
        await page.locator(".lesson-workspace__options .lesson-workspace__option").first().click();
        const submit = page.locator(".lesson-workspace__submit");
        const label = (await submit.innerText()).trim();
        await submit.click();
        if (label.includes("SUBMIT QUIZ")) break;
      }
      await expect(page).toHaveURL(/\/quizzes\/html-css-quiz\/result$/);
      await inspectRenderedPage(page, "Student:quiz result", config, findings);
      await context.close();
    }
    fs.mkdirSync(auditRoot, { recursive: true });
    fs.writeFileSync(path.join(auditRoot, "student-interactive-findings.json"), JSON.stringify(findings, null, 2));
    await test.info().attach("interactive-state-findings.json", { body: JSON.stringify(findings, null, 2), contentType: "application/json" });
    expect(findings, "Interactive state findings").toEqual([]);
  });


  test("Teacher interactive states: classroom edit modal and submission grading in Light/Dark and VI/EN", async ({ browser }, testInfo) => {
    test.setTimeout(180_000);
    test.skip(testInfo.project.name !== "teacher", "Teacher interaction audit runs once");
    const findings: Finding[] = [];
    for (const config of combinations().filter((item) => item.viewport.name === "desktop")) {
      const context = await browser.newContext({ viewport: config.viewport, storageState: "playwright/.auth/teacher.json" });
      const page = await context.newPage();
      await configurePage(page, { theme: config.theme, locale: config.locale });
      await page.addInitScript(() => {
        const demo = JSON.parse(localStorage.getItem("plavsky-demo") || "{}");
        const email = demo.profile?.email || "demo.teacher@gmail.com";
        const studentEmail = "aesthetic-student@example.test";
        const classroom = { id: "aesthetic-teacher-class", teacherEmail: email, name: "Aesthetic QA Classroom", subject: "Programming", gradeLevel: "Beginner", description: "Teacher modal audit fixture", status: "active", members: [studentEmail], joinRequests: [], invitations: [] };
        const question = { id: "aesthetic-teacher-question", type: "Short Answer", question: "Explain a programming concept.", choices: [], correctAnswer: "A clear explanation", explanation: "Audit fixture", subject: "Programming", level: "Beginner", topic: "Foundations", difficulty: "Easy", tags: [], creator: { email, name: "Audit Teacher" }, createdAt: new Date().toISOString(), updatedAt: new Date().toISOString(), archived: false };
        const assignment = { id: "aesthetic-teacher-assignment", teacherEmail: email, classId: classroom.id, className: classroom.name, title: "Aesthetic grading assignment", instructions: "Explain the concept.", questions: [{ ...question, questionId: question.id, points: 2 }], totalPoints: 2, startDate: "2026-11-01T00:00:00.000Z", dueDate: "2026-12-31T00:00:00.000Z", allowLateSubmissions: false, status: "published", createdAt: new Date().toISOString(), updatedAt: new Date().toISOString(), publishedAt: new Date().toISOString(), archivedAt: null };
        demo.classrooms = [classroom];
        demo.questionBank = [question];
        demo.assignments = [assignment];
        demo.assignmentSubmissions = [{ id: assignment.id + ":" + studentEmail, assignmentId: assignment.id, studentEmail, studentName: "Audit Student", status: "submitted", answers: { [question.id]: "A submitted explanation." }, questionSnapshots: [{ ...question, questionId: question.id, points: 2 }], autoScore: 0, score: null, totalPoints: 2, feedback: "", manualGrades: {}, startedAt: new Date().toISOString(), updatedAt: new Date().toISOString(), submittedAt: new Date().toISOString(), gradedAt: null }];
        localStorage.setItem("plavsky-demo", JSON.stringify(demo));
      });
      monitorPage(page, "Teacher interactive states", config, findings);
      await page.goto("/classrooms");
      const classroomCard = page.locator(".classroom-card").filter({ hasText: "Aesthetic QA Classroom" });
      await classroomCard.getByRole("button", { name: config.locale === "VI" ? "Chỉnh sửa" : "Edit" }).click();
      const editor = page.getByRole("dialog", { name: config.locale === "VI" ? "Chỉnh sửa lớp học" : "Edit classroom" });
      await expect(editor).toBeVisible();
      await inspectRenderedPage(page, "Teacher:classroom edit modal", config, findings);
      await editor.getByLabel(config.locale === "VI" ? "Tên lớp" : "Class name").fill("Aesthetic QA Classroom Updated");
      await editor.getByRole("button", { name: config.locale === "VI" ? "Lưu thay đổi" : "Save changes" }).click();
      await expect(editor).toHaveCount(0);
      await inspectRenderedPage(page, "Teacher:classroom edit confirmation", config, findings);

      await page.goto("/assignments/aesthetic-teacher-assignment/submissions");
      const submission = page.locator(".assignment-review-card").filter({ hasText: "Audit Student" });
      await submission.locator(".submission-detail-toggle").click();
      await inspectRenderedPage(page, "Teacher:submission details expanded", config, findings);
      await submission.locator(".submission-detail").getByRole("link", { name: /Continue to Grade|Tiếp tục chấm điểm/ }).click();
      const grading = submission.locator(".submission-grade-section");
      await expect(grading).toBeVisible();
      await inspectRenderedPage(page, "Teacher:grading editor", config, findings);
      await grading.locator('input[type="number"]').fill("1.5");
      await grading.locator("textarea").first().fill("Clear explanation.");
      await grading.locator("textarea").nth(1).fill("Good work.");
      await grading.getByRole("button", { name: /Save grading|Lưu kết quả chấm/ }).click();
      await expect(page).toHaveURL(/\/assignments$/);
      await inspectRenderedPage(page, "Teacher:grading submitted", config, findings);
      await context.close();
    }
    fs.mkdirSync(auditRoot, { recursive: true });
    fs.writeFileSync(path.join(auditRoot, "teacher-interactive-findings.json"), JSON.stringify(findings, null, 2));
    await test.info().attach("teacher-interactive-findings.json", { body: JSON.stringify(findings, null, 2), contentType: "application/json" });
    expect(findings, "Teacher interactive state findings").toEqual([]);
  });

  test("Parent interactive states: linked-student switcher and connection request feedback in Light/Dark and VI/EN", async ({ browser }, testInfo) => {
    test.setTimeout(180_000);
    test.skip(testInfo.project.name !== "parent", "Parent interaction audit runs once");
    const findings: Finding[] = [];
    for (const config of combinations().filter((item) => item.viewport.name === "desktop")) {
      const context = await browser.newContext({ viewport: config.viewport, storageState: "playwright/.auth/parent.json" });
      const page = await context.newPage();
      await configurePage(page, { theme: config.theme, locale: config.locale });
      await page.addInitScript(() => {
        const state = JSON.parse(localStorage.getItem("plavsky-demo") || "{}");
        const parentEmail = state.profile?.email || "demo.parent@gmail.com";
        const studentEmail = "aesthetic-parent-student@example.test";
        const studentProfile = { id: "aesthetic-parent-student", name: "Audit Student", email: studentEmail, role: "Student", studentId: "PPSE260412" };
        state.accounts = [...(state.accounts || []).filter((account) => account.email !== studentEmail), { email: studentEmail, role: "Student", profile: studentProfile, status: "active", progress: {}, xp: 40, history: [], quizResults: {}, preferences: { compact: false, reminders: true } }];
        state.parentStudentConnections = [{ id: parentEmail + ":" + studentEmail, parentEmail, studentEmail, studentId: "PPSE260412", studentFirstName: "Audit", status: "approved", requestedAt: new Date().toISOString(), statusHistory: [] }];
        localStorage.setItem("plavsky-demo", JSON.stringify(state));
      });
      monitorPage(page, "Parent interactive states", config, findings);
      await page.goto("/parent/progress");
      const switcher = page.locator(".parent-student-switcher select");
      await expect(switcher).toBeVisible();
      await inspectRenderedPage(page, "Parent:linked student selector", config, findings);
      await switcher.selectOption("aesthetic-parent-student@example.test");
      await inspectRenderedPage(page, "Parent:student selected", config, findings);
      await page.goto("/parent/goals");
      await page.getByRole("button", { name: /Create learning goal|Tạo mục tiêu học tập/ }).click();
      const goalDialog = page.getByRole("dialog", { name: /Create learning goal|Tạo mục tiêu học tập/ });
      await expect(goalDialog).toBeVisible();
      await inspectRenderedPage(page, "Parent:learning goal modal", config, findings);
      await page.keyboard.press("Escape");
      await page.goto("/parent/connections");
      await page.locator("#parent-student-id").fill("PPSE260412");
      await page.getByRole("button", { name: /Send request|Gửi yêu cầu/ }).click();
      await expect(page.getByRole("alert")).toBeVisible();
      await inspectRenderedPage(page, "Parent:connection request feedback", config, findings);
      await context.close();
    }
    fs.mkdirSync(auditRoot, { recursive: true });
    fs.writeFileSync(path.join(auditRoot, "parent-interactive-findings.json"), JSON.stringify(findings, null, 2));
    await test.info().attach("parent-interactive-findings.json", { body: JSON.stringify(findings, null, 2), contentType: "application/json" });
    expect(findings, "Parent interactive state findings").toEqual([]);
  });

  test("Admin Quick Search is role-filtered in EN/VI and logo navigation preserves the Admin session", async ({ browser }, testInfo) => {
    test.setTimeout(90_000);
    test.skip(testInfo.project.name !== "student", "Admin Quick Search and logo regression run once with an isolated bootstrapped Admin");
    const storageState = await createAdminAuditState(browser);
    for (const locale of locales) {
      const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, storageState });
      const page = await context.newPage();
      await configurePage(page, { theme: "light", locale });
      await page.goto("/dashboard");
      await expect(page.locator(".app-shell")).toBeVisible();

      const search = page.getByRole("combobox", { name: locale === "VI" ? "Tìm kiếm không gian làm việc" : "Search workspace" });
      const modifier = process.platform === "darwin" ? "Meta" : "Control";
      await page.keyboard.press(`${modifier}+k`);
      await expect(search).toBeFocused();
      const results = page.getByRole("listbox", { name: locale === "VI" ? "Kết quả tìm kiếm nội dung toàn hệ thống" : "Global content search results" });
      for (const restricted of (locale === "VI" ? ["Luyện tập", "Ngân hàng câu hỏi", "Tổng quan học tập"] : ["Practice", "Question Bank", "Learning overview"])) {
        await search.fill(restricted);
        await expect(results.getByRole("option")).toHaveCount(0);
        await expect(results).toContainText(locale === "VI" ? "Không tìm thấy nội dung phù hợp" : "No matching content found");
      }
      await search.fill(locale === "VI" ? "Tài khoản" : "Accounts");
      await expect(results.getByRole("option", { name: locale === "VI" ? "Tài khoản" : "Accounts", exact: true })).toBeVisible();
      await search.press("Enter");
      await expect(page).toHaveURL(/\/admin\/accounts\/?$/);
      await expect(search).toHaveAttribute("aria-expanded", "false");

      await page.goto("/admin/questions");
      const logo = page.locator(".sidebar-header a.plavsky-logo-link");
      await expect(logo).toHaveAttribute("href", "/dashboard");
      await logo.click();
      await expect(page).toHaveURL(/\/dashboard\/?$/);
      const session = await page.evaluate(() => JSON.parse(localStorage.getItem("plavsky-demo") || "{}"));
      expect(session.authenticated).toBe(true);
      expect(session.profile.role).toBe("Admin");
      await context.close();
    }
  });

  test("Admin interactive states: registration-code generation and revocation in Light/Dark and VI/EN", async ({ browser }, testInfo) => {
    test.setTimeout(180_000);
    test.skip(testInfo.project.name !== "student", "Admin interaction audit runs once");
    const storageState = await createAdminAuditState(browser);
    const findings: Finding[] = [];
    for (const config of combinations().filter((item) => item.viewport.name === "desktop")) {
      const context = await browser.newContext({ viewport: config.viewport, storageState });
      const page = await context.newPage();
      await configurePage(page, { theme: config.theme, locale: config.locale });
      monitorPage(page, "Admin interactive states", config, findings);
      await page.goto("/admin/registration-codes");
      await page.locator('input[type="date"]').fill("2099-12-31");
      await page.locator('input[type="number"]').fill("2");
      await page.getByRole("button", { name: /Generate code|Tạo mã/ }).click();
      await expect(page.locator(".form-success")).toBeVisible();
      await inspectRenderedPage(page, "Admin:registration code generated", config, findings);
      await page.getByRole("button", { name: config.locale === "VI" ? "Thu hồi" : "Revoke" }).click();
      await inspectRenderedPage(page, "Admin:registration code revoked", config, findings);
      await page.goto("/admin/accounts");
      const disclosure = page.locator("details").filter({ has: page.locator("summary", { hasText: /Inspect profile details|Xem chi tiết hồ sơ/ }) }).first();
      await disclosure.locator("summary").click();
      await expect(disclosure).toHaveJSProperty("open", true);
      await inspectRenderedPage(page, "Admin:account profile disclosure", config, findings);
      await context.close();
    }
    fs.mkdirSync(auditRoot, { recursive: true });
    fs.writeFileSync(path.join(auditRoot, "admin-interactive-findings.json"), JSON.stringify(findings, null, 2));
    await test.info().attach("admin-interactive-findings.json", { body: JSON.stringify(findings, null, 2), contentType: "application/json" });
    expect(findings, "Admin interactive state findings").toEqual([]);
  });

});
