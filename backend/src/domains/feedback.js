import { randomUUID } from "node:crypto";
import { PutCommand, QueryCommand } from "@aws-sdk/lib-dynamodb";
import { requireRole } from "../lib/auth.js";
import { successResponse } from "../lib/response.js";
import { ValidationError } from "../lib/validation.js";
import { fail, recordsTable, timestamp } from "./shared.js";

export async function handleFeedbackRoute({ method, path, claims, account, documentClient, body }) {
  if (path !== "/api/v1/feedback") return null;
  try {
    if (method === "POST") {
      const value = body ?? {};
      if (typeof value.message !== "string" || !value.message.trim() || value.message.length > 5000) throw new ValidationError("message must contain 1 to 5,000 characters.", "message");
      if (value.category !== undefined && (typeof value.category !== "string" || value.category.length > 80)) throw new ValidationError("category must be at most 80 characters.", "category");
      if (Object.keys(value).some((key) => !["message", "category", "page"].includes(key))) throw new ValidationError("Unsupported feedback field.");
      const id = randomUUID(); const now = timestamp(); const item = { PK: "FEEDBACK", SK: `ITEM#${now}#${id}`, entityType: "FEEDBACK", id, userSub: claims.sub, role: account.role, message: value.message.trim(), category: value.category ?? "general", page: typeof value.page === "string" ? value.page.slice(0, 200) : undefined, status: "new", createdAt: now };
      await documentClient.send(new PutCommand({ TableName: recordsTable(), Item: item, ConditionExpression: "attribute_not_exists(PK)" }));
      return successResponse({ id, status: item.status, createdAt: now }, { statusCode: 201 });
    }
    if (method === "GET") {
      requireRole(account, ["Admin"]);
      const result = await documentClient.send(new QueryCommand({ TableName: recordsTable(), KeyConditionExpression: "PK = :pk AND begins_with(SK, :prefix)", ExpressionAttributeValues: { ":pk": "FEEDBACK", ":prefix": "ITEM#" }, ScanIndexForward: false }));
      return successResponse(result.Items ?? []);
    }
    return null;
  } catch (error) {
    if (error?.statusCode) return fail(error.code ?? "FORBIDDEN", error.message, error.statusCode);
    if (error?.code === "VALIDATION_ERROR") return fail(error.code, error.message, 400);
    throw error;
  }
}
