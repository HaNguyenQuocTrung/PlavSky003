import { afterEach, describe, expect, it, vi } from "vitest";
import { APP_DATA_MODE, appConfig, resolveAppMode, validateAwsConfiguration } from "../../src/config/appMode.js";
import { ApiError, createApiClient, setApiSessionProvider, setApiTokenRefreshHandler } from "../../src/services/apiClient.js";
import { createHttpAdapter } from "../../src/repositories/httpAdapter.js";
import { loadAuthoritativeProfile } from "../../src/context/AuthContext.jsx";

afterEach(() => {
  setApiSessionProvider(null);
  setApiTokenRefreshHandler(null);
  vi.restoreAllMocks();
});

describe("AWS frontend adapter foundation", () => {
  it("defaults to demo and strictly validates supported modes", () => {
    expect(APP_DATA_MODE).toBe("demo");
    expect(appConfig.dataMode).toBe("demo");
    expect(resolveAppMode(undefined)).toBe("demo");
    expect(resolveAppMode(" AWS ")).toBe("aws");
    expect(() => resolveAppMode("supabase")).toThrow(/Invalid VITE_APP_DATA_MODE/);
    expect(validateAwsConfiguration({ dataMode: "demo" })).toEqual([]);
    expect(validateAwsConfiguration({ dataMode: "aws", apiBaseUrl: "", cognitoRegion: "x", cognitoUserPoolId: "p", cognitoClientId: "c", cognitoDomain: "d" })).toEqual(["apiBaseUrl"]);
  });

  it("injects the active Cognito bearer token and unwraps data/meta", async () => {
    const fetchImpl = vi.fn().mockResolvedValue({ ok: true, status: 200, json: async () => ({ data: { id: "a1" }, meta: { nextCursor: null } }) });
    setApiSessionProvider(() => ({ idToken: "cognito-id-token" }));
    const client = createApiClient({ baseUrl: "https://api.example.test", fetchImpl });
    await expect(client.get("/api/v1/users/me")).resolves.toEqual({ data: { id: "a1" }, meta: { nextCursor: null } });
    expect(fetchImpl.mock.calls[0][1].headers.Authorization).toBe("Bearer cognito-id-token");
  });

  it("normalizes API errors and retries one 401 after token refresh", async () => {
    const fetchImpl = vi.fn()
      .mockResolvedValueOnce({ ok: false, status: 401, statusText: "Unauthorized", json: async () => ({ error: { code: "TOKEN_EXPIRED", message: "Expired" } }) })
      .mockResolvedValueOnce({ ok: true, status: 200, json: async () => ({ data: { ok: true }, meta: {} }) });
    let refreshed = false;
    setApiSessionProvider(() => ({ accessToken: refreshed ? "new-access" : "old-access" }));
    setApiTokenRefreshHandler(async () => { refreshed = true; return { accessToken: "new-access" }; });
    const client = createApiClient({ baseUrl: "https://api.example.test", fetchImpl });
    await expect(client.get("/secure")).resolves.toMatchObject({ data: { ok: true } });
    expect(fetchImpl).toHaveBeenCalledTimes(2);

    const failed = createApiClient({ fetchImpl: vi.fn().mockResolvedValue({ ok: false, status: 403, statusText: "Forbidden", json: async () => ({ error: { code: "FORBIDDEN", message: "No access" } }) }) });
    await expect(failed.get("/private")).rejects.toMatchObject({ name: "ApiError", code: "FORBIDDEN", status: 403, message: "No access" });
  });

  it("maps HTTP adapter list/get/put/remove/replaceAll to API methods", async () => {
    const apiClient = {
      get: vi.fn().mockResolvedValueOnce({ data: [{ id: "one" }] }).mockResolvedValueOnce({ data: { id: "one" } }),
      put: vi.fn().mockResolvedValue({ data: { id: "one" } }),
      delete: vi.fn().mockResolvedValue({ data: { deleted: true } }),
    };
    const adapter = createHttpAdapter({ resourcePath: "/api/v1/widgets/", apiClient });
    await expect(adapter.list()).resolves.toEqual([{ id: "one" }]);
    await expect(adapter.get("one/unsafe")).resolves.toEqual({ id: "one" });
    await expect(adapter.put({ id: "one", title: "Widget" })).resolves.toEqual({ id: "one" });
    await expect(adapter.remove("one")).resolves.toBe(true);
    await expect(adapter.replaceAll([{ id: "one" }])).resolves.toEqual([{ id: "one" }]);
    expect(apiClient.get).toHaveBeenNthCalledWith(1, "/api/v1/widgets");
    expect(apiClient.get).toHaveBeenNthCalledWith(2, "/api/v1/widgets/one%2Funsafe");
    expect(apiClient.put).toHaveBeenNthCalledWith(1, "/api/v1/widgets/one", { id: "one", title: "Widget" });
    expect(apiClient.put).toHaveBeenNthCalledWith(2, "/api/v1/widgets", { records: [{ id: "one" }] });
    expect(apiClient.delete).toHaveBeenCalledWith("/api/v1/widgets/one");
  });

  it("hydrates role only from the authoritative /users/me API response", async () => {
    const client = { get: vi.fn().mockResolvedValue({ data: { cognitoSub: "cognito-sub", email: "teacher@example.test", displayName: "Teacher One", role: "Teacher", studentId: null }, meta: {} }) };
    const user = await loadAuthoritativeProfile(client);
    expect(client.get).toHaveBeenCalledWith("/api/v1/users/me");
    expect(user).toMatchObject({ id: "cognito-sub", email: "teacher@example.test", user_metadata: { name: "Teacher One", role: "Teacher" }, profile: { role: "Teacher" } });
    const malicious = { get: vi.fn().mockResolvedValue({ data: { cognitoSub: "x", email: "x@example.test", role: "Admin" } }) };
    await expect(loadAuthoritativeProfile(malicious)).resolves.toMatchObject({ user_metadata: { role: "Admin" } });
    const incomplete = { get: vi.fn().mockResolvedValue({ data: { email: "x@example.test", role: "Admin" } }) };
    await expect(loadAuthoritativeProfile(incomplete)).rejects.toThrow(/incomplete authoritative/);
  });
});
