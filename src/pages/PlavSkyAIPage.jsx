import { useState } from "react";
import { PlavSkyAIChat } from "../components/PlavSkyAIChat";
import { usePlavSkyAI } from "../context/PlavSkyAIContext";
import { Button } from "../components/UI";
import { Navigate } from "react-router-dom";
import { useDemo } from "../context/DemoContext";
import { canAccessPlavSkyAI } from "../services/plavskyAiPolicy";
import { useSettings, useUiText } from "../context/SettingsContext";
import { paths } from "../data/learningData";
export default function PlavSkyAIPage() {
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
  const { messages, clearConversation } = usePlavSkyAI(lessonContext);
  if (!canAccessPlavSkyAI(state.profile.role))
    return <Navigate to="/dashboard" replace />;
  return (
    <section
      className="plavsky-ai-page"
      aria-label="PlavSky AI full-screen chat workspace"
    >
      <header className="page-title plavsky-ai-title">
        <div>
          <span className="eyebrow">
            {t("PLAVSKY AI", "TRỢ LÝ AI PLAVSKY")}
          </span>
          <h1>{t("PlavSky AI", "Trợ lý học tập AI PlavSky")}</h1>
        </div>
        {messages.length > 0 &&
          (confirm ? (
            <div className="plavsky-ai-clear-actions">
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
      <div className="plavsky-ai-workspace">
        <PlavSkyAIChat context={lessonContext} />
      </div>
    </section>
  );
}
