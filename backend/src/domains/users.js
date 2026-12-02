import { randomInt } from "node:crypto";
import { GetCommand, PutCommand, QueryCommand, UpdateCommand, TransactWriteCommand } from "@aws-sdk/lib-dynamodb";
import { requireRole } from "../lib/auth.js";
import { successResponse, errorResponse } from "../lib/response.js";
import { sanitizePayload, validatePaginationLimit, validateRole, ValidationError } from "../lib/validation.js";
import { decodeCursor, encodeCursor } from "../lib/dynamo.js";

const profileKey = (sub) => ({ PK: `ACCOUNT#${sub}`, SK: "PROFILE" });
const clean = ({ PK, SK, roleStatusPK, roleStatusSK, ...account }) => account;

function bodyOf(event) {
  try {
    const raw = event?.isBase64Encoded && typeof event.body === "string"
      ? Buffer.from(event.body, "base64").toString("utf8") : event?.body;
    const value = typeof raw === "string" ? JSON.parse(raw) : (raw ?? {});
    if (!value || typeof value !== "object" || Array.isArray(value)) throw new Error("invalid object");
    return sanitizePayload(value, { maxDepth: 6, maxStringLength: 2048, maxArrayLength: 100, maxObjectKeys: 50 });
  } catch (error) {
    if (error instanceof ValidationError) throw error;
    throw new ValidationError("Request body must be a valid JSON object.");
  }
}

/** First-auth provisioning. The profile and unique PPSE###### reservation commit together. */
export async function ensureAccountProvisioned({ documentClient, accountsTable = process.env.ACCOUNTS_TABLE, claims, now = new Date(), random = randomInt }) {
  if (!documentClient || !accountsTable || !claims?.sub) throw new TypeError("documentClient, accountsTable and Cognito claims are required.");
  const key = profileKey(claims.sub);
  const existing = await documentClient.send(new GetCommand({ TableName: accountsTable, Key: key, ConsistentRead: true }));
  if (existing.Item) return existing.Item;
  const timestamp = (now instanceof Date ? now : new Date(now)).toISOString();
  for (let attempt = 0; attempt < 12; attempt += 1) {
    const studentId = `PPSE${String(random(0, 1_000_000)).padStart(6, "0")}`;
    const item = {
      ...key, cognitoSub: claims.sub, email: claims.email, emailVerified: claims.emailVerified === true,
      displayName: (typeof claims.name === "string" && claims.name.trim() ? claims.name.trim() : claims.email?.split("@")[0] || "Student").slice(0, 80),
      role: "Student", status: "active", studentId, preferences: {}, createdAt: timestamp, updatedAt: timestamp,
      roleStatusPK: "ACCOUNTS", roleStatusSK: `Student#active#${timestamp}#${claims.sub}`,
    };
    try {
      await documentClient.send(new TransactWriteCommand({ TransactItems: [
        { Put: { TableName: accountsTable, Item: item, ConditionExpression: "attribute_not_exists(PK)" } },
        { Put: { TableName: accountsTable, Item: { PK: `STUDENTID#${studentId}`, SK: "RESERVATION", cognitoSub: claims.sub, createdAt: timestamp }, ConditionExpression: "attribute_not_exists(PK)" } },
      ] }));
      return item;
    } catch (error) {
      if (!["TransactionCanceledException", "ConditionalCheckFailedException"].includes(error?.name)) throw error;
      const raced = await documentClient.send(new GetCommand({ TableName: accountsTable, Key: key, ConsistentRead: true }));
      if (raced.Item) return raced.Item;
    }
  }
  const error = new Error("A unique Student ID could not be allocated. Please retry.");
  error.code = "STUDENT_ID_ALLOCATION_FAILED"; error.statusCode = 503; throw error;
}

export async function getMyProfile(deps) {
  const account = await ensureAccountProvisioned(deps);
  if (account.status !== "active") return errorResponse("FORBIDDEN", "The account is unavailable.", { statusCode: 403 });
  return successResponse(clean(account));
}

