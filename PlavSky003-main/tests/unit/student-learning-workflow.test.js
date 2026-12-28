import { describe, expect, it, vi } from "vitest";
import { createGoalsRepository, toGoalUpdatePayload } from "../../src/repositories/goalsRepository.js";
import { fetchAllPages, normalizeStudentLearningData } from "../../src/services/workspaceRepository.js";

describe("Student learning workflow repositories", () => {
  it("loads every page of progress, quiz-attempt, and activity records", async () => {
    const client = {
      get: vi.fn()
        .mockResolvedValueOnce({ data: [{ id: "first" }], meta: { nextCursor: "cursor/one" } })
        .mockResolvedValueOnce({ data: [{ id: "second" }], meta: { nextCursor: null } }),
    };
    await expect(fetchAllPages("/api/v1/quizzes/attempts", client)).resolves.toEqual([{ id: "first" }, { id: "second" }]);
    expect(client.get).toHaveBeenNthCalledWith(1, "/api/v1/quizzes/attempts?limit=100");
    expect(client.get).toHaveBeenNthCalledWith(2, "/api/v1/quizzes/attempts?limit=100&cursor=cursor%2Fone");
  });

  it("stops a broken pagination loop rather than silently returning partial data", async () => {
    const client = { get: vi.fn().mockResolvedValue({ data: [{ id: "one" }], meta: { nextCursor: "same" } }) };
    await expect(fetchAllPages("/api/v1/learning/history", client)).rejects.toThrow(/cursor repeated/);
    expect(client.get).toHaveBeenCalledTimes(2);
  });

  it("normalizes AWS lesson progress, latest quiz scores, every attempt, and activity history", () => {
    const normalized = normalizeStudentLearningData({
      progress: [
        { pathId: "html-css", lessonId: "html-foundations" },
        { pathId: "html-css", lessonId: "html-foundations" },
      ],
      quizAttempts: [
        { id: "attempt-old", quizId: "html-css-quiz", answers: { q00: 1 }, grade: { earned: 0, possible: 3 }, createdAt: "2026-12-01T10:00:00.000Z", results: [{ correct: false }] },
        { id: "attempt-new", quizId: "html-css-quiz", answers: { q00: 0 }, grade: { earned: 1, possible: 3 }, createdAt: "2026-12-02T10:00:00.000Z", results: [{ correct: true }] },
      ],
      activityHistory: [{ activityId: "activity-1", type: "LESSON_COMPLETED", lessonId: "html-foundations", createdAt: "2026-12-02T09:00:00.000Z" }],
    });
    expect(normalized.progress).toEqual({ "html-css": ["html-foundations"] });
    expect(normalized.quizResults["html-css-quiz"]).toMatchObject({ score: 1, total: 3, attemptId: "attempt-new", answers: { q00: 0 } });
    expect(normalized.quizAttempts.map((attempt) => attempt.id)).toEqual(["attempt-new", "attempt-old"]);
    expect(normalized.quizAttempts[0]).not.toHaveProperty("results");
    expect(normalized.history[0]).toMatchObject({ id: "activity-1", label: "Lesson completed", detail: "The structure of a webpage" });
  });

  it("provides AWS goals list/create/update/delete with encoded identifiers", async () => {
    const client = {
      get: vi.fn().mockResolvedValue({ data: [{ id: "g1" }] }),
      post: vi.fn().mockResolvedValue({ data: { id: "g2" } }),
      patch: vi.fn().mockResolvedValue({ data: { id: "g/2", title: "Updated" } }),
      delete: vi.fn().mockResolvedValue({ data: { id: "g/2", deleted: true } }),
    };
    const repository = createGoalsRepository(client);
    await expect(repository.list()).resolves.toEqual([{ id: "g1" }]);
    await expect(repository.create({ title: "Finish HTML", type: "path", targetPathId: "html-css" })).resolves.toEqual({ id: "g2" });
    await expect(repository.update("g/2", { title: "Updated" })).resolves.toEqual({ id: "g/2", title: "Updated" });
    await expect(repository.remove("g/2")).resolves.toEqual({ id: "g/2", deleted: true });
    expect(client.get).toHaveBeenCalledWith("/api/v1/goals");
    expect(client.post).toHaveBeenCalledWith("/api/v1/goals", { title: "Finish HTML", type: "path", targetPathId: "html-css" });
    expect(client.patch).toHaveBeenCalledWith("/api/v1/goals/g%2F2", { title: "Updated" });
    expect(client.delete).toHaveBeenCalledWith("/api/v1/goals/g%2F2");
  });

  it("sends only editable goal fields when updating an existing goal", () => {
    expect(toGoalUpdatePayload({ id: "g1", createdAt: "2026-12-01T00:00:00.000Z", completedAt: null, title: "Updated", type: "lessons", targetCount: 6, deadline: "" })).toEqual({ title: "Updated", type: "lessons", targetCount: 6, deadline: "" });
  });
});
