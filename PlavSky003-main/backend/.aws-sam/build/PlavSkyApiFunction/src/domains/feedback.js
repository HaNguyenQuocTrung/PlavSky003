import { randomUUID } from "node:crypto";
import { GetCommand, PutCommand, TransactWriteCommand } from "@aws-sdk/lib-dynamodb";
import { requireRole } from "../lib/auth.js";
import { successResponse } from "../lib/response.js";
import { ValidationError } from "../lib/validation.js";
import { accountsTable, fail, recordsTable, timestamp } from "./shared.js";
import { createAdminAuditEvent } from "./audit.js";
import { queryAllPages } from "../lib/dynamo.js";

export async function handleFeedbackRoute({ method, path, claims, account, documentClient, body }) {
  if (path !== "/api/v1/feedback" && !path?.startsWith("/api/v1/feedback/")) return null;
  try {
    if (method === "POST") {
      const value = body ?? {};
      const message = value.message ?? [value.subject, value.description].filter(Boolean).join("\n\n");
      if (typeof message !== "string" || !message.trim() || message.length > 5000) throw new ValidationError("message must contain 1 to 5,000 characters.", "message");
      if (value.category !== undefined && (typeof value.category !== "string" || value.category.length > 80)) throw new ValidationError("category must be at most 80 characters.", "category");
      if (Object.keys(value).some((key) => !["message", "category", "page", "subject", "description", "route"].includes(key))) throw new ValidationError("Unsupported feedback field.");
      const id = randomUUID(); const now = timestamp(); const item = { PK: "FEEDBACK", SK: `ITEM#${now}#${id}`, entityType: "FEEDBACK", id, userSub: claims?.sub ?? null, role: account?.role ?? "Unauthenticated", message: message.trim(), subject: typeof value.subject === "string" ? value.subject.trim().slice(0, 180) : "Feedback", description: typeof value.description === "string" ? value.description.trim().slice(0, 5000) : message.trim(), category: value.category ?? "Other", page: typeof (value.page ?? value.route) === "string" ? (value.page ?? value.route).slice(0, 200) : "/", status: "New", statusHistory: [{ status: "New", changedAt: now, changedBy: "System" }], internalNotes: [], createdAt: now };
      await documentClient.send(new PutCommand({ TableName: recordsTable(), Item: item, ConditionExpression: "attribute_not_exists(PK)" }));
      return successResponse({ id, status: item.status, createdAt: now }, { statusCode: 201 });
    }
    if (method === "GET") {
      requireRole(account, ["Admin"]);
      const result = await queryAllPages(documentClient, { TableName: recordsTable(), KeyConditionExpression: "PK = :pk AND begins_with(SK, :prefix)", ExpressionAttributeValues: { ":pk": "FEEDBACK", ":prefix": "ITEM#" }, ScanIndexForward: false });
      const items = await Promise.all(result.items.map(async ({ PK, SK, userSub, role, message, subject, description, category, page, status, statusHistory, internalNotes, createdAt }) => {
        const profile = userSub ? (await documentClient.send(new GetCommand({ TableName: accountsTable(), Key: { PK: `ACCOUNT#${userSub}`, SK: "PROFILE" }, ConsistentRead: true }))).Item : null;
        return { id: SK.split("#").at(-1), userSub, subject: subject || "Feedback", description: description || message || "", category: category || "Other", route: page || "/", submitter: { email: profile?.email || "", role: role || "Unauthenticated", name: profile?.displayName || "" }, status: status || "New", statusHistory: statusHistory || [], internalNotes: internalNotes || [], submittedAt: createdAt };
      }));
      return successResponse(items);
    }
    const match = path.match(/^\/api\/v1\/feedback\/([^/]+)$/);
    if (method === "PATCH" && match) {
      requireRole(account, ["Admin"]);
      const id = decodeURIComponent(match[1]); const value = body ?? {};
      if (Object.keys(value).some((key) => !["status", "note"].includes(key))) throw new ValidationError("Unsupported feedback review field.");
      const statuses = ["New", "In Review", "Resolved", "Closed"];
      if (value.status !== undefined && !statuses.includes(value.status)) throw new ValidationError("Choose a valid feedback status.", "status");
      if (value.note !== undefined && (typeof value.note !== "string" || value.note.trim().length > 2000)) throw new ValidationError("Internal notes must be at most 2,000 characters.", "note");
      if (value.status === undefined && !value.note?.trim()) throw new ValidationError("Choose a status or enter an internal note.");
      const query = await queryAllPages(documentClient, { TableName: recordsTable(), KeyConditionExpression: "PK = :pk AND begins_with(SK, :prefix)", ExpressionAttributeValues: { ":pk": "FEEDBACK", ":prefix": "ITEM#" } });
      const item = query.items.find((entry) => entry.SK.endsWith(`#${id}`));
      if (!item) return fail("NOT_FOUND", "Feedback submission not found.", 404);
      const now = timestamp(); const status = value.status ?? item.status ?? "New";
      const statusHistory = value.status && value.status !== item.status ? [...(item.statusHistory || []), { status, changedAt: now, changedBy: claims.sub }] : (item.statusHistory || []);
      const internalNotes = value.note?.trim() ? [...(item.internalNotes || []), { note: value.note.trim(), createdAt: now, createdBy: claims.sub }] : (item.internalNotes || []);
      const audit = createAdminAuditEvent({ adminSub: claims.sub, action: "feedback.updated", target: { feedbackId: id }, changes: { ...(value.status ? { status } : {}), noteAdded: Boolean(value.note?.trim()) }, now });
      await documentClient.send(new TransactWriteCommand({ TransactItems: [
        { Update: { TableName: recordsTable(), Key: { PK: item.PK, SK: item.SK }, UpdateExpression: "SET #status = :status, statusHistory = :history, internalNotes = :notes, updatedAt = :now", ConditionExpression: "attribute_exists(PK)", ExpressionAttributeNames: { "#status": "status" }, ExpressionAttributeValues: { ":status": status, ":history": statusHistory, ":notes": internalNotes, ":now": now } } },
        { Put: { TableName: recordsTable(), Item: audit, ConditionExpression: "attribute_not_exists(PK)" } },
      ] }));
      return successResponse({ id, status, statusHistory, internalNotes });
    }
    return null;
  } catch (error) {
    if (error?.statusCode) return fail(error.code ?? "FORBIDDEN", error.message, error.statusCode);
    if (error?.code === "VALIDATION_ERROR") return fail(error.code, error.message, 400);
    throw error;
  }
}