export async function patchMyProfile({ documentClient, accountsTable = process.env.ACCOUNTS_TABLE, claims, event, now = new Date() }) {
  const account = await ensureAccountProvisioned({ documentClient, accountsTable, claims, now });
  if (account.status !== "active") return errorResponse("FORBIDDEN", "The account is unavailable.", { statusCode: 403 });
  const body = bodyOf(event); const allowed = new Set(["displayName", "preferences", "avatar"]);
  const unknown = Object.keys(body).find((key) => !allowed.has(key));
  if (unknown) throw new ValidationError(`Unsupported profile field: ${unknown}.`);
  const names = { "#updatedAt": "updatedAt", "#status": "status" };
  const values = { ":updatedAt": now.toISOString(), ":active": "active" }; const sets = ["#updatedAt = :updatedAt"];
  if (Object.hasOwn(body, "displayName")) {
    if (typeof body.displayName !== "string" || !body.displayName.trim() || body.displayName.trim().length > 80) throw new ValidationError("displayName must contain 1 to 80 characters.", "displayName");
    names["#displayName"] = "displayName"; values[":displayName"] = body.displayName.trim(); sets.push("#displayName = :displayName");
  }
  if (Object.hasOwn(body, "preferences")) {
    if (!body.preferences || typeof body.preferences !== "object" || Array.isArray(body.preferences)) throw new ValidationError("preferences must be an object.", "preferences");
    names["#preferences"] = "preferences"; values[":preferences"] = body.preferences; sets.push("#preferences = :preferences");
  }
  if (Object.hasOwn(body, "avatar")) {
    if (body.avatar !== null && (typeof body.avatar !== "string" || body.avatar.length > 2048 || !/^https:\/\//i.test(body.avatar))) throw new ValidationError("avatar must be an HTTPS URL or null.", "avatar");
    names["#avatar"] = "avatar"; values[":avatar"] = body.avatar; sets.push("#avatar = :avatar");
  }
  if (sets.length === 1) throw new ValidationError("At least one editable profile field is required.");
  const result = await documentClient.send(new UpdateCommand({ TableName: accountsTable, Key: profileKey(claims.sub),
    UpdateExpression: `SET ${sets.join(", ")}`, ConditionExpression: "attribute_exists(PK) AND #status = :active",
    ExpressionAttributeNames: names, ExpressionAttributeValues: values, ReturnValues: "ALL_NEW" }));
  return successResponse(clean(result.Attributes));
}

export async function listAccounts({ documentClient, accountsTable = process.env.ACCOUNTS_TABLE, event }) {
  const query = event?.queryStringParameters ?? {}; const limit = validatePaginationLimit(query.limit);
  const result = await documentClient.send(new QueryCommand({ TableName: accountsTable, IndexName: "RoleStatusIndex",
    KeyConditionExpression: "#directory = :directory", ExpressionAttributeNames: { "#directory": "roleStatusPK" },
    ExpressionAttributeValues: { ":directory": "ACCOUNTS" }, Limit: limit,
    ...(query.cursor ? { ExclusiveStartKey: decodeCursor(query.cursor) } : {}) }));
  return successResponse({ accounts: (result.Items ?? []).map(clean) }, { meta: { nextCursor: encodeCursor(result.LastEvaluatedKey) } });
}

export async function patchAccount({ documentClient, accountsTable = process.env.ACCOUNTS_TABLE, event, targetSub, now = new Date() }) {
  const body = bodyOf(event); const fields = Object.keys(body);
  if (fields.length !== 1 || !["role", "status"].includes(fields[0])) throw new ValidationError("Provide exactly one of role or status.");
  const field = fields[0];
  if (field === "role") validateRole(body.role);
  if (field === "status" && !["active", "suspended", "disabled"].includes(body.status)) throw new ValidationError("status must be active, suspended, or disabled.", "status");
  const current = await documentClient.send(new GetCommand({ TableName: accountsTable, Key: profileKey(targetSub), ConsistentRead: true }));
  if (!current.Item) return errorResponse("NOT_FOUND", "Account not found.", { statusCode: 404 });
  const role = field === "role" ? body.role : current.Item.role; const status = field === "status" ? body.status : current.Item.status;
  const timestamp = now.toISOString();
  const result = await documentClient.send(new UpdateCommand({ TableName: accountsTable, Key: profileKey(targetSub),
    UpdateExpression: "SET #field = :value, #rspk = :rspk, #rssk = :rssk, #updated = :updated",
    ConditionExpression: "attribute_exists(PK) AND #currentRole = :currentRole AND #currentStatus = :currentStatus",
    ExpressionAttributeNames: { "#field": field, "#rspk": "roleStatusPK", "#rssk": "roleStatusSK", "#updated": "updatedAt", "#currentRole": "role", "#currentStatus": "status" },
    ExpressionAttributeValues: { ":value": body[field], ":rspk": "ACCOUNTS", ":rssk": `${role}#${status}#${timestamp}#${targetSub}`, ":updated": timestamp, ":currentRole": current.Item.role, ":currentStatus": current.Item.status }, ReturnValues: "ALL_NEW" }));
  return successResponse(clean(result.Attributes));
}

export async function handleUsersRoute({ documentClient, accountsTable = process.env.ACCOUNTS_TABLE, claims, account, event }) {
  const method = event?.requestContext?.http?.method ?? "GET"; const path = event?.rawPath ?? "/";
  if (path.endsWith("/users/me") && method === "GET") return getMyProfile({ documentClient, accountsTable, claims });
  if (path.endsWith("/users/me") && method === "PATCH") return patchMyProfile({ documentClient, accountsTable, claims, event });
  if (path === "/api/v1/admin/accounts" && method === "GET") { requireRole(account, ["Admin"]); return listAccounts({ documentClient, accountsTable, event }); }
  const match = path.match(/^\/api\/v1\/admin\/accounts\/([^/]+)$/);
  if (match && method === "PATCH") { requireRole(account, ["Admin"]); return patchAccount({ documentClient, accountsTable, event, targetSub: decodeURIComponent(match[1]) }); }
  return undefined;
}
