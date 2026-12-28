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

test("Student can receive a PlavSky AI service response", async ({ page }) => {
  let requestBody;
  await page.route("**/api/mejin/chat", async (route) => {
    requestBody = route.request().postDataJSON();
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({ message: "Let's reason through the code step by step.", conversationId: "conversation-test-1" }),
    });
  });

  await page.goto("/ai");
  await page.getByRole("textbox", { name: "Message PlavSky AI" }).fill("Explain JavaScript functions");
  await page.getByRole("button", { name: "Send" }).click();
  await expect(page.getByText("Let's reason through the code step by step.")).toBeVisible();
  expect(requestBody).toMatchObject({ mode: "plavsky_tutor", message: "Explain JavaScript functions", conversationId: null, lessonContext: { pathId: "html-css", lessonId: "html-foundations", lessonTitle: "The structure of a webpage", topic: "The structure of a webpage" } });
  expect(requestBody.ownerId).toEqual(expect.any(String));
  expect(JSON.stringify(requestBody)).not.toContain("GEMINI_API_KEY");
  await page.reload();
  await page.getByRole("textbox", { name: "Message PlavSky AI" }).fill("Follow-up question");
  await page.getByRole("button", { name: "Send" }).click();
  await expect(page.getByText("Let's reason through the code step by step.").last()).toBeVisible();
  expect(requestBody.conversationId).toBe("conversation-test-1");
});

test("PlavSky AI keeps local fallback guidance when its service is offline", async ({ page }) => {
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
  await page.goto("/ai");
  await page.getByRole("textbox", { name: "Message PlavSky AI" }).fill("Explain JavaScript");
  await page.getByRole("button", { name: "Send" }).click();
  await expect(page.getByText("Local fallback guidance")).toBeVisible();
  await expect(page.getByRole("status").filter({ hasText: /PlavSky AI|failed|Failed/ })).toBeVisible();
  await expect(page.getByRole("textbox", { name: "Message PlavSky AI" })).toHaveValue("");
  await expect(page.getByRole("button", { name: "Retry" })).toBeVisible();
  await page.getByRole("button", { name: "Retry" }).click();
  await expect(page.getByText("The service is back. Let's continue.")).toBeVisible();
  expect(attempts).toBe(2);
});

test("PlavSky AI rejects malformed service responses and clears the submitted draft", async ({ page }) => {
  await page.route("**/api/mejin/chat", (route) => route.fulfill({
    status: 200,
    contentType: "application/json",
    body: JSON.stringify({ message: "", conversationId: null }),
  }));
  await page.goto("/ai");
  await page.getByRole("textbox", { name: "Message PlavSky AI" }).fill("Explain loops");
  await page.getByRole("button", { name: "Send" }).click();
  await expect(page.getByText("Local fallback guidance")).toBeVisible();
  await expect(page.getByRole("status").filter({ hasText: "PlavSky AI returned an incomplete response" })).toBeVisible();
  await expect(page.getByRole("textbox", { name: "Message PlavSky AI" })).toHaveValue("");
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
  await page.goto("/ai");
  const composer = page.getByRole("textbox", { name: "Message PlavSky AI" });
  await composer.fill("First line");
  await composer.press("Shift+Enter");
  await composer.type("Second line");
  await expect(composer).toHaveValue("First line\nSecond line");
  await composer.press("Enter");
  await expect(page.getByText("Received both lines.")).toBeVisible();
  expect(requestBody.message).toBe("First line\nSecond line");
});

test("lesson pages keep the two-panel learning layout without embedded PlavSky AI chat", async ({ page }) => {
  await page.goto("/learning-paths/html-css/lessons/html-foundations");
  await expect(page.locator(".lesson-workspace__theory")).toBeVisible();
  await expect(page.locator(".lesson-workspace__practice")).toBeVisible();
  await expect(page.locator(".lesson-plavsky-ai")).toHaveCount(0);
  await expect(page.getByText("03 / PLAVSKY AI")).toHaveCount(0);
});

test("lesson content and assessment remain usable when PlavSky AI is offline", async ({ page }) => {
  await page.goto("/learning-paths/html-css/lessons/html-foundations");
  await expect(page.locator(".lesson-plavsky-ai")).toHaveCount(0);
  await expect(page.getByRole("heading", { name: "Which element represents the main content of a page?" })).toBeVisible();
  await page.locator(".lesson-workspace__option").nth(0).click();
  await page.getByRole("button", { name: /SUBMIT/ }).click();
  await expect(page.getByRole("status").filter({ hasText: /Correct answer|Review this step/ })).toBeVisible();
});

