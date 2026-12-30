import { createContext, useContext, useEffect, useMemo, useState } from "react";
import { createClient } from "@supabase/supabase-js";
import { IS_AWS_MODE, validateAwsConfiguration } from "../config/appMode";
import { apiClient, setApiSessionProvider, setApiTokenRefreshHandler } from "../services/apiClient";
import { completeHostedUiCallback, getCognitoSession, refreshCognitoSession, resendOtp as cognitoResendOtp, signInWithPassword as cognitoSignIn, signOutCognito, signUp as cognitoSignUp, startHostedUi, verifyOtp as cognitoVerifyOtp } from "../services/cognitoAuth";

const AuthContext = createContext(null);
const supabaseUrl = String(import.meta.env.VITE_SUPABASE_URL || "").trim();
const supabaseAnonKey = String(import.meta.env.VITE_SUPABASE_ANON_KEY || "").trim();
let supabase = null;
if (!IS_AWS_MODE && supabaseUrl && supabaseAnonKey) {
  try { supabase = createClient(supabaseUrl, supabaseAnonKey, { auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true } }); } catch { supabase = null; }
}
const unavailable = () => ({ data: null, error: new Error("Authentication is not configured for this deployment.") });
const awsError = (error) => ({ data: null, error: Object.assign(error, { code: error.code || "COGNITO_ERROR" }) });

export async function loadAuthoritativeProfile(client = apiClient) {
  const response = await client.get("/api/v1/users/me");
  const account = response.data;
  if (!account?.cognitoSub || !account?.role || !account?.email) throw new Error("The API returned an incomplete authoritative account profile.");
  return { id: account.cognitoSub, email: account.email, user_metadata: { name: account.displayName || account.email.split("@")[0], role: account.role }, profile: account };
}

export async function activateParentAccount(client = apiClient, studentId = "") {
  const activated = await client.post("/api/v1/users/me/activate-parent", {});
  let connectionError = null;
  const normalizedStudentId = String(studentId || "").trim().toUpperCase();
  if (normalizedStudentId) {
    try { await client.post("/api/v1/parent/connections/request", { studentId: normalizedStudentId }); }
    catch (error) { connectionError = error.message || "The Student connection request could not be sent."; }
  }
  return { ...activated.data, connectionError };
}

export function AuthProvider({ children }) {
  const [session, setSession] = useState(null);
  const [profile, setProfile] = useState(null);
  const [authError, setAuthError] = useState(null);
  const [authLoading, setAuthLoading] = useState(IS_AWS_MODE);
  const configurationErrors = validateAwsConfiguration();
  useEffect(() => {
    if (IS_AWS_MODE) {
      if (configurationErrors.length) { setAuthError(new Error(`AWS authentication configuration missing: ${configurationErrors.join(", ")}. Supabase fallback is disabled.`)); setAuthLoading(false); return undefined; }
      let active = true;
      setApiSessionProvider(getCognitoSession);
      setApiTokenRefreshHandler(refreshCognitoSession);
      (async () => {
        try {
          let current = await completeHostedUiCallback();
          current ||= getCognitoSession();
          if (current && current.expiresAt < Date.now() + 30_000) current = await refreshCognitoSession();
          if (current) {
            const authoritative = await loadAuthoritativeProfile();
            if (active) { const hydrated = { ...current, user: authoritative }; setSession(hydrated); setProfile(authoritative.profile); }
          }
        } catch (error) { await signOutCognito(); if (active) setAuthError(error); }
        finally { if (active) setAuthLoading(false); }
      })();
      return () => { active = false; };
    }
    if (!supabase) { setAuthLoading(false); return undefined; }
    let active = true; let authEventReceived = false;
    supabase.auth.getSession().then(({ data }) => { if (active && !authEventReceived) setSession(data.session); }).catch(() => { if (active && !authEventReceived) setSession(null); });
    const { data } = supabase.auth.onAuthStateChange((_event, nextSession) => { authEventReceived = true; setSession(nextSession); });
    return () => { active = false; data.subscription.unsubscribe(); };
  }, []);

  const value = useMemo(() => {
    if (IS_AWS_MODE) return {
      // AWS mode is always considered an external auth deployment, even when misconfigured;
      // never let the UI fall through to local demo credentials.
      configured: true, session, profile, authLoading, authError,
      refreshProfile: async () => { const user = await loadAuthoritativeProfile(); setProfile(user.profile); setSession((current) => current ? { ...current, user } : current); return user.profile; },
      activateParent: async (studentId) => {
        const activated = await activateParentAccount(apiClient, studentId);
        const user = await loadAuthoritativeProfile();
        setProfile(user.profile); setSession((current) => current ? { ...current, user } : current);
        return activated;
      },
      signInWithGoogle: async () => { try { await startHostedUi("Google"); return { data: null, error: null }; } catch (error) { return awsError(error); } },
      signInWithPassword: async (credentials) => { try { const next = await cognitoSignIn(credentials); const user = await loadAuthoritativeProfile(); const hydrated = { ...next, user }; setSession(hydrated); setProfile(user.profile); setAuthError(null); return { data: { user }, error: null }; } catch (error) { return awsError(error); } },
      signUp: async (credentials) => { try { return { data: await cognitoSignUp(credentials), error: null }; } catch (error) { return awsError(error); } },
      verifyOtp: async (credentials) => { try { const data = await cognitoVerifyOtp(credentials); return { data, error: null }; } catch (error) { return awsError(error); } },
      resendOtp: async (email) => { try { return { data: await cognitoResendOtp(email), error: null }; } catch (error) { return awsError(error); } },
      signOut: async () => { await signOutCognito(); setSession(null); setProfile(null); setAuthError(null); return { error: null }; },
    };
    return {
      configured: Boolean(supabase), session, profile: null, authLoading, authError: null,
      refreshProfile: async () => null,
      signInWithGoogle: () => supabase ? supabase.auth.signInWithOAuth({ provider: "google", options: { redirectTo: `${window.location.origin}/login` } }) : Promise.resolve(unavailable()),
      signInWithPassword: (credentials) => supabase ? supabase.auth.signInWithPassword(credentials) : Promise.resolve(unavailable()),
      signOut: async () => { if (!supabase) { setSession(null); return { error: null }; } try { return await supabase.auth.signOut(); } finally { setSession(null); } },
      signUp: (credentials) => supabase ? supabase.auth.signUp(credentials) : Promise.resolve(unavailable()),
      verifyOtp: (credentials) => supabase ? supabase.auth.verifyOtp(credentials) : Promise.resolve(unavailable()),
      resendOtp: (email) => supabase ? supabase.auth.resend({ type: "signup", email }) : Promise.resolve(unavailable()),
    };
  }, [session, profile, authLoading, authError, configurationErrors.join("|")]);
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() { const value = useContext(AuthContext); if (!value) throw new Error("useAuth must be used within AuthProvider"); return value; }
