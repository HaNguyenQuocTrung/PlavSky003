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
