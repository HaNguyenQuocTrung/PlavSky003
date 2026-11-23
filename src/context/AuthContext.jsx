import { createContext, useContext, useEffect, useMemo, useState } from "react";
import { createClient } from "@supabase/supabase-js";
import { revokeAuthSession } from "../services/authApi";

const AuthContext = createContext(null);
const supabaseUrl = import.meta.env.VITE_SUPABASE_URL;
const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY;
const supabase = supabaseUrl && supabaseAnonKey
  ? createClient(supabaseUrl, supabaseAnonKey, { auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true } })
  : null;

export function AuthProvider({ children }) {
  const [session, setSession] = useState(null);
  useEffect(() => {
    if (!supabase) return undefined;
    let active = true;
    supabase.auth.getSession().then(({ data }) => { if (active) setSession(data.session); }).catch(() => { if (active) setSession(null); });
    const { data } = supabase.auth.onAuthStateChange((_event, nextSession) => setSession(nextSession));
    return () => { active = false; data.subscription.unsubscribe(); };
  }, []);
  const value = useMemo(() => ({
    configured: Boolean(supabase), session,
    signInWithGoogle: () => supabase.auth.signInWithOAuth({ provider: "google", options: { redirectTo: `${window.location.origin}/login` } }),
    signInWithPassword: (credentials) => supabase.auth.signInWithPassword(credentials),
    signOut: async () => {
      try { revokeAuthSession(); return supabase ? await supabase.auth.signOut() : { error: null }; }
      finally { setSession(null); }
    },
    signUp: (credentials) => supabase.auth.signUp(credentials),
    verifyOtp: (credentials) => supabase.auth.verifyOtp(credentials),
    resendOtp: (email) => supabase.auth.resend({ type: "signup", email }),
    verifyCaptcha: (token) => supabase.functions.invoke("verify-captcha", { body: { token } }),
  }), [session]);
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const value = useContext(AuthContext);
  if (!value) throw new Error("useAuth must be used within AuthProvider");
  return value;
}
