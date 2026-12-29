import { afterEach, describe, expect, it, vi } from "vitest";
import { handleMejinRoute } from "../../backend/src/domains/mejin.js";

const account = (id) => ({ role: "Student", cognitoSub: id });
const request = (id, body, documentClient = { send: vi.fn().mockResolvedValue({}) }) => handleMejinRoute({
  method: "POST", path: "/api/v1/mejin/chat", claims: { sub: id }, account: account(id), body, documentClient,
});
const parse = (response) => JSON.parse(response.body);

afterEach(() => {
  for (const key of ["GEMINI_API_KEY", "MEJIN_ALLOW_MOCK", "APP_DATA_MODE", "NODE_ENV", "AWS_LAMBDA_FUNCTION_NAME"]) delete process.env[key];
  vi.unstubAllGlobals();
});

describe("Mejin production hardening", () => {
  it("fails closed with a structured 503 when production has no provider key", async () => {
    process.env.NODE_ENV = "production";
    process.env.APP_DATA_MODE = "aws";
    const response = await request("prod-missing-key", { messages: [{ role: "user", content: "Help me" }] });
    expect(response.statusCode).toBe(503);
    expect(parse(response).error).toMatchObject({ code: "MEJIN_UNAVAILABLE" });
    expect(parse(response).data).toBeUndefined();
  });

  it("allows mock responses only after an explicit mock opt-in", async () => {
    process.env.NODE_ENV = "production";
    process.env.APP_DATA_MODE = "aws";
    process.env.MEJIN_ALLOW_MOCK = "true";
    const response = await request("explicit-mock", { messages: [{ role: "user", content: "Help me" }] });
    expect(response.statusCode).toBe(200);
    expect(parse(response).data.mode).toBe("mock");
  });

  it("forwards bounded tutoring context while rejecting answer-key fields", async () => {
    process.env.GEMINI_API_KEY = "server-only-key";
    process.env.APP_DATA_MODE = "aws";
    const provider = vi.fn().mockResolvedValue({ ok: true, json: async () => ({ candidates: [{ content: { parts: [{ text: "Check the loop condition." }] } }] }) });
    vi.stubGlobal("fetch", provider);
    const context = { lessonTitle: "Loops", topic: "While loops", language: "javascript", exerciseId: "loop-1", code: "while (x < 3) { x++; }", failingOutput: "Expected x to reach 3" };
    const response = await request("context-safe", { messages: [{ role: "user", content: "Why does this fail?" }], context });
    expect(response.statusCode).toBe(200);
    const sent = JSON.parse(provider.mock.calls[0][1].body).contents;
    expect(JSON.stringify(sent)).toContain("Expected x to reach 3");
    expect(JSON.stringify(sent)).toContain("while (x < 3)");
    expect(JSON.stringify(sent)).not.toContain("server-only-key");
    expect(provider.mock.calls[0][0]).toContain("/models/gemini-3.8-flash:generateContent");
    expect(provider.mock.calls[0][1].headers["x-goog-api-key"]).toBe("server-only-key");
    expect(JSON.parse(provider.mock.calls[0][1].body).systemInstruction.parts[0].text).toContain("Socratic coding tutor");

    const rejected = await request("context-key-reject", { messages: [{ role: "user", content: "Help" }], context: { ...context, answerKey: "PRIVATE-ANSWER" } });
    expect(rejected.statusCode).toBe(400);
    expect(JSON.stringify(provider.mock.calls)).not.toContain("PRIVATE-ANSWER");
  });

  it("rejects aggregate conversation input over the character/token budget", async () => {
    process.env.MEJIN_ALLOW_MOCK = "true";
    const response = await request("aggregate-budget", { messages: Array.from({ length: 4 }, () => ({ role: "user", content: "x".repeat(5000) })) });
    expect(response.statusCode).toBe(400);
    expect(parse(response).error.code).toBe("VALIDATION_ERROR");
  });

  it("caps the number of messages before provider invocation", async () => {
    process.env.MEJIN_ALLOW_MOCK = "true";
    const response = await request("message-count", { messages: Array.from({ length: 21 }, () => ({ role: "user", content: "Hi" })) });
    expect(response.statusCode).toBe(400);
  });
});
