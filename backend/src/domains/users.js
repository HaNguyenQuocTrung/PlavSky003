import { randomInt } from "node:crypto";
import { GetCommand, PutCommand, QueryCommand, UpdateCommand, TransactWriteCommand } from "@aws-sdk/lib-dynamodb";
import { AdminDisableUserCommand, AdminEnableUserCommand, AdminDeleteUserCommand, AdminUserGlobalSignOutCommand } from "@aws-sdk/client-cognito-identity-provider";
import { requireRole } from "../lib/auth.js";
import { successResponse, errorResponse } from "../lib/response.js";
import { sanitizePayload, validatePaginationLimit, validateRole, ValidationError } from "../lib/validation.js";
import { decodeCursor, encodeCursor } from "../lib/dynamo.js";
import { createAdminAuditEvent } from "./audit.js";

const profileKey = (sub) => ({ PK: `ACCOUNT#${sub}`, SK: "PROFILE" });
const clean = ({ PK, SK, roleStatusPK, roleStatusSK, classroomEnrollmentCount, assignmentSubmissionCount, ...account }) => account;
const normalizeEmail = (value) => String(value || "").trim().toLowerCase();
const superAdminEmails = () => new Set(["hatrung25112004@gmail.com", ...(process.env.SUPERADMIN_EMAILS || "").split(",")].map(normalizeEmail).filter(Boolean));
const isSuperAdmin = (account) => superAdminEmails().has(normalizeEmail(account?.email));
const adminLevel = (account) => isSuperAdmin(account) ? "SuperAdmin" : account?.role === "Admin" ? "Admin" : null;

function forbidden(message) { return errorResponse("FORBIDDEN", message, { statusCode: 403 }); }
function assertAccountActionAllowed({ actor, target, actorSub, targetSub, action }) {
  if (actorSub === targetSub) throw Object.assign(new Error(`You cannot ${action} your own account.`), { code: "FORBIDDEN", statusCode: 403 });
  if (isSuperAdmin(target)) throw Object.assign(new Error("SuperAdmin accounts are protected from account-management actions."), { code: "FORBIDDEN", statusCode: 403 });
  if (actor?.adminLevel !== "SuperAdmin" && target.role === "Admin") throw Object.assign(new Error("Admins cannot manage another Admin or SuperAdmin account."), { code: "FORBIDDEN", statusCode: 403 });
}

async function cognitoAction(cognitoClient, command) {
  if (!cognitoClient) throw new Error("Cognito administration is not configured.");
  return cognitoClient.send(command);
}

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
      role: normalizeEmail(claims.email) === "tunghv4work@gmail.com" ? "Admin" : "Student", status: "active", studentId, preferences: {}, createdAt: timestamp, updatedAt: timestamp,
      roleStatusPK: "ACCOUNTS", roleStatusSK: `${normalizeEmail(claims.email) === "tunghv4work@gmail.com" ? "Admin" : "Student"}#active#${timestamp}#${claims.sub}`,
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
  const level = adminLevel(account);
  return successResponse({ ...clean(account), ...(level === "SuperAdmin" ? { role: "Admin" } : {}), adminLevel: level });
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

