import { expect, test, type Page } from "@playwright/test";

const teacher = {
  id: "teacher-flows-e2e",
  name: "Taylor Teacher",
  email: "teacher-flows@example.test",
  role: "Teacher",
};

function question(index: number) {
  return {
    id: `teacher-flows-question-${index}`,
    type: "Short Answer",
    question: `Explain programming concept ${index}.`,
    choices: [],
    correctAnswer: "A clear explanation",
    explanation: "Seeded teacher E2E question.",
    subject: "Programming",
    level: "Beginner",
    topic: "Foundations",
    difficulty: "Easy",
    tags: ["programming"],
    creator: { email: teacher.email, name: teacher.name },
    createdAt: "2026-11-01T00:00:00.000Z",
    updatedAt: "2026-11-01T00:00:00.000Z",
    archived: false,
    archivedAt: null,
  };
}

async function seedTeacher(page: Page, options: { withSubmission?: boolean; withNotifications?: boolean; language?: "EN" | "VI" } = {}) {
  const studentEmail = "teacher-flows-student@example.test";
  const classroom = {
    id: "teacher-flows-class",
    teacherEmail: teacher.email,
    name: "Teacher E2E Programming",
    subject: "Programming",
    gradeLevel: "Beginner",
    description: "Seeded teacher workspace classroom",
    status: "active",
    members: options.withSubmission ? [studentEmail] : [],
    joinRequests: [],
    invitations: [],
  };
  const questions = [question(1), question(2)];
  const assignments = options.withSubmission ? [{
    id: "teacher-flows-published-assignment",
    teacherEmail: teacher.email,
    classId: classroom.id,
    className: classroom.name,
    title: "Teacher KPI assignment",
    instructions: "Explain the selected programming concept.",
    questions: [{ ...questions[0], questionId: questions[0].id, points: 2 }],
    totalPoints: 2,
    startDate: "2026-11-01T00:00:00.000Z",
    dueDate: "2026-12-01T00:00:00.000Z",
    allowLateSubmissions: false,
    status: "published",
    createdAt: "2026-11-01T00:00:00.000Z",
    updatedAt: "2026-11-01T00:00:00.000Z",
    publishedAt: "2026-11-01T00:00:00.000Z",
    archivedAt: null,
  }] : [];
  const assignmentSubmissions = options.withSubmission ? [{
    id: `teacher-flows-published-assignment:${studentEmail}`,
    assignmentId: "teacher-flows-published-assignment",
    studentEmail,
    studentName: "Sam Student",
    status: "submitted",
    answers: { [questions[0].id]: "The student explains the concept with a concrete example." },
    questionSnapshots: [{ ...questions[0], questionId: questions[0].id, points: 2 }],
    autoScore: 0,
    score: null,
    totalPoints: 2,
    feedback: "",
    manualGrades: {},
    startedAt: "2026-11-19T10:00:00.000Z",
    updatedAt: "2026-11-20T08:00:00.000Z",
    submittedAt: "2026-11-20T08:00:00.000Z",
    gradedAt: null,
  }] : [];

  await page.addInitScript(({ profile, classrooms, questions: questionData, assignments: assignmentData, submissions, withNotifications, language }) => {
    localStorage.setItem("plavsky-ui-preferences", JSON.stringify({ schemaVersion: 1, theme: "dark", language }));
    localStorage.setItem("plavsky-demo", JSON.stringify({
      profile,
      authenticated: true,
      accounts: [{
        email: "teacher-flows-student@example.test",
        role: "Student",
        profile: { id: "teacher-flows-invited-student", name: "Sam Student", email: "teacher-flows-student@example.test", role: "Student", studentId: "PPSE260321", enrollmentYear: "2026", learningFocus: "Programming" },
        status: "active",
        progress: {},
        xp: 0,
        history: [],
        quizResults: {},
        preferences: { compact: false, reminders: true },
      }],
      progress: {},
      xp: 0,
      history: [],
      quizResults: {},
      preferences: { compact: false, reminders: true },
      classrooms,
      questionBank: questionData,
      assignments: assignmentData,
      assignmentSubmissions: submissions,
      parentStudentConnections: [],
      parentGoals: [],
      teacherRegistrationCodes: [],
      feedback: [],
      adminActivity: [],
    }));
    localStorage.setItem("plavsky-classrooms", JSON.stringify(classrooms));
    localStorage.setItem("plavsky-notifications", JSON.stringify([]));
    if (withNotifications) {
      localStorage.setItem("plavsky-notifications", JSON.stringify([
        {
          id: "teacher-flows-unread-submission",
          userId: profile.email,
          role: "Teacher",
          type: "submitted",
          title: { en: "Assignment submitted", vi: "Đã nộp bài" },
          body: { en: "Sam Student submitted Teacher KPI assignment.", vi: "Sam Student đã nộp bài tập." },
          route: "/assignments",
          createdAt: new Date().toISOString(),
          readAt: null,
        },
        {
          id: "teacher-flows-unread-classroom",
          userId: profile.email,
          role: "Teacher",
          type: "classroom",
          title: { en: "Classroom activity", vi: "Hoạt động lớp học" },
          body: { en: "A student joined Teacher E2E Programming.", vi: "Một học sinh đã tham gia lớp." },
          route: "/classrooms",
          createdAt: new Date().toISOString(),
          readAt: null,
        },
      ]));
    }
  }, {
    profile: teacher,
    classrooms: [classroom],
    questions,
    assignments,
    submissions: assignmentSubmissions,
    withNotifications: Boolean(options.withNotifications),
    language: options.language || "EN",
  });
}

