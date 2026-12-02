import { GetCommand, QueryCommand, TransactWriteCommand, UpdateCommand } from "@aws-sdk/lib-dynamodb";
import { successResponse } from "../lib/response.js";
import { fail, isConflict, recordsTable, timestamp } from "./shared.js";

export async function handleNotificationsRoute({ method, path, claims, documentClient }) {
  if (!path?.startsWith("/api/v1/notifications")) return null;
  try {
    if (method === "GET" && path === "/api/v1/notifications") {
      const result = await documentClient.send(new QueryCommand({ TableName: recordsTable(), KeyConditionExpression: "PK = :pk AND begins_with(SK, :prefix)", ExpressionAttributeValues: { ":pk": `USER#${claims.sub}`, ":prefix": "NOTIFICATION#" }, ScanIndexForward: false }));
      return successResponse(result.Items ?? []);
    }
    if (method === "POST" && path === "/api/v1/notifications/read-all") {
      const result = await documentClient.send(new QueryCommand({ TableName: recordsTable(), KeyConditionExpression: "PK = :pk AND begins_with(SK, :prefix)", ExpressionAttributeValues: { ":pk": `USER#${claims.sub}`, ":prefix": "NOTIFICATION#" } }));
      const unread = (result.Items ?? []).filter((item) => !item.readAt);
      for (let offset = 0; offset < unread.length; offset += 25) {
        const now = timestamp();
        await documentClient.send(new TransactWriteCommand({ TransactItems: unread.slice(offset, offset + 25).map((item) => ({ Update: { TableName: recordsTable(), Key: { PK: item.PK, SK: item.SK }, UpdateExpression: "SET readAt = :now", ConditionExpression: "attribute_exists(PK) AND attribute_not_exists(readAt)", ExpressionAttributeValues: { ":now": now } } })) }));
      }
      return successResponse({ markedRead: unread.length });
    }
    const match = path.match(/^\/api\/v1\/notifications\/([^/]+)\/read$/);
    if (method === "PATCH" && match) {
      const id = decodeURIComponent(match[1]);
      const listed = await documentClient.send(new QueryCommand({ TableName: recordsTable(), KeyConditionExpression: "PK = :pk AND begins_with(SK, :prefix)", ExpressionAttributeValues: { ":pk": `USER#${claims.sub}`, ":prefix": "NOTIFICATION#" } }));
      const item = (listed.Items ?? []).find((notification) => notification.id === id || notification.SK.endsWith(`#${id}`));
      if (!item) return fail("NOT_FOUND", "Notification not found.", 404);
      const result = await documentClient.send(new UpdateCommand({ TableName: recordsTable(), Key: { PK: `USER#${claims.sub}`, SK: item.SK }, UpdateExpression: "SET readAt = if_not_exists(readAt, :now)", ConditionExpression: "attribute_exists(PK)", ExpressionAttributeValues: { ":now": timestamp() }, ReturnValues: "ALL_NEW" }));
      return successResponse(result.Attributes);
    }
    return null;
  } catch (error) {
    if (error?.name === "ConditionalCheckFailedException") return fail("NOT_FOUND", "Notification not found.", 404);
    if (isConflict(error)) return fail("CONFLICT", "Notifications changed while marking them read.", 409);
    throw error;
  }
}
