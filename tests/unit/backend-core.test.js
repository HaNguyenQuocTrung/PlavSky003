import { describe, expect, it, vi } from "vitest";
import {
  extractCognitoClaims,
  loadAuthoritativeAccount,
  requireRole,
  requireOwnership,
  requireStudentAccess,
  AuthorizationError,
} from "../../backend/src/lib/auth.js";
import { successResponse, errorResponse } from "../../backend/src/lib/response.js";
import {
  ROLES,
  ValidationError,
  isIsoDate,
  validateIsoDate,
  validateGoalDeadline,
  validateRole,
  validateStudentId,
  sanitizePayload,
  redactAnswerKeys,
  validatePaginationLimit,
} from "../../backend/src/lib/validation.js";
import {
  transactWrite,
  putIfAbsent,
  updateIfExists,
  queryAllPages,
  queryPage,
  scanPage,
  encodeCursor,
  decodeCursor,
} from "../../backend/src/lib/dynamo.js";

describe("backend HTTP response contract", () => {
  it("formats successful responses as { data, meta }", () => {
    const response = successResponse({ id: "a1" }, { meta: { requestId: "req-1" } });
    expect(response.statusCode).toBe(200);
    expect(response.headers["content-type"]).toContain("application/json");
    expect(JSON.parse(response.body)).toEqual({ data: { id: "a1" }, meta: { requestId: "req-1" } });
  });

  it("formats errors without leaking stack traces", () => {
    const response = errorResponse("NOT_FOUND", "Account not found.", { statusCode: 404 });
    expect(response.statusCode).toBe(404);
    expect(JSON.parse(response.body)).toEqual({ error: { code: "NOT_FOUND", message: "Account not found." } });
  });
});

describe("Cognito identity and authoritative RBAC", () => {
  it("extracts verified JWT claims and ignores client role metadata", () => {
    const claims = extractCognitoClaims({ requestContext: { authorizer: { jwt: { claims: {
      sub: "cognito-sub-1", email: "STUDENT@example.test", email_verified: "true",
      user_metadata: { role: "Admin" }, "custom:role": "Admin",
    } } } } });
    expect(claims).toMatchObject({ sub: "cognito-sub-1", email: "student@example.test", emailVerified: true });
    expect(claims).not.toHaveProperty("role");
  });

  it("loads the role from the canonical DynamoDB profile, not JWT user_metadata", async () => {
    const documentClient = { send: vi.fn().mockResolvedValue({ Item: {
      PK: "ACCOUNT#cognito-sub-1", SK: "PROFILE", role: "Student", status: "active",
    } }) };
    const claims = { sub: "cognito-sub-1", user_metadata: { role: "Admin" } };
    const account = await loadAuthoritativeAccount({ documentClient, tableName: "PlavSkyAccounts", claims });
    expect(documentClient.send).toHaveBeenCalledOnce();
    const command = documentClient.send.mock.calls[0][0];
    expect(command.constructor.name).toBe("GetCommand");
    expect(command.input).toMatchObject({
      TableName: "PlavSkyAccounts", Key: { PK: "ACCOUNT#cognito-sub-1", SK: "PROFILE" }, ConsistentRead: true,
    });
    expect(account.role).toBe("Student");
    expect(account.cognitoSub).toBe("cognito-sub-1");
  });

  it("rejects missing claims, disabled accounts and unrecognized server roles", async () => {
    expect(() => extractCognitoClaims({})).toThrow(AuthorizationError);
    await expect(loadAuthoritativeAccount({
      documentClient: { send: vi.fn().mockResolvedValue({ Item: { role: "Student", status: "disabled" } }) },
      tableName: "PlavSkyAccounts", claims: { sub: "sub-1" },
    })).rejects.toMatchObject({ statusCode: 403 });
    await expect(loadAuthoritativeAccount({
      documentClient: { send: vi.fn().mockResolvedValue({ Item: { role: "SuperAdmin", status: "active" } }) },
      tableName: "PlavSkyAccounts", claims: { sub: "sub-1" },
    })).rejects.toMatchObject({ statusCode: 403 });
  });

  it.each(ROLES)("enforces the %s role as a server-side authorization decision", (role) => {
    const account = { role, cognitoSub: "owner-1" };
    expect(requireRole(account, [role])).toBe(account);
    expect(() => requireRole(account, ROLES.filter((candidate) => candidate !== role)))
      .toThrow(AuthorizationError);
  });

  it("enforces resource ownership and Student relationship boundaries", () => {
    const student = { role: "Student", cognitoSub: "student-1" };
    expect(requireOwnership(student, { ownerSub: "student-1" })).toBeTruthy();
    expect(() => requireOwnership(student, { ownerSub: "student-2" })).toThrow(AuthorizationError);
    expect(requireOwnership({ role: "Admin" }, { ownerSub: "someone-else" })).toBeTruthy();
    expect(requireStudentAccess(student, "student-1")).toBe(true);
    expect(requireStudentAccess({ role: "Parent" }, "student-2", { parentConnections: ["student-2"] })).toBe(true);
    expect(requireStudentAccess({ role: "Teacher" }, "student-3", { teacherClassroomStudentSubs: ["student-3"] })).toBe(true);
    expect(requireStudentAccess({ role: "Admin" }, "student-4")).toBe(true);
    expect(() => requireStudentAccess({ role: "Parent" }, "student-5", { parentConnections: [] }))
      .toThrow(AuthorizationError);
  });
});

