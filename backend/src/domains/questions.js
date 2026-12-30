import { randomUUID } from "node:crypto";
import { GetCommand, PutCommand, QueryCommand, TransactWriteCommand, UpdateCommand } from "@aws-sdk/lib-dynamodb";
import { requireRole } from "../lib/auth.js";
import { successResponse } from "../lib/response.js";
import { ValidationError } from "../lib/validation.js";
import { clean, fail, isConflict, recordsTable, ownerGuard, timestamp } from "./shared.js";
import { queryPage, scanPage } from "../lib/dynamo.js";
import { questionContentHash } from "./questionSchema.js";

const key = (id) => ({ PK: `QUESTION#${id}`, SK: "META" });
function validateQuestion(input, { partial = false } = {}) {
  const allowed = ["title", "type", "prompt", "options", "answer", "explanation", "points", "tags", "difficulty", "subject", "topic", "level", "grade", "skill", "locale"];
  const unknown = Object.keys(input).find((field) => !allowed.includes(field));
  if (unknown) throw new ValidationError(`Unsupported question field: ${unknown}.`);
  if (!partial || input.title !== undefined) if (typeof input.title !== "string" || !input.title.trim() || input.title.length > 180) throw new ValidationError("title must contain 1 to 180 characters.", "title");
  if (!partial || input.prompt !== undefined) if (typeof input.prompt !== "string" || !input.prompt.trim() || input.prompt.length > 10000) throw new ValidationError("prompt is required and must be at most 10,000 characters.", "prompt");
  if (!partial || input.type !== undefined) if (!["multiple-choice", "true-false", "short-answer", "essay"].includes(input.type)) throw new ValidationError("type is not supported.", "type");
  if ((!partial || input.type !== undefined) && input.type === "multiple-choice" && (!Array.isArray(input.options) || input.options.length < 2)) throw new ValidationError("Multiple-choice questions require at least two options.", "options");
  if (input.options !== undefined && (!Array.isArray(input.options) || input.options.length > 20 || input.options.some((v) => typeof v !== "string" || !v.trim()))) throw new ValidationError("options must be an array of up to 20 non-empty strings.", "options");
  if (input.type === "multiple-choice" && input.options !== undefined && input.options.length < 2) throw new ValidationError("Multiple-choice questions require at least two options.", "options");
  if ((!partial || input.answer !== undefined) && ["multiple-choice", "true-false", "short-answer"].includes(input.type) && (input.answer === undefined || input.answer === null || input.answer === "")) throw new ValidationError("An answer is required for objective questions.", "answer");
  if (input.type === "multiple-choice" && input.answer !== undefined && !(Number.isInteger(input.answer) && input.answer >= 0 && input.answer < (input.options?.length ?? 20)) && !(typeof input.answer === "string" && (input.options ?? []).includes(input.answer))) throw new ValidationError("Multiple-choice answer must identify one of the available options.", "answer");
  if (input.type === "true-false" && input.answer !== undefined && typeof input.answer !== "boolean" && !["true", "false"].includes(input.answer)) throw new ValidationError("True/false answer must be a boolean.", "answer");
  if (input.points !== undefined && (!Number.isFinite(input.points) || input.points <= 0 || input.points > 1000)) throw new ValidationError("points must be between 0 and 1000.", "points");
  if (input.tags !== undefined && (!Array.isArray(input.tags) || input.tags.length > 20 || input.tags.some((tag) => typeof tag !== "string" || tag.length > 40))) throw new ValidationError("tags must be an array of up to 20 short strings.", "tags");
  for (const field of ["subject", "topic", "level"]) if (input[field] !== undefined && (typeof input[field] !== "string" || input[field].length > 120)) throw new ValidationError(`${field} must be a string up to 120 characters.`, field);
  for (const field of ["grade", "skill"]) if (input[field] !== undefined && (typeof input[field] !== "string" || input[field].length > 120)) throw new ValidationError(`${field} must be a string up to 120 characters.`, field);
  if (input.locale !== undefined && !["EN", "VI"].includes(input.locale)) throw new ValidationError("locale must be EN or VI.", "locale");
  return input;
}
const snapshot = (question) => Object.fromEntries(["title", "type", "prompt", "options", "answer", "explanation", "points", "tags", "difficulty", "subject", "topic", "level", "grade", "skill", "locale"].filter((k) => question[k] !== undefined).map((k) => [k, question[k]]));

