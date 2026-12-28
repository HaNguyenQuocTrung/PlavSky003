import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { usePlavSkyAI } from "../context/PlavSkyAIContext";
import { useUiText } from "../context/SettingsContext";
const defaultPrompts = [
  ["Give me a coding example.", "Cho tôi một ví dụ lập trình."],
  ["Help me understand this error.", "Giúp tôi hiểu lỗi này."],
  ["Explain this concept simply.", "Giải thích khái niệm này một cách đơn giản."],
  ["Quiz me on this lesson.", "Kiểm tra kiến thức của tôi về bài học này."],
];
export function PlavSkyAIChat({ compact = false, onClose, context = {} }) {
  const { messages, typing, status, error, failedMessage, sendMessage, retryLastMessage } = usePlavSkyAI(context);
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
      className={`plavsky-ai-chat ${compact ? "plavsky-ai-compact" : ""}`}
      aria-label={uiText("PlavSky AI chat", "Trò chuyện với PlavSky AI")}
    >
      <header className="plavsky-ai-chat-head">
        <div>
          <span className="plavsky-ai-spark">✦</span>
          <span>
            <b>PlavSky AI</b>
            <small>{uiText("AI Tutor", "Gia sư AI")} · {status === "connecting" ? uiText("Thinking…", "Đang suy nghĩ…") : status === "ready" ? uiText("Connected", "Đã kết nối") : status === "offline" ? uiText("Offline guidance", "Hướng dẫn ngoại tuyến") : status === "error" ? uiText("Unavailable", "Không khả dụng") : uiText("Available", "Sẵn sàng")}</small>
          </span>
        </div>
        {compact ? (
          <div>
            <Link to="/ai" aria-label={uiText("Open full PlavSky AI page", "Mở trang PlavSky AI đầy đủ")}>
              ↗
            </Link>
            <button type="button" onClick={onClose} aria-label={uiText("Close PlavSky AI chat", "Đóng trò chuyện PlavSky AI")}>
              ×
            </button>
          </div>
        ) : null}
      </header>
      <div ref={messagesContainer} className="plavsky-ai-messages" role="log" aria-label="Conversation messages" aria-live="polite" aria-relevant="additions text">
        {messages.length === 0 ? (
          <div className="plavsky-ai-empty">
            <span>✦</span>
            <h3>{uiText("What are you learning?", "Bạn đang học gì?")}</h3>
            <p>
              {uiText("Ask PlavSky AI for a simpler explanation, a small example, or a helpful next step.", "Hãy hỏi PlavSky AI để được giải thích dễ hiểu hơn, xem ví dụ ngắn hoặc nhận gợi ý cho bước tiếp theo.")}
            </p>
          </div>
        ) : (
          messages.map((message) => (
            <div className={`message ${message.role}`} key={message.id}>
              <span>{message.role === "assistant" ? "✦" : uiText("You", "Bạn")}</span>
              <p>{message.content}{message.source === "offline" ? <small className="plavsky-ai-message-source">{uiText("Local fallback guidance", "Hướng dẫn dự phòng cục bộ")}</small> : null}</p>
            </div>
          ))
        )}
        {typing && (
          <div className="message assistant typing" role="status" aria-label={uiText("PlavSky AI is preparing a response", "PlavSky AI đang chuẩn bị phản hồi")}>
            <span>✦</span>
            <p>
              <i />
              <i />
              <i />
            </p>
          </div>
        )}
      </div>
      {error && <div className="plavsky-ai-status" role="status"><span>{error}</span>{failedMessage && <button type="button" disabled={typing} onClick={() => { if (retryLastMessage()) setDraft(""); }}>{uiText("Retry", "Thử lại")}</button>}</div>}
      <div className="plavsky-ai-composer">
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
        <p className="plavsky-ai-keyboard-hint">{uiText("Enter to send · Shift+Enter for a new line", "Nhấn Enter để gửi · Shift+Enter để xuống dòng")}</p>
        <form className="plavsky-ai-compose" onSubmit={submit}>
          <textarea
            aria-label={uiText("Message PlavSky AI", "Tin nhắn gửi PlavSky AI")}
            placeholder={uiText("Ask PlavSky AI a question...", "Đặt câu hỏi cho PlavSky AI...")}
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
export function PlavSkyAIWidget({ open: controlledOpen, onOpenChange }) {
  const uiText = useUiText();
  const [internalOpen, setInternalOpen] = useState(false);
  const open = controlledOpen ?? internalOpen;
  const setOpen = onOpenChange ?? setInternalOpen;
  return (
    <div className="plavsky-ai-widget">
      {open && <PlavSkyAIChat compact onClose={() => setOpen(false)} />}
      <button
        type="button"
        className="plavsky-ai-fab"
        onClick={() => setOpen(!open)}
        aria-label={open ? uiText("Close PlavSky AI quick chat", "Đóng trò chuyện nhanh PlavSky AI") : uiText("Open PlavSky AI quick chat", "Mở trò chuyện nhanh PlavSky AI")}
        aria-expanded={open}
      >
        <span>{open ? "×" : "✦"}</span>
        <b>PlavSky AI</b>
      </button>
    </div>
  );
}
