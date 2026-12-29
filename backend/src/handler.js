import { getDocumentClient } from "./lib/dynamo.js";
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
const accountsTable = () => process.env.ACCOUNTS_TABLE ?? "PlavSkyAccounts";
const AI_CHAT_PATHS = new Set(["/api/v1/mejin/chat", "/api/v1/ai/chat"]);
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
      if (method === "POST" && AI_CHAT_PATHS.has(path)) {
        const rawBody = event?.body ?? "";
        const bodyBytes = event?.isBase64Encoded
          ? Buffer.from(rawBody, "base64").byteLength
          : Buffer.byteLength(rawBody, "utf8");
        if (bodyBytes > MAX_AI_BODY_BYTES) {
          return errorResponse("REQUEST_TOO_LARGE", "The AI request body exceeds the 64 KiB limit.", { statusCode: 413 });
        }
      }
      const context = {
        method, path, event, claims, account, documentClient: client,
        body: parseBody(event), query: event?.queryStringParameters ?? {},
      };
      for (const dispatch of [
        handleUsersRoute, handleRegistrationRoute, handleClassroomsRoute, handleLearningRoute,
        handleQuestionsRoute, handleAssignmentsRoute, handleSubmissionsRoute,
        handleParentRoute, handleGoalsRoute, handleAnalyticsRoute,
        handleNotificationsRoute, handleFeedbackRoute, handleMejinRoute, handleAIConfigRoute, handleAdminAuditRoute,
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
