import { expect, test } from "@playwright/test";


function rgbChannels(value: string): number[] {
  const channels = value.match(/[\d.]+/g)?.slice(0, 3).map(Number);
  if (!channels || channels.length !== 3) throw new Error(`Unsupported computed color: ${value}`);
  return channels.map((channel) => {
    const normalized = channel / 255;
    return normalized <= 0.04045 ? normalized / 12.92 : ((normalized + 0.055) / 1.055) ** 2.4;
  });
}

function contrastRatio(foreground: string, background: string): number {
  const luminance = (color: string) => {
    const [red, green, blue] = rgbChannels(color);
    return 0.2126 * red + 0.7152 * green + 0.0722 * blue;
  };
  const first = luminance(foreground);
  const second = luminance(background);
  return (Math.max(first, second) + 0.05) / (Math.min(first, second) + 0.05);
}

const student = {
  id: "student-flows-e2e",
  name: "Sam Student",
  email: "student-flows@example.test",
  role: "Student",
  studentId: "PPSE260321",
};

async function seedStudentAssignmentAndNotifications(page: import("@playwright/test").Page) {
  const classroom = {
    id: "student-flows-class",
    teacherEmail: "teacher-flows@example.test",
    name: "Web Development Foundations",
    subject: "Programming",
    gradeLevel: "Beginner",
    description: "Student E2E classroom",
    status: "active",
    members: [student.email],
    joinRequests: [],
    invitations: [],
  };
  const question = {
    id: "student-flows-question",
    type: "Short Answer",
    question: "What does the HTML main element represent?",
    choices: [],
    correctAnswer: "The primary content of the page",
    explanation: "The main element contains the primary content of a document.",
    subject: "Programming",
    level: "Beginner",
    topic: "HTML semantics",
    difficulty: "Easy",
    tags: ["html", "semantics"],
    creator: { email: classroom.teacherEmail, name: "Taylor Teacher" },
    createdAt: "2026-11-01T00:00:00.000Z",
    updatedAt: "2026-11-01T00:00:00.000Z",
    archived: false,
  };
  const assignment = {
    id: "student-flows-assignment",
    teacherEmail: classroom.teacherEmail,
    classId: classroom.id,
    className: classroom.name,
    title: "HTML semantics checkpoint",
    instructions: "Answer the question below.",
    questions: [{ ...question, questionId: question.id, points: 2 }],
    totalPoints: 2,
    startDate: "2026-11-01T00:00:00.000Z",
    dueDate: "2026-12-31T00:00:00.000Z",
    allowLateSubmissions: false,
    status: "published",
    createdAt: "2026-11-01T00:00:00.000Z",
    updatedAt: "2026-11-01T00:00:00.000Z",
    publishedAt: "2026-11-01T00:00:00.000Z",
    archivedAt: null,
  };

  await page.addInitScript(({ classroomData, questionData, assignmentData, email }) => {
    const demo = JSON.parse(localStorage.getItem("plavsky-demo") || "{}");
    const currentEmail = demo.profile?.email || email;
    classroomData.members = [currentEmail];
    demo.classrooms = [classroomData];
    demo.questionBank = [questionData];
    demo.assignments = [assignmentData];
    demo.assignmentSubmissions = [];
    localStorage.setItem("plavsky-demo", JSON.stringify(demo));
    localStorage.setItem("plavsky-classrooms", JSON.stringify([classroomData]));
    localStorage.setItem("plavsky-notifications", JSON.stringify([
      {
        id: "student-flows-notification",
        userId: currentEmail,
        role: "Student",
        type: "assignment",
        title: { en: "New assignment", vi: "Bài tập mới" },
        body: { en: "HTML semantics checkpoint is ready.", vi: "Bài tập HTML semantics checkpoint đã sẵn sàng." },
        route: "/assignments",
        createdAt: new Date().toISOString(),
        readAt: null,
      },
    ]));
  }, {
    classroomData: classroom,
    questionData: question,
    assignmentData: assignment,
    email: student.email,
  });
}

