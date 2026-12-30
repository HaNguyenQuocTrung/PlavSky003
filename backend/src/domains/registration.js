import { createHash, randomBytes } from "node:crypto";
import { DeleteCommand, GetCommand, QueryCommand, TransactWriteCommand, UpdateCommand } from "@aws-sdk/lib-dynamodb";
import { requireRole } from "../lib/auth.js";
import { successResponse, errorResponse } from "../lib/response.js";
import { validatePaginationLimit, validateRole, ValidationError } from "../lib/validation.js";
import { decodeCursor, encodeCursor } from "../lib/dynamo.js";
import { ensureAccountProvisioned } from "./users.js";
import { createAdminAuditEvent } from "./audit.js";

const hashCode = (code) => createHash("sha256").update(code.trim().toUpperCase()).digest("hex");
const recordKey = (hash) => ({ PK: "REGISTRATION", SK: `CODE#${hash}` });
export const hashRegistrationCode = hashCode;

function bodyOf(event) {
  try {
    const raw = event?.isBase64Encoded && typeof event.body === "string"
      ? Buffer.from(event.body, "base64").toString("utf8") : event?.body;
    const body = typeof raw === "string" ? JSON.parse(raw) : (raw ?? {});
    if (!body || typeof body !== "object" || Array.isArray(body)) throw new Error("invalid body");
    return body;
  } catch { throw new ValidationError("Request body must be a valid JSON object."); }
}

function parseExpiry(value, now) {
  const date = new Date(value);
  if (typeof value !== "string" || Number.isNaN(date.valueOf()) || date <= now) throw new ValidationError("expiresAt must be a future ISO date/time.", "expiresAt");
  return date;
}

export async function createRegistrationCode({ documentClient, recordsTable = process.env.RECORDS_TABLE, event, account, now = new Date(), random = randomBytes }) {
  requireRole(account, ["Admin"]);
  const body = bodyOf(event);
  const allowed = new Set(["role", "expiresAt", "maxUses", "label"]);
  const unknown = Object.keys(body).find((key) => !allowed.has(key));
  if (unknown) throw new ValidationError(`Unsupported registration-code field: ${unknown}.`);
  validateRole(body.role);
  const expiresAt = parseExpiry(body.expiresAt, now);
  const maxUses = body.maxUses === undefined ? 1 : Number(body.maxUses);
  if (!Number.isInteger(maxUses) || maxUses < 1 || maxUses > 1000) throw new ValidationError("maxUses must be an integer from 1 to 1000.", "maxUses");
  if (body.label !== undefined && (typeof body.label !== "string" || body.label.length > 100)) throw new ValidationError("label must be at most 100 characters.", "label");
  const code = random(24).toString("base64url").toUpperCase();
  const hash = hashCode(code); const timestamp = now.toISOString();
  const item = { ...recordKey(hash), codeHash: hash, role: body.role, status: "active", maxUses, usedCount: 0,
    expiresAt: Math.floor(expiresAt.getTime() / 1000), label: body.label?.trim() || undefined,
    createdBy: account.cognitoSub, createdAt: timestamp, updatedAt: timestamp };
  const audit = createAdminAuditEvent({ adminSub: account.cognitoSub, action: "registration_code.created", target: { codeHash: hash }, changes: { role: item.role, maxUses, expiresAt: expiresAt.toISOString() }, now: timestamp });
  await documentClient.send(new TransactWriteCommand({ TransactItems: [
    { Put: { TableName: recordsTable, Item: item, ConditionExpression: "attribute_not_exists(PK)" } },
    { Put: { TableName: recordsTable, Item: audit, ConditionExpression: "attribute_not_exists(PK)" } },
  ] }));
  return successResponse({ code, codeHash: hash, role: item.role, status: item.status, maxUses, expiresAt: expiresAt.toISOString(), label: item.label }, { statusCode: 201 });
}

