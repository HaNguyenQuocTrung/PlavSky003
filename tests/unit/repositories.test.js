import { describe, expect, it, vi } from "vitest";
import { createLocalStorageAdapter, createRepository } from "../../src/repositories/createRepository";
import { createQuizRepository } from "../../src/repositories/quizRepository";
import { createAssignmentRepository } from "../../src/repositories/assignmentRepository";
import { createClassroomRepository } from "../../src/repositories/classroomRepository";
import { createProgressRepository } from "../../src/repositories/progressRepository";
import { createConnectionRepository } from "../../src/repositories/connectionRepository";
import { createFeedbackRepository } from "../../src/repositories/feedbackRepository";
import { createNotificationRepository } from "../../src/repositories/notificationRepository";
import { fetchAllPages, fetchSubmissionHistory, hydrateWorkspaceRepositories, invalidateSubmissionHistory, normalizeParentConnections, persistWorkspaceRepositories } from "../../src/services/workspaceRepository";

function memoryStorage() {
  const values = new Map();
  return {
    getItem: (key) => values.get(key) ?? null,
    setItem: (key, value) => values.set(key, String(value)),
    removeItem: (key) => values.delete(key),
  };
}

describe("cursor hydration failures", () => {
  it("keeps Student-side AWS connection records visible without email/account hydration", () => {
    const [connection] = normalizeParentConnections([
      { connectionId: "connection-1", parentSub: "parent-sub", studentSub: "student-sub", parentName: "Parent Name", status: "pending", createdAt: "2026-12-01T00:00:00.000Z" },
    ], { id: "student-sub", email: "student@example.test", role: "Student" });
    expect(connection).toMatchObject({ id: "connection-1", parentEmail: "parent-sub", studentEmail: "student@example.test", parentName: "Parent Name", status: "pending", requestedAt: "2026-12-01T00:00:00.000Z" });
  });

  it("propagates history-fetch failures instead of converting them to empty arrays", async () => {
    const client = { get: vi.fn().mockRejectedValue(new Error("History service unavailable")) };
    await expect(fetchAllPages("/api/v1/assignments/a1/submissions/s1/history", client)).rejects.toThrow("History service unavailable");
  });

  it("loads submission history lazily, deduplicates in-flight requests, caches success and retries failures", async () => {
    const client = { get: vi.fn().mockResolvedValue({ data: [{ id: "event-1" }], meta: { nextCursor: null } }) };
    const first = fetchSubmissionHistory("assignment/a", "student-1", client);
    const duplicate = fetchSubmissionHistory("assignment/a", "student-1", client);
    expect(first).toBe(duplicate);
    await expect(first).resolves.toEqual([{ id: "event-1" }]);
    await expect(fetchSubmissionHistory("assignment/a", "student-1", client)).resolves.toEqual([{ id: "event-1" }]);
    expect(client.get).toHaveBeenCalledTimes(1);
    invalidateSubmissionHistory("assignment/a", "student-1");
    await fetchSubmissionHistory("assignment/a", "student-1", client);
    expect(client.get).toHaveBeenCalledTimes(2);

    const failing = { get: vi.fn().mockRejectedValueOnce(new Error("temporary outage")).mockResolvedValue({ data: [], meta: {} }) };
    await expect(fetchSubmissionHistory("assignment-b", "student-2", failing)).rejects.toThrow("temporary outage");
    await expect(fetchSubmissionHistory("assignment-b", "student-2", failing)).resolves.toEqual([]);
    expect(failing.get).toHaveBeenCalledTimes(2);
  });

  it("does not let an invalidated in-flight history response repopulate the cache", async () => {
    let resolveOld;
    const client = { get: vi.fn()
      .mockImplementationOnce(() => new Promise((resolve) => { resolveOld = resolve; }))
      .mockResolvedValue({ data: [{ id: "new-history" }], meta: {} }) };
    const oldRequest = fetchSubmissionHistory("assignment-version", "student-version", client);
    invalidateSubmissionHistory("assignment-version", "student-version");
    await expect(fetchSubmissionHistory("assignment-version", "student-version", client)).resolves.toEqual([{ id: "new-history" }]);
    resolveOld({ data: [{ id: "stale-history" }], meta: {} });
    await expect(oldRequest).resolves.toEqual([{ id: "stale-history" }]);
    await expect(fetchSubmissionHistory("assignment-version", "student-version", client)).resolves.toEqual([{ id: "new-history" }]);
    expect(client.get).toHaveBeenCalledTimes(2);
  });
});