test("@student can browse programming courses and open a rendered lesson with code", async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== "student", "Student curriculum coverage uses the student storageState project");

  await page.goto("/learning-paths");
  await expect(page.locator("main h1").first()).toBeVisible();
  const domainGroups = page.locator("details.curriculum-domain-group");
  for (let index = 0; index < await domainGroups.count(); index += 1) {
    const group = domainGroups.nth(index);
    if (!(await group.evaluate((element) => (element as HTMLDetailsElement).open))) {
      await group.locator("summary").first().click();
    }
    await expect(group).toHaveJSProperty("open", true);
  }
  await expect(page.locator("main h1").first()).toBeVisible();
  await expect(page.getByText("HTML & CSS Fundamentals", { exact: true })).toBeVisible();
  await expect(page.getByText("JavaScript Fundamentals", { exact: true })).toBeVisible();
  await expect(page.getByText("Programming Logic & Problem Solving", { exact: true })).toBeVisible();
  await expect(page.getByText("Python Fundamentals", { exact: true })).toBeVisible();
  await expect(page.getByText("Java Fundamentals", { exact: true })).toBeVisible();

  const htmlCourse = page.locator(".curriculum-accordion").filter({ hasText: "HTML & CSS Fundamentals" }).first();
  await htmlCourse.locator("summary").click();
  await htmlCourse.getByRole("link", { name: /The structure of a webpage/ }).click();
  await expect(page).toHaveURL(/\/learning-paths\/html-css\/lessons\/html-foundations$/);
  await expect(page.getByRole("heading", { name: "Which element represents the main content of a page?" })).toBeVisible();
  await expect(page.locator(".lesson-workspace__option").first()).toBeVisible();
  await expect(page.locator(".lesson-page pre, .lesson-page code").filter({ hasText: "<main>" }).first()).toBeVisible();
  const codeExercise = page.getByRole("region", { name: "Code exercise workspace" });
  await expect(codeExercise).toBeVisible();
  await expect(codeExercise.getByTitle("HTML and CSS preview")).toHaveAttribute("sandbox", "");

  await page.locator(".lesson-workspace__option").first().click();
  await expect(page.locator(".lesson-workspace__option").first()).toHaveAttribute("aria-pressed", "true");
  await page.getByRole("button", { name: "SUBMIT [Enter]" }).click();
  await expect(page.locator(".lesson-feedback")).toBeVisible();
});

test("@student can start, save, and submit a published class assignment", async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== "student", "Student assignment coverage uses the student storageState project");
  await seedStudentAssignmentAndNotifications(page);

  await page.goto("/assignments");
  const assignmentCard = page.locator(".assignment-card").filter({ hasText: "HTML semantics checkpoint" });
  await expect(assignmentCard).toBeVisible();
  await assignmentCard.getByRole("link", { name: "Open assignment" }).click();
  await expect(page.getByRole("heading", { name: "HTML semantics checkpoint" })).toBeVisible();
  await page.getByRole("button", { name: "Start assignment" }).click();
  await expect(page.getByRole("status")).toContainText("Assignment started");
  await page.getByLabel("Your answer").fill("The primary content of the page");
  await page.getByRole("button", { name: "Save progress" }).click();
  await expect(page.getByRole("status")).toContainText("Progress saved.");

  page.once("dialog", (dialog) => dialog.accept());
  await page.getByRole("button", { name: "Submit assignment" }).click();
  await expect(page.getByRole("heading", { name: "Submission received" })).toBeVisible();
});

test("@student can open an assignment notification and mark it as read", async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== "student", "Student notification coverage uses the student storageState project");
  await seedStudentAssignmentAndNotifications(page);

  await page.goto("/dashboard");
  const bell = page.getByRole("button", { name: /Notifications, 1 unread/ });
  await expect(bell).toBeVisible();
  await bell.click();
  const notifications = page.getByRole("dialog", { name: "Notifications" });
  const notification = notifications.getByRole("button", { name: /New assignment/ });
  await expect(notification).toBeVisible();
  await notification.click();

  await expect(page).toHaveURL(/\/assignments$/);
  await expect(page.getByRole("heading", { name: "Assignments", exact: true })).toBeVisible();
  await expect.poll(() => page.evaluate(() => {
    const items = JSON.parse(localStorage.getItem("plavsky-notifications") || "[]");
    return items.find((item) => item.id === "student-flows-notification")?.readAt;
  })).not.toBeNull();
});


