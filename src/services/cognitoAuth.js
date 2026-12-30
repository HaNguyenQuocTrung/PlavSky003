import { appConfig, assertAwsConfiguration } from "../config/appMode";

const STORAGE_KEY = "plavsky:cognito-session";
const PKCE_KEY = "plavsky:cognito-pkce";
const endpoint = () => `https://cognito-idp.${appConfig.cognitoRegion}.amazonaws.com/`;
const frontendBaseUrl = () => String(import.meta.env.VITE_FRONTEND_BASE_URL || window.location.origin).trim().replace(/\/+$/, "");
const base64Url = (bytes) => btoa(String.fromCharCode(...new Uint8Array(bytes))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
const randomString = (length = 64) => base64Url(crypto.getRandomValues(new Uint8Array(length))).slice(0, length);
const decodeJwt = (token) => { try { return JSON.parse(atob(token.split(".")[1].replace(/-/g, "+").replace(/_/g, "/"))); } catch { return {}; } };
const readSession = () => { try { return JSON.parse(localStorage.getItem(STORAGE_KEY) || "null"); } catch { return null; } };
const saveSession = (session) => { if (session) localStorage.setItem(STORAGE_KEY, JSON.stringify(session)); else localStorage.removeItem(STORAGE_KEY); };

async function cognitoRequest(target, body) {
  assertAwsConfiguration();
  const response = await fetch(endpoint(), { method: "POST", headers: { "Content-Type": "application/x-amz-json-1.1", "X-Amz-Target": `AWSCognitoIdentityProviderService.${target}` }, body: JSON.stringify(body) });
  const payload = await response.json().catch(() => ({}));
  if (!response.ok) { const error = new Error(payload.message || payload.Message || "Cognito request failed."); error.code = payload.__type?.split("#").pop() || "COGNITO_ERROR"; throw error; }
  return payload;
}

function normalizedSession(tokens, user = null) {
  const idToken = tokens.IdToken || tokens.id_token;
  const accessToken = tokens.AccessToken || tokens.access_token;
  const refreshToken = tokens.RefreshToken || tokens.refresh_token;
  const claims = decodeJwt(idToken || accessToken || "");
  return { idToken, accessToken, refreshToken, expiresAt: Date.now() + Number(tokens.ExpiresIn || 3600) * 1000, user: user || { id: claims.sub, email: claims.email, user_metadata: { name: claims.name || claims.given_name || "", role: null } } };
}

export const getCognitoSession = () => readSession();
export async function signInWithPassword({ email, password }) {
  const result = await cognitoRequest("InitiateAuth", { AuthFlow: "USER_PASSWORD_AUTH", ClientId: appConfig.cognitoClientId, AuthParameters: { USERNAME: email.trim().toLowerCase(), PASSWORD: password } });
  if (result.ChallengeName) { const error = new Error("Additional Cognito authentication challenge is required."); error.code = result.ChallengeName; throw error; }
  const session = normalizedSession(result.AuthenticationResult); saveSession(session); return session;
}
export async function signUp({ email, password, options = {} }) {
  const metadata = options.data || {};
  const result = await cognitoRequest("SignUp", { ClientId: appConfig.cognitoClientId, Username: email.trim().toLowerCase(), Password: password, UserAttributes: [{ Name: "email", Value: email.trim().toLowerCase() }, ...(metadata.name ? [{ Name: "name", Value: metadata.name }] : [])] });
  return { userSub: result.UserSub, userConfirmed: result.UserConfirmed };
}
export async function verifyOtp({ email, token }) {
  await cognitoRequest("ConfirmSignUp", { ClientId: appConfig.cognitoClientId, Username: email.trim().toLowerCase(), ConfirmationCode: token });
  return { confirmed: true };
}
export async function resendOtp(email) { return cognitoRequest("ResendConfirmationCode", { ClientId: appConfig.cognitoClientId, Username: email.trim().toLowerCase() }); }
export async function refreshCognitoSession() {
  const session = readSession(); if (!session?.refreshToken) return null;
  try { const result = await cognitoRequest("InitiateAuth", { AuthFlow: "REFRESH_TOKEN_AUTH", ClientId: appConfig.cognitoClientId, AuthParameters: { REFRESH_TOKEN: session.refreshToken } }); const next = normalizedSession({ ...result.AuthenticationResult, RefreshToken: session.refreshToken }); saveSession(next); return next; }
  catch { saveSession(null); return null; }
}
export async function signOutCognito() {
  const session = readSession();
  if (session?.accessToken) {
    try { await cognitoRequest("GlobalSignOut", { AccessToken: session.accessToken }); } catch { /* Local sign-out must still complete. */ }
  }
  saveSession(null);
  sessionStorage.removeItem(PKCE_KEY);
  const logoutUri = `${frontendBaseUrl()}/login`;
  const logoutUrl = `${appConfig.cognitoDomain}/logout?client_id=${encodeURIComponent(appConfig.cognitoClientId)}&logout_uri=${encodeURIComponent(logoutUri)}`;
  window.location.assign(logoutUrl);
}

export async function startHostedUi(provider = "Google") {
  assertAwsConfiguration();
  const verifier = randomString(64);
  const challenge = base64Url(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(verifier)));
  const state = randomString(32);
  sessionStorage.setItem(PKCE_KEY, JSON.stringify({ verifier, state }));
  const redirect = `${frontendBaseUrl()}/login`;
  const domain = appConfig.cognitoDomain;
  const url = new URL(`${domain}/oauth2/authorize`);
  const params = new URLSearchParams({ client_id: appConfig.cognitoClientId, response_type: "code", scope: "openid email profile", redirect_uri: redirect, identity_provider: provider, code_challenge_method: "S256", code_challenge: challenge, state });
  if (provider === "Google") params.set("prompt", "select_account");
  url.search = params.toString();
  window.location.assign(url.toString());
}
export async function completeHostedUiCallback() {
  const params = new URLSearchParams(window.location.search); const code = params.get("code"); if (!code) return null;
  const saved = JSON.parse(sessionStorage.getItem(PKCE_KEY) || "null");
  if (!saved || params.get("state") !== saved.state) throw new Error("Cognito OAuth state validation failed.");
  const redirect = `${frontendBaseUrl()}/login`;
  const domain = appConfig.cognitoDomain;
  const response = await fetch(`${domain}/oauth2/token`, { method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded" }, body: new URLSearchParams({ grant_type: "authorization_code", client_id: appConfig.cognitoClientId, code, redirect_uri: redirect, code_verifier: saved.verifier }) });
  const tokens = await response.json(); if (!response.ok) throw new Error(tokens.error_description || "Cognito OAuth token exchange failed.");
  const session = normalizedSession(tokens); saveSession(session); sessionStorage.removeItem(PKCE_KEY); window.history.replaceState({}, "", window.location.pathname); return session;
}
