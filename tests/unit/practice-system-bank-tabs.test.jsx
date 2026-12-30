// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";

const { bankQuestion } = vi.hoisted(() => ({ bankQuestion: { id: "system-en-1", scope: "system", status: "active", locale: "EN", grade: "7", topic: "Variables", question: "System bank practice prompt", choices: ["A", "B"], correctAnswer: "A" } }));
vi.mock("../../src/context/DemoContext", () => ({ useDemo: () => ({ state: { questionBank: [bankQuestion] }, addActivity: vi.fn(), completePractice: vi.fn() }), pathPercent: () => 0 }));
vi.mock("../../src/context/SettingsContext", () => ({ useUiText: () => (english) => english, useSettings: () => ({ preferences: { language: "EN" } }) }));
vi.mock("../../src/components/CodeExerciseWorkspace", () => ({ CodeExerciseWorkspace: () => null }));

import { Practice } from "../../src/pages/ActivityPages.jsx";

afterEach(() => cleanup());

describe("Practice set separation", () => {
  it("keeps Core practice at six and shows System Bank questions only in its tab", () => {
    render(<MemoryRouter><Practice /></MemoryRouter>);
    expect(screen.getByRole("tab", { name: "Core practice (6)" }).getAttribute("aria-selected")).toBe("true");
    expect(screen.queryByText(bankQuestion.question)).toBeNull();
    fireEvent.click(screen.getByRole("tab", { name: "System Question Bank (1)" }));
    expect(screen.getByText(bankQuestion.question)).toBeTruthy();
    expect(screen.getByRole("combobox", { name: "Locale" }).value).toBe("EN");
    expect(screen.getByRole("combobox", { name: "Grade" }).value).toBe("All");
    expect(screen.getByRole("combobox", { name: "Topic" }).value).toBe("All");
  });
});
