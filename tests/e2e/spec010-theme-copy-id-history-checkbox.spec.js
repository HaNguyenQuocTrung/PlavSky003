import { expect, test } from "@playwright/test";

const profile = {
  id: "spec010-student",
  name: "Spec 010 Student",
  email: "spec010-student@example.test",
  role: "Student",
  studentId: "PPSE260321",
};

async function seedWorkspace(page, { history = [], theme = "dark" } = {}) {
  await page.addInitScript(({ profile, history, theme }) => {
    Object.defineProperty(navigator, "clipboard", {
      configurable: true,
      value: { writeText: async () => {} },
    });
    localStorage.setItem("plavsky-ui-preferences", JSON.stringify({
      schemaVersion: 1,
      language: "EN",
      theme,
    }));
    localStorage.setItem("plavsky-demo", JSON.stringify({
      profile,
      authenticated: true,
      accounts: [],
      progress: {},
      xp: 0,
      history,
      quizResults: {},
      preferences: { compact: false, reminders: true },
      parentStudentConnections: [],
      classrooms: [],
      assignments: [],
      assignmentSubmissions: [],
      parentGoals: [],
      questionBank: [],
      feedback: [],
      adminActivity: [],
      teacherRegistrationCodes: [],
    }));
  }, { profile, history, theme });
}

async function setTheme(page, theme) {
  await page.getByRole("banner").getByRole("button", { name: "Settings" }).click();
  await page.getByRole("group", { name: "Appearance" }).getByRole("button", { name: theme === "dark" ? "Dark" : "Light" }).click();
  await expect(page.locator("html")).toHaveAttribute("data-theme", theme);
  await page.getByRole("button", { name: "Done" }).click();
}

async function buttonStyles(button) {
  return button.evaluate((element) => {
    const style = getComputedStyle(element);
    return {
      background: style.backgroundColor,
      border: style.borderTopColor,
      color: style.color,
      width: element.getBoundingClientRect().width,
    };
  });
}

async function contrastRatio(button) {
  return button.evaluate((element) => {
    const channel = (value) => {
      const normalized = value / 255;
      return normalized <= 0.04045 ? normalized / 12.92 : ((normalized + 0.055) / 1.055) ** 2.4;
    };
    const luminance = (color) => {
      let channels = color.match(/-?[\d.]+/g).map(Number);
      if (color.startsWith("oklab(")) {
        const [lightness, a, b] = channels;
        const l = (lightness + 0.3963377774 * a + 0.2158037573 * b) ** 3;
        const m = (lightness - 0.1055613458 * a - 0.0638541728 * b) ** 3;
        const s = (lightness - 0.0894841775 * a - 1.291485548 * b) ** 3;
        channels = [
          4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s,
          -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s,
          -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s,
        ].map((value) => Math.max(0, Math.min(1, value)) * 255);
      } else if (color.startsWith("color(srgb")) {
        channels = channels.slice(0, 3).map((value) => value * 255);
      }
      const [red, green, blue] = channels;
      return 0.2126 * channel(red) + 0.7152 * channel(green) + 0.0722 * channel(blue);
    };
    const style = getComputedStyle(element);
    const foreground = luminance(style.color);
    const background = luminance(style.backgroundColor);
    return { ratio: (Math.max(foreground, background) + 0.05) / (Math.min(foreground, background) + 0.05), foreground: style.color, background: style.backgroundColor };
  });
}

