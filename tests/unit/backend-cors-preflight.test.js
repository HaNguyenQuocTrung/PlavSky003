import { describe, expect, it, vi } from "vitest";
import { createHandler } from "../../backend/src/handler.js";

describe("API CORS preflight", () => {
  it.each([
    "https://dt5w35swpw2xg.cloudfront.net",
    "http://localhost:5173",
  ])("returns credentialed CORS headers for allowed origin %s without auth or DynamoDB", async (origin) => {
    const client = { send: vi.fn() };
    const response = await createHandler({ client })({
      version: "2.0",
      rawPath: "/api/v1/admin/accounts",
      headers: { origin },
      requestContext: { http: { method: "OPTIONS" } },
    });

    expect(response).toEqual({
      statusCode: 204,
      headers: {
        "access-control-allow-origin": origin,
        "access-control-allow-methods": "DELETE,GET,OPTIONS,PATCH,POST,PUT",
        "access-control-allow-headers": "authorization,content-type,x-requested-with",
        "access-control-allow-credentials": "true",
        "access-control-max-age": "86400",
        vary: "origin",
      },
      body: "",
    });
    expect(client.send).not.toHaveBeenCalled();
  });

  it("uses the CloudFront origin as fallback for an unrecognized origin", async () => {
    const response = await createHandler({ client: { send: vi.fn() } })({
      httpMethod: "OPTIONS",
      path: "/api/v1/admin/accounts",
      headers: { Origin: "https://untrusted.example" },
    });

    expect(response.statusCode).toBe(204);
    expect(response.headers["access-control-allow-origin"]).toBe("https://dt5w35swpw2xg.cloudfront.net");
    expect(response.headers["access-control-allow-credentials"]).toBe("true");
    expect(response.body).toBe("");
  });
});
