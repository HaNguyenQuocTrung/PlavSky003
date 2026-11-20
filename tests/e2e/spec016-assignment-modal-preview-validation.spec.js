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

const teacher = {
  id: "spec016-teacher",
  name: "Taylor Teacher",
  email: "spec016.teacher@example.test",
  role: "Teacher",
};

function question(index) {
  return {
    id: `spec016-question-${index}`,
    type: "Multiple Choice",
    question: `What is ${index} + ${index}?`,
    choices: ["1", "2", "3", "4"],
    correctAnswer: "4",
    explanation: "A seeded question for the modal regression test.",
    subject: "Mathematics",
    level: "Beginner",
    topic: "Addition",
    difficulty: "Easy",
    tags: [],
    creator: { email: teacher.email, name: teacher.name },
    createdAt: "2026-11-01T00:00:00.000Z",
    updatedAt: "2026-11-01T00:00:00.000Z",
    archived: false,
    archivedAt: null,
  };
}

async function seedTeacher(page, { language = "EN", theme = "dark", questionCount = 10 } = {}) {
  await page.addInitScript(({ profile, selectedLanguage, selectedTheme, bank }) => {
    localStorage.setItem("plavsky-ui-preferences", JSON.stringify({
      schemaVersion: 1, language: selectedLanguage, theme: selectedTheme,
    }));
    localStorage.setItem("plavsky-demo", JSON.stringify({
      profile, authenticated: true, accounts: [], progress: {}, xp: 0,
      history: [], quizResults: {}, preferences: { compact: false, reminders: true },
      classrooms: [{
        id: "spec016-class", teacherEmail: profile.email,
        name: "Spec 016 Mathematics", subject: "Mathematics", gradeLevel: "6",
        description: "Assignment modal regression class", status: "active",
        createdAt: "2026-11-01T00:00:00.000Z", members: [], joinRequests: [], invitations: [],
      }],
      questionBank: bank, assignments: [], assignmentSubmissions: [],
      parentStudentConnections: [], teacherRegistrationCodes: [], feedback: [],
      parentGoals: [], adminActivity: [],
    }));
  }, {
    profile: teacher, selectedLanguage: language, selectedTheme: theme,
    bank: Array.from({ length: questionCount }, (_, index) => question(index + 1)),
  });
}

async function createPublishedAssignment(page) {
  await page.goto("/assignments");
  await page.getByRole("button", { name: "Create assignment" }).click();
  const dialog = page.getByRole("dialog", { name: "Create assignment draft" });
  await dialog.getByRole("combobox", { name: "Class" }).selectOption("spec016-class");
  await dialog.getByLabel("Assignment title").fill("Spec 016 published assignment");
  await dialog.getByLabel("Instructions").fill("Complete the selected mathematics questions.");
  await dialog.locator(".assignment-question-row input[type='checkbox']").first().check();
  await dialog.getByRole("button", { name: "Save draft" }).click();
  await expect(page.getByRole("status")).toContainText("Draft saved.");
  await dialog.getByRole("button", { name: "Cancel" }).click();
  page.once("dialog", (nativeDialog) => nativeDialog.accept());
  const card = page.locator(".assignment-card").filter({ hasText: "Spec 016 published assignment" });
  await card.getByRole("button", { name: "Publish" }).click();
  await expect(card.getByRole("link", { name: "Review submissions" })).toBeVisible();
  return card;
}

for (const theme of ["light", "dark"]) {
  test(`Archive, Edit and Review submissions use identical secondary text contrast in ${theme} theme`, async ({ page }) => {
    await seedTeacher(page, { theme, questionCount: 1 });
    const card = await createPublishedAssignment(page);
    const colors = await Promise.all([
      card.getByRole("button", { name: "Archive" }),
      card.getByRole("button", { name: "Edit" }),
      card.getByRole("link", { name: "Review submissions" }),
    ].map((button) => button.evaluate((element) => getComputedStyle(element).color)));
    expect(new Set(colors).size, `${theme} theme button text colors`).toBe(1);
  });
}

test("Edit assignment header stays pinned and preview summary is separated from bordered question cards", async ({ page }) => {
  await seedTeacher(page, { questionCount: 10 });
  const card = await createPublishedAssignment(page);
  await card.getByRole("button", { name: "Edit" }).click();
  const dialog = page.getByRole("dialog", { name: "Edit assignment" });
  const header = dialog.locator(".editor-modal-header");
  await expect(header).toBeVisible();
  const modal = dialog.locator(".editor-modal-window");
  const initialHeaderY = (await header.boundingBox()).y;
  await modal.evaluate((element) => { element.scrollTop = element.scrollHeight; });
  await expect.poll(async () => {
    const headerBox = await header.boundingBox();
    return headerBox && Math.abs(headerBox.y - initialHeaderY) < 2;
  }).toBe(true);
  await expect(header.getByRole("heading", { name: "Edit assignment" })).toBeVisible();

  const preview = dialog.locator(".assignment-preview");
  await expect(preview.getByText("PREVIEW BEFORE PUBLISHING", { exact: true })).toBeVisible();
  const summary = preview.locator(".assignment-preview-summary");
  const cards = preview.locator(".assignment-preview-question");
  await expect(summary).toBeVisible();
  await expect(cards).toHaveCount(1);
  const summaryBorder = await summary.evaluate((element) => getComputedStyle(element).borderTopWidth);
  const cardStyles = await cards.first().evaluate((element) => ({
    border: getComputedStyle(element).borderTopWidth,
    radius: getComputedStyle(element).borderTopLeftRadius,
    padding: getComputedStyle(element).paddingTop,
  }));
  expect(summaryBorder).toBe("1px");
  expect(cardStyles).toEqual({ border: "1px", radius: "10px", padding: "14px" });
});

for (const language of ["EN", "VI"]) {
  test(`multiple-choice duplicate options are blocked with localized ${language} validation`, async ({ page }) => {
    await seedTeacher(page, { language, questionCount: 0 });
    await page.goto("/question-bank");
    await page.getByRole("button", { name: language === "VI" ? "Tạo câu hỏi" : "Create question" }).click();
    const dialog = page.getByRole("dialog", { name: language === "VI" ? "Tạo câu hỏi" : "Create a question" });
    await dialog.getByLabel(language === "VI" ? "Môn học hoặc ngôn ngữ lập trình" : "Subject or programming language").fill("Mathematics");
    await dialog.getByLabel(language === "VI" ? "Chủ đề" : "Topic").fill("Numbers");
    await dialog.getByLabel(language === "VI" ? "Nội dung câu hỏi" : "Question text").fill("Choose the number one.");
    for (const [index, value] of ["1", "2", "3", " 1 "].entries()) {
      await dialog.getByLabel(new RegExp(`${language === "VI" ? "Lựa chọn" : "Option"} ${index + 1}`)).fill(value);
    }
    await dialog.getByRole("button", { name: language === "VI" ? "Lưu câu hỏi" : "Save question" }).click();
    await expect(dialog.getByRole("alert")).toHaveText(language === "VI"
      ? "Các lựa chọn trắc nghiệm phải khác nhau. Vui lòng xóa lựa chọn trùng lặp trước khi lưu."
      : "Multiple-choice options must be unique. Remove duplicate options before saving.");
    await expect(dialog).toBeVisible();
  });
}
