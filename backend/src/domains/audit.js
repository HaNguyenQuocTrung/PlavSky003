import { randomUUID } from "node:crypto";
import { PutCommand, QueryCommand } from "@aws-sdk/lib-dynamodb";
import { recordsTable, timestamp } from "./shared.js";
import { requireRole } from "../lib/auth.js";
import { successResponse, errorResponse } from "../lib/response.js";
import { queryAllPages } from "../lib/dynamo.js";

/** Build an immutable actor-partitioned event so callers can commit it atomically with the privileged action. */
export function createAdminAuditEvent({ adminSub, action, target, changes, now = timestamp() }) {
  if (!adminSub || typeof action !== "string") throw new TypeError("adminSub and action are required for an audit event.");
  const eventId = randomUUID(); const item = { PK: `ADMIN#${adminSub}`, SK: `EVENT#${now}#${eventId}`, entityType: "ADMIN_AUDIT_EVENT", id: eventId, adminSub, action, target, changes, createdAt: now };
  return item;
}
/** Immutable, actor-partitioned record for privileged Admin operations. */
export async function recordAdminAudit(documentClient, input) {
  const item = createAdminAuditEvent(input);
  await documentClient.send(new PutCommand({ TableName: recordsTable(), Item: item, ConditionExpression: "attribute_not_exists(PK)" }));
  return item;
}

export async function handleAdminAuditRoute({ method, path, claims, account, documentClient }) {
  if (path !== "/api/v1/admin/audit" || method !== "GET") return null;
  try {
    requireRole(account, ["Admin"]);
    const result = await queryAllPages(documentClient, { TableName: recordsTable(), KeyConditionExpression: "PK = :pk AND begins_with(SK, :prefix)", ExpressionAttributeValues: { ":pk": `ADMIN#${claims.sub}`, ":prefix": "EVENT#" }, ScanIndexForward: false });
    return successResponse(result.items);
  } catch (error) {
    if (error?.statusCode) return errorResponse(error.code ?? "FORBIDDEN", error.message, { statusCode: error.statusCode });
    throw error;
  }
}
