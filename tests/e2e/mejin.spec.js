import { expect, test } from "@playwright/test";

async function useRole(page, role) {
  await page.addInitScript((selectedRole) => {
    const profile = {
      id: `acct-${selectedRole.toLowerCase()}-e2e`,
      name: `${selectedRole} Test`,
      email: `${selectedRole.toLowerCase()}@example.test`,
      role: selectedRole,
    };
    localStorage.setItem("plavsky-demo", JSON.stringify({
      profile,
      authenticated: true,
      accounts: [],
      progress: {},
      xp: 0,
      history: [],
      quizResults: {},
      preferences: { compact: false, reminders: true },
    }));
  }, role);
}

async function useTwoStudentAccounts(page) {
  await page.addInitScript(() => {
    const makeAccount = (id, name, email) => {
      const profile = { id, name, email, role: "Student", enrollmentYear: "2026", studentId: "PPSE260001" };
      return {
        email, role: "Student", profile, status: "active", registeredAt: "2026-01-01T00:00:00.000Z",
        progress: {}, xp: 0, history: [], quizResults: {}, preferences: { compact: false, reminders: true },
      };
    };
    const first = makeAccount("acct-first-student", "First Student", "first@example.test");
    const second = makeAccount("acct-second-student", "Second Student", "second@example.test");
    localStorage.setItem("plavsky-demo", JSON.stringify({
      ...first,
      authenticated: true,
      accounts: [first, second],
    }));
  });
}

test("Student can receive a Mejin service response", async ({ page }) => {
  let requestBody;
  await page.route("**/api/mejin/chat", async (route) => {
    requestBody = route.request().postDataJSON();
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({ message: "Let's reason through the code step by step.", conversationId: "conversation-test-1" }),
    });
  });

  await page.goto("/mejin");
  await page.getByRole("textbox", { name: "Message Mejin" }).fill("Explain JavaScript functions");
  await page.getByRole("button", { name: "Send" }).click();
  await expect(page.getByText("Let's reason through the code step by step.")).toBeVisible();
  expect(requestBody).toMatchObject({ mode: "plavsky_tutor", message: "Explain JavaScript functions", conversationId: null, lessonContext: null });
  expect(requestBody.ownerId).toEqual(expect.any(String));
  expect(JSON.stringify(requestBody)).not.toContain("x-mejin-secret");
  await page.reload();
  await page.getByRole("textbox", { name: "Message Mejin" }).fill("Follow-up question");
  await page.getByRole("button", { name: "Send" }).click();
  await expect(page.getByText("Let's reason through the code step by step.").last()).toBeVisible();
  expect(requestBody.conversationId).toBe("conversation-test-1");
});

test("Mejin keeps local fallback guidance when its service is offline", async ({ page }) => {
  let attempts = 0;
  await page.route("**/api/mejin/chat", async (route) => {
    attempts += 1;
    if (attempts === 1) return route.abort();
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({ message: "The service is back. Let's continue.", conversationId: "retry-conversation" }),
    });
  });
  await page.goto("/mejin");
  await page.getByRole("textbox", { name: "Message Mejin" }).fill("Explain JavaScript");
  await page.getByRole("button", { name: "Send" }).click();
  await expect(page.getByText("Local fallback guidance")).toBeVisible();
  await expect(page.getByRole("status").filter({ hasText: /Mejin|failed|Failed/ })).toBeVisible();
  await expect(page.getByRole("textbox", { name: "Message Mejin" })).toHaveValue("Explain JavaScript");
  await expect(page.getByRole("button", { name: "Retry" })).toBeVisible();
  await page.getByRole("button", { name: "Retry" }).click();
  await expect(page.getByText("The service is back. Let's continue.")).toBeVisible();
  expect(attempts).toBe(2);
});

test("Mejin rejects malformed service responses and keeps the draft recoverable", async ({ page }) => {
  await page.route("**/api/mejin/chat", (route) => route.fulfill({
    status: 200,
    contentType: "application/json",
    body: JSON.stringify({ message: "", conversationId: null }),
  }));
  await page.goto("/mejin");
  await page.getByRole("textbox", { name: "Message Mejin" }).fill("Explain loops");
  await page.getByRole("button", { name: "Send" }).click();
  await expect(page.getByText("Local fallback guidance")).toBeVisible();
  await expect(page.getByRole("status").filter({ hasText: "Mejin returned an incomplete response" })).toBeVisible();
  await expect(page.getByRole("textbox", { name: "Message Mejin" })).toHaveValue("Explain loops");
});

