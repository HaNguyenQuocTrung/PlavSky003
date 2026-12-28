import { useEffect, useRef, useState } from "react";
import { useLocation } from "react-router-dom";
import { useDemo } from "../context/DemoContext";
import { useSettings } from "../context/SettingsContext";

const categories = [
  "Bug Report",
  "Feature Request",
  "UI/UX Improvement",
  "Content Issue",
  "Other",
];

export function GlobalFeedback({ open: controlledOpen, onOpenChange }) {
  const { state, submitFeedback, persistenceStatus, persistenceError } = useDemo();
  const { t } = useSettings();
  const location = useLocation();
  const [internalOpen, setInternalOpen] = useState(false);
  const open = controlledOpen ?? internalOpen;
  const setOpen = onOpenChange ?? setInternalOpen;
  const [category, setCategory] = useState("");
  const [subject, setSubject] = useState("");
  const [description, setDescription] = useState("");
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const submissionGuard = useRef(false);
  const rootRef = useRef(null);

  useEffect(() => {
    if (!open) return undefined;
    const closeOutside = (event) => {
      if (rootRef.current && !rootRef.current.contains(event.target)) setOpen(false);
    };
    const closeEscape = (event) => { if (event.key === "Escape") setOpen(false); };
    document.addEventListener("pointerdown", closeOutside);
    document.addEventListener("mousedown", closeOutside);
    document.addEventListener("keydown", closeEscape);
    return () => {
      document.removeEventListener("pointerdown", closeOutside);
      document.removeEventListener("mousedown", closeOutside);
      document.removeEventListener("keydown", closeEscape);
    };
  }, [open, setOpen]);

  const submit = async (event) => {
    event.preventDefault();
    if (submitting || submissionGuard.current) return;
    setError("");
    setSuccess("");
    if (!category || !subject.trim() || !description.trim()) {
      setError(t("feedbackRequired"));
      return;
    }
    submissionGuard.current = true;
    setSubmitting(true);
    let result;
    try {
      result = await submitFeedback({
        category,
        subject,
        description,
        route: `${location.pathname}${location.search}${location.hash}`,
      });
    } catch (requestError) {
      result = { error: requestError.message || t("feedbackUnavailable") };
    } finally { setSubmitting(false); }
    if (result.error) {
      submissionGuard.current = false;
      setError(result.error);
      return;
    }
    setCategory("");
    setSubject("");
    setDescription("");
    setSuccess(t("feedbackThanks"));
  };

  return (
    <div className="global-feedback" ref={rootRef}>
      {open && (
        <section
          id="global-feedback-panel"
          className="global-feedback-panel card"
          role="dialog"
          aria-modal="false"
          aria-labelledby="global-feedback-title"
        >
          <div className="global-feedback-heading">
            <div>
              <span className="eyebrow">{t("feedbackEyebrow")}</span>
              <h2 id="global-feedback-title">{t("shareFeedback")}</h2>
            </div>
            <button
              type="button"
              className="global-feedback-close"
              aria-label={t("closeFeedback")}
              onClick={() => setOpen(false)}
            >
              ×
            </button>
          </div>
          <p className="muted">
            {t("feedbackLocal")}
            {state.authenticated &&
              ` ${t("Submitted as", "Gửi bởi")} ${state.profile.email} (${state.profile.role || "Student"}).`}
          </p>
          <form onSubmit={submit} noValidate>
            <label>
              {t("category")}
              <select
                autoFocus
                value={category}
                onChange={(event) => {
                  submissionGuard.current = false;
                  setCategory(event.target.value);
                }}
                required
              >
                <option value="">{t("chooseCategory")}</option>
                {categories.map((item) => (
                  <option key={item} value={item}>{t(({ "Bug Report": "bugReport", "Feature Request": "featureRequest", "UI/UX Improvement": "uiImprovement", "Content Issue": "contentIssue", Other: "other" })[item])}</option>
                ))}
              </select>
            </label>
            <label>
              {t("subject")}
              <input
                value={subject}
                onChange={(event) => {
                  submissionGuard.current = false;
                  setSubject(event.target.value);
                }}
                maxLength={160}
                required
              />
            </label>
            <label>
              {t("description")}
              <textarea
                value={description}
                onChange={(event) => {
                  submissionGuard.current = false;
                  setDescription(event.target.value);
                }}
                maxLength={5000}
                rows={5}
                required
              />
            </label>
            {error && <p className="form-error" role="alert">{error}</p>}
            {success && (
              <p className="form-success" role="status">{success}</p>
            )}
            {persistenceStatus !== "ready" && (
              <p className="form-error" role="alert">
                {t("Local storage is not ready.", "Bộ nhớ cục bộ chưa sẵn sàng.")}{" "}
                {persistenceError
                  ? `${t("Feedback storage error:", "Lỗi lưu phản hồi:")} ${persistenceError.message || persistenceError}`
                  : t("Feedback cannot be submitted yet.", "Chưa thể gửi phản hồi.")}
              </p>
            )}
            <button
              className="button primary"
              type="submit"
              disabled={submitting || persistenceStatus !== "ready"}
            >
              {submitting ? t("saving") : t("submitFeedback")}
            </button>
          </form>
        </section>
      )}
      <button
        type="button"
        className="global-feedback-trigger"
        aria-label={t("feedbackButton")}
        aria-expanded={open}
        aria-controls={open ? "global-feedback-panel" : undefined}
        onClick={() => {
          setOpen((current) => !current);
          setError("");
          setSuccess("");
        }}
      >
        <span aria-hidden="true">✦</span><span className="global-feedback-label">{t("feedbackButton")}</span>
      </button>
    </div>
  );
}
