import { randomUUID } from "node:crypto";
import { GetCommand, PutCommand, QueryCommand, TransactWriteCommand } from "@aws-sdk/lib-dynamodb";
import { requireRole } from "../lib/auth.js";
import { successResponse } from "../lib/response.js";
import { validateStudentId, ValidationError } from "../lib/validation.js";
import { accountsTable, fail, isConflict, recordsTable, timestamp } from "./shared.js";
import { createAdminAuditEvent } from "./audit.js";
import { decodeCursor, encodeCursor, queryAllPages, queryPage } from "../lib/dynamo.js";
import { createNotificationRecord } from "./notificationRecords.js";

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
  const result = await queryAllPages(documentClient, { TableName: recordsTable(), KeyConditionExpression: "PK = :pk AND begins_with(SK, :prefix)", ExpressionAttributeValues: { ":pk": `STUDENT#${studentSub}`, ":prefix": "CONNECTION#" } });
  return result.items.filter((item) => item.status === "approved").map((item) => item.parentSub);
}
async function requestConnection({ documentClient, claims, account, body }) {
  requireRole(account, ["Parent"]);
  const studentId = validateStudentId(body.studentId); const student = await getProfile(documentClient, studentId);
  if (!student || student.role !== "Student" || student.status !== "active") return fail("NOT_FOUND", "Active Student not found.", 404);
  const existing = await queryAllPages(documentClient, { TableName: recordsTable(), KeyConditionExpression: "PK = :pk AND begins_with(SK, :prefix)", ExpressionAttributeValues: { ":pk": `PARENT#${claims.sub}`, ":prefix": "CONNECTION#" } });
  if (existing.items.some((item) => item.studentSub === student.cognitoSub && ["pending", "approved"].includes(item.status))) return fail("CONFLICT", "A connection request already exists.", 409);
  const id = randomUUID(); const now = timestamp(); const item = { ...connectionKey(claims.sub, id), entityType: "PARENT_CONNECTION", adminParentConnectionPK: "ADMIN#PARENT_CONNECTIONS", adminParentConnectionSK: id, id, parentSub: claims.sub, parentName: account.displayName ?? account.name, studentSub: student.cognitoSub, studentId, studentName: student.displayName, status: "pending", createdAt: now, updatedAt: now };
  const notification = createNotificationRecord({ recipientSub: student.cognitoSub, recipientRole: "Student", type: "connection", title: { en: "Parent connection request", vi: "Yêu cầu kết nối phụ huynh" }, body: { en: `${item.parentName || "A Parent"} wants to connect with you.`, vi: `${item.parentName || "Phụ huynh"} muốn kết nối với bạn.` }, route: "/dashboard", entityId: id, action: "review-connection", now });
  await documentClient.send(new TransactWriteCommand({ TransactItems: [
    { Put: { TableName: recordsTable(), Item: item, ConditionExpression: "attribute_not_exists(PK)" } },
    { Put: { TableName: recordsTable(), Item: { PK: `STUDENT#${student.cognitoSub}`, SK: `CONNECTION#${id}`, id, parentSub: claims.sub, parentName: item.parentName, studentSub: student.cognitoSub, studentId, studentName: student.displayName, connectionId: id, status: "pending", createdAt: now, updatedAt: now }, ConditionExpression: "attribute_not_exists(PK)" } },
    { Update: { TableName: recordsTable(), Key: { PK: `PARENT_CONNECTION_UNIQUE#${claims.sub}`, SK: `STUDENT#${student.cognitoSub}` }, UpdateExpression: "SET parentSub = :parent, studentSub = :student, connectionId = :id, #status = :pending, updatedAt = :now", ConditionExpression: "attribute_not_exists(PK) OR #status IN (:rejected, :disconnected)", ExpressionAttributeNames: { "#status": "status" }, ExpressionAttributeValues: { ":parent": claims.sub, ":student": student.cognitoSub, ":id": id, ":pending": "pending", ":rejected": "rejected", ":disconnected": "disconnected", ":now": now } } },
    { Put: { TableName: recordsTable(), Item: notification, ConditionExpression: "attribute_not_exists(PK)" } },
  ] }));
  return successResponse(item, { statusCode: 201 });
}
async function updateConnection({ documentClient, claims, account, id, approve }) {
  requireRole(account, ["Student"]);
  const query = await queryAllPages(documentClient, { TableName: recordsTable(), KeyConditionExpression: "PK = :pk AND begins_with(SK, :prefix)", ExpressionAttributeValues: { ":pk": `STUDENT#${claims.sub}`, ":prefix": "CONNECTION#" } });
  const link = query.items.find((item) => item.connectionId === id && item.status === "pending");
  if (!link) return fail("NOT_FOUND", "Pending connection request not found.", 404);
  const now = timestamp(); const status = approve ? "approved" : "rejected";
  const parentKey = connectionKey(link.parentSub, id);
  const notification = createNotificationRecord({ recipientSub: link.parentSub, recipientRole: "Parent", type: status === "approved" ? "approved" : "connection", title: { en: status === "approved" ? "Connection approved" : "Connection request declined", vi: status === "approved" ? "Đã duyệt kết nối" : "Yêu cầu kết nối đã bị từ chối" }, body: { en: `Your Student connection request was ${status}.`, vi: `Yêu cầu kết nối học sinh của bạn đã được ${status === "approved" ? "phê duyệt" : "từ chối"}.` }, route: "/parent/connections", entityId: id, now });
  const tx = [
    { Update: { TableName: recordsTable(), Key: parentKey, UpdateExpression: "SET #status = :status, updatedAt = :now", ConditionExpression: "#status = :pending AND studentSub = :student", ExpressionAttributeNames: { "#status": "status" }, ExpressionAttributeValues: { ":status": status, ":pending": "pending", ":now": now, ":student": claims.sub } } },
    { Update: { TableName: recordsTable(), Key: { PK: `STUDENT#${claims.sub}`, SK: link.SK }, UpdateExpression: "SET #status = :status, updatedAt = :now", ConditionExpression: "#status = :pending", ExpressionAttributeNames: { "#status": "status" }, ExpressionAttributeValues: { ":status": status, ":pending": "pending", ":now": now } } },
    { Update: { TableName: recordsTable(), Key: { PK: `PARENT_CONNECTION_UNIQUE#${link.parentSub}`, SK: `STUDENT#${claims.sub}` }, UpdateExpression: "SET #status = :status, connectionId = :id, updatedAt = :now", ConditionExpression: "attribute_not_exists(PK) OR connectionId = :id", ExpressionAttributeNames: { "#status": "status" }, ExpressionAttributeValues: { ":status": status, ":now": now, ":id": id } } },
    { Put: { TableName: recordsTable(), Item: notification, ConditionExpression: "attribute_not_exists(PK)" } },
  ];
  if (approve) tx.push({ Put: { TableName: recordsTable(), Item: { PK: `STUDENT#${claims.sub}`, SK: "APPROVED_PARENT", parentSub: link.parentSub, connectionId: id, status: "approved", approvedAt: now }, ConditionExpression: "attribute_not_exists(PK)" } });
  await documentClient.send(new TransactWriteCommand({ TransactItems: tx }));
  return successResponse({ id, status });
}

