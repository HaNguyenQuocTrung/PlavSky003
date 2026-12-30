// @vitest-environment jsdom
import React from "react";
import { cleanup, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { afterEach, describe, expect, it, vi } from "vitest";
import { AdminQuestions } from "../../src/pages/AdminManagement.jsx";

const systemQuestion = {
  id: "seeded-system-question",
  question: "PlavSky seeded System Bank visibility check 84f31c9a",
  choices: ["32", "42", "52"],
  correctAnswer: "42",
  explanation: "18 + 24 = 42.",
  subject: "Mathematics",
  type: "Multiple Choice",
  scope: "system",
  status: "active",
};

vi.mock("../../src/context/DemoContext", () => ({
  useDemo: () => ({ state: { authenticated: true, profile: { role: "Admin" }, questionBank: [systemQuestion] } }),
  getStoredAccounts: () => [],
}));
vi.mock("../../src/context/SettingsContext", () => ({ useUiText: () => (english) => english }));

afterEach(() => cleanup());

describe("Admin Questions System Bank visibility", () => {
  it("includes active System Bank records from state.questionBank", () => {
    render(<MemoryRouter><AdminQuestions /></MemoryRouter>);
    expect(screen.getAllByText(systemQuestion.question).length).toBeGreaterThan(0);
    expect(screen.getByText((content) => /^\d+ of \d+ questions$/.test(content))).toBeTruthy();
  });
});
