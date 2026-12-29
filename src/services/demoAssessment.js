import { APP_DATA_MODE } from "../config/appMode";

const IS_DEMO_BUILD = typeof __PLAVSKY_DEMO_MODE__ === "undefined"
  ? APP_DATA_MODE === "demo"
  : __PLAVSKY_DEMO_MODE__;

// This is the only frontend entry point to demo answer keys. Vite can remove
// the guarded dynamic import entirely from an AWS-mode production build.
export async function loadDemoAnswerKeys() {
  if (!IS_DEMO_BUILD) return null;
  return import("../data/demoAnswerKeys.js");
}

export async function checkDemoAnswer(collection, id, selected) {
  const keys = await loadDemoAnswerKeys();
  if (!keys) throw new Error("Demo grading is unavailable in AWS mode.");
  const key = keys[collection]?.[id];
  if (!key) throw new Error("This published check is unavailable.");
  return {
    correct: selected === key.answer,
    correctAnswer: key.answer,
    explanation: key.explanation || "",
    explanationVi: key.explanationVi || "",
  };
}

export async function gradeDemoQuizAttempt(quiz, answers) {
  const keys = await loadDemoAnswerKeys();
  if (!keys) throw new Error("Demo grading is unavailable in AWS mode.");
  const review = quiz.questions.map((question) => {
    const key = keys.quizQuestions[question.id];
    const answer = answers?.[question.id];
    return {
      questionId: question.id,
      answer: answer ?? null,
      correctAnswer: key?.answer,
      correct: answer === key?.answer,
      explanation: key?.explanation || "",
    };
  });
  const score = review.filter((item) => item.correct).length;
  return { score, total: quiz.questions.length, accuracy: Math.round((score / Math.max(quiz.questions.length, 1)) * 100), review };
}
