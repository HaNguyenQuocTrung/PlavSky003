// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";

const { bankQuestion } = vi.hoisted(() => ({
  bankQuestion: {
    id: "system-en-1",
    scope: "system",
    status: "active",
    locale: "EN",
    grade: "7",
    topic: "Variables",
    question: "System bank practice prompt",
    choices: ["A", "B", "C", "D"],
    correctAnswer: "A",
  },
}));
vi.mock("../../src/context/DemoContext", () => ({
  useDemo: () => ({ state: { questionBank: [bankQuestion] }, addActivity: vi.fn(), completePractice: vi.fn() }),
  pathPercent: () => 0,
}));
vi.mock("../../src/context/SettingsContext", () => ({
  useUiText: () => (english) => english,
  useSettings: () => ({ preferences: { language: "EN" } }),
}));
vi.mock("../../src/components/CodeExerciseWorkspace", () => ({
  CodeExerciseWorkspace: () => <div data-testid="code-lab-widget">Code Lab</div>,
}));

import { Practice } from "../../src/pages/ActivityPages.jsx";
import { practiceQuestions } from "../../src/data/learningData.js";

afterEach(() => cleanup());

describe("Practice mode tabs – MC vs Code Lab isolation", () => {
  it("defaults to Multiple-choice questions tab with MC content visible", () => {
    render(<MemoryRouter><Practice /></MemoryRouter>);
    expect(screen.getByRole("tab", { name: "Multiple-choice questions" }).getAttribute("aria-selected")).toBe("true");
    expect(screen.getByRole("tab", { name: "Code Lab" }).getAttribute("aria-selected")).toBe("false");
    // MC content is visible
    expect(screen.getByRole("tab", { name: `Core practice (${practiceQuestions.length})` })).toBeTruthy();
    // Code Lab widget is hidden
    expect(screen.queryByTestId("code-lab-widget")).toBeNull();
  });

  it("switches to Code Lab tab and shows only the Code Lab widget", () => {
    render(<MemoryRouter><Practice /></MemoryRouter>);
    fireEvent.click(screen.getByRole("tab", { name: "Code Lab" }));
    expect(screen.getByRole("tab", { name: "Code Lab" }).getAttribute("aria-selected")).toBe("true");
    expect(screen.getByTestId("code-lab-widget")).toBeTruthy();
    // MC question-set row not rendered
    expect(screen.queryByRole("tab", { name: `Core practice (${practiceQuestions.length})` })).toBeNull();
  });

  it("Code Lab is not rendered while on MC tab", () => {
    render(<MemoryRouter><Practice /></MemoryRouter>);
    expect(screen.queryByTestId("code-lab-widget")).toBeNull();
  });

  it("MC questions are not rendered while on Code Lab tab", () => {
    render(<MemoryRouter><Practice /></MemoryRouter>);
    fireEvent.click(screen.getByTestId("tab-code-lab"));
    expect(screen.queryByTestId("practice-shortcut-hint")).toBeNull();
  });
});

describe("Practice set separation (MC mode)", () => {
  it("keeps Core practice at 36 and shows System Bank questions only in its tab", () => {
    render(<MemoryRouter><Practice /></MemoryRouter>);
    expect(screen.getByRole("tab", { name: `Core practice (${practiceQuestions.length})` }).getAttribute("aria-selected")).toBe("true");
    expect(screen.queryByText(bankQuestion.question)).toBeNull();
    fireEvent.click(screen.getByRole("tab", { name: "System Question Bank (1)" }));
    expect(screen.getByText(bankQuestion.question)).toBeTruthy();
    expect(screen.getByRole("combobox", { name: "Locale" }).value).toBe("EN");
    expect(screen.getByRole("combobox", { name: "Grade" }).value).toBe("All");
    expect(screen.getByRole("combobox", { name: "Topic" }).value).toBe("All");
  });
});
