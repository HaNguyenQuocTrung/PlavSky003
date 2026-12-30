import { describe, expect, it, vi } from "vitest";
import { hydrateClassroomMembers } from "../../backend/src/domains/classrooms.js";

describe("AWS classroom roster profile hydration", () => {
  it("resolves display names and emails from the canonical uppercase account key", async () => {
    const client = { send: vi.fn().mockResolvedValue({ Item: { displayName: "Ada Lovelace", fullName: "Ada", email: "ada@example.test", studentId: "PPSE000001" } }) };
    const members = await hydrateClassroomMembers(client, [{ studentSub: "sub-1", studentName: "Student", joinedAt: "2026-12-01" }]);
    expect(client.send.mock.calls[0][0].input).toMatchObject({ TableName: "PlavSkyAccounts", Key: { PK: "ACCOUNT#sub-1", SK: "PROFILE" }, ConsistentRead: true });
    expect(members[0]).toMatchObject({ studentSub: "sub-1", name: "Ada Lovelace", displayName: "Ada Lovelace", email: "ada@example.test", studentId: "PPSE000001" });
  });

  it("falls back through membership details to email and student ID when profile lookup is missing", async () => {
    const client = { send: vi.fn().mockResolvedValue({}) };
    const [byEmail, byId] = await hydrateClassroomMembers(client, [
      { studentSub: "sub-2", studentName: "Student", email: "student@example.test" },
      { studentSub: "sub-3", studentId: "PPSE000003" },
    ]);
    expect(byEmail.name).toBe("student@example.test");
    expect(byId.name).toBe("PPSE000003");
  });
});
