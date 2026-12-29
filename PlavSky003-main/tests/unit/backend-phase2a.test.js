import { describe, expect, it, vi } from "vitest";
import { activateParent, ensureAccountProvisioned, handleUsersRoute } from "../../backend/src/domains/users.js";
import { redeemRegistrationCode } from "../../backend/src/domains/registration.js";
import { handleClassroomsRoute } from "../../backend/src/domains/classrooms.js";
import { handleLearningRoute } from "../../backend/src/domains/learning.js";
import { handleRegistrationRoute } from "../../backend/src/domains/registration.js";
import { createHandler } from "../../backend/src/handler.js";

const claims = { sub: "cognito-student-1", email: "student@example.test", emailVerified: true, name: "Ada Learner" };
const profile = { PK: "ACCOUNT#cognito-student-1", SK: "PROFILE", cognitoSub: claims.sub, role: "Student", status: "active" };
const bodyOf = (response) => JSON.parse(response.body);

describe("Phase 1 — account provisioning and registration governance", () => {
  it("checks published lesson and practice answers server-side without requiring client keys", async () => {
    const account = { ...profile, role: "Student" };
    const lesson = await handleLearningRoute({ method: "POST", path: "/api/v1/learning/lessons/html-foundations/check", claims, account, documentClient: { send: vi.fn() }, body: { selected: 0 } });
    expect(bodyOf(lesson).data).toMatchObject({ correct: true, correctAnswer: 0 });
    const practice = await handleLearningRoute({ method: "POST", path: "/api/v1/learning/practice-questions/p1/check", claims, account, documentClient: { send: vi.fn() }, body: { selected: 1 } });
    expect(bodyOf(practice).data).toMatchObject({ correct: false, correctAnswer: 0 });
    const invalid = await handleLearningRoute({ method: "POST", path: "/api/v1/learning/lessons/html-foundations/check", claims, account, documentClient: { send: vi.fn() }, body: { selected: 9 } });
    expect(invalid.statusCode).toBe(400);
  });

  it("persists an idempotent practice completion and awards XP atomically", async () => {
    const send = vi.fn().mockResolvedValue({});
    const response = await handleLearningRoute({
      method: "POST", path: "/api/v1/learning/practice-completions", claims,
      account: { ...profile, role: "Student" }, documentClient: { send },
      body: { exerciseId: "practice:foundations", language: "javascript", code: 'function greet(name) { return "Hello " + name; }' },
    });
    expect(response.statusCode).toBe(201);
    expect(bodyOf(response).data).toMatchObject({ exerciseId: "practice:foundations", xpAwarded: 10, badge: "practice-starter" });
    const transaction = send.mock.calls[0][0];
    expect(transaction.constructor.name).toBe("TransactWriteCommand");
    expect(transaction.input.TransactItems).toHaveLength(2);
    expect(transaction.input.TransactItems[0].Put.Item.type).toBe("PRACTICE_COMPLETED");
    expect(transaction.input.TransactItems[0].Put.ConditionExpression).toContain("attribute_not_exists(PK)");
    expect(transaction.input.TransactItems[1].Update.UpdateExpression).toContain("ADD xp :xp");
  });

  it("grades coding practice in the API and refuses completion until every check passes", async () => {
    const account = { ...profile, role: "Student" };
    const failed = await handleLearningRoute({ method: "POST", path: "/api/v1/learning/practice-exercises/check", claims, account, documentClient: { send: vi.fn() }, body: { exerciseId: "practice:foundations", language: "javascript", code: "function greet() { return 1; }" } });
    expect(bodyOf(failed).data.map((item) => item.passed)).toEqual([true, false, false]);
    const rejected = await handleLearningRoute({ method: "POST", path: "/api/v1/learning/practice-completions", claims, account, documentClient: { send: vi.fn() }, body: { exerciseId: "practice:foundations", language: "javascript", code: "function greet() { return 1; }" } });
    expect(rejected.statusCode).toBe(409);
    const passed = await handleLearningRoute({ method: "POST", path: "/api/v1/learning/practice-exercises/check", claims, account, documentClient: { send: vi.fn() }, body: { exerciseId: "practice:foundations", language: "javascript", code: 'function greet(name) { return "Hello " + name; }' } });
    expect(bodyOf(passed).data.every((item) => item.passed)).toBe(true);
  });

  it("allows an eligible Student to activate Parent with an authoritative role update", async () => {
    const parentProfile = { ...profile, role: "Parent", roleStatusSK: "Parent#active#2026-12-02T00:00:00.000Z#cognito-student-1" };
    const send = vi.fn()
      .mockResolvedValueOnce({ Item: profile })
      .mockResolvedValueOnce({ Items: [] })
      .mockResolvedValueOnce({ Items: [] })
      .mockResolvedValueOnce({ Attributes: parentProfile });
    const response = await activateParent({ documentClient: { send }, accountsTable: "PlavSkyAccounts", recordsTable: "PlavSkyRecords", claims, now: new Date("2026-12-02T00:00:00.000Z") });
    expect(response.statusCode).toBe(200);
    expect(bodyOf(response).data.role).toBe("Parent");
    expect(send.mock.calls[3][0].input.ConditionExpression).toContain("#role = :student");
    expect(send.mock.calls[3][0].input.ConditionExpression).toContain("classroomEnrollmentCount = :zero");
    expect(send.mock.calls[3][0].input.ConditionExpression).toContain("assignmentSubmissionCount = :zero");
    expect(send.mock.calls[3][0].input.ExpressionAttributeValues[":parent"]).toBe("Parent");
  });

  it("blocks Parent activation after enrollment or submission and rejects privileged roles", async () => {
    const enrolled = vi.fn()
      .mockResolvedValueOnce({ Item: profile })
      .mockResolvedValueOnce({ Items: [{ classroomId: "class-1" }] });
    const denied = await activateParent({ documentClient: { send: enrolled }, accountsTable: "PlavSkyAccounts", recordsTable: "PlavSkyRecords", claims });
    expect(denied.statusCode).toBe(409);
    expect(enrolled).toHaveBeenCalledTimes(3);

    const submitted = vi.fn()
      .mockResolvedValueOnce({ Item: profile })
      .mockResolvedValueOnce({ Items: [] })
      .mockResolvedValueOnce({ Items: [{ id: "submission-1" }] });
    const submissionDenied = await activateParent({ documentClient: { send: submitted }, accountsTable: "PlavSkyAccounts", recordsTable: "PlavSkyRecords", claims });
    expect(submissionDenied.statusCode).toBe(409);
    expect(submitted).toHaveBeenCalledTimes(3);

    const privileged = vi.fn().mockResolvedValueOnce({ Item: { ...profile, role: "Teacher" } });
    const forbidden = await activateParent({ documentClient: { send: privileged }, accountsTable: "PlavSkyAccounts", recordsTable: "PlavSkyRecords", claims });
    expect(forbidden.statusCode).toBe(403);
    expect(privileged).toHaveBeenCalledTimes(1);

    for (const role of ["Teacher", "Admin"]) {
      const privilegedAccount = vi.fn().mockResolvedValueOnce({ Item: { ...profile, role } });
      const deniedRole = await activateParent({ documentClient: { send: privilegedAccount }, accountsTable: "PlavSkyAccounts", recordsTable: "PlavSkyRecords", claims });
      expect(deniedRole.statusCode).toBe(403);
      expect(bodyOf(deniedRole).error.code).toBe("ROLE_CHANGE_FORBIDDEN");
      expect(privilegedAccount).toHaveBeenCalledTimes(1);
    }
  });

  it("routes POST /users/me/activate-parent through the authenticated user domain", async () => {
    const parentProfile = { ...profile, role: "Parent" };
    const send = vi.fn()
      .mockResolvedValueOnce({ Item: profile })
      .mockResolvedValueOnce({ Items: [] })
      .mockResolvedValueOnce({ Items: [] })
      .mockResolvedValueOnce({ Attributes: parentProfile });
    const response = await handleUsersRoute({
      documentClient: { send }, accountsTable: "PlavSkyAccounts", claims,
      event: { rawPath: "/api/v1/users/me/activate-parent", requestContext: { http: { method: "POST" } }, body: "{}" },
    });
    expect(response.statusCode).toBe(200);
    expect(bodyOf(response).data.role).toBe("Parent");
    expect(send.mock.calls.map(([command]) => command.constructor.name)).toEqual([
      "GetCommand", "QueryCommand", "QueryCommand", "UpdateCommand",
    ]);
  });

  it("keeps an already-Parent account activation idempotent without querying enrollment data", async () => {
    const send = vi.fn().mockResolvedValueOnce({ Item: { ...profile, role: "Parent" } });
    const response = await activateParent({ documentClient: { send }, accountsTable: "PlavSkyAccounts", recordsTable: "PlavSkyRecords", claims });
    expect(response.statusCode).toBe(200);
    expect(bodyOf(response).data.role).toBe("Parent");
    expect(send).toHaveBeenCalledTimes(1);
  });

  it("transactionally provisions a Student profile and reserves a unique PPSE###### ID on first login", async () => {
    const send = vi.fn()
      .mockResolvedValueOnce({})
      .mockResolvedValueOnce({});
    const documentClient = { send };
    const account = await ensureAccountProvisioned({
      documentClient, accountsTable: "PlavSkyAccounts", claims,
      now: new Date("2026-12-02T00:00:00.000Z"), random: () => 42,
    });

    expect(account).toMatchObject({
      PK: `ACCOUNT#${claims.sub}`, SK: "PROFILE", role: "Student", status: "active",
      studentId: "PPSE000042", displayName: "Ada Learner", roleStatusPK: "ACCOUNTS",
    });
    expect(send.mock.calls[0][0].constructor.name).toBe("GetCommand");
    const transaction = send.mock.calls[1][0];
    expect(transaction.constructor.name).toBe("TransactWriteCommand");
    expect(transaction.input.TransactItems).toHaveLength(2);
    expect(transaction.input.TransactItems.map((item) => item.Put.Item.PK)).toEqual([
      `ACCOUNT#${claims.sub}`, "STUDENTID#PPSE000042",
    ]);
    expect(transaction.input.TransactItems.every((item) => item.Put.ConditionExpression.includes("attribute_not_exists(PK)"))).toBe(true);
  });

  it("rejects client attempts to change role/status during profile PATCH", async () => {
    const send = vi.fn()
      .mockResolvedValueOnce({ Item: profile });
    const response = await handleUsersRoute({
      documentClient: { send }, accountsTable: "PlavSkyAccounts", claims,
      event: { rawPath: "/api/v1/users/me", requestContext: { http: { method: "PATCH" } }, body: JSON.stringify({ role: "Admin", status: "active" }) },
    }).catch((error) => error);

    expect(response).toMatchObject({ code: "VALIDATION_ERROR", statusCode: 400 });
    expect(send).toHaveBeenCalledTimes(1);
    expect(send.mock.calls[0][0].constructor.name).toBe("GetCommand");
  });

  it("persists displayName changes through the authenticated profile PATCH route", async () => {
    const updated = { ...profile, displayName: "Ada Updated", updatedAt: "2026-12-24T00:00:00.000Z" };
    const send = vi.fn().mockResolvedValueOnce({ Item: profile }).mockResolvedValueOnce({ Attributes: updated });
    const response = await handleUsersRoute({
      documentClient: { send }, accountsTable: "PlavSkyAccounts", claims,
      event: { rawPath: "/api/v1/users/me", requestContext: { http: { method: "PATCH" } }, body: JSON.stringify({ displayName: " Ada Updated " }) },
    });
    expect(response.statusCode).toBe(200);
    expect(JSON.parse(response.body).data.displayName).toBe("Ada Updated");
    expect(send.mock.calls[1][0].input.UpdateExpression).toContain("#displayName = :displayName");
    expect(send.mock.calls[1][0].input.ExpressionAttributeValues[":displayName"]).toBe("Ada Updated");
  });

  it("redeems a registration code in one transaction that reserves usage, records redemption, and upgrades the role", async () => {
    const code = "PLAVSKY-TEACHER-2026-SECRET";
    const send = vi.fn()
      .mockResolvedValueOnce({ Item: profile })
      .mockResolvedValueOnce({ Item: {
        role: "Teacher", status: "active", maxUses: 3, usedCount: 1,
        expiresAt: Math.floor(Date.now() / 1000) + 3600,
      } })
      .mockResolvedValueOnce({});
    const response = await redeemRegistrationCode({
      documentClient: { send }, recordsTable: "PlavSkyRecords", accountsTable: "PlavSkyAccounts",
      claims, event: { body: JSON.stringify({ code }) },
    });

    expect(response.statusCode).toBe(200);
    expect(bodyOf(response).data.role).toBe("Teacher");
    expect(send.mock.calls[0][0].constructor.name).toBe("GetCommand"); // Existing profile check.
    expect(send.mock.calls[1][0].constructor.name).toBe("GetCommand"); // Strongly consistent code lookup.
    const transaction = send.mock.calls[2][0];
    expect(transaction.constructor.name).toBe("TransactWriteCommand");
    expect(transaction.input.TransactItems).toHaveLength(3);
    const [usage, redemption, accountUpdate] = transaction.input.TransactItems;
    expect(usage.Update.ConditionExpression).toContain("#usedCount < #maxUses");
    expect(usage.Update.ConditionExpression).toContain("#expiresAt > :now");
    expect(redemption.Put.ConditionExpression).toContain("attribute_not_exists(PK)");
    expect(accountUpdate.Update.ExpressionAttributeValues[":role"]).toBe("Teacher");
  });

  it("allows only Admins to create privileged registration codes", async () => {
    const send = vi.fn().mockResolvedValue({});
    const response = await handleRegistrationRoute({
      documentClient: { send }, recordsTable: "PlavSkyRecords",
      account: { role: "Admin", cognitoSub: "admin-1" },
      event: {
        rawPath: "/api/v1/registration-codes", requestContext: { http: { method: "POST" } },
        body: JSON.stringify({ role: "Admin", expiresAt: new Date(Date.now() + 60_000).toISOString(), maxUses: 2 }),
      },
    });
    expect(response.statusCode).toBe(201);
    expect(bodyOf(response).data.role).toBe("Admin");
    expect(send.mock.calls[0][0].constructor.name).toBe("TransactWriteCommand");
    expect(send.mock.calls[0][0].input.TransactItems[0].Put.Item.role).toBe("Admin");

    const denied = await handleRegistrationRoute({
      documentClient: { send: vi.fn() }, recordsTable: "PlavSkyRecords",
      account: { role: "Student", cognitoSub: claims.sub },
      event: { rawPath: "/api/v1/registration-codes", requestContext: { http: { method: "POST" } }, body: "{}" },
    }).catch((error) => error);
    expect(denied).toMatchObject({ statusCode: 403, code: "FORBIDDEN" });
  });

  it("auto-provisions a default Student before the first authenticated non-profile route", async () => {
    let getCount = 0;
    const send = vi.fn((command) => {
      if (command.constructor.name === "GetCommand") {
        getCount += 1;
        return getCount === 1 ? Promise.resolve({}) : Promise.resolve({ Item: {
          ...profile, role: "Student", status: "active", studentId: "PPSE000123",
        } });
      }
      return Promise.resolve({});
    });
    const api = createHandler({ client: { send } });
    const response = await api({
      rawPath: "/api/v1/learning/paths",
      requestContext: { http: { method: "GET" }, authorizer: { jwt: { claims: { sub: claims.sub, email: claims.email, name: claims.name } } } },
    });
    expect(response.statusCode).toBe(200);
    expect(send.mock.calls.some(([command]) => command.constructor.name === "TransactWriteCommand")).toBe(true);
  });

  it("answers CORS preflight without requiring Cognito claims or touching DynamoDB", async () => {
    const send = vi.fn();
    const api = createHandler({ client: { send } });
    const response = await api({
      rawPath: "/api/v1/users/me",
      requestContext: { http: { method: "OPTIONS" } },
    });
    expect(response).toMatchObject({ statusCode: 204, body: "" });
    expect(send).not.toHaveBeenCalled();
  });

  it("dispatches newly implemented Phase 2B assignment routes instead of returning 501", async () => {
    const send = vi.fn().mockResolvedValue({ Item: { ...profile, role: "Student", status: "active" } });
    const api = createHandler({ client: { send } });
    const response = await api({
      rawPath: "/api/v1/assignments",
      requestContext: { http: { method: "GET" }, authorizer: { jwt: { claims: { sub: claims.sub } } } },
    });
    expect(response.statusCode).toBe(200);
    expect(bodyOf(response)).toHaveProperty("data");
  });
});

