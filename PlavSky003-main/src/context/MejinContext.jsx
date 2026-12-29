import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { useDemo } from "./DemoContext";
import { createMejinResponse } from "../data/mejinResponses";
import { useSettings } from "./SettingsContext";
import { IS_AWS_MODE } from "../config/appMode";
import { apiClient } from "../services/apiClient";

const MejinContext = createContext(null);
const REQUEST_TIMEOUT_MS = 29000;
const MAX_MESSAGE_LENGTH = 4000;
const MEJIN_CHAT_ENDPOINT = String(import.meta.env.VITE_MEJIN_CHAT_ENDPOINT || import.meta.env.VITE_MEJIN_API_URL || "/api/mejin/chat").trim() || "/api/mejin/chat";

function conversationStorageKey(userId, scope) {
  return `mejin:conversation:${userId}:${scope}`;
}

function scopeForContext(context = {}) {
  const scope = context.lessonId
    ? `lesson:${String(context.pathId || "path").slice(0, 80)}:${String(context.lessonId).slice(0, 80)}`
    : "standalone";
  return scope.replace(/[^a-zA-Z0-9:_-]/g, "_");
}

function readConversationId(userId, scope) {
  try {
    const value = sessionStorage.getItem(conversationStorageKey(userId, scope));
    return typeof value === "string" && value.trim() && value.length <= 200 ? value : null;
  } catch {
    return null;
  }
}

function saveConversationId(userId, scope, conversationId) {
  try {
    if (conversationId) {
      sessionStorage.setItem(conversationStorageKey(userId, scope), conversationId);
    } else {
      sessionStorage.removeItem(conversationStorageKey(userId, scope));
    }
  } catch {
    // Private browsing or storage restrictions must not prevent tutoring.
  }
}

function lessonContextFrom(value) {
  if (!value || typeof value !== "object") return null;
  const allowed = {};
  const limits = { pathId: 120, lessonId: 120, lessonTitle: 300, topic: 1200, lessonText: 2400, language: 40, exerciseId: 160, code: 2400, failingOutput: 1200 };
  for (const [key, max] of Object.entries(limits)) {
    if (typeof value[key] === "string") allowed[key] = value[key].slice(0, max);
  }
  return Object.keys(allowed).length ? allowed : null;
}

function responseText(payload) {
  const value = payload?.reply ?? payload?.message ?? payload?.response ?? payload?.assistantMessage;
  if (typeof value === "string") return value.trim().slice(0, 12000);
  if (value && typeof value.content === "string") return value.content.trim().slice(0, 12000);
  return "";
}

