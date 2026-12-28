import { expect, test } from "@playwright/test";

let browserErrors = [];

test.beforeEach(async ({ page }) => {
  browserErrors = [];
  page.on("console", (message) => {
    if (message.type() === "error") browserErrors.push(message.text());
  });
  page.on("pageerror", (error) => browserErrors.push(error.message));
});

test.afterEach(() => {
  expect(browserErrors).toEqual([]);
});

async function seedRole(page, role = "Student") {
  await page.addInitScript((selectedRole) => {
    const profile = {
      id: `ui-polish-${selectedRole.toLowerCase()}`,
      name: "Alex Morgan",
      email: "alex@example.test",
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

test("collapsed sidebar footer centers a circular avatar and settings control without overflow", async ({ page }) => {
  await seedRole(page, "Parent");
  await page.goto("/dashboard");
  await page.getByRole("button", { name: "Collapse sidebar" }).click();

  const footer = page.locator(".settings-profile-card");
  const profileLink = footer.getByRole("link", { name: "Alex Morgan" });
  const avatar = profileLink.locator(".avatar");
  const settings = footer.getByRole("button", { name: "Settings" });
  await expect(footer).toBeVisible();
  await expect(profileLink.locator("span").nth(1)).toBeHidden();
  await expect(settings).toBeVisible();

  const layout = await footer.evaluate((element) => {
    const card = element.getBoundingClientRect();
    const avatarElement = element.querySelector(".avatar");
    const avatarBounds = avatarElement.getBoundingClientRect();
    const buttonBounds = element.querySelector(".settings-profile-trigger").getBoundingClientRect();
    return {
      overflow: element.scrollWidth > element.clientWidth || element.scrollHeight > element.clientHeight,
      avatarWidth: avatarBounds.width,
      avatarHeight: avatarBounds.height,
      avatarRadius: getComputedStyle(avatarElement).borderRadius,
      avatarCenter: avatarBounds.left + avatarBounds.width / 2,
      buttonCenter: buttonBounds.left + buttonBounds.width / 2,
      cardCenter: card.left + card.width / 2,
      direction: getComputedStyle(element).flexDirection,
    };
  });
  expect(layout.overflow).toBe(false);
  expect(layout.avatarWidth).toBe(layout.avatarHeight);
  expect(layout.avatarRadius).toBe("50%");
  expect(layout.direction).toBe("column");
  expect(Math.abs(layout.avatarCenter - layout.cardCenter)).toBeLessThan(1);
  expect(Math.abs(layout.buttonCenter - layout.cardCenter)).toBeLessThan(1);
});

test("PlavSky AI clears submitted text immediately on Send and Enter, including HTTP 502 fallback", async ({ page }) => {
  await seedRole(page);
  await page.addInitScript(() => {
    const browserFetch = window.fetch.bind(window);
    window.fetch = (input, init) => String(input).includes("/api/mejin/chat")
      ? Promise.resolve(new Response(JSON.stringify({ error: "Upstream unavailable" }), {
        status: 502,
        headers: { "Content-Type": "application/json" },
      }))
      : browserFetch(input, init);
  });
  await page.goto("/ai");

  const composer = page.getByRole("textbox", { name: "Message PlavSky AI" });
  await composer.fill("alo");
  await page.getByRole("button", { name: "Send" }).click();
  await expect(composer).toHaveValue("");
  await expect(page.getByText("Local fallback guidance").first()).toBeVisible();

  await composer.fill("Please explain JavaScript arrays");
  await composer.press("Enter");
  await expect(composer).toHaveValue("");
  await expect(page.getByText("Please explain JavaScript arrays", { exact: true })).toBeVisible();

  await composer.fill("Vietnamese composing text");
  await composer.dispatchEvent("keydown", { key: "Enter", bubbles: true, isComposing: true, keyCode: 229 });
  await expect(composer).toHaveValue("Vietnamese composing text");
});

test("Practice Studio shortcut range follows the active coding question option count", async ({ page }) => {
  await seedRole(page);
  await page.goto("/practice");

  const hint = page.getByTestId("practice-shortcut-hint");
  await expect(page.getByRole("heading", { name: "Which tag creates a hyperlink?" })).toBeVisible();
  await expect(hint).toContainText("Press 1–4 to choose");
  await expect(page.locator(".lesson-workspace__option")).toHaveCount(4);

  await page.locator(".lesson-workspace__option").first().click();
  await page.getByRole("button", { name: "SUBMIT [Enter]" }).click();
  await page.getByRole("button", { name: /NEXT QUESTION/ }).click();
  await expect(page.getByRole("heading", { name: "Which CSS property changes text color?" })).toBeVisible();
  await expect(page.locator(".lesson-workspace__option")).toHaveCount(4);
  await expect(hint).toContainText("Press 1–4 to choose");
  await expect(page.getByText(/CSS/).first()).toBeVisible();
});
