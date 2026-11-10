import { useState } from "react";
import { Button, Card } from "./UI";

export function StudentIdDisplay({ studentId, compact = false }) {
  const [message, setMessage] = useState("");

  if (!studentId) return null;

  const copyId = async () => {
    try {
      if (!navigator.clipboard?.writeText) {
        setMessage("Clipboard unavailable. Select the ID to copy it manually.");
        return;
      }
      await navigator.clipboard.writeText(studentId);
      setMessage("Student ID copied.");
    } catch {
      setMessage("Could not copy. Select the ID to copy it manually.");
    }
  };

  const content = (
    <>
      <div>
        <span className="eyebrow">STUDENT ID</span>
        <code className="student-id-value">{studentId}</code>
      </div>
      <Button variant="secondary" onClick={copyId}>
        Copy ID
      </Button>
      <span className="student-id-copy-status" aria-live="polite">
        {message}
      </span>
    </>
  );

  return compact ? (
    <div className="student-id-display student-id-compact">{content}</div>
  ) : (
    <Card className="student-id-display">{content}</Card>
  );
}
