import { describe, expect, it } from "vitest";
import { paths, practiceQuestions, quizzes } from "../../src/data/learningData";
import { validateQuestion } from "../../src/context/demo/assessmentDomain";

describe("multiple-choice option requirements", () => {
  it("provides four distinct options in every seeded lesson, translation, practice, and quiz question", () => {
    const questions = [
      ...paths.flatMap((path) => path.lessons.map((lesson) => lesson.check)),
      ...practiceQuestions,
      ...quizzes.flatMap((quiz) => quiz.questions),
    ];
    for (const question of questions) {
      expect(question.choices.length).toBeGreaterThanOrEqual(4);
      expect(new Set(question.choices).size).toBe(question.choices.length);
      if (question.choicesVi) {
        expect(question.choicesVi.length).toBeGreaterThanOrEqual(4);
        expect(new Set(question.choicesVi).size).toBe(question.choicesVi.length);
      }
    }
  });

  it("rejects multiple-choice questions with fewer than four distinct options", () => {
    const question = {
      type: "Multiple Choice", question: "Choose one", choices: ["A", "B", "C"],
      correctAnswer: "A", subject: "Programming", topic: "HTML", difficulty: "Easy",
    };
    expect(validateQuestion(question).error).toMatch(/at least four distinct options/i);
    expect(validateQuestion({ ...question, choices: ["A", "B", "C", "D"] }).value.choices).toEqual(["A", "B", "C", "D"]);
  });

  it("rejects duplicate options after trimming and case-folding", () => {
    const question = {
      type: "Multiple Choice", question: "Choose one", choices: ["1", "2", "3", " 1 "],
      correctAnswer: "1", subject: "Programming", topic: "HTML", difficulty: "Easy",
    };
    expect(validateQuestion(question).error).toBe("Multiple choice options must be unique.");
    expect(validateQuestion({ ...question, choices: ["One", "Two", "Three", "one "] }).error)
      .toBe("Multiple choice options must be unique.");
  });
});