async function findConnectionById(documentClient, id) {
  const result = await documentClient.send(new QueryCommand({ TableName: recordsTable(), IndexName: "AdminParentConnectionsIndex", KeyConditionExpression: "adminParentConnectionPK = :pk AND adminParentConnectionSK = :sk", ExpressionAttributeValues: { ":pk": "ADMIN#PARENT_CONNECTIONS", ":sk": id } }));
  return result.Items?.[0] ?? null;
}

async function updateAdminConnection({ documentClient, claims, account, id, body }) {
  requireRole(account, ["Admin"]);
  const status = body?.status;
  if (!["pending", "approved", "rejected", "disconnected"].includes(status)) return fail("VALIDATION_ERROR", "status must be pending, approved, rejected, or disconnected.");
  const connection = await findConnectionById(documentClient, id);
  if (!connection) return fail("NOT_FOUND", "Parent connection not found.", 404);
  if (connection.status === status) return successResponse(connection);
  const now = timestamp();
  const history = { fromStatus: connection.status, status, changedAt: now, changedBy: claims.sub };
  const audit = createAdminAuditEvent({ adminSub: claims.sub, action: "parent.connection.status.changed", target: { connectionId: id, parentSub: connection.parentSub, studentSub: connection.studentSub }, changes: { fromStatus: connection.status, status }, now });
  const tx = [
    { Update: { TableName: recordsTable(), Key: { PK: connection.PK, SK: connection.SK }, UpdateExpression: "SET #status = :status, updatedAt = :now, statusHistory = list_append(if_not_exists(statusHistory, :empty), :history)", ConditionExpression: "#status = :previous", ExpressionAttributeNames: { "#status": "status" }, ExpressionAttributeValues: { ":status": status, ":previous": connection.status, ":now": now, ":empty": [], ":history": [history] } } },
    { Update: { TableName: recordsTable(), Key: { PK: `STUDENT#${connection.studentSub}`, SK: `CONNECTION#${id}` }, UpdateExpression: "SET #status = :status, updatedAt = :now", ConditionExpression: "#status = :previous", ExpressionAttributeNames: { "#status": "status" }, ExpressionAttributeValues: { ":status": status, ":previous": connection.status, ":now": now } } },
    { Update: { TableName: recordsTable(), Key: { PK: `PARENT_CONNECTION_UNIQUE#${connection.parentSub}`, SK: `STUDENT#${connection.studentSub}` }, UpdateExpression: "SET #status = :status, connectionId = :id, updatedAt = :now", ConditionExpression: "attribute_not_exists(PK) OR connectionId = :id", ExpressionAttributeNames: { "#status": "status" }, ExpressionAttributeValues: { ":status": status, ":id": id, ":now": now } } },
    { Put: { TableName: recordsTable(), Item: audit, ConditionExpression: "attribute_not_exists(PK)" } },
  ];
  if (status === "approved") tx.push({ Put: { TableName: recordsTable(), Item: { PK: `STUDENT#${connection.studentSub}`, SK: "APPROVED_PARENT", parentSub: connection.parentSub, connectionId: id, status: "approved", approvedAt: now }, ConditionExpression: "attribute_not_exists(PK) OR parentSub = :parent", ExpressionAttributeValues: { ":parent": connection.parentSub } } });
  else if (connection.status === "approved") tx.push({ Delete: { TableName: recordsTable(), Key: { PK: `STUDENT#${connection.studentSub}`, SK: "APPROVED_PARENT" }, ConditionExpression: "parentSub = :parent", ExpressionAttributeValues: { ":parent": connection.parentSub } } });
  await documentClient.send(new TransactWriteCommand({ TransactItems: tx }));
  return successResponse({ ...connection, status, updatedAt: now, statusHistory: [...(connection.statusHistory || []), history] });
}

