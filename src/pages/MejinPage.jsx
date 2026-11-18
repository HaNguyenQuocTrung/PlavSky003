import { useState } from "react";
import { MejinChat } from "../components/MejinChat";
import { useMejin } from "../context/MejinContext";
import { Button } from "../components/UI";
import { Navigate } from "react-router-dom";
import { useDemo } from "../context/DemoContext";
import { canAccessMejin } from "../services/mejinPolicy";
export default function MejinPage() {
  const { state } = useDemo();
  const { messages, clearConversation } = useMejin();
  const [confirm, setConfirm] = useState(false);
  if (!canAccessMejin(state.profile.role))
    return <Navigate to="/dashboard" replace />;
  return (
    <section className="mejin-page" aria-label="Mejin full-screen chat workspace">
      <header className="page-title mejin-title">
        <div>
          <span className="eyebrow">MEJIN AI TUTOR</span>
          <h1>Mejin AI Tutor</h1>
        </div>
        {messages.length > 0 && (confirm ? (
          <div className="mejin-clear-actions">
            <span>Clear this conversation?</span>
            <Button onClick={() => { clearConversation(); setConfirm(false); }}>Confirm</Button>
            <Button variant="secondary" onClick={() => setConfirm(false)}>Cancel</Button>
          </div>
        ) : (
          <Button variant="secondary" onClick={() => setConfirm(true)}>New conversation</Button>
        ))}
      </header>
      <div className="mejin-workspace">
        <MejinChat context={{}} />
      </div>
    </section>
  );
}
