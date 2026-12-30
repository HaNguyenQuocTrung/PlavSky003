import { afterEach, describe, expect, it, vi } from "vitest";
import { createHandler } from "../../backend/src/handler.js";

const originalEnv = {
  GEMINI_API_KEY: process.env.GEMINI_API_KEY,
  GEMINI_MODEL: process.env.GEMINI_MODEL,
  APP_DATA_MODE: process.env.APP_DATA_MODE,
  NODE_ENV: process.env.NODE_ENV,
};

afterEach(() => {
  for (const [key, value] of Object.entries(originalEnv)) {
    if (value === undefined) delete process.env[key];
    else process.env[key] = value;
  }
  vi.unstubAllGlobals();
});

describe("authenticated AI HTTP route registry", () => {
  it.each(["/api/v1/ai/chat", "/api/v1/mejin/chat"])(
    "dispatches POST %s to the shared Gemini domain handler",
    async (path) => {
      process.env.APP_DATA_MODE = "aws";
      process.env.GEMINI_API_KEY = "test-server-only-key";
      process.env.GEMINI_MODEL = "gemini-2.5-flash";

      const account = {
        PK: "ACCOUNT#cognito-user-1",
        SK: "PROFILE",
        cognitoSub: "cognito-user-1",
        role: "Student",
        status: "active",
      };
      const client = { send: vi.fn().mockResolvedValue({ Item: account }) };
      const provider = vi.fn().mockResolvedValue({
        ok: true,
        json: async () => ({ candidates: [{ content: { parts: [{ text: "Gemini reply" }] } }] }),
      });
      vi.stubGlobal("fetch", provider);

      const handler = createHandler({ client });
      const response = await handler({
        version: "2.0",
        rawPath: path,
        requestContext: {
          http: { method: "POST" },
          authorizer: { jwt: { claims: { sub: "cognito-user-1", email: "student@example.test" } } },
        },
        body: JSON.stringify({ messages: [{ role: "user", content: "Explain a loop" }] }),
      });

      expect(response.statusCode).toBe(200);
      expect(JSON.parse(response.body).data).toMatchObject({ reply: "Gemini reply", mode: "live" });
      expect(provider).toHaveBeenCalledOnce();
      expect(provider.mock.calls[0][0]).toContain("/models/gemini-2.5-flash:generateContent");
      expect(provider.mock.calls[0][1].headers["x-goog-api-key"]).toBe("test-server-only-key");
    },
  );

  it("does not route the AI handler for non-POST requests", async () => {
    const handler = createHandler({ client: { send: vi.fn().mockResolvedValue({ Item: {
      cognitoSub: "cognito-user-1", role: "Student", status: "active",
    } }) } });
    const response = await handler({
      rawPath: "/api/v1/ai/chat",
      requestContext: {
        http: { method: "GET" },
        authorizer: { jwt: { claims: { sub: "cognito-user-1" } } },
      },
    });
    expect(response.statusCode).toBe(501);
    expect(JSON.parse(response.body).error.code).toBe("NOT_IMPLEMENTED");
  });
});
