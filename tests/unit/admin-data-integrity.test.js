import { describe, expect, it, vi } from "vitest";
import { handleClassroomsRoute } from "../../backend/src/domains/classrooms.js";
import { handleParentRoute } from "../../backend/src/domains/parent.js";
import { handleAssignmentsRoute } from "../../backend/src/domains/assignments.js";
import { handleQuestionsRoute } from "../../backend/src/domains/questions.js";
import { handleSubmissionsRoute } from "../../backend/src/domains/submissions.js";

const admin = { role: "Admin", cognitoSub: "admin-1", displayName: "Admin" };
const claims = { sub: "admin-1" };
const body = (response) => JSON.parse(response.body);

describe("AWS Admin global governance and cursor contracts", () => {
  it("returns a cursor page of global classrooms to Admin", async () => {
    const send = vi.fn().mockResolvedValueOnce({ Items: [{ id: "class-1", entityType: "CLASSROOM" }], LastEvaluatedKey: { PK: "CLASSROOM#class-1", SK: "META" } });
    const response = await handleClassroomsRoute({ method: "GET", path: "/api/v1/classrooms", claims, account: admin, documentClient: { send }, query: { limit: "1" } });
    expect(response.statusCode).toBe(200);
    expect(body(response).data).toHaveLength(1);
    expect(body(response).meta.nextCursor).toBeTruthy();
    expect(send.mock.calls[0][0].input.IndexName).toBe("AdminClassroomsIndex");
    expect(send.mock.calls[0][0].input.KeyConditionExpression).toContain("adminClassroomPK");
  });

  it("archives and restores an Admin classroom through the PATCH status endpoint", async () => {
    const classroom = { PK: "CLASSROOM#c1", SK: "META", id: "c1", ownerSub: "teacher-1", status: "active" };
    const send = vi.fn().mockResolvedValueOnce({ Item: classroom }).mockResolvedValueOnce({ Attributes: { ...classroom, status: "archived" } });
    const response = await handleClassroomsRoute({ method: "PATCH", path: "/api/v1/classrooms/c1", claims, account: admin, documentClient: { send }, body: { status: "archived" } });
    expect(response.statusCode).toBe(200);
    expect(body(response).data.status).toBe("archived");
    expect(send.mock.calls[1][0].input.ExpressionAttributeValues[":status"]).toBe("archived");
  });

  it("loads every classroom roster page before deleting all membership records", async () => {
    const classroom = { PK: "CLASSROOM#c1", SK: "META", id: "c1", ownerSub: "teacher-1", inviteCode: "A1B2C3D4E5" };
    const send = vi.fn()
      .mockResolvedValueOnce({ Item: classroom })
      .mockResolvedValueOnce({ Items: [{ PK: "CLASSROOM#c1", SK: "MEMBER#s1" }], LastEvaluatedKey: { PK: "CLASSROOM#c1", SK: "MEMBER#s1" } })
      .mockResolvedValueOnce({ Items: [{ PK: "CLASSROOM#c1", SK: "MEMBER#s2" }] })
      .mockResolvedValueOnce({});
    const response = await handleClassroomsRoute({ method: "DELETE", path: "/api/v1/classrooms/c1", claims, account: admin, documentClient: { send } });
    expect(response.statusCode).toBe(200);
    expect(send.mock.calls[1][0].input.ExclusiveStartKey).toBeUndefined();
    expect(send.mock.calls[2][0].input.ExclusiveStartKey).toEqual({ PK: "CLASSROOM#c1", SK: "MEMBER#s1" });
    expect(send.mock.calls[3][0].input.TransactItems).toHaveLength(4);
  });

  it("lists global PARENT_CONNECTION records for Admin rather than querying an Admin student partition", async () => {
    const send = vi.fn().mockResolvedValueOnce({ Items: [{ id: "connection-1", entityType: "PARENT_CONNECTION" }], LastEvaluatedKey: { PK: "PARENT#p1", SK: "CONNECTION#connection-1" } });
    const response = await handleParentRoute({ method: "GET", path: "/api/v1/parent/connections", claims, account: admin, documentClient: { send }, query: { limit: "1" } });
    expect(response.statusCode).toBe(200);
    expect(body(response).data[0].id).toBe("connection-1");
    expect(body(response).meta.nextCursor).toBeTruthy();
    expect(send.mock.calls[0][0].input.IndexName).toBe("AdminParentConnectionsIndex");
    expect(send.mock.calls[0][0].input.KeyConditionExpression).toContain("adminParentConnectionPK");
  });

  it("updates Admin relationship status conditionally with an immutable audit event", async () => {
    const connection = { PK: "PARENT#p1", SK: "CONNECTION#c1", id: "c1", entityType: "PARENT_CONNECTION", parentSub: "p1", studentSub: "s1", status: "pending" };
    const send = vi.fn().mockResolvedValueOnce({ Items: [connection] }).mockResolvedValueOnce({});
    const response = await handleParentRoute({ method: "PATCH", path: "/api/v1/parent/connections/c1", claims, account: admin, documentClient: { send }, body: { status: "approved" } });
    expect(response.statusCode).toBe(200);
    expect(body(response).data).toMatchObject({ id: "c1", status: "approved" });
    const tx = send.mock.calls[1][0].input.TransactItems;
    expect(tx[0].Update.ConditionExpression).toContain("#status = :previous");
    expect(tx.some((item) => item.Put?.Item.entityType === "ADMIN_AUDIT_EVENT")).toBe(true);
    expect(tx.at(-1).Put.ConditionExpression).toContain("attribute_not_exists(PK)");
  });

  it("uses a deterministic conditional parent/student uniqueness reservation during connection creation", async () => {
    const send = vi.fn()
      .mockResolvedValueOnce({ Item: { cognitoSub: "student-1" } })
      .mockResolvedValueOnce({ Item: { cognitoSub: "student-1", role: "Student", status: "active", displayName: "Learner" } })
      .mockResolvedValueOnce({ Items: [] })
      .mockResolvedValueOnce({});
    const response = await handleParentRoute({ method: "POST", path: "/api/v1/parent/connections/request", claims: { sub: "parent-1" }, account: { role: "Parent", cognitoSub: "parent-1", displayName: "Parent" }, documentClient: { send }, body: { studentId: "PPSE123456" } });
    expect(response.statusCode).toBe(201);
    const tx = send.mock.calls[3][0].input.TransactItems;
    expect(tx[2].Update.Key).toEqual({ PK: "PARENT_CONNECTION_UNIQUE#parent-1", SK: "STUDENT#student-1" });
    expect(tx[2].Update.ConditionExpression).toContain("attribute_not_exists(PK)");
  });

  it("persists assignment archive status and remembers its previous state for restoration", async () => {
    const assignment = { PK: "ASSIGNMENT#a1", SK: "META", id: "a1", ownerSub: "teacher-1", status: "published" };
    const send = vi.fn().mockResolvedValueOnce({ Item: assignment }).mockResolvedValueOnce({ Attributes: { ...assignment, status: "archived", archivedFromStatus: "published" } });
    const response = await handleAssignmentsRoute({ method: "PATCH", path: "/api/v1/assignments/a1", claims, account: admin, documentClient: { send }, body: { status: "archived" } });
    expect(response.statusCode).toBe(200);
    expect(send.mock.calls[1][0].input.TransactItems[0].Update.ExpressionAttributeValues[":archivedFromStatus"]).toBe("published");
  });

  it("paginates Admin question-bank reads using scan cursors", async () => {
    const send = vi.fn().mockResolvedValueOnce({ Items: [{ id: "q1", entityType: "QUESTION", status: "active" }], LastEvaluatedKey: { PK: "QUESTION#q1", SK: "META" } });
    const response = await handleQuestionsRoute({ method: "GET", path: "/api/v1/questions", claims, account: admin, documentClient: { send }, query: { limit: "5" } });
    expect(response.statusCode).toBe(200);
    expect(body(response).data).toHaveLength(1);
    expect(body(response).meta.nextCursor).toBeTruthy();
    expect(send.mock.calls[0][0].input.Limit).toBe(5);
  });

  it("paginates assignment submission hydration and returns a next cursor", async () => {
    const assignment = { PK: "ASSIGNMENT#a1", SK: "META", id: "a1", ownerSub: "teacher-1" };
    const send = vi.fn()
      .mockResolvedValueOnce({ Item: assignment })
      .mockResolvedValueOnce({ Items: [{ id: "submission-1", studentSub: "student-1", assignmentId: "a1" }], LastEvaluatedKey: { PK: "ASSIGNMENT#a1", SK: "SUBMISSION#student-1" } })
      .mockResolvedValueOnce({ Item: { displayName: "Learner", email: "learner@example.test" } });
    const response = await handleSubmissionsRoute({ method: "GET", path: "/api/v1/assignments/a1/submissions", claims: { sub: "teacher-1" }, account: { role: "Teacher", cognitoSub: "teacher-1" }, documentClient: { send }, query: { limit: "1" } });
    expect(response.statusCode).toBe(200);
    expect(body(response).data[0].studentEmail).toBe("learner@example.test");
    expect(body(response).meta.nextCursor).toBeTruthy();
    expect(send.mock.calls[1][0].input.Limit).toBe(1);
  });

  it("keeps independent history and grade cursors so one exhausted stream is not replayed", async () => {
    const assignment = { PK: "ASSIGNMENT#a1", SK: "META", id: "a1", classroomId: "c1", ownerSub: "student-1" };
    const firstSend = vi.fn()
      .mockResolvedValueOnce({ Item: assignment })
      .mockResolvedValueOnce({ Item: { studentSub: "student-1" } })
      .mockResolvedValueOnce({ Items: [{ event: "submitted", createdAt: "2026-01-01T00:00:00.000Z" }], LastEvaluatedKey: { PK: "ASSIGNMENT#a1", SK: "SUBMISSION_HISTORY#student-1#1" } })
      .mockResolvedValueOnce({ Items: [{ event: "graded", createdAt: "2026-01-02T00:00:00.000Z" }] });
    const first = await handleSubmissionsRoute({ method: "GET", path: "/api/v1/assignments/a1/submissions/student-1/history", claims: { sub: "student-1" }, account: { role: "Student", cognitoSub: "student-1" }, documentClient: { send: firstSend }, query: { limit: "2" } });
    const cursor = body(first).meta.nextCursor;
    expect(cursor).toBeTruthy();
    const secondSend = vi.fn()
      .mockResolvedValueOnce({ Item: assignment })
      .mockResolvedValueOnce({ Item: { studentSub: "student-1" } })
      .mockResolvedValueOnce({ Items: [{ event: "feedback", createdAt: "2026-01-03T00:00:00.000Z" }] });
    const second = await handleSubmissionsRoute({ method: "GET", path: "/api/v1/assignments/a1/submissions/student-1/history", claims: { sub: "student-1" }, account: { role: "Student", cognitoSub: "student-1" }, documentClient: { send: secondSend }, query: { limit: "2", cursor } });
    expect(body(second).data).toHaveLength(1);
    expect(secondSend).toHaveBeenCalledTimes(3);
  });
});
