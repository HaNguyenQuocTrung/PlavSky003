import { getDocumentClient } from "./lib/dynamo.js";
import { requireAccount } from "./lib/auth.js";
import { successResponse, errorResponse } from "./lib/response.js";

const documentClient = getDocumentClient();

export async function handler(event) {
  const method = event?.requestContext?.http?.method ?? "GET";
  const path = event?.rawPath ?? "/";
  if (method === "GET" && path.endsWith("/health")) {
    return successResponse({ status: "ok", service: "plavsky-api" });
  }

  try {
    const { account } = await requireAccount(event, {
      documentClient,
      tableName: process.env.ACCOUNTS_TABLE ?? "PlavSkyAccounts",
    });
    return errorResponse("NOT_IMPLEMENTED", `No domain handler is registered for ${method} ${path}.`, {
      statusCode: 501,
      details: { role: account.role },
    });
  } catch (error) {
    if (error?.statusCode === 401 || error?.statusCode === 403) {
      return errorResponse(error.code, error.message, { statusCode: error.statusCode });
    }
    console.error("Unhandled API error", { name: error?.name, message: error?.message });
    return errorResponse("INTERNAL_ERROR", "An unexpected error occurred.", { statusCode: 500 });
  }
}
