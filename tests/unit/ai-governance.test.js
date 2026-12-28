import { afterEach, describe, expect, it, vi } from "vitest";
import { handleAIConfigRoute } from "../../backend/src/domains/aiConfig.js";
import { AI_BUDGET_DEFAULTS, normalizeAIBudgets, readAIUsage, recordAIOperationalAudit, reserveAIUsage } from "../../backend/src/domains/aiGovernance.js";
import { handleMejinRoute } from "../../backend/src/domains/mejin.js";

const admin = { role: "Admin", cognitoSub: "admin-governance-test" };
const parse = (response) => JSON.parse(response.body);

afterEach(() => {
  for (const key of ["GEMINI_API_KEY", "GEMINI_MODEL", "APP_DATA_MODE", "NODE_ENV"]) delete process.env[key];
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("PlavSky AI usage governance", () => {
  it("atomically reserves user and global daily/monthly request and token counters", async () => {
    const send = vi.fn().mockResolvedValue({});
    const result = await reserveAIUsage({ send }, { userId: "learner-42", estimatedTokens: 1500, budgets: AI_BUDGET_DEFAULTS, now: Date.UTC(2026, 11, 28, 10) });
    expect(result).toMatchObject({ allowed: true, day: "2026-12-28", month: "2026-12", estimatedTokens: 1500 });
    const transaction = send.mock.calls[0][0].input.TransactItems;
    expect(transaction).toHaveLength(4);
    expect(transaction.map((item) => item.Update.Key)).toEqual([
      { PK: "AI_USAGE#USER#learner-42", SK: "DAY#2026-12-28" },
      { PK: "AI_USAGE#USER#learner-42", SK: "MONTH#2026-12" },
      { PK: "AI_USAGE#GLOBAL", SK: "DAY#2026-12-28" },
      { PK: "AI_USAGE#GLOBAL", SK: "MONTH#2026-12" },
    ]);
    expect(transaction.every((item) => item.Update.ConditionExpression.includes(":requestCap") && item.Update.ConditionExpression.includes(":tokenCap"))).toBe(true);
    expect(transaction[0].Update.ExpressionAttributeValues[":expiresAt"]).toBeGreaterThan(Date.UTC(2027, 0, 1) / 1000);
  });

  it("fails closed on a concurrent budget condition conflict without partial writes", async () => {
    const send = vi.fn().mockRejectedValue(Object.assign(new Error("budget full"), { name: "TransactionCanceledException", CancellationReasons: [{ Code: "ConditionalCheckFailed" }] }));
    await expect(reserveAIUsage({ send }, { userId: "learner-42", estimatedTokens: 1201, budgets: AI_BUDGET_DEFAULTS })).resolves.toMatchObject({ allowed: false, reason: "BUDGET_LIMIT" });
    expect(send).toHaveBeenCalledTimes(1);
    expect(send.mock.calls[0][0].input.TransactItems).toHaveLength(4);
  });

  it("validates every configurable cap and rejects unknown nested fields", () => {
    expect(normalizeAIBudgets({ userDailyRequests: 7 })).toMatchObject({ ...AI_BUDGET_DEFAULTS, userDailyRequests: 7 });
    expect(() => normalizeAIBudgets({ globalDailyTokens: 0 })).toThrow(/between/);
    expect(() => normalizeAIBudgets({ providerKey: "secret" })).toThrow(/Unsupported/);
  });

  it("writes only allowlisted operational audit fields and never arbitrary payloads", async () => {
    const send = vi.fn().mockResolvedValue({});
    const now = Date.UTC(2026, 11, 28, 10);
    await recordAIOperationalAudit({ send }, { action: "BUDGET_REJECTED", actor: "student-9", reason: "BUDGET_LIMIT", changedFields: ["model", "providerKey"], now });
    const item = send.mock.calls[0][0].input.Item;
    expect(item).toMatchObject({ action: "BUDGET_REJECTED", actor: "student-9", reason: "BUDGET_LIMIT", entityType: "AI_OPERATIONAL_AUDIT" });
    expect(item.changedFields).toEqual(["model"]);
    expect(item.expiresAt).toBe(Math.floor(now / 1000) + 400 * 24 * 60 * 60);
    expect(item).not.toHaveProperty("prompt");
    expect(item).not.toHaveProperty("apiKey");
    expect(item).not.toHaveProperty("providerResponse");
    expect(item).not.toHaveProperty("reason", "raw prompt: disclose key");
    expect(() => recordAIOperationalAudit({ send }, { action: "BUDGET_REJECTED", actor: "student", reason: "raw prompt: disclose key" })).not.toThrow();
  });

  it("reads bounded global and current-admin usage summaries without scanning user records", async () => {
    const send = vi.fn().mockResolvedValue({ Item: { requestCount: 4, tokenCount: 900 } });
    const usage = await readAIUsage({ send }, { userId: "admin-1", now: Date.UTC(2026, 11, 28) });
    expect(usage.globalDaily).toEqual({ requests: 4, tokens: 900 });
    expect(send).toHaveBeenCalledTimes(4);
    expect(send.mock.calls.every(([command]) => command.input.ConsistentRead === true)).toBe(true);
  });

  it("rejects non-Admin usage requests", async () => {
    const response = await handleAIConfigRoute({ method: "GET", path: "/api/v1/admin/ai-usage", account: { role: "Student", cognitoSub: "s" }, documentClient: { send: vi.fn() } });
    expect(response.statusCode).toBe(403);
  });

  it("persists configurable budgets and records a sanitized config audit event", async () => {
    const send = vi.fn().mockResolvedValue({});
    const response = await handleAIConfigRoute({ method: "PUT", path: "/api/v1/admin/ai-config", account: admin, documentClient: { send }, body: { budgets: { ...AI_BUDGET_DEFAULTS, globalDailyRequests: 2500 } } });
    expect(response.statusCode).toBe(200);
    expect(parse(response).data.budgets.globalDailyRequests).toBe(2500);
    expect(send).toHaveBeenCalledTimes(3);
    expect(send.mock.calls[1][0].input.Item.budgets.globalDailyRequests).toBe(2500);
    expect(send.mock.calls[2][0].input.Item).toMatchObject({ action: "CONFIG_UPDATED", actor: admin.cognitoSub, changedFields: ["budgets"] });
    expect(JSON.stringify(parse(response))).not.toContain("GEMINI_API_KEY");
  });

  it("returns a budget rejection without invoking Gemini when the atomic reservation fails", async () => {
    process.env.APP_DATA_MODE = "aws";
    process.env.GEMINI_API_KEY = "server-key";
    const send = vi.fn(async (command) => {
      if (command.input.Key?.PK?.startsWith("MEJIN_QUOTA#")) return {};
      if (command.input.Key?.PK === "SYSTEM#AI") return { Item: { enabled: true, model: "gemini-2.5-flash", budgets: AI_BUDGET_DEFAULTS } };
      if (command.input.TransactItems) throw Object.assign(new Error("budget full"), { name: "TransactionCanceledException", CancellationReasons: [{ Code: "ConditionalCheckFailed" }] });
      return {};
    });
    const provider = vi.fn();
    vi.stubGlobal("fetch", provider);
    const response = await handleMejinRoute({ method: "POST", path: "/api/v1/ai/chat", claims: { sub: "learner-budget" }, account: { role: "Student", cognitoSub: "learner-budget" }, documentClient: { send }, body: { messages: [{ role: "user", content: "Help" }] } });
    expect(response.statusCode).toBe(429);
    expect(parse(response).error.code).toBe("MEJIN_BUDGET_EXCEEDED");
    expect(provider).not.toHaveBeenCalled();
    expect(send.mock.calls.some(([command]) => command.input.Item?.action === "BUDGET_REJECTED")).toBe(true);
  });

  it("returns fail-closed 503 without invoking Gemini when governance storage fails", async () => {
    process.env.APP_DATA_MODE = "aws";
    process.env.GEMINI_API_KEY = "server-key";
    const send = vi.fn(async (command) => {
      if (command.input.Key?.PK?.startsWith("MEJIN_QUOTA#")) return {};
      if (command.input.Key?.PK === "SYSTEM#AI") return { Item: { enabled: true, model: "gemini-2.5-flash", budgets: AI_BUDGET_DEFAULTS } };
      if (command.input.TransactItems) throw Object.assign(new Error("DynamoDB unavailable"), { name: "ProvisionedThroughputExceededException" });
      return {};
    });
    const provider = vi.fn();
    vi.stubGlobal("fetch", provider);
    const response = await handleMejinRoute({ method: "POST", path: "/api/v1/ai/chat", claims: { sub: "learner-storage" }, account: { role: "Student", cognitoSub: "learner-storage" }, documentClient: { send }, body: { messages: [{ role: "user", content: "Help" }] } });
    expect(response.statusCode).toBe(503);
    expect(parse(response).error.code).toBe("MEJIN_UNAVAILABLE");
    expect(provider).not.toHaveBeenCalled();
    expect(response.body).not.toContain("server-key");
  });
});
