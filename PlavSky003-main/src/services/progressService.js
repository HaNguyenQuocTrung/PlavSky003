export function calculateProgressSummary({ progress = {}, quizResults = {}, history = [] } = {}) {
  const completedLessons = Object.values(progress).reduce(
    (total, lessons) => total + (Array.isArray(lessons) ? lessons.length : 0),
    0,
  );
  const quizzes = Object.values(quizResults).filter(
    (result) => Number.isFinite(result?.score) && Number.isFinite(result?.total) && result.total > 0,
  );
  const earned = quizzes.reduce((total, result) => total + result.score, 0);
  const possible = quizzes.reduce((total, result) => total + result.total, 0);
  return {
    completedLessons,
    completedQuizzes: quizzes.length,
    quizScore: earned,
    quizTotal: possible,
    quizAccuracy: possible ? Math.round((earned / possible) * 100) : null,
    activityCount: Array.isArray(history) ? history.length : 0,
  };
}
