import { describe, expect, it, vi } from "vitest";
import { handleSubmissionsRoute, parseAssignmentDate } from "../../backend/src/domains/submissions.js";

const assignment = { id: "a-1", classroomId: "c-1", status: "published", questions: [{ questionId: "q-1", type: "short-answer", points: 1 }] };

function routeFor(current, assignmentStatus = "published", overrides = {}) {
  const client = { send: vi.fn(async (command) => {
    const { TableName, Key } = command.input;
    if (command.constructor.name === "GetCommand" && Key?.PK === "ASSIGNMENT#a-1" && Key?.SK === "META") return { Item: { ...assignment, ...overrides.assignment, status: assignmentStatus } };
    if (command.constructor.name === "GetCommand" && Key?.PK === "CLASSROOM#c-1") return { Item: overrides.member === false ? undefined : { studentSub: "student-1" } };
    if (command.constructor.name === "GetCommand" && Key?.SK === "SUBMISSION#student-1") return { Item: current };
    if (command.constructor.name === "UpdateCommand") return { Attributes: {} };
    if (command.constructor.name === "PutCommand") return {};
    return {};
  }) };
  return { client, run: () => handleSubmissionsRoute({ method: "PUT", path: "/api/v1/assignments/a-1/submissions/draft", claims: { sub: "student-1" }, account: { role: "Student" }, documentClient: client, body: { answers: {} } }) };
}

describe("assignment draft start and save idempotency", () => {
  it("creates the first draft when no SUBMISSION record exists", async () => {
    const { client, run } = routeFor(null);
    const response = await run();
    expect(response.statusCode).toBe(201);
    expect(JSON.parse(response.body).data).toMatchObject({ assignmentId: "a-1", studentSub: "student-1", status: "in_progress", answers: {} });
    expect(client.send.mock.calls.some(([command]) => command.constructor.name === "PutCommand" && command.input.Item?.SK === "SUBMISSION#student-1")).toBe(true);
  });

  it.each(["draft", "in_progress"])("updates an existing %s draft instead of returning 409", async (status) => {
    const { client, run } = routeFor({ PK: "ASSIGNMENT#a-1", SK: "SUBMISSION#student-1", id: "submission-1", status, answers: { "q-1": "old" } });
    const response = await run();
    expect(response.statusCode).toBe(200);
    expect(JSON.parse(response.body).data).toMatchObject({ id: "submission-1", status: "in_progress", answers: {} });
    const update = client.send.mock.calls.find(([command]) => command.constructor.name === "UpdateCommand")[0];
    expect(update.input.ConditionExpression).toContain("IN (:draft, :inProgress)");
  });

  it.each(["submitted", "graded", "closed"])("returns a clear conflict for a %s submission", async (status) => {
    const { client, run } = routeFor({ PK: "ASSIGNMENT#a-1", SK: "SUBMISSION#student-1", id: "submission-1", status });
    const response = await run();
    expect(response.statusCode).toBe(409);
    expect(client.send.mock.calls.some(([command]) => command.constructor.name === "UpdateCommand")).toBe(false);
  });

  it("returns 409 when the assignment itself is closed", async () => {
    const { client, run } = routeFor(null, "archived");
    const response = await run();
    expect(response.statusCode).toBe(409);
    expect(JSON.parse(response.body).error.message).toMatch(/closed or locked/i);
    expect(client.send.mock.calls.some(([command]) => command.constructor.name === "PutCommand")).toBe(false);
  });

  it("requires the student's MEMBER record in the assignment classroom", async () => {
    const { run } = routeFor(null, "published", { member: false });
    const response = await run();
    expect(response.statusCode).toBe(403);
    expect(JSON.parse(response.body).error.message).toMatch(/not available to you/i);
  });

  it("rejects draft creation before opensAt and after dueAt when late work is disabled", async () => {
    const notOpen = routeFor(null, "published", { assignment: { opensAt: "2999-01-01T00:00:00.000Z" } });
    const beforeOpenResponse = await notOpen.run();
    expect(beforeOpenResponse.statusCode).toBe(409);
    expect(JSON.parse(beforeOpenResponse.body).error.message).toMatch(/not open yet/i);

    const pastDue = routeFor(null, "published", { assignment: { dueAt: "2000-01-01T00:00:00.000Z", allowLateSubmissions: false } });
    const pastDueResponse = await pastDue.run();
    expect(pastDueResponse.statusCode).toBe(409);
    expect(JSON.parse(pastDueResponse.body).error.message).toMatch(/deadline has passed/i);
  });

  it("accepts Vietnam-local datetime-local opensAt and dueAt values", async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-12-29T21:48:00+07:00"));
    try {
      const available = routeFor(null, "published", { assignment: { opensAt: "2026-12-29T21:43", dueAt: "2027-01-05T21:43", allowLateSubmissions: false } });
      const response = await available.run();
      expect(response.statusCode).toBe(201);
    } finally { vi.useRealTimers(); }
  });
});

describe("assignment date parsing", () => {
  it("applies the configured/default timezone to bare datetime-local strings", () => {
    expect(parseAssignmentDate("2026-12-29T21:43")).toBe(Date.parse("2026-12-29T21:43:00+07:00"));
    expect(parseAssignmentDate("2026-12-29T21:43", "+05:30")).toBe(Date.parse("2026-12-29T21:43:00+05:30"));
  });

  it("preserves explicit UTC and numeric offsets", () => {
    expect(parseAssignmentDate("2026-12-29T21:43:00Z")).toBe(Date.parse("2026-12-29T21:43:00Z"));
    expect(parseAssignmentDate("2026-12-29T21:43:00-04:00")).toBe(Date.parse("2026-12-29T21:43:00-04:00"));
  });
});