/** A Student may opt into Parent only before joining a classroom or submitting work. */
export async function activateParent({ documentClient, accountsTable = process.env.ACCOUNTS_TABLE, recordsTable = process.env.RECORDS_TABLE, claims, now = new Date() }) {
  const current = await ensureAccountProvisioned({ documentClient, accountsTable, claims, now });
  if (current.status !== "active") return errorResponse("FORBIDDEN", "The account is unavailable.", { statusCode: 403 });
  if (current.role === "Parent") return successResponse(clean(current));
  if (current.role !== "Student") return errorResponse("ROLE_CHANGE_FORBIDDEN", "Only a Student account can activate Parent onboarding.", { statusCode: 403 });
  const [memberships, submissions] = await Promise.all([
    documentClient.send(new QueryCommand({ TableName: recordsTable, IndexName: "UserRecordsIndex", KeyConditionExpression: "userPK = :user AND begins_with(userSK, :prefix)", ExpressionAttributeValues: { ":user": `USER#${claims.sub}`, ":prefix": "CLASSROOM#" }, Limit: 1 })),
    documentClient.send(new QueryCommand({ TableName: recordsTable, IndexName: "UserRecordsIndex", KeyConditionExpression: "userPK = :user AND begins_with(userSK, :prefix)", ExpressionAttributeValues: { ":user": `USER#${claims.sub}`, ":prefix": "SUBMISSION#" }, Limit: 1 })),
  ]);
  if ((memberships.Items ?? []).length || (submissions.Items ?? []).length)
    return errorResponse("PARENT_ACTIVATION_INELIGIBLE", "Parent onboarding is available only before classroom enrollment or assignment submission.", { statusCode: 409 });
  const timestamp = now.toISOString();
  try {
    const result = await documentClient.send(new UpdateCommand({ TableName: accountsTable, Key: profileKey(claims.sub),
      UpdateExpression: "SET #role = :parent, #roleStatusPK = :directory, #roleStatusSK = :roleStatus, #updatedAt = :updatedAt",
      ConditionExpression: "attribute_exists(PK) AND #role = :student AND #status = :active AND (attribute_not_exists(classroomEnrollmentCount) OR classroomEnrollmentCount = :zero) AND (attribute_not_exists(assignmentSubmissionCount) OR assignmentSubmissionCount = :zero)",
      ExpressionAttributeNames: { "#role": "role", "#status": "status", "#roleStatusPK": "roleStatusPK", "#roleStatusSK": "roleStatusSK", "#updatedAt": "updatedAt" },
      ExpressionAttributeValues: { ":parent": "Parent", ":student": "Student", ":active": "active", ":zero": 0, ":directory": "ACCOUNTS", ":roleStatus": `Parent#active#${timestamp}#${claims.sub}`, ":updatedAt": timestamp }, ReturnValues: "ALL_NEW" }));
    return successResponse(clean(result.Attributes));
  } catch (error) {
    if (["ConditionalCheckFailedException", "TransactionCanceledException"].includes(error?.name))
      return errorResponse("PARENT_ACTIVATION_INELIGIBLE", "The account changed or became ineligible for Parent onboarding.", { statusCode: 409 });
    throw error;
  }
}

export async function listAccounts({ documentClient, accountsTable = process.env.ACCOUNTS_TABLE, event }) {
  const query = event?.queryStringParameters ?? {}; const limit = validatePaginationLimit(query.limit);
  const result = await documentClient.send(new QueryCommand({ TableName: accountsTable, IndexName: "RoleStatusIndex",
    KeyConditionExpression: "#directory = :directory", ExpressionAttributeNames: { "#directory": "roleStatusPK" },
    ExpressionAttributeValues: { ":directory": "ACCOUNTS" }, Limit: limit,
    ...(query.cursor ? { ExclusiveStartKey: decodeCursor(query.cursor) } : {}) }));
  return successResponse({ accounts: (result.Items ?? []).map((item) => ({ ...clean(item), ...(isSuperAdmin(item) ? { role: "Admin" } : {}), adminLevel: adminLevel(item) })) }, { meta: { nextCursor: encodeCursor(result.LastEvaluatedKey) } });
}

