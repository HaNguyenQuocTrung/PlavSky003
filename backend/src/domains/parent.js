import { randomUUID } from "node:crypto";
import { GetCommand, PutCommand, QueryCommand, TransactWriteCommand, UpdateCommand } from "@aws-sdk/lib-dynamodb";
import { requireRole } from "../lib/auth.js";
import { successResponse } from "../lib/response.js";
import { validateStudentId, ValidationError } from "../lib/validation.js";
import { accountsTable, fail, isConflict, recordsTable, timestamp } from "./shared.js";

const connectionKey = (parentSub, id) => ({ PK: `PARENT#${parentSub}`, SK: `CONNECTION#${id}` });
async function getProfile(client, studentId) {
  const index = await client.send(new GetCommand({ TableName: accountsTable(), Key: { PK: `STUDENTID#${studentId}`, SK: "RESERVATION" }, ConsistentRead: true }));
  if (!index.Item) return null;
  return (await client.send(new GetCommand({ TableName: accountsTable(), Key: { PK: `ACCOUNT#${index.Item.cognitoSub}`, SK: "PROFILE" }, ConsistentRead: true }))).Item;
}
export async function isApprovedParent(documentClient, parentSub, studentSub) {
  const result = await documentClient.send(new GetCommand({ TableName: recordsTable(), Key: { PK: `STUDENT#${studentSub}`, SK: "APPROVED_PARENT" }, ConsistentRead: true }));
  return Boolean(result.Item?.status === "approved" && result.Item.parentSub === parentSub);
}
export async function approvedParentSubs(documentClient, studentSub) {
  const result = await documentClient.send(new QueryCommand({ TableName: recordsTable(), KeyConditionExpression: "PK = :pk AND begins_with(SK, :prefix)", ExpressionAttributeValues: { ":pk": `STUDENT#${studentSub}`, ":prefix": "CONNECTION#" } }));
  return (result.Items ?? []).filter((item) => item.status === "approved").map((item) => item.parentSub);
}
async function requestConnection({ documentClient, claims, account, body }) {
  requireRole(account, ["Parent"]);
  const studentId = validateStudentId(body.studentId); const student = await getProfile(documentClient, studentId);
  if (!student || student.role !== "Student" || student.status !== "active") return fail("NOT_FOUND", "Active Student not found.", 404);
  const existing = await documentClient.send(new QueryCommand({ TableName: recordsTable(), KeyConditionExpression: "PK = :pk AND begins_with(SK, :prefix)", ExpressionAttributeValues: { ":pk": `PARENT#${claims.sub}`, ":prefix": "CONNECTION#" } }));
  if ((existing.Items ?? []).some((item) => item.studentSub === student.cognitoSub && ["pending", "approved"].includes(item.status))) return fail("CONFLICT", "A connection request already exists.", 409);
  const id = randomUUID(); const now = timestamp(); const item = { ...connectionKey(claims.sub, id), entityType: "PARENT_CONNECTION", id, parentSub: claims.sub, parentName: account.displayName ?? account.name, studentSub: student.cognitoSub, studentId, studentName: student.displayName, status: "pending", createdAt: now, updatedAt: now };
  await documentClient.send(new TransactWriteCommand({ TransactItems: [
    { Put: { TableName: recordsTable(), Item: item, ConditionExpression: "attribute_not_exists(PK)" } },
    { Put: { TableName: recordsTable(), Item: { PK: `STUDENT#${student.cognitoSub}`, SK: `CONNECTION#${id}`, parentSub: claims.sub, studentSub: student.cognitoSub, connectionId: id, status: "pending", createdAt: now }, ConditionExpression: "attribute_not_exists(PK)" } },
  ] }));
  return successResponse(item, { statusCode: 201 });
}
async function updateConnection({ documentClient, claims, account, id, approve }) {
  requireRole(account, ["Student"]);
  const query = await documentClient.send(new QueryCommand({ TableName: recordsTable(), KeyConditionExpression: "PK = :pk AND begins_with(SK, :prefix)", ExpressionAttributeValues: { ":pk": `STUDENT#${claims.sub}`, ":prefix": "CONNECTION#" } }));
  const link = (query.Items ?? []).find((item) => item.connectionId === id && item.status === "pending");
  if (!link) return fail("NOT_FOUND", "Pending connection request not found.", 404);
  const now = timestamp(); const status = approve ? "approved" : "rejected";
  const parentKey = connectionKey(link.parentSub, id);
  const tx = [
    { Update: { TableName: recordsTable(), Key: parentKey, UpdateExpression: "SET #status = :status, updatedAt = :now", ConditionExpression: "#status = :pending AND studentSub = :student", ExpressionAttributeNames: { "#status": "status" }, ExpressionAttributeValues: { ":status": status, ":pending": "pending", ":now": now, ":student": claims.sub } } },
    { Update: { TableName: recordsTable(), Key: { PK: `STUDENT#${claims.sub}`, SK: link.SK }, UpdateExpression: "SET #status = :status, updatedAt = :now", ConditionExpression: "#status = :pending", ExpressionAttributeNames: { "#status": "status" }, ExpressionAttributeValues: { ":status": status, ":pending": "pending", ":now": now } } },
  ];
  if (approve) tx.push({ Put: { TableName: recordsTable(), Item: { PK: `STUDENT#${claims.sub}`, SK: "APPROVED_PARENT", parentSub: link.parentSub, connectionId: id, status: "approved", approvedAt: now }, ConditionExpression: "attribute_not_exists(PK)" } });
  await documentClient.send(new TransactWriteCommand({ TransactItems: tx }));
  return successResponse({ id, status });
}

