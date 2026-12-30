import { describe, expect, it } from "vitest";
import { estimateLessonMinutes, getActiveTrackId, getDueReviews, readLearningProfile, scorePlacement, setActiveTrackId, transitionAdaptiveSkill, writeLearningProfile } from "../../src/services/learningExperience.js";

describe("student learning experience", () => {
  it("scores placement by topic and identifies weak areas", () => {
    expect(scorePlacement([{ topicId: "html", correct: 4, total: 4 }, { topicId: "python", correct: 1, total: 4 }])).toMatchObject({ accuracy: 63, weakAreas: ["python"] });
  });

  it("steps difficulty up after consecutive correct answers and down after misses", () => {
    let skill = { difficulty: 2, streak: 0 };
    skill = transitionAdaptiveSkill(skill, true, 1000);
    skill = transitionAdaptiveSkill(skill, true, 2000);
    expect(skill).toMatchObject({ difficulty: 3, streak: 2 });
    skill = transitionAdaptiveSkill(skill, false, 3000);
    skill = transitionAdaptiveSkill(skill, false, 4000);
    expect(skill).toMatchObject({ difficulty: 2, streak: -2, mastery: "Needs Review" });
  });

  it("schedules and returns due topics in earliest due order", () => {
    const weak = transitionAdaptiveSkill({}, false, 1000);
    const mastered = { ...transitionAdaptiveSkill({ attempts: 4, correct: 4, streak: 2 }, true, 1000), dueAt: 1000 + 14 * 86400000 };
    expect(getDueReviews({ weak, mastered }, 1000 + 2 * 86400000).map((item) => item.topicId)).toEqual(["weak"]);
  });

  it("handles blocked local persistence without breaking learning state", () => {
    const blocked = { getItem() { throw new Error("blocked"); }, setItem() { throw new Error("blocked"); } };
    expect(readLearningProfile(blocked)).toEqual({});
    expect(writeLearningProfile({ skills: {} }, blocked)).toBe(false);
  });

  it("switches tracks and persists a valid active track while falling back from stale ids", () => {
    const values = new Map();
    const storage = { getItem: (key) => values.get(key) || null, setItem: (key, value) => values.set(key, value) };
    const profile = setActiveTrackId({}, "python", storage);
    expect(getActiveTrackId(readLearningProfile(storage), ["html-css", "javascript", "python"])).toBe("python");
    expect(getActiveTrackId({ activeTrackId: "removed-track" }, ["html-css", "python"])).toBe("html-css");
    expect(profile.activeTrackId).toBe("python");
  });

  it("estimates lesson time from the actual concept, code, checkpoint, and drill blocks", () => {
    expect(estimateLessonMinutes({ content: "one two three", code: "a\nb", hasCheckpoint: true, drillCount: 4 })).toBe(8);
    expect(estimateLessonMinutes({ content: "short concept", code: "a", hasCheckpoint: true })).toBe(4);
  });
});
