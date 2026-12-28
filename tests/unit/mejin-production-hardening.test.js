import { afterEach, describe, expect, it, vi } from "vitest";
import { handleMejinRoute } from "../../backend/src/domains/mejin.js";

const account = (id) => ({ role: "Student", cognitoSub: id });
const request = (id, body, documentClient = { send: vi.fn().mockResolvedValue({}) }, path = "/api/v1/mejin/chat") => handleMejinRoute({
  method: "POST", path, claims: { sub: id }, account: account(id), body, documentClient,
});
const parse = (response) => JSON.parse(response.body);

afterEach(() => {
  for (const key of ["GEMINI_API_KEY", "GEMINI_MODEL", "MEJIN_ALLOW_MOCK", "APP_DATA_MODE", "NODE_ENV", "AWS_LAMBDA_FUNCTION_NAME"]) delete process.env[key];
  vi.unstubAllGlobals();
  vi.useRealTimers();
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

  it("never allows mock opt-in to bypass missing Gemini credentials in AWS mode", async () => {
    process.env.NODE_ENV = "production";
    process.env.APP_DATA_MODE = "aws";
    process.env.MEJIN_ALLOW_MOCK = "true";
    const response = await request("aws-mock-denied", { messages: [{ role: "user", content: "Help me" }] });
    expect(response.statusCode).toBe(503);
    expect(parse(response).error.code).toBe("MEJIN_UNAVAILABLE");
  });

  it("forwards bounded tutoring context while rejecting answer-key fields", async () => {
    process.env.GEMINI_API_KEY = "server-only-key";
    process.env.GEMINI_MODEL = "gemini-2.5-flash";
    process.env.APP_DATA_MODE = "aws";
    const provider = vi.fn().mockResolvedValue({ ok: true, json: async () => ({ candidates: [{ content: { parts: [{ text: "Check the loop condition." }] } }] }) });
    vi.stubGlobal("fetch", provider);
    const context = { lessonTitle: "Loops", topic: "While loops", language: "javascript", exerciseId: "loop-1", code: "while (x < 3) { x++; }", failingOutput: "Expected x to reach 3" };
    const response = await request("context-safe", { messages: [{ role: "user", content: "Why does this fail?" }], context });
    expect(response.statusCode).toBe(200);
    const [url, options] = provider.mock.calls[0];
    const sent = JSON.parse(options.body);
    expect(url).toContain("generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent");
    expect(url).not.toContain("server-only-key");
    expect(url).not.toContain("?key=");
    expect(options.headers["x-goog-api-key"]).toBe("server-only-key");
    expect(JSON.stringify(sent)).toContain("Expected x to reach 3");
    expect(JSON.stringify(sent)).toContain("while (x < 3)");
    expect(JSON.stringify(sent)).not.toContain("server-only-key");
    expect(sent.systemInstruction.parts[0].text).toContain("Socratic coding tutor");

    const rejected = await request("context-key-reject", { messages: [{ role: "user", content: "Help" }], context: { ...context, answerKey: "PRIVATE-ANSWER" } });
    expect(rejected.statusCode).toBe(400);
    expect(JSON.stringify(provider.mock.calls)).not.toContain("PRIVATE-ANSWER");
  });

  it("enforces the atomic default quota of 12 requests per 60 seconds", async () => {
    process.env.APP_DATA_MODE = "demo";
    let count = 0;
    const documentClient = { send: vi.fn(async (command) => {
      if (command.input.Key?.PK === "MEJIN_QUOTA#quota-user") {
        count += 1;
        expect(command.input.ExpressionAttributeValues[":limit"]).toBe(12);
        expect(command.input.Key.SK).toMatch(/^WINDOW#/);
        const windowStart = Number(command.input.Key.SK.slice("WINDOW#".length));
        expect(windowStart % 60_000).toBe(0);
        expect(command.input.ExpressionAttributeValues[":expiresAt"]).toBe(Math.ceil((windowStart + 120_000) / 1000));
        if (count > 12) throw Object.assign(new Error("quota exceeded"), { name: "ConditionalCheckFailedException" });
        return {};
      }
      return {}; // AI config lookup: no persisted override, use safe environment defaults.
    }) };
    const body = { messages: [{ role: "user", content: "Help me" }] };
    for (let index = 0; index < 12; index += 1) {
      expect((await request("quota-user", body, documentClient)).statusCode).toBe(200);
    }
    const limited = await request("quota-user", body, documentClient);
    expect(limited.statusCode).toBe(429);
    expect(parse(limited).error.code).toBe("MEJIN_RATE_LIMITED");
    expect(count).toBe(13);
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

  it("accepts the canonical AI route while preserving the legacy DynamoDB quota partition", async () => {
    process.env.GEMINI_API_KEY = "server-only-key";
    process.env.APP_DATA_MODE = "aws";
    const documentClient = { send: vi.fn().mockResolvedValue({}) };
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue({ ok: true, json: async () => ({ candidates: [{ content: { parts: [{ text: "Hello" }] } }] }) }));
    const response = await request("alias-user", { messages: [{ role: "user", content: "Hello" }] }, documentClient, "/api/v1/ai/chat");
    expect(response.statusCode).toBe(200);
    expect(documentClient.send.mock.calls[0][0].input.Key.PK).toBe("MEJIN_QUOTA#alias-user");
  });

  it("rejects a request body over 64 KiB before calling Gemini", async () => {
    process.env.GEMINI_API_KEY = "server-only-key";
    process.env.APP_DATA_MODE = "aws";
    const provider = vi.fn();
    vi.stubGlobal("fetch", provider);
    const response = await request("oversized-body", { messages: [{ role: "user", content: "Help" }], extra: "x".repeat(65 * 1024) });
    expect(response.statusCode).toBe(413);
    expect(parse(response).error.code).toBe("REQUEST_TOO_LARGE");
    expect(provider).not.toHaveBeenCalled();
  });

  it("keeps the provider abort deadline active while reading the response body", async () => {
    process.env.GEMINI_API_KEY = "server-only-key";
    process.env.APP_DATA_MODE = "aws";
    vi.useFakeTimers();
    let providerSignal;
    vi.stubGlobal("fetch", vi.fn(async (_url, options) => {
      providerSignal = options.signal;
      return { ok: true, json: () => new Promise((_resolve, reject) => {
        providerSignal.addEventListener("abort", () => reject(Object.assign(new Error("aborted"), { name: "AbortError" })), { once: true });
      }) };
    }));
    const pending = request("body-timeout", { messages: [{ role: "user", content: "Help" }] });
    await vi.advanceTimersByTimeAsync(15_000);
    const response = await pending;
    expect(providerSignal.aborted).toBe(true);
    expect(response.statusCode).toBe(503);
    vi.useRealTimers();
  });
});