test("chat composer supports Shift+Enter for newlines and Enter to send", async ({ page }) => {
  let requestBody;
  await page.route("**/api/mejin/chat", async (route) => {
    requestBody = route.request().postDataJSON();
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({ message: "Received both lines.", conversationId: "multiline-conversation" }),
    });
  });
  await page.goto("/mejin");
  const composer = page.getByRole("textbox", { name: "Message Mejin" });
  await composer.fill("First line");
  await composer.press("Shift+Enter");
  await composer.type("Second line");
  await expect(composer).toHaveValue("First line\nSecond line");
  await composer.press("Enter");
  await expect(page.getByText("Received both lines.")).toBeVisible();
  expect(requestBody.message).toBe("First line\nSecond line");
});

test("Student lesson chat sends only allowlisted lesson context", async ({ page }) => {
  let requestBody;
  await page.route("**/api/mejin/chat", async (route) => {
    requestBody = route.request().postDataJSON();
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({ message: "A function groups reusable instructions.", conversationId: "lesson-conversation-1" }),
    });
  });
  await page.goto("/learning-paths/javascript/lessons/js-values");
  const lessonChat = page.getByRole("region", { name: "Mejin AI tutor chat" }).last();
  await lessonChat.getByRole("textbox", { name: "Message Mejin" }).fill("Explain this lesson");
  await lessonChat.getByRole("button", { name: "Send" }).click();
  await expect(lessonChat.getByText("A function groups reusable instructions.")).toBeVisible();
  expect(requestBody.mode).toBe("plavsky_tutor");
  expect(requestBody.lessonContext).toMatchObject({ pathId: "javascript", lessonId: "js-values" });
  expect(requestBody.lessonContext).not.toHaveProperty("answer");
  expect(requestBody.lessonContext).not.toHaveProperty("choices");
  await page.screenshot({ path: "test-results/mejin-lesson-desktop.png", fullPage: true });
  await page.reload();
  const resumedChat = page.getByRole("region", { name: "Mejin AI tutor chat" }).last();
  await resumedChat.getByRole("textbox", { name: "Message Mejin" }).fill("Follow-up in this lesson");
  await resumedChat.getByRole("button", { name: "Send" }).click();
  await expect(resumedChat.getByText("A function groups reusable instructions.")).toBeVisible();
  expect(requestBody.conversationId).toBe("lesson-conversation-1");
  await page.setViewportSize({ width: 390, height: 844 });
  await resumedChat.scrollIntoViewIfNeeded();
  const lessonComposer = resumedChat.getByRole("textbox", { name: "Message Mejin" });
  await expect(lessonComposer).toBeVisible();
  const lessonComposerBounds = await lessonComposer.boundingBox();
  expect(lessonComposerBounds.x).toBeGreaterThanOrEqual(0);
  expect(lessonComposerBounds.x + lessonComposerBounds.width).toBeLessThanOrEqual(390);
  await page.screenshot({ path: "test-results/mejin-lesson-mobile.png", fullPage: true });
});

test("lesson content and assessment remain usable when Mejin is offline", async ({ page }) => {
  await page.route("**/api/mejin/chat", (route) => route.abort());
  await page.goto("/learning-paths/javascript/lessons/js-values");
  const lessonChat = page.getByRole("region", { name: "Mejin AI tutor chat" }).last();
  await lessonChat.getByRole("textbox", { name: "Message Mejin" }).fill("Explain this concept");
  await lessonChat.getByRole("button", { name: "Send" }).click();
  await expect(lessonChat.getByText("Local fallback guidance")).toBeVisible();
  await expect(page.getByRole("heading", { name: "Which keyword prevents reassignment?" })).toBeVisible();
  await page.locator(".lesson-workspace__option").nth(2).click();
  await page.getByRole("button", { name: /SUBMIT/ }).click();
  await expect(page.getByRole("status").filter({ hasText: /Correct answer|Review this step/ })).toBeVisible();
});

