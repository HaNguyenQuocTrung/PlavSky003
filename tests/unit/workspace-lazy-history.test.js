import { afterEach, describe, expect, it, vi } from "vitest";

afterEach(() => {
  vi.doUnmock("../../src/config/appMode.js");
  vi.doUnmock("../../src/services/apiClient.js");
  vi.resetModules();
});

describe("AWS workspace submission history hydration", () => {
  it("does not request full history for every submission during initial hydration", async () => {
    vi.resetModules();
    vi.doMock("../../src/config/appMode.js", () => ({ IS_AWS_MODE: true }));
    const calls = [];
    const apiClient = {
      get: vi.fn(async (path) => {
        calls.push(path);
        if (path.startsWith("/api/v1/assignments/a1/submissions/student-1")) {
          return { data: { id: "submission-1", assignmentId: "a1", studentSub: "student-1", status: "submitted" }, meta: { nextCursor: null } };
        }
        if (path.startsWith("/api/v1/assignments/a1/submissions?")) {
          return { data: [{ id: "submission-1", assignmentId: "a1", studentSub: "student-1", status: "submitted" }], meta: { nextCursor: null } };
        }
        if (path.startsWith("/api/v1/assignments?")) {
          return { data: [{ id: "a1", title: "Assignment", status: "published", questions: [] }], meta: { nextCursor: null } };
        }
        return { data: [], meta: { nextCursor: null } };
      }),
    };
    vi.doMock("../../src/services/apiClient.js", () => ({ apiClient }));
    const { hydrateWorkspaceRepositories } = await import("../../src/services/workspaceRepository.js");
    const hydrated = await hydrateWorkspaceRepositories({ profile: { id: "student-1", email: "student@example.test", role: "Student", name: "Student" } });

    expect(calls.some((path) => /\/submissions\/[^/]+\/history/.test(path))).toBe(false);
    expect(hydrated.assignmentSubmissions).toHaveLength(1);
    expect(hydrated.assignmentSubmissions[0]).toMatchObject({ id: "submission-1", historyStatus: "not_loaded" });
    expect(hydrated.assignmentSubmissions[0].history).toBeUndefined();
  });
});