describe("local repository adapters", () => {
  it("normalizes entity metadata and supports async CRUD and scoped queries", async () => {
    const storage = memoryStorage();
    const repository = createRepository({
      adapter: createLocalStorageAdapter("records", () => storage),
      idFactory: () => "record-1",
      now: () => "2026-11-19T00:00:00.000Z",
    });
    const created = await repository.create({ userId: "student-1", classroomId: "class-1", title: "Quiz" });
    expect(created).toMatchObject({ id: "record-1", userId: "student-1", classroomId: "class-1", status: "active", createdAt: "2026-11-19T00:00:00.000Z", updatedAt: "2026-11-19T00:00:00.000Z" });
    expect(await repository.list({ userId: "student-1", classroomId: "class-1" })).toHaveLength(1);
    expect(await repository.update("record-1", { status: "submitted" })).toMatchObject({ status: "submitted", createdAt: created.createdAt });
    expect(await repository.get("record-1")).toMatchObject({ status: "submitted" });
    expect(await repository.remove("record-1")).toBe(true);
    expect(await repository.get("record-1")).toBeNull();
  });

  it.each([
    ["quiz", createQuizRepository], ["assignment", createAssignmentRepository],
    ["classroom", createClassroomRepository], ["progress", createProgressRepository],
    ["connection", createConnectionRepository], ["feedback", createFeedbackRepository],
  ])("exposes the same adapter contract for %s records", async (_name, factory) => {
    const storage = memoryStorage();
    const repository = factory(createLocalStorageAdapter(`${_name}-records`, () => storage));
    const record = await repository.create({ id: "one", userId: "user-1", status: "pending" });
    expect(await repository.list({ userId: "user-1", status: "pending" })).toEqual([record]);
  });

  it("preserves malformed stored data and reports invalid records", async () => {
    const storage = memoryStorage();
    storage.setItem("broken", "{");
    const repository = createRepository({ adapter: createLocalStorageAdapter("broken", () => storage) });
    await expect(repository.list()).rejects.toThrow();
    await expect(repository.create(null)).rejects.toThrow();
  });

  it("migrates legacy workspace entities into repositories and hydrates them on reload", async () => {
    const storage = memoryStorage();
    globalThis.localStorage = storage;
    const legacy = {
      profile: { id: "student-1", name: "Student", email: "student@example.test", role: "Student" },
      authenticated: true,
      accounts: [],
      assignments: [{ id: "assignment-1", teacherEmail: "teacher@example.test", classId: "class-1", status: "published" }],
      classrooms: [{ id: "class-1", teacherEmail: "teacher@example.test", status: "active" }],
      parentStudentConnections: [{ id: "parent-1:student-1", parentEmail: "parent@example.test", studentEmail: "student@example.test", status: "approved" }],
      feedback: [{ id: "feedback-1", submitter: { email: "student@example.test" }, status: "New" }],
      progress: { "html-css": ["html-foundations"] },
      quizResults: { "html-css-quiz": { score: 2, total: 3, date: "2026-11-19T00:00:00.000Z", answers: { q1: 1 } } },
    };
    const migrated = await hydrateWorkspaceRepositories(legacy);
    expect(migrated.assignments[0].id).toBe("assignment-1");
    expect(migrated.progress).toEqual({ "html-css": ["html-foundations"] });
    expect(migrated.quizResults["html-css-quiz"]).toMatchObject({ score: 2, total: 3, answers: { q1: 1 } });
    await persistWorkspaceRepositories(migrated);
    const reloaded = await hydrateWorkspaceRepositories({ ...legacy, assignments: [], classrooms: [], parentStudentConnections: [], feedback: [], progress: {}, quizResults: {} });
    expect(reloaded.assignments[0].id).toBe("assignment-1");
    expect(reloaded.progress).toEqual({ "html-css": ["html-foundations"] });
    expect(reloaded.quizResults["html-css-quiz"].score).toBe(2);
  });

  it("persists and reloads every demo quiz attempt while keeping the latest result per quiz", async () => {
    const storage = memoryStorage();
    globalThis.localStorage = storage;
    const legacy = {
      profile: { id: "student-attempts", name: "Student", email: "attempts@example.test", role: "Student" },
      authenticated: true,
      accounts: [],
      progress: {},
      quizResults: { "html-css-quiz": { score: 2, total: 3, date: "2026-12-02T12:00:00.000Z", answers: { q00: 0 } } },
      quizAttempts: [
        { id: "attempt-old", quizId: "html-css-quiz", answers: { q00: 1 }, grade: { earned: 1, possible: 3 }, createdAt: "2026-12-01T12:00:00.000Z" },
        { id: "attempt-new", quizId: "html-css-quiz", answers: { q00: 0 }, grade: { earned: 2, possible: 3 }, createdAt: "2026-12-02T12:00:00.000Z" },
      ],
    };
    const hydrated = await hydrateWorkspaceRepositories(legacy);
    expect(hydrated.quizAttempts.map((attempt) => attempt.id)).toEqual(["attempt-new", "attempt-old"]);
    expect(hydrated.quizResults["html-css-quiz"]).toMatchObject({ score: 2, total: 3, answers: { q00: 0 } });
    await persistWorkspaceRepositories(hydrated);
    const reloaded = await hydrateWorkspaceRepositories({ ...legacy, quizAttempts: [], quizResults: {} });
    expect(reloaded.quizAttempts.map((attempt) => attempt.id)).toEqual(["attempt-new", "attempt-old"]);
    expect(reloaded.quizResults["html-css-quiz"].score).toBe(2);
  });
});

