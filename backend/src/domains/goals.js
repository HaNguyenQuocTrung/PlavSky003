import { randomUUID } from "node:crypto";
import { DeleteCommand, GetCommand, PutCommand, QueryCommand, UpdateCommand } from "@aws-sdk/lib-dynamodb";
import { requireRole } from "../lib/auth.js";
import { successResponse } from "../lib/response.js";
import { ValidationError } from "../lib/validation.js";
import { fail, isConflict, recordsTable, timestamp, validateGoal } from "./shared.js";
import { queryAllPages } from "../lib/dynamo.js";

async function accessibleStudents(client, claims, account) {
  if (account.role === "Student") return [claims.sub];
  if (account.role !== "Parent") return [];
  const links = await client.send(new QueryCommand({ TableName: recordsTable(), KeyConditionExpression: "PK = :pk AND begins_with(SK, :prefix)", ExpressionAttributeValues: { ":pk": `PARENT#${claims.sub}`, ":prefix": "CONNECTION#" } }));
  return (links.Items ?? []).filter((item) => item.status === "approved").map((item) => item.studentSub);
}
async function findGoal(client, claims, account, goalId) {
  for (const studentSub of await accessibleStudents(client, claims, account)) {
    const result = await client.send(new GetCommand({ TableName: recordsTable(), Key: { PK: `STUDENT#${studentSub}`, SK: `GOAL#${goalId}` }, ConsistentRead: true }));
    if (result.Item) return result.Item;
  }
  return null;
}
export async function handleGoalsRoute({ method, path, claims, account, documentClient, body }) {
  if (!path?.startsWith("/api/v1/goals")) return null;
  try {
    requireRole(account, ["Student", "Parent"]);
    if (method === "GET" && path === "/api/v1/goals") {
      const goals = [];
      for (const studentSub of await accessibleStudents(documentClient, claims, account)) {
        const result = await queryAllPages(documentClient, { TableName: recordsTable(), KeyConditionExpression: "PK = :pk AND begins_with(SK, :prefix)", ExpressionAttributeValues: { ":pk": `STUDENT#${studentSub}`, ":prefix": "GOAL#" } });
        goals.push(...result.items);
      }
      return successResponse(goals);
    }
    if (method === "POST" && path === "/api/v1/goals") {
      const value = body ?? {}; const studentSub = account.role === "Student" ? claims.sub : value.studentSub;
      if (typeof studentSub !== "string" || !(await accessibleStudents(documentClient, claims, account)).includes(studentSub)) return fail("FORBIDDEN", "You can only create goals for yourself or an approved linked Student.", 403);
      const allowed = ["title", "description", "deadline", "targetValue", "currentValue", "unit", "studentSub", "type", "targetPathId", "targetCount"];
      const unknown = Object.keys(value).find((k) => !allowed.includes(k)); if (unknown) throw new ValidationError(`Unsupported goal field: ${unknown}.`);
      validateGoal(value);
      const id = randomUUID(); const now = timestamp(); const item = { PK: `STUDENT#${studentSub}`, SK: `GOAL#${id}`, entityType: "LEARNING_GOAL", id, studentSub, ownerSub: studentSub, createdBy: claims.sub, title: value.title.trim(), description: typeof value.description === "string" ? value.description.slice(0, 1000) : "", ...(value.deadline ? { deadline: value.deadline } : {}), targetValue: value.targetValue, currentValue: value.currentValue ?? 0, unit: value.unit ?? "", type: value.type ?? "lessons", ...(value.targetPathId ? { targetPathId: value.targetPathId } : {}), ...(value.targetCount !== undefined ? { targetCount: value.targetCount } : {}), status: "active", createdAt: now, updatedAt: now };
      await documentClient.send(new PutCommand({ TableName: recordsTable(), Item: item, ConditionExpression: "attribute_not_exists(PK)" }));
      return successResponse(item, { statusCode: 201 });
    }
    const id = path.match(/^\/api\/v1\/goals\/([^/]+)$/)?.[1]; if (!id) return null;
    const goal = await findGoal(documentClient, claims, account, decodeURIComponent(id));
    if (!goal) return fail("NOT_FOUND", "Goal not found or inaccessible.", 404);
    if (method === "PATCH") {
      const value = body ?? {}; const allowed = ["title", "description", "deadline", "targetValue", "currentValue", "unit", "status", "type", "targetPathId", "targetCount"];
      const unknown = Object.keys(value).find((k) => !allowed.includes(k)); if (unknown) throw new ValidationError(`Unsupported goal field: ${unknown}.`);
      validateGoal(value, { partial: true });
      if (value.status !== undefined && !["active", "completed", "archived"].includes(value.status)) throw new ValidationError("status must be active, completed, or archived.", "status");
      if (!Object.keys(value).length) throw new ValidationError("At least one goal field is required.");
      const names = Object.fromEntries(Object.keys(value).map((k) => [`#${k}`, k])); const values = Object.fromEntries(Object.entries(value).map(([k, v]) => [`:${k}`, k === "title" ? v.trim() : v]));
      names["#updated"] = "updatedAt"; values[":updated"] = timestamp();
      const result = await documentClient.send(new UpdateCommand({ TableName: recordsTable(), Key: { PK: goal.PK, SK: goal.SK }, UpdateExpression: `SET ${Object.keys(value).map((k) => `#${k} = :${k}`).concat("#updated = :updated").join(", ")}`, ConditionExpression: "attribute_exists(PK)", ExpressionAttributeNames: names, ExpressionAttributeValues: values, ReturnValues: "ALL_NEW" }));
      return successResponse(result.Attributes);
    }
    if (method === "DELETE") {
      await documentClient.send(new DeleteCommand({ TableName: recordsTable(), Key: { PK: goal.PK, SK: goal.SK }, ConditionExpression: "attribute_exists(PK)" }));
      return successResponse({ id: goal.id, deleted: true });
    }
    return null;
  } catch (error) {
    if (error?.statusCode) return fail(error.code ?? "FORBIDDEN", error.message, error.statusCode);
    if (error?.code === "VALIDATION_ERROR") return fail(error.code, error.message, 400);
    if (isConflict(error)) return fail("CONFLICT", "The goal changed while this request was processed.", 409);
    throw error;
  }
}
