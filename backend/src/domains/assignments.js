import { randomUUID } from "node:crypto";
import { GetCommand, QueryCommand, TransactWriteCommand, UpdateCommand } from "@aws-sdk/lib-dynamodb";
import { requireRole } from "../lib/auth.js";
import { successResponse } from "../lib/response.js";
import { ValidationError, redactAnswerKeys } from "../lib/validation.js";
import { clean, fail, isConflict, recordsTable, ownerGuard, timestamp } from "./shared.js";
import { queryAllPages, queryPage, scanPage } from "../lib/dynamo.js";
import { createNotificationOutboxRecord } from "./notificationRecords.js";

const metaKey = (id) => ({ PK: `ASSIGNMENT#${id}`, SK: "META" });
async function getAssignment(client, id) { return (await client.send(new GetCommand({ TableName: recordsTable(), Key: metaKey(id), ConsistentRead: true }))).Item; }
async function loadQuestion(client, id) {
  const result = await client.send(new GetCommand({ TableName: recordsTable(), Key: { PK: `QUESTION#${id}`, SK: "META" }, ConsistentRead: true }));
  return result.Item;
}
async function loadVersion(client, id, version) {
  return (await client.send(new GetCommand({ TableName: recordsTable(), Key: { PK: `QUESTION#${id}`, SK: `VERSION#${String(version).padStart(6, "0")}` }, ConsistentRead: true }))).Item;
}
async function verifyClassroom(client, classroomId, account, sub) {
  const classroom = (await client.send(new GetCommand({ TableName: recordsTable(), Key: { PK: `CLASSROOM#${classroomId}`, SK: "META" }, ConsistentRead: true }))).Item;
  if (!classroom || classroom.status !== "active") throw Object.assign(new Error("Classroom not found."), { code: "NOT_FOUND", statusCode: 404 });
  if (account.role !== "Admin" && classroom.ownerSub !== sub) throw Object.assign(new Error("Only the classroom owner or an Admin can manage its assignments."), { code: "FORBIDDEN", statusCode: 403 });
  return classroom;
}
function canSnapshotQuestion(question, account, sub) {
  return account.role === "Admin" || question.ownerSub === sub ||
    (question.scope === "system" && question.status === "active");
}
function assignmentSnapshotFromMeta(question, questionId) {
  const title = typeof question.title === "string" && question.title.trim() ? question.title : question.prompt;
  const prompt = typeof question.prompt === "string" && question.prompt.trim() ? question.prompt : question.question;
  const options = question.options ?? question.choices ?? [];
  const answer = question.answer ?? question.correctAnswer;
  const points = question.points ?? 1;
  if (typeof title !== "string" || !title.trim() || typeof prompt !== "string" || !prompt.trim() ||
      typeof question.type !== "string" || !question.type.trim() || !Array.isArray(options) ||
      answer === undefined || answer === null || !Number.isFinite(points) || points <= 0) {
    throw new ValidationError(`Question ${questionId} has no usable current version or valid System Bank snapshot.`);
  }
  const snapshot = Object.fromEntries(["title", "type", "prompt", "options", "answer", "explanation", "points", "tags", "difficulty", "subject", "topic", "level", "grade", "skill", "locale"]
    .filter((key) => question[key] !== undefined).map((key) => [key, question[key]]));
  snapshot.question = prompt;
  snapshot.choices = options;
  snapshot.correctAnswer = answer;
  snapshot.points = points;
  return { version: question.currentVersion ?? 1, snapshot };
}
async function loadAssignmentQuestionSnapshot(client, question, questionId) {
  const version = await loadVersion(client, questionId, question.currentVersion);
  if (version) return { version: version.version, snapshot: version.snapshot };
  if (question.scope === "system" && question.status === "active") return assignmentSnapshotFromMeta(question, questionId);
  throw new ValidationError(`Question ${questionId} has no immutable current version.`);
}
function validateAssignment(body, partial = false) {
  const allowed = ["title", "instructions", "classroomId", "questionIds", "questionPoints", "dueAt", "opensAt", "allowLateSubmissions", "status"];
  const unknown = Object.keys(body).find((key) => !allowed.includes(key)); if (unknown) throw new ValidationError(`Unsupported assignment field: ${unknown}.`);
  if (!partial || body.title !== undefined) if (typeof body.title !== "string" || !body.title.trim() || body.title.length > 180) throw new ValidationError("title must contain 1 to 180 characters.", "title");
  if (!partial || body.classroomId !== undefined) if (typeof body.classroomId !== "string" || !body.classroomId.trim()) throw new ValidationError("classroomId is required.", "classroomId");
  if (!partial || body.questionIds !== undefined) if (!Array.isArray(body.questionIds) || body.questionIds.length < 1 || body.questionIds.length > 100 || body.questionIds.some((id) => typeof id !== "string")) throw new ValidationError("questionIds must contain 1 to 100 question IDs.", "questionIds");
  if (body.instructions !== undefined && (typeof body.instructions !== "string" || body.instructions.length > 5000)) throw new ValidationError("instructions must be a string up to 5,000 characters.", "instructions");
  if (body.dueAt !== undefined && (typeof body.dueAt !== "string" || Number.isNaN(Date.parse(body.dueAt)) || (!partial && Date.parse(body.dueAt) <= Date.now()))) throw new ValidationError("dueAt must be a valid future ISO date/time when creating an assignment.", "dueAt");
  if (body.opensAt !== undefined && (typeof body.opensAt !== "string" || Number.isNaN(Date.parse(body.opensAt)))) throw new ValidationError("opensAt must be a valid ISO date/time.", "opensAt");
  if (body.allowLateSubmissions !== undefined && typeof body.allowLateSubmissions !== "boolean") throw new ValidationError("allowLateSubmissions must be a boolean.", "allowLateSubmissions");
  if (body.questionPoints !== undefined && (!body.questionPoints || typeof body.questionPoints !== "object" || Array.isArray(body.questionPoints) || Object.values(body.questionPoints).some((points) => !Number.isFinite(points) || points <= 0 || points > 1000))) throw new ValidationError("questionPoints must map question IDs to positive point values.", "questionPoints");
  if (body.status !== undefined && !["draft", "published", "closed", "archived"].includes(body.status)) throw new ValidationError("status must be draft, published, closed, or archived.", "status");
}