export async function patchAccount({ documentClient, cognitoClient, accountsTable = process.env.ACCOUNTS_TABLE, event, targetSub, actorSub, actor, now = new Date() }) {
  const body = bodyOf(event); const fields = Object.keys(body);
  if (fields.length !== 1 || !["role", "status"].includes(fields[0])) throw new ValidationError("Provide exactly one of role or status.");
  const field = fields[0];
  if (field === "role") validateRole(body.role);
  if (field === "status") {
    if (! ["active", "banned"].includes(body.status)) throw new ValidationError("status must be active or banned. Use the ban/unban actions.", "status");
    return body.status === "banned"
      ? banAccount({ documentClient, accountsTable, targetSub, actorSub, actor, cognitoClient, now })
      : unbanAccount({ documentClient, accountsTable, targetSub, actorSub, actor, cognitoClient, now });
  }
  const current = await documentClient.send(new GetCommand({ TableName: accountsTable, Key: profileKey(targetSub), ConsistentRead: true }));
  if (!current.Item) return errorResponse("NOT_FOUND", "Account not found.", { statusCode: 404 });
  const target = { ...current.Item, adminLevel: adminLevel(current.Item) };
  assertAccountActionAllowed({ actor, target, actorSub, targetSub, action: "change the role of" });
  if (body.role === "Admin" && actor?.adminLevel !== "SuperAdmin") return forbidden("Only a SuperAdmin can assign the Admin role.");
  const role = body.role; const status = current.Item.status;
  const timestamp = now.toISOString();
  const audit = createAdminAuditEvent({ adminSub: actorSub, action: field === "role" ? "account.role.changed" : "account.status.changed", target: { userSub: targetSub }, changes: { [field]: body[field] }, now: timestamp });
  await documentClient.send(new TransactWriteCommand({ TransactItems: [
    { Update: { TableName: accountsTable, Key: profileKey(targetSub), UpdateExpression: "SET #field = :value, #rspk = :rspk, #rssk = :rssk, #updated = :updated", ConditionExpression: "attribute_exists(PK) AND #currentRole = :currentRole AND #currentStatus = :currentStatus", ExpressionAttributeNames: { "#field": field, "#rspk": "roleStatusPK", "#rssk": "roleStatusSK", "#updated": "updatedAt", "#currentRole": "role", "#currentStatus": "status" }, ExpressionAttributeValues: { ":value": body[field], ":rspk": "ACCOUNTS", ":rssk": `${role}#${status}#${timestamp}#${targetSub}`, ":updated": timestamp, ":currentRole": current.Item.role, ":currentStatus": current.Item.status } } },
    { Put: { TableName: process.env.RECORDS_TABLE ?? "PlavSkyRecords", Item: audit, ConditionExpression: "attribute_not_exists(PK)" } },
  ] }));
  const result = await documentClient.send(new GetCommand({ TableName: accountsTable, Key: profileKey(targetSub), ConsistentRead: true }));
  return successResponse({ ...clean(result.Item), adminLevel: adminLevel(result.Item) });
}

async function updateAccountStatus({ documentClient, accountsTable, targetSub, actorSub, actor, cognitoClient, now = new Date(), status, operation }) {
  const current = await documentClient.send(new GetCommand({ TableName: accountsTable, Key: profileKey(targetSub), ConsistentRead: true }));
  if (!current.Item) return errorResponse("NOT_FOUND", "Account not found.", { statusCode: 404 });
  const target = { ...current.Item, adminLevel: adminLevel(current.Item) };
  assertAccountActionAllowed({ actor, target, actorSub, targetSub, action: operation });
  const poolId = process.env.COGNITO_USER_POOL_ID;
  if (!poolId) throw new Error("COGNITO_USER_POOL_ID is not configured.");
  if (status === "banned") {
    await cognitoAction(cognitoClient, new AdminDisableUserCommand({ UserPoolId: poolId, Username: targetSub }));
    await cognitoAction(cognitoClient, new AdminUserGlobalSignOutCommand({ UserPoolId: poolId, Username: targetSub }));
  } else {
    await cognitoAction(cognitoClient, new AdminEnableUserCommand({ UserPoolId: poolId, Username: targetSub }));
  }
  const timestamp = now.toISOString();
  const audit = createAdminAuditEvent({ adminSub: actorSub, action: status === "banned" ? "account.banned" : "account.unbanned", target: { userSub: targetSub, email: current.Item.email }, changes: { status }, now: timestamp });
  await documentClient.send(new TransactWriteCommand({ TransactItems: [
    { Update: { TableName: accountsTable, Key: profileKey(targetSub), UpdateExpression: "SET #status = :status, #rssk = :rssk, #updated = :updated", ConditionExpression: "attribute_exists(PK) AND #role = :role AND #status = :previous", ExpressionAttributeNames: { "#status": "status", "#rssk": "roleStatusSK", "#updated": "updatedAt", "#role": "role" }, ExpressionAttributeValues: { ":status": status, ":rssk": `${current.Item.role}#${status}#${timestamp}#${targetSub}`, ":updated": timestamp, ":role": current.Item.role, ":previous": current.Item.status } } },
    { Put: { TableName: process.env.RECORDS_TABLE ?? "PlavSkyRecords", Item: audit, ConditionExpression: "attribute_not_exists(PK)" } },
  ] }));
  return successResponse({ ...clean(current.Item), status, adminLevel: adminLevel(current.Item), updatedAt: timestamp });
}

