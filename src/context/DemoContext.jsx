import { createContext, useContext, useEffect, useMemo, useState } from "react";
import { paths } from "../data/learningData";
const DemoContext = createContext();
const blank = {
  profile: { name: "Alex Morgan", email: "alex@plavsky.demo" },
  progress: {},
  xp: 0,
  history: [],
  quizResults: {},
  preferences: { compact: false, reminders: true },
};
const read = () => {
  try {
    return { ...blank, ...JSON.parse(localStorage.getItem("plavsky-demo")) };
  } catch {
    return blank;
  }
};
export function DemoProvider({ children }) {
  const [state, setState] = useState(read);
  useEffect(
    () => localStorage.setItem("plavsky-demo", JSON.stringify(state)),
    [state],
  );
  const addActivity = (label, detail = "") =>
    setState((s) => ({
      ...s,
      history: [
        { id: Date.now(), label, detail, date: new Date().toISOString() },
        ...s.history,
      ].slice(0, 30),
    }));
  const completeLesson = (pathId, lessonId) =>
    setState((s) => {
      const done = s.progress[pathId] || [];
      if (done.includes(lessonId)) return s;
      return {
        ...s,
        progress: { ...s.progress, [pathId]: [...done, lessonId] },
        xp: s.xp + 25,
        history: [
          {
            id: Date.now(),
            label: "Lesson completed",
            detail:
              paths
                .find((p) => p.id === pathId)
                ?.lessons.find((l) => l.id === lessonId)?.title || "",
            date: new Date().toISOString(),
          },
          ...s.history,
        ],
      };
    });
  const resetPath = (pathId) =>
    setState((s) => {
      const progress = { ...s.progress };
      delete progress[pathId];
      return {
        ...s,
        progress,
        history: [
          {
            id: Date.now(),
            label: "Path progress reset",
            detail: paths.find((p) => p.id === pathId)?.title || "",
            date: new Date().toISOString(),
          },
          ...s.history,
        ],
      };
    });
  const saveQuiz = (quizId, score, total) =>
    setState((s) => {
      if (s.quizResults[quizId])
        return {
          ...s,
          quizResults: {
            ...s.quizResults,
            [quizId]: { score, total, date: new Date().toISOString() },
          },
        };
      return {
        ...s,
        quizResults: {
          ...s.quizResults,
          [quizId]: { score, total, date: new Date().toISOString() },
        },
        xp: s.xp + Math.round((score / total) * 40),
        history: [
          {
            id: Date.now(),
            label: "Quiz completed",
            detail: `Scored ${score}/${total}`,
            topic: paths.find((path) => `${path.id}-quiz` === quizId)?.title,
            date: new Date().toISOString(),
          },
          ...s.history,
        ],
      };
    });
  const value = useMemo(
    () => ({
      state,
      setState,
      addActivity,
      completeLesson,
      resetPath,
      saveQuiz,
    }),
    [state],
  );
  return <DemoContext.Provider value={value}>{children}</DemoContext.Provider>;
}
export const useDemo = () => useContext(DemoContext);
export const pathPercent = (state, path) =>
  Math.round(
    ((state.progress[path.id] || []).length / path.lessons.length) * 100,
  );