describe("strict semantic input validation", () => {
  it("accepts real ISO calendar dates and rejects malformed or impossible dates", () => {
    expect(isIsoDate("2024-02-29")).toBe(true);
    expect(isIsoDate("2025-02-29")).toBe(false);
    expect(isIsoDate("2026-2-02")).toBe(false);
    expect(() => validateIsoDate("2026-13-01")).toThrow(ValidationError);
  });

  it("requires goal deadlines to be today or later", () => {
    const now = new Date("2026-12-02T09:00:00.000Z");
    expect(validateGoalDeadline("2026-12-02", { now })).toBe("2026-12-02");
    expect(validateGoalDeadline("2026-12-03", { now })).toBe("2026-12-03");
    expect(() => validateGoalDeadline("2026-12-01", { now })).toThrow(/must not be in the past/);
  });

  it("allows only the four canonical application roles and valid Student IDs", () => {
    expect(ROLES).toEqual(["Student", "Teacher", "Parent", "Admin"]);
    expect(validateRole("Teacher")).toBe("Teacher");
    expect(() => validateRole("admin")).toThrow(ValidationError);
    expect(validateStudentId("PPSE260042")).toBe("PPSE260042");
    expect(() => validateStudentId("STU260042")).toThrow(ValidationError);
  });

  it("sanitizes JSON payload structure and rejects prototype pollution and invalid values", () => {
    expect(sanitizePayload({ title: "Portfolio", tags: ["html", "css"], score: 10 })).toEqual({
      title: "Portfolio", tags: ["html", "css"], score: 10,
    });
    expect(() => sanitizePayload(JSON.parse('{"__proto__":{"admin":true}}'))).toThrow(ValidationError);
    expect(() => sanitizePayload({ score: Number.NaN })).toThrow(ValidationError);
    expect(() => sanitizePayload({ nested: { value: "x" } }, { maxDepth: 1 })).toThrow(ValidationError);
    expect(() => sanitizePayload({ values: [1, 2, 3] }, { maxArrayLength: 2 })).toThrow(ValidationError);
    expect(() => sanitizePayload({ first: 1, second: 2 }, { maxObjectKeys: 1 })).toThrow(ValidationError);
    expect(() => sanitizePayload({ ["x".repeat(5)]: true }, { maxKeyLength: 4 })).toThrow(ValidationError);
  });

  it("redacts answer keys recursively from Student-facing response payloads", () => {
    const result = redactAnswerKeys({
      id: "quiz-1", answerKey: "A", questions: [{ prompt: "2 + 2?", correct_answer: "4", correct_option: 1, is_correct: true, options: ["3", "4"] }],
    });
    expect(result).toEqual({ id: "quiz-1", questions: [{ prompt: "2 + 2?", options: ["3", "4"] }] });
  });

  it("validates bounded cursor page sizes", () => {
    expect(validatePaginationLimit(undefined)).toBe(25);
    expect(validatePaginationLimit("50")).toBe(50);
    expect(() => validatePaginationLimit(101)).toThrow(ValidationError);
    expect(() => validatePaginationLimit(1.5)).toThrow(ValidationError);
  });
});