test("PlavSky AI conversations stay isolated by active lesson", async ({ page }) => {
  const requests = [];
  await page.route("**/api/mejin/chat", async (route) => {
    const body = route.request().postDataJSON();
    requests.push(body);
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({ message: `Reply for ${body.message}`, conversationId: `conversation-${body.lessonContext?.lessonId || "standalone"}` }),
    });
  });
  await page.goto("/ai");
  const firstComposer = page.getByRole("textbox", { name: "Message PlavSky AI" });
  await firstComposer.fill("first-lesson phrase");
  await page.getByRole("button", { name: "Send" }).click();
  await expect(page.getByText("Reply for first-lesson phrase")).toBeVisible();
  expect(requests[0].lessonContext).toMatchObject({ pathId: "html-css", lessonId: "html-foundations" });

  await page.getByRole("link", { name: "Learning paths" }).click();
  const webDomain = page.locator(".curriculum-domain-group").filter({ hasText: "Web Development" });
  await webDomain.locator(":scope > summary").click();
  const codingPath = page.locator(".curriculum-accordion").filter({ hasText: "HTML & CSS Fundamentals" });
  await codingPath.locator(":scope > summary").click();
  await codingPath.getByRole("link", { name: /structure of a webpage/i }).click();
  await expect(page.locator(".lesson-plavsky-ai")).toHaveCount(0);
  await page.getByRole("button", { name: /Mark complete/ }).click();
  await expect(page.getByRole("heading", { name: "CSS selectors and the cascade" })).toBeVisible();

  await page.getByRole("link", { name: "PlavSky AI" }).click();
  await expect(page.getByText("first-lesson phrase", { exact: true })).toHaveCount(0);
  const nextComposer = page.getByRole("textbox", { name: "Message PlavSky AI" });
  await nextComposer.fill("next-lesson phrase");
  await page.getByRole("button", { name: "Send" }).click();
  await expect(page.getByText("Reply for next-lesson phrase")).toBeVisible();
  expect(requests[1].lessonContext).toMatchObject({ pathId: "html-css", lessonId: "css-selectors" });
  expect(requests[1].conversationId).toBeNull();

  await page.reload();
  const followUp = page.getByRole("textbox", { name: "Message PlavSky AI" });
  await followUp.fill("next-lesson follow-up");
  await page.getByRole("button", { name: "Send" }).click();
  await expect(page.getByText("Reply for next-lesson follow-up")).toBeVisible();
  expect(requests[2].conversationId).toBe("conversation-css-selectors");
  await expect(page.getByText("first-lesson phrase", { exact: true })).toHaveCount(0);
});

test("logout and account switch clear the previous PlavSky AI conversation pointer", async ({ page }) => {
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
  await page.goto("/ai");
  await page.getByRole("textbox", { name: "Message PlavSky AI" }).fill("first account private message");
  await page.getByRole("button", { name: "Send" }).click();
  await expect(page.getByText("Reply for first account private message")).toBeVisible();
  expect(requestBody.ownerId).toBe("acct-first-student");

  await page.setViewportSize({ width: 390, height: 844 });
  await page.getByRole("button", { name: "Log out" }).click();
  await expect(page).toHaveURL(/\/login$/);
  await page.evaluate(async () => {
    const password = "demo1234";
    const salt = "plavsky-ai-e2e-salt";
    const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(password), "PBKDF2", false, ["deriveBits"]);
    const digest = await crypto.subtle.deriveBits({ name: "PBKDF2", salt: new TextEncoder().encode(salt), iterations: 120_000, hash: "SHA-256" }, key, 256);
    const hash = Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, "0")).join("");
    sessionStorage.setItem("plavsky_demo_credential:second@example.test", JSON.stringify({ salt, hash }));
  });
  await page.getByLabel("Email").fill("second@example.test");
  await page.getByLabel("Password").fill("demo1234");
  await page.getByRole("button", { name: /Sign in to demo/ }).click();
  await expect(page).toHaveURL(/\/dashboard$/);
  await expect(page.getByRole("link", { name: /Second Student/ })).toBeVisible();
  await expect.poll(() => page.evaluate(() => JSON.parse(localStorage.getItem("plavsky-demo") || "{}").profile?.id))
    .toBe("acct-second-student");
  const previousPointers = await page.evaluate(() =>
    Array.from({ length: sessionStorage.length }, (_, index) => sessionStorage.key(index))
      .filter((key) => key?.startsWith("plavsky-ai:conversation:acct-first-student:")),
  );
  expect(previousPointers).toHaveLength(0);

  await page.getByRole("button", { name: "Open PlavSky AI quick chat" }).click();
  await expect(page.getByRole("region", { name: "PlavSky AI chat" })).toBeVisible();
  await expect(page.getByText("first account private message", { exact: true })).toHaveCount(0);
  await page.getByRole("textbox", { name: "Message PlavSky AI" }).fill("second account private message");
  await page.getByRole("button", { name: "Send" }).click();
  await expect(page.getByText("Reply for second account private message")).toBeVisible();
  expect(requestBody.ownerId).toBe("acct-second-student");
  expect(requestBody.conversationId).toBeNull();
});

test("Teacher and Parent can open personal PlavSky AI; Admin is denied", async ({ page }) => {
  for (const role of ["Teacher", "Parent"]) {
    await useRole(page, role);
    await page.goto("/ai");
    await expect(page.getByRole("heading", { name: "PlavSky AI" })).toBeVisible();
    await page.evaluate(() => localStorage.clear());
  }

  await useRole(page, "Admin");
  await page.goto("/ai");
  await expect(page).toHaveURL(/\/dashboard$/);
  await expect(page.getByRole("heading", { name: /Admin/i })).toBeVisible();
});

