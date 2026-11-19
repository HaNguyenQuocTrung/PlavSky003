export function gradeQuizAttempt(questions, answers) {
  if (!Array.isArray(questions) || !questions.length)
    return { score: 0, total: 0, accuracy: 0, review: [] };
  const review = questions.map((question) => {
    const answer = answers?.[question.id];
    const correct = answer === question.answer;
    return {
      questionId: question.id,
      answer: answer ?? null,
      correctAnswer: question.answer,
      correct,
      explanation: question.explanation || "",
    };
  });
  const score = review.filter((item) => item.correct).length;
  return { score, total: questions.length, accuracy: Math.round((score / questions.length) * 100), review };
}

export function calculateAssignmentScore(questions, answers, grades = {}) {
  return questions.reduce((score, question) => {
    if (question.type === "Short Answer") {
      const grade = grades[question.questionId];
      return score + (grade && Number.isFinite(grade.score) ? grade.score : 0);
    }
    const answer = answers?.[question.questionId];
    return score + (typeof answer === "string" && answer.trim().toLowerCase() === String(question.correctAnswer).trim().toLowerCase() ? question.points : 0);
  }, 0);
}