test("standalone and lesson conversations stay isolated", async ({ page }) => {
  await page.route("**/api/mejin/chat", async (route) => {
    const body = route.request().postDataJSON();
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({ message: `Reply for ${body.message}`, conversationId: `conversation-${body.lessonContext?.lessonId || "standalone"}` }),
    });
  });
  await page.goto("/mejin");
  const standalone = page.getByRole("textbox", { name: "Message Mejin" });
  await standalone.fill("standalone-only phrase");
  await page.getByRole("button", { name: "Send" }).click();
  await expect(page.getByText("Reply for standalone-only phrase")).toBeVisible();

  await page.getByRole("link", { name: "Learning paths" }).click();
  const javascriptPath = page.locator(".curriculum-accordion").filter({ hasText: "JavaScript Fundamentals" });
  await javascriptPath.locator("summary").click();
  await javascriptPath.getByRole("link", { name: /Values and variables/ }).click();
  const lessonChat = page.getByRole("region", { name: "Mejin AI tutor chat" }).last();
  await expect(lessonChat.getByText("standalone-only phrase")).toHaveCount(0);
  await lessonChat.getByRole("textbox", { name: "Message Mejin" }).fill("lesson-only phrase");
  await lessonChat.getByRole("button", { name: "Send" }).click();
  await expect(lessonChat.getByText("Reply for lesson-only phrase")).toBeVisible();

  await page.getByRole("link", { name: "Mejin AI Tutor" }).click();
  await expect(page.getByText("standalone-only phrase", { exact: true })).toBeVisible();
  await expect(page.getByText("lesson-only phrase")).toHaveCount(0);
});

test("logout and account switch clear the previous Mejin conversation pointer", async ({ page }) => {
  await useTwoStudentAccounts(page);
  let requestBody;
  await page.route("**/api/mejin/chat", async (route) => {
    requestBody = route.request().postDataJSON();
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({ message: `Reply for ${requestBody.message}`, conversationId: "first-account-conversation" }),
    });
  });
  await page.goto("/mejin");
  await page.getByRole("textbox", { name: "Message Mejin" }).fill("first account private message");
  await page.getByRole("button", { name: "Send" }).click();
  await expect(page.getByText("Reply for first account private message")).toBeVisible();
  expect(requestBody.ownerId).toBe("acct-first-student");

  await page.setViewportSize({ width: 390, height: 844 });
  await page.getByRole("button", { name: "Log out" }).click();
  await expect(page).toHaveURL(/\/login$/);
  await page.evaluate(async () => {
    const password = "demo1234";
    const salt = "mejin-e2e-salt";
    const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(password), "PBKDF2", false, ["deriveBits"]);
    const digest = await crypto.subtle.deriveBits({ name: "PBKDF2", salt: new TextEncoder().encode(salt), iterations: 120_000, hash: "SHA-256" }, key, 256);
    const hash = Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, "0")).join("");
    sessionStorage.setItem("plavsky_demo_credential:second@example.test", JSON.stringify({ salt, hash }));
  });
  await page.getByLabel("Email").fill("second@example.test");
  await page.getByLabel("Password").fill("demo1234");
  const challenge = await page.locator(".captcha-widget label strong").innerText();
  const [left, right] = challenge.match(/\d+/g).map(Number);
  await page.getByLabel(/Verify: solve/).locator("..").getByRole("textbox").fill(String(left + right));
  await page.getByRole("button", { name: /Sign in to demo/ }).click();
  await expect(page).toHaveURL(/\/dashboard$/);
  await expect(page.getByRole("link", { name: /Second Student/ })).toBeVisible();
  await expect.poll(() => page.evaluate(() => JSON.parse(localStorage.getItem("plavsky-demo") || "{}").profile?.id))
    .toBe("acct-second-student");
  const previousPointers = await page.evaluate(() =>
    Array.from({ length: sessionStorage.length }, (_, index) => sessionStorage.key(index))
      .filter((key) => key?.startsWith("mejin:conversation:acct-first-student:")),
  );
  expect(previousPointers).toHaveLength(0);

  await page.getByRole("button", { name: "Open Mejin quick chat" }).click();
  await expect(page.getByRole("region", { name: "Mejin AI tutor chat" })).toBeVisible();
  await expect(page.getByText("first account private message", { exact: true })).toHaveCount(0);
  await page.getByRole("textbox", { name: "Message Mejin" }).fill("second account private message");
  await page.getByRole("button", { name: "Send" }).click();
  await expect(page.getByText("Reply for second account private message")).toBeVisible();
  expect(requestBody.ownerId).toBe("acct-second-student");
  expect(requestBody.conversationId).toBeNull();
});