test.describe("Spec 010 theme-adaptive Copy ID controls", () => {
  for (const route of ["/dashboard", "/profile"]) {
    test(`Copy ID remains legible and compact on ${route} in both themes`, async ({ page }) => {
      const errors = [];
      page.on("console", (message) => {
        if (message.type() === "error") errors.push(message.text());
      });
      page.on("pageerror", (error) => errors.push(error.message));
      await seedWorkspace(page);
      await page.goto(route);

      const copyButton = page.getByRole("button", { name: "Copy ID" });
      await expect(copyButton).toBeVisible();
      const dark = await buttonStyles(copyButton);
      expect(dark.width).toBeLessThan(120);
      expect((await contrastRatio(copyButton)).ratio).toBeGreaterThanOrEqual(4.5);
      await copyButton.hover();
      await expect.poll(() => buttonStyles(copyButton).then((styles) => styles.border)).not.toBe(dark.border);
      await copyButton.click();
      await expect(copyButton).toHaveClass(/is-copied/);
      const darkCopied = await buttonStyles(copyButton);
      expect((await contrastRatio(copyButton)).ratio).toBeGreaterThanOrEqual(4.5);

      await setTheme(page, "light");
      const light = await buttonStyles(copyButton);
      expect(light.background).not.toBe(dark.background);
      expect(light.color).not.toBe(dark.color);
      expect(light.border).not.toBe(dark.border);
      expect(light.width).toBeLessThan(120);
      await expect.poll(() => contrastRatio(copyButton).then(({ ratio }) => ratio)).toBeGreaterThanOrEqual(4.5);
      await copyButton.hover();
      await expect.poll(() => buttonStyles(copyButton).then((styles) => styles.background)).not.toBe(light.background);
      await copyButton.click();
      const lightCopied = await buttonStyles(copyButton);
      expect(lightCopied.background).not.toBe(darkCopied.background);
      expect(lightCopied.color).not.toBe(darkCopied.color);
      await expect.poll(() => contrastRatio(copyButton).then(({ ratio }) => ratio)).toBeGreaterThanOrEqual(4.5);
      expect(errors).toEqual([]);
    });
  }
});

test("History checkboxes stay square, aligned and theme-adaptive", async ({ page }) => {
  const errors = [];
  page.on("console", (message) => {
    if (message.type() === "error") errors.push(message.text());
  });
  page.on("pageerror", (error) => errors.push(error.message));
  await seedWorkspace(page, {
    history: [
      { id: 1, label: "Lesson completed", detail: "HTML foundations", date: "2026-11-19T10:00:00.000Z" },
      { id: 2, label: "Quiz completed", detail: "HTML & CSS", date: "2026-11-18T10:00:00.000Z" },
    ],
  });
  await page.goto("/history");

  const checkboxes = page.locator(".history-entry-checkbox");
  await expect(checkboxes).toHaveCount(2);
  const dark = await checkboxes.first().evaluate((element) => {
    const style = getComputedStyle(element);
    const bounds = element.getBoundingClientRect();
    return { width: bounds.width, height: bounds.height, accent: style.accentColor, marginTop: style.marginTop };
  });
  expect(dark.width).toBe(18);
  expect(dark.height).toBe(18);
  expect(dark.marginTop).toBe("3px");
  for (const checkbox of await checkboxes.all()) {
    const bounds = await checkbox.boundingBox();
    expect(bounds.width).toBe(18);
    expect(bounds.height).toBe(18);
  }

  await setTheme(page, "light");
  const light = await checkboxes.first().evaluate((element) => {
    const style = getComputedStyle(element);
    const bounds = element.getBoundingClientRect();
    return { width: bounds.width, height: bounds.height, accent: style.accentColor };
  });
  expect(light.width).toBe(18);
  expect(light.height).toBe(18);
  expect(light.accent).not.toBe(dark.accent);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  expect(errors).toEqual([]);
});

