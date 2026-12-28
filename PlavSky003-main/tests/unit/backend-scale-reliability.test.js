import { describe, expect, it, vi } from "vitest";
import { handleClassroomsRoute } from "../../backend/src/domains/classrooms.js";
import { handleAssignmentsRoute } from "../../backend/src/domains/assignments.js";
import { handleParentRoute } from "../../backend/src/domains/parent.js";
import { createNotificationOutboxRecord, processNotificationOutboxItem } from "../../backend/src/domains/notificationRecords.js";
import { consumeMejinQuota } from "../../backend/src/domains/mejin.js";

const admin = { role: "Admin", cognitoSub: "admin-1" };
const claims = { sub: "admin-1" };
const responseBody = (response) => JSON.parse(response.body);

describe("DynamoDB scale and reliability contracts", () => {
  it("uses indexed Query cursor reads for all Admin global entity lists", async () => {
    const cases = [
      [handleClassroomsRoute, "/api/v1/classrooms", "AdminClassroomsIndex", "adminClassroomPK"],
      [handleAssignmentsRoute, "/api/v1/assignments", "AdminAssignmentsIndex", "adminAssignmentPK"],
      [handleParentRoute, "/api/v1/parent/connections", "AdminParentConnectionsIndex", "adminParentConnectionPK"],
    ];
    for (const [handler, path, indexName, keyName] of cases) {
      const send = vi.fn().mockResolvedValue({ Items: [{ id: "row-1" }], LastEvaluatedKey: { PK: "P", SK: "S" } });
      const result = await handler({ method: "GET", path, claims, account: admin, documentClient: { send }, query: { limit: 7 } });
      expect(result.statusCode).toBe(200);
      const command = send.mock.calls[0][0];
      expect(command.constructor.name).toBe("QueryCommand");
      expect(command.input.IndexName).toBe(indexName);
      expect(command.input.KeyConditionExpression).toContain(keyName);
      expect(command.input.Limit).toBe(7);
      expect(command.input).not.toHaveProperty("FilterExpression");
      expect(command.constructor.name).not.toBe("ScanCommand");
      expect(responseBody(result).meta.nextCursor).toBeTruthy();
    }
  });

  it("writes stable outbox events and retries partial fan-out idempotently", async () => {
    const event = createNotificationOutboxRecord({
      recipients: ["student-1", "student-2"], eventId: "event-1", now: "2026-12-24T00:00:00.000Z",
      type: "assignment", title: { en: "New assignment" }, body: { en: "Ready" }, entityId: "assignment-1",
    });
    expect(event).toMatchObject({ PK: "OUTBOX#NOTIFICATION", status: "pending", recipients: ["student-1", "student-2"] });
    const writes = [];
    let failSecond = true;
    const client = { send: vi.fn(async (command) => {
      if (command.constructor.name === "PutCommand") {
        writes.push(command.input.Item);
        if (command.input.Item.userSub === "student-2" && failSecond) { failSecond = false; throw new Error("temporary DynamoDB outage"); }
        if (command.input.Item.userSub === "student-1" && writes.filter((item) => item.userSub === "student-1").length > 1) {
          const duplicate = new Error("already delivered"); duplicate.name = "ConditionalCheckFailedException"; throw duplicate;
        }
        return {};
      }
      if (command.constructor.name === "UpdateCommand") return {};
      throw new Error(`Unexpected command ${command.constructor.name}`);
    }) };
    const first = await processNotificationOutboxItem(client, event, { now: "2026-12-24T00:01:00.000Z" });
    expect(first.status).toBe("pending");
    expect(first.attempts).toBe(1);
    const retry = await processNotificationOutboxItem(client, { ...event, attempts: 1 }, { now: "2026-12-24T00:02:00.000Z" });
    expect(retry).toMatchObject({ status: "processed", delivered: 2 });
    const firstRecipientWrites = writes.filter((item) => item.userSub === "student-1");
    expect(firstRecipientWrites).toHaveLength(2);
    expect(firstRecipientWrites[0].id).toBe(firstRecipientWrites[1].id);
    expect(firstRecipientWrites[0].SK).toBe(firstRecipientWrites[1].SK);
    expect(client.send.mock.calls.at(-1)[0].input.ExpressionAttributeValues[":status"]).toBe("processed");
  });

  it("commits the assignment publish transition and notification outbox event atomically", async () => {
    const assignment = { PK: "ASSIGNMENT#a1", SK: "META", id: "a1", ownerSub: "teacher-1", classroomId: "c1", classroomName: "Web 101", status: "draft", questions: [{ questionId: "q1" }] };
    const send = vi.fn()
      .mockResolvedValueOnce({ Item: assignment })
      .mockResolvedValueOnce({ Item: { id: "c1", status: "active", name: "Web 101" } })
      .mockResolvedValueOnce({});
    const result = await handleAssignmentsRoute({ method: "PATCH", path: "/api/v1/assignments/a1", claims: { sub: "admin-1" }, account: admin, documentClient: { send }, body: { status: "published" } });
    expect(result.statusCode).toBe(200);
    const tx = send.mock.calls[2][0].input.TransactItems;
    expect(tx).toHaveLength(2);
    expect(tx[0].Update.Key).toEqual({ PK: "ASSIGNMENT#a1", SK: "META" });
    expect(tx[1].Put.Item).toMatchObject({ PK: "OUTBOX#NOTIFICATION", entityType: "NOTIFICATION_OUTBOX", status: "pending", recipientSource: { type: "classroomMembers", classroomId: "c1" } });
  });

  it("enforces a shared atomic fixed-window Mejin counter with TTL expiry", async () => {
    const client = { send: vi.fn()
      .mockResolvedValueOnce({ Attributes: { requestCount: 1 } })
      .mockRejectedValueOnce(Object.assign(new Error("limit reached"), { name: "ConditionalCheckFailedException" })) };
    expect(await consumeMejinQuota(client, "student-1", { now: 120_000, limit: 1, windowMs: 60_000 })).toBe(true);
    expect(await consumeMejinQuota(client, "student-1", { now: 121_000, limit: 1, windowMs: 60_000 })).toBe(false);
    const command = client.send.mock.calls[0][0];
    expect(command.constructor.name).toBe("UpdateCommand");
    expect(command.input.Key).toEqual({ PK: "MEJIN_QUOTA#student-1", SK: "WINDOW#120000" });
    expect(command.input.ConditionExpression).toContain("#count < :limit");
    expect(command.input.ExpressionAttributeNames["#count"]).toBe("requestCount");
    expect(command.input.ExpressionAttributeValues[":expiresAt"]).toBe(240);
    expect(command.input.UpdateExpression).toContain("if_not_exists");
  });

  it("bounds Parent overview streams, linked classrooms, and nested assignment reads", async () => {
    const parent = { role: "Parent", cognitoSub: "parent-1" };
    const send = vi.fn();
    const sequence = [
      { Item: { status: "approved", parentSub: "parent-1" } },
      { Item: { role: "Student", studentId: "PPSE260001", displayName: "Learner" } },
      { Items: [] }, { Items: [] }, { Items: [] },
      { Items: Array.from({ length: 5 }, (_, i) => ({ classroomId: `c${i}` })) },
      { Items: [] },
      ...Array.from({ length: 5 }, () => ({ Items: Array.from({ length: 5 }, (_, i) => ({ id: `a${i}`, assignmentId: `a${i}` })) })),
      ...Array.from({ length: 10 }, () => ({ Item: undefined })),
    ];
    sequence.forEach((result) => send.mockResolvedValueOnce(result));
    const result = await handleParentRoute({ method: "GET", path: "/api/v1/parent/children/student-1/overview", claims: { sub: "parent-1" }, account: parent, documentClient: { send }, query: { limit: "999" } });
    expect(result.statusCode).toBe(200);
    const queryCommands = send.mock.calls.map(([command]) => command).filter((command) => command.constructor.name === "QueryCommand");
    expect(queryCommands.slice(0, 5).every((command) => command.input.Limit <= 25)).toBe(true);
    expect(queryCommands.find((command) => command.input.ExpressionAttributeValues?.[":prefix"] === "CLASSROOM#").input.Limit).toBe(5);
    expect(queryCommands.filter((command) => command.input.ExpressionAttributeValues?.[":prefix"] === "ASSIGNMENT#")).toHaveLength(5);
    expect(queryCommands.filter((command) => command.input.ExpressionAttributeValues?.[":prefix"] === "ASSIGNMENT#").every((command) => command.input.Limit === 5)).toBe(true);
    expect(responseBody(result).meta.assignmentLimit).toBe(20);
  });
});
