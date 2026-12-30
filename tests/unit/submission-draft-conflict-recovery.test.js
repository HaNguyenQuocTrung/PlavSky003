import { afterEach, describe, expect, it, vi } from "vitest";

afterEach(() => { vi.doUnmock("../../src/config/appMode.js"); vi.doUnmock("../../src/services/apiClient.js"); vi.resetModules(); });

describe("AWS draft conflict recovery", () => {
  it("reloads and reuses the existing in-progress submission after a 409", async () => {
    vi.doMock("../../src/config/appMode.js", () => ({ IS_AWS_MODE: true }));
    const apiClient = {
      put: vi.fn().mockRejectedValue(Object.assign(new Error("Conflict"), { status: 409 })),
      get: vi.fn().mockResolvedValue({ data: { id: "existing-1", status: "in_progress", answers: { q1: "saved" } } }),
    };
    vi.doMock("../../src/services/apiClient.js", () => ({ apiClient }));
    const { workspaceMutations } = await import("../../src/repositories/workspaceMutations.js");
    await expect(workspaceMutations.saveAssignmentDraft("a1", {}, "student1", true)).resolves.toMatchObject({ id: "existing-1", status: "in_progress" });
    expect(apiClient.get).toHaveBeenCalledWith("/api/v1/assignments/a1/submissions/student1");
  });

  it("does not swallow a conflict when the existing submission is already submitted", async () => {
    vi.doMock("../../src/config/appMode.js", () => ({ IS_AWS_MODE: true }));
    const conflict = Object.assign(new Error("Conflict"), { status: 409 });
    const apiClient = { put: vi.fn().mockRejectedValue(conflict), get: vi.fn().mockResolvedValue({ data: { status: "submitted" } }) };
    vi.doMock("../../src/services/apiClient.js", () => ({ apiClient }));
    const { workspaceMutations } = await import("../../src/repositories/workspaceMutations.js");
    await expect(workspaceMutations.saveAssignmentDraft("a1", {}, "student1", true)).rejects.toBe(conflict);
  });

  it("retries first-time draft creation when optional recovery returns 404", async () => {
    vi.doMock("../../src/config/appMode.js", () => ({ IS_AWS_MODE: true }));
    const created = { id: "new-draft", status: "in_progress", answers: {} };
    const conflict = Object.assign(new Error("Conflict"), { status: 409 });
    const apiClient = {
      put: vi.fn().mockRejectedValueOnce(conflict).mockResolvedValueOnce({ data: created }),
      get: vi.fn().mockRejectedValue(Object.assign(new Error("Submission not found."), { status: 404 })),
    };
    vi.doMock("../../src/services/apiClient.js", () => ({ apiClient }));
    const { workspaceMutations } = await import("../../src/repositories/workspaceMutations.js");
    await expect(workspaceMutations.saveAssignmentDraft("a1", {}, "student1", true)).resolves.toEqual(created);
    expect(apiClient.put).toHaveBeenCalledTimes(2);
    expect(apiClient.get).toHaveBeenCalledWith("/api/v1/assignments/a1/submissions/student1");
  });

  it.each([400, 403, 409])("surfaces a real %s recovery error and its backend message", async (status) => {
    vi.doMock("../../src/config/appMode.js", () => ({ IS_AWS_MODE: true }));
    const originalConflict = Object.assign(new Error("Initial conflict"), { status: 409 });
    const recoveryError = Object.assign(new Error(`Backend says ${status}`), { status });
    const apiClient = { put: vi.fn().mockRejectedValue(originalConflict), get: vi.fn().mockRejectedValue(recoveryError) };
    vi.doMock("../../src/services/apiClient.js", () => ({ apiClient }));
    const { workspaceMutations } = await import("../../src/repositories/workspaceMutations.js");
    await expect(workspaceMutations.saveAssignmentDraft("a1", {}, "student1", true)).rejects.toBe(recoveryError);
  });
});