describe("Phase 2A — classrooms and enrollments", () => {
  it("joins a classroom with conditional membership writes and returns a conflict on duplicate enrollment", async () => {
    const classroom = { id: "class-1", name: "Web Foundations", status: "active", inviteCode: "A1B2C3D4E5", ownerSub: "teacher-1" };
    const send = vi.fn()
      .mockResolvedValueOnce({ Item: { classroomId: classroom.id } })
      .mockResolvedValueOnce({ Item: classroom })
      .mockRejectedValueOnce(Object.assign(new Error("duplicate"), { name: "TransactionCanceledException" }));
    const response = await handleClassroomsRoute({
      method: "POST", path: "/api/v1/classrooms/join", claims, account: { ...profile, role: "Student" },
      documentClient: { send }, body: { inviteCode: classroom.inviteCode },
    });
    expect(response.statusCode).toBe(409);
    const transaction = send.mock.calls[2][0];
    expect(transaction.constructor.name).toBe("TransactWriteCommand");
    expect(transaction.input.TransactItems[0].Put.Item).toMatchObject({
      PK: "CLASSROOM#class-1", SK: `MEMBER#${claims.sub}`, userPK: `USER#${claims.sub}`,
    });
    expect(transaction.input.TransactItems[0].Put.ConditionExpression).toContain("attribute_not_exists(PK)");
    expect(transaction.input.TransactItems[2].Update.Key).toEqual({ PK: `ACCOUNT#${claims.sub}`, SK: "PROFILE" });
    expect(transaction.input.TransactItems[2].Update.UpdateExpression).toContain("classroomEnrollmentCount");
  });

  it("limits roster reads to the classroom owner or an Admin", async () => {
    const classroom = { id: "class-1", ownerSub: "teacher-owner", status: "active" };
    const ownerClient = { send: vi.fn()
      .mockResolvedValueOnce({ Item: classroom })
      .mockResolvedValueOnce({ Items: [{ studentSub: "student-1" }] }) };
    const allowed = await handleClassroomsRoute({
      method: "GET", path: "/api/v1/classrooms/class-1/roster", claims: { sub: "teacher-owner" },
      account: { role: "Teacher", cognitoSub: "teacher-owner" }, documentClient: ownerClient,
    });
    expect(allowed.statusCode).toBe(200);
    expect(bodyOf(allowed).data).toEqual([{ studentSub: "student-1" }]);

    const otherClient = { send: vi.fn().mockResolvedValueOnce({ Item: classroom }) };
    const denied = await handleClassroomsRoute({
      method: "GET", path: "/api/v1/classrooms/class-1/roster", claims: { sub: "teacher-other" },
      account: { role: "Teacher", cognitoSub: "teacher-other" }, documentClient: otherClient,
    });
    expect(denied.statusCode).toBe(403);
    expect(otherClient.send).toHaveBeenCalledTimes(1);
  });
});

