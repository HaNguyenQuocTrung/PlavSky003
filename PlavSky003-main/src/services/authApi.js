const API_BASE = import.meta.env.VITE_API_BASE_URL || "";
let authConfigPromise;

async function request(path, body) {
  let response;
  try {
    response = await fetch(`${API_BASE}/api/auth${path}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
  } catch {
    throw new Error("Could not reach the authentication API. Check that the API server is running.");
  }
  const payload = response.status === 204 ? null : await response.json().catch(() => null);
  if (!response.ok) {
    const detail = payload?.error;
    const message = typeof detail === "string" ? detail : detail?.message;
    throw new Error(message || `Sign-in failed (${response.status})`);
  }
  return payload;
}

export async function getAuthConfig() {
  if (!authConfigPromise) {
    authConfigPromise = (async () => {
      let response;
      try {
        response = await fetch(`${API_BASE}/api/auth/config`, { signal: AbortSignal.timeout(8000) });
      } catch {
        throw new Error("Could not reach the authentication API. Check that the API server is running.");
      }
      const config = await response.json().catch(() => null);
      if (!response.ok) throw new Error(`Authentication API configuration failed (HTTP ${response.status}). Check the API proxy and server.`);
      if (!config || typeof config !== "object") throw new Error("Authentication API returned an invalid configuration. Check the API proxy target.");
      return config;
    })().catch((error) => {
      authConfigPromise = undefined;
      throw error;
    });
  }
  return authConfigPromise;
}

export async function loginWithPassword({ email, password, captchaToken }) {
  return request("/login", { email, password, captchaToken });
}

export async function registerWithPassword({ email, full_name, password, captchaToken }) {
  return request("/register", { email, full_name, password, captchaToken, role: "STUDENT" });
}

export async function signInWithGoogle(credential) {
  return request("/google", { credential });
}

export function saveAuthSession(session) {
  if (!session?.accessToken || !session?.refreshToken) return;
  try {
    sessionStorage.setItem("plavsky-auth", JSON.stringify({
      accessToken: session.accessToken,
      refreshToken: session.refreshToken,
      user: session.user,
    }));
  } catch {
    // The in-memory app session can still continue if browser storage is unavailable.
  }
}

export function revokeAuthSession() {
  let session;
  try {
    session = JSON.parse(sessionStorage.getItem("plavsky-auth") || "null");
    sessionStorage.removeItem("plavsky-auth");
  } catch {
    return;
  }
  if (session?.refreshToken) {
    fetch(`${API_BASE}/api/auth/logout`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ refreshToken: session.refreshToken }),
    }).catch(() => {});
  }
}
