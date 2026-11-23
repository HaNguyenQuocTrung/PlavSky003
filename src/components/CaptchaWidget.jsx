import { useEffect, useState } from "react";
import { createCaptchaChallenge, validateCaptchaAnswer } from "../domain/authDomain";
import { getAuthConfig } from "../services/authApi";

const fallbackSiteKey = import.meta.env.VITE_CAPTCHA_SITE_KEY;

export function CaptchaWidget({ language = "EN", onChange, resetSignal = 0 }) {
  const [challenge, setChallenge] = useState(createCaptchaChallenge);
  const [siteKey, setSiteKey] = useState(fallbackSiteKey || "");
  const [answer, setAnswer] = useState("");
  const [token, setToken] = useState("");
  const [providerReady, setProviderReady] = useState(false);
  const vi = language === "VI";
  useEffect(() => {
    let active = true;
    getAuthConfig().then((config) => { if (active) setSiteKey(config.turnstileSiteKey || fallbackSiteKey || ""); }).catch(() => { if (active) setSiteKey(fallbackSiteKey || ""); });
    return () => { active = false; };
  }, []);
  useEffect(() => {
    if (!siteKey) return undefined;
    const script = document.createElement("script");
    script.src = "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit";
    script.async = true;
    script.defer = true;
    script.onload = () => setProviderReady(true);
    document.head.appendChild(script);
    return () => { script.remove(); };
  }, [siteKey]);
  useEffect(() => {
    if (!siteKey || !providerReady || !window.turnstile) return undefined;
    const container = document.getElementById("plavsky-turnstile");
    if (!container) return undefined;
    const widgetId = window.turnstile.render(container, { sitekey: siteKey, callback: (value) => setToken(value), "expired-callback": () => setToken(""), "error-callback": () => setToken("") });
    container.dataset.widgetId = widgetId;
    return () => { delete container.dataset.widgetId; window.turnstile?.remove(widgetId); };
  }, [providerReady]);
  useEffect(() => {
    if (!resetSignal || !window.turnstile) return;
    const container = document.getElementById("plavsky-turnstile");
    const widgetId = container?.dataset.widgetId;
    if (widgetId) window.turnstile.reset(widgetId);
  }, [resetSignal]);
  useEffect(() => { onChange?.(siteKey ? token : validateCaptchaAnswer(challenge, answer)); }, [challenge, answer, token, onChange]);
  const refresh = () => { setChallenge(createCaptchaChallenge()); setAnswer(""); };
  return siteKey ? (
    <div className="captcha-widget"><span>{vi ? "Xác minh bảo mật" : "Security verification"}</span><div id="plavsky-turnstile" />{!providerReady && <small>{vi ? "Đang tải CAPTCHA…" : "Loading CAPTCHA…"}</small>}</div>
  ) : (
    <div className="captcha-widget">
      <label htmlFor="captcha-answer">{vi ? "Xác minh: giải phép tính" : "Verify: solve the challenge"} <strong>{challenge.prompt} = ?</strong></label>
      <div className="captcha-controls"><input id="captcha-answer" inputMode="numeric" autoComplete="off" value={answer} onChange={(event) => setAnswer(event.target.value)} placeholder={vi ? "Nhập kết quả" : "Enter answer"} /><button type="button" onClick={refresh} aria-label={vi ? "Tạo câu hỏi mới" : "Refresh challenge"}>↻</button></div>
      <small>{vi ? "Hoàn thành CAPTCHA để tiếp tục." : "Complete the challenge to continue."}</small>
    </div>
  );
}
