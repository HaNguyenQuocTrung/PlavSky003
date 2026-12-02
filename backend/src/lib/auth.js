import { GetCommand } from "@aws-sdk/lib-dynamodb";
import { forbidden, unauthorized } from "./response.js";
import { validateRole } from "./validation.js";

export class AuthorizationError extends Error {
  constructor(code, message, statusCode) {
    super(message);
    this.name = "AuthorizationError";
    this.code = code;
    this.statusCode = statusCode;
  }
}

export function extractCognitoClaims(event) {
  const claims = event?.requestContext?.authorizer?.jwt?.claims;
  if (!claims || typeof claims.sub !== "string" || !claims.sub.trim()) {
    throw new AuthorizationError("UNAUTHORIZED", "A valid Cognito identity is required.", 401);
  }
  return Object.freeze({
    sub: claims.sub,
    email: typeof claims.email === "string" ? claims.email.toLowerCase() : undefined,
    name: typeof claims.name === "string" ? claims.name : undefined,
    emailVerified: claims.email_verified === true || claims.email_verified === "true",
    issuer: claims.iss,
    tokenUse: claims.token_use,
  });
}

export async function loadAuthoritativeAccount({ documentClient, tableName, claims }) {
  if (!documentClient || !tableName || !claims?.sub) {
    throw new TypeError("documentClient, tableName and Cognito claims are required.");
  }
  const result = await documentClient.send(new GetCommand({
    TableName: tableName,
    Key: { PK: `ACCOUNT#${claims.sub}`, SK: "PROFILE" },
    ConsistentRead: true,
  }));
  if (!result.Item || result.Item.status === "disabled" || result.Item.status === "suspended") {
    throw new AuthorizationError("FORBIDDEN", "The account is unavailable.", 403);
  }
  try {
    validateRole(result.Item.role);
  } catch {
    throw new AuthorizationError("FORBIDDEN", "The account has no valid server-assigned role.", 403);
  }
  return Object.freeze({ ...result.Item, cognitoSub: claims.sub });
}

export async function requireAccount(event, dependencies) {
  const claims = extractCognitoClaims(event);
  const account = await loadAuthoritativeAccount({ ...dependencies, claims });
  return { claims, account };
}

export function requireRole(account, allowedRoles) {
  if (!account || !allowedRoles?.includes(account.role)) {
    throw new AuthorizationError("FORBIDDEN", "Your account role cannot perform this action.", 403);
  }
  return account;
}

export function requireOwnership(account, resource, { ownerField = "ownerSub", allowAdmin = true } = {}) {
  if (allowAdmin && account?.role === "Admin") return resource;
  if (!account || !resource || resource[ownerField] !== account.cognitoSub) {
    throw new AuthorizationError("FORBIDDEN", "You do not own or have access to this resource.", 403);
  }
  return resource;
}

export function requireStudentAccess(account, studentSub, { parentConnections = [], teacherClassroomStudentSubs = [] } = {}) {
  if (!account || !studentSub) throw new AuthorizationError("FORBIDDEN", "Student access is not permitted.", 403);
  if (account.role === "Admin" || (account.role === "Student" && account.cognitoSub === studentSub)) return true;
  if (account.role === "Parent" && parentConnections.includes(studentSub)) return true;
  if (account.role === "Teacher" && teacherClassroomStudentSubs.includes(studentSub)) return true;
  throw new AuthorizationError("FORBIDDEN", "You are not authorized to access this Student.", 403);
}

export function authorizationErrorResponse(error) {
  if (error?.statusCode === 401) return unauthorized(error.message);
  if (error?.statusCode === 403) return forbidden(error.message);
  throw error;
}