export async function handleParentRoute({ method, path, claims, account, documentClient, body }) {
  if (!path?.startsWith("/api/v1/parent/")) return null;
  try {
    if (path === "/api/v1/parent/connections/request" && method === "POST") return await requestConnection({ documentClient, claims, account, body: body ?? {} });
    if (path === "/api/v1/parent/connections" && method === "GET") {
      requireRole(account, ["Parent", "Student", "Admin"]);
      const pk = account.role === "Parent" ? `PARENT#${claims.sub}` : `STUDENT#${claims.sub}`;
      const result = await documentClient.send(new QueryCommand({ TableName: recordsTable(), KeyConditionExpression: "PK = :pk AND begins_with(SK, :prefix)", ExpressionAttributeValues: { ":pk": pk, ":prefix": "CONNECTION#" } }));
      return successResponse((result.Items ?? []).filter((item) => account.role !== "Student" || item.status === "pending" || item.status === "approved"));
    }
    const action = path.match(/^\/api\/v1\/parent\/connections\/([^/]+)\/(approve|reject)$/);
    if (action && method === "POST") return await updateConnection({ documentClient, claims, account, id: decodeURIComponent(action[1]), approve: action[2] === "approve" });
    if (path === "/api/v1/parent/children" && method === "GET") {
      requireRole(account, ["Parent"]);
      const result = await documentClient.send(new QueryCommand({ TableName: recordsTable(), KeyConditionExpression: "PK = :pk AND begins_with(SK, :prefix)", ExpressionAttributeValues: { ":pk": `PARENT#${claims.sub}`, ":prefix": "CONNECTION#" } }));
      return successResponse((result.Items ?? []).filter((item) => item.status === "approved").map(({ studentSub, studentId, studentName, approvedAt }) => ({ studentSub, studentId, studentName, approvedAt })));
    }
    const overview = path.match(/^\/api\/v1\/parent\/children\/([^/]+)\/overview$/);
    if (overview && method === "GET") {
      requireRole(account, ["Parent"]); const studentSub = decodeURIComponent(overview[1]);
      if (!await isApprovedParent(documentClient, claims.sub, studentSub)) return fail("FORBIDDEN", "An approved Parent–Student connection is required.", 403);
      const [profile, progress, goals, attempts, memberships, activity] = await Promise.all([
        documentClient.send(new GetCommand({ TableName: accountsTable(), Key: { PK: `ACCOUNT#${studentSub}`, SK: "PROFILE" }, ConsistentRead: true })),
        documentClient.send(new QueryCommand({ TableName: recordsTable(), IndexName: "UserRecordsIndex", KeyConditionExpression: "userPK = :pk AND begins_with(userSK, :prefix)", ExpressionAttributeValues: { ":pk": `USER#${studentSub}`, ":prefix": "PROGRESS#" } })),
        documentClient.send(new QueryCommand({ TableName: recordsTable(), KeyConditionExpression: "PK = :pk AND begins_with(SK, :prefix)", ExpressionAttributeValues: { ":pk": `STUDENT#${studentSub}`, ":prefix": "GOAL#" } })),
        documentClient.send(new QueryCommand({ TableName: recordsTable(), KeyConditionExpression: "PK = :pk AND begins_with(SK, :prefix)", ExpressionAttributeValues: { ":pk": `STUDENT#${studentSub}`, ":prefix": "QUIZATTEMPT#" }, ScanIndexForward: false })),
        documentClient.send(new QueryCommand({ TableName: recordsTable(), IndexName: "UserRecordsIndex", KeyConditionExpression: "userPK = :pk AND begins_with(userSK, :prefix)", ExpressionAttributeValues: { ":pk": `USER#${studentSub}`, ":prefix": "CLASSROOM#" } })),
        documentClient.send(new QueryCommand({ TableName: recordsTable(), IndexName: "UserRecordsIndex", KeyConditionExpression: "userPK = :pk AND begins_with(userSK, :prefix)", ExpressionAttributeValues: { ":pk": `USER#${studentSub}`, ":prefix": "ACTIVITY#" }, ScanIndexForward: false })),
      ]);
      if (!profile.Item || profile.Item.role !== "Student") return fail("NOT_FOUND", "Student not found.", 404);
      const assignmentGroups = await Promise.all(
        (memberships.Items ?? []).map((membership) => documentClient.send(new QueryCommand({
          TableName: recordsTable(), IndexName: "ClassroomRecordsIndex",
          KeyConditionExpression: "classroomPK = :pk AND begins_with(classroomSK, :prefix)",
          ExpressionAttributeValues: { ":pk": `CLASSROOM#${membership.classroomId}`, ":prefix": "ASSIGNMENT#" },
        }))),
      );
      const assignedRecords = assignmentGroups.flatMap((result) => result.Items ?? []);
      const assignmentRecords = await Promise.all([...new Map(assignedRecords.map((record) => [record.id, record])).values()].map(async (record) => {
        const assignmentId = record.assignmentId || record.id;
        if (!assignmentId) return null;
        const [assignment, submission] = await Promise.all([
          documentClient.send(new GetCommand({ TableName: recordsTable(), Key: { PK: `ASSIGNMENT#${assignmentId}`, SK: "META" }, ConsistentRead: true })),
          documentClient.send(new GetCommand({ TableName: recordsTable(), Key: { PK: `ASSIGNMENT#${assignmentId}`, SK: `SUBMISSION#${studentSub}` }, ConsistentRead: true })),
        ]);
        if (!assignment.Item) return null;
        const item = assignment.Item; const submitted = submission.Item;
        return { id: item.id, title: item.title, className: item.classroomName || "", dueDate: item.dueAt || "", status: item.status, allowLateSubmissions: item.allowLateSubmissions === true, totalPoints: item.totalPoints ?? 0, submissionStatus: submitted?.status || "not_started", score: submitted?.grade?.earned ?? null, feedback: submitted?.grade?.feedback || "", submittedAt: submitted?.submittedAt || null, manualGrades: Object.fromEntries(Object.entries(submitted?.grade?.questionGrades || {}).map(([id, grade]) => [id, typeof grade === "number" ? { score: grade, feedback: "" } : grade])) };
      }));
      return successResponse({ student: { studentId: profile.Item.studentId, displayName: profile.Item.displayName, xp: profile.Item.xp ?? 0 }, progress: progress.Items ?? [], goals: goals.Items ?? [], quizAttempts: (attempts.Items ?? []).map(({ answers, results, ...item }) => item), assignments: assignmentRecords.filter(Boolean), history: (activity.Items ?? []).map(({ PK, SK, userPK, userSK, ...item }) => ({ ...item, id: item.activityId || item.id, date: item.createdAt })) });
    }
    return null;
  } catch (error) {
    if (error?.statusCode) return fail(error.code ?? "FORBIDDEN", error.message, error.statusCode);
    if (error?.code === "VALIDATION_ERROR") return fail(error.code, error.message, 400);
    if (isConflict(error)) return fail("CONFLICT", "The connection changed or the Student already has an approved Parent.", 409);
    throw error;
  }
}
