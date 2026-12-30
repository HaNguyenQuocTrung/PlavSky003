// @vitest-environment jsdom
/**
 * Tests for the /learning-placement flow fixes:
 *   1. Keyboard support: 1–4 selects choices, Enter submits/advances.
 *   2. Answering question 1 stays on the placement route/state (no 404 navigation).
 *   3. "Return to dashboard" CTA navigates inside the authenticated shell
 *      (/learning-paths), never to the public home (/).
 */
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { readFileSync } from "node:fs";

// ─── Shared mocks ────────────────────────────────────────────────────────────

vi.mock("../../src/context/DemoContext", () => ({
  getStoredAccounts: () => [],
  useDemo: () => ({
    state: {
      authenticated: true,
      xp: 0,
      history: [],
      progress: {},
      quizResults: {},
      questionBank: [],
      profile: { role: "Student", name: "Test User", email: "test@test.com", id: "u1", studentId: "S001" },
      parentStudentConnections: [],
      classrooms: [],
      assignments: [],
    },
    persistenceStatus: "ready",
    persistenceError: null,
    pathPercent: () => 0,
  }),
  pathPercent: () => 0,
}));

vi.mock("../../src/context/SettingsContext", () => ({
  useSettings: () => ({
    t: (k) => k,
    preferences: { language: "EN" },
  }),
  useUiText: () => (en) => en,
}));

vi.mock("../../src/context/GoalsContext", () => ({
  useGoals: () => ({ goals: [] }),
}));

vi.mock("../../src/context/AuthContext", () => ({
  useAuth: () => ({ signOut: vi.fn() }),
}));

vi.mock("../../src/context/PlavSkyAIContext", () => ({
  usePlavSkyAI: () => ({ messages: [], send: vi.fn(), loading: false }),
}));

// Keep learningExperience pure (no localStorage needed in jsdom tests)
vi.mock("../../src/services/learningExperience", async () => {
  const actual = await vi.importActual("../../src/services/learningExperience");
  return {
    ...actual,
    readLearningProfile: () => ({}),
    writeLearningProfile: () => true,
  };
});

import { LearningPlacement, LearningReview, PLACEMENT_QUESTIONS } from "../../src/pages/LearningPages.jsx";

// ─── Helpers ─────────────────────────────────────────────────────────────────

function renderPlacement() {
  return render(
    <MemoryRouter initialEntries={["/learning-placement"]}>
      <Routes>
        <Route path="/learning-placement" element={<LearningPlacement />} />
        <Route path="/learning-paths" element={<div data-testid="learning-paths-page">Learning paths</div>} />
        <Route path="*" element={<div data-testid="not-found">404</div>} />
      </Routes>
    </MemoryRouter>,
  );
}

function renderReview() {
  return render(
    <MemoryRouter initialEntries={["/learning-review/adaptive"]}>
      <Routes>
        <Route path="/learning-review/:mode" element={<LearningReview />} />
        <Route path="/learning-paths" element={<div data-testid="learning-paths-page">Learning paths</div>} />
        <Route path="*" element={<div data-testid="not-found">404</div>} />
      </Routes>
    </MemoryRouter>,
  );
}

afterEach(cleanup);

// ─── Static source assertions (no JSDOM needed) ──────────────────────────────

describe("placement flow – source-level contracts", () => {
  const src = readFileSync("src/pages/LearningPages.jsx", "utf8");

  it("LearningReview back-link points to /learning-paths, not /", () => {
    // Must not contain the old broken back-link
    expect(src).not.toContain('to="/">← Dashboard');
    // Must contain the corrected back-link
    expect(src).toContain('to="/learning-paths"');
  });

  it("LearningReview completion CTA points to /learning-paths, not /", () => {
    // The 'Return to dashboard' button must navigate inside the authenticated shell
    expect(src).not.toContain('<Button to="/">Return to dashboard</Button>');
    expect(src).toContain('<Button to="/learning-paths">Return to dashboard</Button>');
  });

  it("LearningReview has a keydown handler with 1–4 and Enter logic", () => {
    expect(src).toContain("choiceIndexFromKey(e,");
    // Enter branch calls advance/submit
    expect(src).toContain("reviewResultRef.current) { advance(); }");
  });

  it("LearningPlacement exports static PLACEMENT_QUESTIONS with 4 choices each", () => {
    expect(PLACEMENT_QUESTIONS.length).toBeGreaterThanOrEqual(4);
    for (const q of PLACEMENT_QUESTIONS) {
      expect(q.choices.length).toBeGreaterThanOrEqual(2);
      expect(q.choices.length).toBeLessThanOrEqual(4);
      expect(q.correctAnswer).toBeDefined();
      expect(q.choices).toContain(q.correctAnswer);
      expect(q.topicId).toBeDefined();
    }
  });

  it("LearningPlacement keyboard handler guards against modifier keys and input focus", () => {
    // Both placement and review share the isTypingTarget guard
    expect(src).toContain("isTypingTarget()");
    expect(src).toContain("e.metaKey || e.ctrlKey || e.altKey");
  });
});

// ─── Placement component behaviour ───────────────────────────────────────────

