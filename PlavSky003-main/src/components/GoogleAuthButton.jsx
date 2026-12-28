import { useEffect, useRef, useState } from "react";
import { getAuthConfig, signInWithGoogle } from "../services/authApi";

let googleSdkPromise;

function loadGoogleSdk() {
  if (window.google?.accounts?.id) return Promise.resolve();
  if (googleSdkPromise) return googleSdkPromise;
  googleSdkPromise = new Promise((resolve, reject) => {
    const script = document.getElementById("google-identity-services") || document.createElement("script");
    const onLoad = () => window.google?.accounts?.id
      ? resolve()
      : reject(new Error("Google sign-in loaded without its identity service."));
    const onError = () => reject(new Error("Google sign-in could not load. Check your network and try again."));
    script.addEventListener("load", onLoad, { once: true });
    script.addEventListener("error", onError, { once: true });
    if (!script.id) {
      script.id = "google-identity-services";
      script.src = "https://accounts.google.com/gsi/client";
      script.async = true;
      script.defer = true;
      document.head.appendChild(script);
    }
  }).catch((error) => {
    googleSdkPromise = undefined;
    document.getElementById("google-identity-services")?.remove();
    throw error;
  });
  return googleSdkPromise;
}

export default function GoogleAuthButton({ register, onAuthenticated, onError }) {
  const buttonRef = useRef(null);
  const onAuthenticatedRef = useRef(onAuthenticated);
  const onErrorRef = useRef(onError);
  const [clientId, setClientId] = useState("");
  const [configError, setConfigError] = useState("");
  const [configLoaded, setConfigLoaded] = useState(false);
  const [sdkReady, setSdkReady] = useState(false);
  const [sdkError, setSdkError] = useState("");

  onAuthenticatedRef.current = onAuthenticated;
  onErrorRef.current = onError;

  useEffect(() => {
    let active = true;
    getAuthConfig()
      .then((config) => {
        if (active) {
          setClientId(config.googleClientId || "");
          setConfigLoaded(true);
        }
      })
      .catch((error) => {
        if (active) {
          setConfigError(error.message);
          setConfigLoaded(true);
        }
      });
    return () => { active = false; };
  }, []);

  useEffect(() => {
    if (!clientId || !buttonRef.current) return undefined;
    let active = true;
    setSdkError("");
    setSdkReady(false);
    loadGoogleSdk()
      .then(() => {
        if (!active || !window.google?.accounts?.id) return;
        window.__plavskyGoogleCredentialHandler = async (response) => {
          try {
            const session = await signInWithGoogle(response.credential);
            onAuthenticatedRef.current(session);
          } catch (error) {
            onErrorRef.current(error.message);
          }
        };
        if (window.__plavskyGoogleClientId !== clientId) {
          window.google.accounts.id.initialize({
            client_id: clientId,
            callback: (response) => window.__plavskyGoogleCredentialHandler?.(response),
          });
          window.__plavskyGoogleClientId = clientId;
        }
        buttonRef.current.replaceChildren();
        window.google.accounts.id.renderButton(buttonRef.current, {
          type: "standard",
          theme: "outline",
          size: "large",
          shape: "pill",
          logo_alignment: "left",
          text: register ? "signup_with" : "signin_with",
          width: Math.min(320, buttonRef.current.clientWidth || 320),
        });
        setSdkReady(true);
      })
      .catch((error) => {
        if (active) {
          setSdkError(error.message);
          onErrorRef.current(error.message);
        }
      });
    return () => { active = false; };
  }, [clientId, register]);

  if (configError) return <small>{configError}</small>;
  if (!clientId) return configLoaded ? <small>Google sign-in is not configured in the authentication API.</small> : <small>Loading Google sign-in…</small>;
  return (
    <div className="google-button-wrap">
      <div className="google-button-slot" ref={buttonRef} />
      {!sdkReady && !sdkError && <small>Loading Google sign-in…</small>}
      {sdkError && <small className="google-auth-error">{sdkError}</small>}
    </div>
  );
}
