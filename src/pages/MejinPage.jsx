import { useState } from "react";
import { MejinChat } from "../components/MejinChat";
import { useMejin } from "../context/MejinContext";
import { Button } from "../components/UI";
import { Navigate } from "react-router-dom";
import { useDemo } from "../context/DemoContext";
import { canAccessMejin } from "../services/mejinPolicy";
import { useSettings, useUiText } from "../context/SettingsContext";
import { paths } from "../data/learningData";
export default function MejinPage() {
  const { state } = useDemo();
  const [confirm, setConfirm] = useState(false);
  const t = useUiText();
  const { preferences } = useSettings();
  const currentPath =
    state.profile.role === "Student"
      ? paths.find(
          (path) =>
            (state.progress[path.id] || []).length < path.lessons.length,
        )
      : null;
  const currentLesson = currentPath?.lessons.find(
    (lesson) => !(state.progress[currentPath.id] || []).includes(lesson.id),
  );
  const lessonTitle = currentLesson
    ? preferences.language === "VI"
      ? currentLesson.titleVi || currentLesson.title
      : currentLesson.title
    : "";
  const lessonContext =
    currentPath && currentLesson
      ? {
          pathId: currentPath.id,
          lessonId: currentLesson.id,
          lessonTitle,
          topic: lessonTitle,
        }
      : {};
  const { messages, clearConversation } = useMejin(lessonContext);
  if (!canAccessMejin(state.profile.role))
    return <Navigate to="/dashboard" replace />;
  return (
    <section
      className="mejin-page"
      aria-label="Mejin full-screen chat workspace"
    >
      <header className="page-title mejin-title">
        <div>
          <span className="eyebrow">
            {t("MEJIN AI TUTOR", "GIA SƯ AI MEJIN")}
          </span>
          <h1>{t("Mejin AI Tutor", "Gia sư AI Mejin")}</h1>
        </div>
        {messages.length > 0 &&
          (confirm ? (
            <div className="mejin-clear-actions">
              <span>
                {t("Clear this conversation?", "Xóa cuộc trò chuyện này?")}
              </span>
              <Button
                onClick={() => {
                  clearConversation();
                  setConfirm(false);
                }}
              >
                {t("Confirm", "Xác nhận")}
              </Button>
              <Button variant="secondary" onClick={() => setConfirm(false)}>
                {t("Cancel", "Hủy")}
              </Button>
            </div>
          ) : (
            <Button variant="secondary" onClick={() => setConfirm(true)}>
              {t("New conversation", "Cuộc trò chuyện mới")}
            </Button>
          ))}
      </header>
      <div className="mejin-workspace">
        <MejinChat context={lessonContext} />
      </div>
    </section>
  );
}