function localDateTime(date: Date) {
  const offset = date.getTimezoneOffset() * 60000;
  return new Date(date.getTime() - offset).toISOString().slice(0, 16);
}

test("@teacher can create a classroom and edit it in the classroom modal", async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== "teacher", "Teacher workspace coverage uses the teacher storageState project");
  await seedTeacher(page);
  await page.goto("/classrooms");

  await expect(page.getByRole("heading", { name: "Create a class" })).toBeVisible();
  await page.getByLabel("Class name").fill("Teacher E2E JavaScript");
  await page.getByLabel("Subject").fill("Programming");
  await page.getByLabel("Grade level").fill("Grade 8");
  await page.getByLabel("Description").fill("Class created by the Teacher E2E flow.");
  await page.getByRole("button", { name: "Create class" }).click();

  await expect(page.locator(".classroom-save-confirmation")).toContainText("Classroom created successfully.");
  const classroomCard = page.locator(".classroom-card").filter({ hasText: "Teacher E2E JavaScript" });
  await expect(classroomCard).toBeVisible();
  await classroomCard.getByRole("button", { name: "Edit" }).click();

  const editor = page.getByRole("dialog", { name: "Edit classroom" });
  await expect(editor).toBeVisible();
  await editor.getByLabel("Class name").fill("Teacher E2E JavaScript Advanced");
  await editor.getByLabel("Description").fill("Updated classroom details saved from the modal.");
  await editor.getByRole("button", { name: "Save changes" }).click();

  await expect(editor).toHaveCount(0);
  await expect(page.locator(".classroom-save-confirmation")).toContainText("Classroom updated successfully.");
  await expect(page.locator(".classroom-card").filter({ hasText: "Teacher E2E JavaScript Advanced" })).toBeVisible();
});

test("@teacher can create and save an assignment draft in the assignment editor", async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== "teacher", "Teacher assignment coverage uses the teacher storageState project");
  await seedTeacher(page);
  await page.goto("/assignments");
  await page.getByRole("button", { name: "Create assignment" }).click();

  const editor = page.getByRole("dialog", { name: "Create assignment draft" });
  await expect(editor).toBeVisible();
  await editor.getByRole("combobox", { name: "Class" }).selectOption("teacher-flows-class");
  await editor.getByLabel("Assignment title").fill("Teacher E2E JavaScript Basics");
  await editor.getByLabel("Start date and time").fill(localDateTime(new Date(Date.now() + 60 * 60 * 1000)));
  await editor.getByLabel("Due date and time").fill(localDateTime(new Date(Date.now() + 4 * 24 * 60 * 60 * 1000)));
  await editor.getByLabel("Instructions").fill("Explain the selected programming concept and provide an example.");
  await editor.locator(".assignment-question-row input[type='checkbox']").first().check();
  await editor.getByRole("button", { name: "Save draft" }).click();

  await expect(editor).toHaveCount(0);
  await expect(page.getByRole("status")).toContainText("Draft saved.");
  const assignmentCard = page.locator(".assignment-card").filter({ hasText: "Teacher E2E JavaScript Basics" });
  await expect(assignmentCard).toBeVisible();
  await expect(assignmentCard).toContainText("Teacher E2E Programming");
});