export async function listRegistrationCodes({ documentClient, recordsTable = process.env.RECORDS_TABLE, event, account }) {
  requireRole(account, ["Admin"]);
  const query = event?.queryStringParameters ?? {}; const limit = validatePaginationLimit(query.limit);
  const result = await documentClient.send(new QueryCommand({ TableName: recordsTable, Limit: limit,
    KeyConditionExpression: "PK = :partition AND begins_with(SK, :prefix)",
    ExpressionAttributeValues: { ":partition": "REGISTRATION", ":prefix": "CODE#" },
    ...(query.cursor ? { ExclusiveStartKey: decodeCursor(query.cursor) } : {}) }));
  const codes = (result.Items ?? []).map(({ PK, SK, codeHash, expiresAt, ...item }) => ({
    ...item, id: codeHash, codeHash, expiresAt: new Date(expiresAt * 1000).toISOString(),
  }));
  return successResponse({ codes }, { meta: { nextCursor: encodeCursor(result.LastEvaluatedKey) } });
}

export async function revokeRegistrationCode({ documentClient, recordsTable = process.env.RECORDS_TABLE, code, account, now = new Date() }) {
  requireRole(account, ["Admin"]);
  if (typeof code !== "string" || code.trim().length < 12 || code.length > 128) throw new ValidationError("A valid registration code is required.");
  const hash = /^[a-f0-9]{64}$/i.test(code.trim()) ? code.trim().toLowerCase() : hashCode(code);
  const current = await documentClient.send(new GetCommand({ TableName: recordsTable, Key: recordKey(hash), ConsistentRead: true }));
  if (!current.Item || current.Item.status !== "active") return errorResponse("CONFLICT", "The registration code is unavailable or already revoked.", { statusCode: 409 });
  const timestamp = now.toISOString(); const audit = createAdminAuditEvent({ adminSub: account.cognitoSub, action: "registration_code.revoked", target: { codeHash: hash }, changes: { status: "revoked" }, now: timestamp });
  await documentClient.send(new TransactWriteCommand({ TransactItems: [
    { Update: { TableName: recordsTable, Key: recordKey(hash), UpdateExpression: "SET #status = :revoked, #updatedAt = :updatedAt", ConditionExpression: "attribute_exists(PK) AND #status = :active", ExpressionAttributeNames: { "#status": "status", "#updatedAt": "updatedAt" }, ExpressionAttributeValues: { ":revoked": "revoked", ":active": "active", ":updatedAt": timestamp } } },
    { Put: { TableName: recordsTable, Item: audit, ConditionExpression: "attribute_not_exists(PK)" } },
  ] }));
  return successResponse({ status: "revoked", role: current.Item.role });
}

export async function deleteRegistrationCode({ documentClient, recordsTable = process.env.RECORDS_TABLE, code, account }) {
  requireRole(account, ["Admin"]);
  if (typeof code !== "string" || code.trim().length < 12 || code.length > 128) throw new ValidationError("A valid registration code identifier is required.");
  const hash = /^[a-f0-9]{64}$/i.test(code.trim()) ? code.trim().toLowerCase() : hashCode(code);
  await documentClient.send(new DeleteCommand({ TableName: recordsTable, Key: recordKey(hash), ConditionExpression: "attribute_exists(PK)" }));
  return successResponse({ id: hash, deleted: true });
}

