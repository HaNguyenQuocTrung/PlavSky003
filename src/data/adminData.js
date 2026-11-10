import { paths, practiceQuestions } from "./learningData";

const currentQuestions = [
  ...paths.flatMap((path) =>
    path.lessons
      .filter((lesson) => lesson.check)
      .map((lesson) => ({
        id: `lesson:${path.id}:${lesson.id}`,
        question: lesson.check.question,
        choices: lesson.check.choices || [],
        answer: lesson.check.answer,
        explanation: lesson.check.explanation || "",
        pathId: path.id,
        pathTitle: path.title,
        subject: path.domain || "General",
        language: path.language || path.title,
        type: "Lesson Check",
      })),
  ),
  ...practiceQuestions.map((question) => ({
    id: `practice:${question.id}`,
    question: question.question,
    choices: question.choices || [],
    answer: question.answer,
    explanation: question.explanation || "",
    pathId: "",
    pathTitle: "",
    subject: question.subject || question.topic || "General",
    language: question.language || question.topic || "General",
    type: "Practice",
  })),
];

export function getManagementQuestions(state, includeQuestionBank = true) {
  const futureQuestions = includeQuestionBank && Array.isArray(state.questionBank)
    ? state.questionBank.map((question, index) => ({
        id: question.id || `question-bank:${index}`,
        question: question.question || question.text || "",
        choices: question.choices || question.options || [],
        answer:
          question.answer !== undefined
            ? question.answer
            : question.correctAnswer,
        explanation: question.explanation || "",
        pathId: question.pathId || "",
        pathTitle:
          question.pathTitle ||
          paths.find((path) => path.id === question.pathId)?.title ||
          "",
        subject: question.subject || question.topic || "General",
        language: question.language || "General",
        type: question.type || question.questionType || "Question Bank",
      }))
    : [];
  return [...currentQuestions, ...futureQuestions];
}

export function getAssignableQuestions(state) {
  return (Array.isArray(state.questionBank) ? state.questionBank : []).filter(
    (question) => question.archived !== true,
  );
}

export function getCorrectAnswer(question) {
  if (Number.isInteger(question.answer))
    return question.choices[question.answer] ?? String(question.answer);
  return question.answer ?? "Not specified";
}