describe("DynamoDB transactional and cursor helpers", () => {
  it("uses a DynamoDB transaction command and rejects empty or oversized transactions", async () => {
    const documentClient = { send: vi.fn().mockResolvedValue({}) };
    await transactWrite(documentClient, [{ Put: { TableName: "PlavSkyRecords", Item: { PK: "USER#1", SK: "GOAL#1" } } }]);
    expect(documentClient.send.mock.calls[0][0].constructor.name).toBe("TransactWriteCommand");
    await expect(transactWrite(documentClient, [])).rejects.toThrow(/between 1 and 100/);
    await expect(transactWrite(documentClient, Array.from({ length: 101 }, () => ({}))))
      .rejects.toThrow(/between 1 and 100/);
  });

  it("applies conditional create and update expressions", async () => {
    const documentClient = { send: vi.fn().mockResolvedValue({ Attributes: { PK: "USER#1" } }) };
    await putIfAbsent(documentClient, { tableName: "PlavSkyRecords", item: { PK: "USER#1", SK: "GOAL#1" } });
    expect(documentClient.send.mock.calls[0][0].input.ConditionExpression).toBe("attribute_not_exists(PK)");
    await updateIfExists(documentClient, {
      tableName: "PlavSkyRecords", key: { PK: "USER#1", SK: "GOAL#1" },
      updateExpression: "SET #status = :status", expressionAttributeValues: { ":status": "done" },
    });
    expect(documentClient.send.mock.calls[1][0].input.ConditionExpression).toBe("attribute_exists(PK)");
    expect(documentClient.send.mock.calls[1][0].input.ReturnValues).toBe("ALL_NEW");
  });

  it("round-trips opaque pagination cursors and rejects malformed cursors", () => {
    const key = { PK: "USER#1", SK: "GOAL#25" };
    expect(decodeCursor(encodeCursor(key))).toEqual(key);
    expect(encodeCursor(undefined)).toBeUndefined();
    expect(() => decodeCursor("not-a-cursor")).toThrow(/cursor is invalid/);
  });

  it("loads every query page and returns a next cursor for bounded requests", async () => {
    const documentClient = { send: vi.fn()
      .mockResolvedValueOnce({ Items: [{ id: 1 }], LastEvaluatedKey: { PK: "P", SK: "1" } })
      .mockResolvedValueOnce({ Items: [{ id: 2 }] }) };
    const all = await queryAllPages(documentClient, { TableName: "PlavSkyRecords", KeyConditionExpression: "PK = :pk" });
    expect(all).toMatchObject({ items: [{ id: 1 }, { id: 2 }], pages: 2 });
    const pageClient = { send: vi.fn().mockResolvedValue({ Items: [{ id: 3 }], LastEvaluatedKey: { PK: "P", SK: "3" } }) };
    const page = await queryPage(pageClient, { TableName: "PlavSkyRecords" }, { limit: 10 });
    expect(page.items).toEqual([{ id: 3 }]);
    expect(decodeCursor(page.nextCursor)).toEqual({ PK: "P", SK: "3" });
  });

  it("supports bounded scan pages with an opaque LastEvaluatedKey cursor", async () => {
    const key = { PK: "QUESTION#q25", SK: "META" };
    const documentClient = { send: vi.fn().mockResolvedValue({ Items: [{ id: "q1" }], LastEvaluatedKey: key }) };
    const page = await scanPage(documentClient, { TableName: "PlavSkyRecords", FilterExpression: "entityType = :type", ExpressionAttributeValues: { ":type": "QUESTION" } }, { limit: "1" });
    expect(page.items).toEqual([{ id: "q1" }]);
    expect(documentClient.send.mock.calls[0][0].input.Limit).toBe(1);
    expect(decodeCursor(page.nextCursor)).toEqual(key);
  });
});
