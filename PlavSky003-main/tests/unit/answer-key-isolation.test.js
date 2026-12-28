import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { APP_DATA_MODE } from "../../src/config/appMode.js";
import { loadDemoAnswerKeys } from "../../src/services/demoAssessment.js";
import { paths, practiceQuestions, quizzes } from "../../src/data/learningData.js";

describe("frontend answer-key isolation", () => {
  it("keeps trusted answer and explanation fields out of public curriculum objects", () => {
    for (const path of paths) for (const lesson of path.lessons) {
      expect(lesson.check).not.toHaveProperty("answer");
      expect(lesson.check).not.toHaveProperty("explanation");
    }
    for (const question of practiceQuestions) {
      expect(question).not.toHaveProperty("answer");
      expect(question).not.toHaveProperty("explanation");
    }
    for (const quiz of quizzes) for (const question of quiz.questions) {
      expect(question).not.toHaveProperty("answer");
      expect(question).not.toHaveProperty("explanation");
    }
  });

  it("uses a guarded dynamic import and retains demo as the default mode", async () => {
    expect(APP_DATA_MODE).toBe("demo");
    const source = readFileSync(new URL("../../src/services/demoAssessment.js", import.meta.url), "utf8");
    expect(source).toContain("if (!IS_DEMO_BUILD) return null");
    expect(source).toContain('return import("../data/demoAnswerKeys.js")');
    const keys = await loadDemoAnswerKeys();
    expect(keys.lessonChecks["html-foundations"]).toMatchObject({ answer: 0 });
    expect(keys.practiceQuestions.p1).toMatchObject({ answer: 0 });
  });

  it("does not statically import answer keys or local quiz grading from Student UI modules", () => {
    const curriculum = readFileSync(new URL("../../src/data/learningData.js", import.meta.url), "utf8");
    const activity = readFileSync(new URL("../../src/pages/ActivityPages.jsx", import.meta.url), "utf8");
    const learning = readFileSync(new URL("../../src/pages/LearningPages.jsx", import.meta.url), "utf8");
    const codeWorkspace = readFileSync(new URL("../../src/components/CodeExerciseWorkspace.jsx", import.meta.url), "utf8");
    expect(curriculum).not.toMatch(/answer\s*:\s*\d+/);
    expect(curriculum).not.toMatch(/explanation\s*:/);
    expect(activity).not.toContain("from \"../services/gradingService\"");
    expect(learning).not.toMatch(/lesson\.check\.(answer|explanation)/);
    expect(codeWorkspace).not.toMatch(/import\s*\{[^}]*evaluateCodeExercise[^}]*\}\s*from/);
    expect(codeWorkspace).toContain("loadDemoCodeEvaluator");
  });
});
