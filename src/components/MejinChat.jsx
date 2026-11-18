import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { useMejin } from "../context/MejinContext";
const prompts = [
  "Explain this concept simply.",
  "Give me a coding example.",
  "Help me understand this error.",
  "Quiz me on this lesson.",
];
export function MejinChat({ compact = false, onClose, context = {} }) {
  const { messages, typing, sendMessage } = useMejin();
  const [draft, setDraft] = useState("");
  const end = useRef(null);
  useEffect(() => {
    end.current?.scrollIntoView({ block: "end" });
  }, [messages, typing]);
  const submit = (e) => {
    e?.preventDefault();
    if (sendMessage(draft, context)) setDraft("");
  };
  const keyDown = (e) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      submit();
    }
  };
  return (
    <section
      className={`mejin-chat ${compact ? "mejin-compact" : ""}`}
      aria-label="Mejin AI tutor chat"
    >
      <header className="mejin-chat-head">
        <div>
          <span className="mejin-spark">✦</span>
          <span>
            <b>Mejin</b>
            <small>AI Tutor preview</small>
          </span>
        </div>
        {compact ? (
          <div>
            <Link to="/mejin" aria-label="Open full Mejin page">
              ↗
            </Link>
            <button onClick={onClose} aria-label="Minimize Mejin chat">
              ×
            </button>
          </div>
        ) : null}
      </header>
      <div className="mejin-messages" aria-live="polite">
        {messages.length === 0 ? (
          <div className="mejin-empty">
            <span>✦</span>
            <h3>What are you learning?</h3>
            <p>
              Ask Mejin for a simpler explanation, a small example, or a helpful
              next step.
            </p>
          </div>
        ) : (
          messages.map((message) => (
            <div className={`message ${message.role}`} key={message.id}>
              <span>{message.role === "mejin" ? "M" : "You"}</span>
              <p>{message.content}</p>
            </div>
          ))
        )}
        {typing && (
          <div className="message mejin typing">
            <span>M</span>
            <p>
              <i />
              <i />
              <i />
            </p>
          </div>
        )}
        <div ref={end} />
      </div>
      <div className="mejin-composer">
        {!compact ? (
          <div className="prompt-chips">
            {prompts.map((prompt) => (
              <button
                key={prompt}
                onClick={() => {
                  if (sendMessage(prompt, context)) setDraft("");
                }}
              >
                {prompt}
              </button>
            ))}
          </div>
        ) : null}
        <form className="mejin-compose" onSubmit={submit}>
          <textarea
            aria-label="Message Mejin"
            placeholder="Ask Mejin a question…"
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            onKeyDown={keyDown}
            rows={compact ? 2 : 3}
          />
          <button disabled={!draft.trim() || typing} type="submit">
            Send
          </button>
        </form>
      </div>
    </section>
  );
}
export function MejinWidget({ open: controlledOpen, onOpenChange }) {
  const [internalOpen, setInternalOpen] = useState(false);
  const open = controlledOpen ?? internalOpen;
  const setOpen = onOpenChange ?? setInternalOpen;
  return (
    <div className="mejin-widget">
      {open && <MejinChat compact onClose={() => setOpen(false)} />}
      <button
        className="mejin-fab"
        onClick={() => setOpen(!open)}
        aria-label={open ? "Close Mejin quick chat" : "Open Mejin quick chat"}
        aria-expanded={open}
      >
        <span>{open ? "×" : "✦"}</span>
        <b>Mejin</b>
      </button>
    </div>
  );
}
