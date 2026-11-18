import { useRef, useState } from "react";
import { useLocation } from "react-router-dom";
import { useDemo } from "../context/DemoContext";

const categories = [
  "Bug Report",
  "Feature Request",
  "UI/UX Improvement",
  "Content Issue",
  "Other",
];

export function GlobalFeedback({ open: controlledOpen, onOpenChange }) {
  const { state, submitFeedback, persistenceStatus, persistenceError } = useDemo();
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

  const submit = (event) => {
    event.preventDefault();
    if (submitting || submissionGuard.current) return;
    setError("");
    setSuccess("");
    if (!category || !subject.trim() || !description.trim()) {
      setError("Choose a category and complete the subject and description.");
      return;
    }
    submissionGuard.current = true;
    setSubmitting(true);
    const result = submitFeedback({
      category,
      subject,
      description,
      route: `${location.pathname}${location.search}${location.hash}`,
    });
    setSubmitting(false);
    if (result.error) {
      submissionGuard.current = false;
      setError(result.error);
      return;
    }
    setCategory("");
    setSubject("");
    setDescription("");
    setSuccess("Thank you. Your feedback has been saved in this browser.");
  };

  return (
    <div className="global-feedback">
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
              <span className="eyebrow">HELP US IMPROVE</span>
              <h2 id="global-feedback-title">Share feedback</h2>
            </div>
            <button
              type="button"
              className="global-feedback-close"
              aria-label="Close feedback form"
              onClick={() => setOpen(false)}
            >
              ×
            </button>
          </div>
          <p className="muted">
            Saved locally in this browser. Sign-in is not required.
            {state.authenticated &&
              ` Submitted as ${state.profile.email} (${state.profile.role || "Student"}).`}
          </p>
          <form onSubmit={submit} noValidate>
            <label>
              Category
              <select
                autoFocus
                value={category}
                onChange={(event) => {
                  submissionGuard.current = false;
                  setCategory(event.target.value);
                }}
                required
              >
                <option value="">Choose a category</option>
                {categories.map((item) => (
                  <option key={item}>{item}</option>
                ))}
              </select>
            </label>
            <label>
              Subject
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
              Description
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
                Local storage is not ready.{" "}
                {persistenceError
                  ? `Feedback storage error: ${persistenceError.message || persistenceError}`
                  : "Feedback cannot be submitted yet."}
              </p>
            )}
            <button
              className="button primary"
              type="submit"
              disabled={submitting || persistenceStatus !== "ready"}
            >
              {submitting ? "Saving…" : "Submit feedback"}
            </button>
          </form>
        </section>
      )}
      <button
        type="button"
        className="global-feedback-trigger"
        aria-expanded={open}
        aria-controls={open ? "global-feedback-panel" : undefined}
        onClick={() => {
          setOpen((current) => !current);
          setError("");
          setSuccess("");
        }}
      >
        <span aria-hidden="true">✦</span> Feedback
      </button>
    </div>
  );
}