test("@teacher overview displays classroom, student, assignment and pending review KPIs", async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== "teacher", "Teacher dashboard coverage uses the teacher storageState project");
  await seedTeacher(page, { withSubmission: true });
  await page.goto("/dashboard");

  const metrics = page.locator(".teacher-overview-kpis .teacher-kpi-card");
  await expect(metrics).toHaveCount(4);
  await expect(metrics.filter({ hasText: "Classrooms" })).toContainText("1");
  await expect(metrics.filter({ hasText: "Total Students" })).toContainText("1");
  await expect(metrics.filter({ hasText: "Active Assignments" })).toContainText("1");
  await expect(metrics.filter({ hasText: "Pending Reviews" })).toContainText("1");
  await expect(page.getByRole("heading", { name: "Your classrooms" })).toBeVisible();
  await expect(page.getByText("Teacher E2E Programming", { exact: true })).toBeVisible();
  await expect(page.locator(".teacher-submissions-panel").getByRole("link", { name: /teacher-flows-student@example.test|Sam Student/ })).toHaveAttribute("href", "/assignments/teacher-flows-published-assignment/submissions");
});

test("@teacher unread notification bell opens the popover and marks all notifications as read", async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== "teacher", "Teacher notification coverage uses the teacher storageState project");
  await seedTeacher(page, { withNotifications: true });
  await page.goto("/dashboard");

  const bell = page.getByRole("button", { name: /Notifications, 2 unread/ });
  await expect(bell).toBeVisible();
  await bell.click();
  const popover = page.getByRole("dialog", { name: "Notifications" });
  await expect(popover.getByRole("heading", { name: "Notifications" })).toBeVisible();
  await expect(popover.getByRole("button", { name: /Assignment submitted/ })).toBeVisible();
  await expect(popover.getByRole("button", { name: /Classroom activity/ })).toBeVisible();
  await popover.getByRole("button", { name: "Mark all as read" }).click();

  await expect(page.getByRole("button", { name: "Notifications" })).toBeVisible();
  await expect(popover.locator(".notification-item.is-unread")).toHaveCount(0);
  await expect.poll(() => page.evaluate(() => {
    const items = JSON.parse(localStorage.getItem("plavsky-notifications") || "[]");
    return items.filter((item) => item.userId === "teacher-flows@example.test" && !item.readAt).length;
  })).toBe(0);
});


test("@teacher invitation appears in the invited Student notification feed", async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== "teacher", "Classroom invitation coverage uses the teacher storageState project");
  await seedTeacher(page);
  await page.goto("/classrooms");
  const classroom = page.locator(".classroom-card").filter({ hasText: "Teacher E2E Programming" });
  await expect(classroom).toBeVisible();
  await classroom.getByLabel("Invite a Student by Student ID").fill("PPSE260321");
  await classroom.getByRole("button", { name: "Send invitation" }).click();
  await expect(classroom.locator(".form-success")).toContainText("Invitation sent");
  await expect(page.getByRole("status")).toContainText("Invitation sent. The Student can review and accept it from Notifications or Classroom invitations.");
  await expect.poll(() => page.evaluate(() => {
    const items = JSON.parse(localStorage.getItem("plavsky-notifications") || "[]");
    return items.find((item) => item.userId === "teacher-flows-student@example.test" && item.type === "classroom_invitation") || null;
  })).toMatchObject({
    userId: "teacher-flows-student@example.test",
    role: "Student",
    type: "classroom_invitation",
    title: { en: "New classroom invitation" },
    route: "/classrooms",
    targetId: "teacher-flows-class",
    focusId: "teacher-flows-class:teacher-flows-student@example.test",
    entityId: "teacher-flows-class",
    action: "view-classroom-invitation",
  });

  await expect.poll(() => page.evaluate(() => {
    const state = JSON.parse(localStorage.getItem("plavsky-demo") || "{}");
    return state.classrooms?.find((item) => item.id === "teacher-flows-class")?.invitations?.some((item) => item.studentEmail === "teacher-flows-student@example.test" && item.status === "pending");
  })).toBe(true);
  await page.evaluate(() => {
    const state = JSON.parse(localStorage.getItem("plavsky-demo") || "{}");
    state.profile = { id: "teacher-flows-invited-student", name: "Sam Student", email: "teacher-flows-student@example.test", role: "Student", studentId: "PPSE260321" };
    state.authenticated = true;
    localStorage.setItem("plavsky-demo", JSON.stringify(state));
  });
  const studentPage = await page.context().newPage();
  await studentPage.goto("/dashboard");
  await expect(studentPage.locator(".sidebar-label").getByText("LEARN", { exact: true })).toBeVisible();
  const bell = studentPage.getByRole("button", { name: "Notifications, 1 unread" });
  await expect(bell).toBeVisible();
  await bell.click();
  const notifications = studentPage.getByRole("dialog", { name: "Notifications" });
  const invitation = notifications.getByRole("button", { name: /New classroom invitation/ });
  await expect(invitation).toContainText("Teacher E2E Programming");
  await invitation.click();
  await expect(studentPage).toHaveURL(/\/classrooms\/?$/);
  await expect(studentPage.getByRole("button", { name: "Accept invitation" })).toBeVisible();
  await expect(studentPage.getByRole("button", { name: "Decline" })).toBeVisible();

  await studentPage.evaluate(() => {
    const preferences = JSON.parse(localStorage.getItem("plavsky-ui-preferences") || "{}");
    localStorage.setItem("plavsky-ui-preferences", JSON.stringify({ ...preferences, language: "VI" }));
  });
  await studentPage.reload();
  await expect(studentPage.getByRole("button", { name: "Thông báo" })).toBeVisible();
  await studentPage.getByRole("button", { name: "Thông báo" }).click();
  const vietnameseNotifications = studentPage.getByRole("dialog", { name: "Thông báo" });
  const vietnameseInvitation = vietnameseNotifications.getByRole("button", { name: /Lời mời tham gia lớp học mới/ });
  await expect(vietnameseInvitation).toContainText("Teacher E2E Programming");
  await vietnameseInvitation.click();
  await expect(studentPage).toHaveURL(/\/classrooms\/?$/);
  await expect(studentPage.getByRole("button", { name: "Chấp nhận lời mời" })).toBeVisible();
  await expect(studentPage.getByRole("button", { name: "Từ chối" })).toBeVisible();
});


