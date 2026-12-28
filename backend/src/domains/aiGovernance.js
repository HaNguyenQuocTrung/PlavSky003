import { randomUUID } from "node:crypto";
import { GetCommand, PutCommand, TransactWriteCommand } from "@aws-sdk/lib-dynamodb";
import { recordsTable } from "./shared.js";

export const AI_BUDGET_DEFAULTS = Object.freeze({
  userDailyRequests: 100, userMonthlyRequests: 2000,
  globalDailyRequests: 10000, globalMonthlyRequests: 200000,
  userDailyTokens: 100000, userMonthlyTokens: 2000000,
  globalDailyTokens: 10000000, globalMonthlyTokens: 200000000,
});

const LIMITS = Object.freeze({
  userDailyRequests: [1, 10000], userMonthlyRequests: [1, 100000],
  globalDailyRequests: [1, 1000000], globalMonthlyRequests: [1, 10000000],
  userDailyTokens: [1000, 10000000], userMonthlyTokens: [1000, 100000000],
  globalDailyTokens: [1000, 1000000000], globalMonthlyTokens: [1000, 5000000000],
});

export function normalizeAIBudgets(value = {}) {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    const error = new Error("budgets must be an object of integer limits."); error.code = "VALIDATION_ERROR"; throw error;
  }
  const unknown = Object.keys(value).find((key) => !Object.hasOwn(LIMITS, key));
  if (unknown) { const error = new Error(`Unsupported AI budget field: ${unknown}.`); error.code = "VALIDATION_ERROR"; throw error; }
  const result = {};
  for (const [key, [min, max]] of Object.entries(LIMITS)) {
    const candidate = value[key] ?? AI_BUDGET_DEFAULTS[key];
    if (!Number.isSafeInteger(candidate) || candidate < min || candidate > max) {
      const error = new Error(`${key} must be an integer between ${min} and ${max}.`);
      error.code = "VALIDATION_ERROR";
      throw error;
    }
    result[key] = candidate;
  }
  return result;
}

const dateParts = (now) => {
  const date = new Date(now);
  return { day: date.toISOString().slice(0, 10), month: date.toISOString().slice(0, 7) };
};

/** Append-only, payload-free operational event. Never accept prompts, provider bodies, or arbitrary metadata. */
export async function recordAIOperationalAudit(documentClient, { action, actor = "system", reason = "", changedFields = [], now = Date.now() }) {
  const { month } = dateParts(now);
  const createdAt = new Date(now).toISOString();
  const allowedActions = new Set(["CONFIG_UPDATED", "BUDGET_REJECTED", "RATE_LIMIT_REJECTED"]);
  const allowedReasons = new Set(["BUDGET_LIMIT", "BURST_LIMIT"]);
  if (!allowedActions.has(action)) throw new TypeError("Unsupported AI audit action.");
  const eventId = randomUUID();
  const item = {
    PK: `AI_AUDIT#${month}`, SK: `EVENT#${createdAt}#${eventId}`,
    entityType: "AI_OPERATIONAL_AUDIT", eventId, action,
    actor: typeof actor === "string" ? actor.slice(0, 128) : "system",
    ...(allowedReasons.has(reason) ? { reason } : {}), createdAt,
    ...(Array.isArray(changedFields) && changedFields.length ? { changedFields: [...new Set(changedFields.filter((field) => ["enabled", "model", "budgets"].includes(field)))] } : {}),
    expiresAt: Math.floor(now / 1000) + 400 * 24 * 60 * 60,
  };
  await documentClient.send(new PutCommand({ TableName: recordsTable(), Item: item, ConditionExpression: "attribute_not_exists(PK)" }));
  return item;
}

/** Atomically reserve one request and its conservative token allowance across user/global day/month buckets. */
export async function reserveAIUsage(documentClient, { userId, estimatedTokens, budgets, now = Date.now() }) {
  if (!documentClient?.send || !userId || !Number.isSafeInteger(estimatedTokens) || estimatedTokens < 1) throw new TypeError("Valid AI usage reservation inputs are required.");
  const caps = normalizeAIBudgets(budgets);
  const { day, month } = dateParts(now);
  const expiresAt = Math.floor(now / 1000) + 400 * 24 * 60 * 60;
  const buckets = [
    { PK: `AI_USAGE#USER#${userId}`, SK: `DAY#${day}`, requestCap: caps.userDailyRequests, tokenCap: caps.userDailyTokens, scope: "user" },
    { PK: `AI_USAGE#USER#${userId}`, SK: `MONTH#${month}`, requestCap: caps.userMonthlyRequests, tokenCap: caps.userMonthlyTokens, scope: "user" },
    { PK: "AI_USAGE#GLOBAL", SK: `DAY#${day}`, requestCap: caps.globalDailyRequests, tokenCap: caps.globalDailyTokens, scope: "global" },
    { PK: "AI_USAGE#GLOBAL", SK: `MONTH#${month}`, requestCap: caps.globalMonthlyRequests, tokenCap: caps.globalMonthlyTokens, scope: "global" },
  ];
  const TransactItems = buckets.map(({ PK, SK, requestCap, tokenCap }) => ({ Update: {
    TableName: recordsTable(), Key: { PK, SK },
    UpdateExpression: "SET requestCount = if_not_exists(requestCount, :zero) + :one, tokenCount = if_not_exists(tokenCount, :zero) + :tokens, expiresAt = :expiresAt",
    ConditionExpression: "(attribute_not_exists(requestCount) OR requestCount < :requestCap) AND ((attribute_not_exists(tokenCount) AND :tokens <= :tokenCap) OR (attribute_exists(tokenCount) AND tokenCount <= :tokenRemaining))",
    ExpressionAttributeValues: { ":zero": 0, ":one": 1, ":tokens": estimatedTokens, ":requestCap": requestCap, ":tokenCap": tokenCap, ":tokenRemaining": tokenCap - estimatedTokens, ":expiresAt": expiresAt },
  } }));
  try {
    await documentClient.send(new TransactWriteCommand({ TransactItems }));
    return { allowed: true, day, month, estimatedTokens };
  } catch (error) {
    if (error?.name === "ConditionalCheckFailedException") {
      return { allowed: false, reason: "BUDGET_LIMIT", day, month };
    }
    if (error?.name === "TransactionCanceledException") {
      const reasons = error.CancellationReasons ?? [];
      if (reasons.some((entry) => entry?.Code === "ConditionalCheckFailed")) return { allowed: false, reason: "BUDGET_LIMIT", day, month };
    }
    throw error;
  }
}

export async function readAIUsage(documentClient, { userId, now = Date.now() }) {
  const { day, month } = dateParts(now);
  const keys = [
    { name: "globalDaily", Key: { PK: "AI_USAGE#GLOBAL", SK: `DAY#${day}` } },
    { name: "globalMonthly", Key: { PK: "AI_USAGE#GLOBAL", SK: `MONTH#${month}` } },
    { name: "userDaily", Key: { PK: `AI_USAGE#USER#${userId}`, SK: `DAY#${day}` } },
    { name: "userMonthly", Key: { PK: `AI_USAGE#USER#${userId}`, SK: `MONTH#${month}` } },
  ];
  const values = await Promise.all(keys.map(async ({ name, Key }) => {
    const result = await documentClient.send(new GetCommand({ TableName: recordsTable(), Key, ConsistentRead: true }));
    const item = result.Item ?? {};
    return [name, { requests: Number(item.requestCount ?? 0), tokens: Number(item.tokenCount ?? 0) }];
  }));
  return Object.fromEntries(values);
}
