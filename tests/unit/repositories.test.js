import { describe, expect, it } from "vitest";
import { createLocalStorageAdapter, createRepository } from "../../src/repositories/createRepository";
import { createQuizRepository } from "../../src/repositories/quizRepository";
import { createAssignmentRepository } from "../../src/repositories/assignmentRepository";
import { createClassroomRepository } from "../../src/repositories/classroomRepository";
import { createProgressRepository } from "../../src/repositories/progressRepository";
import { createConnectionRepository } from "../../src/repositories/connectionRepository";
import { createFeedbackRepository } from "../../src/repositories/feedbackRepository";
import { hydrateWorkspaceRepositories, persistWorkspaceRepositories } from "../../src/services/workspaceRepository";

function memoryStorage() {
  const values = new Map();
  return {
    getItem: (key) => values.get(key) ?? null,
    setItem: (key, value) => values.set(key, String(value)),
    removeItem: (key) => values.delete(key),
  };
}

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
});
