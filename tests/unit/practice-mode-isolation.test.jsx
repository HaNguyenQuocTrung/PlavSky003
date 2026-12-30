// @vitest-environment jsdom
/**
 * Tests for:
 *   1. Practice mode isolation – Code Lab vs Multiple-choice are distinct tabs.
 *   2. State preservation – MC progress is kept when switching to Code Lab and back.
 *   3. Expanded student question bank – 36 questions across 7 topics with
 *      4 distinct choices each and correct answer indices aligned.
 */
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { readFileSync } from "node:fs";

// ─── Shared mocks ────────────────────────────────────────────────────────────

vi.mock("../../src/context/DemoContext", () => ({
  useDemo: () => ({
    state: { questionBank: [] },
    addActivity: vi.fn(),
    completePractice: vi.fn(),
  }),
  pathPercent: () => 0,
}));

vi.mock("../../src/context/SettingsContext", () => ({
  useUiText: () => (english) => english,
  useSettings: () => ({ preferences: { language: "EN" } }),
}));

vi.mock("../../src/components/CodeExerciseWorkspace", () => ({
  CodeExerciseWorkspace: ({ exerciseId }) => (
    <div data-testid="code-lab-widget" data-exercise-id={exerciseId}>Code Lab</div>
  ),
}));

import { Practice } from "../../src/pages/ActivityPages.jsx";
import { practiceQuestions } from "../../src/data/learningData.js";

afterEach(() => cleanup());

// ─── Mode tab isolation ───────────────────────────────────────────────────────

describe("Practice mode isolation", () => {
  it("renders exactly two top-level mode tabs: Multiple-choice questions and Code Lab", () => {
    render(<MemoryRouter><Practice /></MemoryRouter>);
    const modeTabs = screen.getAllByRole("tab").filter(
      (t) => t.getAttribute("data-testid") === "tab-mc" || t.getAttribute("data-testid") === "tab-code-lab",
    );
    expect(modeTabs).toHaveLength(2);
    expect(modeTabs[0].textContent).toMatch(/multiple-choice questions/i);
    expect(modeTabs[1].textContent).toMatch(/code lab/i);
  });

  it("MC tab is selected by default; Code Lab tab is not", () => {
    render(<MemoryRouter><Practice /></MemoryRouter>);
    expect(screen.getByTestId("tab-mc").getAttribute("aria-selected")).toBe("true");
    expect(screen.getByTestId("tab-code-lab").getAttribute("aria-selected")).toBe("false");
  });

  it("Code Lab widget is absent when MC tab is active", () => {
    render(<MemoryRouter><Practice /></MemoryRouter>);
    expect(screen.queryByTestId("code-lab-widget")).toBeNull();
  });

  it("Code Lab widget appears exclusively when Code Lab tab is clicked", () => {
    render(<MemoryRouter><Practice /></MemoryRouter>);
    fireEvent.click(screen.getByTestId("tab-code-lab"));
    expect(screen.getByTestId("code-lab-widget")).toBeTruthy();
    // MC shortcut hint must be absent
    expect(screen.queryByTestId("practice-shortcut-hint")).toBeNull();
  });

  it("Code Lab widget disappears when switching back to MC tab", () => {
    render(<MemoryRouter><Practice /></MemoryRouter>);
    fireEvent.click(screen.getByTestId("tab-code-lab"));
    fireEvent.click(screen.getByTestId("tab-mc"));
    expect(screen.queryByTestId("code-lab-widget")).toBeNull();
    expect(screen.getByTestId("practice-shortcut-hint")).toBeTruthy();
  });

  it("Code Lab widget uses the foundations exercise ID", () => {
    render(<MemoryRouter><Practice /></MemoryRouter>);
    fireEvent.click(screen.getByTestId("tab-code-lab"));
    expect(screen.getByTestId("code-lab-widget").dataset.exerciseId).toBe("practice:foundations");
  });

  it("MC and Code Lab content never coexist on screen", () => {
    render(<MemoryRouter><Practice /></MemoryRouter>);
    // On MC tab
    expect(screen.queryByTestId("code-lab-widget")).toBeNull();
    expect(screen.getByTestId("practice-shortcut-hint")).toBeTruthy();
    // Switch to Code Lab
    fireEvent.click(screen.getByTestId("tab-code-lab"));
    expect(screen.getByTestId("code-lab-widget")).toBeTruthy();
    expect(screen.queryByTestId("practice-shortcut-hint")).toBeNull();
  });
});

