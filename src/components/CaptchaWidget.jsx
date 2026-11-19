import { useEffect, useState } from "react";
import { createCaptchaChallenge, validateCaptchaAnswer } from "../domain/authDomain";

const siteKey = import.meta.env.VITE_CAPTCHA_SITE_KEY;

export function CaptchaWidget({ language = "EN", onChange }) {
  const [challenge, setChallenge] = useState(createCaptchaChallenge);
  const [answer, setAnswer] = useState("");
  const [token, setToken] = useState("");
  const [providerReady, setProviderReady] = useState(false);
  const vi = language === "VI";
  useEffect(() => {
    if (!siteKey) return undefined;
    const script = document.createElement("script");
    script.src = "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit";
    script.async = true;
    script.defer = true;
    script.onload = () => setProviderReady(true);
    document.head.appendChild(script);
    return () => { script.remove(); };
  }, []);
  useEffect(() => {
    if (!siteKey || !providerReady || !window.turnstile) return undefined;
    const container = document.getElementById("plavsky-turnstile");
    if (!container) return undefined;
    const widgetId = window.turnstile.render(container, { sitekey: siteKey, callback: (value) => setToken(value), "expired-callback": () => setToken(""), "error-callback": () => setToken("") });
    return () => window.turnstile?.remove(widgetId);
  }, [providerReady]);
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