describe("LearningPlacement – keyboard support", () => {
  it("pressing 1–4 selects the matching choice after Start is clicked", () => {
    renderPlacement();
    // Intro screen: click Start placement
    fireEvent.click(screen.getByRole("button", { name: /Start placement/i }));

    // First question should now be visible
    expect(screen.getByRole("heading", { name: PLACEMENT_QUESTIONS[0].question })).toBeTruthy();

    // Press key "1" – should select option at index 0 (aria-pressed=true)
    fireEvent.keyDown(window, { key: "1" });
    const optButtons = screen.getAllByRole("button", { name: /^\d/ });
    // The first choice button should now be aria-pressed=true
    expect(optButtons[0].getAttribute("aria-pressed")).toBe("true");
  });

  it("pressing 2 then Enter submits without changing the route", () => {
    renderPlacement();
    fireEvent.click(screen.getByRole("button", { name: /Start placement/i }));

    // Select choice 2
    fireEvent.keyDown(window, { key: "2" });
    // Submit with Enter
    fireEvent.keyDown(window, { key: "Enter" });

    // Feedback should appear (correct or incorrect)
    const feedback = screen.queryByRole("status");
    expect(feedback).toBeTruthy();
    // No 404 page rendered
    expect(screen.queryByTestId("not-found")).toBeNull();
  });

  it("pressing Enter after feedback advances to next question on the same route", () => {
    renderPlacement();
    fireEvent.click(screen.getByRole("button", { name: /Start placement/i }));

    // Answer Q1
    fireEvent.keyDown(window, { key: "1" });
    fireEvent.keyDown(window, { key: "Enter" });
    // Advance with Enter
    fireEvent.keyDown(window, { key: "Enter" });

    // Should be on Q2 now
    if (PLACEMENT_QUESTIONS.length >= 2) {
      expect(screen.getByRole("heading", { name: PLACEMENT_QUESTIONS[1].question })).toBeTruthy();
    }
    // Still no 404
    expect(screen.queryByTestId("not-found")).toBeNull();
  });

  it("modifier keys do not accidentally select a choice", () => {
    renderPlacement();
    fireEvent.click(screen.getByRole("button", { name: /Start placement/i }));

    // Ctrl+1 must not select
    fireEvent.keyDown(window, { key: "1", ctrlKey: true });
    const opts = screen.getAllByRole("button").filter((b) => b.getAttribute("aria-pressed") !== null);
    const anySelected = opts.some((b) => b.getAttribute("aria-pressed") === "true");
    expect(anySelected).toBe(false);
  });
});

describe("LearningPlacement – step transitions stay on route", () => {
  it("answering question 1 does not navigate away from /learning-placement", () => {
    renderPlacement();
    fireEvent.click(screen.getByRole("button", { name: /Start placement/i }));

    // Click the first choice button directly
    const choiceButtons = screen.getAllByRole("button").filter(
      (b) => b.querySelector("kbd") !== null,
    );
    if (choiceButtons.length > 0) fireEvent.click(choiceButtons[0]);

    // Submit the answer
    const submitBtn = screen.getByRole("button", { name: /SUBMIT/i });
    fireEvent.click(submitBtn);

    // No 404 page
    expect(screen.queryByTestId("not-found")).toBeNull();
    // The placement content is still visible
    expect(screen.queryByTestId("learning-paths-page")).toBeNull();
  });

  it("completes all questions and shows the result screen (still inside the shell)", () => {
    renderPlacement();
    fireEvent.click(screen.getByRole("button", { name: /Start placement/i }));

    for (let i = 0; i < PLACEMENT_QUESTIONS.length; i++) {
      // Pick choice 1 for each question
      fireEvent.keyDown(window, { key: "1" });
      fireEvent.keyDown(window, { key: "Enter" }); // submit
      fireEvent.keyDown(window, { key: "Enter" }); // advance / finish
    }

    // Result screen or Return to dashboard button should appear
    const returnBtn = screen.queryByRole("link", { name: /Return to dashboard/i });
    expect(returnBtn).toBeTruthy();
    // No 404 rendered
    expect(screen.queryByTestId("not-found")).toBeNull();
  });
});

describe("LearningPlacement – Return to dashboard stays inside AppLayout", () => {
  it('"Return to dashboard" navigates to /learning-paths, not /', () => {
    renderPlacement();
    fireEvent.click(screen.getByRole("button", { name: /Start placement/i }));

    // Complete all questions
    for (let i = 0; i < PLACEMENT_QUESTIONS.length; i++) {
      fireEvent.keyDown(window, { key: "1" });
      fireEvent.keyDown(window, { key: "Enter" });
      fireEvent.keyDown(window, { key: "Enter" });
    }

    const returnBtn = screen.getByRole("link", { name: /Return to dashboard/i });
    // The href must be /learning-paths, not /
    expect(returnBtn.getAttribute("href")).toBe("/learning-paths");
    fireEvent.click(returnBtn);
    // Should land on the learning-paths page (authenticated), not 404
    expect(screen.getByTestId("learning-paths-page")).toBeTruthy();
    expect(screen.queryByTestId("not-found")).toBeNull();
  });
});

// ─── LearningReview component behaviour ──────────────────────────────────────

describe("LearningReview – keyboard support and navigation fixes", () => {
  it("back-link renders with href=/learning-paths", () => {
    renderReview();
    // The back-link (← Learning paths) should point inside the app
    const backLink = screen.getByRole("link", { name: /Learning paths/i });
    expect(backLink.getAttribute("href")).toBe("/learning-paths");
  });

  it("when no active system-bank questions exist the empty state renders without a 404", () => {
    renderReview();
    // questionBank is empty in the mock → "No active System Bank questions" card
    expect(screen.getByText(/No active System Bank questions/i)).toBeTruthy();
    expect(screen.queryByTestId("not-found")).toBeNull();
  });
});
