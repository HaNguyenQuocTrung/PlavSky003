import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { useMejin } from "../context/MejinContext";
import { useUiText } from "../context/SettingsContext";
const prompts = [
  ["Explain fractions with a simple example.", "Giải thích phân số bằng một ví dụ đơn giản."],
  ["Help me solve a one-step equation.", "Giúp tôi giải phương trình một bước."],
  ["Show me how to find the area of a triangle.", "Hướng dẫn tôi tính diện tích tam giác."],
  ["Quiz me on basic algebra.", "Kiểm tra kiến thức đại số cơ bản của tôi."],
];
export function MejinChat({ compact = false, onClose, context = {} }) {
  const { messages, typing, status, error, failedMessage, sendMessage, retryLastMessage } = useMejin(context);
  const uiText = useUiText();
  const [draft, setDraft] = useState("");
  const messagesContainer = useRef(null);
  useEffect(() => {
    const container = messagesContainer.current;
    if (container) container.scrollTop = container.scrollHeight;
  }, [messages, typing]);
  const submit = (e) => {
    e?.preventDefault();
    if (sendMessage(draft, context)) setDraft("");
  };
  const keyDown = (e) => {
    if (e.key === "Enter" && !e.shiftKey) {
      if (e.nativeEvent.isComposing || e.nativeEvent.keyCode === 229) return;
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
            <small>AI Tutor · {status === "connecting" ? "Thinking…" : status === "ready" ? "Connected" : status === "offline" ? "Offline guidance" : "Available"}</small>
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
      <div ref={messagesContainer} className="mejin-messages" role="log" aria-label="Conversation messages" aria-live="polite" aria-relevant="additions text">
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
              <p>{message.content}{message.source === "offline" ? <small className="mejin-message-source">Local fallback guidance</small> : null}</p>
            </div>
          ))
        )}
        {typing && (
          <div className="message mejin typing" role="status" aria-label="Mejin is preparing a response">
            <span>M</span>
            <p>
              <i />
              <i />
              <i />
            </p>
          </div>
        )}
      </div>
      {error && <div className="mejin-status" role="status"><span>{error}</span>{failedMessage && <button type="button" disabled={typing} onClick={() => { if (retryLastMessage()) setDraft(""); }}>Retry</button>}</div>}
      <div className="mejin-composer">
        {!compact ? (
          <div className="prompt-chips">
            {prompts.map(([promptEn, promptVi]) => {
              const prompt = uiText(promptEn, promptVi);
              return (
              <button
                key={prompt}
                onClick={() => {
                  if (sendMessage(prompt, context)) setDraft("");
                }}
              >
                {prompt}
              </button>
              );
            })}
          </div>
        ) : null}
        <p className="mejin-keyboard-hint">Enter to send · Shift+Enter for a new line</p>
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
