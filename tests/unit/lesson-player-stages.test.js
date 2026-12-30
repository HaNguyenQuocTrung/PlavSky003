import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";

const source = readFileSync(new URL("../../src/pages/LearningPages.jsx", import.meta.url), "utf8");
const codeWorkspaceSource = readFileSync(new URL("../../src/components/CodeExerciseWorkspace.jsx", import.meta.url), "utf8");

describe("lesson player stages", () => {
  it("advances on Enter after feedback and submits before feedback", () => {
    expect(source).toContain("if (!submittedRef.current && selectedRef.current !== null) submitAnswer()");
    expect(source).toContain("else if (submittedRef.current)");
    expect(source).toContain("setQuestionIndex((value) => value + 1)");
    expect(source).toContain("else setLessonStep(3)");
  });

  it("does not let Enter skip an unpassed Code Lab and unlocks after passing checks", () => {
    expect(source).toContain("const [labPassed, setLabPassed] = useState(false)");
    expect(source).toContain("onCheckResult={setLabPassed}");
    expect(source).toContain("if (!lessonRef.current?.code || labPassed) setLessonStep");
    expect(source).toContain("disabled={!!lesson.code && !labPassed}");
    expect(source).toContain("Skip Code Lab and continue");
    expect(source).toContain("className=\"lesson-skip-button\"");
    expect(source).toContain("className=\"lesson-navigation-actions\"");
    expect(codeWorkspaceSource).toContain("onCheckResult?.(checks.length > 0 && checks.every((item) => item.passed))");
  });

  it("supports Back and clickable stage navigation while preserving question state", () => {
    expect(source).toContain("← Back to Theory / Code Lab");
    expect(source).toContain("← Back to Knowledge Check");
    expect(source).toContain("← Previous question");
    expect(source).toContain("onClick={() => setLessonStep(1)}");
    expect(source).toContain("onClick={() => setLessonStep(2)}");
    expect(source).toContain("onClick={() => setLessonStep(3)}");
    expect(source).toContain("[answerKey]: { ...a[answerKey], selected: i, submitted: false }");
    expect(source).toContain("[answerKey]: { ...a[answerKey], submitted: true, result }");
    expect(source).toContain("answers[answerKey]?.result");
  });

  it("keeps Enter progression scoped to submitted questions in multi-question checks", () => {
    expect(source).toContain("if (lessonStep === 2)");
    expect(source).toContain("if (!submittedRef.current && selectedRef.current !== null) submitAnswer()");
    expect(source).toContain("if (questionIndex < lessonChecks.length - 1) { setQuestionIndex((value) => value + 1); }");
    expect(source).toContain("else setLessonStep(3)");
    expect(source).toContain("if (isTypingTarget() || e.metaKey || e.ctrlKey || e.altKey) return;");
  });

  it("automatically completes when advancing to the next lesson", () => {
    expect(source).toContain("const nextLesson = async () =>");
    expect(source).toContain("await completeLesson(id, lesson.id)");
    expect(source).toContain("onClick={nextLesson}");
    expect(source).not.toContain("Mark complete ✓");
  });

  it("supports optional code labs and any number of checks", () => {
    expect(source).toContain("Array.isArray(lesson?.checks) ? lesson.checks : lesson?.check ? [lesson.check] : []");
    expect(source).toContain("{lesson.code && <CodeExerciseWorkspace");
    expect(source).toContain("lessonChecks.length ? 2 : 3");
    expect(source).toContain("lessonChecks.length - 1");
  });
});
