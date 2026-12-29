// @vitest-environment jsdom
import React from "react";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import AdminAISettings from "../../src/pages/AdminAISettings.jsx";
import { apiClient } from "../../src/services/apiClient.js";

vi.mock("../../src/context/DemoContext", () => ({ useDemo: () => ({ state: { authenticated: true, profile: { role: "Admin" } } }) }));
vi.mock("../../src/context/SettingsContext", () => {
  const identity = (english) => english;
  return { useUiText: () => identity };
});
vi.mock("../../src/config/appMode", () => ({ APP_DATA_MODE: "aws" }));
vi.mock("../../src/services/apiClient.js", () => ({ apiClient: { get: vi.fn(), put: vi.fn() } }));

const budgets = {
  userDailyRequests: 100, userMonthlyRequests: 2000, globalDailyRequests: 10000, globalMonthlyRequests: 200000,
  userDailyTokens: 100000, userMonthlyTokens: 2000000, globalDailyTokens: 10000000, globalMonthlyTokens: 200000000,
};
const config = { enabled: true, model: "gemini-2.5-flash", configured: true, allowlist: ["gemini-2.5-flash", "gemini-2.5-flash-lite"], source: "dynamodb", budgets };
const usage = {
  global: {
    daily: { requests: 3, tokens: 2500, estimatedCostUsd: 0.00125 },
    monthly: { requests: 20, tokens: 12000, estimatedCostUsd: 0.006 },
  },
  currentAdmin: { daily: { requests: 0, tokens: 0 }, monthly: { requests: 0, tokens: 0 } },
  estimatedUsdPerMillionTokens: 0.5,
};

function renderPage() {
  return render(<MemoryRouter><AdminAISettings /></MemoryRouter>);
}

beforeEach(() => {
  vi.clearAllMocks();
  apiClient.get.mockImplementation(async (path) => ({ data: path.endsWith("ai-usage") ? usage : config }));
  apiClient.put.mockResolvedValue({ data: config });
});
afterEach(() => cleanup());

describe("Admin AI operational controls", () => {
  it("loads editable daily/monthly caps and saves the selected budget values", async () => {
    renderPage();
    const dailyRequests = await screen.findByLabelText("User daily requests");
    await waitFor(() => expect(dailyRequests.disabled).toBe(false));
    fireEvent.change(dailyRequests, { target: { value: "88" } });
    fireEvent.click(screen.getByRole("button", { name: "Save AI settings" }));
    await waitFor(() => expect(apiClient.put).toHaveBeenCalledWith("/api/v1/admin/ai-config", expect.objectContaining({
      budgets: expect.objectContaining({ userDailyRequests: 88 }),
    })));
    expect(screen.getByText("Google Gemini")).toBeTruthy();
    expect(document.body.textContent).not.toContain("GEMINI_API_KEY=");
  });

  it("shows a safe 503 configuration-load error", async () => {
    apiClient.get.mockRejectedValueOnce(Object.assign(new Error("AI configuration is temporarily unavailable."), { status: 503 }));
    renderPage();
    expect((await screen.findByRole("alert")).textContent).toContain("AI configuration is temporarily unavailable.");
  });

  it("shows a safe 429 save rejection and keeps the controls available", async () => {
    apiClient.put.mockRejectedValueOnce(Object.assign(new Error("AI usage budget has been reached."), { status: 429 }));
    renderPage();
    const dailyRequests = await screen.findByLabelText("User daily requests");
    await waitFor(() => expect(dailyRequests.disabled).toBe(false));
    fireEvent.click(screen.getByRole("button", { name: "Save AI settings" }));
    expect((await screen.findByRole("alert")).textContent).toContain("AI usage budget has been reached.");
    expect(dailyRequests.disabled).toBe(false);
  });
});
