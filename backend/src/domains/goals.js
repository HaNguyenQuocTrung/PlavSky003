import { randomUUID } from "node:crypto";
import { GetCommand, TransactWriteCommand } from "@aws-sdk/lib-dynamodb";
import { requireRole } from "../lib/auth.js";
import { successResponse } from "../lib/response.js";
import { ValidationError } from "../lib/validation.js";
import { fail, isConflict, recordsTable, timestamp, validateGoal } from "./shared.js";
import { queryAllPages } from "../lib/dynamo.js";
import { createNotificationRecord } from "./notificationRecords.js";

async function goalNotifications(client, goal, actor, event) {
  let recipients = [];
  if (actor.role === "Parent") recipients = [{ sub: goal.studentSub, role: "Student" }];
  else {
    const links = await queryAllPages(client, { TableName: recordsTable(), KeyConditionExpression: "PK = :pk AND begins_with(SK, :prefix)", ExpressionAttributeValues: { ":pk": `STUDENT#${goal.studentSub}`, ":prefix": "CONNECTION#" } });
    recipients = links.items.filter((item) => item.status === "approved").map((item) => ({ sub: item.parentSub, role: "Parent" }));
  }
  return [...new Map(recipients.filter((item) => item.sub !== actor.cognitoSub).map((item) => [item.sub, item])).values()].slice(0, 99).map((recipient) => createNotificationRecord({ recipientSub: recipient.sub, recipientRole: recipient.role, type: "goal", title: { en: event === "created" ? "Learning goal created" : event === "updated" ? "Learning goal updated" : "Learning goal removed", vi: event === "created" ? "Đã tạo mục tiêu học tập" : event === "updated" ? "Đã cập nhật mục tiêu học tập" : "Đã xóa mục tiêu học tập" }, body: { en: `${goal.title} was ${event}.`, vi: `Mục tiêu ${goal.title} đã được ${event === "created" ? "tạo" : event === "updated" ? "cập nhật" : "xóa"}.` }, route: actor.role === "Parent" ? "/parent/goals" : "/goals", entityId: goal.id }));
}

async function accessibleStudents(client, claims, account) {
  if (account.role === "Student") return [claims.sub];
  if (account.role !== "Parent") return [];
  const links = await queryAllPages(client, { TableName: recordsTable(), KeyConditionExpression: "PK = :pk AND begins_with(SK, :prefix)", ExpressionAttributeValues: { ":pk": `PARENT#${claims.sub}`, ":prefix": "CONNECTION#" } });
  return links.items.filter((item) => item.status === "approved").map((item) => item.studentSub);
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
      const notifications = await goalNotifications(documentClient, item, account, "created");
      await documentClient.send(new TransactWriteCommand({ TransactItems: [{ Put: { TableName: recordsTable(), Item: item, ConditionExpression: "attribute_not_exists(PK)" } }, ...notifications.map((notification) => ({ Put: { TableName: recordsTable(), Item: notification, ConditionExpression: "attribute_not_exists(PK)" } }))] }));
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
      const notifications = await goalNotifications(documentClient, goal, account, "updated");
      await documentClient.send(new TransactWriteCommand({ TransactItems: [{ Update: { TableName: recordsTable(), Key: { PK: goal.PK, SK: goal.SK }, UpdateExpression: `SET ${Object.keys(value).map((k) => `#${k} = :${k}`).concat("#updated = :updated").join(", ")}`, ConditionExpression: "attribute_exists(PK)", ExpressionAttributeNames: names, ExpressionAttributeValues: values } }, ...notifications.map((notification) => ({ Put: { TableName: recordsTable(), Item: notification, ConditionExpression: "attribute_not_exists(PK)" } }))] }));
      return successResponse({ ...goal, ...value, ...(value.title ? { title: value.title.trim() } : {}), updatedAt: values[":updated"] });
    }
    if (method === "DELETE") {
      const notifications = await goalNotifications(documentClient, goal, account, "deleted");
      await documentClient.send(new TransactWriteCommand({ TransactItems: [{ Delete: { TableName: recordsTable(), Key: { PK: goal.PK, SK: goal.SK }, ConditionExpression: "attribute_exists(PK)" } }, ...notifications.map((notification) => ({ Put: { TableName: recordsTable(), Item: notification, ConditionExpression: "attribute_not_exists(PK)" } }))] }));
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