describe("notification repository", () => {
  it("creates localized notifications, scopes unread counts, and marks one or all as read", async () => {
    const storage = memoryStorage();
    let sequence = 0;
    const repository = createNotificationRepository({
      storageProvider: () => storage,
      idFactory: () => `notification-${++sequence}`,
      now: () => "2026-11-20T08:00:00.000Z",
    });
    const first = await repository.createNotification({
      userId: "student@example.test", role: "Student", type: "assignment",
      title: { en: "New assignment", vi: "Bài tập mới" },
      body: { en: "Complete the work.", vi: "Hoàn thành bài tập." }, route: "/assignments",
    });
    await repository.createNotification({ userId: "student@example.test", body: { en: "Review ready" } });
    await repository.createNotification({ userId: "teacher@example.test", body: { en: "Submission received" } });
    expect(await repository.getUnreadCount("student@example.test")).toBe(2);
    expect(await repository.listByUser("student@example.test")).toHaveLength(2);
    expect((await repository.listByUser("student@example.test", { unreadOnly: true })).find((item) => item.id === first.id).title.vi).toBe("Bài tập mới");
    await repository.markAsRead(first.id, "student@example.test");
    expect(await repository.getUnreadCount("student@example.test")).toBe(1);
    expect(await repository.markAllAsRead("student@example.test")).toBe(1);
    expect(await repository.getUnreadCount("student@example.test")).toBe(0);
    expect(await repository.getUnreadCount("teacher@example.test")).toBe(1);
  });
});