/** Redeem a code and change the authoritative account role in one atomic transaction. */
export async function redeemRegistrationCode({ documentClient, recordsTable = process.env.RECORDS_TABLE, accountsTable = process.env.ACCOUNTS_TABLE, event, claims, now = new Date() }) {
  await ensureAccountProvisioned({ documentClient, accountsTable, claims, now });
  const body = bodyOf(event);
  if (typeof body.code !== "string" || body.code.trim().length < 12 || body.code.length > 128) throw new ValidationError("A valid registration code is required.", "code");
  const hash = hashCode(body.code); const key = recordKey(hash); const timestamp = now.toISOString();
  const expiry = Math.floor(now.getTime() / 1000);
  const code = await documentClient.send(new GetCommand({ TableName: recordsTable, Key: key, ConsistentRead: true }));
  if (!code.Item || code.Item.status !== "active" || code.Item.expiresAt <= expiry || code.Item.usedCount >= code.Item.maxUses) {
    return errorResponse("REGISTRATION_CODE_INVALID", "The registration code is invalid, expired, revoked, or fully used.", { statusCode: 400 });
  }
  const role = validateRole(code.Item.role);
  try {
    await documentClient.send(new TransactWriteCommand({ TransactItems: [
      { Update: { TableName: recordsTable, Key: key,
        UpdateExpression: "SET #updatedAt = :updatedAt ADD #usedCount :one",
        ConditionExpression: "#status = :active AND #expiresAt > :now AND #usedCount < #maxUses",
        ExpressionAttributeNames: { "#usedCount": "usedCount", "#updatedAt": "updatedAt", "#status": "status", "#expiresAt": "expiresAt", "#maxUses": "maxUses" },
        ExpressionAttributeValues: { ":one": 1, ":updatedAt": timestamp, ":active": "active", ":now": expiry } } },
      { Put: { TableName: recordsTable, Item: { PK: `ACCOUNT#${claims.sub}`, SK: `REGISTRATION#${hash}`,
        codeHash: hash, role, redeemedAt: timestamp }, ConditionExpression: "attribute_not_exists(PK)" } },
      { Update: { TableName: accountsTable, Key: { PK: `ACCOUNT#${claims.sub}`, SK: "PROFILE" },
        UpdateExpression: "SET #role = :role, #roleStatusPK = :roleStatusPK, #roleStatusSK = :roleStatusSK, #updatedAt = :updatedAt",
        ConditionExpression: "attribute_exists(PK) AND #status = :active",
        ExpressionAttributeNames: { "#role": "role", "#status": "status", "#roleStatusPK": "roleStatusPK", "#roleStatusSK": "roleStatusSK", "#updatedAt": "updatedAt" },
        ExpressionAttributeValues: { ":role": role, ":active": "active", ":roleStatusPK": "ACCOUNTS", ":roleStatusSK": `${role}#active#${timestamp}#${claims.sub}`, ":updatedAt": timestamp } } },
    ] }));
  } catch (error) {
    if (error?.name === "TransactionCanceledException" || error?.name === "ConditionalCheckFailedException") {
      return errorResponse("REGISTRATION_CODE_UNAVAILABLE", "The registration code has already been used or is no longer available.", { statusCode: 409 });
    }
    throw error;
  }
  return successResponse({ role, redeemedAt: timestamp });
}

export async function handleRegistrationRoute({ documentClient, recordsTable = process.env.RECORDS_TABLE, accountsTable = process.env.ACCOUNTS_TABLE, account, claims, event }) {
  const method = event?.requestContext?.http?.method ?? "GET"; const path = event?.rawPath ?? "/";
  if (path === "/api/v1/registration-codes" && method === "POST") return createRegistrationCode({ documentClient, recordsTable, event, account });
  if (path === "/api/v1/registration-codes" && method === "GET") return listRegistrationCodes({ documentClient, recordsTable, event, account });
  const revoke = path.match(/^\/api\/v1\/registration-codes\/([^/]+)\/revoke$/);
  if (revoke && method === "POST") return revokeRegistrationCode({ documentClient, recordsTable, code: decodeURIComponent(revoke[1]), account });
  const deletion = path.match(/^\/api\/v1\/registration-codes\/([^/]+)$/);
  if (deletion && method === "DELETE") return deleteRegistrationCode({ documentClient, recordsTable, code: decodeURIComponent(deletion[1]), account });
  if (path === "/api/v1/registration-codes/redeem" && method === "POST") return redeemRegistrationCode({ documentClient, recordsTable, accountsTable, event, claims });
  return undefined;
}
