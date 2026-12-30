import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";

const learningPages = readFileSync(new URL("../../src/pages/LearningPages.jsx", import.meta.url), "utf8");
const app = readFileSync(new URL("../../src/App.jsx", import.meta.url), "utf8");

describe("student learning navigation", () => {
  it("keeps placement inside the authenticated app route and links to that route", () => {
    expect(app).toContain('path="/learning-placement" element={<LearningPlacement />}');
    expect(learningPages).toContain('to="/learning-placement"');
    expect(learningPages).not.toMatch(/to="\/">\{tr\("Optional quick placement/);
  });

  it("opens drills in a dedicated view while the lesson keeps its explicit drill link", () => {
    expect(app).toContain('path="/learning-paths/:id/lessons/:lessonId/:view?"');
    expect(learningPages).toContain('view === "drills"');
    expect(learningPages).toContain('/lessons/${lessonId}/drills');
    expect(learningPages).not.toContain('{false && drillQuestions.length');
  });
});