for (const language of ["EN", "VI"] as const) {
  test(`@teacher can inspect and grade a student's assignment submission (${language})`, async ({ page }, testInfo) => {
    test.skip(testInfo.project.name !== "teacher", "Teacher submission review uses the teacher storageState project");
    await seedTeacher(page, { withSubmission: true, language });
    await page.goto("/assignments/teacher-flows-published-assignment/submissions");

    const submissionCard = page.locator(".assignment-review-card").filter({ hasText: "Sam Student" });
    await expect(submissionCard).toBeVisible();
    await expect(submissionCard).toContainText(language === "VI" ? "Đã nộp" : "Submitted");
    const submittedAt = await page.evaluate(() => new Date("2026-11-20T08:00:00.000Z").toLocaleString());
    await expect(submissionCard).toContainText(submittedAt);
    const detailsButton = submissionCard.locator(".submission-detail-toggle");
    await expect(detailsButton).toHaveAccessibleName(language === "VI" ? "Xem chi tiết bài nộp" : "View submission details");
    await expect(detailsButton).toHaveAttribute("aria-expanded", "false");
    await detailsButton.click();
    await expect(detailsButton).toHaveAttribute("aria-expanded", "true");
    const details = submissionCard.locator(".submission-detail");
    await expect(details).toBeVisible();
    await expect(details).toContainText(language === "VI" ? "Thông tin học sinh" : "Student information");
    await expect(details).toContainText("Sam Student");
    await expect(details).toContainText("teacher-flows-student@example.test");
    await expect(details).toContainText("PPSE260321");
    await expect(details).toContainText("Programming");
    await expect(details).toContainText(language === "VI" ? "Đề bài" : "Assignment prompt");
    await expect(details).toContainText("Teacher KPI assignment");
    await expect(details).toContainText("Explain the selected programming concept.");
    await expect(details).toContainText("2026");
    await expect(details).toContainText("Explain programming concept 1.");
    await expect(details).toContainText("The student explains the concept with a concrete example.");
    await expect(details).toContainText(language === "VI" ? "Câu trả lời đã nộp" : "Submitted answers");
    await expect(details).toContainText(language === "VI" ? "Chưa có lịch sử bài nộp." : "No submission history yet.");

    await details.getByRole("link", { name: language === "VI" ? /Tiếp tục chấm điểm/ : /Continue to Grade & Feedback/ }).click();
    const grading = submissionCard.locator(".submission-grade-section");
    await expect(grading).toBeVisible();
    await grading.locator('input[type="number"]').fill("1.5");
    await grading.locator("textarea").first().fill("Clear explanation; add one more example.");
    await grading.locator("textarea").nth(1).fill("Good work. Review the accepted answer for more detail.");
    await grading.getByRole("button", { name: language === "VI" ? "Lưu kết quả chấm" : "Save grading" }).click();

    await expect(page).toHaveURL(/\/assignments$/);
    await expect.poll(() => page.evaluate(() => {
      const state = JSON.parse(localStorage.getItem("plavsky-demo") || "{}");
      return state.assignmentSubmissions?.find((item) => item.id === "teacher-flows-published-assignment:teacher-flows-student@example.test") || null;
    })).toMatchObject({
      status: "graded",
      score: 1.5,
      feedback: "Good work. Review the accepted answer for more detail.",
      manualGrades: { "teacher-flows-question-1": { score: 1.5, feedback: "Clear explanation; add one more example." } },
    });
  });
}