test("lesson knowledge check remains keyboard operable", async ({ page }) => {
  await page.goto("/learning-paths/html-css/lessons/html-foundations");
  await page.locator("body").click({ position: { x: 8, y: 8 } });
  await page.keyboard.press("1");
  await expect(page.locator(".lesson-workspace__option").first()).toHaveAttribute("aria-pressed", "true");
  await page.keyboard.press("Enter");
  await expect(page.getByRole("status").filter({ hasText: /Correct answer|Review this step/ })).toBeVisible();
});

test("quiz remains keyboard-first from answer selection through submission", async ({ page }) => {
  await page.goto("/quizzes/html-css-quiz");
  for (let question = 0; question < 3; question += 1) {
    await page.locator("body").click({ position: { x: 8, y: 8 } });
    await page.keyboard.press("1");
    await expect(page.locator(".lesson-workspace__option").first()).toHaveAttribute("aria-pressed", "true");
    await page.keyboard.press("Enter");
  }
  await expect(page).toHaveURL(/\/quizzes\/html-css-quiz\/result$/);
});

test("PlavSky AI and feedback popovers stay mutually exclusive and close with Escape", async ({ page }) => {
  await page.goto("/dashboard");
  await page.getByRole("button", { name: /Open PlavSky AI quick chat/ }).click();
  await expect(page.getByRole("region", { name: "PlavSky AI chat" })).toBeVisible();
  await page.getByRole("button", { name: /Feedback/ }).click();
  await expect(page.getByRole("dialog", { name: "Share feedback" })).toBeVisible();
  await expect(page.getByRole("region", { name: "PlavSky AI chat" })).toHaveCount(0);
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

test("PlavSky AI composer remains visible on desktop and mobile", async ({ page }) => {
  for (const viewport of [{ width: 1440, height: 900 }, { width: 390, height: 844 }]) {
    await page.setViewportSize(viewport);
    await page.goto("/ai");
    const composer = page.getByRole("textbox", { name: "Message PlavSky AI" });
    await expect(composer).toBeVisible();
    const bounds = await composer.boundingBox();
    expect(bounds).not.toBeNull();
    expect(bounds.x).toBeGreaterThanOrEqual(0);
    expect(bounds.x + bounds.width).toBeLessThanOrEqual(viewport.width);
    expect(bounds.y + bounds.height).toBeLessThanOrEqual(viewport.height);
    await page.screenshot({ path: `test-results/ai-${viewport.width}.png`, fullPage: true });
  }
});


test("legacy /mejin browser route redirects to /ai", async ({ page }) => {
  await useRole(page, "Student");
  await page.goto("/mejin");
  await expect(page).toHaveURL(/\/ai$/);
  await expect(page.getByRole("heading", { name: "PlavSky AI" })).toBeVisible();
});

test("Admin AI governance preview covers VI/EN and Light/Dark without backend writes", async ({ page }) => {
  const apiRequests = [];
  await page.route("**/api/v1/admin/ai-*", async (route) => {
    apiRequests.push(route.request().url());
    await route.fulfill({ status: 503, contentType: "application/json", body: JSON.stringify({ error: { code: "UNAVAILABLE", message: "Backend must not be called in demo mode." } }) });
  });

  await useRole(page, "Admin");
  for (const language of ["EN", "VI"]) {
    for (const theme of ["light", "dark"]) {
      await page.goto("/admin/ai");
      await page.evaluate(({ selectedLanguage, selectedTheme }) => {
        localStorage.setItem("plavsky-ui-preferences", JSON.stringify({ schemaVersion: 1, language: selectedLanguage, theme: selectedTheme }));
      }, { selectedLanguage: language, selectedTheme: theme });
      await page.reload();
      await expect(page.locator("html")).toHaveAttribute("data-theme", theme);
      await expect(page.getByRole("heading", { name: language === "VI" ? "Cấu hình PlavSky AI" : "PlavSky AI configuration" })).toBeVisible();
      await expect(page.getByRole("status").filter({ hasText: language === "VI" ? "bản xem trước" : "local preview" })).toBeVisible();
      const caps = page.locator(".admin-ai-budget-grid input[type=number]");
      await expect(caps).toHaveCount(8);
      for (const input of await caps.all()) await expect(input).toBeDisabled();
      await page.getByRole("button", { name: language === "VI" ? "Lưu cấu hình AI" : "Save AI settings" }).click();
      await expect(page.locator(".form-success")).toContainText(language === "VI" ? "bản xem trước" : "Demo preview only");
      await expect(page.getByText(/GEMINI_API_KEY/)).toHaveCount(0);
      await page.evaluate(() => localStorage.removeItem("plavsky-ui-preferences"));
    }
  }
  expect(apiRequests).toEqual([]);
});
