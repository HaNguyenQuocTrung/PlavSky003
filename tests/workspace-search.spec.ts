import { expect, test } from "@playwright/test";

async function seedSearchFixtures(page: import("@playwright/test").Page, language: "EN" | "VI", role: "Student" | "Teacher" | "Parent") {
  await page.addInitScript(({ language: selectedLanguage, role: selectedRole }) => {
    localStorage.setItem("plavsky-ui-preferences", JSON.stringify({ schemaVersion: 1, language: selectedLanguage, theme: "dark" }));
    const demo = JSON.parse(localStorage.getItem("plavsky-demo") || "{}");
    const email = demo.profile?.email || "";
    demo.classrooms = [{ id: "search-classroom", name: "Frontend Foundations", code: "FLEX101", teacherEmail: "demo.teacher@gmail.com", members: ["demo.student@gmail.com"], status: "active" }];
    demo.assignments = [{ id: "search-assignment", title: "Build a Responsive Portfolio", description: "Use semantic HTML and CSS", classId: "search-classroom", className: "Frontend Foundations", teacherEmail: "demo.teacher@gmail.com", status: "published" }];
    demo.questionBank = [{ id: "search-question", title: "CSS Layout Principles", question: "Which Flexbox property aligns items?", topic: "CSS", type: "multiple-choice", archived: false }];
    if (selectedRole === "Parent") {
      demo.accounts = [{ email: "child@example.com", role: "Student", name: "Sam Learner", profile: { id: "search-child", email: "child@example.com", role: "Student", name: "Sam Learner", studentId: "PPSE260042" } }];
      demo.parentStudentConnections = [{ id: "search-link", parentEmail: email, studentEmail: "child@example.com", studentId: "PPSE260042", status: "approved" }];
    }
    localStorage.setItem("plavsky-demo", JSON.stringify(demo));
  }, { language, role });
}

test("@student Global Content Search indexes lessons, quizzes, assignments and classrooms in EN/VI", async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== "student", "Student search coverage uses the student storageState project");
  for (const language of ["EN", "VI"] as const) {
    await seedSearchFixtures(page, language, "Student");
    await page.goto("/dashboard");
    await expect(page.locator(".demo-chip")).toContainText(language === "VI" ? "Không gian bản demo" : "Demo workspace");
    const search = page.getByRole("combobox", { name: language === "VI" ? "Tìm kiếm không gian làm việc" : "Search workspace" });
    await expect(search).toHaveAttribute("aria-controls", "workspace-search-results");
    await search.fill("Flexbox");
    await expect(page.getByRole("option", { name: /Layouts with Flexbox/ })).toBeVisible();
    await expect(page.getByRole("group", { name: language === "VI" ? "Lộ trình & bài học" : "Learning paths & lessons" })).toBeVisible();
    await search.press("ArrowDown");
    await search.press("Enter");
    await expect(page).toHaveURL(/\/learning-paths\/html-css\/lessons\/layout-flexbox$/);
    await search.fill("Checkpoint");
    await expect(page.getByRole("option", { name: /HTML & CSS Fundamentals Checkpoint/ })).toBeVisible();
    await search.fill("Responsive Portfolio");
    await expect(page.getByRole("option", { name: /Build a Responsive Portfolio/ })).toBeVisible();
    await search.fill("FLEX101");
    await expect(page.getByRole("option", { name: /Frontend Foundations/ })).toBeVisible();
    await search.fill("nothing-matches-this-content");
    await expect(page.getByText(language === "VI" ? "Không tìm thấy nội dung phù hợp" : "No matching content found")).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(page.locator("#workspace-search-results")).toBeHidden();
  }
});

test("@teacher Global Content Search indexes Question Bank, assignments, classrooms and navigation", async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== "teacher", "Teacher search coverage uses the teacher storageState project");
  for (const language of ["EN", "VI"] as const) {
    await seedSearchFixtures(page, language, "Teacher");
    await page.goto("/dashboard");
    const search = page.getByRole("combobox", { name: language === "VI" ? "Tìm kiếm không gian làm việc" : "Search workspace" });
    await search.fill("CSS Layout Principles");
    await expect(page.getByRole("option", { name: /CSS Layout Principles/ })).toBeVisible();
    await search.fill("Build a Responsive Portfolio");
    await expect(page.getByRole("option", { name: /Build a Responsive Portfolio/ })).toBeVisible();
    await search.fill("FLEX101");
    await expect(page.getByRole("option", { name: /Frontend Foundations/ })).toBeVisible();
    await search.fill("analytics");
    await expect(page.getByRole("option", { name: /Analytics|Phân tích/ })).toBeVisible();
    await search.press("Enter");
    await expect(page).toHaveURL(/\/teacher-analytics$/);
  }
});

test("@parent Global Content Search indexes approved linked children in EN/VI", async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== "parent", "Parent search coverage uses the parent storageState project");
  for (const language of ["EN", "VI"] as const) {
    await seedSearchFixtures(page, language, "Parent");
    await page.goto("/dashboard");
    const search = page.getByRole("combobox", { name: language === "VI" ? "Tìm kiếm không gian làm việc" : "Search workspace" });
    await search.fill("Sam Learner");
    await expect(page.locator("#workspace-search-results").getByRole("option", { name: /Sam Learner/ })).toBeVisible();
    await search.fill("learning goals");
    await expect(page.getByRole("option", { name: /Learning goals|Mục tiêu học tập/ })).toBeVisible();
    await search.press("Enter");
    await expect(page).toHaveURL(/\/parent\/goals$/);
  }
});