describe("Phase 2A — curriculum and idempotent progress", () => {
  it("redacts answer keys and explanations from Students but retains them for Teachers", async () => {
    const student = await handleLearningRoute({
      method: "GET", path: "/api/v1/learning/lessons/html-foundations", claims,
      account: { role: "Student", cognitoSub: claims.sub }, documentClient: { send: vi.fn() },
    });
    const teacher = await handleLearningRoute({
      method: "GET", path: "/api/v1/learning/lessons/html-foundations", claims,
      account: { role: "Teacher", cognitoSub: "teacher-1" }, documentClient: { send: vi.fn() },
    });
    expect(student.statusCode).toBe(200);
    expect(bodyOf(student).data.check).not.toHaveProperty("answer");
    expect(bodyOf(student).data.check).not.toHaveProperty("explanation");
    expect(bodyOf(teacher).data.check).toHaveProperty("answer", 0);
    expect(bodyOf(teacher).data.check).toHaveProperty("explanation");
  });

  it("awards XP once, writes an immutable STUDENT/PROGRESS event, and returns zero XP on repeats", async () => {
    const duplicate = Object.assign(new Error("already completed"), { name: "TransactionCanceledException" });
    const existing = { PK: `STUDENT#${claims.sub}`, SK: "PROGRESS#html-foundations", lessonId: "html-foundations", completed: true };
    const send = vi.fn()
      .mockResolvedValueOnce({})
      .mockRejectedValueOnce(duplicate)
      .mockResolvedValueOnce({ Item: existing });
    const documentClient = { send };
    const context = {
      method: "PUT", path: "/api/v1/learning/progress/html-foundations", claims,
      account: { role: "Student", cognitoSub: claims.sub }, documentClient,
    };
    const first = await handleLearningRoute(context);
    expect(first.statusCode).toBe(201);
    const transaction = send.mock.calls[0][0];
    expect(transaction.constructor.name).toBe("TransactWriteCommand");
    const writes = transaction.input.TransactItems;
    expect(writes[0].Put.Item).toMatchObject({ PK: `STUDENT#${claims.sub}`, SK: "PROGRESS#html-foundations" });
    expect(writes[1].Update.ExpressionAttributeValues[":xp"]).toBe(10);
    expect(writes[2].Put.Item).toMatchObject({ PK: `STUDENT#${claims.sub}`, SK: "PROGRESS#EVENT#html-foundations", xp: 10 });
    expect(writes[2].Put.ConditionExpression).toContain("attribute_not_exists(PK)");

    const second = await handleLearningRoute(context);
    expect(second.statusCode).toBe(200);
    expect(bodyOf(second).data).toMatchObject({ xpAwarded: 0, alreadyCompleted: true });
    expect(send).toHaveBeenCalledTimes(3);
  });

  it("returns paginated progress and activity history only for the authenticated Student", async () => {
    const nextKey = { PK: `STUDENT#${claims.sub}`, SK: "PROGRESS#lesson-2" };
    const send = vi.fn()
      .mockResolvedValueOnce({ Items: [{ lessonId: "html-foundations", pathId: "html-css", completed: true }], LastEvaluatedKey: nextKey })
      .mockResolvedValueOnce({ Items: [{ activityId: "event-1", type: "LESSON_COMPLETED", lessonId: "html-foundations", createdAt: "2026-12-02T00:00:00.000Z" }] });
    const context = { claims, account: { role: "Student", cognitoSub: claims.sub }, documentClient: { send } };
    const progress = await handleLearningRoute({ ...context, method: "GET", path: "/api/v1/learning/progress", query: { limit: "1" } });
    expect(progress.statusCode).toBe(200);
    expect(bodyOf(progress).data).toHaveLength(1);
    expect(bodyOf(progress).meta.nextCursor).toBeTruthy();
    expect(send.mock.calls[0][0].input.IndexName).toBe("UserRecordsIndex");
    const history = await handleLearningRoute({ ...context, method: "GET", path: "/api/v1/learning/history" });
    expect(bodyOf(history).data[0]).toMatchObject({ activityId: "event-1", type: "LESSON_COMPLETED" });
    expect(send.mock.calls[1][0].input.ExpressionAttributeValues[":prefix"]).toBe("ACTIVITY#");

    const denied = await handleLearningRoute({ method: "GET", path: "/api/v1/learning/history", claims, account: { role: "Parent", cognitoSub: "parent-1" }, documentClient: { send: vi.fn() } });
    expect(denied.statusCode).toBe(403);
  });
});