export const banAccount = (args) => updateAccountStatus({ ...args, status: "banned", operation: "ban" });
export const unbanAccount = (args) => updateAccountStatus({ ...args, status: "active", operation: "unban" });

export async function deleteAccount({ documentClient, accountsTable = process.env.ACCOUNTS_TABLE, targetSub, actorSub, actor, cognitoClient, now = new Date() }) {
  const current = await documentClient.send(new GetCommand({ TableName: accountsTable, Key: profileKey(targetSub), ConsistentRead: true }));
  if (!current.Item) return errorResponse("NOT_FOUND", "Account not found.", { statusCode: 404 });
  const target = { ...current.Item, adminLevel: adminLevel(current.Item) };
  assertAccountActionAllowed({ actor, target, actorSub, targetSub, action: "delete" });
  const poolId = process.env.COGNITO_USER_POOL_ID;
  if (!poolId) throw new Error("COGNITO_USER_POOL_ID is not configured.");
  try {
    await cognitoAction(cognitoClient, new AdminDeleteUserCommand({ UserPoolId: poolId, Username: targetSub }));
  } catch (error) {
    if (error?.name !== "UserNotFoundException") throw error;
    // A DB profile whose Cognito identity is already gone is an orphan; reconcile it below.
  }
  const timestamp = now.toISOString();
  const audit = createAdminAuditEvent({ adminSub: actorSub, action: "account.deleted", target: { userSub: targetSub, email: current.Item.email }, changes: { deleted: true }, now: timestamp });
  await documentClient.send(new TransactWriteCommand({ TransactItems: [
    { Delete: { TableName: accountsTable, Key: profileKey(targetSub), ConditionExpression: "attribute_exists(PK)" } },
    { Put: { TableName: process.env.RECORDS_TABLE ?? "PlavSkyRecords", Item: audit, ConditionExpression: "attribute_not_exists(PK)" } },
  ] }));
  return successResponse({ deleted: true, cognitoSub: targetSub });
}

export async function handleUsersRoute({ documentClient, cognitoClient, accountsTable = process.env.ACCOUNTS_TABLE, claims, account, event }) {
  const method = event?.requestContext?.http?.method ?? "GET"; const path = event?.rawPath ?? "/";
  if (path.endsWith("/users/me") && method === "GET") return getMyProfile({ documentClient, accountsTable, claims });
  if (path.endsWith("/users/me") && method === "PATCH") return patchMyProfile({ documentClient, accountsTable, claims, event });
  if (path === "/api/v1/users/me/activate-parent" && method === "POST") return activateParent({ documentClient, accountsTable, recordsTable: process.env.RECORDS_TABLE ?? "PlavSkyRecords", claims });
  if (path === "/api/v1/admin/accounts" && method === "GET") { requireRole(account, ["Admin"]); return listAccounts({ documentClient, accountsTable, event }); }
  const match = path.match(/^\/api\/v1\/admin\/accounts\/([^/]+)(?:\/(ban|unban))?$/);
  if (match && method === "PATCH" && !match[2]) { requireRole(account, ["Admin"]); return patchAccount({ documentClient, cognitoClient, accountsTable, event, targetSub: decodeURIComponent(match[1]), actorSub: claims.sub, actor: { ...account, adminLevel: adminLevel(account) } }); }
  if (match && method === "POST" && match[2] === "ban") { requireRole(account, ["Admin"]); return banAccount({ documentClient, cognitoClient, accountsTable, targetSub: decodeURIComponent(match[1]), actorSub: claims.sub, actor: { ...account, adminLevel: adminLevel(account) } }); }
  if (match && method === "POST" && match[2] === "unban") { requireRole(account, ["Admin"]); return unbanAccount({ documentClient, cognitoClient, accountsTable, targetSub: decodeURIComponent(match[1]), actorSub: claims.sub, actor: { ...account, adminLevel: adminLevel(account) } }); }
  if (match && method === "DELETE" && !match[2]) { requireRole(account, ["Admin"]); return deleteAccount({ documentClient, cognitoClient, accountsTable, targetSub: decodeURIComponent(match[1]), actorSub: claims.sub, actor: { ...account, adminLevel: adminLevel(account) } }); }
  return undefined;
}
