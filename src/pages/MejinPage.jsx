import { useState } from "react";
import { MejinChat } from "../components/MejinChat";
import { useMejin } from "../context/MejinContext";
import { Button } from "../components/UI";
export default function MejinPage() {
  const { messages, clearConversation } = useMejin();
  const [confirm, setConfirm] = useState(false);
  return (
    <div className="mejin-page">
      <div className="page-title mejin-title">
        <div>
          <span className="eyebrow">MEJIN AI TUTOR</span>
          <h1>Learn the why, not just the answer.</h1>
          <p>
            Mejin is a supportive study companion that helps you unpack
            programming concepts, try examples, and make your next step clearer.
          </p>
        </div>
        <div className="mejin-demo">
          ✦ AI tutor preview — responses are simulated in this demo.
        </div>
      </div>
      <div className="mejin-workspace">
        <MejinChat context={{}} />
        <aside className="mejin-aside">
          <h2>How Mejin helps</h2>
          <p>
            Mejin guides your thinking with concise explanations and small next
            steps. It does not connect to an external AI service.
          </p>
          <ul>
            <li>Clarify concepts in plain language</li>
            <li>Break down errors methodically</li>
            <li>Practice with guided questions</li>
          </ul>
          {messages.length > 0 &&
            (confirm ? (
              <div className="clear-confirm">
                <b>Clear this local conversation?</b>
                <Button
                  onClick={() => {
                    clearConversation();
                    setConfirm(false);
                  }}
                >
                  Clear messages
                </Button>
                <Button variant="ghost" onClick={() => setConfirm(false)}>
                  Keep it
                </Button>
              </div>
            ) : (
              <Button variant="secondary" onClick={() => setConfirm(true)}>
                Start new conversation
              </Button>
            ))}
        </aside>
      </div>
    </div>
  );
}
