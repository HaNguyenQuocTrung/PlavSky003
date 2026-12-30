import { describe, expect, it } from "vitest";
import { paths, quizzes } from "../../src/data/learningData.js";
import { selectTopicDrillQuestions } from "../../src/data/topicDrills.js";

const q = (id, topic, overrides = {}) => ({ id, scope: "system", status: "active", locale: "EN", grade: "7", topic, question: id, choices: ["a", "b"], ...overrides });

describe("topic drill selection", () => {
  const path = { id: "html-css", title: "HTML & CSS", domain: "Web development" };
  const lesson = { id: "html-foundations", title: "HTML foundations" };

  it("prefers matching topic tags and respects locale and grade", () => {
    const selected = selectTopicDrillQuestions({ questions: [q("match", "HTML Foundations"), q("other", "Python"), q("vi", "HTML Foundations", { locale: "VI" }), q("grade", "HTML Foundations", { grade: "8" })], path, lesson, locale: "EN", grade: "7", random: () => 0 });
    expect(selected.map((item) => item.id)).toEqual(["match"]);
  });

  it("uses a safe locale/grade fallback when exact tags are sparse and caps sets at ten", () => {
    const questions = Array.from({ length: 15 }, (_, i) => q(`fallback-${i}`, `Unrelated ${i}`));
    expect(selectTopicDrillQuestions({ questions, path, lesson, size: 20 }).map((item) => item.id)).toHaveLength(10);
  });

  it("deduplicates answered IDs and excludes inactive or non-system records", () => {
    const questions = [q("one", "HTML Foundations"), q("two", "HTML Foundations"), q("off", "HTML Foundations", { status: "draft" }), q("owned", "HTML Foundations", { scope: "teacher" })];
    expect(selectTopicDrillQuestions({ questions, path, lesson, answeredIds: ["one", "one"] }).map((item) => item.id)).toEqual(["two"]);
  });

  it("keeps authored lesson and quiz counts independent of the System Bank", () => {
    expect(paths.find((item) => item.id === "html-css").lessons).toHaveLength(4);
    expect(quizzes.find((item) => item.pathId === "html-css").questions).toHaveLength(3);
  });
});
