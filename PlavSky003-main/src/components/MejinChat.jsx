import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { useMejin } from "../context/MejinContext";
import { useUiText } from "../context/SettingsContext";
const defaultPrompts = [
  ["Give me a coding example.", "Cho tôi một ví dụ lập trình."],
  ["Help me understand this error.", "Giúp tôi hiểu lỗi này."],
  ["Explain this concept simply.", "Giải thích khái niệm này một cách đơn giản."],
  ["Quiz me on this lesson.", "Kiểm tra kiến thức của tôi về bài học này."],
];
export function MejinChat({ compact = false, onClose, context = {} }) {
  const { messages, typing, status, error, failedMessage, sendMessage, retryLastMessage } = useMejin(context);
  const uiText = useUiText();
  const [draft, setDraft] = useState("");
  const messagesContainer = useRef(null);
  const topic = context.topic || context.lessonTitle;
  const prompts = topic ? [
    [`Explain ${topic} step by step.`, `Giải thích ${topic} từng bước.`],
    [`Show me a small coding example for ${topic}.`, `Cho tôi ví dụ lập trình ngắn về ${topic}.`],
    [`Give me a practice task about ${topic}.`, `Cho tôi bài thực hành về ${topic}.`],
    [`Check my understanding of ${topic}.`, `Kiểm tra mức độ hiểu ${topic} của tôi.`],
  ] : defaultPrompts;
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
      aria-label={uiText("Mejin AI tutor chat", "Trò chuyện với gia sư AI Mejin")}
    >
      <header className="mejin-chat-head">
        <div>
          <span className="mejin-spark">✦</span>
          <span>
            <b>Mejin</b>
            <small>{uiText("AI Tutor", "Gia sư AI")} · {status === "connecting" ? uiText("Thinking…", "Đang suy nghĩ…") : status === "ready" ? uiText("Connected", "Đã kết nối") : status === "offline" ? uiText("Offline guidance", "Hướng dẫn ngoại tuyến") : uiText("Available", "Sẵn sàng")}</small>
          </span>
        </div>
        {compact ? (
          <div>
            <Link to="/mejin" aria-label={uiText("Open full Mejin page", "Mở trang Mejin đầy đủ")}>
              ↗
            </Link>
            <button type="button" onClick={onClose} aria-label={uiText("Close Mejin chat", "Đóng trò chuyện Mejin")}>
              ×
            </button>
          </div>
        ) : null}
      </header>
      <div ref={messagesContainer} className="mejin-messages" role="log" aria-label="Conversation messages" aria-live="polite" aria-relevant="additions text">
        {messages.length === 0 ? (
          <div className="mejin-empty">
            <span>✦</span>
            <h3>{uiText("What are you learning?", "Bạn đang học gì?")}</h3>
            <p>
              {uiText("Ask Mejin for a simpler explanation, a small example, or a helpful next step.", "Hãy hỏi Mejin để được giải thích dễ hiểu hơn, xem ví dụ ngắn hoặc nhận gợi ý cho bước tiếp theo.")}
            </p>
          </div>
        ) : (
          messages.map((message) => (
            <div className={`message ${message.role}`} key={message.id}>
              <span>{message.role === "mejin" ? "M" : uiText("You", "Bạn")}</span>
              <p>{message.content}{message.source === "offline" ? <small className="mejin-message-source">{uiText("Local fallback guidance", "Hướng dẫn dự phòng cục bộ")}</small> : null}</p>
            </div>
          ))
        )}
        {typing && (
          <div className="message mejin typing" role="status" aria-label={uiText("Mejin is preparing a response", "Mejin đang chuẩn bị phản hồi")}>
            <span>M</span>
            <p>
              <i />
              <i />
              <i />
            </p>
          </div>
        )}
      </div>
      {error && <div className="mejin-status" role="status"><span>{error}</span>{failedMessage && <button type="button" disabled={typing} onClick={() => { if (retryLastMessage()) setDraft(""); }}>{uiText("Retry", "Thử lại")}</button>}</div>}
      <div className="mejin-composer">
        {!compact && messages.length === 0 ? (
          <div className="prompt-chips">
            {prompts.map(([promptEn, promptVi]) => {
              const prompt = uiText(promptEn, promptVi);
              return (
              <button
                type="button"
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
        <p className="mejin-keyboard-hint">{uiText("Enter to send · Shift+Enter for a new line", "Nhấn Enter để gửi · Shift+Enter để xuống dòng")}</p>
        <form className="mejin-compose" onSubmit={submit}>
          <textarea
            aria-label={uiText("Message Mejin", "Tin nhắn gửi Mejin")}
            placeholder={uiText("Ask Mejin a question...", "Đặt câu hỏi cho Mejin...")}
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            onKeyDown={keyDown}
            rows={compact ? 2 : 3}
          />
          <button disabled={!draft.trim() || typing} type="submit">
            {uiText("Send", "Gửi")}
          </button>
        </form>
      </div>
    </section>
  );
}
export function MejinWidget({ open: controlledOpen, onOpenChange }) {
  const uiText = useUiText();
  const [internalOpen, setInternalOpen] = useState(false);
  const open = controlledOpen ?? internalOpen;
  const setOpen = onOpenChange ?? setInternalOpen;
  return (
    <div className="mejin-widget">
      {open && <MejinChat compact onClose={() => setOpen(false)} />}
      <button
        type="button"
        className="mejin-fab"
        onClick={() => setOpen(!open)}
        aria-label={open ? uiText("Close Mejin quick chat", "Đóng trò chuyện nhanh Mejin") : uiText("Open Mejin quick chat", "Mở trò chuyện nhanh Mejin")}
        aria-expanded={open}
      >
        <span>{open ? "×" : "✦"}</span>
        <b>Mejin</b>
      </button>
    </div>
  );
}
