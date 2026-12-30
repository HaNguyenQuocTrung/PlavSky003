import { afterEach, describe, expect, it, vi } from "vitest";
import { activateParentAccount } from "../../src/context/AuthContext.jsx";
import { workspaceMutations } from "../../src/repositories/workspaceMutations.js";
import { createAwsNotificationRepository } from "../../src/repositories/notificationRepository.js";
import { apiClient } from "../../src/services/apiClient.js";

afterEach(() => vi.restoreAllMocks());

describe("AWS Parent onboarding and specialized workspace mutations", () => {
  it("activates Parent without a Student ID and then optionally requests a connection", async () => {
    const post = vi.spyOn(apiClient, "post").mockResolvedValue({ data: { role: "Parent" } });
    await expect(activateParentAccount(apiClient, " ppse123456 ")).resolves.toEqual({ role: "Parent", connectionError: null });
    expect(post.mock.calls).toEqual([
      ["/api/v1/users/me/activate-parent", {}],
      ["/api/v1/parent/connections/request", { studentId: "PPSE123456" }],
    ]);
    post.mockClear();
    await expect(activateParentAccount(apiClient)).resolves.toEqual({ role: "Parent", connectionError: null });
    expect(post).toHaveBeenCalledTimes(1);
    expect(post).toHaveBeenCalledWith("/api/v1/users/me/activate-parent", {});

    post.mockClear();
    await activateParentAccount(apiClient, "   ");
    expect(post).toHaveBeenCalledTimes(1);

    post.mockReset().mockResolvedValueOnce({ data: { role: "Parent" } }).mockRejectedValueOnce(new Error("Student not found"));
    await expect(activateParentAccount(apiClient, "PPSE999999")).resolves.toMatchObject({ role: "Parent", connectionError: "Student not found" });

    post.mockReset().mockRejectedValueOnce(new Error("Parent activation is not eligible"));
    await expect(activateParentAccount(apiClient, "PPSE123456")).rejects.toThrow("Parent activation is not eligible");
    expect(post).toHaveBeenCalledTimes(1);
    expect(post).toHaveBeenCalledWith("/api/v1/users/me/activate-parent", {});
  });

  it("maps classroom join and member removal to their dedicated endpoints", async () => {
    const post = vi.spyOn(apiClient, "post").mockResolvedValue({ data: { joined: true } });
    const del = vi.spyOn(apiClient, "delete").mockResolvedValue({ data: { removed: true } });
    await workspaceMutations.joinClassroom(" ab12cd34ef ");
    await workspaceMutations.removeClassroomMember("class/1", "student/2");
    expect(post).toHaveBeenCalledWith("/api/v1/classrooms/join", { inviteCode: "AB12CD34EF" });
    expect(del).toHaveBeenCalledWith("/api/v1/classrooms/class%2F1/members/student%2F2");
  });

  it("maps assignment submission and grading to the Student-sub keyed API contract", async () => {
    const post = vi.spyOn(apiClient, "post").mockResolvedValue({ data: { id: "submission" } });
    const patch = vi.spyOn(apiClient, "patch").mockResolvedValue({ data: { status: "graded" } });
    await workspaceMutations.submitAssignment("assignment/1", { q1: "answer" });
    await workspaceMutations.gradeAssignment("assignment/1", "student/2", { q2: { score: 3 } }, "Good work");
    expect(post).toHaveBeenCalledWith("/api/v1/assignments/assignment%2F1/submissions", { answers: { q1: "answer" } });
    expect(patch).toHaveBeenCalledWith("/api/v1/assignments/assignment%2F1/submissions/student%2F2/grade", { questionGrades: { q2: { score: 3, feedback: "" } }, earned: 3, feedback: "Good work" });
  });

  it("maps Teacher classroom, versioned Question Bank, Assignment, draft, and analytics actions to domain endpoints", async () => {
    const post = vi.spyOn(apiClient, "post").mockResolvedValue({ data: { id: "created" } });
    const patch = vi.spyOn(apiClient, "patch").mockResolvedValue({ data: { id: "updated" } });
    const put = vi.spyOn(apiClient, "put").mockResolvedValue({ data: { id: "draft" } });
    const get = vi.spyOn(apiClient, "get").mockResolvedValue({ data: { classes: [] } });
    await workspaceMutations.createClassroom({ name: "Web", subject: "Web", gradeLevel: "8", description: "Intro" });
    await workspaceMutations.updateClassroom("class/1", { name: "Web II", gradeLevel: "9" });
    await workspaceMutations.createQuestion({ question: "What is HTML?", type: "Multiple Choice", choices: ["A", "B"], correctAnswer: "A", subject: "Web", topic: "HTML", difficulty: "Easy" });
    await workspaceMutations.archiveQuestion("question/1", true);
    await workspaceMutations.createAssignment({ title: "HTML task", instructions: "Build a page", classId: "class/1", startDate: "2026-12-01T00:00:00.000Z", dueDate: "2099-01-01T00:00:00.000Z", allowLateSubmissions: true, questionSelections: [{ questionId: "q1", points: 3 }] });
    await workspaceMutations.publishAssignment("assignment/1");
    await workspaceMutations.saveAssignmentDraft("assignment/1", { q1: "A" });
    await workspaceMutations.getTeacherAnalytics();
    expect(post).toHaveBeenCalledWith("/api/v1/classrooms", { name: "Web", subject: "Web", gradeLevel: "8", description: "Intro" });
    expect(patch).toHaveBeenCalledWith("/api/v1/classrooms/class%2F1", { name: "Web II", gradeLevel: "9" });
    expect(post).toHaveBeenCalledWith("/api/v1/questions", expect.objectContaining({ title: "What is HTML?", prompt: "What is HTML?", type: "multiple-choice", options: ["A", "B"], answer: "A", subject: "Web", topic: "HTML" }));
    expect(patch).toHaveBeenCalledWith("/api/v1/questions/question%2F1", { status: "archived" });
    expect(post).toHaveBeenCalledWith("/api/v1/assignments", expect.objectContaining({ classroomId: "class/1", questionIds: ["q1"], questionPoints: { q1: 3 }, status: "draft" }));
    expect(patch).toHaveBeenCalledWith("/api/v1/assignments/assignment%2F1", { status: "published" });
    expect(put).toHaveBeenCalledWith("/api/v1/assignments/assignment%2F1/submissions/draft", { answers: { q1: "A" } });
    expect(get).toHaveBeenCalledWith("/api/v1/analytics/overview");
  });

  it("maps quiz, progress, Parent decisions, and registration-code actions", async () => {
    const post = vi.spyOn(apiClient, "post").mockResolvedValue({ data: { ok: true } });
    const put = vi.spyOn(apiClient, "put").mockResolvedValue({ data: { ok: true } });
    const patch = vi.spyOn(apiClient, "patch").mockResolvedValue({ data: { displayName: "Updated profile" } });
    await workspaceMutations.submitQuiz("quiz-1", { q1: "A" });
    await workspaceMutations.completeLesson("lesson/1");
    await workspaceMutations.checkLesson("lesson/1", 2);
    await workspaceMutations.checkPracticeQuestion("p1", 1);
    await workspaceMutations.requestParentConnection("PPSE123456");
    await workspaceMutations.respondToParentConnection("request/2", "approved");
    await workspaceMutations.respondToParentConnection("request/1", "rejected");
    await workspaceMutations.createRegistrationCode({ expiresAt: "2027-01-01T23:59:59.000Z", maxUses: 2 });
    await workspaceMutations.revokeRegistrationCode("a".repeat(64));
    await workspaceMutations.redeemRegistrationCode(" abcdefghijkl ");
    await workspaceMutations.updateMyProfile({ displayName: "Updated profile" });
    expect(post).toHaveBeenNthCalledWith(1, "/api/v1/quizzes/attempts", expect.objectContaining({ quizId: "quiz-1", answers: { q1: "A" }, idempotencyKey: expect.stringMatching(/^[A-Za-z0-9._:-]{8,128}$/) }));
    expect(put).toHaveBeenCalledWith("/api/v1/learning/progress/lesson%2F1", { completed: true });
    expect(post).toHaveBeenCalledWith("/api/v1/learning/lessons/lesson%2F1/check", { selected: 2 });
    expect(post).toHaveBeenCalledWith("/api/v1/learning/practice-questions/p1/check", { selected: 1 });
    expect(post).toHaveBeenNthCalledWith(4, "/api/v1/parent/connections/request", { studentId: "PPSE123456" });
    expect(post).toHaveBeenNthCalledWith(5, "/api/v1/parent/connections/request%2F2/approve", {});
    expect(post).toHaveBeenNthCalledWith(6, "/api/v1/parent/connections/request%2F1/reject", {});
    expect(post).toHaveBeenNthCalledWith(7, "/api/v1/registration-codes", { role: "Teacher", expiresAt: "2027-01-01T23:59:59.000Z", maxUses: 2, label: undefined });
    expect(post).toHaveBeenNthCalledWith(8, `/api/v1/registration-codes/${"a".repeat(64)}/revoke`, {});
    expect(post).toHaveBeenNthCalledWith(9, "/api/v1/registration-codes/redeem", { code: "ABCDEFGHIJKL" });
    expect(patch).toHaveBeenCalledWith("/api/v1/users/me", { displayName: "Updated profile" });
    await expect(workspaceMutations.respondToParentConnection("request/1", "pending")).rejects.toThrow("must be approved or rejected");
  });

  it("maps notification listing and read-state changes to the authenticated API", async () => {
    const client = {
      get: vi.fn().mockResolvedValue({ data: [{ id: "n1", readAt: null }, { id: "n2", readAt: "2026-12-01" }] }),
      patch: vi.fn().mockResolvedValue({ data: { id: "n/1", readAt: "2026-12-02" } }),
      post: vi.fn().mockResolvedValue({ data: { markedRead: 1 } }),
    };
    const repository = createAwsNotificationRepository(client);
    await expect(repository.listByUser("ignored", { unreadOnly: true })).resolves.toEqual([{ id: "n1", readAt: null }]);
    await expect(repository.markAsRead("n/1")).resolves.toMatchObject({ id: "n/1" });
    await expect(repository.markAllAsRead()).resolves.toBe(1);
    const creation = repository.createNotification({ userId: "student-1" });
    expect(creation).toBeInstanceOf(Promise);
    await expect(creation).resolves.toMatchObject({ skipped: true });
    expect(client.get).toHaveBeenCalledWith("/api/v1/notifications");
    expect(client.patch).toHaveBeenCalledWith("/api/v1/notifications/n%2F1/read", {});
    expect(client.post).toHaveBeenCalledWith("/api/v1/notifications/read-all", {});
  });

  it("routes code exercise checks and completion submissions to the learning API", async () => {
    const post = vi.spyOn(apiClient, "post").mockResolvedValue({ data: [{ id: "function", passed: true }] });
    const submission = { exerciseId: "javascript:js-functions", language: "javascript", code: "function greet(name) { return 'Hello ' + name; }", html: "", css: "" };
    await workspaceMutations.checkCodeExercise(submission);
    await workspaceMutations.completePractice(submission);
    expect(post).toHaveBeenNthCalledWith(1, "/api/v1/learning/practice-exercises/check", submission);
    expect(post).toHaveBeenNthCalledWith(2, "/api/v1/learning/practice-completions", submission);
  });
});
