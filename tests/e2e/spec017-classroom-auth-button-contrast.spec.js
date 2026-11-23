import { expect, test } from "@playwright/test";

async function seedRole(page, role, theme) {
  await page.addInitScript(({ role, theme }) => {
    if (sessionStorage.getItem("spec017-seeded")) return;
    sessionStorage.setItem("spec017-seeded", "1");
    const email = `spec017-${role.toLowerCase()}@example.test`;
    const profile = { id: `spec017-${role.toLowerCase()}`, name: `Spec ${role}`, email, role,
      ...(role === "Student" ? { studentId: "PPSE260017" } : {}) };
    const classrooms = role === "Teacher" ? [{
      id: "spec017-classroom", teacherEmail: email, name: "Original classroom",
      subject: "Mathematics", gradeLevel: "Grade 8", description: "Original description",
      status: "active", members: [], joinRequests: [], invitations: [],
    }] : [];
    localStorage.setItem("plavsky-ui-preferences", JSON.stringify({ schemaVersion: 1, language: "EN", theme }));
    localStorage.setItem("plavsky-demo", JSON.stringify({ profile, authenticated: true, accounts: [],
      progress: {}, xp: 0, history: [], quizResults: {}, preferences: { compact: false, reminders: true },
      classrooms, assignments: [], assignmentSubmissions: [], parentStudentConnections: [],
      parentGoals: [], questionBank: [], feedback: [], adminActivity: [], teacherRegistrationCodes: [],
    }));
    localStorage.setItem("plavsky-classrooms", JSON.stringify(classrooms));
  }, { role, theme });
}

test("Teacher can edit and persist classroom details and status", async ({ page }) => {
  await seedRole(page, "Teacher", "light");
  await page.goto("/classrooms");
  await page.getByRole("button", { name: "Edit", exact: true }).click();
  const dialog = page.getByRole("dialog", { name: "Edit classroom" });
  await expect(dialog).toBeVisible();
  const layers = await dialog.evaluate((element) => ({ modal: Number(getComputedStyle(document.querySelector(".classroom-modal-backdrop")).zIndex), navbar: Number(getComputedStyle(document.querySelector(".topbar")).zIndex) }));
  expect(layers.modal).toBeGreaterThan(layers.navbar);
  await dialog.getByLabel("Class name").fill("Updated classroom");
  await dialog.getByLabel("Description").fill("Updated classroom description");
  await dialog.getByLabel("Classroom status").selectOption("active");
  await dialog.getByRole("button", { name: "Save changes" }).click();
  await expect(page.locator(".classroom-save-confirmation")).toContainText("Classroom updated successfully.");
  await expect(page.getByRole("heading", { name: "Updated classroom" })).toBeVisible();
  await expect.poll(async () => page.evaluate(() => {
    const records = JSON.parse(localStorage.getItem("plavsky-classrooms") || "[]");
    return records.find((item) => item.id === "spec017-classroom")?.name;
  }), { timeout: 5000 }).toBe("Updated classroom");
  await page.reload();
  await expect(page.getByRole("heading", { name: "Updated classroom" })).toBeVisible();
  await expect(page.getByText("Updated classroom description")).toBeVisible();
  const stored = await page.evaluate(() => JSON.parse(localStorage.getItem("plavsky-classrooms")));
  expect(stored[0]).toMatchObject({ name: "Updated classroom", description: "Updated classroom description", status: "active" });
});

test("Public navigation contains Sign up and Start learning but no Sign in", async ({ page }) => {
  await page.goto("/");
  const actions = page.locator(".public-header .header-actions");
  await expect(actions.getByRole("link", { name: "Sign up", exact: true })).toHaveAttribute("href", "/register");
  await expect(actions.getByRole("link", { name: "Start learning", exact: true })).toBeVisible();
  await expect(actions.getByRole("link", { name: "Sign in", exact: true })).toHaveCount(0);
});

test("Password requirements are exclusive to registration", async ({ page }) => {
  await page.goto("/register");
  await page.getByRole("textbox", { name: "Password", exact: true }).fill("short");
  await expect(page.getByText("Password requirements", { exact: true })).toBeVisible();
  await page.goto("/login");
  await expect(page.getByText("Password requirements", { exact: true })).toHaveCount(0);
});

async function auditVisibleButtonContrast(page) {
  return page.locator("button:visible, a.button:visible, [role='button']:visible").evaluateAll((elements) => {
    const rgb = (value) => {
      const match = value.match(/rgba?\(([^)]+)\)/);
      if (!match) return null;
      const parts = match[1].split(",").map((part) => Number.parseFloat(part.trim()));
      return [parts[0], parts[1], parts[2], parts.length > 3 ? parts[3] : 1];
    };
    const composite = (foreground, background) => {
      const alpha = foreground[3];
      return [0, 1, 2].map((index) => foreground[index] * alpha + background[index] * (1 - alpha)).concat(1);
    };
    const luminance = (color) => {
      const channels = color.slice(0, 3).map((value) => {
        const channel = value / 255;
        return channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4;
      });
      return channels[0] * 0.2126 + channels[1] * 0.7152 + channels[2] * 0.0722;
    };
    return elements.map((element) => {
      const style = getComputedStyle(element);
      let background = rgb(style.backgroundColor);
      let parent = element.parentElement;
      while ((!background || background[3] < 1) && parent) {
        const candidate = rgb(getComputedStyle(parent).backgroundColor);
        if (candidate) background = background ? composite(background, candidate) : candidate;
        parent = parent.parentElement;
      }
      background ||= [255, 255, 255, 1];
      const foreground = rgb(style.color) || [15, 23, 42, 1];
      const visibleBackground = background.slice(0, 3);
      const visibleForeground = composite(foreground, visibleBackground);
      const light = Math.max(luminance(visibleForeground), luminance(visibleBackground));
      const dark = Math.min(luminance(visibleForeground), luminance(visibleBackground));
      return { label: (element.innerText || element.getAttribute("aria-label") || element.className || element.tagName).trim().slice(0, 70), ratio: (light + 0.05) / (dark + 0.05), foreground: style.color, background: style.backgroundColor };
    });
  });
}

const workspaceRoutes = [
  ["Student", "/learning-paths"],
  ["Teacher", "/classrooms"],
  ["Parent", "/parent/progress"],
  ["Admin", "/admin/accounts"],
];

for (const [role, route] of workspaceRoutes) {
  for (const theme of ["light", "dark"]) {
    test(`${role} visible buttons meet WCAG AA contrast in ${theme} mode`, async ({ page }) => {
      const errors = [];
      page.on("console", (message) => { if (message.type() === "error") errors.push(message.text()); });
      page.on("pageerror", (error) => errors.push(error.message));
      await seedRole(page, role, theme);
      await page.goto(route);
      await expect(page.locator(".app-shell")).toBeVisible();
      const results = await auditVisibleButtonContrast(page);
      const failures = results.filter((item) => item.ratio < 4.5);
      expect(failures, `${role} ${theme} button contrast failures: ${JSON.stringify(failures)}`).toEqual([]);
      expect(errors).toEqual([]);
    });
  }
}

for (const route of ["/", "/about", "/contact", "/login", "/register"]) {
  test(`Public visible buttons meet WCAG AA contrast on ${route}`, async ({ page }) => {
    await page.goto(route);
    const results = await auditVisibleButtonContrast(page);
    const failures = results.filter((item) => item.ratio < 4.5);
    expect(failures, `${route} button contrast failures: ${JSON.stringify(failures)}`).toEqual([]);
  });
}
