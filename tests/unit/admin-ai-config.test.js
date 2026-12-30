import { afterEach, describe, expect, it, vi } from "vitest";
import { AI_CONFIG_KEY, AI_MODEL_ALLOWLIST, handleAIConfigRoute, readAIConfig } from "../../backend/src/domains/aiConfig.js";
import { handleMejinRoute } from "../../backend/src/domains/mejin.js";
import { createHandler } from "../../backend/src/handler.js";

const body = (response) => JSON.parse(response.body);
const admin = { role: "Admin", cognitoSub: "admin-1" };
const student = { role: "Student", cognitoSub: "student-1" };
const originalEnv = { key: process.env.GEMINI_API_KEY, model: process.env.GEMINI_MODEL, mode: process.env.APP_DATA_MODE };

afterEach(() => {
  for (const [name, value] of [["GEMINI_API_KEY", originalEnv.key], ["GEMINI_MODEL", originalEnv.model], ["APP_DATA_MODE", originalEnv.mode]]) {
    if (value === undefined) delete process.env[name]; else process.env[name] = value;
  }
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("Admin Default AI configuration", () => {
  it("returns only sanitized readiness and environment defaults when no record exists", async () => {
    process.env.GEMINI_API_KEY = "must-never-leak-this-secret";
    process.env.GEMINI_MODEL = "gemini-2.5-flash";
    const send = vi.fn().mockResolvedValue({});
    const response = await handleAIConfigRoute({ method: "GET", path: "/api/v1/admin/ai-config", account: admin, documentClient: { send } });
    expect(response.statusCode).toBe(200);
    expect(body(response).data).toMatchObject({ enabled: true, configured: true, model: "gemini-2.5-flash", allowlist: AI_MODEL_ALLOWLIST, source: "environment" });
    expect(JSON.stringify(body(response))).not.toContain("must-never-leak-this-secret");
    expect(JSON.stringify(body(response))).not.toContain("GEMINI_API_KEY");
    expect(send.mock.calls[0][0].input.Key).toEqual(AI_CONFIG_KEY);
  });

  it("uses a persisted allowlisted model and enabled flag", async () => {
    process.env.GEMINI_API_KEY = "";
    const send = vi.fn().mockResolvedValue({ Item: { enabled: false, model: "gemini-2.5-flash" } });
    const config = await readAIConfig({ send });
    expect(config).toMatchObject({ enabled: false, model: "gemini-2.5-flash", source: "dynamodb", configured: false });
  });

  it("rejects non-Admin callers", async () => {
    const response = await handleAIConfigRoute({ method: "GET", path: "/api/v1/admin/ai-config", account: student, documentClient: { send: vi.fn() } });
    expect(response.statusCode).toBe(403);
    expect(body(response).error.code).toBe("FORBIDDEN");
  });

  it("enforces Admin authorization using the authoritative account loaded by the API handler", async () => {
    process.env.GEMINI_API_KEY = "";
    const studentClient = { send: vi.fn().mockResolvedValue({ Item: { role: "Student", status: "active", cognitoSub: "student-1" } }) };
    const event = { requestContext: { http: { method: "GET" }, authorizer: { jwt: { claims: { sub: "student-1" } } } }, rawPath: "/api/v1/admin/ai-config" };
    const denied = await createHandler({ client: studentClient })(event);
    expect(denied.statusCode).toBe(403);
    expect(studentClient.send).toHaveBeenCalledTimes(2);

    const adminClient = { send: vi.fn(async (command) => command.input.TableName === "PlavSkyAccounts"
      ? { Item: { role: "Admin", status: "active", cognitoSub: "admin-1" } }
      : { Item: { enabled: true, model: "gemini-2.5-flash" } }) };
    const allowed = await createHandler({ client: adminClient })({ ...event, requestContext: { ...event.requestContext, authorizer: { jwt: { claims: { sub: "admin-1" } } } } });
    expect(allowed.statusCode).toBe(200);
    expect(body(allowed).data.configured).toBe(false);
  });

  it("rejects models outside the server allowlist without writing", async () => {
    const send = vi.fn();
    const response = await handleAIConfigRoute({ method: "PUT", path: "/api/v1/admin/ai-config", account: admin, documentClient: { send }, body: { model: "gemini-untrusted-model" } });
    expect(response.statusCode).toBe(400);
    expect(body(response).error.message).toContain("allowlist");
    expect(send).not.toHaveBeenCalled();
  });

  it("persists only non-secret settings and returns a sanitized result", async () => {
    process.env.GEMINI_API_KEY = "never-return-this";
    const send = vi.fn().mockResolvedValueOnce({}).mockResolvedValueOnce({});
    const response = await handleAIConfigRoute({ method: "PUT", path: "/api/v1/admin/ai-config", account: admin, documentClient: { send }, body: { enabled: false, model: "gemini-2.5-flash" } });
    expect(response.statusCode).toBe(200);
    expect(send.mock.calls[1][0].input.Item).toMatchObject({ PK: "SYSTEM#AI", SK: "CONFIG", enabled: false, model: "gemini-2.5-flash", updatedBy: "admin-1" });
    expect(send.mock.calls[1][0].input.Item).not.toHaveProperty("apiKey");
    expect(JSON.stringify(body(response))).not.toContain("never-return-this");
  });

  it("rejects unknown fields and non-boolean enable values", async () => {
    const unknown = await handleAIConfigRoute({ method: "PUT", path: "/api/v1/admin/ai-config", account: admin, documentClient: { send: vi.fn() }, body: { apiKey: "secret" } });
    expect(unknown.statusCode).toBe(400);
    const invalid = await handleAIConfigRoute({ method: "PUT", path: "/api/v1/admin/ai-config", account: admin, documentClient: { send: vi.fn() }, body: { enabled: "yes" } });
    expect(invalid.statusCode).toBe(400);
  });

  it("fails closed with 503 when an Admin disables AI", async () => {
    process.env.GEMINI_API_KEY = "server-key-not-exposed";
    process.env.APP_DATA_MODE = "aws";
    const provider = vi.fn();
    vi.stubGlobal("fetch", provider);
    const documentClient = { send: vi.fn()
      .mockResolvedValueOnce({})
      .mockResolvedValueOnce({ Item: { enabled: false, model: "gemini-2.5-flash" } }) };
    const response = await handleMejinRoute({ method: "POST", path: "/api/v1/ai/chat", claims: { sub: "learner-1" }, account: { role: "Student", cognitoSub: "learner-1" }, documentClient, body: { messages: [{ role: "user", content: "Hello" }] } });
    expect(response.statusCode).toBe(503);
    expect(provider).not.toHaveBeenCalled();
    expect(response.body).not.toContain("server-key-not-exposed");
  });

  it("uses the persisted allowlisted model for the shared Gemini handler", async () => {
    process.env.GEMINI_API_KEY = "server-key";
    process.env.APP_DATA_MODE = "aws";
    const provider = vi.fn().mockResolvedValue({ ok: true, json: async () => ({ candidates: [{ content: { parts: [{ text: "Ready" }] } }] }) });
    vi.stubGlobal("fetch", provider);
    const documentClient = { send: vi.fn()
      .mockResolvedValueOnce({})
      .mockResolvedValueOnce({ Item: { enabled: true, model: "gemini-2.5-flash-lite" } }) };
    const response = await handleMejinRoute({ method: "POST", path: "/api/v1/mejin/chat", claims: { sub: "learner-2" }, account: { role: "Student", cognitoSub: "learner-2" }, documentClient, body: { messages: [{ role: "user", content: "Hello" }] } });
    expect(response.statusCode).toBe(200);
    expect(provider.mock.calls[0][0]).toContain("/models/gemini-2.5-flash-lite:generateContent");
  });

  it("fails closed if the persisted AI configuration cannot be read", async () => {
    process.env.GEMINI_API_KEY = "server-key";
    process.env.APP_DATA_MODE = "aws";
    const provider = vi.fn();
    vi.stubGlobal("fetch", provider);
    const documentClient = { send: vi.fn().mockResolvedValueOnce({}).mockRejectedValueOnce(new Error("DynamoDB unavailable")) };
    const response = await handleMejinRoute({ method: "POST", path: "/api/v1/ai/chat", claims: { sub: "learner-3" }, account: { role: "Student", cognitoSub: "learner-3" }, documentClient, body: { messages: [{ role: "user", content: "Hello" }] } });
    expect(response.statusCode).toBe(503);
    expect(provider).not.toHaveBeenCalled();
  });
});