export async function handleParentRoute({ method, path, claims, account, documentClient, body, query = {} }) {
  if (!path?.startsWith("/api/v1/parent/")) return null;
  try {
    if (path === "/api/v1/parent/connections/request" && method === "POST") return await requestConnection({ documentClient, claims, account, body: body ?? {} });
    if (path === "/api/v1/parent/connections" && method === "GET") {
      requireRole(account, ["Parent", "Student", "Admin"]);
      if (account.role === "Admin") {
        const page = await queryPage(documentClient, { TableName: recordsTable(), IndexName: "AdminParentConnectionsIndex", KeyConditionExpression: "adminParentConnectionPK = :pk", ExpressionAttributeValues: { ":pk": "ADMIN#PARENT_CONNECTIONS" } }, { limit: query.limit, cursor: query.cursor });
        return successResponse(page.items, { meta: { nextCursor: page.nextCursor ?? null } });
      }
      const pk = account.role === "Parent" ? `PARENT#${claims.sub}` : `STUDENT#${claims.sub}`;
      const page = await queryPage(documentClient, { TableName: recordsTable(), KeyConditionExpression: "PK = :pk AND begins_with(SK, :prefix)", ExpressionAttributeValues: { ":pk": pk, ":prefix": "CONNECTION#" } }, { limit: query.limit, cursor: query.cursor });
      return successResponse(page.items.map((item) => ({ ...item, id: item.id || item.connectionId, parentName: item.parentName || "Parent", updatedAt: item.updatedAt || item.createdAt })), { meta: { nextCursor: page.nextCursor ?? null } });
    }
    const adminStatus = path.match(/^\/api\/v1\/parent\/connections\/([^/]+)$/);
    if (adminStatus && method === "PATCH") return await updateAdminConnection({ documentClient, claims, account, id: decodeURIComponent(adminStatus[1]), body });
    const action = path.match(/^\/api\/v1\/parent\/connections\/([^/]+)\/(approve|reject)$/);
    if (action && method === "POST") return await updateConnection({ documentClient, claims, account, id: decodeURIComponent(action[1]), approve: action[2] === "approve" });
    if (path === "/api/v1/parent/children" && method === "GET") {
      requireRole(account, ["Parent"]);
      const page = await queryPage(documentClient, { TableName: recordsTable(), KeyConditionExpression: "PK = :pk AND begins_with(SK, :prefix)", ExpressionAttributeValues: { ":pk": `PARENT#${claims.sub}`, ":prefix": "CONNECTION#" } }, { limit: query.limit, cursor: query.cursor });
      return successResponse(page.items.filter((item) => item.status === "approved").map(({ studentSub, studentId, studentName, approvedAt }) => ({ studentSub, studentId, studentName, approvedAt })), { meta: { nextCursor: page.nextCursor ?? null } });
    }
    const overview = path.match(/^\/api\/v1\/parent\/children\/([^/]+)\/overview$/);
    if (overview && method === "GET") {
      requireRole(account, ["Parent"]); const studentSub = decodeURIComponent(overview[1]);
      if (!await isApprovedParent(documentClient, claims.sub, studentSub)) return fail("FORBIDDEN", "An approved Parent–Student connection is required.", 403);
      const pageLimit = Math.min(Math.max(Number.parseInt(query.limit, 10) || 20, 1), 25);
      const overviewResults = await Promise.allSettled([
        documentClient.send(new GetCommand({ TableName: accountsTable(), Key: { PK: `ACCOUNT#${studentSub}`, SK: "PROFILE" }, ConsistentRead: true })),
        documentClient.send(new QueryCommand({ TableName: recordsTable(), IndexName: "UserRecordsIndex", KeyConditionExpression: "userPK = :pk AND begins_with(userSK, :prefix)", ExpressionAttributeValues: { ":pk": `USER#${studentSub}`, ":prefix": "PROGRESS#" }, Limit: pageLimit, ...(query.progressCursor ? { ExclusiveStartKey: decodeCursor(query.progressCursor) } : {}) })),
        documentClient.send(new QueryCommand({ TableName: recordsTable(), KeyConditionExpression: "PK = :pk AND begins_with(SK, :prefix)", ExpressionAttributeValues: { ":pk": `STUDENT#${studentSub}`, ":prefix": "GOAL#" }, Limit: pageLimit, ...(query.goalsCursor ? { ExclusiveStartKey: decodeCursor(query.goalsCursor) } : {}) })),
        documentClient.send(new QueryCommand({ TableName: recordsTable(), IndexName: "UserRecordsIndex", KeyConditionExpression: "userPK = :pk AND begins_with(userSK, :prefix)", ExpressionAttributeValues: { ":pk": `USER#${studentSub}`, ":prefix": "QUIZATTEMPT#" }, ScanIndexForward: false, Limit: pageLimit, ...(query.attemptsCursor ? { ExclusiveStartKey: decodeCursor(query.attemptsCursor) } : {}) })),
        documentClient.send(new QueryCommand({ TableName: recordsTable(), IndexName: "UserRecordsIndex", KeyConditionExpression: "userPK = :pk AND begins_with(userSK, :prefix)", ExpressionAttributeValues: { ":pk": `USER#${studentSub}`, ":prefix": "CLASSROOM#" }, Limit: 5, ...(query.membershipsCursor ? { ExclusiveStartKey: decodeCursor(query.membershipsCursor) } : {}) })),
        documentClient.send(new QueryCommand({ TableName: recordsTable(), IndexName: "UserRecordsIndex", KeyConditionExpression: "userPK = :pk AND begins_with(userSK, :prefix)", ExpressionAttributeValues: { ":pk": `USER#${studentSub}`, ":prefix": "ACTIVITY#" }, ScanIndexForward: false, Limit: pageLimit, ...(query.activityCursor ? { ExclusiveStartKey: decodeCursor(query.activityCursor) } : {}) })),
      ]);
      if (overviewResults[0].status === "rejected") throw overviewResults[0].reason;
      const [profile, progress, goals, attempts, memberships, activity] = overviewResults.map((result) => result.status === "fulfilled" ? result.value : { Items: [] });
      if (!profile.Item || profile.Item.role !== "Student") return fail("NOT_FOUND", "Student not found.", 404);
      const assignmentGroups = await Promise.allSettled(
        (memberships.Items ?? []).slice(0, 5).map((membership) => documentClient.send(new QueryCommand({
          TableName: recordsTable(), IndexName: "ClassroomRecordsIndex",
          KeyConditionExpression: "classroomPK = :pk AND begins_with(classroomSK, :prefix)",
          ExpressionAttributeValues: { ":pk": `CLASSROOM#${membership.classroomId}`, ":prefix": "ASSIGNMENT#" }, Limit: 5,
        }))),
      );
      const assignedRecords = assignmentGroups.flatMap((result) => result.status === "fulfilled" && Array.isArray(result.value?.Items) ? result.value.Items : []);
      const assignmentResults = await Promise.allSettled([...new Map(assignedRecords.map((record) => [record.id, record])).values()].slice(0, 20).map(async (record) => {
        const assignmentId = record.assignmentId || record.id;
        if (!assignmentId) return null;
        const [assignment, submission] = await Promise.allSettled([
          documentClient.send(new GetCommand({ TableName: recordsTable(), Key: { PK: `ASSIGNMENT#${assignmentId}`, SK: "META" }, ConsistentRead: true })),
          documentClient.send(new GetCommand({ TableName: recordsTable(), Key: { PK: `ASSIGNMENT#${assignmentId}`, SK: `SUBMISSION#${studentSub}` }, ConsistentRead: true })),
        ]);
        if (assignment.status !== "fulfilled" || !assignment.value?.Item) return null;
        const item = assignment.value.Item; const submitted = submission.status === "fulfilled" ? submission.value?.Item : null;
        return { id: item.id, title: item.title, className: item.classroomName || "", dueDate: item.dueAt || "", status: item.status, allowLateSubmissions: item.allowLateSubmissions === true, totalPoints: item.totalPoints ?? 0, submissionStatus: submitted?.status || "not_started", score: submitted?.grade?.earned ?? null, feedback: submitted?.grade?.feedback || "", submittedAt: submitted?.submittedAt || null, manualGrades: Object.fromEntries(Object.entries(submitted?.grade?.questionGrades || {}).map(([id, grade]) => [id, typeof grade === "number" ? { score: grade, feedback: "" } : grade])) };
      }));
      const assignmentRecords = assignmentResults.flatMap((result) => result.status === "fulfilled" && result.value ? [result.value] : []);
      const safeItems = (result) => Array.isArray(result?.Items) ? result.Items.filter((item) => item && typeof item === "object" && !Array.isArray(item)) : [];
      const activityHistory = safeItems(activity).map(({ PK, SK, userPK, userSK, ...item }) => ({ ...item, id: item.activityId || item.id, date: item.createdAt || null }));
      const quizHistory = safeItems(attempts).map(({ answers, results, ...item }) => item);
      return successResponse({ student: { studentId: profile.Item.studentId, displayName: profile.Item.displayName, xp: profile.Item.xp ?? 0 }, progress: safeItems(progress), goals: safeItems(goals), quizAttempts: quizHistory, assignments: assignmentRecords.filter(Boolean), history: activityHistory }, { meta: { nextCursors: { progress: encodeCursor(progress.LastEvaluatedKey) ?? null, goals: encodeCursor(goals.LastEvaluatedKey) ?? null, attempts: encodeCursor(attempts.LastEvaluatedKey) ?? null, memberships: encodeCursor(memberships.LastEvaluatedKey) ?? null, activity: encodeCursor(activity.LastEvaluatedKey) ?? null }, assignmentLimit: 20, classroomLimit: 5 } });
    }
    return null;
  } catch (error) {
    if (error?.statusCode) return fail(error.code ?? "FORBIDDEN", error.message, error.statusCode);
    if (error?.code === "VALIDATION_ERROR") return fail(error.code, error.message, 400);
    if (isConflict(error)) return fail("CONFLICT", "The connection changed or the Student already has an approved Parent.", 409);
    throw error;
  }
}
