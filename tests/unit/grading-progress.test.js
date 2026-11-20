import { describe, expect, it } from "vitest";
import { calculateAssignmentScore, gradeQuizAttempt } from "../../src/services/gradingService";
import { calculateProgressSummary } from "../../src/services/progressService";

describe("learning calculations", () => {
  it("grades quiz answers and returns per-question explanations", () => {
    const result = gradeQuizAttempt([
      { id: "q1", answer: 1, explanation: "One is correct." },
      { id: "q2", answer: 0, explanation: "Zero is correct." },
    ], { q1: 1, q2: 2 });
    expect(result).toMatchObject({ score: 1, total: 2, accuracy: 50 });
    expect(result.review[0]).toMatchObject({ correct: true, explanation: "One is correct." });
    expect(result.review[1]).toMatchObject({ correct: false, correctAnswer: 0 });
  });

  it("combines auto-marked and teacher-marked assignment points", () => {
    expect(calculateAssignmentScore([
      { questionId: "choice", type: "Multiple Choice", correctAnswer: "A", points: 2 },
      { questionId: "short", type: "Short Answer", points: 3 },
    ], { choice: "a", short: "answer" }, { short: { score: 2 } })).toBe(4);
  });

  it("calculates a consistent learner progress summary", () => {
    expect(calculateProgressSummary({
      progress: { "html-css": ["one", "two"], javascript: ["three"] },
      quizResults: { q1: { score: 3, total: 4 }, q2: { score: 1, total: 2 }, invalid: { score: 0, total: 0 } },
      history: [{ id: "a" }],
    })).toEqual({ completedLessons: 3, completedQuizzes: 2, quizScore: 4, quizTotal: 6, quizAccuracy: 67, activityCount: 1 });
  });
});
