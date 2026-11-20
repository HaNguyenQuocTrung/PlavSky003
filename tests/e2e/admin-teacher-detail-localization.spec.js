import { expect, test } from "@playwright/test";

const teacher = {
  id: "i18n-teacher",
  name: "Taylor Teacher",
  email: "teacher-i18n@example.test",
  role: "Teacher",
};
const student = {
  id: "i18n-student",
  name: "Sam Student",
  email: "student-i18n@example.test",
  role: "Student",
  studentId: "PPSE260321",
};

async function seed(page, role) {
  await page.addInitScript(({ selectedRole, teacherProfile, studentProfile }) => {
    const account = (profile) => ({
      email: profile.email,
      role: profile.role,
      profile,
      status: "active",
      registeredAt: "2026-11-01T00:00:00.000Z",
      progress: {},
      xp: 20,
      history: [],
      quizResults: {},
      preferences: { compact: false, reminders: true },
    });
    const profile = selectedRole === "Admin"
      ? { id: "i18n-admin", name: "Alex Admin", email: "admin-i18n@example.test", role: "Admin" }
      : teacherProfile;
    localStorage.setItem("plavsky-ui-preferences", JSON.stringify({ schemaVersion: 1, language: "VI", theme: "dark" }));
    localStorage.setItem("plavsky-demo", JSON.stringify({
      profile,
      authenticated: true,
      accounts: [account(teacherProfile), account(studentProfile)],
      progress: {}, xp: 0, history: [], quizResults: {},
      preferences: { compact: false, reminders: true },
      classrooms: [{
        id: "i18n-class",
        teacherEmail: teacherProfile.email,
        name: "Lớp Lập trình Web",
        subject: "Programming",
        gradeLevel: "6",
        description: "Lớp kiểm thử bản dịch",
        status: "active",
        createdAt: "2026-11-01T00:00:00.000Z",
        members: [studentProfile.email],
        joinRequests: [],
        invitations: [],
      }],
      parentStudentConnections: [],
      questionBank: [],
      assignments: [],
      assignmentSubmissions: [],
      feedback: [],
      teacherRegistrationCodes: [],
      adminActivity: [],
    }));
  }, { selectedRole: role, teacherProfile: teacher, studentProfile: student });
}

const untranslatedLabels = [
  "Inspect profile details", "Learning records", "Progress by learning path",
  "No completed path lessons recorded.", "Quiz results", "Assignment submissions",
  "Recent activity", "Credentials and authentication secrets are not displayed.",
  "Inspect classroom contents", "Enrolled Students", "Join requests",
  "No enrolled Students.", "No request records.", "No assignments.",
  "Class Roster", "Search Students", "Assignment status", "Student Details",
  "Overall lesson completion", "Quiz Performance", "Learning Activity",
  "Assignments in this class", "Not graded", "No Students match",
];

async function expectNoEnglishLabels(locator) {
  const visibleText = await locator.innerText();
  const leftovers = untranslatedLabels.filter((label) => visibleText.includes(label));
  expect(leftovers, `Untranslated English UI labels: ${leftovers.join(", ")}`).toEqual([]);
}

test("Admin account and classroom detail views contain no untranslated English UI labels in VI", async ({ page }) => {
  await seed(page, "Admin");
  await page.goto("/admin/accounts");
  const teacherRecord = page.locator(".admin-record").filter({ hasText: teacher.email });
  await teacherRecord.locator("details summary").click();
  await expect(teacherRecord.getByText("Lớp học phụ trách")).toBeVisible();
  await expectNoEnglishLabels(teacherRecord.locator("details"));

  await page.goto("/admin/classrooms");
  const classroomRecord = page.locator(".admin-record").filter({ hasText: "Lớp Lập trình Web" });
  await classroomRecord.locator("details summary").click();
  await expect(classroomRecord.getByText("Học sinh đã tham gia")).toBeVisible();
  await expectNoEnglishLabels(classroomRecord.locator("details"));
});

test("Teacher student detail view contains no untranslated English UI labels in VI", async ({ page }) => {
  await seed(page, "Teacher");
  await page.goto("/teacher-analytics");
  await page.getByRole("button", { name: "Sam Student" }).last().click();
  const detail = page.locator(".analytics-student-detail");
  await expect(detail.getByRole("heading", { name: "Sam Student" })).toBeVisible();
  await expect(detail.getByText("Lộ trình học")).toBeVisible();
  await expectNoEnglishLabels(detail);
});
