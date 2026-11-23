import { createContext, useContext, useEffect, useMemo, useRef, useState } from "react";
import { createClient } from "@supabase/supabase-js";

const AuthContext = createContext(null);
const supabaseUrl = String(import.meta.env.VITE_SUPABASE_URL || "").trim();
const supabaseAnonKey = String(import.meta.env.VITE_SUPABASE_ANON_KEY || "").trim();
let supabase = null;
if (supabaseUrl && supabaseAnonKey) {
  try {
    supabase = createClient(supabaseUrl, supabaseAnonKey, { auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true } });
  } catch {
    supabase = null;
  }
}
const unavailable = () => ({ data: null, error: new Error("Supabase authentication is not configured for this deployment.") });

export function AuthProvider({ children }) {
  const [session, setSession] = useState(null);
  const authEventReceived = useRef(false);
  useEffect(() => {
    if (!supabase) return undefined;
    let active = true;
    supabase.auth.getSession()
      .then(({ data }) => { if (active && !authEventReceived.current) setSession(data.session); })
      .catch(() => { if (active && !authEventReceived.current) setSession(null); });
    const { data } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      authEventReceived.current = true;
      setSession(nextSession);
    });
    return () => { active = false; data.subscription.unsubscribe(); };
  }, []);
  const value = useMemo(() => ({
    configured: Boolean(supabase),
    session,
    signInWithGoogle: () => supabase
      ? supabase.auth.signInWithOAuth({ provider: "google", options: { redirectTo: `${window.location.origin}/login` } })
      : Promise.resolve(unavailable()),
    signInWithPassword: (credentials) => supabase ? supabase.auth.signInWithPassword(credentials) : Promise.resolve(unavailable()),
    signOut: async () => {
      if (!supabase) { setSession(null); return { error: null }; }
      try { return await supabase.auth.signOut(); }
      finally { setSession(null); }
    },
    signUp: (credentials) => supabase ? supabase.auth.signUp(credentials) : Promise.resolve(unavailable()),
    verifyOtp: (credentials) => supabase ? supabase.auth.verifyOtp(credentials) : Promise.resolve(unavailable()),
    resendOtp: (email) => supabase ? supabase.auth.resend({ type: "signup", email }) : Promise.resolve(unavailable()),
  }), [session]);
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const value = useContext(AuthContext);
  if (!value) throw new Error("useAuth must be used within AuthProvider");
  return value;
}