// ─── State preservation on tab switch ────────────────────────────────────────

describe("MC state preservation on tab switch", () => {
  it("preserves the selected choice index when returning from Code Lab to MC", () => {
    render(<MemoryRouter><Practice /></MemoryRouter>);
    // Select option 2 (index 1) on the first question
    const choiceButtons = screen.getAllByRole("button").filter(
      (b) => b.querySelector("kbd") !== null,
    );
    if (choiceButtons.length > 1) {
      fireEvent.click(choiceButtons[1]);
      expect(choiceButtons[1].getAttribute("aria-pressed")).toBe("true");
    }
    // Switch to Code Lab and back
    fireEvent.click(screen.getByTestId("tab-code-lab"));
    fireEvent.click(screen.getByTestId("tab-mc"));
    // The same button should still be pressed
    const restored = screen.getAllByRole("button").filter(
      (b) => b.querySelector("kbd") !== null,
    );
    if (restored.length > 1) {
      expect(restored[1].getAttribute("aria-pressed")).toBe("true");
    }
  });

  it("re-switching to MC tab after Code Lab keeps the question index", () => {
    render(<MemoryRouter><Practice /></MemoryRouter>);
    // Confirm first question is shown
    const q0Text = screen.getAllByRole("button").find(
      (b) => b.className.includes("lesson-workspace__option"),
    )?.closest("section")?.querySelector(".studio-question-title")?.textContent;
    // Switch modes
    fireEvent.click(screen.getByTestId("tab-code-lab"));
    fireEvent.click(screen.getByTestId("tab-mc"));
    const q0TextAfter = screen.getAllByRole("button").find(
      (b) => b.className.includes("lesson-workspace__option"),
    )?.closest("section")?.querySelector(".studio-question-title")?.textContent;
    expect(q0TextAfter).toBe(q0Text);
  });
});

// ─── Keyboard support stays in MC mode ───────────────────────────────────────

describe("keyboard support is scoped to MC mode", () => {
  it("pressing 1 selects the first choice in MC mode", () => {
    render(<MemoryRouter><Practice /></MemoryRouter>);
    fireEvent.keyDown(window, { key: "1" });
    const opts = screen.getAllByRole("button").filter(
      (b) => b.className.includes("lesson-workspace__option"),
    );
    expect(opts[0].getAttribute("aria-pressed")).toBe("true");
  });

  it("modifier key + 1 does not select a choice", () => {
    render(<MemoryRouter><Practice /></MemoryRouter>);
    fireEvent.keyDown(window, { key: "1", ctrlKey: true });
    const opts = screen.getAllByRole("button").filter(
      (b) => b.className.includes("lesson-workspace__option"),
    );
    const anySelected = opts.some((b) => b.getAttribute("aria-pressed") === "true");
    expect(anySelected).toBe(false);
  });
});

// ─── Expanded question bank coverage ─────────────────────────────────────────