export async function handleQuestionsRoute({ method, path, claims, account, documentClient, body, query = {} }) {
  if (!path?.startsWith("/api/v1/questions")) return null;
  try {
    const systemRead = method === "GET" && path === "/api/v1/questions" && query.scope === "system";
    requireRole(account, systemRead ? ["Student", "Teacher", "Admin"] : ["Teacher", "Admin"]);
    const id = path.match(/^\/api\/v1\/questions\/([^/]+)/)?.[1];
    if (method === "GET" && path === "/api/v1/questions") {
      const systemScope = query.scope === "system";
      const params = account.role === "Admin"
        ? { TableName: recordsTable(), FilterExpression: "entityType = :type", ExpressionAttributeValues: { ":type": "QUESTION" } }
        : { TableName: recordsTable(), IndexName: "UserRecordsIndex", KeyConditionExpression: "userPK = :pk AND begins_with(userSK, :prefix)", ExpressionAttributeValues: { ":pk": systemScope ? "SYSTEM#QUESTIONBANK" : `USER#${claims.sub}`, ":prefix": "QUESTION#" } };
      const page = account.role === "Admin"
        ? await scanPage(documentClient, params, { limit: query.limit, cursor: query.cursor })
        : await queryPage(documentClient, params, { limit: query.limit, cursor: query.cursor });
      const items = page.items.filter((item) => (!systemRead || (item.scope === "system" && item.status === "active")) && (!query.locale || item.locale === String(query.locale).toUpperCase()) && (query.includeArchived === "true" || item.status !== "archived") && (!query.grade || item.grade === query.grade) && (!query.subject || item.subject === query.subject) && (!query.search || `${item.title} ${item.prompt} ${item.subject} ${item.topic} ${item.skill} ${(item.tags || []).join(" ")}`.toLowerCase().includes(String(query.search).toLowerCase())));
      return successResponse(items, { meta: { nextCursor: page.nextCursor ?? null } });
    }
    if (method === "POST" && path === "/api/v1/questions") {
      const { scope = "teacher", submitToSystem = false, ...questionInput } = clean(body);
      if (!["teacher", "system"].includes(scope)) throw new ValidationError("scope must be teacher or system.", "scope");
      const value = validateQuestion(questionInput); const questionId = randomUUID(); const now = timestamp();
      const toSystem = scope === "system" || submitToSystem; const published = account.role === "Admin" && toSystem;
      const meta = { ...key(questionId), entityType: "QUESTION", id: questionId, ownerSub: claims.sub, authorSub: claims.sub, scope: toSystem ? "system" : "teacher", userPK: published ? "SYSTEM#QUESTIONBANK" : `USER#${claims.sub}`, userSK: `QUESTION#${now}#${questionId}`, status: toSystem && !published ? "pending_review" : "active", currentVersion: 1, createdAt: now, updatedAt: now, ...snapshot(value), contentHash: questionContentHash(value) };
      const version = { PK: `QUESTION#${questionId}`, SK: "VERSION#000001", entityType: "QUESTION_VERSION", questionId, version: 1, createdAt: now, createdBy: claims.sub, snapshot: snapshot(value) };
      await documentClient.send(new TransactWriteCommand({ TransactItems: [
        { Put: { TableName: recordsTable(), Item: meta, ConditionExpression: "attribute_not_exists(PK)" } },
        { Put: { TableName: recordsTable(), Item: version, ConditionExpression: "attribute_not_exists(PK)" } },
      ] }));
      return successResponse(meta, { statusCode: 201 });
    }
    if (!id) return null;
    const questionId = decodeURIComponent(id);
    const current = (await documentClient.send(new GetCommand({ TableName: recordsTable(), Key: key(questionId), ConsistentRead: true }))).Item;
    if (!current || (current.status === "archived" && !(method === "PATCH" && clean(body).status === "active"))) return fail("NOT_FOUND", "Question not found.", 404);
    const decision = path.match(/^\/api\/v1\/questions\/([^/]+)\/(approve|reject)$/)?.[2];
    if (decision && method === "POST") {
      requireRole(account, ["Admin"]);
      if (current.status !== "pending_review") return fail("CONFLICT", "Only questions awaiting review can be decided.", 409);
      const status = decision === "approve" ? "active" : "rejected"; const now = timestamp();
      await documentClient.send(new UpdateCommand({ TableName: recordsTable(), Key: key(questionId), UpdateExpression: "SET #status = :status, userPK = :system, updatedAt = :now", ConditionExpression: "#status = :pending", ExpressionAttributeNames: { "#status": "status" }, ExpressionAttributeValues: { ":status": status, ":system": "SYSTEM#QUESTIONBANK", ":now": now, ":pending": "pending_review" } }));
      return successResponse({ ...current, status, scope: "system", userPK: "SYSTEM#QUESTIONBANK", updatedAt: now });
    }
    ownerGuard(account, current);
    if (method === "GET") {
      const versions = await queryPage(documentClient, { TableName: recordsTable(), KeyConditionExpression: "PK = :pk AND begins_with(SK, :prefix)", ExpressionAttributeValues: { ":pk": `QUESTION#${questionId}`, ":prefix": "VERSION#" } }, { limit: query.limit, cursor: query.cursor });
      return successResponse({ ...current, versions: versions.items }, { meta: { nextCursor: versions.nextCursor ?? null } });
    }
    if (method === "PATCH") {
      const changes = clean(body);
      const requestedStatus = changes.status;
      if (requestedStatus !== undefined && !["active", "archived"].includes(requestedStatus)) throw new ValidationError("status must be active or archived.", "status");
      delete changes.status;
      validateQuestion(changes, { partial: true });
      if (!Object.keys(changes).length && requestedStatus === undefined) throw new ValidationError("At least one question field is required.");
      const nextVersion = current.currentVersion + 1; const now = timestamp(); const merged = { ...snapshot(current), ...changes };
      if (Object.keys(changes).length) validateQuestion(merged);
      const names = Object.fromEntries(Object.keys(changes).map((field) => [`#${field}`, field]));
      const values = Object.fromEntries(Object.entries(changes).map(([field, value]) => [`:${field}`, value]));
      Object.assign(names, { "#version": "currentVersion", "#updated": "updatedAt" }); Object.assign(values, { ":version": nextVersion, ":updated": now, ":old": current.currentVersion });
      const setFields = [...Object.keys(changes).map((field) => `#${field} = :${field}`), ...(requestedStatus ? ["#status = :status"] : []), "#updated = :updated"];
      if (Object.keys(changes).length) { setFields.push("#version = :version", "contentHash = :contentHash"); values[":contentHash"] = questionContentHash(merged); }
      if (requestedStatus) { names["#status"] = "status"; values[":status"] = requestedStatus; }
      const transactItems = [{ Update: { TableName: recordsTable(), Key: key(questionId), UpdateExpression: `SET ${setFields.join(", ")}`, ConditionExpression: "currentVersion = :old", ExpressionAttributeNames: { ...names, "#updated": "updatedAt" }, ExpressionAttributeValues: { ...values, ":updated": now, ":old": current.currentVersion } } }];
      if (Object.keys(changes).length) transactItems.push({ Put: { TableName: recordsTable(), Item: { PK: `QUESTION#${questionId}`, SK: `VERSION#${String(nextVersion).padStart(6, "0")}`, entityType: "QUESTION_VERSION", questionId, version: nextVersion, createdAt: now, createdBy: claims.sub, snapshot: merged }, ConditionExpression: "attribute_not_exists(PK)" } });
      await documentClient.send(new TransactWriteCommand({ TransactItems: transactItems }));
      return successResponse({ ...current, ...merged, ...(requestedStatus ? { status: requestedStatus } : {}), currentVersion: Object.keys(changes).length ? nextVersion : current.currentVersion, updatedAt: now });
    }
    if (method === "DELETE") {
      await documentClient.send(new UpdateCommand({ TableName: recordsTable(), Key: key(questionId), UpdateExpression: "SET #status = :archived, updatedAt = :now", ConditionExpression: "#status = :active", ExpressionAttributeNames: { "#status": "status" }, ExpressionAttributeValues: { ":archived": "archived", ":active": "active", ":now": timestamp() } }));
      return successResponse({ id: questionId, status: "archived" });
    }
    return null;
  } catch (error) {
    if (error?.statusCode) return fail(error.code ?? "FORBIDDEN", error.message, error.statusCode);
    if (isConflict(error)) return fail("CONFLICT", "The question changed while this request was processed.", 409);
    throw error;
  }
}
