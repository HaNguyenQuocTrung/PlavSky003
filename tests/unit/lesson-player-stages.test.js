import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";

const source = readFileSync(new URL("../../src/pages/LearningPages.jsx", import.meta.url), "utf8");
const codeWorkspaceSource = readFileSync(new URL("../../src/components/CodeExerciseWorkspace.jsx", import.meta.url), "utf8");

describe("lesson player stages", () => {
  it("starts with the concept, then checks, Code Lab, and Wrap-up", () => {
    expect(source).toContain("const [lessonStep, setLessonStep] = useState(1)");
    expect(source).toContain("1 · Concept");
    expect(source).toContain("2 · Knowledge Check");
    expect(source).toContain("· Code Lab");
    expect(source).toContain("LESSON WRAP-UP");
    expect(source).toContain("Start Knowledge Check →");
    expect(source).toContain("Continue to Code Lab →");
  });

  it("uses one stage shell, disables upcoming stages, and removes the overlapping toggle", () => {
    expect(source).toContain("lesson-stage-shell");
    expect(source).toContain("maxLessonStep < 2");
    expect(source).toContain("maxLessonStep < 3");
    expect(source).toContain("maxLessonStep < 4");
    expect(source).toContain("setMaxLessonStep((visited) => Math.max(visited, lessonStep))");
    expect(source).toContain("KEY TAKEAWAY");
    expect(source).not.toContain("TL;DR {showSummary");
  });

  it("isolates visible stages and skips Code Lab directly to Wrap-up", () => {
    expect(source).toContain("{lessonStep === 1 && <section");
    expect(source).toContain("{lessonStep === 2 && activeCheck && <section");
    expect(source).toContain("hidden={lessonStep !== 3}");
    expect(source).toContain("onClick={() => setLessonStep(4)}>Skip Code Lab and continue");
    expect(source).toContain("{lessonStep === 4 && <section className=\"lesson-wrap-up lesson-stage-shell\"");
    expect(source).toContain("window.scrollTo({ top: 0, left: 0, behavior: \"instant\" })");
  });

  it("keeps answers and editor state while navigating between isolated stages", () => {
    expect(source).toContain("[answerKey]: { ...a[answerKey], selected: i, submitted: false }");
    expect(source).toContain("[answerKey]: { ...a[answerKey], submitted: true, result }");
    expect(source).toContain('<section className="lesson-code-stage lesson-stage-shell" aria-label="Code Lab" hidden={lessonStep !== 3}');
    expect(source).toContain("answers[answerKey]?.result");
  });

  it("shows a terms glossary in Wrap-up", () => {
    expect(source).toContain("Terms you saw");
    for (const term of ["html", "head", "body", "header", "div"]) expect(source).toContain(`[\"${term}\"`);
  });

  it("renders Expected Output beside the live preview", () => {
    expect(codeWorkspaceSource).toContain("Expected Output");
    expect(codeWorkspaceSource).toContain("className=\"code-exercise__preview-pair\"");
    expect(codeWorkspaceSource).toContain("Live preview");
    expect(codeWorkspaceSource).toContain("expectedOutput ||");
  });

  it("preserves per-question feedback and Enter progression", () => {
    expect(source).toContain("if (lessonStep === 2)");
    expect(source).toContain("if (!submittedRef.current && selectedRef.current !== null) submitAnswer()");
    expect(source).toContain("setQuestionIndex((value) => value + 1)");
    expect(source).toContain("else setLessonStep(lessonRef.current?.code ? 3 : 4)");
    expect(source).toContain("onCheckResult={setLabPassed}");
  });
});