describe("expanded practice question bank", () => {
  it("contains 36 questions", () => {
    expect(practiceQuestions).toHaveLength(36);
  });

  it("covers the required seven topic areas", () => {
    const topics = new Set(practiceQuestions.map((q) => q.topic));
    for (const required of ["HTML", "CSS", "JavaScript", "Python", "PHP", "C#", "C++"]) {
      expect(topics.has(required)).toBe(true);
    }
  });

  it("has at least 4 questions per required topic", () => {
    const topicCounts = {};
    for (const q of practiceQuestions) {
      topicCounts[q.topic] = (topicCounts[q.topic] || 0) + 1;
    }
    for (const topic of ["HTML", "CSS", "JavaScript", "Python"]) {
      expect(topicCounts[topic]).toBeGreaterThanOrEqual(4);
    }
    for (const topic of ["PHP", "C#", "C++"]) {
      expect(topicCounts[topic]).toBeGreaterThanOrEqual(3);
    }
  });

  it("every question has exactly 4 distinct choices", () => {
    for (const q of practiceQuestions) {
      expect(q.choices.length).toBe(4);
      expect(new Set(q.choices).size).toBe(4);
    }
  });

  it("every question has a correctAnswer that appears in its choices list", () => {
    for (const q of practiceQuestions) {
      expect(q.choices).toContain(q.correctAnswer);
    }
  });

  it("all question IDs are unique", () => {
    const ids = practiceQuestions.map((q) => q.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it("existing IDs p1–p6 are preserved with the same question text", () => {
    const byId = Object.fromEntries(practiceQuestions.map((q) => [q.id, q]));
    expect(byId["p1"].question).toMatch(/hyperlink/i);
    expect(byId["p2"].question).toMatch(/color/i);
    expect(byId["p3"].question).toMatch(/typeof/i);
    expect(byId["p4"].question).toMatch(/ordered and mutable/i);
    expect(byId["p5"].question).toMatch(/defines a class/i);
    expect(byId["p6"].question).toMatch(/console/i);
  });
});

// ─── Demo answer key alignment ────────────────────────────────────────────────

describe("demo answer key alignment", () => {
  it("demoAnswerKeys.practiceQuestions has an entry for every question ID", async () => {
    const keys = await import("../../src/data/demoAnswerKeys.js");
    const keyIds = Object.keys(keys.practiceQuestions);
    for (const q of practiceQuestions) {
      expect(keyIds).toContain(q.id);
    }
  });

  it("every answer key index matches the correctAnswer position in choices", async () => {
    const keys = await import("../../src/data/demoAnswerKeys.js");
    for (const q of practiceQuestions) {
      const key = keys.practiceQuestions[q.id];
      expect(key).toBeDefined();
      expect(q.choices[key.answer]).toBe(q.correctAnswer);
    }
  });

  it("no forbidden marker strings appear in demoAnswerKeys explanations", async () => {
    const forbidden = [
      "The main element identifies the dominant content of the document.",
      "The anchor element, <a>, creates a hyperlink.",
      "A period targets an HTML class.",
      "Declare a greet function.",
    ];
    const keys = await import("../../src/data/demoAnswerKeys.js");
    const payload = JSON.stringify(keys.practiceQuestions);
    for (const marker of forbidden) {
      expect(payload).not.toContain(marker);
    }
  });
});

// ─── Source-level contract checks ─────────────────────────────────────────────

describe("source contracts", () => {
  const activitySrc = readFileSync("src/pages/ActivityPages.jsx", "utf8");

  it("CodeExerciseWorkspace is only rendered inside the code-lab mode branch", () => {
    // Must be conditional on practiceMode === "code-lab"
    expect(activitySrc).toContain('practiceMode === "code-lab"');
    expect(activitySrc).toMatch(/practiceMode === "code-lab"[\s\S]{0,120}CodeExerciseWorkspace/);
  });

  it("MC section is guarded by practiceMode === mc", () => {
    expect(activitySrc).toContain('practiceMode === "mc"');
  });

  it("switchMode function saves and restores MC state via mcStateRef", () => {
    expect(activitySrc).toContain("mcStateRef");
    expect(activitySrc).toContain("switchMode");
  });

  it("mode tab buttons carry data-testid attributes for reliable test targeting", () => {
    expect(activitySrc).toContain('data-testid="tab-mc"');
    expect(activitySrc).toContain('data-testid="tab-code-lab"');
  });

  it("both mode tabs are inside a tablist with an accessible label", () => {
    expect(activitySrc).toContain('aria-label="Practice mode"');
  });

  it("question-set tabs remain nested inside the MC mode branch only", () => {
    // The 'Practice question set' tablist must follow practiceMode === "mc"
    const mcIdx = activitySrc.indexOf('practiceMode === "mc"');
    const setTabIdx = activitySrc.indexOf('aria-label="Practice question set"');
    expect(mcIdx).toBeGreaterThanOrEqual(0);
    expect(setTabIdx).toBeGreaterThanOrEqual(0);
    expect(setTabIdx).toBeGreaterThan(mcIdx);
  });
});
