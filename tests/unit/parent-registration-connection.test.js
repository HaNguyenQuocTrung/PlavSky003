import { describe, expect, it } from "vitest";
import { createParentActions, createParentConnectionRequest } from "../../src/context/demo/parentDomain";

const parent = { email: " Parent@Example.test " };

describe("parent registration connection request", () => {
  it("creates a pending request with Student details when the learner exists", () => {
    const learner = {
      email: "learner@example.test",
      role: "Student",
      profile: { email: "learner@example.test", role: "Student", name: "Lee Learner", studentId: "PPSE260741" },
    };
    const request = createParentConnectionRequest({ authenticated: false, accounts: [learner], parentStudentConnections: [] }, parent, " LEARNER@EXAMPLE.TEST ");
    expect(request).toMatchObject({
      parentEmail: "parent@example.test",
      studentEmail: "learner@example.test",
      studentId: "PPSE260741",
      studentFirstName: "Lee",
      status: "pending",
      statusHistory: [{ fromStatus: null, status: "pending", changedBy: "parent@example.test" }],
    });
  });

  it("queues a pending request when the learner account is not registered yet", () => {
    const request = createParentConnectionRequest({ authenticated: false, accounts: [], parentStudentConnections: [] }, parent, "future.learner@example.test");
    expect(request).toMatchObject({
      parentEmail: "parent@example.test",
      studentEmail: "future.learner@example.test",
      studentId: "",
      status: "pending",
    });
  });

  it("preserves an existing pending or approved relationship and ignores self-links", () => {
    const pending = { id: "existing", parentEmail: "parent@example.test", studentEmail: "learner@example.test", status: "pending" };
    const state = { authenticated: false, accounts: [], parentStudentConnections: [pending] };
    expect(createParentConnectionRequest(state, parent, "learner@example.test")).toBe(pending);
    expect(createParentConnectionRequest(state, parent, "parent@example.test")).toBeNull();
  });

  it("reopens a rejected relationship as pending while retaining its history", () => {
    const rejected = {
      id: "old-request",
      parentEmail: "parent@example.test",
      studentEmail: "learner@example.test",
      status: "rejected",
      statusHistory: [{ status: "rejected", changedBy: "admin@example.test" }],
    };
    const request = createParentConnectionRequest({ authenticated: false, accounts: [], parentStudentConnections: [rejected] }, parent, "learner@example.test");
    expect(request).toMatchObject({
      id: "parent@example.test:learner@example.test",
      status: "pending",
      statusHistory: [
        { status: "rejected", changedBy: "admin@example.test" },
        { fromStatus: "rejected", status: "pending", changedBy: "parent@example.test" },
      ],
    });
  });
});


describe("parent learning goal deadlines", () => {
  it("rejects today and past dates at the domain boundary", () => {
    const parentProfile = { email: "parent@example.test", role: "Parent" };
    const studentProfile = { email: "learner@example.test", role: "Student", profile: { name: "Lee", studentId: "PPSE260741" } };
    const state = { authenticated: true, profile: parentProfile, accounts: [studentProfile], parentStudentConnections: [{ parentEmail: parentProfile.email, studentEmail: studentProfile.email, status: "approved" }], parentGoals: [] };
    const actions = createParentActions({ state, setState: () => {}, persistenceStatus: "ready" });
    const today = new Date().toISOString().slice(0, 10);
    expect(actions.saveParentGoal(studentProfile.email, { title: "Practice", target: "Finish lessons", progress: 0, deadline: today })).toEqual({ error: "Goal deadlines must be in the future." });
    expect(actions.saveParentGoal(studentProfile.email, { title: "Practice", target: "Finish lessons", progress: 0, deadline: "2020-01-01" })).toEqual({ error: "Goal deadlines must be in the future." });
  });
});
