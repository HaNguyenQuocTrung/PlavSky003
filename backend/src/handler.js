import { getDocumentClient } from "./lib/dynamo.js";
import { CognitoIdentityProviderClient } from "@aws-sdk/client-cognito-identity-provider";
import { extractCognitoClaims, requireAccount } from "./lib/auth.js";
import { successResponse, errorResponse } from "./lib/response.js";
import { ensureAccountProvisioned, handleUsersRoute } from "./domains/users.js";
import { handleRegistrationRoute } from "./domains/registration.js";
import { handleClassroomsRoute } from "./domains/classrooms.js";
import { handleLearningRoute } from "./domains/learning.js";
import { handleQuestionsRoute } from "./domains/questions.js";
import { handleAssignmentsRoute } from "./domains/assignments.js";
import { handleSubmissionsRoute } from "./domains/submissions.js";
import { handleParentRoute } from "./domains/parent.js";
import { handleGoalsRoute } from "./domains/goals.js";
import { handleAnalyticsRoute } from "./domains/analytics.js";
import { handleNotificationsRoute } from "./domains/notifications.js";
import { handleFeedbackRoute } from "./domains/feedback.js";
import { handleMejinRoute } from "./domains/mejin.js";
import { handleAdminAuditRoute } from "./domains/audit.js";
import { handleAIConfigRoute } from "./domains/aiConfig.js";

const documentClient = getDocumentClient();
const cognitoClient = new CognitoIdentityProviderClient({ region: process.env.AWS_REGION ?? "ap-southeast-2" });
const accountsTable = () => process.env.ACCOUNTS_TABLE ?? "PlavSkyAccounts";
// Keep both public paths bound to the same authenticated AI domain handler.
// API Gateway's greedy proxy route invokes this Lambda for either path.
const AI_CHAT_ROUTES = new Map([
  ["/api/v1/ai/chat", handleMejinRoute],
  ["/api/v1/mejin/chat", handleMejinRoute],
]);
const MAX_AI_BODY_BYTES = 64 * 1024;

function parseBody(event) {
  if (!event?.body) return {};
  const raw = event.isBase64Encoded
    ? Buffer.from(event.body, "base64").toString("utf8")
    : event.body;
  try {
    const value = JSON.parse(raw);
    if (!value || typeof value !== "object" || Array.isArray(value)) throw new Error("Body must be a JSON object.");
    return value;
  } catch {
    const error = new Error("Request body must be a valid JSON object.");
    error.code = "INVALID_JSON";
    error.statusCode = 400;
    throw error;
  }
}

function routeIsProfile(method, path) {
  return path === "/api/v1/users/me" && ["GET", "PATCH"].includes(method);
}

export function createHandler({ client = documentClient } = {}) {
  return async function apiHandler(event) {
    const method = String(event?.requestContext?.http?.method ?? event?.httpMethod ?? "GET").toUpperCase();
    const path = event?.rawPath ?? event?.path ?? "/";
    if (method === "OPTIONS") {
      const requestOrigin = event?.headers?.origin ?? event?.headers?.Origin;
      const allowedOrigins = [
        "https://dt5w35swpw2xg.cloudfront.net",
        "http://localhost:5173",
      ];
      return {
        statusCode: 204,
        headers: {
          "access-control-allow-origin": allowedOrigins.includes(requestOrigin)
            ? requestOrigin
            : "https://dt5w35swpw2xg.cloudfront.net",
          "access-control-allow-methods": "DELETE,GET,OPTIONS,PATCH,POST,PUT",
          "access-control-allow-headers": "authorization,content-type,x-requested-with",
          "access-control-allow-credentials": "true",
          "access-control-max-age": "86400",
          vary: "origin",
        },
        body: "",
      };
    }
    if (method === "GET" && path.endsWith("/health")) {
      return successResponse({ status: "ok", service: "plavsky-api" });
    }

    try {
      // Feedback is intentionally available to signed-out visitors; review remains Admin-only.
      if (method === "POST" && path === "/api/v1/feedback") {
        return await handleFeedbackRoute({ method, path, claims: null, account: null, documentClient: client, body: parseBody(event) });
      }
      const claims = extractCognitoClaims(event);
      let account;
      if (!routeIsProfile(method, path)) {
        await ensureAccountProvisioned({ documentClient: client, accountsTable: accountsTable(), claims });
        account = (await requireAccount(event, { documentClient: client, tableName: accountsTable() })).account;
      }
      if (method === "POST" && AI_CHAT_ROUTES.has(path)) {
        const rawBody = event?.body ?? "";
        const bodyBytes = event?.isBase64Encoded
          ? Buffer.from(rawBody, "base64").byteLength
          : Buffer.byteLength(rawBody, "utf8");
        if (bodyBytes > MAX_AI_BODY_BYTES) {
          return errorResponse("REQUEST_TOO_LARGE", "The AI request body exceeds the 64 KiB limit.", { statusCode: 413 });
        }
      }
      const context = {
        method, path, event, claims, account, documentClient: client, cognitoClient,
        body: parseBody(event), query: event?.queryStringParameters ?? {},
      };
      const aiChatHandler = method === "POST" ? AI_CHAT_ROUTES.get(path) : null;
      if (aiChatHandler) {
        const response = await aiChatHandler(context);
        if (response) return response;
      }
      for (const dispatch of [
        handleUsersRoute, handleRegistrationRoute, handleClassroomsRoute, handleLearningRoute,
        handleQuestionsRoute, handleAssignmentsRoute, handleSubmissionsRoute,
        handleParentRoute, handleGoalsRoute, handleAnalyticsRoute,
        handleNotificationsRoute, handleFeedbackRoute, handleAIConfigRoute, handleAdminAuditRoute,
      ]) {
        const response = await dispatch(context);
        if (response) return response;
      }
      return errorResponse("NOT_IMPLEMENTED", `No domain handler is registered for ${method} ${path}.`, {
        statusCode: 501,
        details: account ? { role: account.role } : undefined,
      });
    } catch (error) {
      if (error?.statusCode) {
        return errorResponse(error.code ?? "REQUEST_ERROR", error.message, {
          statusCode: error.statusCode,
          ...(error.details !== undefined ? { details: error.details } : {}),
        });
      }
      if (error?.name === "ConditionalCheckFailedException" || error?.name === "TransactionCanceledException") {
        return errorResponse("CONFLICT", "The requested change conflicts with the current state.", { statusCode: 409 });
      }
      console.error("Unhandled API error", { name: error?.name, message: error?.message });
      return errorResponse("INTERNAL_ERROR", "An unexpected error occurred.", { statusCode: 500 });
    }
  };
}

export const handler = createHandler();