test("@student Light Mode Knowledge Check submission keeps answer contrast accessible", async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== "student", "Knowledge Check coverage uses the student storageState project");
  await page.addInitScript(() => {
    localStorage.setItem("plavsky-ui-preferences", JSON.stringify({ schemaVersion: 1, theme: "light", language: "EN" }));
  });
  await page.goto("/learning-paths/html-css/lessons/responsive-css");
  await expect(page.locator("html")).toHaveAttribute("data-theme", "light");
  await expect(page.getByRole("heading", { name: "What does a max-width media query target?" })).toBeVisible();
  const correctOption = page.locator(".lesson-workspace__option").first();
  await correctOption.click();
  await page.getByRole("button", { name: "SUBMIT [Enter]" }).click();
  await expect(page.locator(".lesson-feedback")).toContainText("Correct answer");
  await expect(correctOption.locator(".option-result")).toHaveText("CORRECT");
  const colors = await correctOption.evaluate((element) => {
    const option = getComputedStyle(element);
    const result = getComputedStyle(element.querySelector(".option-result") as HTMLElement);
    return { background: option.backgroundColor, foreground: option.color, result: result.color };
  });
  const backgroundChannels = colors.background.match(/[\d.]+/g)?.slice(0, 3).map(Number) || [];
  expect(backgroundChannels, `Light Mode option background: ${colors.background}`).toHaveLength(3);
  expect(backgroundChannels.reduce((sum, channel) => sum + channel, 0) / 3, "answer card should retain a light surface").toBeGreaterThan(200);
  expect(contrastRatio(colors.foreground, colors.background), "answer text contrast").toBeGreaterThanOrEqual(4.5);
  expect(contrastRatio(colors.result, colors.background), "correct-answer green label contrast").toBeGreaterThanOrEqual(4.5);
  const greenChannels = colors.result.match(/[\d.]+/g)?.slice(0, 3).map(Number) || [];
  expect(greenChannels[1], "correct-answer label should use green styling").toBeGreaterThan(greenChannels[0]);
  expect(greenChannels[1]).toBeGreaterThan(greenChannels[2]);
});


