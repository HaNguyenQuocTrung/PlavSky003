import { describe, expect, it, vi } from "vitest";
import { handleAssignmentsRoute } from "../../backend/src/domains/assignments.js";

describe("System Bank assignment snapshots", () => {
  it("lets a Teacher snapshot an active system question while keeping classroom ownership", async () => {
    const commandInputs = [];
    const documentClient = { send: vi.fn(async (command) => {
      commandInputs.push(command.input);
      if (command.constructor.name === "GetCommand") {
        const { PK, SK } = command.input.Key;
        if (PK === "CLASSROOM#class-1") return { Item: { id: "class-1", name: "Room", ownerSub: "teacher-1", status: "active" } };
        if (PK === "QUESTION#system-1" && SK === "META") return { Item: { id: "system-1", ownerSub: "SYSTEM_SEED", scope: "system", status: "active", title: "Variables", prompt: "What is a variable?", type: "multiple-choice", options: ["A", "B"], answer: "A", points: 2 } };
      }
      return {};
    }) };
    const response = await handleAssignmentsRoute({
      method: "POST", path: "/api/v1/assignments", claims: { sub: "teacher-1" },
      account: { role: "Teacher", cognitoSub: "teacher-1" }, documentClient,
      body: { title: "Practice", classroomId: "class-1", questionIds: ["system-1"], status: "draft" },
    });
    expect(response.statusCode).toBe(201);
    expect(JSON.parse(response.body).data.questions[0]).toMatchObject({ questionId: "system-1", title: "Variables", answer: "A", version: 1 });
    expect(commandInputs.some((input) => input.Key?.PK === "CLASSROOM#class-1")).toBe(true);
  });

  it("returns a validation error naming a non-system question when its version is missing", async () => {
    const documentClient = { send: vi.fn(async (command) => {
      if (command.constructor.name !== "GetCommand") return {};
      const { PK, SK } = command.input.Key;
      if (PK === "CLASSROOM#class-1") return { Item: { id: "class-1", ownerSub: "teacher-1", status: "active" } };
      if (PK === "QUESTION#private-1" && SK === "META") return { Item: { ownerSub: "teacher-1", scope: "teacher", status: "active", currentVersion: 1 } };
      return {};
    }) };
    const response = await handleAssignmentsRoute({ method: "POST", path: "/api/v1/assignments", claims: { sub: "teacher-1" }, account: { role: "Teacher", cognitoSub: "teacher-1" }, documentClient,
      body: { title: "Practice", classroomId: "class-1", questionIds: ["private-1"] } });
    expect(response.statusCode).toBe(400);
    expect(JSON.parse(response.body).error.message).toContain("private-1");
  });

  it("still rejects another Teacher's private question", async () => {
    const documentClient = { send: vi.fn(async (command) => {
      if (command.constructor.name !== "GetCommand") return {};
      const { PK, SK } = command.input.Key;
      if (PK === "CLASSROOM#class-1") return { Item: { id: "class-1", ownerSub: "teacher-1", status: "active" } };
      if (PK === "QUESTION#private-1" && SK === "META") return { Item: { ownerSub: "teacher-2", scope: "teacher", status: "active" } };
      return {};
    }) };
    const response = await handleAssignmentsRoute({
      method: "POST", path: "/api/v1/assignments", claims: { sub: "teacher-1" },
      account: { role: "Teacher", cognitoSub: "teacher-1" }, documentClient,
      body: { title: "Practice", classroomId: "class-1", questionIds: ["private-1"] },
    });
    expect(response.statusCode).toBe(403);
  });
});