export function MejinProvider({ children }) {
  const { state } = useDemo();
  const { preferences } = useSettings();
  const userId = state.authenticated === true ? state.profile?.id : null;
  const [messages, setMessages] = useState([]);
  const [typing, setTyping] = useState(false);
  const [status, setStatus] = useState("idle");
  const [statusScope, setStatusScope] = useState(null);
  const [error, setError] = useState("");
  const [errorScope, setErrorScope] = useState(null);
  const [failedMessage, setFailedMessage] = useState(null);
  const previousUserId = useRef(userId);
  const currentUserIdRef = useRef(userId);
  const activeRequest = useRef(null);
  currentUserIdRef.current = userId;

  useEffect(() => {
    activeRequest.current?.abort();
    activeRequest.current = null;
    const previousId = previousUserId.current;
    if (previousId && previousId !== userId) {
      try {
        const prefix = `mejin:conversation:${previousId}:`;
        for (let index = sessionStorage.length - 1; index >= 0; index -= 1) {
          const key = sessionStorage.key(index);
          if (key?.startsWith(prefix)) sessionStorage.removeItem(key);
        }
      } catch {
        // Storage restrictions must not prevent account switching.
      }
    }
    previousUserId.current = userId;
    setMessages([]);
    setTyping(false);
    setStatus("idle");
    setStatusScope(null);
    setError("");
    setErrorScope(null);
    setFailedMessage(null);
    return () => activeRequest.current?.abort();
  }, [userId]);

  const clearConversation = useCallback((scope) => {
    setMessages((current) => current.filter((message) => message.scope !== scope));
    if (userId && scope) saveConversationId(userId, scope, null);
    if (statusScope === scope) setStatus("idle");
    if (errorScope === scope) setError("");
    if (failedMessage?.scope === scope) setFailedMessage(null);
  }, [errorScope, failedMessage, statusScope, userId]);

  const sendMessage = useCallback((raw, context = {}) => {
    const content = typeof raw === "string" ? raw.trim() : "";
    if (!content || content.length > MAX_MESSAGE_LENGTH || typing) return false;
    const scopeKey = scopeForContext(context);
    const currentUserId = userId;
    const now = new Date().toISOString();
    const userMessage = { id: `u-${Date.now()}`, role: "user", content, date: now, scope: scopeKey };

    setMessages((current) => [...current, userMessage]);
    setTyping(true);
    setStatus("connecting");
    setStatusScope(scopeKey);
    setError("");
    setErrorScope(scopeKey);

    const fallback = (reason) => {
      const localizedReason = preferences.language === "VI"
        ? (reason.includes("no active identity")
          ? "Tài khoản demo chưa có danh tính đang hoạt động. Gợi ý học tập ngoại tuyến được hiển thị bên dưới."
          : reason.includes("too long to respond")
            ? "Mejin phản hồi quá lâu. Tin nhắn của bạn vẫn được giữ lại; hãy thử lại khi dịch vụ khả dụng."
            : reason.includes("incomplete response")
              ? "Mejin đã trả về phản hồi chưa đầy đủ. Vui lòng thử lại."
              : "Mejin hiện không khả dụng. Gợi ý học tập ngoại tuyến được hiển thị bên dưới.")
        : reason;
      setFailedMessage({ content, context, scope: scopeKey });
      setMessages((current) => [...current, {
        id: `m-${Date.now()}`,
        role: "mejin",
        content: createMejinResponse(content, context, preferences.language),
        date: new Date().toISOString(),
        source: "offline",
        scope: scopeKey,
      }]);
      setStatus("offline");
      setError(localizedReason);
      setErrorScope(scopeKey);
      setTyping(false);
    };

    if (!currentUserId) {
      fallback("Your demo account has no active identity. A local learning hint is shown below.");
      return true;
    }

    const controller = new AbortController();
    activeRequest.current = controller;
    const timeout = window.setTimeout(() => controller.abort(new DOMException("Mejin request timed out.", "TimeoutError")), REQUEST_TIMEOUT_MS);
    const conversationId = readConversationId(currentUserId, scopeKey) || (IS_AWS_MODE ? (globalThis.crypto?.randomUUID?.() || `mejin-${Date.now()}-${Math.random().toString(36).slice(2)}`) : null);
    const body = {
      ...(IS_AWS_MODE ? {
        messages: [...messages.filter((item) => item.scope === scopeKey), userMessage].slice(-20).map((item) => ({ role: item.role === "mejin" ? "assistant" : "user", content: item.content })),
        placement: context.lessonId ? "embedded" : "standalone", conversationId, context: lessonContextFrom(context),
      } : { ownerId: currentUserId, mode: "plavsky_tutor", message: content, conversationId, lessonContext: lessonContextFrom(context) }),
    };

    (IS_AWS_MODE ? apiClient.post("/api/v1/mejin/chat", body, { signal: controller.signal, timeout: REQUEST_TIMEOUT_MS }) : fetch(MEJIN_CHAT_ENDPOINT, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
      signal: controller.signal,
    }))
      .then(async (response) => {
        if (IS_AWS_MODE) return response.data;
        if (!response.ok) throw new Error(`Mejin service returned HTTP ${response.status}.`);
        return response.json();
      })
      .then((payload) => {
        if (currentUserIdRef.current !== currentUserId) return;
        const answer = responseText(payload);
        const nextConversationId = payload?.conversationId || conversationId;
        if (!answer || typeof nextConversationId !== "string" || !nextConversationId.trim() || nextConversationId.length > 200) {
          throw new Error("Mejin returned an incomplete response. Please retry.");
        }
        saveConversationId(currentUserId, scopeKey, nextConversationId);
        setMessages((current) => [...current, {
          id: `m-${Date.now()}`,
          role: "mejin",
          content: answer,
          date: new Date().toISOString(),
          source: "service",
          scope: scopeKey,
        }]);
        setStatus("ready");
        setFailedMessage(null);
      })
      .catch((requestError) => {
        if (currentUserIdRef.current !== currentUserId) return;
        const reason = requestError.name === "AbortError"
          ? "Mejin took too long to respond. Your message is kept; retry when the service is available."
          : requestError.message || "Mejin is unavailable. A local learning hint is shown below.";
        fallback(reason);
      })
      .finally(() => {
        window.clearTimeout(timeout);
        if (activeRequest.current === controller) activeRequest.current = null;
        if (currentUserIdRef.current === currentUserId) setTyping(false);
      });
    return true;
  }, [typing, userId, preferences.language, messages]);

  const retryLastMessage = useCallback(() => {
    if (!failedMessage || typing) return false;
    return sendMessage(failedMessage.content, failedMessage.context);
  }, [failedMessage, sendMessage, typing]);

  const value = useMemo(() => ({
    messages,
    typing,
    status,
    statusScope,
    error,
    errorScope,
    failedMessage,
    sendMessage,
    retryLastMessage,
    clearConversation,
  }), [messages, typing, status, statusScope, error, errorScope, failedMessage, sendMessage, retryLastMessage, clearConversation]);

  return <MejinContext.Provider value={value}>{children}</MejinContext.Provider>;
}

export const useMejin = (context = {}) => {
  const value = useContext(MejinContext);
  const scope = scopeForContext(context);
  const messages = useMemo(
    () => value.messages.filter((message) => message.scope === scope),
    [value.messages, scope],
  );
  return {
    ...value,
    messages,
    status: value.statusScope === scope ? value.status : "idle",
    error: value.errorScope === scope ? value.error : "",
    failedMessage: value.failedMessage?.scope === scope ? value.failedMessage : null,
    retryLastMessage: () => value.failedMessage?.scope === scope ? value.retryLastMessage() : false,
    clearConversation: () => value.clearConversation(scope),
  };
};
