import { createContext, useContext, useEffect, useMemo, useState } from "react";
import { createMejinResponse } from "../data/mejinResponses";
const MejinContext = createContext();
const initial = [];
function read() {
  try {
    return JSON.parse(localStorage.getItem("plavsky-mejin")) || initial;
  } catch {
    return initial;
  }
}
export function MejinProvider({ children }) {
  const [messages, setMessages] = useState(read);
  const [typing, setTyping] = useState(false);
  useEffect(
    () => localStorage.setItem("plavsky-mejin", JSON.stringify(messages)),
    [messages],
  );
  const sendMessage = (raw, context) => {
    const content = raw.trim();
    if (!content || typing) return false;
    setMessages((current) => [
      ...current,
      {
        id: `u-${Date.now()}`,
        role: "user",
        content,
        date: new Date().toISOString(),
      },
    ]);
    setTyping(true);
    window.setTimeout(() => {
      setMessages((current) => [
        ...current,
        {
          id: `m-${Date.now()}`,
          role: "mejin",
          content: createMejinResponse(content, context),
          date: new Date().toISOString(),
        },
      ]);
      setTyping(false);
    }, 650);
    return true;
  };
  const value = useMemo(
    () => ({
      messages,
      typing,
      sendMessage,
      clearConversation: () => setMessages([]),
    }),
    [messages, typing],
  );
  return (
    <MejinContext.Provider value={value}>{children}</MejinContext.Provider>
  );
}
export const useMejin = () => useContext(MejinContext);