export async function handleAssignmentsRoute({ method, path, claims, account, documentClient, body, query = {} }) {
  if (!path?.startsWith("/api/v1/assignments")) return null;
  try {
    const id = path.match(/^\/api\/v1\/assignments\/([^/]+)$/)?.[1];
    if (method === "GET" && path === "/api/v1/assignments") {
      if (["Teacher", "Admin"].includes(account.role)) {
        const params = account.role === "Admin"
          ? { TableName: recordsTable(), IndexName: "AdminAssignmentsIndex", KeyConditionExpression: "adminAssignmentPK = :pk", ExpressionAttributeValues: { ":pk": "ADMIN#ASSIGNMENTS" } }
          : { TableName: recordsTable(), IndexName: "UserRecordsIndex", KeyConditionExpression: "userPK = :pk AND begins_with(userSK, :prefix)", ExpressionAttributeValues: { ":pk": `USER#${claims.sub}`, ":prefix": "ASSIGNMENT#" } };
        const page = await queryPage(documentClient, params, { limit: query.limit, cursor: query.cursor });
        return successResponse(page.items, { meta: { nextCursor: page.nextCursor ?? null } });
      }
      if (account.role !== "Student") return fail("FORBIDDEN", "Only Students and teaching staff can list assignments.", 403);
      const memberships = await queryAllPages(documentClient, { TableName: recordsTable(), IndexName: "UserRecordsIndex", KeyConditionExpression: "userPK = :pk AND begins_with(userSK, :prefix)", ExpressionAttributeValues: { ":pk": `USER#${claims.sub}`, ":prefix": "CLASSROOM#" } });
      const classroomIds = memberships.items.map((membership) => membership.classroomId).filter(Boolean);
      if (!classroomIds.length) return successResponse([], { meta: { nextCursor: null } });
      const classroomSet = new Set(classroomIds);
      const page = await scanPage(documentClient, { TableName: recordsTable(), FilterExpression: "entityType = :type", ExpressionAttributeValues: { ":type": "ASSIGNMENT" } }, { limit: query.limit, cursor: query.cursor });
      const visible = [];
      for (const item of page.items) {
        if (!classroomSet.has(item.classroomId)) continue;
        if (item.status === "published") visible.push(redactAnswerKeys(item));
        else if (["archived", "closed"].includes(item.status)) {
          const submission = await documentClient.send(new GetCommand({ TableName: recordsTable(), Key: { PK: `ASSIGNMENT#${item.id}`, SK: `SUBMISSION#${claims.sub}` } }));
          if (submission.Item) visible.push(redactAnswerKeys(item));
        }
      }
      return successResponse(visible, { meta: { nextCursor: page.nextCursor ?? null } });
    }
    if (method === "POST" && path === "/api/v1/assignments") {
      requireRole(account, ["Teacher", "Admin"]); const value = clean(body); validateAssignment(value);
      const classroom = await verifyClassroom(documentClient, value.classroomId, account, claims.sub);
      const questions = [];
      for (const questionId of [...new Set(value.questionIds)]) {
        const question = await loadQuestion(documentClient, questionId);
        if (!question || question.status !== "active") throw new ValidationError(`Question ${questionId} is unavailable.`);
        if (!canSnapshotQuestion(question, account, claims.sub)) throw Object.assign(new Error("Assignments can only snapshot questions owned by this Teacher or active System Bank questions."), { code: "FORBIDDEN", statusCode: 403 });
        const version = await loadAssignmentQuestionSnapshot(documentClient, question, questionId);
        questions.push({ questionId, version: version.version, ...version.snapshot, points: value.questionPoints?.[questionId] ?? version.snapshot.points ?? 1 });
      }
      const assignmentId = randomUUID(); const now = timestamp(); const assignment = {
        PK: `ASSIGNMENT#${assignmentId}`, SK: "META", entityType: "ASSIGNMENT", adminAssignmentPK: "ADMIN#ASSIGNMENTS", adminAssignmentSK: `${now}#${assignmentId}`, id: assignmentId,
        ownerSub: claims.sub, classroomId: classroom.id, classroomName: classroom.name,
        title: value.title.trim(), instructions: value.instructions ?? "", questions,
        totalPoints: questions.reduce((sum, q) => sum + (q.points ?? 1), 0), dueAt: value.dueAt, opensAt: value.opensAt,
        allowLateSubmissions: value.allowLateSubmissions === true,
        status: value.status ?? "published", createdAt: now, updatedAt: now,
        userPK: `USER#${claims.sub}`, userSK: `ASSIGNMENT#${now}#${assignmentId}`,
        classroomPK: `CLASSROOM#${classroom.id}`, classroomSK: `ASSIGNMENT#${now}#${assignmentId}`,
      };
      await documentClient.send(new TransactWriteCommand({ TransactItems: [
        { Put: { TableName: recordsTable(), Item: assignment, ConditionExpression: "attribute_not_exists(PK)" } },
      ] }));
      return successResponse(assignment, { statusCode: 201 });
    }
    if (!id) return null;
    const assignmentId = decodeURIComponent(id); const assignment = await getAssignment(documentClient, assignmentId);
    if (!assignment) return fail("NOT_FOUND", "Assignment not found.", 404);
    if (["Teacher", "Admin"].includes(account.role)) ownerGuard(account, assignment);
    else if (account.role === "Student") {
      const member = await documentClient.send(new GetCommand({ TableName: recordsTable(), Key: { PK: `CLASSROOM#${assignment.classroomId}`, SK: `MEMBER#${claims.sub}` }, ConsistentRead: true }));
      if (!member.Item) return fail("FORBIDDEN", "This assignment is not available to you.", 403);
      if (assignment.status !== "published") {
        const prior = await documentClient.send(new GetCommand({ TableName: recordsTable(), Key: { PK: `ASSIGNMENT#${assignmentId}`, SK: `SUBMISSION#${claims.sub}` } }));
        if (!prior.Item) return fail("FORBIDDEN", "This assignment is not available to you.", 403);
      }
    } else return fail("FORBIDDEN", "You cannot access assignments.", 403);
    if (method === "GET") return successResponse(account.role === "Student" ? redactAnswerKeys(assignment) : assignment);
    requireRole(account, ["Teacher", "Admin"]);
    if (method === "PATCH") {
      const value = clean(body); validateAssignment(value, true);
      let nextClassroom = null;
      if (value.classroomId && value.classroomId !== assignment.classroomId) nextClassroom = await verifyClassroom(documentClient, value.classroomId, account, claims.sub);
      const editable = Object.fromEntries(Object.entries(value).filter(([k]) => ["title", "instructions", "dueAt", "opensAt", "allowLateSubmissions", "status"].includes(k)));
      if (value.status === "archived" && assignment.status !== "archived") editable.archivedFromStatus = assignment.status;
      if (["draft", "published"].includes(value.status) && assignment.status === "archived") editable.archivedFromStatus = null;
      if (value.questionIds) {
        const existingSubmissions = await documentClient.send(new QueryCommand({ TableName: recordsTable(), KeyConditionExpression: "PK = :pk AND begins_with(SK, :prefix)", ExpressionAttributeValues: { ":pk": `ASSIGNMENT#${assignmentId}`, ":prefix": "SUBMISSION#" }, Limit: 1 }));
        if ((existingSubmissions.Items ?? []).length) return fail("CONFLICT", "Question selection is locked after a Student starts this assignment.", 409);
        const snapshots = [];
        for (const questionId of [...new Set(value.questionIds)]) {
          const question = await loadQuestion(documentClient, questionId);
          if (!question || question.status !== "active") throw new ValidationError(`Question ${questionId} is unavailable.`);
          if (!canSnapshotQuestion(question, account, claims.sub)) throw Object.assign(new Error("Assignments can only snapshot questions owned by this Teacher or active System Bank questions."), { code: "FORBIDDEN", statusCode: 403 });
          const version = await loadAssignmentQuestionSnapshot(documentClient, question, questionId);
          snapshots.push({ questionId, version: version.version, ...version.snapshot, points: value.questionPoints?.[questionId] ?? version.snapshot.points ?? 1 });
        }
        editable.questions = snapshots;
        editable.totalPoints = snapshots.reduce((sum, question) => sum + (question.points ?? 1), 0);
      }
      if (nextClassroom) {
        editable.classroomId = nextClassroom.id;
        editable.classroomName = nextClassroom.name;
        editable.classroomPK = `CLASSROOM#${nextClassroom.id}`;
        editable.classroomSK = `ASSIGNMENT#${assignment.createdAt}#${assignmentId}`;
      }
      if (value.status === "published") {
        const classroom = nextClassroom || await verifyClassroom(documentClient, assignment.classroomId, account, claims.sub);
        if (!assignment.questions?.length && !editable.questions?.length) throw new ValidationError("Add at least one question before publishing.");
        if (classroom.status !== "active") throw new ValidationError("Assignments can only be published to an active classroom.");
      }
      if (!Object.keys(editable).length) throw new ValidationError("No editable assignment fields were provided.");
      const names = Object.fromEntries(Object.keys(editable).map((k) => [`#${k}`, k])); const values = Object.fromEntries(Object.entries(editable).map(([k, v]) => [`:${k}`, v]));
      names["#updated"] = "updatedAt"; values[":updated"] = timestamp();
      const updatedAt = values[":updated"];
      const update = { Update: { TableName: recordsTable(), Key: metaKey(assignmentId), UpdateExpression: `SET ${Object.keys(editable).map((k) => `#${k} = :${k}`).concat("#updated = :updated").join(", ")}`, ConditionExpression: "attribute_exists(PK) AND ownerSub = :owner", ExpressionAttributeNames: names, ExpressionAttributeValues: { ...values, ":owner": assignment.ownerSub } } };
      let notificationOutbox = null;
      if (value.status === "published" && assignment.status !== "published") {
        notificationOutbox = createNotificationOutboxRecord({ recipientSource: { type: "classroomMembers", classroomId: assignment.classroomId }, recipientRole: "Student", type: "assignment", title: { en: "New assignment", vi: "Bài tập mới" }, body: { en: `${assignment.title} is ready in ${assignment.classroomName || "your classroom"}.`, vi: `Bài tập ${assignment.title} đã có trong lớp ${assignment.classroomName || "của bạn"}.` }, route: "/assignments", entityId: assignmentId, now: updatedAt });
      }
      await documentClient.send(new TransactWriteCommand({ TransactItems: [update, ...(notificationOutbox ? [{ Put: { TableName: recordsTable(), Item: notificationOutbox, ConditionExpression: "attribute_not_exists(PK)" } }] : [])] }));
      return successResponse({ ...assignment, ...editable, updatedAt });
    }
    if (method === "DELETE") {
      await documentClient.send(new UpdateCommand({ TableName: recordsTable(), Key: metaKey(assignmentId), UpdateExpression: "SET #status = :closed, updatedAt = :now", ConditionExpression: "ownerSub = :owner", ExpressionAttributeNames: { "#status": "status" }, ExpressionAttributeValues: { ":closed": "closed", ":now": timestamp(), ":owner": assignment.ownerSub } }));
      return successResponse({ id: assignmentId, status: "closed" });
    }
    return null;
  } catch (error) {
    if (error?.statusCode) return fail(error.code ?? "FORBIDDEN", error.message, error.statusCode);
    if (isConflict(error)) return fail("CONFLICT", "The assignment changed while this request was processed.", 409);
    throw error;
  }
}
