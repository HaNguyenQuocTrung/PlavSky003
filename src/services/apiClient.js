import { APP_DATA_MODE, appConfig } from "../config/appMode";

let sessionProvider = () => null;
let refreshHandler = null;
export const setApiSessionProvider = (provider) => { sessionProvider = typeof provider === "function" ? provider : () => null; };
export const setApiTokenRefreshHandler = (handler) => { refreshHandler = typeof handler === "function" ? handler : null; };

export class ApiError extends Error {
  constructor(code, message, status = 0, details = null) { super(message); this.name = "ApiError"; this.code = code; this.status = status; this.details = details; }
}

export function createApiClient({ baseUrl = appConfig.apiBaseUrl, fetchImpl = (...args) => fetch(...args), getSession = () => sessionProvider(), refreshSession, timeoutMs = 15000 } = {}) {
  let refreshInFlight = null;
  const refreshOnce = () => {
    if (!refreshInFlight) refreshInFlight = Promise.resolve().then(() => refreshSession ? refreshSession() : refreshHandler?.()).finally(() => { refreshInFlight = null; });
    return refreshInFlight;
  };
  async function request(path, options = {}, retry = true) {
    const { signal, timeout = timeoutMs, headers = {}, ...rest } = options;
    const controller = new AbortController();
    const abort = () => controller.abort(signal?.reason);
    if (signal?.aborted) abort(); else signal?.addEventListener("abort", abort, { once: true });
    const timer = setTimeout(() => controller.abort(new DOMException("Request timed out", "TimeoutError")), timeout);
    try {
      const session = await getSession();
      const token = session?.idToken || session?.accessToken || session?.tokens?.idToken || session?.tokens?.accessToken;
      const response = await fetchImpl(`${baseUrl}${path.startsWith("/") ? path : `/${path}`}`, {
        ...rest, signal: controller.signal,
        headers: { Accept: "application/json", ...(rest.body ? { "Content-Type": "application/json" } : {}), ...headers, ...(token ? { Authorization: `Bearer ${token}` } : {}) },
      });
      let payload = null;
      try { payload = await response.json(); } catch { payload = null; }
      if (response.status === 401 && retry && (refreshSession || refreshHandler)) {
        const refreshed = await refreshOnce();
        if (refreshed) return request(path, options, false);
      }
      if (!response.ok) {
        const error = payload?.error || {};
        throw new ApiError(error.code || `HTTP_${response.status}`, error.message || response.statusText || "API request failed.", response.status, error.details);
      }
      return payload && Object.hasOwn(payload, "data") ? { data: payload.data, meta: payload.meta ?? null } : { data: payload, meta: null };
    } catch (error) {
      if (error instanceof ApiError) throw error;
      if (error?.name === "AbortError" || error?.name === "TimeoutError") throw new ApiError("REQUEST_ABORTED", error.message || "The request was aborted.", 0);
      throw new ApiError("NETWORK_ERROR", error?.message || "Unable to reach the API.", 0);
    } finally {
      clearTimeout(timer); signal?.removeEventListener("abort", abort);
    }
  }
  return {
    request,
    get: (path, options) => request(path, { ...options, method: "GET" }),
    post: (path, body, options) => request(path, { ...options, method: "POST", body: JSON.stringify(body ?? {}) }),
    put: (path, body, options) => request(path, { ...options, method: "PUT", body: JSON.stringify(body ?? {}) }),
    patch: (path, body, options) => request(path, { ...options, method: "PATCH", body: JSON.stringify(body ?? {}) }),
    delete: (path, options) => request(path, { ...options, method: "DELETE" }),
  };
}

export const apiClient = createApiClient();
export { APP_DATA_MODE };
