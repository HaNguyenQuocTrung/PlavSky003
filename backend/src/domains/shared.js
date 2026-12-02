import { GetCommand, QueryCommand, PutCommand } from "@aws-sdk/lib-dynamodb";
import { randomUUID } from "node:crypto";
import { requireRole } from "../lib/auth.js";
import { successResponse, errorResponse } from "../lib/response.js";
import { sanitizePayload, validatePaginationLimit, validateGoalDeadline, ValidationError } from "../lib/validation.js";

export const recordsTable = () => process.env.RECORDS_TABLE ?? "PlavSkyRecords";
export const accountsTable = () => process.env.ACCOUNTS_TABLE ?? "PlavSkyAccounts";
export const ok = successResponse;
export const fail = (code, message, statusCode = 400) => errorResponse(code, message, { statusCode });
export const isConflict = (error) => ["ConditionalCheckFailedException", "TransactionCanceledException"].includes(error?.name);
export const id = () => randomUUID();
export const timestamp = () => new Date().toISOString();
export const clean = (value) => sanitizePayload(value ?? {}, { maxDepth: 10, maxStringLength: 10000, maxArrayLength: 500, maxObjectKeys: 150 });
export function requireBody(body, allowed) {
  const value = clean(body);
  const unknown = Object.keys(value).find((key) => !allowed.includes(key));
  if (unknown) throw new ValidationError(`Unsupported field: ${unknown}.`);
  return value;
}
export async function getRecord(client, PK, SK, tableName = recordsTable()) {
  return (await client.send(new GetCommand({ TableName: tableName, Key: { PK, SK }, ConsistentRead: true }))).Item;
}
export async function queryPartition(client, PK, prefix = "", options = {}) {
  const limit = validatePaginationLimit(options.limit);
  const result = await client.send(new QueryCommand({ TableName: options.tableName ?? recordsTable(),
    KeyConditionExpression: prefix ? "PK = :pk AND begins_with(SK, :prefix)" : "PK = :pk",
    ExpressionAttributeValues: prefix ? { ":pk": PK, ":prefix": prefix } : { ":pk": PK },
    Limit: limit, ...(options.descending ? { ScanIndexForward: false } : {}) }));
  return result.Items ?? [];
}
export function ownerGuard(account, resource, ownerField = "ownerSub") {
  requireRole(account, ["Teacher", "Admin"]);
  if (account.role !== "Admin" && resource?.[ownerField] !== account.cognitoSub) {
    const error = new Error("You do not own or have access to this resource."); error.code = "FORBIDDEN"; error.statusCode = 403; throw error;
  }
}
export function studentGoalGuard(account, studentSub, approvedParentSubs = []) {
  if (account.role === "Admin") return;
  if (account.role === "Student" && account.cognitoSub === studentSub) return;
  if (account.role === "Parent" && approvedParentSubs.includes(account.cognitoSub)) return;
  const error = new Error("You are not authorized to access this Student's goals."); error.code = "FORBIDDEN"; error.statusCode = 403; throw error;
}
export function validateGoal(body, { partial = false, now = new Date() } = {}) {
  if (!partial || body.title !== undefined) if (typeof body.title !== "string" || !body.title.trim() || body.title.trim().length > 120) throw new ValidationError("title must contain 1 to 120 characters.", "title");
  if (body.deadline !== undefined && body.deadline !== "") validateGoalDeadline(body.deadline, { now });
  if (!partial || body.targetValue !== undefined) if (!Number.isFinite(body.targetValue) || body.targetValue <= 0 || body.targetValue > 1000000) throw new ValidationError("targetValue must be a positive number no greater than 1,000,000.", "targetValue");
  if (body.currentValue !== undefined && (!Number.isFinite(body.currentValue) || body.currentValue < 0 || body.currentValue > 1000000)) throw new ValidationError("currentValue must be between 0 and 1,000,000.", "currentValue");
  if (body.unit !== undefined && (typeof body.unit !== "string" || body.unit.length > 40)) throw new ValidationError("unit must be at most 40 characters.", "unit");
  if (body.description !== undefined && (typeof body.description !== "string" || body.description.length > 1000)) throw new ValidationError("description must be a string up to 1,000 characters.", "description");
  if (body.type !== undefined && !["path", "lessons", "quiz"].includes(body.type)) throw new ValidationError("type must be path, lessons, or quiz.", "type");
  if (body.targetPathId !== undefined && (typeof body.targetPathId !== "string" || !body.targetPathId.trim())) throw new ValidationError("targetPathId must be a non-empty string.", "targetPathId");
  if (body.targetCount !== undefined && (!Number.isInteger(body.targetCount) || body.targetCount < 1 || body.targetCount > 1000000)) throw new ValidationError("targetCount must be a positive integer.", "targetCount");
  if (body.type === "path" && body.targetPathId === undefined && !partial) throw new ValidationError("targetPathId is required for a path goal.", "targetPathId");
  if (["lessons", "quiz"].includes(body.type) && body.targetCount === undefined && !partial) throw new ValidationError("targetCount is required for this goal type.", "targetCount");
}
export async function putImmutable(client, item, tableName = recordsTable()) {
  return client.send(new PutCommand({ TableName: tableName, Item: item, ConditionExpression: "attribute_not_exists(PK)" }));
}
