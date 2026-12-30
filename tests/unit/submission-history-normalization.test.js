import { describe, expect, it } from "vitest";
import { normalizeSubmissionHistory } from "../../src/pages/AssignmentPages.jsx";

describe("submission history rendering data", () => {
  it("handles nulls, non-arrays, partial events and invalid dates", () => {
    expect(normalizeSubmissionHistory(null)).toEqual([]);
    expect(normalizeSubmissionHistory([null, "bad", [], { event: "submitted", createdAt: "not-a-date" }, { event: "manual_grade", createdAt: "2026-12-01T10:00:00Z", grade: { earned: 8, possible: 10 } }])).toEqual([
      { event: "submitted", createdAt: null, grade: null },
      { event: "manual_grade", createdAt: "2026-12-01T10:00:00Z", grade: { earned: 8, possible: 10 } },
    ]);
  });
});
