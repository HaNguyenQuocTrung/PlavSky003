import { GetCommand, PutCommand } from "@aws-sdk/lib-dynamodb";
import { requireRole } from "../lib/auth.js";
import { successResponse, errorResponse } from "../lib/response.js";
import { ValidationError } from "../lib/validation.js";
import { recordsTable } from "./shared.js";
import { AI_BUDGET_DEFAULTS, normalizeAIBudgets, readAIUsage, recordAIOperationalAudit } from "./aiGovernance.js";

export const AI_CONFIG_KEY = Object.freeze({ PK: "SYSTEM#AI", SK: "CONFIG" });
export const DEFAULT_AI_MODEL = "gemini-2.5-flash";
export const AI_MODEL_ALLOWLIST = Object.freeze(["gemini-2.5-flash", "gemini-2.5-flash-lite"]);

const configuredEnvModel = () => {
  const candidate = process.env.GEMINI_MODEL?.trim();
  return AI_MODEL_ALLOWLIST.includes(candidate) ? candidate : DEFAULT_AI_MODEL;
};

/** Only non-secret operational settings are persisted or returned to callers. */
export async function readAIConfig(documentClient) {
  const result = await documentClient.send(new GetCommand({
    TableName: recordsTable(), Key: AI_CONFIG_KEY, ConsistentRead: true,
  }));
  const stored = result.Item;
  return {
    enabled: typeof stored?.enabled === "boolean" ? stored.enabled : true,
    model: AI_MODEL_ALLOWLIST.includes(stored?.model) ? stored.model : configuredEnvModel(),
    configured: Boolean(process.env.GEMINI_API_KEY?.trim()),
    budgets: normalizeAIBudgets(stored?.budgets ?? AI_BUDGET_DEFAULTS),
    allowlist: [...AI_MODEL_ALLOWLIST],
    source: stored ? "dynamodb" : "environment",
  };
}

export async function handleAIConfigRoute({ method, path, account, documentClient, body }) {
  if (path === "/api/v1/admin/ai-usage") {
    try {
      requireRole(account, ["Admin"]);
      if (method !== "GET") return null;
      const usage = await readAIUsage(documentClient, { userId: account.cognitoSub });
      const rate = Number(process.env.AI_ESTIMATED_USD_PER_MILLION_TOKENS ?? 0.5);
      const cost = (tokens) => Number.isFinite(rate) && rate >= 0 ? Number((tokens * rate / 1_000_000).toFixed(6)) : null;
      return successResponse({
        period: { day: new Date().toISOString().slice(0, 10), month: new Date().toISOString().slice(0, 7) },
        global: {
          daily: { ...usage.globalDaily, estimatedCostUsd: cost(usage.globalDaily.tokens) },
          monthly: { ...usage.globalMonthly, estimatedCostUsd: cost(usage.globalMonthly.tokens) },
        },
        currentAdmin: { daily: usage.userDaily, monthly: usage.userMonthly },
        estimatedUsdPerMillionTokens: Number.isFinite(rate) && rate >= 0 ? rate : null,
      });
    } catch (error) {
      if (error?.statusCode) return errorResponse(error.code ?? "FORBIDDEN", error.message, { statusCode: error.statusCode });
      throw error;
    }
  }
  if (path !== "/api/v1/admin/ai-config") return null;
  try {
    requireRole(account, ["Admin"]);
    if (method === "GET") return successResponse(await readAIConfig(documentClient));
    if (method !== "PUT") return null;
    const value = body ?? {};
    const unknown = Object.keys(value).find((key) => !["enabled", "model", "budgets"].includes(key));
    if (unknown) throw new ValidationError(`Unsupported field: ${unknown}.`);
    if (value.enabled !== undefined && typeof value.enabled !== "boolean") {
      throw new ValidationError("enabled must be a boolean.", "enabled");
    }
    if (value.model !== undefined && !AI_MODEL_ALLOWLIST.includes(value.model)) {
      throw new ValidationError("The selected Gemini model is not in the server allowlist.", "model");
    }
    const budgets = value.budgets === undefined ? undefined : normalizeAIBudgets(value.budgets);
    const current = await readAIConfig(documentClient);
    const next = {
      PK: AI_CONFIG_KEY.PK, SK: AI_CONFIG_KEY.SK, entityType: "AI_CONFIG",
      enabled: value.enabled ?? current.enabled,
      model: value.model ?? current.model,
      budgets: budgets ?? current.budgets,
      updatedAt: new Date().toISOString(),
      updatedBy: account.cognitoSub,
    };
    await documentClient.send(new PutCommand({ TableName: recordsTable(), Item: next }));
    await recordAIOperationalAudit(documentClient, { action: "CONFIG_UPDATED", actor: account.cognitoSub ?? "admin", changedFields: Object.keys(value) });
    return successResponse({
      enabled: next.enabled, model: next.model, configured: current.configured,
      budgets: next.budgets,
      allowlist: [...AI_MODEL_ALLOWLIST], source: "dynamodb", updatedAt: next.updatedAt,
    });
  } catch (error) {
    if (error?.statusCode) return errorResponse(error.code ?? "FORBIDDEN", error.message, { statusCode: error.statusCode });
    if (error?.code === "VALIDATION_ERROR") return errorResponse(error.code, error.message, { statusCode: 400 });
    throw error;
  }
}
