import { useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useDemo } from "../context/DemoContext";
import { useGoals } from "../context/GoalsContext";
import { useSettings } from "../context/SettingsContext";
import { useAuth } from "../context/AuthContext";

function makePreviewCodes() {
  const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  const random = new Uint8Array(32);
  if (globalThis.crypto?.getRandomValues) globalThis.crypto.getRandomValues(random);
  else random.forEach((_, index) => { random[index] = Math.floor(Math.random() * 256); });
  return Array.from({ length: 8 }, (_, index) =>
    Array.from(random.slice(index * 4, index * 4 + 4), (byte) => alphabet[byte % alphabet.length]).join(""),
  );
}

function DemoLabel({ label }) {
  return <span className="settings-demo-label">{label}</span>;
}

export function SettingsDrawer({ open, onClose }) {
  const { state, resetDemoWorkspace, logout } = useDemo();
  const { clearGoals } = useGoals();
  const { preferences, setLanguage, setTheme, storageError, t } = useSettings();
  const { signOut } = useAuth();
  const navigate = useNavigate();
  const dialogRef = useRef(null);
  const firstFieldRef = useRef(null);
  const composingRef = useRef(false);
  const [passwords, setPasswords] = useState({ current: "", next: "", confirm: "" });
  const [passwordMessage, setPasswordMessage] = useState("");
  const [preferenceMessage, setPreferenceMessage] = useState("");
  const [twoStepEnabled, setTwoStepEnabled] = useState(false);
  const [authenticator, setAuthenticator] = useState(null);
  const [backupCodes, setBackupCodes] = useState([]);
  const [resetConfirm, setResetConfirm] = useState(false);
  const [sessionStartedAt] = useState(() => new Date());
  const saveLanguage = (language) => { setLanguage(language); setPreferenceMessage(language === "VI" ? "Đã lưu cài đặt." : "Settings saved."); };
  const saveTheme = (theme) => { setTheme(theme); setPreferenceMessage(preferences.language === "VI" ? "Đã lưu cài đặt." : "Settings saved."); };

  useEffect(() => {
    if (!open) return undefined;
    const previousFocus = document.activeElement;
    firstFieldRef.current?.focus({ preventScroll: true });
    const onKeyDown = (event) => {
      if (event.key === "Escape") {
        event.stopPropagation();
        onClose();
      }
      if (event.key === "Tab" && dialogRef.current) {
        const items = [...dialogRef.current.querySelectorAll('button:not(:disabled), input:not(:disabled), select:not(:disabled), [tabindex="0"]')];
        if (!items.length) return;
        const first = items[0];
        const last = items[items.length - 1];
        if (event.shiftKey && document.activeElement === first) {
          event.preventDefault();
          last.focus({ preventScroll: true });
        } else if (!event.shiftKey && document.activeElement === last) {
          event.preventDefault();
          first.focus({ preventScroll: true });
        }
      }
    };
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("keydown", onKeyDown);
      previousFocus?.focus?.({ preventScroll: true });
      setPasswords({ current: "", next: "", confirm: "" });
      setAuthenticator(null);
      setBackupCodes([]);
      setTwoStepEnabled(false);
    };
  }, [open, onClose]);

  if (!open) return null;

  const profile = state.profile || {};
  const roleLabel = ({ Student: t("students"), Teacher: t("teacherWorkspace"), Parent: t("parentWorkspace"), Admin: t("adminWorkspace") })[profile.role] || t("students");
  const initials = (profile.name || "?").split(/\s+/).map((part) => part[0]).slice(0, 2).join("");
  const onCompositionStart = () => { composingRef.current = true; };
  const onCompositionEnd = () => {
    queueMicrotask(() => { composingRef.current = false; });
  };
  const onImeKeyDown = (event) => {
    if (event.key === "Enter" && (event.nativeEvent.isComposing || composingRef.current || event.nativeEvent.keyCode === 229)) {
      event.preventDefault();
    }
  };
  const updatePassword = (field, value) => {
    setPasswords((current) => ({ ...current, [field]: value }));
    setPasswordMessage("");
  };
  const previewPasswordChange = (event) => {
    event.preventDefault();
    if (!passwords.current) return setPasswordMessage(t("passwordEnterCurrent"));
    if (passwords.next.length < 12) return setPasswordMessage(t("passwordLength"));
    if (!/[a-z]/.test(passwords.next) || !/[A-Z]/.test(passwords.next) || !/\d/.test(passwords.next))
      return setPasswordMessage(t("passwordComplexity"));
    if (passwords.next !== passwords.confirm) return setPasswordMessage(t("passwordMismatch"));
    setPasswordMessage(t("passwordPreviewDone"));
    setPasswords({ current: "", next: "", confirm: "" });
  };
  const toggleTwoStep = (enabled) => {
    setTwoStepEnabled(enabled);
    if (enabled) {
      const bytes = new Uint8Array(20);
      if (globalThis.crypto?.getRandomValues) globalThis.crypto.getRandomValues(bytes);
      else bytes.forEach((_, index) => { bytes[index] = Math.floor(Math.random() * 256); });
      setAuthenticator({ secret: Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0")).join("").toUpperCase() });
      setBackupCodes(makePreviewCodes());
    } else {
      setAuthenticator(null);
      setBackupCodes([]);
    }
  };
  const confirmReset = async () => {
    try { await signOut(); } catch { /* The local demo workspace can still be reset. */ }
    clearGoals();
    resetDemoWorkspace();
    setResetConfirm(false);
    onClose();
    navigate("/login", { replace: true });
  };
  const handleSignOut = async () => {
    try { await signOut(); } catch { /* Clear the local workspace even if the provider is unreachable. */ }
    logout();
    onClose();
    navigate("/login", { replace: true });
  };

  return (
    <div className="settings-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}>
      <section className="settings-dialog" role="dialog" aria-modal="true" aria-labelledby="settings-title" ref={dialogRef}>
        <header className="settings-header">
          <div><span className="settings-eyebrow">PLAVSKY WORKSPACE</span><h2 id="settings-title">{t("settingsTitle")}</h2><p>{t("settingsDescription")}</p></div>
          <button type="button" className="settings-close" onClick={onClose} aria-label={t("closeSettings")}>×</button>
        </header>

        <div className="settings-content">
          <section className="settings-section">
            <div className="settings-section-heading"><div><h3>{t("language")}</h3><p>{t("languageDescription")}</p></div></div>
            <div className="settings-choice-row" role="group" aria-label={t("languageGroup")}>
              <button type="button" aria-pressed={preferences.language === "VI"} className={preferences.language === "VI" ? "is-selected" : ""} onClick={() => saveLanguage("VI")}>Tiếng Việt <small>VI</small></button>
              <button type="button" aria-pressed={preferences.language === "EN"} className={preferences.language === "EN" ? "is-selected" : ""} onClick={() => saveLanguage("EN")}>English <small>EN</small></button>
            </div>
          </section>

          <section className="settings-section">
            <div className="settings-section-heading"><div><h3>{t("appearance")}</h3><p>{t("appearanceDescription")}</p></div></div>
            <div className="settings-choice-row settings-theme-choices" role="group" aria-label={t("appearanceGroup")}>
              {[ ["dark", t("themeDark")], ["light", t("themeLight")], ["auto", t("themeAuto")] ].map(([value, label]) => <button key={value} type="button" aria-pressed={preferences.theme === value} className={preferences.theme === value ? "is-selected" : ""} onClick={() => saveTheme(value)}>{label}</button>)}
            </div>
            {preferenceMessage && <p className="settings-feedback" role="status" aria-live="polite">{preferenceMessage}</p>}
          </section>

          <section className="settings-section">
            <div className="settings-section-heading"><div><h3>{t("account")}</h3><p>{t("accountDescription")}</p></div></div>
            <div className="settings-account-card">
              <span className="settings-avatar" aria-hidden="true">{initials}</span>
              <div><strong>{profile.name || t("demoAccountFallback")}</strong><span>{profile.email || t("noEmail")}</span></div>
              <span className="settings-role">{roleLabel}</span>
            </div>
            <dl className="settings-account-details">
              <div><dt>{t("accountId")}</dt><dd>{profile.id || t("notAssigned")}</dd></div>
              {profile.studentId && <div><dt>{t("studentId")}</dt><dd>{profile.studentId}</dd></div>}
            </dl>
          </section>

          <section className="settings-section">
            <div className="settings-section-heading"><div><h3>{t("changePassword")}</h3><p>{t("passwordDescription")}</p></div><DemoLabel label={t("demoPreview")} /></div>
            <form className="settings-form" onSubmit={previewPasswordChange}>
              <label>{t("currentPassword")}<input ref={firstFieldRef} type="password" autoComplete="current-password" value={passwords.current} onChange={(event) => updatePassword("current", event.target.value)} onCompositionStart={onCompositionStart} onCompositionEnd={onCompositionEnd} onKeyDown={onImeKeyDown} /></label>
              <label>{t("newPassword")}<input type="password" autoComplete="new-password" value={passwords.next} onChange={(event) => updatePassword("next", event.target.value)} onCompositionStart={onCompositionStart} onCompositionEnd={onCompositionEnd} onKeyDown={onImeKeyDown} /></label>
              <label>{t("confirmPassword")}<input type="password" autoComplete="new-password" value={passwords.confirm} onChange={(event) => updatePassword("confirm", event.target.value)} onCompositionStart={onCompositionStart} onCompositionEnd={onCompositionEnd} onKeyDown={onImeKeyDown} /></label>
              <button className="settings-primary" type="submit">{t("previewPasswordButton")}</button>
              {passwordMessage && <p className="settings-feedback" role="status" aria-live="polite">{passwordMessage}</p>}
            </form>
          </section>

          <section className="settings-section">
            <div className="settings-section-heading"><div><h3>{t("twoStep")}</h3><p>{t("twoStepDescription")}</p></div><DemoLabel label={t("demoPreview")} /></div>
            <label className="settings-toggle-row"><span><strong>{twoStepEnabled ? t("previewEnabled") : t("previewDisabled")}</strong><small>{t("previewSwitchNote")}</small></span><input type="checkbox" checked={twoStepEnabled} onChange={(event) => toggleTwoStep(event.target.checked)} /></label>
            {authenticator && <div className="settings-preview-panel"><strong>{t("previewSecret")}</strong><code>{authenticator.secret}</code><strong>{t("backupCodes")}</strong><div className="settings-backup-codes">{backupCodes.map((code) => <code key={code}>{code}</code>)}</div><small>{t("previewOnly")}</small></div>}
          </section>

          <section className="settings-section">
            <div className="settings-section-heading"><div><h3>{t("session")}</h3><p>{t("sessionDescription")}</p></div><DemoLabel label={t("demoPreview")} /></div>
            <div className="settings-session-card"><span className="settings-session-indicator" /><div><strong>{t("currentSession")}</strong><span>{t("sessionStarted")} {sessionStartedAt.toLocaleString()}</span><span>{globalThis.navigator?.userAgent?.split(" ").slice(-2).join(" ") || t("browserSession")}</span></div><span className="settings-session-status">{t("current")}</span></div>
            <p className="settings-note">{t("sessionNote")}</p>
            <div className="settings-actions"><button type="button" className="settings-secondary" onClick={handleSignOut}>{t("signOut")}</button></div>
          </section>

          <section className="settings-section settings-danger-zone">
            <div className="settings-section-heading"><div><h3>{t("resetWorkspace")}</h3><p>{t("resetDescription")}</p></div></div>
            {!resetConfirm ? <button type="button" className="settings-danger-button" onClick={() => setResetConfirm(true)}>{t("resetButton")}</button> : <div className="settings-reset-confirm"><strong>{t("resetQuestion")}</strong><p>{t("resetExplanation")}</p><div><button type="button" className="settings-secondary" onClick={() => setResetConfirm(false)}>{t("cancel")}</button><button type="button" className="settings-danger-button" onClick={confirmReset}>{t("confirmReset")}</button></div></div>}
          </section>
          {storageError && <p className="settings-feedback" role="status">{t("preferenceStorageError")}</p>}
        </div>
        <footer className="settings-footer"><span>PlavSky · {t("demoWorkspace")}</span><button type="button" className="settings-secondary" onClick={onClose}>{t("done")}</button></footer>
      </section>
    </div>
  );
}