for (const language of ["EN", "VI"] as const) {
  test(`@student Light Mode quiz catalog stays readable through answer submission (${language})`, async ({ page }, testInfo) => {
    test.skip(testInfo.project.name !== "student", "Quiz contrast coverage uses the student storageState project");
  const errors: string[] = [];
  page.on("console", (message) => { if (message.type() === "error") errors.push(message.text()); });
  page.on("pageerror", (error) => errors.push(error.message));
  await page.addInitScript((selectedLanguage) => {
    localStorage.setItem("plavsky-ui-preferences", JSON.stringify({ schemaVersion: 1, theme: "light", language: selectedLanguage }));
  }, language);
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/quizzes");
  await expect(page.locator("html")).toHaveAttribute("data-theme", "light");
  const filterGroup = page.getByRole("group", { name: language === "VI" ? "Lọc bài kiểm tra theo chủ đề" : "Filter quizzes by topic" });
  await expect(filterGroup).toBeVisible();
  const allTopics = filterGroup.getByRole("button", { name: language === "VI" ? "Tất cả chủ đề" : "All topics" });
  await expect(allTopics).toHaveAttribute("aria-pressed", "true");
  const filterColors = await allTopics.evaluate((element) => ({ background: getComputedStyle(element).backgroundColor, foreground: getComputedStyle(element).color }));
  const filterSurface = filterColors.background.match(/[\d.]+/g)?.slice(0, 3).map(Number) || [];
  expect(filterSurface.reduce((sum, channel) => sum + channel, 0) / 3, "active topic filter should have a light surface").toBeGreaterThan(200);
  expect(contrastRatio(filterColors.foreground, filterColors.background), "active topic filter contrast").toBeGreaterThanOrEqual(4.5);
  const allQuizCount = await page.locator(".quiz-row").count();
  const webDevelopment = filterGroup.getByRole("button", { name: language === "VI" ? "Phát triển web" : "Web Development" });
  await webDevelopment.click();
  await expect(webDevelopment).toHaveAttribute("aria-pressed", "true");
  const activeFilterColors = await webDevelopment.evaluate((element) => ({ background: getComputedStyle(element).backgroundColor, foreground: getComputedStyle(element).color }));
  const activeFilterSurface = activeFilterColors.background.match(/[\d.]+/g)?.slice(0, 3).map(Number) || [];
  expect(activeFilterSurface.reduce((sum, channel) => sum + channel, 0) / 3, "selected topic filter should have a light surface").toBeGreaterThan(200);
  expect(contrastRatio(activeFilterColors.foreground, activeFilterColors.background), "selected topic filter contrast").toBeGreaterThanOrEqual(4.5);
  const filteredQuizCount = await page.locator(".quiz-row").count();
  expect(filteredQuizCount).toBeGreaterThan(0);
  expect(filteredQuizCount).toBeLessThan(allQuizCount);
  await allTopics.click();
  await expect(page.locator(".quiz-row")).toHaveCount(allQuizCount);
  const quizCard = page.locator(".quiz-row").first();
  await expect(quizCard).toBeVisible();
  const catalogColors = await quizCard.evaluate((element) => {
    const style = getComputedStyle(element);
    const heading = getComputedStyle(element.querySelector("h2") as HTMLElement);
    return { background: style.backgroundColor, foreground: heading.color };
  });
  const catalogSurface = catalogColors.background.match(/[\d.]+/g)?.slice(0, 3).map(Number) || [];
  expect(catalogSurface.reduce((sum, channel) => sum + channel, 0) / 3, "quiz catalog card should have a light surface").toBeGreaterThan(200);
  expect(contrastRatio(catalogColors.foreground, catalogColors.background), "quiz catalog heading contrast").toBeGreaterThanOrEqual(4.5);

  await quizCard.getByRole("link", { name: language === "VI" ? /Bắt đầu/ : /Start quiz/ }).click();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "light");
  const firstOption = page.locator(".lesson-workspace__option").first();
  await expect(firstOption).toBeVisible();
  const answerColors = await firstOption.evaluate((element) => {
    const style = getComputedStyle(element);
    return { background: style.backgroundColor, foreground: style.color };
  });
  const answerSurface = answerColors.background.match(/[\d.]+/g)?.slice(0, 3).map(Number) || [];
  expect(answerSurface.reduce((sum, channel) => sum + channel, 0) / 3, "quiz answer should have a light surface").toBeGreaterThan(200);
  expect(contrastRatio(answerColors.foreground, answerColors.background), "quiz answer text contrast").toBeGreaterThanOrEqual(4.5);
  await firstOption.hover();
  const hoverColors = await firstOption.evaluate((element) => ({ background: getComputedStyle(element).backgroundColor, foreground: getComputedStyle(element).color }));
  expect(contrastRatio(hoverColors.foreground, hoverColors.background), "quiz answer hover contrast").toBeGreaterThanOrEqual(4.5);

  while (await page.locator(".lesson-workspace__submit").count()) {
    const selected = page.locator(".lesson-workspace__option").first();
    await selected.click();
    if (await selected.getAttribute("aria-pressed") === "true") {
      const selectedColors = await selected.evaluate((element) => ({ background: getComputedStyle(element).backgroundColor, foreground: getComputedStyle(element).color }));
      expect(contrastRatio(selectedColors.foreground, selectedColors.background), "selected quiz answer contrast").toBeGreaterThanOrEqual(4.5);
    }
    const submit = page.locator(".lesson-workspace__submit");
    const label = await submit.innerText();
    await submit.click();
    if (label.includes("SUBMIT QUIZ")) break;
  }
  await expect(page).toHaveURL(/\/quizzes\/[^/]+\/result$/);
  await expect(page.locator(".score-card h1")).toBeVisible();
  await expect(page.getByRole("heading", { name: "Answer review" })).toBeVisible();
  const resultColors = await page.locator(".score-card").evaluate((element) => {
    const surface = getComputedStyle(element);
    const heading = getComputedStyle(element.querySelector("h1") as HTMLElement);
    return { background: surface.backgroundColor, foreground: heading.color };
  });
  const resultSurface = resultColors.background.match(/[\d.]+/g)?.slice(0, 3).map(Number) || [];
  expect(resultSurface.reduce((sum, channel) => sum + channel, 0) / 3, "quiz result score should have a light surface").toBeGreaterThan(200);
  expect(contrastRatio(resultColors.foreground, resultColors.background), "quiz result score contrast").toBeGreaterThanOrEqual(4.5);
  const correctReview = page.locator(".review-list .review.correct-review").first();
  const incorrectReview = page.locator(".review-list .review:not(.correct-review)").first();
  await expect(correctReview).toBeVisible();
  await expect(incorrectReview).toBeVisible();
  for (const [label, reviewCard] of [["correct answer", correctReview], ["incorrect answer", incorrectReview]] as const) {
    const reviewColors = await reviewCard.evaluate((element) => {
      const surface = getComputedStyle(element);
      const text = getComputedStyle(element.querySelector("b") as HTMLElement);
      return { background: surface.backgroundColor, foreground: text.color };
    });
    const reviewSurface = reviewColors.background.match(/[\d.]+/g)?.slice(0, 3).map(Number) || [];
    expect(reviewSurface.reduce((sum, channel) => sum + channel, 0) / 3, `${label} explanation should have a light surface`).toBeGreaterThan(200);
    expect(contrastRatio(reviewColors.foreground, reviewColors.background), `${label} explanation text contrast`).toBeGreaterThanOrEqual(4.5);
  }
  expect(errors, "Light Mode quiz flow browser errors").toEqual([]);
  });
}
