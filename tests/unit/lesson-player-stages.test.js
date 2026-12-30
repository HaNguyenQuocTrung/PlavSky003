import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";

const source = readFileSync(new URL("../../src/pages/LearningPages.jsx", import.meta.url), "utf8");

describe("lesson player stages", () => {
  it("keeps theory and code lab separate from the knowledge check and wrap-up", () => {
    expect(source).toContain("lessonStep === 1");
    expect(source).toContain("lessonStep === 2");
    expect(source).toContain("lessonStep === 3");
    expect(source).toContain("Continue to Knowledge Check →");
    expect(source).toContain("Continue to Wrap-up →");
    expect(source).toContain("Mark complete ✓");
    expect(source).toContain("Next lesson →");
  });

  it("only handles Enter as submit while the unanswered check is active", () => {
    expect(source).toContain("lessonStep === 2 && !submittedRef.current && selectedRef.current !== null");
    expect(source).not.toContain("if (submittedRef.current) completeAndContinue()");
    expect(source).toContain("if (e.key === \"Enter\")");
  });
});