test("Teacher and Parent can open personal Mejin; Admin is denied", async ({ page }) => {
  for (const role of ["Teacher", "Parent"]) {
    await useRole(page, role);
    await page.goto("/mejin");
    await expect(page.getByRole("heading", { name: "Mejin AI Tutor" })).toBeVisible();
    await page.evaluate(() => localStorage.clear());
  }

  await useRole(page, "Admin");
  await page.goto("/mejin");
  await expect(page).toHaveURL(/\/dashboard$/);
  await expect(page.getByRole("heading", { name: /Admin/i })).toBeVisible();
});

test("lesson knowledge check remains keyboard operable", async ({ page }) => {
  await page.goto("/learning-paths/javascript/lessons/js-values");
  await page.locator("body").click({ position: { x: 8, y: 8 } });
  await page.keyboard.press("1");
  await expect(page.locator(".lesson-workspace__option").first()).toHaveAttribute("aria-pressed", "true");
  await page.keyboard.press("Enter");
  await expect(page.getByRole("status").filter({ hasText: /Correct answer|Review this step/ })).toBeVisible();
});

test("quiz remains keyboard-first from answer selection through submission", async ({ page }) => {
  await page.goto("/quizzes/javascript-quiz");
  for (let question = 0; question < 3; question += 1) {
    await page.locator("body").click({ position: { x: 8, y: 8 } });
    await page.keyboard.press("1");
    await expect(page.locator(".lesson-workspace__option").first()).toHaveAttribute("aria-pressed", "true");
    await page.keyboard.press("Enter");
  }
  await expect(page).toHaveURL(/\/quizzes\/javascript-quiz\/result$/);
});

test("Mejin and feedback popovers stay mutually exclusive and close with Escape", async ({ page }) => {
  await page.goto("/dashboard");
  await page.getByRole("button", { name: /Open Mejin quick chat/ }).click();
  await expect(page.getByRole("region", { name: "Mejin AI tutor chat" })).toBeVisible();
  await page.getByRole("button", { name: /Feedback/ }).click();
  await expect(page.getByRole("dialog", { name: "Share feedback" })).toBeVisible();
  await expect(page.getByRole("region", { name: "Mejin AI tutor chat" })).toHaveCount(0);
  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog", { name: "Share feedback" })).toHaveCount(0);
});

test("goal modal stays open for inside clicks and closes by backdrop or Escape", async ({ page }) => {
  await page.goto("/goals");
  await page.getByRole("button", { name: /New goal/ }).click();
  const dialog = page.getByRole("dialog", { name: "Create a new goal" });
  await expect(dialog).toBeVisible();
  await dialog.getByRole("textbox", { name: "Goal title" }).fill("Learn JavaScript arrays");
  await expect(dialog).toBeVisible();
  await page.locator(".goal-modal-backdrop").click({ position: { x: 5, y: 5 } });
  await expect(dialog).toHaveCount(0);

  await page.getByRole("button", { name: /New goal/ }).click();
  await expect(dialog).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(dialog).toHaveCount(0);
});

test("Mejin composer remains visible on desktop and mobile", async ({ page }) => {
  for (const viewport of [{ width: 1440, height: 900 }, { width: 390, height: 844 }]) {
    await page.setViewportSize(viewport);
    await page.goto("/mejin");
    const composer = page.getByRole("textbox", { name: "Message Mejin" });
    await expect(composer).toBeVisible();
    const bounds = await composer.boundingBox();
    expect(bounds).not.toBeNull();
    expect(bounds.x).toBeGreaterThanOrEqual(0);
    expect(bounds.x + bounds.width).toBeLessThanOrEqual(viewport.width);
    expect(bounds.y + bounds.height).toBeLessThanOrEqual(viewport.height);
    await page.screenshot({ path: `test-results/mejin-${viewport.width}.png`, fullPage: true });
  }
});
