import { webcrypto } from "node:crypto";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

function memoryStorage(initial = {}) {
  const values = new Map(Object.entries(initial));
  return {
    getItem: (key) => values.get(key) ?? null,
    setItem: (key, value) => values.set(key, String(value)),
    removeItem: (key) => values.delete(key),
  };
}

describe("Cognito Hosted UI session behavior", () => {
  beforeEach(() => {
    vi.resetModules();
    vi.stubEnv("VITE_APP_DATA_MODE", "aws");
    vi.stubEnv("VITE_API_BASE_URL", "https://api.example.test");
    vi.stubEnv("VITE_COGNITO_REGION", "ap-southeast-2");
    vi.stubEnv("VITE_COGNITO_USER_POOL_ID", "ap-southeast-2_example");
    vi.stubEnv("VITE_COGNITO_CLIENT_ID", "client123");
    vi.stubEnv("VITE_COGNITO_DOMAIN", "https://auth.example.test");
    vi.stubEnv("VITE_FRONTEND_BASE_URL", "");
    vi.stubGlobal("crypto", webcrypto);
    vi.stubGlobal("localStorage", memoryStorage({
      "plavsky:cognito-session": JSON.stringify({ accessToken: "access-token", refreshToken: "refresh-token" }),
    }));
    vi.stubGlobal("sessionStorage", memoryStorage({
      "plavsky:cognito-pkce": JSON.stringify({ verifier: "verifier", state: "state" }),
    }));
    vi.stubGlobal("window", {
      location: { origin: "https://frontend.example.test", assign: vi.fn() },
      history: { replaceState: vi.fn() },
    });
    vi.stubGlobal("fetch", vi.fn(async () => ({ ok: true, json: async () => ({}) })));
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
  });

  it("clears local Cognito and PKCE state before redirecting through Hosted UI logout", async () => {
    const { signOutCognito } = await import("../../src/services/cognitoAuth.js");

    await signOutCognito();

    expect(localStorage.getItem("plavsky:cognito-session")).toBeNull();
    expect(sessionStorage.getItem("plavsky:cognito-pkce")).toBeNull();
    expect(window.location.assign).toHaveBeenCalledWith(
      "https://auth.example.test/logout?client_id=client123&logout_uri=https%3A%2F%2Ffrontend.example.test%2Flogin",
    );
  });

  it("uses the configured frontend base URL for the registered sign-out URL", async () => {
    vi.stubEnv("VITE_FRONTEND_BASE_URL", "https://staging.example.test/");
    const { signOutCognito } = await import("../../src/services/cognitoAuth.js");

    await signOutCognito();

    expect(window.location.assign).toHaveBeenCalledWith(
      "https://auth.example.test/logout?client_id=client123&logout_uri=https%3A%2F%2Fstaging.example.test%2Flogin",
    );
  });

  it("requests Google account selection on the Hosted UI authorization URL", async () => {
    const { startHostedUi } = await import("../../src/services/cognitoAuth.js");

    await startHostedUi("Google");

    const authorizeUrl = new URL(window.location.assign.mock.calls[0][0]);
    expect(authorizeUrl.pathname).toBe("/oauth2/authorize");
    expect(authorizeUrl.searchParams.get("identity_provider")).toBe("Google");
    expect(authorizeUrl.searchParams.get("prompt")).toBe("select_account");
    expect(authorizeUrl.searchParams.get("redirect_uri")).toBe("https://frontend.example.test/login");
    expect(sessionStorage.getItem("plavsky:cognito-pkce")).toContain('"state"');
  });

  it.each([
    ["prefix", "plavsky003-2026-unique"],
    ["hostname", "plavsky003-2026-unique.auth.ap-southeast-2.amazoncognito.com"],
    ["full URL", "https://plavsky003-2026-unique.auth.ap-southeast-2.amazoncognito.com/"],
  ])("normalizes Cognito %s input for the Google authorize URL", async (_kind, domain) => {
    vi.stubEnv("VITE_COGNITO_DOMAIN", domain);
    const { startHostedUi } = await import("../../src/services/cognitoAuth.js");

    await startHostedUi("Google");

    const authorizeUrl = new URL(window.location.assign.mock.calls[0][0]);
    expect(authorizeUrl.origin).toBe("https://plavsky003-2026-unique.auth.ap-southeast-2.amazoncognito.com");
    expect(authorizeUrl.pathname).toBe("/oauth2/authorize");
    expect(authorizeUrl.searchParams.get("client_id")).toBe("client123");
  });

  it("uses the normalized regional origin for the token endpoint", async () => {
    vi.stubEnv("VITE_COGNITO_DOMAIN", "plavsky003-2026-unique");
    vi.stubGlobal("fetch", vi.fn(async () => ({ ok: true, json: async () => ({ access_token: "access", id_token: "id" }) })));
    const { completeHostedUiCallback } = await import("../../src/services/cognitoAuth.js");
    window.location.search = "?code=oauth-code&state=state";

    await completeHostedUiCallback();

    expect(fetch).toHaveBeenCalledWith(
      "https://plavsky003-2026-unique.auth.ap-southeast-2.amazoncognito.com/oauth2/token",
      expect.objectContaining({ method: "POST" }),
    );
  });
});