test("light-theme unchecked checkboxes and sign-in branding keep strong contrast", async ({ page }) => {
  const errors = [];
  page.on("console", (message) => {
    if (message.type() === "error") errors.push(message.text());
  });
  page.on("pageerror", (error) => errors.push(error.message));

  const checkboxStyle = async (checkbox) => checkbox.evaluate((element) => {
    const style = getComputedStyle(element);
    return { background: style.backgroundColor, border: style.borderTopColor, width: element.getBoundingClientRect().width, height: element.getBoundingClientRect().height };
  });
  await seedWorkspace(page, {
    theme: "light",
    history: [{ id: 1, label: "Lesson completed", detail: "HTML foundations", date: "2026-11-19T10:00:00.000Z" }],
  });
  await page.goto("/history");
  const historyCheckbox = page.locator(".history-entry-checkbox").first();
  await expect(historyCheckbox).toBeVisible();
  const historyStyle = await checkboxStyle(historyCheckbox);
  expect(historyStyle.background).toBe("rgb(255, 255, 255)");
  expect(historyStyle.width).toBe(18);
  expect(historyStyle.height).toBe(18);
  expect(historyStyle.border).not.toBe("rgb(43, 48, 58)");

  await page.goto("/login");
  const rememberCheckbox = page.getByRole("checkbox", { name: "Save this address" });
  await expect(rememberCheckbox).toBeVisible();
  expect((await checkboxStyle(rememberCheckbox)).background).toBe("rgb(255, 255, 255)");
  const heroLogo = page.locator(".auth-copy .auth-lockup .plavsky-wordmark");
  const logoContrast = await heroLogo.evaluate((element) => {
    const luminance = (color) => {
      const values = color.match(/[\d.]+/g).slice(0, 3).map(Number).map((value) => {
        const channel = value / 255;
        return channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4;
      });
      return values[0] * 0.2126 + values[1] * 0.7152 + values[2] * 0.0722;
    };
    const foreground = getComputedStyle(element).color;
    const background = getComputedStyle(element.closest(".auth-copy")).backgroundColor;
    const a = luminance(foreground);
    const b = luminance(background);
    return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
  });
  expect(logoContrast).toBeGreaterThanOrEqual(4.5);
  const submit = page.getByRole("button", { name: "Sign in to demo →" });
  await expect(submit).toBeDisabled();
  expect((await contrastRatio(submit)).ratio).toBeGreaterThanOrEqual(4.5);

  await seedWorkspace(page, { theme: "light" });
  await page.goto("/dashboard");
  await page.getByRole("banner").getByRole("button", { name: "Settings" }).click();
  const settingsCheckbox = page.locator(".settings-toggle-row input[type='checkbox']");
  await expect(settingsCheckbox).toBeVisible();
  expect((await checkboxStyle(settingsCheckbox)).background).toBe("rgb(255, 255, 255)");
  expect(errors).toEqual([]);
});

test("fresh demo History starts with Coding & Programming activity", async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem("plavsky-ui-preferences", JSON.stringify({ schemaVersion: 1, language: "EN", theme: "light" }));
    localStorage.removeItem("plavsky-demo");
  });
  await page.goto("/history");
  for (const title of ["HTML & CSS Fundamentals", "JavaScript Variables & Functions", "Python Control Flow"]) {
    await expect(page.getByText(title, { exact: true })).toBeVisible();
  }
  for (const title of ["Adding fractions", "Comparing fractions", "Equivalent fractions", "Multiplication and division"]) {
    await expect(page.getByText(title, { exact: true })).toHaveCount(0);
  }
});

test("legacy math demo History is replaced while other saved activity is retained", async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem("plavsky-ui-preferences", JSON.stringify({ schemaVersion: 1, language: "EN", theme: "light" }));
    localStorage.setItem("plavsky-demo", JSON.stringify({
      profile: { id: "legacy-seed-student", name: "Legacy Demo", email: "legacy@example.test", role: "Student" },
      history: [
        { id: 1, label: "Lesson completed", detail: "Adding fractions", date: "2026-11-19T10:00:00.000Z" },
        { id: 2, label: "Lesson completed", detail: "Personal coding practice", date: "2026-11-18T10:00:00.000Z" },
        { id: 3, label: "Quiz completed", detail: "Comparing fractions", date: "2026-11-17T10:00:00.000Z" },
      ],
    }));
  });
  await page.goto("/history");
  for (const title of ["HTML & CSS Fundamentals", "JavaScript Variables & Functions", "Python Control Flow", "Personal coding practice"]) {
    await expect(page.getByText(title, { exact: true })).toBeVisible();
  }
  await expect(page.getByText("Adding fractions", { exact: true })).toHaveCount(0);
  await expect(page.getByText("Comparing fractions", { exact: true })).toHaveCount(0);
});
