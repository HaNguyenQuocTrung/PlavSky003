import { describe, expect, it } from "vitest";
import { calculateAssignmentScore } from "../../src/services/gradingService";
import { gradeDemoQuizAttempt } from "../../src/services/demoAssessment.js";
import { quizzes } from "../../src/data/learningData.js";
import { calculateProgressSummary } from "../../src/services/progressService";

describe("learning calculations", () => {
  it("loads demo quiz keys lazily and preserves the existing demo grading result", async () => {
    const quiz = { ...quizzes.find((item) => item.id === "html-css-quiz"), questions: quizzes.find((item) => item.id === "html-css-quiz").questions.slice(0, 2) };
    const result = await gradeDemoQuizAttempt(quiz, { q00: 0, q01: 0 });
    expect(result).toMatchObject({ score: 1, total: 2, accuracy: 50 });
    expect(result.review[0]).toMatchObject({ correct: true, explanation: expect.any(String) });
    expect(result.review[1]).toMatchObject({ correct: false, correctAnswer: 1 });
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
