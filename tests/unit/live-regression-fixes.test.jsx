// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { readFileSync } from "node:fs";
import { MemoryRouter, Route, Routes } from "react-router-dom";

const { mockStart } = vi.hoisted(() => ({ mockStart: vi.fn() }));

vi.mock("../../src/context/DemoContext", () => ({
  getStoredAccounts: () => [],
  useDemo: () => ({
    state: { authenticated: true, profile: { role: "Student" } },
    getAssignmentForCurrentUser: () => ({
      id: "assignment-1", title: "Responsive layout", className: "Class 1",
      instructions: "Complete the task.", status: "published", questions: [],
      totalPoints: 1, startDate: "2026-01-01T00:00:00.000Z",
      dueDate: "2099-01-01T00:00:00.000Z", allowLateSubmissions: false,
    }),
    getStudentAssignmentSubmission: () => null,
    startStudentAssignment: mockStart,
    saveStudentAssignmentProgress: vi.fn(),
    submitStudentAssignment: vi.fn(),
    loadAssignmentSubmissionHistory: vi.fn(),
  }),
}));
vi.mock("../../src/context/SettingsContext", () => ({ useUiText: () => (english) => english }));

import { StudentAssignmentAttempt } from "../../src/pages/AssignmentPages.jsx";

afterEach(() => {
  cleanup();
  mockStart.mockReset();
});

describe("live regression fixes", () => {
  it("keeps history copy in a flexible column and timestamps on one line", () => {
    const appCss = readFileSync("src/styles/app.css", "utf8");
    const studioCss = readFileSync("src/styles/studio-dark.css", "utf8");
    expect(appCss).toMatch(/\.history-list > \.history-entry > div\s*\{[^}]*min-width:\s*0;[^}]*overflow-wrap:\s*normal;/s);
    expect(appCss).toMatch(/\.history-list > \.history-entry > time\s*\{[^}]*white-space:\s*nowrap;/s);
    expect(studioCss).toMatch(/\.studio-history-ledger > \.history-entry > div\s*\{[^}]*min-width:\s*0;/s);
    expect(studioCss).toMatch(/\.studio-history-ledger > \.history-entry > time\s*\{[^}]*white-space:\s*nowrap;/s);
    expect(studioCss).toMatch(/@media \(max-width: 620px\)[\s\S]*?\.studio-history-ledger > \.history-entry\s*\{[^}]*minmax\(0, 1fr\)[^}]*max-content/s);
  });

  it("shows the exact draft-start rejection and clears its loading state", async () => {
    mockStart.mockResolvedValue({ error: "You are not enrolled in this classroom." });
    render(<MemoryRouter initialEntries={["/assignments/assignment-1"]}>
      <Routes><Route path="/assignments/:assignmentId" element={<StudentAssignmentAttempt />} /></Routes>
    </MemoryRouter>);

    const button = screen.getByRole("button", { name: "Start assignment" });
    fireEvent.click(button);
    expect((await screen.findByRole("alert")).textContent).toContain("You are not enrolled in this classroom.");
    await waitFor(() => expect(screen.getByRole("button", { name: "Start assignment" }).disabled).toBe(false));
    expect(mockStart).toHaveBeenCalledWith("assignment-1", expect.objectContaining({ id: "assignment-1" }));
  });

  it("prevents duplicate starts while the draft request is pending", async () => {
    let resolveStart;
    mockStart.mockReturnValue(new Promise((resolve) => { resolveStart = resolve; }));
    render(<MemoryRouter initialEntries={["/assignments/assignment-1"]}>
      <Routes><Route path="/assignments/:assignmentId" element={<StudentAssignmentAttempt />} /></Routes>
    </MemoryRouter>);
    const button = screen.getByRole("button", { name: "Start assignment" });
    fireEvent.click(button);
    expect(screen.getByRole("button", { name: "Starting…" }).disabled).toBe(true);
    fireEvent.click(screen.getByRole("button", { name: "Starting…" }));
    expect(mockStart).toHaveBeenCalledTimes(1);
    resolveStart({ success: true });
    await screen.findByRole("status");
    expect(screen.getByRole("button", { name: "Start assignment" }).disabled).toBe(false);
  });
});
